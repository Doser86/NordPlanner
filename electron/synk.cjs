// Treveis-fletting for synk mot MTN-reg-portalen.
// basis = slik planen var ved forrige synk, min = ViddePlanner nå, portal = portalen nå.
// Er en aktivitet (eller rad/innstilling) bare endret ett sted, tas den endringen. Er den endret begge steder
// på ulik måte, blir det en konflikt som brukeren må velge for («min» eller «portal»). Ingenting velges i stillhet.

// Stabil tekst for sammenligning (nøkkelrekkefølge spiller ingen rolle)
function kanon(v) {
  if (v === undefined) return null;
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map((x) => (x === undefined ? "null" : kanon(x))).join(",") + "]";
  return "{" + Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + kanon(v[k])).join(",") + "}";
}
const lik = (a, b) => kanon(a) === kanon(b);
const kopi = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Oppsett per dokumenttype
const PLAN = {
  lister: { aktiviteter: "uid", ressurser: "uid" },
  maks: ["nesteUid", "nesteRessurs"],
  portalVinner: ["kildeHentet", "kildeValg"], // portalens kobling til fil – ikke noe brukeren endrer her
  navn: { __navn: "Navn på planen", prosjektStart: "Prosjektstart", fridager: "Fridager", kalender: "Kalender", arbeidstid: "Arbeidstid" },
  listeNavn: { aktiviteter: "Aktivitet", ressurser: "Ressurs" },
};
const KORTID = {
  lister: { rader: "id" },
  maks: [],
  portalVinner: [],
  navn: { visHelg: "Vis helg", antallUker: "Antall uker", visKryss: "Vis kryss", firmaFarger: "Firmafarger" },
  listeNavn: { rader: "Rad" },
};

const tittelFor = (x) => (x && (x.navn || x.tekst || x.tittel)) || "";
function sammendrag(x, typeNavn) {
  if (x == null) return "Slettet";
  const deler = [];
  if (typeNavn === "Aktivitet") {
    if (x.varighet != null) deler.push(`${x.varighet} d`);
    if (x.ferdig != null) deler.push(`${x.ferdig} %`);
    if (x.firma) deler.push(String(x.firma));
  } else if (typeNavn === "Rad") {
    if (x.firma) deler.push(String(x.firma));
    if (Array.isArray(x.dager)) deler.push(`${x.dager.length} dager`);
  }
  return [tittelFor(x), ...deler].filter(Boolean).join(" · ") || "(uten navn)";
}
function felterSomSkiller(a, b) {
  if (a == null || b == null) return [];
  const k = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...k].filter((n) => !lik(a[n], b[n]));
}
const visVerdi = (v) => { const s = v === undefined ? "–" : typeof v === "string" ? v : JSON.stringify(v); return s.length > 80 ? s.slice(0, 77) + "…" : s; };

// Når begge steder har laget en ny aktivitet med samme nummer: gi ViddePlanner sin et nytt nummer (og rett henvisningene)
function nyeNummerVedKollisjon(basis, min, portal, oppsett) {
  const m = kopi(min) || {};
  for (const [liste, nokkel] of Object.entries(oppsett.lister)) {
    const B = new Set((basis?.[liste] ?? []).map((x) => x?.[nokkel]));
    const P = new Map((portal?.[liste] ?? []).map((x) => [x?.[nokkel], x]));
    const alle = [...(basis?.[liste] ?? []), ...(m[liste] ?? []), ...(portal?.[liste] ?? [])].map((x) => x?.[nokkel]);
    let neste = Math.max(0, ...alle.filter((v) => typeof v === "number")) + 1;
    for (const x of m[liste] ?? []) {
      const id = x?.[nokkel];
      if (id == null || B.has(id) || !P.has(id) || lik(P.get(id), x)) continue;
      const ny = typeof id === "number" ? neste++ : `${id}-${Math.random().toString(36).slice(2, 8)}`;
      x[nokkel] = ny;
      if (liste === "aktiviteter") for (const a of m.aktiviteter ?? []) for (const f of a.forgjengere ?? []) if (f && f.uid === id) f.uid = ny;
      if (liste === "ressurser") for (const a of m.aktiviteter ?? []) for (const t of a.tildelinger ?? []) if (t && t.ressurs === id) t.ressurs = ny;
    }
  }
  return m;
}

function flettListe(liste, nokkel, B0, L0, P0, oppsett, valg, konflikter, hvor) {
  const B = new Map(B0.map((x) => [x?.[nokkel], x])), L = new Map(L0.map((x) => [x?.[nokkel], x])), P = new Map(P0.map((x) => [x?.[nokkel], x]));
  const typeNavn = oppsett.listeNavn[liste] || liste;
  const valgt = new Map(); // id -> objekt (eller null = fjernet)
  const kilde = new Map(); // id -> "L" | "P"
  for (const id of new Set([...B.keys(), ...L.keys(), ...P.keys()])) {
    if (id == null) continue;
    const b = B.get(id), l = L.get(id), p = P.get(id);
    if (lik(l, p)) { valgt.set(id, l ?? null); kilde.set(id, "L"); continue; }
    if (lik(l, b)) { valgt.set(id, p ?? null); kilde.set(id, "P"); continue; }
    if (lik(p, b)) { valgt.set(id, l ?? null); kilde.set(id, "L"); continue; }
    const nk = `${hvor.nokkel}|${liste}|${id}`;
    const v = valg[nk];
    if (v === "min") { valgt.set(id, l ?? null); kilde.set(id, "L"); }
    else if (v === "portal") { valgt.set(id, p ?? null); kilde.set(id, "P"); }
    else {
      const skiller = felterSomSkiller(l, p);
      konflikter.push({ nokkel: nk, hvor: hvor.navn, type: typeNavn, tittel: tittelFor(l) || tittelFor(p) || tittelFor(b) || `#${id}`,
        min: sammendrag(l, typeNavn), portal: sammendrag(p, typeNavn), felter: skiller });
      valgt.set(id, l ?? null); kilde.set(id, "L");
    }
  }
  // Rekkefølge: den siden som har flyttet på ting bestemmer; nye ting settes inn etter naboen sin
  const ids = (arr) => arr.map((x) => x?.[nokkel]).filter((id) => id != null);
  const felles = (a, b) => { const s = new Set(b); return a.filter((x) => s.has(x)); };
  const sB = ids(B0), sL = ids(L0), sP = ids(P0);
  const lFlyttet = !lik(felles(sL, sB), felles(sB, sL)), pFlyttet = !lik(felles(sP, sB), felles(sB, sP));
  const grunn = pFlyttet && !lFlyttet ? sP : sL;
  const ut = grunn.filter((id) => valgt.get(id) != null);
  const iUt = new Set(ut);
  const settInn = (id, rekke) => {
    const i = rekke.indexOf(id); let etter = null;
    for (let j = i - 1; j >= 0; j--) if (iUt.has(rekke[j])) { etter = rekke[j]; break; }
    const pos = etter == null ? 0 : ut.indexOf(etter) + 1; ut.splice(pos, 0, id); iUt.add(id);
  };
  for (const rekke of [sP, sL, sB]) for (const id of rekke) if (!iUt.has(id) && valgt.get(id) != null) settInn(id, rekke);
  return ut.map((id) => kopi(valgt.get(id)));
}

// Fletter ett dokument. Returnerer { data, konflikter }. data er bare gyldig når konflikter er tom.
function flett(basis, min, portal, oppsett, valg = {}, hvor = { nokkel: "doc", navn: "" }) {
  const b = basis || {};
  // Uten basis (første synk) vet vi ikke hva som er nytt – da renummereres ingenting, og ulikheter blir konflikter
  const m = basis ? nyeNummerVedKollisjon(b, min || {}, portal || {}, oppsett) : kopi(min || {});
  const p = portal || {};
  const konflikter = [];
  const ut = {};
  for (const [liste, nokkel] of Object.entries(oppsett.lister)) {
    if (b[liste] === undefined && m[liste] === undefined && p[liste] === undefined) continue;
    ut[liste] = flettListe(liste, nokkel, b[liste] ?? [], m[liste] ?? [], p[liste] ?? [], oppsett, valg, konflikter, hvor);
  }
  const andre = new Set([...Object.keys(b), ...Object.keys(m), ...Object.keys(p)].filter((k) => !(k in oppsett.lister)));
  for (const k of andre) {
    if (oppsett.maks.includes(k)) { const v = Math.max(...[b[k], m[k], p[k]].filter((x) => typeof x === "number"), 0); ut[k] = v; continue; }
    if (oppsett.portalVinner.includes(k)) { if (p[k] !== undefined) ut[k] = kopi(p[k]); else if (m[k] !== undefined) ut[k] = kopi(m[k]); continue; }
    let v;
    if (lik(m[k], p[k])) v = m[k];
    else if (lik(m[k], b[k])) v = p[k];
    else if (lik(p[k], b[k])) v = m[k];
    else {
      const nk = `${hvor.nokkel}|felt|${k}`;
      if (valg[nk] === "min") v = m[k];
      else if (valg[nk] === "portal") v = p[k];
      else { konflikter.push({ nokkel: nk, hvor: hvor.navn, type: "Innstilling", tittel: oppsett.navn[k] || k, min: visVerdi(m[k]), portal: visVerdi(p[k]), felter: [] }); v = m[k]; }
    }
    if (v !== undefined) ut[k] = kopi(v);
  }
  // Nummerteller må alltid være høyere enn høyeste nummer i bruk
  if (oppsett.lister.aktiviteter && Array.isArray(ut.aktiviteter)) ut.nesteUid = Math.max(ut.nesteUid || 0, ...ut.aktiviteter.map((a) => Number(a.uid) || 0).map((n) => n + 1), 1);
  if (oppsett.lister.ressurser && Array.isArray(ut.ressurser)) ut.nesteRessurs = Math.max(ut.nesteRessurs || 0, ...ut.ressurser.map((r) => Number(r.uid) || 0).map((n) => n + 1), 1);
  return { data: ut, konflikter };
}

module.exports = { flett, lik, kanon, kopi, PLAN, KORTID };
