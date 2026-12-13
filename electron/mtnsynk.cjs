// Synk av ett ViddePlanner-prosjekt mot prosjektet det er koblet til i MTN-reg-portalen:
// fremdriftsplanene og 3-ukers planen, begge veier. Konflikter (samme ting endret begge steder) returneres
// til brukeren uten at noe er lagret; synken kjøres så på nytt med brukerens valg.
const mtnreg = require("./mtnreg.cjs");
const { flett, lik, kopi, PLAN, KORTID } = require("./synk.cjs");

const KORTID_FELT = ["rader", "visHelg", "antallUker", "visKryss", "firmaFarger"];
const kortidDok = (k) => { const d = {}; if (!k) return d; for (const f of KORTID_FELT) if (k[f] !== undefined) d[f] = kopi(k[f]); return d; };
const planDok = (data, navn) => ({ ...(kopi(data) || {}), __navn: navn });
const utenNavn = (d) => { const { __navn, ...rest } = d; return rest; };

// local: { ra(id), lagre(p), nyId() }
async function synk(local, lokalId, valg = {}) {
  const p = local.ra(lokalId); if (!p) return { feil: "Fant ikke prosjektet" };
  const pid = p.mtnProsjektId || (p.planer.find((x) => x.mtnProsjektId) || {}).mtnProsjektId;
  if (!pid) return { ikkeKoblet: true };
  const pr = await mtnreg.planer(pid);
  if (!pr) return { feil: "Fant ikke prosjektet i portalen, eller du har ikke tilgang til det lenger." };
  const styrer = !!pr.styrer;

  const konflikter = [], meldinger = [];
  const jobber = []; // utføres bare når det ikke er konflikter
  const portalPlaner = new Map(pr.planer.map((x) => [x.id, x]));

  // 1) Planer som er koblet
  for (const pl of p.planer.filter((x) => x.mtnPlanId)) {
    const hvor = { nokkel: `plan:${pl.id}`, navn: `Plan: ${pl.navn}` };
    const portal = portalPlaner.has(pl.mtnPlanId) ? await mtnreg.hentPlan(pl.mtnPlanId) : { slettet: true };
    if (!portal || portal.slettet) {
      const nk = `${hvor.nokkel}|slettet`;
      if (valg[nk] === "min") jobber.push(async () => { const nid = await mtnreg.nyPlan(pid, pl.data, pl.navn); if (nid) { pl.mtnPlanId = nid; await etterLagring(pl, nid); } });
      else if (valg[nk] === "portal") jobber.push(async () => { const i = p.planer.indexOf(pl); if (i >= 0) p.planer.splice(i, 1); });
      else konflikter.push({ nokkel: nk, hvor: hvor.navn, type: "Plan", tittel: pl.navn, min: "Behold planen og send den til portalen igjen", portal: "Planen er slettet i portalen – slett den her også", felter: [] });
      continue;
    }
    const basis = pl.mtnBasis || null, min = planDok(pl.data, pl.navn), port = planDok(portal.data, portal.navn);
    if (lik(min, port)) { if (!basis || !lik(basis, port)) jobber.push(async () => { pl.mtnBasis = kopi(port); }); continue; }
    if (!styrer || portal.styrer === false) {
      if (basis && !lik(min, basis)) { meldinger.push(`«${pl.navn}»: du har ikke rett til å endre planen i portalen. Endringene dine er bare lagret her.`); continue; }
      jobber.push(async () => { pl.data = utenNavn(kopi(port)); pl.navn = port.__navn; pl.mtnBasis = kopi(port); pl.endret = new Date().toISOString(); return "ned"; });
      continue;
    }
    const r = flett(basis, min, port, PLAN, valg, hvor);
    if (r.konflikter.length) { konflikter.push(...r.konflikter); continue; }
    const ny = r.data;
    jobber.push(async () => {
      let ut = 0, ned = 0;
      if (!lik(ny, port)) { if (!(await mtnreg.lagrePlan(pl.mtnPlanId, utenNavn(ny), ny.__navn || pl.navn))) throw new Error(`Kunne ikke lagre «${pl.navn}» i portalen`); ut = 1; }
      if (!lik(ny, min)) ned = 1;
      await etterLagring(pl, pl.mtnPlanId, ny);
      return ut ? "opp" : ned ? "ned" : null;
    });
  }
  // Etter lagring: hent portalens versjon og bruk den både her og som ny basis (portalen kan legge til felter)
  async function etterLagring(pl, mtnPlanId, fallback) {
    const x = await mtnreg.hentPlan(mtnPlanId);
    const d = x && !x.slettet ? planDok(x.data, x.navn) : fallback;
    if (d) { pl.data = utenNavn(kopi(d)); pl.navn = d.__navn || pl.navn; pl.mtnBasis = kopi(d); pl.endret = new Date().toISOString(); }
    pl.mtnProsjektId = pid;
  }

  // 2) Nye planer her → lages i portalen
  if (styrer) for (const pl of p.planer.filter((x) => !x.mtnPlanId)) jobber.push(async () => {
    const nid = await mtnreg.nyPlan(pid, pl.data, pl.navn); if (!nid) throw new Error(`Kunne ikke lage «${pl.navn}» i portalen`);
    pl.mtnPlanId = nid; await etterLagring(pl, nid); return "opp";
  });
  // 3) Nye planer i portalen → hentes hit
  const kjente = new Set(p.planer.map((x) => x.mtnPlanId).filter(Boolean));
  for (const pp of pr.planer.filter((x) => !kjente.has(x.id))) jobber.push(async () => {
    const x = await mtnreg.hentPlan(pp.id); if (!x || x.slettet) return null;
    const d = planDok(x.data, x.navn);
    p.planer.push({ id: local.nyId(), navn: x.navn, data: kopi(x.data), basis: x.basis || null, revisjon: x.revisjon || 0, endret: new Date().toISOString(), endretAv: null, opprettet: new Date().toISOString(), mtnPlanId: x.id, mtnProsjektId: pid, mtnBasis: kopi(d) });
    return "ned";
  });

  // 4) 3-ukers plan
  const kp = await mtnreg.hentKortid(pid);
  if (kp) {
    const hvor = { nokkel: "kortid", navn: "3-ukers plan" };
    const port = kortidDok(kp), min = kortidDok(p.kortid), basis = p.mtnKortidBasis || null;
    const tomHer = !p.kortid || !(p.kortid.rader || []).length;
    if (!lik(min, port)) {
      if (!kp.styrer || (tomHer && !basis)) {
        if (!kp.styrer && basis && !lik(min, basis)) meldinger.push("3-ukers plan: bare prosjektledelsen kan endre den i portalen. Endringene dine er bare lagret her.");
        else jobber.push(async () => { p.kortid = { ...(p.kortid || {}), ...kopi(port) }; p.mtnKortidBasis = kopi(port); return "ned"; });
      } else {
        const r = flett(basis, min, port, KORTID, valg, hvor);
        if (r.konflikter.length) konflikter.push(...r.konflikter);
        else jobber.push(async () => {
          let ut = null;
          if (!lik(r.data, port)) { if (!(await mtnreg.lagreKortid(pid, r.data))) throw new Error("Kunne ikke lagre 3-ukers planen i portalen"); ut = "opp"; }
          const etter = kortidDok(await mtnreg.hentKortid(pid)) || r.data;
          const ned = !lik(etter, min);
          p.kortid = { ...(p.kortid || {}), ...kopi(etter) }; p.mtnKortidBasis = kopi(etter);
          return ut || (ned ? "ned" : null);
        });
      }
    } else if (!basis || !lik(basis, port)) jobber.push(async () => { p.mtnKortidBasis = kopi(port); });
  }

  if (konflikter.length) return { konflikter, meldinger };
  let opp = 0, ned = 0;
  try {
    for (const j of jobber) { const r = await j(); if (r === "opp") opp++; else if (r === "ned") ned++; }
  } finally {
    p.mtnProsjektId = pid; p.mtnSistSynket = new Date().toISOString(); local.lagre(p);
  }
  return { ok: true, opp, ned, meldinger, sistSynket: p.mtnSistSynket };
}

module.exports = { synk };
