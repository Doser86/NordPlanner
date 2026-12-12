// «Endre arbeidstid» i prosjektplanleggeren – som i MS Project: månedskalender med forklaring, fanen Unntak (navngitte perioder som er fri
// eller arbeid, f.eks. fellesferie, romjul eller en lørdag med arbeid) og fanen Arbeidsuker (arbeidstid og pause per ukedag).
// Norske helligdager ligger alltid i kalenderen av seg selv; vil man jobbe en helligdag, legges den inn som et unntak med arbeid.
import { useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { arbeidsukeAv, datoerI, helligdager, iso, Kalender, unntakAv, type PlanData, type PlanUnntak } from "./planMotor";
import type { Intervall } from "./planTid";

const UKEDAG = [[1, "Mandag"], [2, "Tirsdag"], [3, "Onsdag"], [4, "Torsdag"], [5, "Fredag"], [6, "Lørdag"], [0, "Søndag"]] as const;
const CSS = ".pat-f{min-width:0}.pat-f input,.pat-f select{width:100%;min-width:0;max-width:100%;box-sizing:border-box}";
const kl = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const min = (s: string) => { const m = /^(\d{1,2}):(\d{2})/.exec(s); return m ? Math.min(1440, +m[1] * 60 + +m[2]) : NaN; };
const timer = (l: Intervall[]) => l.reduce((n, [a, b]) => n + b - a, 0) / 60;
const tTekst = (t: number) => `${String(Math.round(t * 100) / 100).replace(".", ",")} t`;
const dTekst = (s: string) => (s ? new Date(`${s}T12:00:00`).toLocaleDateString("nb-NO", { day: "2-digit", month: "2-digit", year: "numeric" }) : "");
// Én rad i Arbeidsuker: fra–til med én pause (flere perioder fra en importert kalender vises som første start, siste slutt og første pause)
type UkeRad = { arbeid: boolean; fra: string; til: string; pFra: string; pTil: string };
const tilRad = (l: Intervall[]): UkeRad => !l.length ? { arbeid: false, fra: "07:00", til: "15:00", pFra: "11:00", pTil: "11:30" }
  : { arbeid: true, fra: kl(l[0][0]), til: kl(l[l.length - 1][1]), pFra: l.length > 1 ? kl(l[0][1]) : "", pTil: l.length > 1 ? kl(l[1][0]) : "" };
function fraRad(r: UkeRad): Intervall[] | string {
  if (!r.arbeid) return []; const a = min(r.fra), b = min(r.til); if (!(b > a)) return "Til må være etter fra";
  if (!r.pFra && !r.pTil) return [[a, b]]; const p = min(r.pFra), q = min(r.pTil); if (!(p > a && q > p && b > q)) return "Pausen må ligge inne i arbeidstiden";
  return [[a, p], [q, b]];
}

export default function PlanArbeidstid({ d, kan, sisteDato, lukk, lagre }: { d: PlanData; kan: boolean; sisteDato: string; lukk: () => void; lagre: (unntak: PlanUnntak[], uke: Record<number, Intervall[]> | null) => void }) {
  const [fane, setFane] = useState<"unntak" | "uker">("unntak");
  const [rader, setRader] = useState<PlanUnntak[]>(() => unntakAv(d).map((u) => ({ ...u })));
  const start0 = arbeidsukeAv(d);
  const [uke, setUke] = useState<Record<number, UkeRad>>(() => Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((u) => [u, tilRad(start0[u] ?? [])])));
  const [endretUke, setEndretUke] = useState<Set<number>>(new Set());
  const [mnd, setMnd] = useState(() => { const s = new Date(`${d.prosjektStart}T12:00:00`); return new Date(s.getFullYear(), s.getMonth(), 1); });
  const [valgtDag, setValgtDag] = useState<string | null>(null);
  // Arbeidsuken slik den lagres: ukedager som ikke er endret, beholder periodene sine (også flere enn to fra en importert kalender)
  const ukeUt = useMemo(() => { const ut: Record<number, Intervall[]> = {}; const feil: string[] = [];
    for (const [u, navn] of UKEDAG) { if (!endretUke.has(u)) { ut[u] = start0[u] ?? []; continue; } const v = fraRad(uke[u]); if (typeof v === "string") { feil.push(`${navn}: ${v}`); ut[u] = start0[u] ?? []; } else ut[u] = v; }
    if (![0, 1, 2, 3, 4, 5, 6].some((u) => ut[u].length)) feil.push("Minst én ukedag må være arbeidsdag");
    return { ut, feil }; }, [uke, endretUke]); // eslint-disable-line react-hooks/exhaustive-deps
  const vanlig = [1, 2, 3, 4, 5, 6, 0].map((u) => ukeUt.ut[u]).find((l) => l.length) ?? [[420, 900] as Intervall];
  const radFeil = rader.map((r) => !r.navn.trim() ? "Mangler navn" : !/^\d{4}-\d{2}-\d{2}$/.test(r.fra) ? "Mangler start" : (r.til || r.fra) < r.fra ? "Slutt er før start" : datoerI(r.fra, r.til || r.fra).length >= 3700 ? "For lang periode" : null);
  const kal = useMemo(() => new Kalender(d.prosjektStart, [], { uke: ukeUt.ut, unntak: rader.filter((_, i) => !radFeil[i]) }), [rader, ukeUt]); // eslint-disable-line react-hooks/exhaustive-deps
  const egneDag = useMemo(() => { const m = new Map<string, PlanUnntak>(); for (const [i, r] of rader.entries()) if (!radFeil[i]) for (const k of datoerI(r.fra, r.til || r.fra)) m.set(k, r); return m; }, [rader]); // eslint-disable-line react-hooks/exhaustive-deps
  const aar = useMemo(() => { const a = Number(d.prosjektStart.slice(0, 4)), b = Math.max(a, Number((sisteDato || d.prosjektStart).slice(0, 4))); return Array.from({ length: Math.min(12, b - a + 1) }, (_, i) => a + i); }, [d.prosjektStart, sisteDato]);
  const hellig = useMemo(() => aar.flatMap((y) => [...helligdager(y)].map(([k, v]) => ({ k, v }))).sort((a, b) => a.k.localeCompare(b.k)), [aar]);

  const sett = (i: number, p: Partial<PlanUnntak>) => setRader((l) => l.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const nyRad = (p: Partial<PlanUnntak> = {}) => { const k = valgtDag ?? d.prosjektStart; setRader((l) => [...l, { navn: "", fra: k, til: k, ...p }]); setFane("unntak"); };
  const status = (k: string): [string, string] => { const e = egneDag.get(k); const h = helligdager(Number(k.slice(0, 4))).get(k);
    if (e?.tider?.length) return ["arbeid", `${e.navn} – arbeid ${e.tider.map(([a, b]) => `${kl(a)}–${kl(b)}`).join(", ")}`];
    if (h) return ["hellig", `${h} – fri`]; if (e) return ["egen", `${e.navn} – fri`];
    const u = ukeUt.ut[new Date(`${k}T12:00:00`).getDay()] ?? []; return u.length ? ["", `Arbeidsdag ${u.map(([a, b]) => `${kl(a)}–${kl(b)}`).join(", ")} (${tTekst(timer(u))})`] : ["helg", "Ikke arbeidsdag"]; };
  const FARGE: Record<string, string> = { "": "transparent", helg: "rgba(100,116,139,0.18)", hellig: "rgba(245,158,11,0.32)", egen: "rgba(59,130,246,0.28)", arbeid: "rgba(34,197,94,0.3)" };
  const forste = new Date(mnd.getFullYear(), mnd.getMonth(), 1); const s0 = new Date(forste); s0.setDate(s0.getDate() - ((s0.getDay() + 6) % 7));
  const dager = Array.from({ length: 42 }, (_, k) => { const x = new Date(s0); x.setDate(s0.getDate() + k); return x; });
  const kanLagre = kan && !radFeil.some(Boolean) && !ukeUt.feil.length;
  const th: CSSProperties = { textAlign: "left", fontSize: 12, color: "var(--text-muted)", fontWeight: 700, padding: "4px 6px", borderBottom: "1px solid var(--border)" };
  const td: CSSProperties = { padding: "3px 6px", borderBottom: "1px solid var(--border)", verticalAlign: "middle" };
  const faneKnapp = (k: typeof fane, t: string) => <button type="button" className={fane === k ? undefined : "secondary"} onClick={() => setFane(k)} style={{ padding: "5px 14px", fontSize: 13 }}>{t}</button>;

  return createPortal(<div onClick={lukk} style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,0.45)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: 12 }}>
    <style>{CSS}</style>
    <div onClick={(e) => e.stopPropagation()} className="card" style={{ margin: 0, width: "min(1080px, 100%)", maxHeight: "calc(100vh - 24px)", overflowY: "auto", display: "grid", gap: 12, minWidth: 0 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}><b style={{ fontSize: 17 }}>🗓 Endre arbeidstid</b><span style={{ flex: 1 }} /><button className="secondary" onClick={lukk}>✕</button></div>
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 190px) minmax(0, 1fr) minmax(0, 260px)", gap: 14, alignItems: "start" }}>
        <div style={{ display: "grid", gap: 6, fontSize: 12.5 }}><b style={{ fontSize: 12, textTransform: "uppercase", color: "var(--text-muted)" }}>Forklaring</b>
          {([["", "Arbeidsdag"], ["helg", "Ikke arbeidsdag"], ["hellig", "Norsk helligdag"], ["egen", "Unntak – fri"], ["arbeid", "Unntak – arbeid"]] as const).map(([k, t]) =>
            <div key={k} style={{ display: "flex", gap: 8, alignItems: "center" }}><span style={{ width: 22, height: 16, borderRadius: 4, border: "1px solid var(--border)", background: FARGE[k] }} />{t}</div>)}
          <div style={{ color: "var(--text-muted)", marginTop: 6 }}>Klikk en dag for å se arbeidstiden. «＋ Nytt unntak» starter på dagen du har valgt.</div></div>
        <div style={{ display: "grid", gap: 6, minWidth: 0 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "center" }}><button className="secondary" onClick={() => setMnd(new Date(mnd.getFullYear(), mnd.getMonth() - 1, 1))}>◀</button>
            <b style={{ minWidth: 150, textAlign: "center", textTransform: "capitalize" }}>{mnd.toLocaleDateString("nb-NO", { month: "long", year: "numeric" })}</b>
            <button className="secondary" onClick={() => setMnd(new Date(mnd.getFullYear(), mnd.getMonth() + 1, 1))}>▶</button></div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", border: "1px solid var(--border)", borderRadius: 8, overflow: "hidden" }}>
            {["Ma", "Ti", "On", "To", "Fr", "Lø", "Sø"].map((x) => <div key={x} style={{ background: "#0f172a", color: "#fff", fontSize: 12, fontWeight: 700, padding: 4, textAlign: "center" }}>{x}</div>)}
            {dager.map((x) => { const k = iso(x); const [st, tekst] = status(k); const ute = x.getMonth() !== mnd.getMonth();
              return <button key={k} type="button" onClick={() => setValgtDag(k)} title={`${dTekst(k)}: ${tekst}`} style={{ all: "unset", cursor: "pointer", boxSizing: "border-box", height: 34, display: "flex", alignItems: "center", justifyContent: "center", borderTop: "1px solid var(--border)", borderLeft: "1px solid var(--border)",
                background: FARGE[st], opacity: ute ? 0.4 : 1, fontWeight: egneDag.has(k) ? 800 : 500, textDecoration: egneDag.has(k) ? "underline" : undefined, outline: valgtDag === k ? "2px solid #2563eb" : undefined, outlineOffset: -2, fontSize: 13 }}>{x.getDate()}</button>; })}
          </div></div>
        <div style={{ fontSize: 13, display: "grid", gap: 6, minWidth: 0 }}>{valgtDag ? <><b>{new Date(`${valgtDag}T12:00:00`).toLocaleDateString("nb-NO", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b><span>{status(valgtDag)[1]}</span>
          <span style={{ color: "var(--text-muted)", fontSize: 12 }}>{kal.erArbeidsdag(valgtDag) ? "Regnes som arbeidsdag i planen." : "Regnes som fri i planen."}</span></> : <span style={{ color: "var(--text-muted)" }}>Ingen dag valgt.</span>}</div>
      </div>
      <div style={{ display: "flex", gap: 6 }}>{faneKnapp("unntak", "Unntak")}{faneKnapp("uker", "Arbeidsuker")}</div>
      {fane === "unntak" ? <div style={{ display: "grid", gap: 10, minWidth: 0 }}>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", minWidth: 640 }}>
          <colgroup><col /><col style={{ width: 150 }} /><col style={{ width: 150 }} /><col style={{ width: 120 }} /><col style={{ width: 170 }} /><col style={{ width: 44 }} /></colgroup>
          <thead><tr><th style={th}>Navn</th><th style={th}>Start</th><th style={th}>Slutt</th><th style={th}>Type</th><th style={th}>Arbeidstid</th><th style={th} /></tr></thead>
          <tbody>{rader.map((r, i) => <tr key={i}>
            <td style={td} className="pat-f"><input value={r.navn} disabled={!kan} onChange={(e) => sett(i, { navn: e.target.value })} placeholder="Navn på unntaket" /></td>
            <td style={td} className="pat-f"><input type="date" value={r.fra} disabled={!kan} onChange={(e) => sett(i, { fra: e.target.value, til: r.til && r.til >= e.target.value ? r.til : e.target.value })} /></td>
            <td style={td} className="pat-f"><input type="date" value={r.til || r.fra} disabled={!kan} onChange={(e) => sett(i, { til: e.target.value })} /></td>
            <td style={td} className="pat-f"><select value={r.tider?.length ? "arbeid" : "fri"} disabled={!kan} onChange={(e) => sett(i, { tider: e.target.value === "arbeid" ? vanlig : null })}><option value="fri">Fri</option><option value="arbeid">Arbeid</option></select></td>
            <td style={{ ...td, fontSize: 12.5, color: "var(--text-muted)" }}>{radFeil[i] ? <span style={{ color: "#b91c1c", fontWeight: 700 }}>{radFeil[i]}</span> : r.tider?.length ? r.tider.map(([a, b]) => `${kl(a)}–${kl(b)}`).join(", ") : `${datoerI(r.fra, r.til || r.fra).length} dager`}</td>
            <td style={td}>{kan && <button className="secondary" title="Fjern unntaket" style={{ padding: "2px 8px", color: "#dc2626" }} onClick={() => setRader((l) => l.filter((_, j) => j !== i))}>🗑</button>}</td></tr>)}
            {!rader.length && <tr><td colSpan={6} style={{ ...td, color: "var(--text-muted)", fontSize: 13 }}>Ingen egne unntak. Helg og norske helligdager er fri av seg selv.</td></tr>}</tbody></table></div>
        {kan && <div><button onClick={() => nyRad()}>＋ Nytt unntak</button></div>}
        <details><summary style={{ cursor: "pointer", fontSize: 13, fontWeight: 700 }}>Norske helligdager {aar[0]}{aar.length > 1 ? `–${aar[aar.length - 1]}` : ""} (ligger inne av seg selv)</summary>
          <div style={{ overflowX: "auto", marginTop: 6 }}><table style={{ width: "100%", borderCollapse: "collapse", minWidth: 480 }}><tbody>{hellig.map(({ k, v }) => { const e = egneDag.get(k); const jobb = !!e?.tider?.length;
            return <tr key={k}><td style={{ ...td, width: 130 }}>{dTekst(k)}</td><td style={td}>{v}</td><td style={{ ...td, color: "var(--text-muted)", fontSize: 12.5 }}>{new Date(`${k}T12:00:00`).toLocaleDateString("nb-NO", { weekday: "long" })}</td>
              <td style={{ ...td, textAlign: "right" }}>{jobb ? <span style={{ fontSize: 12.5, fontWeight: 700, color: "#15803d" }}>Arbeid (unntak)</span> : kan && <button className="secondary" style={{ padding: "2px 10px", fontSize: 12.5 }} onClick={() => setRader((l) => [...l, { navn: `${v} – arbeid`, fra: k, til: k, tider: vanlig }])}>Jobb denne dagen</button>}</td></tr>; })}</tbody></table></div></details>
      </div> : <div style={{ display: "grid", gap: 8, minWidth: 0 }}>
        <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", minWidth: 620 }}>
          <colgroup><col style={{ width: 120 }} /><col style={{ width: 90 }} /><col /><col /><col /><col /><col style={{ width: 80 }} /></colgroup>
          <thead><tr><th style={th}>Ukedag</th><th style={th}>Arbeidsdag</th><th style={th}>Fra</th><th style={th}>Til</th><th style={th}>Pause fra</th><th style={th}>Pause til</th><th style={th}>Timer</th></tr></thead>
          <tbody>{UKEDAG.map(([u, navn]) => { const r = uke[u]; const set = (p: Partial<UkeRad>) => { setUke((x) => ({ ...x, [u]: { ...x[u], ...p } })); setEndretUke((x) => new Set(x).add(u)); };
            return <tr key={u}><td style={{ ...td, fontWeight: 700 }}>{navn}</td><td style={td}><input type="checkbox" checked={r.arbeid} disabled={!kan} onChange={(e) => set({ arbeid: e.target.checked })} /></td>
              {(["fra", "til", "pFra", "pTil"] as const).map((f) => <td key={f} style={td} className="pat-f"><input type="time" step={300} value={r[f]} disabled={!kan || !r.arbeid} onChange={(e) => set({ [f]: e.target.value })} /></td>)}
              <td style={{ ...td, fontSize: 13 }}>{tTekst(timer(ukeUt.ut[u]))}</td></tr>; })}</tbody></table></div>
        <div style={{ fontSize: 12.5, color: "var(--text-muted)" }}>La pausefeltene stå tomme for arbeidsdager uten pause. {d.kalenderTid ? `Planen regnes i timer: én dag i varighetene er fortsatt ${tTekst((d.dagMin ?? 480) / 60)}.` : "Arbeidstimer per dag i planen settes til timene på den første arbeidsdagen i uken."}</div>
        {endretUke.size > 0 && [...new Set([1, 2, 3, 4, 5, 6, 0].filter((u) => ukeUt.ut[u].length).map((u) => timer(ukeUt.ut[u])))].length > 1 && <div style={{ fontSize: 12.5, color: "#92400e" }}>Arbeidsdagene har ulikt antall timer. Det regnes riktig når planen regnes i timer (🕐 Planlegg i timer); ellers teller hver arbeidsdag som én dag.</div>}
      </div>}
      {ukeUt.feil.length > 0 && <div style={{ fontSize: 13, color: "#b91c1c", fontWeight: 600 }}>{ukeUt.feil.join(" · ")}</div>}
      <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}><button className="secondary" onClick={lukk}>Avbryt</button>
        {kan && <button disabled={!kanLagre} onClick={() => lagre([...rader].map((r) => ({ navn: r.navn.trim(), fra: r.fra, til: r.til || r.fra, ...(r.tider?.length ? { tider: r.tider } : {}) })).sort((a, b) => a.fra.localeCompare(b.fra)), endretUke.size ? ukeUt.ut : null)}>OK</button>}</div>
    </div></div>, document.body);
}
