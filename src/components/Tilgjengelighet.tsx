// Tilgjengelighet for planlegging: fag, stillingsprosent, turnus («X uker på, Y uker fri» fra en startdato) og fravær (ferie, permisjon, fravær).
// Brukes i Ansatte (per person), Min profil (egen ferie og fravær), oversikten «Tilgjengelighet» og i planleggeren.
import { useEffect, useRef, useState } from "react";
import { api } from "../api";

export type TurnusDel = { pa: number; av: number; start: string };
export type Turnus = TurnusDel & { neste?: TurnusDel[] }; // flere rotasjoner etter hverandre: hver gjelder fra sin start til neste starter
export type Fravaer = { id?: string; fra: string; til: string; type: "ferie" | "permisjon" | "fravaer"; status?: "godkjent" | "sokt" | "avslatt"; kilde?: "leder" | "ansatt"; merknad?: string | null; halv?: boolean };
export type Tilgj = { stilling: number; turnus: Turnus | null; fravaer: Fravaer[]; fag?: string | null; arbeidstid?: (number | null)[] | null }; // arbeidstid: timer per ukedag (0 = mandag … 6 = søndag), null = standard
export const FRAVAER_NAVN: Record<Fravaer["type"], string> = { ferie: "Ferie", permisjon: "Permisjon", fravaer: "Fravær" };
export const STATUS_NAVN: Record<string, string> = { godkjent: "✓ Godkjent", sokt: "⏳ Venter på godkjenning", avslatt: "✕ Avvist" };
export const FAG = ["Tømrer", "Tømrerlærling", "Snekker", "Murer", "Flislegger", "Maler", "Betongarbeider", "Armerer", "Stillasmontør", "Taktekker", "Blikkenslager", "Elektriker", "Rørlegger", "Ventilasjonsmontør", "Anleggsarbeider", "Maskinfører", "Hjelpearbeider", "Bas", "Formann", "Arbeidsleder", "Anleggsleder", "Byggeleder", "Prosjektleder", "Daglig leder", "Prosjekteringsleder", "HMS-leder"];
export const FAG_TRENING = ["Daglig leder", "Senterleder", "Personlig trener (PT)", "Gruppeinstruktør", "Resepsjon", "Salg", "Kundeservice", "Renhold", "Teknisk / vaktmester", "Barnepass", "Fysioterapeut"];
export const FAG_LISTE_ID = "mtn-fag-liste";
export const FagListe = ({ type = "bygg" }: { type?: string }) => <datalist id={FAG_LISTE_ID}>{(type === "trening" ? FAG_TRENING : FAG).map((f) => <option key={f} value={f} />)}</datalist>;
const DAG = 86400000; const tid = (d: string) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
// Hvor mange prosent personen er tilgjengelig en gitt dag (0 = fri eller fravær), og hvorfor. Bare godkjent fravær teller.
export function tilgjengelig(t: Tilgj | null | undefined, maks: number, dato: string, std = 7.5): { p: number; grunn: string | null } {
  const s = dagStatus(t, maks, dato); const egen = t?.arbeidstid?.[ukedagIdx(dato)]; // egen arbeidstid den dagen: % av en standard dag
  return { p: (s.kode === "jobb" || s.kode === "sokt") && egen != null ? Math.round((egen / (std || 7.5)) * 100) : s.p, grunn: s.kode === "jobb" || s.kode === "sokt" ? null : s.kode === "fri" ? "Fri (turnus)" : FRAVAER_NAVN[s.kode] };
}
// Rotasjonen som gjelder en dag (den siste som har startet), og om dagen er i en fri-uke
export function aktivTurnus(u: Turnus | null | undefined, d: string): TurnusDel | null { if (!u) return null; let a: TurnusDel | null = null;
  for (const x of [u, ...(Array.isArray(u.neste) ? u.neste : [])].filter((x) => x && x.pa > 0 && x.av > 0 && x.start).sort((p, q) => p.start.localeCompare(q.start))) if (x.start <= d) a = x; return a; }
export function friITurnus(u: Turnus | null | undefined, d: string) { const a = aktivTurnus(u, d); if (!a) return false; const n = Math.round((tid(d) - tid(a.start)) / DAG); const s = (a.pa + a.av) * 7; return ((n % s) + s) % s >= a.pa * 7; }
export function dagStatus(t: Tilgj | null | undefined, maks: number, dato: string): { kode: "jobb" | "fri" | "ferie" | "permisjon" | "fravaer" | "sokt"; p: number } {
  if (!t) return { kode: "jobb", p: maks };
  const g = (t.fravaer ?? []).find((x) => (x.status ?? "godkjent") === "godkjent" && dato >= x.fra && dato <= x.til); if (g) return { kode: g.type, p: g.halv ? Math.round((t.stilling ?? maks) / 2) : 0 };
  if (friITurnus(t.turnus, dato)) return { kode: "fri", p: 0 };
  if ((t.fravaer ?? []).some((x) => x.status === "sokt" && dato >= x.fra && dato <= x.til)) return { kode: "sokt", p: t.stilling ?? maks };
  return { kode: "jobb", p: t.stilling ?? maks };
}
export const tomTilgj = (): Tilgj => ({ stilling: 100, turnus: null, fravaer: [], fag: null, arbeidstid: null });
export const UKEDAGER = ["Man", "Tir", "Ons", "Tor", "Fre", "Lør", "Søn"];
export const ukedagIdx = (dato: string) => (new Date(dato + "T12:00:00Z").getUTCDay() + 6) % 7; // 0 = mandag
// Arbeidstimer en dag: egen arbeidstid for ukedagen, ellers standard (man–fre × stillingsprosent, helg fri). 0 når fri i turnus eller fravær.
export function dagTimer(t: Tilgj | null | undefined, dato: string, std = 7.5): number {
  const s = dagStatus(t, 100, dato); if (s.kode !== "jobb" && s.kode !== "sokt") return 0;
  const i = ukedagIdx(dato); const egen = t?.arbeidstid?.[i]; return egen != null ? egen : i < 5 ? std * ((t?.stilling ?? 100) / 100) : 0;
}
// Arbeidstid i skjemaet: standard eller egne timer per dag, med hurtigutfylling (hverdager/helg – f.eks. for turnus)
function ArbeidstidSkjema({ t, sett, kanEndre }: { t: Tilgj; sett: (t: Tilgj) => void; kanEndre: boolean }) {
  const [hv, setHv] = useState("7.5"); const [hg, setHg] = useState("0"); const a = t.arbeidstid; const inp = { fontSize: 13, padding: "3px 4px", width: 54, textAlign: "center" as const };
  const tall = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(24, Math.round(Number(v.replace(",", ".")) * 4) / 4) || 0));
  return <div style={{ display: "grid", gap: 6 }}><b>Arbeidstid</b>
    <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} disabled={!kanEndre} checked={!!a} onChange={(e) => sett({ ...t, arbeidstid: e.target.checked ? [null, null, null, null, null, null, null] : null })} /> Egne arbeidstider per dag
      {!a && <span style={{ color: "var(--text-muted)", fontSize: 12 }}>– standard gjelder: man–fre 7,5 t{t.stilling < 100 ? ` × ${t.stilling} %` : ""}, lørdag og søndag fri</span>}</label>
    {a && <>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{UKEDAGER.map((n, i) => <label key={n} style={{ display: "grid", gap: 2, fontSize: 12, textAlign: "center", color: i > 4 ? "#b45309" : undefined }}>{n}
        <input disabled={!kanEndre} style={inp} placeholder={i < 5 ? "std" : "fri"} value={a[i] ?? ""} onChange={(e) => sett({ ...t, arbeidstid: a.map((x, k) => (k === i ? tall(e.target.value) : x)) })} /></label>)}<span style={{ alignSelf: "end", fontSize: 12, color: "var(--text-muted)" }}>timer · tomt = standard</span></div>
      {kanEndre && <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", fontSize: 12 }}>{t.turnus ? "I «på»-ukene:" : "Fyll ut:"} hverdager <input style={inp} value={hv} onChange={(e) => setHv(e.target.value)} /> t, helg <input style={inp} value={hg} onChange={(e) => setHg(e.target.value)} /> t
        <button className="secondary" style={{ fontSize: 12, padding: "2px 8px" }} onClick={() => { const x = tall(hv), y = tall(hg); sett({ ...t, arbeidstid: [x, x, x, x, x, y, y] }); }}>Bruk</button>
        {t.turnus && <span style={{ color: "var(--text-muted)" }}>Friukene i turnusen er alltid fri.</span>}</div>}
    </>}
  </div>;
}
export const dTekst = (d: string) => new Date(d + "T12:00:00").toLocaleDateString("nb-NO", { day: "numeric", month: "short", year: "numeric" });

// Skjema for tilgjengelighet (Ansatte og planleggeren). svar: godkjenn/avslå en søknad om ferie (bare eier/admin)
export function TilgjSkjema({ verdi, sett, kanEndre, visType = true, visFag = false, svar, fagType, del = "alle" }: { verdi: Tilgj; sett: (t: Tilgj) => void; kanEndre: boolean; visType?: boolean; visFag?: boolean; svar?: (f: Fravaer, godkjenn: boolean) => void; fagType?: string; del?: "alle" | "arbeid" | "ferie" }) {
  const t = verdi; const inp = { fontSize: 13, padding: "3px 6px" };
  return <div style={{ display: "grid", gap: 10, fontSize: 13 }}>
    {del !== "ferie" && <>
    {visFag && <label style={{ display: "flex", gap: 8, alignItems: "center" }}>Fag / jobber som <input list={FAG_LISTE_ID} disabled={!kanEndre} value={t.fag ?? ""} placeholder={fagType === "trening" ? "F.eks. Personlig trener" : "F.eks. Tømrer"} onChange={(e) => sett({ ...t, fag: e.target.value || null })} style={{ ...inp, width: 200 }} /><FagListe type={fagType} /></label>}
    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>Stillingsprosent <input type="number" min={0} max={100} disabled={!kanEndre} value={t.stilling} onChange={(e) => sett({ ...t, stilling: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} style={{ ...inp, width: 70 }} /> %</label>
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} disabled={!kanEndre} checked={!!t.turnus} onChange={(e) => sett({ ...t, turnus: e.target.checked ? { pa: 4, av: 4, start: new Date().toISOString().slice(0, 10) } : null })} /> Turnus</label>
      {t.turnus && <><input type="number" min={1} max={52} disabled={!kanEndre} value={t.turnus.pa} onChange={(e) => sett({ ...t, turnus: { ...t.turnus!, pa: Math.max(1, Number(e.target.value) || 1) } })} style={{ ...inp, width: 56 }} /> uker på,
        <input type="number" min={1} max={52} disabled={!kanEndre} value={t.turnus.av} onChange={(e) => sett({ ...t, turnus: { ...t.turnus!, av: Math.max(1, Number(e.target.value) || 1) } })} style={{ ...inp, width: 56 }} /> uker fri, første «på»-uke starter
        <input type="date" disabled={!kanEndre} value={t.turnus.start} onChange={(e) => sett({ ...t, turnus: { ...t.turnus!, start: e.target.value } })} style={inp} /></>}
    </div>
    {t.turnus && <div style={{ display: "grid", gap: 6, paddingLeft: 22 }}>
      {(t.turnus.neste ?? []).map((r, k) => { const endre = (y: TurnusDel | null) => sett({ ...t, turnus: { ...t.turnus!, neste: (t.turnus!.neste ?? []).flatMap((z, j) => (j === k ? (y ? [y] : []) : [z])) } });
        return <div key={k} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>Rotasjon {k + 2} fra
          <input type="date" disabled={!kanEndre} value={r.start} onChange={(e) => endre({ ...r, start: e.target.value })} style={inp} />:
          <input type="number" min={1} max={52} disabled={!kanEndre} value={r.pa} onChange={(e) => endre({ ...r, pa: Math.max(1, Number(e.target.value) || 1) })} style={{ ...inp, width: 56 }} /> uker på,
          <input type="number" min={1} max={52} disabled={!kanEndre} value={r.av} onChange={(e) => endre({ ...r, av: Math.max(1, Number(e.target.value) || 1) })} style={{ ...inp, width: 56 }} /> uker fri
          {kanEndre && <button type="button" className="secondary" style={{ padding: "1px 8px" }} title="Fjern denne rotasjonen" onClick={() => endre(null)}>✕</button>}</div>; })}
      {kanEndre && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><button type="button" className="secondary" style={{ padding: "2px 10px", fontSize: 12 }} onClick={() => {
        const alle = [t.turnus!, ...(t.turnus!.neste ?? [])].filter((x) => x.start).sort((a, b) => a.start.localeCompare(b.start)); const siste = alle[alle.length - 1] ?? t.turnus!;
        const d = new Date(siste.start + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + (siste.pa + siste.av) * 7);
        sett({ ...t, turnus: { ...t.turnus!, neste: [...(t.turnus!.neste ?? []), { pa: siste.pa, av: siste.av, start: d.toISOString().slice(0, 10) }] } }); }}>＋ Ny rotasjon</button>
        <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Hver rotasjon gjelder fra datoen (første «på»-uke) til neste rotasjon starter.</span></div>}
    </div>}
    <ArbeidstidSkjema t={t} sett={sett} kanEndre={kanEndre} />
    </>}
    {del !== "arbeid" && <div style={{ display: "grid", gap: 4 }}><b>Ferie og fravær</b>
      {!t.fravaer.length && <span style={{ color: "var(--text-muted)" }}>Ingenting lagt inn.</span>}
      {[...t.fravaer].map((f, i) => ({ f, i })).sort((a, b) => b.f.fra.localeCompare(a.f.fra)).map(({ f, i }) => <div key={f.id ?? i} style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", opacity: f.status === "avslatt" ? 0.5 : 1 }}>
        <input type="date" disabled={!kanEndre} value={f.fra} onChange={(e) => sett({ ...t, fravaer: t.fravaer.map((x, j) => (j === i ? { ...x, fra: e.target.value, til: x.til < e.target.value ? e.target.value : x.til } : x)) })} style={inp} /> –
        <input type="date" disabled={!kanEndre} value={f.til} onChange={(e) => sett({ ...t, fravaer: t.fravaer.map((x, j) => (j === i ? { ...x, til: e.target.value, halv: e.target.value === x.fra ? x.halv : undefined } : x)) })} style={inp} />
        {f.fra === f.til && f.type === "ferie" && <label style={{ display: "flex", gap: 3, alignItems: "center", fontSize: 12 }} title="Halv feriedag"><input type="checkbox" style={{ width: "auto" }} disabled={!kanEndre} checked={!!f.halv} onChange={(e) => sett({ ...t, fravaer: t.fravaer.map((x, j) => (j === i ? { ...x, halv: e.target.checked || undefined } : x)) })} />½</label>}
        {visType ? <select disabled={!kanEndre} value={f.type} onChange={(e) => sett({ ...t, fravaer: t.fravaer.map((x, j) => (j === i ? { ...x, type: e.target.value as Fravaer["type"] } : x)) })} style={{ ...inp, width: "auto" }}>{(Object.keys(FRAVAER_NAVN) as Fravaer["type"][]).map((k) => <option key={k} value={k}>{FRAVAER_NAVN[k]}</option>)}</select> : <span>{FRAVAER_NAVN[f.type]}</span>}
        {f.status && f.status !== "godkjent" && <span style={{ fontSize: 12, fontWeight: 700, color: f.status === "sokt" ? "#b45309" : "#6b7280" }}>{STATUS_NAVN[f.status]}</span>}
        {f.kilde === "ansatt" && <span style={{ fontSize: 11, color: "var(--text-muted)" }}>registrert av den ansatte</span>}
        {svar && f.status === "sokt" && <><button style={{ padding: "0 8px", fontSize: 12 }} onClick={() => svar(f, true)}>✓ Godkjenn</button><button className="secondary" style={{ padding: "0 8px", fontSize: 12 }} onClick={() => svar(f, false)}>Avslå</button></>}
        {kanEndre && <button className="secondary" style={{ padding: "0 8px" }} onClick={() => sett({ ...t, fravaer: t.fravaer.filter((_, j) => j !== i) })}>✕</button>}</div>)}
      {kanEndre && <div><button className="secondary" style={{ fontSize: 12 }} onClick={() => { const d = new Date().toISOString().slice(0, 10); sett({ ...t, fravaer: [...t.fravaer, { fra: d, til: d, type: "ferie", status: "godkjent", kilde: "leder" }] }); }}>＋ Ferie / fravær</button></div>}
      <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Bruk «Fravær» for sykemelding og annet – årsaken skal ikke skrives her. Andre enn eier og admin ser bare «Fravær» (ferie vises som ferie).</span>
    </div>}
  </div>;
}

// I Ansatte: tilgjengeligheten til én person (lagres på personen og brukes i planleggeren og oversikten)
// etterLagring: kalles når noe er lagret (oversikten «Tilgjengelighet» henter på nytt). paEndret: om det finnes ulagrede endringer.
// Overtidstillegg for personen (eier/admin): tomt = firmaets (Innstillinger → Timeregistrering)
function OvertidSats({ kontaktId }: { kontaktId: string }) {
  const [d, setD] = useState<{ person: { hverdag: number | null; fridag: number | null }; firma: { hverdag: number; fridag: number } } | null>(null); const [hv, setHv] = useState(""); const [fr, setFr] = useState(""); const [melding, setMelding] = useState("");
  useEffect(() => { api(`/time-oppsett/overtid/sats/${kontaktId}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) { setD(x); setHv(x.person.hverdag == null ? "" : String(x.person.hverdag)); setFr(x.person.fridag == null ? "" : String(x.person.fridag)); } }).catch(() => {}); }, [kontaktId]);
  if (!d) return null; const inp = { fontSize: 13, padding: "3px 6px", width: 70 };
  return <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
    <b>⏱ Overtidstillegg</b><input type="number" min={0} max={300} value={hv} placeholder={String(d.firma.hverdag)} onChange={(e) => setHv(e.target.value)} style={inp} /> % vanlige dager,
    <input type="number" min={0} max={300} value={fr} placeholder={String(d.firma.fridag)} onChange={(e) => setFr(e.target.value)} style={inp} /> % fridager
    <button className="secondary" style={{ padding: "2px 10px" }} onClick={async () => { const r = await api(`/time-oppsett/overtid/sats/${kontaktId}`, { method: "PUT", body: JSON.stringify({ hverdag: hv === "" ? null : Number(hv), fridag: fr === "" ? null : Number(fr) }) }); const x = await r.json().catch(() => ({})); setMelding(r.ok ? "✓ Lagret" : x.feil ?? "Kunne ikke lagre"); }}>Lagre</button>
    {melding && <span style={{ fontSize: 12, color: melding.startsWith("✓") ? "#16a34a" : "#dc2626" }}>{melding}</span>}
    <span style={{ width: "100%", fontSize: 12, color: "var(--text-muted)" }}>Tomt = firmaets tillegg ({d.firma.hverdag} % / {d.firma.fridag} %). Overtid er timene over arbeidstiden over den dagen.</span>
  </div>;
}
export default function AnsattTilgjengelighet({ kontaktId, kundeType = "bygg", etterLagring, paEndret, del = "alle" }: { kontaktId: string; kundeType?: string; etterLagring?: () => void; paEndret?: (e: boolean) => void; del?: "alle" | "arbeid" | "ferie" }) {
  const [t, setT] = useState<Tilgj | null>(null); const [kan, setKan] = useState(false); const [melding, setMelding] = useState(""); const [endret, setEndret] = useState(false);
  const hent = () => api(`/tilgjengelighet/${kontaktId}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) { setT({ stilling: x.stilling, turnus: x.turnus, fravaer: x.fravaer ?? [], fag: x.fag ?? null, arbeidstid: x.arbeidstid ?? null }); setKan(!!x.kanEndre); setEndret(false); } }).catch(() => {});
  useEffect(() => { hent(); }, [kontaktId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { paEndret?.(endret); }, [endret]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!t) return null;
  const fane = del !== "alle"; // i en fane (Ansatte → Åpne): ingen egen overskrift
  return <div style={fane ? { display: "grid", gap: 8 } : { marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)", display: "grid", gap: 8 }}>
    {!fane && <b>🗓 Fag og tilgjengelighet</b>}
    {del !== "ferie" && <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Planleggeren og oversikten «Tilgjengelighet» bruker det: friuker i turnusen og godkjent ferie og fravær vises som ikke tilgjengelig.</span>}
    {del !== "arbeid" && <AnsattFerie kontaktId={kontaktId} kanEndre={kan} />}
    <TilgjSkjema verdi={t} visFag fagType={kundeType} del={del} sett={(x) => { setT(x); setEndret(true); setMelding(""); }} kanEndre={kan}
      svar={kan ? async (f, godkjenn) => { if (endret && !confirm("Du har endringer som ikke er lagret. Svare på søknaden likevel (endringene forkastes)?")) return; const r = await api(`/tilgjengelighet/${kontaktId}/fravaer/${f.id}/svar`, { method: "POST", body: JSON.stringify({ godkjenn }) }); setMelding(r.ok ? (godkjenn ? "✓ Ferien er godkjent" : "Søknaden er avslått") : "Kunne ikke svare"); hent(); } : undefined} />
    {kan && <div style={{ display: "flex", gap: 8, alignItems: "center" }}><button disabled={!endret} onClick={async () => { const r = await api(`/tilgjengelighet/${kontaktId}`, { method: "PUT", body: JSON.stringify(t) }); const x = await r.json().catch(() => ({})); setMelding(r.ok ? "✓ Lagret" : x.feil ?? "Kunne ikke lagre"); if (r.ok) { setEndret(false); etterLagring?.(); } }}>Lagre</button>{melding && <span style={{ fontSize: 13 }}>{melding}</span>}</div>}
    {kan && del !== "ferie" && <OvertidSats kontaktId={kontaktId} />}
  </div>;
}

// Min profil (og samme regler som i appen): eget fag, egen ferie (søknad) og eget fravær
export function MinTilgjengelighet() {
  const [t, setT] = useState<Tilgj | null>(null); const [ny, setNy] = useState<{ type: "ferie" | "fravaer"; fra: string; til: string; halv?: boolean } | null>(null); const [melding, setMelding] = useState(""); const [fag, setFag] = useState(""); const [bygg, setBygg] = useState(false); const [type, setType] = useState("bygg"); const [hmsAnsv, setHmsAnsv] = useState(false);
  const hent = () => api("/tilgjengelighet/meg").then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) { setT(x); setFag(x.fag ?? ""); } }).catch(() => {});
  useEffect(() => { api("/kunde-auth/meg").then((r) => r.json()).then((k) => { const ty = String(k?.type ?? ""); const b = ty !== "grendelag"; setType(["bygg", "unik"].includes(ty) ? "bygg" : "trening"); setBygg(b); if (b) { hent(); api("/tilleggsroller/meg").then((r) => (r.ok ? r.json() : [])).then((l) => setHmsAnsv(Array.isArray(l) && l.includes("hms"))).catch(() => {}); } }).catch(() => {}); }, []);
  if (!bygg || !t) return null;
  return <div className="card" style={{ display: "grid", gap: 10 }}>
    <h3 style={{ margin: 0 }}>🗓 Ferie, fravær og fag</h3>
    <MinFerieSaldo />
    <FerieGodkjenning />
    {hmsAnsv && <a href="/hms-kurs" style={{ fontSize: 13 }}>🦺 Du er HMS- og kursansvarlig – åpne «HMS og kurs»</a>}
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>Jeg jobber som <input list={FAG_LISTE_ID} value={fag} onChange={(e) => setFag(e.target.value)} placeholder={type === "trening" ? "F.eks. Personlig trener" : "F.eks. Tømrer"} style={{ width: 200 }} /><FagListe type={type} />
      <button className="secondary" disabled={fag === (t.fag ?? "")} onClick={async () => { const r = await api("/tilgjengelighet/meg/fag", { method: "PUT", body: JSON.stringify({ fag }) }); setMelding(r.ok ? "✓ Fag lagret" : "Kunne ikke lagre"); hent(); }}>Lagre</button></div>
    <FerieKalender />{melding && <span style={{ fontSize: 13 }}>{melding}</span>}
    {ny && <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13, padding: 10, border: "1px solid var(--border)", borderRadius: 8 }}>
      <b>{ny.type === "ferie" ? "Søk om ferie" : "Registrer fravær"}</b>
      <input type="date" value={ny.fra} onChange={(e) => setNy({ ...ny, fra: e.target.value, til: ny.til < e.target.value ? e.target.value : ny.til })} /> – <input type="date" value={ny.til} min={ny.fra} onChange={(e) => setNy({ ...ny, til: e.target.value, halv: e.target.value === ny.fra ? ny.halv : false })} />
      {ny.type === "ferie" && ny.fra === ny.til && <label style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={!!ny.halv} onChange={(e) => setNy({ ...ny, halv: e.target.checked })} /> Halv dag</label>}
      <button onClick={async () => { const r = await api("/tilgjengelighet/meg/fravaer", { method: "POST", body: JSON.stringify(ny) }); const x = await r.json().catch(() => ({})); if (!r.ok) { setMelding(x.feil ?? "Kunne ikke lagre"); return; } setMelding(ny.type === "ferie" ? "✓ Søknaden er sendt – eier/admin godkjenner" : "✓ Fraværet er registrert"); setNy(null); hent(); }}>{ny.type === "ferie" ? "Send søknad" : "Registrer"}</button>
      <button className="secondary" onClick={() => setNy(null)}>Avbryt</button>
      {ny.type === "fravaer" && <span style={{ width: "100%", fontSize: 12, color: "var(--text-muted)" }}>Ikke skriv årsak (f.eks. sykdom). Arbeidsgiveren ser bare at du har fravær.</span>}
    </div>}
    <div style={{ display: "grid", gap: 4, fontSize: 13 }}>
      {!t.fravaer.length ? <span style={{ color: "var(--text-muted)" }}>Ingen ferie eller fravær registrert.</span>
        : [...t.fravaer].sort((a, b) => b.fra.localeCompare(a.fra)).map((f) => <div key={f.id} style={{ display: "flex", gap: 8, alignItems: "center", opacity: f.status === "avslatt" ? 0.55 : 1 }}>
          <span style={{ minWidth: 220 }}>{dTekst(f.fra)}{f.til !== f.fra ? ` – ${dTekst(f.til)}` : ""}{f.halv ? " (½ dag)" : ""}</span><b>{FRAVAER_NAVN[f.type]}</b>
          <span style={{ color: f.status === "sokt" ? "#b45309" : f.status === "avslatt" ? "#6b7280" : "#16a34a", fontWeight: 600 }}>{STATUS_NAVN[f.status ?? "godkjent"]}</span>
          {f.kilde === "ansatt" && (f.status !== "godkjent" || f.type === "fravaer") && <button className="secondary" style={{ padding: "0 8px", fontSize: 12 }} onClick={async () => { if (!confirm("Slette denne?")) return; await api(`/tilgjengelighet/meg/fravaer/${f.id}`, { method: "DELETE" }); hent(); }}>Slett</button>}</div>)}
    </div>
  </div>;
}

// I appen (byggesidene, Profil): søke om ferie, registrere fravær og sette fag – samme regler som Min profil i portalen
export function MinTilgjengelighetMobil({ kort, liten }: { kort: React.CSSProperties; liten: React.CSSProperties }) {
  const [visKal, setVisKal] = useState(false);
  const [t, setT] = useState<Tilgj | null>(null); const [ny, setNy] = useState<{ type: "ferie" | "fravaer"; fra: string; til: string; halv?: boolean } | null>(null); const [melding, setMelding] = useState(""); const [fag, setFag] = useState(""); const [hmsAnsv, setHmsAnsv] = useState(false);
  const hent = () => api("/tilgjengelighet/meg").then((r) => (r.ok ? r.json() : null)).then((x) => { if (x) { setT(x); setFag(x.fag ?? ""); } }).catch(() => {});
  useEffect(() => { hent(); api("/tilleggsroller/meg").then((r) => (r.ok ? r.json() : [])).then((l) => setHmsAnsv(Array.isArray(l) && l.includes("hms"))).catch(() => {}); }, []);
  if (!t) return null; const idag = new Date().toISOString().slice(0, 10); const knapp: React.CSSProperties = { flex: 1, padding: "10px 8px", borderRadius: 10, border: "1px solid rgba(0,0,0,.12)", fontWeight: 700, fontSize: 14 };
  const felt: React.CSSProperties = { width: "100%", boxSizing: "border-box", padding: "8px 10px", borderRadius: 8, border: "1px solid rgba(0,0,0,.18)", fontSize: 15, background: "#fff", color: "#0f172a" };
  return <div style={{ display: "grid", gap: 8 }}>
    <MobilSaldo kort={kort} liten={liten} />
    <div style={{ ...kort, display: "grid", gap: 6 }}><div style={{ ...liten, fontWeight: 600 }}>Jeg jobber som</div>
      <div style={{ display: "flex", gap: 6 }}><input list={FAG_LISTE_ID} value={fag} onChange={(e) => setFag(e.target.value)} placeholder="F.eks. Tømrer" style={{ ...felt, flex: 1 }} /><FagListe />
        {fag !== (t.fag ?? "") && <button style={{ ...knapp, flex: "none", background: "#2563eb", color: "#fff", border: "none" }} onClick={async () => { const r = await api("/tilgjengelighet/meg/fag", { method: "PUT", body: JSON.stringify({ fag }) }); setMelding(r.ok ? "✓ Fag lagret" : "Kunne ikke lagre"); hent(); }}>Lagre</button>}</div></div>
    {visKal ? <div style={{ ...kort }}><FerieKalender mobil lukk={() => { setVisKal(false); hent(); }} /></div> : <button style={{ ...knapp, flex: "none", padding: "14px 10px", fontSize: 16, background: "#2563eb", color: "#fff", border: "none" }} onClick={() => setVisKal(true)}>🗓 Søk om ferie / registrer fravær i kalender</button>}
    {false && !ny && <div style={{ display: "flex", gap: 8 }}><button style={{ ...knapp, background: "#2563eb", color: "#fff", border: "none" }} onClick={() => { setMelding(""); setNy({ type: "ferie", fra: idag, til: idag }); }}>🏖 Søk om ferie</button><button style={{ ...knapp, background: "#fff", color: "#0f172a" }} onClick={() => { setMelding(""); setNy({ type: "fravaer", fra: idag, til: idag }); }}>🤒 Registrer fravær</button></div>}
    {ny && <div style={{ ...kort, display: "grid", gap: 8 }}><b>{ny.type === "ferie" ? "Søk om ferie" : "Registrer fravær"}</b>
      <label style={{ ...liten, display: "grid", gap: 3 }}>Fra<input type="date" value={ny.fra} onChange={(e) => setNy({ ...ny, fra: e.target.value, til: ny.til < e.target.value ? e.target.value : ny.til })} style={felt} /></label>
      <label style={{ ...liten, display: "grid", gap: 3 }}>Til<input type="date" value={ny.til} min={ny.fra} onChange={(e) => setNy({ ...ny, til: e.target.value, halv: e.target.value === ny.fra ? ny.halv : false })} style={felt} /></label>
      {ny.type === "ferie" && ny.fra === ny.til && <label style={{ ...liten, display: "flex", gap: 8, alignItems: "center", fontSize: 15 }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={!!ny.halv} onChange={(e) => setNy({ ...ny, halv: e.target.checked })} /> Halv dag</label>}
      {ny.type === "fravaer" && <div style={liten}>Ikke skriv årsak (f.eks. sykdom). Arbeidsgiveren ser bare at du har fravær.</div>}
      <div style={{ display: "flex", gap: 8 }}><button style={{ ...knapp, background: "#2563eb", color: "#fff", border: "none" }} onClick={async () => { const r = await api("/tilgjengelighet/meg/fravaer", { method: "POST", body: JSON.stringify(ny) }); const x = await r.json().catch(() => ({})); if (!r.ok) { setMelding(x.feil ?? "Kunne ikke lagre"); return; } setMelding(ny.type === "ferie" ? "✓ Søknaden er sendt – du får svar når den er behandlet" : "✓ Fraværet er registrert"); setNy(null); hent(); }}>{ny.type === "ferie" ? "Send søknad" : "Registrer"}</button>
        <button style={{ ...knapp, background: "#fff", color: "#0f172a" }} onClick={() => setNy(null)}>Avbryt</button></div></div>}
    {melding && <div style={{ ...liten, fontWeight: 600 }}>{melding}</div>}
    {[...t.fravaer].sort((a, b) => b.fra.localeCompare(a.fra)).slice(0, 12).map((f) => <div key={f.id} style={{ ...kort, display: "flex", gap: 8, alignItems: "center", opacity: f.status === "avslatt" ? 0.55 : 1 }}>
      <span style={{ fontSize: 20 }}>{f.type === "ferie" ? "🏖" : f.type === "permisjon" ? "📅" : "🤒"}</span>
      <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 600 }}>{FRAVAER_NAVN[f.type]}</div><div style={liten}>{dTekst(f.fra)}{f.til !== f.fra ? ` – ${dTekst(f.til)}` : ""}{f.halv ? " (½ dag)" : ""}</div></div>
      <span style={{ fontSize: 10, fontWeight: 800, color: "#fff", padding: "2px 6px", borderRadius: 6, background: f.status === "sokt" ? "#f59e0b" : f.status === "avslatt" ? "#6b7280" : "#16a34a" }}>{f.status === "sokt" ? "VENTER PÅ GODKJENNING" : f.status === "avslatt" ? (f.type === "ferie" ? "FERIE AVVIST" : "AVVIST") : "GODKJENT"}</span>
      {f.kilde === "ansatt" && (f.status !== "godkjent" || f.type === "fravaer") && <button style={{ border: "none", background: "transparent", fontSize: 18, color: "#dc2626" }} aria-label="Slett" onClick={async () => { if (!confirm("Slette denne?")) return; await api(`/tilgjengelighet/meg/fravaer/${f.id}`, { method: "DELETE" }); hent(); }}>✕</button>}
    </div>)}
    {hmsAnsv && <div style={liten}>🦺 Du er HMS- og kursansvarlig – oversikten «HMS og kurs» finnes i portalen.</div>}
  </div>;
}

// Min profil: søknader om ferie som venter – for dem som godkjenner ferie (tilleggsrollen, ellers eier og admin)
// Eier/admin og de som godkjenner ferie: registrer ferie, permisjon eller fravær for en ansatt (godkjent med en gang), og se/fjern det som ligger fremover
function RegistrerFravaer({ personer, ferdig }: { personer: { id: string; navn: string }[]; ferdig: () => void }) {
  const [apen, setApen] = useState(false); const [f, setF] = useState<{ kontaktId: string; type: Fravaer["type"]; fra: string; til: string; halv: boolean; merknad: string }>({ kontaktId: "", type: "ferie", fra: "", til: "", halv: false, merknad: "" });
  const [liste, setListe] = useState<Fravaer[]>([]); const idag = new Date().toISOString().slice(0, 10);
  const hentListe = (id: string) => { if (!id) { setListe([]); return; } api(`/tilgjengelighet/${id}`).then((r) => (r.ok ? r.json() : null)).then((x) => setListe(((x?.fravaer ?? []) as Fravaer[]).filter((y) => y.til >= idag && y.status !== "avslatt").sort((a, b) => a.fra.localeCompare(b.fra)))).catch(() => {}); };
  if (!personer.length) return null;
  if (!apen) return <div><button className="secondary" style={{ padding: "2px 10px" }} onClick={() => setApen(true)}>＋ Registrer ferie eller fravær for en ansatt</button></div>;
  return <div style={{ display: "grid", gap: 6, padding: 8, border: "1px dashed var(--border)", borderRadius: 8 }}>
    <b>Registrer ferie eller fravær</b>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
      <label style={{ display: "grid", gap: 2 }}>Ansatt<select value={f.kontaktId} onChange={(e) => { setF({ ...f, kontaktId: e.target.value }); hentListe(e.target.value); }} style={{ width: "auto" }}><option value="">Velg …</option>{[...personer].sort((a, b) => a.navn.localeCompare(b.navn, "nb")).map((p) => <option key={p.id} value={p.id}>{p.navn}</option>)}</select></label>
      <label style={{ display: "grid", gap: 2 }}>Type<select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as Fravaer["type"] })} style={{ width: "auto" }}>{(["ferie", "permisjon", "fravaer"] as const).map((t) => <option key={t} value={t}>{FRAVAER_NAVN[t]}</option>)}</select></label>
      <label style={{ display: "grid", gap: 2 }}>Fra<input type="date" value={f.fra} onChange={(e) => setF({ ...f, fra: e.target.value, til: !f.til || f.til < e.target.value ? e.target.value : f.til })} /></label>
      <label style={{ display: "grid", gap: 2 }}>Til<input type="date" value={f.til} min={f.fra} onChange={(e) => setF({ ...f, til: e.target.value })} /></label>
      {f.fra && f.fra === f.til && <label style={{ display: "flex", gap: 6, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={f.halv} onChange={(e) => setF({ ...f, halv: e.target.checked })} /> ½ dag</label>}
      <label style={{ display: "grid", gap: 2, flex: 1, minWidth: 140 }}>Merknad (valgfritt)<input value={f.merknad} onChange={(e) => setF({ ...f, merknad: e.target.value })} /></label>
      <button disabled={!f.kontaktId || !f.fra} onClick={async () => { const r = await api(`/tilgjengelighet/${f.kontaktId}/fravaer`, { method: "POST", body: JSON.stringify({ type: f.type, fra: f.fra, til: f.til || f.fra, halv: f.halv, merknad: f.merknad || null }) });
        if (!r.ok) { alert(((await r.json().catch(() => ({}))) as any).feil ?? "Kunne ikke lagre"); return; } setF({ ...f, fra: "", til: "", halv: false, merknad: "" }); hentListe(f.kontaktId); ferdig(); }}>Lagre</button>
      <button className="secondary" onClick={() => { setApen(false); setListe([]); }}>Lukk</button>
    </div>
    {f.kontaktId && <div style={{ display: "grid", gap: 2, fontSize: 12 }}><span style={{ color: "var(--text-muted)" }}>Fremover:</span>{!liste.length ? <span style={{ color: "var(--text-muted)" }}>Ingen ferie eller fravær.</span> : liste.map((y) => <div key={y.id ?? y.fra} style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <span style={{ flex: 1 }}>{FRAVAER_NAVN[y.type]} · {dTekst(y.fra)}{y.til !== y.fra ? ` – ${dTekst(y.til)}` : ""}{y.halv ? " (½ dag)" : ""}{y.status === "sokt" ? " · søkt" : ""}</span>
      {y.id && <button className="secondary" style={{ padding: "0 8px" }} title="Fjern" onClick={async () => { if (!confirm("Fjerne dette?")) return; const r = await api(`/tilgjengelighet/${f.kontaktId}/fravaer/${y.id}`, { method: "DELETE" }); if (!r.ok) alert("Kunne ikke fjerne"); hentListe(f.kontaktId); ferdig(); }}>✕</button>}</div>)}</div>}
    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Registreres som godkjent. Den ansatte får beskjed i portalen og appen.</span>
  </div>;
}
function FerieGodkjenning() {
  const [d, setD] = useState<{ kan: boolean; soknader: (Fravaer & { kontaktId: string; navn: string; fag: string | null })[] } | null>(null);
  const [saldo, setSaldo] = useState<FerieSaldoT[]>([]); const aar = new Date().getFullYear();
  const hent = () => { api("/tilgjengelighet/soknader").then((r) => (r.ok ? r.json() : null)).then(setD).catch(() => {}); api(`/tilgjengelighet/ferie/saldo?aar=${aar}`).then((r) => (r.ok ? r.json() : null)).then((x) => setSaldo(x?.saldo ?? [])).catch(() => {}); };
  useEffect(() => { hent(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!d?.kan) return null; const overf = saldo.filter((x) => x.overforingStatus === "sokt");
  return <div style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}>
    <b>✅ Ferie å godkjenne{d.soknader.length + overf.length ? ` (${d.soknader.length + overf.length})` : ""}</b>
    {!d.soknader.length && !overf.length ? <span style={{ color: "var(--text-muted)" }}>Ingen søknader venter.</span> : d.soknader.map((f) => <div key={f.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <b style={{ minWidth: 150 }}>{f.navn}</b>{f.fag && <span style={{ color: "var(--text-muted)" }}>{f.fag}</span>}<span style={{ flex: 1 }}>{dTekst(f.fra)}{f.til !== f.fra ? ` – ${dTekst(f.til)}` : ""}{f.halv ? " (½ dag)" : ""}{(() => { const x = saldo.find((y) => y.kontaktId === f.kontaktId); return x ? <span style={{ color: x.igjenEtterSokt < 0 ? "#dc2626" : "var(--text-muted)" }}> · {tl(x.igjen)} dager igjen før denne{x.igjenEtterSokt < 0 ? " – ⚠ over saldo" : ""}</span> : null; })()}</span>
      <button style={{ padding: "2px 10px" }} onClick={async () => { const r = await api(`/tilgjengelighet/${f.kontaktId}/fravaer/${f.id}/svar`, { method: "POST", body: JSON.stringify({ godkjenn: true }) }); if (!r.ok) alert("Kunne ikke godkjenne"); hent(); }}>✓ Godkjenn</button>
      <button className="secondary" style={{ padding: "2px 10px" }} onClick={async () => { const r = await api(`/tilgjengelighet/${f.kontaktId}/fravaer/${f.id}/svar`, { method: "POST", body: JSON.stringify({ godkjenn: false }) }); if (!r.ok) alert("Kunne ikke avslå"); hent(); }}>Avslå</button></div>)}
    {overf.map((x) => <div key={x.kontaktId} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}><b style={{ minWidth: 150 }}>{x.navn}</b><span style={{ flex: 1 }}>Vil overføre <b>{tl(x.overforingSokt ?? 0)} dager</b> fra {x.aar} til {x.aar + 1} ({tl(x.igjen)} igjen, maks {x.maksOverforing})</span>
      <button style={{ padding: "2px 10px" }} onClick={async () => { await api(`/tilgjengelighet/ferie/overforing/${x.kontaktId}/svar`, { method: "POST", body: JSON.stringify({ aar: x.aar, godkjenn: true }) }); hent(); }}>✓ Godkjenn</button>
      <button className="secondary" style={{ padding: "2px 10px" }} onClick={async () => { await api(`/tilgjengelighet/ferie/overforing/${x.kontaktId}/svar`, { method: "POST", body: JSON.stringify({ aar: x.aar, godkjenn: false }) }); hent(); }}>Avslå</button></div>)}
    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Den ansatte får beskjed i portalen og på e-post når du svarer.</span>
    <RegistrerFravaer personer={saldo.map((x) => ({ id: x.kontaktId, navn: x.navn ?? "" }))} ferdig={hent} />
  </div>;
}

// ---------- Feriesaldo ----------
export type FerieSaldoT = { kontaktId: string; navn?: string; fag?: string | null; aar: number; rett: number; standard: boolean; ekstra60: boolean; overfortInn: number; tatt: number; planlagt: number; sokt: number; igjen: number; igjenEtterSokt: number;
  overforingSokt: number | null; overforingStatus: string | null; overfortUt: number; maksOverforing: number; notat: string | null };
const tl = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
// Linje som viser regnestykket: rett + overført − tatt − planlagt = igjen (søkt i tillegg)
export function SaldoLinje({ s }: { s: FerieSaldoT }) {
  return <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "baseline", fontSize: 13 }}>
    <span>Rett <b>{tl(s.rett)}</b>{s.ekstra60 ? " (inkl. 60+)" : ""}</span>{s.overfortInn > 0 && <span>+ overført <b>{tl(s.overfortInn)}</b></span>}
    <span>− tatt <b>{tl(s.tatt)}</b></span><span>− planlagt <b>{tl(s.planlagt)}</b></span>
    <span style={{ fontSize: 15 }}>= <b style={{ color: s.igjen < 0 ? "#dc2626" : "#166534" }}>{tl(s.igjen)} dager igjen</b></span>
    {s.sokt > 0 && <span style={{ color: "#b45309" }}>({tl(s.sokt)} søkt – {tl(s.igjenEtterSokt)} igjen om de godkjennes)</span>}
    {s.overfortUt > 0 && <span style={{ color: "var(--text-muted)" }}>· {tl(s.overfortUt)} overført til {s.aar + 1}</span>}
  </div>;
}
const AarVelger = ({ aar, sett }: { aar: number; sett: (n: number) => void }) => <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}><button className="secondary" style={{ padding: "0 8px" }} onClick={() => sett(aar - 1)}>◀</button><b>{aar}</b><button className="secondary" style={{ padding: "0 8px" }} onClick={() => sett(aar + 1)}>▶</button></span>;

// Ansatte → Åpne: feriesaldoen til personen (eier/admin kan endre rett, ekstra uke 60+ og overført fra året før)
export function AnsattFerie({ kontaktId, kanEndre }: { kontaktId: string; kanEndre: boolean }) {
  const [aar, setAar] = useState(new Date().getFullYear()); const [s, setS] = useState<FerieSaldoT | null>(null); const [melding, setMelding] = useState("");
  const hent = () => api(`/tilgjengelighet/ferie/${kontaktId}?aar=${aar}`).then((r) => (r.ok ? r.json() : null)).then((x) => setS(x?.saldo ?? null)).catch(() => {});
  useEffect(() => { hent(); }, [kontaktId, aar]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  const lagre = async (del: Record<string, unknown>) => { const r = await api(`/tilgjengelighet/ferie/${kontaktId}/${aar}`, { method: "PUT", body: JSON.stringify(del) }); const x = await r.json().catch(() => ({})); if (!r.ok) { setMelding(x.feil ?? "Kunne ikke lagre"); return; } setS(x); setMelding("✓ Lagret"); };
  return <div style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}>
    <div style={{ display: "flex", gap: 10, alignItems: "center" }}><b>🏖 Ferie</b><AarVelger aar={aar} sett={setAar} />{melding && <span>{melding}</span>}</div>
    <SaldoLinje s={s} />
    {kanEndre && <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
      <label style={{ display: "flex", gap: 4, alignItems: "center" }}>Rett i {aar}: <input key={`r${aar}${s.rett}`} type="number" min={0} max={60} defaultValue={s.standard ? "" : s.rett - (s.ekstra60 ? 5 : 0)} placeholder="standard" style={{ width: 80 }} onBlur={(e) => lagre({ rett: e.target.value === "" ? null : Number(e.target.value) })} /> dager</label>
      <label style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={s.ekstra60} onChange={(e) => lagre({ ekstra60: e.target.checked })} /> Ekstra ferieuke (fyller 60 i år eller eldre)</label>
      <label style={{ display: "flex", gap: 4, alignItems: "center" }}>Overført fra {aar - 1}: <input key={`o${aar}${s.overfortInn}`} type="number" min={0} step={0.5} defaultValue={s.overfortInn} style={{ width: 70 }} onBlur={(e) => { if (Number(e.target.value) !== s.overfortInn) lagre({ overfortInn: Number(e.target.value) }); }} /> dager (maks {s.maksOverforing})</label>
    </div>}
    <span style={{ fontSize: 12, color: "var(--text-muted)" }}>Ferieåret er kalenderåret. Dagene telles som arbeidsdager (ikke helg, helligdager eller friuker i turnusen).</span>
  </div>;
}

// Min profil: egen saldo, og søknad om å overføre ferie til neste år
export function MinFerieSaldo() {
  const [aar, setAar] = useState(new Date().getFullYear()); const [s, setS] = useState<FerieSaldoT | null>(null); const [over, setOver] = useState(""); const [melding, setMelding] = useState("");
  const hent = () => api(`/tilgjengelighet/ferie/meg?aar=${aar}`).then((r) => (r.ok ? r.json() : null)).then((x) => setS(x?.saldo ?? null)).catch(() => {});
  useEffect(() => { hent(); }, [aar]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!s) return null;
  return <div style={{ display: "grid", gap: 6, padding: 10, border: "1px solid var(--border)", borderRadius: 8, fontSize: 13 }}>
    <div style={{ display: "flex", gap: 10, alignItems: "center" }}><b>🏖 Feriesaldo</b><AarVelger aar={aar} sett={setAar} /></div>
    <SaldoLinje s={s} />
    {s.overforingStatus && <span>Overføring til {aar + 1}: <b>{tl(s.overforingSokt ?? 0)} dager</b> – {s.overforingStatus === "sokt" ? "⏳ venter på svar" : s.overforingStatus === "godkjent" ? "✓ godkjent" : "avslått"}</span>}
    {s.maksOverforing > 0 && s.igjenEtterSokt > 0 && s.overforingStatus !== "sokt" && <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>Søk om å overføre <input type="number" min={0.5} step={0.5} max={Math.min(s.maksOverforing, s.igjenEtterSokt)} value={over} onChange={(e) => setOver(e.target.value)} style={{ width: 70 }} /> dager til {aar + 1} (maks {tl(Math.min(s.maksOverforing, s.igjenEtterSokt))})
      <button className="secondary" disabled={!(Number(over) > 0)} onClick={async () => { const r = await api("/tilgjengelighet/ferie/meg/overforing", { method: "POST", body: JSON.stringify({ aar, dager: Number(over) }) }); const x = await r.json().catch(() => ({})); if (!r.ok) { setMelding(x.feil ?? "Kunne ikke sende"); return; } setS(x); setOver(""); setMelding("✓ Søknaden er sendt"); }}>Send</button>{melding && <span>{melding}</span>}</div>}
  </div>;
}
function MobilSaldo({ kort, liten }: { kort: React.CSSProperties; liten: React.CSSProperties }) {
  const [s, setS] = useState<FerieSaldoT | null>(null);
  useEffect(() => { api("/tilgjengelighet/ferie/meg").then((r) => (r.ok ? r.json() : null)).then((x) => setS(x?.saldo ?? null)).catch(() => {}); }, []);
  if (!s) return null;
  return <div style={{ ...kort, display: "flex", alignItems: "center", gap: 10 }}><span style={{ fontSize: 26 }}>🏖</span><div style={{ flex: 1 }}><div style={{ fontWeight: 800, fontSize: 18 }}>{tl(s.igjen)} feriedager igjen</div>
    <div style={liten}>{s.aar}: rett {tl(s.rett)}{s.overfortInn ? ` + ${tl(s.overfortInn)} overført` : ""} − {tl(s.tatt)} tatt − {tl(s.planlagt)} planlagt{s.sokt ? ` · ${tl(s.sokt)} søkt` : ""}</div></div></div>;
}

// ---------- Ferie-kalender: dra over dagene for å velge periode, se godkjent og søkt ferie, helg og helligdager ----------
function paaskeDag(aar: number) { const a = aar % 19, b = Math.floor(aar / 100), c = aar % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mnd = Math.floor((h + l - 7 * m + 114) / 31), dag = ((h + l - 7 * m + 114) % 31) + 1; return Date.UTC(aar, mnd - 1, dag); }
const HELLIG = new Map<number, Set<string>>();
export function erHelligdag(d: string) { const aar = +d.slice(0, 4); let s = HELLIG.get(aar); if (!s) { const p = paaskeDag(aar); const x = (n: number) => new Date(p + n * 864e5).toISOString().slice(0, 10);
  s = new Set([`${aar}-01-01`, `${aar}-05-01`, `${aar}-05-17`, `${aar}-12-25`, `${aar}-12-26`, x(-3), x(-2), x(0), x(1), x(39), x(49), x(50)]); HELLIG.set(aar, s); } return s.has(d); }
// Teller som feriedag: personens arbeidsdag – egen arbeidstid per ukedag (ellers man–fre), ikke helligdag og ikke fri-uke i turnusen (som serveren)
export function erFeriedag(t: Tilgj | null | undefined, d: string) {
  if (erHelligdag(d)) return false; const i = ukedagIdx(d); const e = t?.arbeidstid?.[i]; if (e != null ? e <= 0 : i >= 5) return false;
  if (friITurnus(t?.turnus, d)) return false;
  return true;
}
const isoD = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
export function FerieKalender({ lukk, mobil = false }: { lukk?: () => void; mobil?: boolean }) {
  const [t, setT] = useState<Tilgj | null>(null); const [saldo, setSaldo] = useState<FerieSaldoT | null>(null);
  const [saldoAar, setSaldoAar] = useState<Map<number, FerieSaldoT>>(new Map()); // saldo for hvert år søknaden berører
  const [mnd, setMnd] = useState(() => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const [valg, setValg] = useState<{ fra: string; til: string } | null>(null); const anker = useRef<string | null>(null); const [drar, setDrar] = useState(false);
  const [type, setType] = useState<"ferie" | "fravaer">("ferie"); const [halv, setHalv] = useState(false); const [melding, setMelding] = useState(""); const [sender, setSender] = useState(false);
  const hent = () => { setSaldoAar(new Map()); api("/tilgjengelighet/meg").then((r) => (r.ok ? r.json() : null)).then((x) => x && setT(x)).catch(() => {}); api("/tilgjengelighet/ferie/meg").then((r) => (r.ok ? r.json() : null)).then((x) => setSaldo(x?.saldo ?? null)).catch(() => {}); };
  useEffect(() => { hent(); }, []);
  const maaneder = mobil ? [mnd] : [mnd, new Date(mnd.getFullYear(), mnd.getMonth() + 1, 1)];
  const idag = isoD(new Date());
  const status = (d: string) => (t?.fravaer ?? []).find((f) => f.status !== "avslatt" && d >= f.fra && d <= f.til);
  const velgTil = (d: string) => { const a = anker.current; if (!a) return; setValg(a <= d ? { fra: a, til: d } : { fra: d, til: a }); };
  const datoFra = (e: { clientX: number; clientY: number }) => (document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null)?.closest("[data-dato]")?.getAttribute("data-dato") ?? null;
  useEffect(() => { if (!drar) return; const flytt = (e: PointerEvent) => { const d = datoFra(e); if (d) velgTil(d); }; const slipp = () => setDrar(false);
    window.addEventListener("pointermove", flytt); window.addEventListener("pointerup", slipp); return () => { window.removeEventListener("pointermove", flytt); window.removeEventListener("pointerup", slipp); }; }, [drar]); // eslint-disable-line react-hooks/exhaustive-deps
  const arbeidsdager = (() => { if (!valg) return 0; if (valg.fra === valg.til && halv) return erFeriedag(t, valg.fra) ? 0.5 : 0; let n = 0; for (let x = new Date(valg.fra + "T12:00:00"); isoD(x) <= valg.til; x.setDate(x.getDate() + 1)) if (erFeriedag(t, isoD(x))) n++; return n; })();
  // Feriedagene fordelt på år – en ferie over årsskiftet trekkes fra hvert års saldo (som på serveren)
  const perAar: [number, number][] = (() => { if (!valg) return []; const m = new Map<number, number>(); const legg = (d: string, n: number) => m.set(+d.slice(0, 4), (m.get(+d.slice(0, 4)) ?? 0) + n);
    if (valg.fra === valg.til && halv) { if (erFeriedag(t, valg.fra)) legg(valg.fra, 0.5); } else for (let x = new Date(valg.fra + "T12:00:00"); isoD(x) <= valg.til; x.setDate(x.getDate() + 1)) if (erFeriedag(t, isoD(x))) legg(isoD(x), 1);
    return [...m.entries()].sort((a, b) => a[0] - b[0]); })();
  useEffect(() => { for (const [y] of perAar) if (!saldoAar.has(y)) api(`/tilgjengelighet/ferie/meg?aar=${y}`).then((r) => (r.ok ? r.json() : null)).then((x) => { if (x?.saldo) setSaldoAar((m) => new Map(m).set(y, x.saldo)); }).catch(() => {}); },
    [perAar.map((x) => x[0]).join(","), saldoAar]); // eslint-disable-line react-hooks/exhaustive-deps
  const send = async () => { if (!valg) return; setSender(true); setMelding("");
    try { const r = await api("/tilgjengelighet/meg/fravaer", { method: "POST", body: JSON.stringify({ type, fra: valg.fra, til: valg.til, halv: type === "ferie" && valg.fra === valg.til && halv }) }); const x = await r.json().catch(() => ({}));
      if (!r.ok) { setMelding(x.feil ?? "Kunne ikke sende"); return; } setMelding(type === "ferie" ? "✓ Søknaden er sendt – den står som «Venter på godkjenning» til den er behandlet" : "✓ Fraværet er registrert"); setValg(null); setHalv(false); hent(); } finally { setSender(false); } };
  const celle = mobil ? 44 : 36;
  return <div style={{ display: "grid", gap: 10, fontSize: 13, userSelect: "none" }}>
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
      <div style={{ display: "flex", borderRadius: 999, border: "1px solid var(--border)", overflow: "hidden" }}>
        <button className={type === "ferie" ? undefined : "secondary"} style={{ borderRadius: 0, border: 0, padding: "6px 14px" }} onClick={() => setType("ferie")}>🏖 Ferie</button>
        <button className={type === "fravaer" ? undefined : "secondary"} style={{ borderRadius: 0, border: 0, padding: "6px 14px" }} onClick={() => { setType("fravaer"); setHalv(false); }}>🤒 Fravær</button></div>
      {saldo && <span style={{ fontWeight: 700, color: saldo.igjen < 0 ? "#dc2626" : "#166534" }}>{tlF(saldo.igjen)} feriedager igjen i {saldo.aar}{saldo.sokt ? ` (${tlF(saldo.sokt)} venter)` : ""}</span>}
      <span style={{ flex: 1 }} />{lukk && <button className="secondary" onClick={lukk}>Lukk</button>}
    </div>
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}><button className="secondary" style={{ padding: "2px 10px" }} onClick={() => setMnd(new Date(mnd.getFullYear(), mnd.getMonth() - 1, 1))}>◀</button>
      <span style={{ flex: 1, textAlign: "center", color: "var(--text-muted)" }}>Trykk på en dag – eller hold inne og dra over flere dager</span>
      <button className="secondary" style={{ padding: "2px 10px" }} onClick={() => setMnd(new Date(mnd.getFullYear(), mnd.getMonth() + 1, 1))}>▶</button></div>
    <div style={{ display: "flex", gap: 18, flexWrap: "wrap", justifyContent: "center", touchAction: "none" }}>
      {maaneder.map((m) => { const forste = (m.getDay() + 6) % 7; const antall = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
        return <div key={m.toISOString()}><div style={{ textAlign: "center", fontWeight: 800, marginBottom: 4, textTransform: "capitalize" }}>{m.toLocaleDateString("nb-NO", { month: "long", year: "numeric" })}</div>
          <div style={{ display: "grid", gridTemplateColumns: `repeat(7, ${celle}px)`, gap: 3 }}>
            {["Ma", "Ti", "On", "To", "Fr", "Lø", "Sø"].map((n, i) => <div key={n} style={{ textAlign: "center", fontSize: 11, fontWeight: 700, color: i > 4 ? "#b45309" : "var(--text-muted)" }}>{n}</div>)}
            {Array.from({ length: forste }).map((_, i) => <div key={`t${i}`} />)}
            {Array.from({ length: antall }).map((_, i) => { const d = isoD(new Date(m.getFullYear(), m.getMonth(), i + 1)); const f = status(d); const valgt = !!valg && d >= valg.fra && d <= valg.til; const fri = !erFeriedag(t, d);
              const bg = valgt && !fri ? "#2563eb" : f ? (f.status === "sokt" ? "#fde68a" : f.type === "ferie" ? "#93c5fd" : "#fdba74") : fri ? "rgba(148,163,184,.18)" : "var(--card-bg, #fff)";
              return <div key={d} data-dato={d} title={f ? `${FRAVAER_NAVN[f.type]} – ${STATUS_NAVN[f.status ?? "godkjent"]}${f.halv ? " (½ dag)" : ""}` : erHelligdag(d) ? "Helligdag" : fri ? "Fri" : undefined}
                onPointerDown={(e) => { e.preventDefault(); anker.current = d; setValg({ fra: d, til: d }); setHalv(false); setDrar(true); }}
                style={{ height: celle, display: "flex", alignItems: "center", justifyContent: "center", borderRadius: 8, cursor: "pointer", fontWeight: d === idag ? 900 : 600, position: "relative",
                  background: bg, color: valgt && !fri ? "#fff" : d < idag ? "var(--text-muted)" : fri && !f ? "#b45309" : "var(--text)", border: d === idag || (valgt && fri) ? "2px solid #2563eb" : "1px solid var(--border)" }}>
                {i + 1}{f && !valgt && <span style={{ position: "absolute", bottom: 1, fontSize: 9 }}>{f.status === "sokt" ? "⏳" : f.type === "ferie" ? "🏖" : "•"}</span>}</div>; })}
          </div></div>; })}
    </div>
    <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontSize: 11, color: "var(--text-muted)", justifyContent: "center" }}>
      <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#93c5fd", borderRadius: 2 }} /> Godkjent ferie</span><span><span style={{ display: "inline-block", width: 10, height: 10, background: "#fde68a", borderRadius: 2 }} /> Venter på godkjenning</span>
      <span><span style={{ display: "inline-block", width: 10, height: 10, background: "#fdba74", borderRadius: 2 }} /> Fravær</span><span><span style={{ display: "inline-block", width: 10, height: 10, background: "rgba(148,163,184,.4)", borderRadius: 2 }} /> Fri / helligdag</span></div>
    {valg && <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: 10, borderRadius: 10, background: "rgba(37,99,235,.07)", border: "1px solid rgba(37,99,235,.3)" }}>
      <b>{dTekst(valg.fra)}{valg.til !== valg.fra ? ` – ${dTekst(valg.til)}` : ""}</b>
      {type === "ferie" && <span>{tlF(arbeidsdager)} {arbeidsdager === 1 ? "feriedag" : "feriedager"}{perAar.map(([y, n]) => { const s = saldoAar.get(y); if (!s) return "";
        return perAar.length > 1 ? ` · ${y}: ${tlF(n)}, ${tlF(s.igjenEtterSokt - n)} igjen etterpå` : ` · ${tlF(s.igjenEtterSokt - n)} igjen etterpå${y !== new Date().getFullYear() ? ` (${y})` : ""}`; }).join("")}</span>}
      {type === "ferie" && valg.fra === valg.til && <label style={{ display: "flex", gap: 4, alignItems: "center" }}><input type="checkbox" style={{ width: "auto" }} checked={halv} onChange={(e) => setHalv(e.target.checked)} /> Halv dag</label>}
      {type === "fravaer" && <span style={{ color: "var(--text-muted)" }}>Ikke skriv årsak (f.eks. sykdom) – arbeidsgiveren ser bare at du har fravær.</span>}
      <span style={{ flex: 1 }} /><button className="secondary" onClick={() => setValg(null)}>Avbryt</button>
      <button disabled={sender} onClick={send} style={{ fontWeight: 800 }}>{type === "ferie" ? "Send søknad om ferie" : "Registrer fravær"}</button></div>}
    {melding && <div style={{ fontWeight: 600 }}>{melding}</div>}
  </div>;
}
const tlF = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
