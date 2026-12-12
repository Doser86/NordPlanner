// Planmotor i minutter langs arbeidskalenderen – samme regning som MS Project:
// arbeidstid per ukedag og unntak (helligdager, egne dager), varighet og forsinkelse i arbeidsminutter (én «dag» = minutter per dag i planen),
// FS/SS/FF/SF, begrensninger med klokkeslett, faktisk start/slutt, manuelt planlagte aktiviteter, sammendrag, slakk og fri slakk,
// egne kalendere per ressurs (underentreprenør) og ressursutjevning (forsinkelse per aktivitet).
// Tid regnes som «naiv lokal tid» i millisekunder (UTC-regning uten tidssone), så sommertid aldri flytter noe.
export type Intervall = [number, number]; // minutter fra midnatt
export type KalenderDef = { uid: number; navn: string; uker: Record<number, Intervall[]>; unntak: { fra: string; til: string; tider: Intervall[]; navn?: string }[] }; // uker: 0 = søndag … 6 = lørdag
export type Tid = number; // ms
const MIN = 60_000, DAG = 86_400_000;
export const tilTid = (s: string): Tid => { const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s); if (!m) return NaN; return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0)); };
export const fraTid = (t: Tid) => new Date(t).toISOString().slice(0, 19);
export const datoAv = (t: Tid) => new Date(t).toISOString().slice(0, 10);

export class TidKalender {
  private dagCache = new Map<number, Intervall[]>();
  def: KalenderDef;
  constructor(def: KalenderDef) { this.def = def; }
  // Arbeidsintervallene en dag (dagnummer = Tid / DAG)
  dag(dn: number): Intervall[] {
    let v = this.dagCache.get(dn); if (v) return v;
    const d = datoAv(dn * DAG); const u = this.def.unntak.find((x) => x.fra <= d && d <= x.til);
    v = u ? u.tider : this.def.uker[new Date(dn * DAG).getUTCDay()] ?? [];
    this.dagCache.set(dn, v); return v;
  }
  minutterPerDag(dn: number) { return this.dag(dn).reduce((n, [a, b]) => n + b - a, 0); }
  // Første arbeidstid fra og med t (står t på slutten av et intervall, gå til neste)
  neste(t: Tid): Tid { let dn = Math.floor(t / DAG); for (let i = 0; i < 4000; i++, dn++) { const m = i === 0 ? (t - dn * DAG) / MIN : -1;
    for (const [a, b] of this.dag(dn)) { if (m < a) return dn * DAG + a * MIN; if (m < b) return t; } } return t; }
  // Siste arbeidstid til og med t (står t på starten av et intervall, gå til forrige slutt)
  forrige(t: Tid): Tid { let dn = Math.floor(t / DAG); if (t === dn * DAG) dn--; for (let i = 0; i < 4000; i++, dn--) { const m = i === 0 ? (t - dn * DAG) / MIN : 1e9; const l = this.dag(dn);
    for (let k = l.length - 1; k >= 0; k--) { const [a, b] = l[k]; if (m > b) return dn * DAG + b * MIN; if (m > a) return t; } } return t; }
  erArbeid(t: Tid) { const dn = Math.floor(t / DAG); const m = (t - dn * DAG) / MIN; return this.dag(dn).some(([a, b]) => m >= a && m < b); }
  erSlutt(t: Tid) { const dn = Math.floor(t / DAG); const m = (t - dn * DAG) / MIN; return this.dag(dn).some(([, b]) => m === b); }
  // Legg til arbeidsminutter fra t (slutter på slutten av et intervall om det går opp)
  pluss(t: Tid, min: number): Tid {
    if (min < 0) return this.minus(t, -min); if (min === 0) return t;
    let rest = min; let dn = Math.floor(t / DAG); let m = (t - dn * DAG) / MIN;
    for (let i = 0; i < 40000; i++, dn++, m = 0) for (const [a, b] of this.dag(dn)) { const s = Math.max(a, m); if (s >= b) continue; const kan = b - s; if (rest <= kan) return dn * DAG + (s + rest) * MIN; rest -= kan; }
    return t + min * MIN;
  }
  minus(t: Tid, min: number): Tid {
    if (min <= 0) return min < 0 ? this.pluss(t, -min) : t;
    let rest = min; let dn = Math.floor(t / DAG); let m = (t - dn * DAG) / MIN; if (m === 0) { dn--; m = 1440; }
    for (let i = 0; i < 40000; i++, dn--, m = 1440) { const l = this.dag(dn); for (let k = l.length - 1; k >= 0; k--) { const [a, b] = l[k]; const e = Math.min(b, m); if (e <= a) continue; const kan = e - a; if (rest <= kan) return dn * DAG + (e - rest) * MIN; rest -= kan; } }
    return t - min * MIN;
  }
  // Arbeidsminutter mellom a og b (negativt når b < a)
  mellom(a: Tid, b: Tid): number {
    if (b < a) return -this.mellom(b, a); let n = 0; let dn = Math.floor(a / DAG); const sl = Math.floor(b / DAG);
    for (; dn <= sl && dn - Math.floor(a / DAG) < 40000; dn++) { const fra = dn === Math.floor(a / DAG) ? (a - dn * DAG) / MIN : 0; const til = dn === sl ? (b - dn * DAG) / MIN : 1440;
      for (const [x, y] of this.dag(dn)) n += Math.max(0, Math.min(y, til) - Math.max(x, fra)); }
    return n;
  }
}

// Norsk standardkalender (mandag–fredag, helligdager og egne fridager) for planer som ikke har egen kalender
// Arbeidstiden følger timer per dag i planen: fra 07:00, med en halv times pause kl. 11:00 når dagen er over 6 timer (7,5 t gir 07:00–15:00)
export function standardKalender(fridager: string[], helligdager: (y: number) => Map<string, string>, fraAar: number, tilAar: number, timerPerDag = 7.5): KalenderDef {
  const m = Math.round(Math.max(1, Math.min(16, timerPerDag)) * 60); const dag: Intervall[] = m <= 360 ? [[420, 420 + m]] : [[420, 660], [690, 690 + m - 240]];
  const uker: Record<number, Intervall[]> = { 0: [], 6: [] }; for (let d = 1; d <= 5; d++) uker[d] = dag;
  const fri = new Set(fridager); for (let y = fraAar; y <= tilAar; y++) for (const k of helligdager(y).keys()) fri.add(k);
  return { uid: 0, navn: "Standard", uker, unntak: [...fri].sort().map((d) => ({ fra: d, til: d, tider: [] })) };
}

export type TidLenke = { uid: number; type: "FS" | "SS" | "FF" | "SF"; lag: number; lagMin?: number; lagKalender?: boolean };
export type TidAkt = { uid: number; niva: number; varighet: number; varighetMin?: number | null; forgjengere: TidLenke[]; begrensning?: string; begrensningDato?: string | null; begrensningTid?: string | null;
  faktiskStart?: string | null; faktiskSlutt?: string | null; faktiskStartTid?: string | null; faktiskSluttTid?: string | null; manuell?: boolean; manuellStart?: string | null; manuellSlutt?: string | null;
  inaktiv?: boolean; tildelinger?: { ressurs: number; enheter: number }[]; kalender?: number | null; utjevning?: number | null };
export type TidData = { prosjektStart: string; prosjektStartTid?: string | null; dagMin?: number; kalender?: KalenderDef | null; kalendere?: KalenderDef[]; ressurser?: { uid: number; kalender?: number | null; maks?: number }[]; aktiviteter: TidAkt[] };
// Klokkeslettet gjelder bare så lenge datoen ved siden av er den samme (endres datoen i portalen, brukes den nye datoen)
const tidFor = (tid?: string | null, dato?: string | null, kl = "00:00:00"): Tid => (tid && (!dato || tid.slice(0, 10) === dato) ? tilTid(tid) : dato ? tilTid(`${dato}T${kl}`) : NaN);
export type TidResultat = { start: Tid; slutt: Tid; varighetMin: number; slakkMin: number; friSlakkMin: number; kritisk: boolean; sammendrag: boolean; milepael: boolean };

// Varighet og forsinkelse: minutter når de er satt og fortsatt stemmer med dagene (ellers er dagene endret i portalen)
export const minutterAv = (dager: number, min: number | null | undefined, dagMin: number) => (min != null && Math.round(min / dagMin) === Math.round(dager) ? min : Math.round(dager * dagMin));

export function beregnTid(d: TidData): { r: TidResultat[]; feil: string | null; slutt: Tid } {
  const dagMin = d.dagMin || 480; const l = d.aktiviteter; const n = l.length;
  const prosjKal = new TidKalender(d.kalender!); const kalMap = new Map((d.kalendere ?? []).map((k) => [k.uid, new TidKalender(k)]));
  const resKal = new Map((d.ressurser ?? []).map((r) => [r.uid, r.kalender ?? null]));
  // Kalender for aktiviteten: egen > felles kalender for ressursene (underentreprenøren) > prosjektets
  const kal = l.map((a) => { if (a.kalender != null && kalMap.has(a.kalender)) return kalMap.get(a.kalender)!;
    const k = [...new Set((a.tildelinger ?? []).map((t) => resKal.get(t.ressurs)).filter((x) => x != null))]; return k.length === 1 && kalMap.has(k[0]!) ? kalMap.get(k[0]!)! : prosjKal; });
  const sum = l.map((a, i) => i + 1 < n && l[i + 1].niva > a.niva);
  const pos = new Map(l.map((a, i) => [a.uid, i]));
  const forfedre: number[][] = l.map(() => []); { const st: number[] = []; for (let i = 0; i < n; i++) { while (st.length && l[st[st.length - 1]].niva >= l[i].niva) st.pop(); forfedre[i] = [...st]; st.push(i); } }
  const dur = l.map((a, i) => (sum[i] || a.inaktiv ? 0 : Math.max(0, minutterAv(a.varighet || 0, a.varighetMin, dagMin))));
  const lagAv = (f: TidLenke) => minutterAv(f.lag || 0, f.lagMin, dagMin);
  const p0 = prosjKal.neste(tilTid(d.prosjektStartTid || `${d.prosjektStart}T00:00:00`));
  const ES = new Array<Tid>(n).fill(p0), EF = new Array<Tid>(n).fill(p0);
  const fast = l.map((a, i) => !sum[i] && !!(a.manuell && a.manuellStart));
  const tidAv = (s?: string | null) => (s ? tilTid(s) : NaN);
  // Tidligste start ut fra forgjengerne (og forfedrenes forgjengere)
  const krav = (i: number): Tid => { let k = -Infinity; const K = kal[i];
    for (const x of [i, ...forfedre[i]]) for (const f of l[x].forgjengere ?? []) { const j = pos.get(f.uid); if (j === undefined || j === i || l[j].inaktiv) continue; const lag = lagAv(f); const kp = f.lagKalender ? kal[j] : K;
      const pl = (t: Tid, m: number) => (f.lagKalender === false ? t + m * MIN : kp.pluss(t, m));
      if (f.type === "SS") k = Math.max(k, pl(ES[j], lag)); else if (f.type === "FF") k = Math.max(k, K.minus(pl(EF[j], lag), dur[i])); else if (f.type === "SF") k = Math.max(k, K.minus(pl(ES[j], lag), dur[i])); else k = Math.max(k, pl(EF[j], lag)); }
    return k; };
  let stabil = false;
  for (let runde = 0; runde < 400 && !stabil; runde++) {
    stabil = true;
    for (let i = 0; i < n; i++) {
      if (sum[i]) continue; const a = l[i]; const K = kal[i]; let es: Tid, ef: Tid;
      if (fast[i]) { es = tidAv(a.manuellStart); ef = a.manuellSlutt ? tidAv(a.manuellSlutt) : K.pluss(es, dur[i]); }
      else {
        const b = a.begrensning ?? "ASAP"; const bt = tidFor(a.begrensningTid, a.begrensningDato);
        // Som i MS Project: «Start ikke tidligere enn» / «Må starte på» kan ligge før prosjektstart – da gjelder datoen, ikke prosjektstarten
        let t = Math.max((b === "SNET" || b === "MSO") && isFinite(bt) ? bt : p0, krav(i));
        for (const x of [i, ...forfedre[i]]) { const bx = l[x].begrensning; const tx = tidFor(l[x].begrensningTid, l[x].begrensningDato);
          if (x !== i && (bx === "SNET" || bx === "MSO") && isFinite(tx)) t = Math.max(t, tx); }
        if (isFinite(bt) && (b === "SNET")) t = Math.max(t, bt);
        if (isFinite(bt) && (b === "FNET")) t = Math.max(t, K.minus(bt, dur[i]));
        if (isFinite(bt) && b === "MSO") t = bt; if (isFinite(bt) && b === "MFO") t = K.minus(bt, dur[i]);
        if (a.utjevning) t = K.pluss(K.neste(t), a.utjevning);
        const fsTid = a.faktiskStart && a.faktiskStartTid && a.faktiskStartTid.slice(0, 10) === a.faktiskStart ? a.faktiskStartTid : null;
        if (a.faktiskStart) es = fsTid ? tilTid(fsTid) : K.neste(tilTid(`${a.faktiskStart}T00:00:00`));
        else es = dur[i] === 0 ? (K.erArbeid(t) || K.erSlutt(t) ? t : K.neste(t)) : K.neste(t);
        const fslTid = a.faktiskSlutt && a.faktiskSluttTid && a.faktiskSluttTid.slice(0, 10) === a.faktiskSlutt ? a.faktiskSluttTid : null;
        ef = a.faktiskSlutt ? (fslTid ? tilTid(fslTid) : K.forrige(tilTid(`${a.faktiskSlutt}T23:59:00`))) : dur[i] === 0 ? es : K.pluss(es, dur[i]);
      }
      if (es !== ES[i] || ef !== EF[i]) { ES[i] = es; EF[i] = ef; stabil = false; }
    }
    for (let i = n - 1; i >= 0; i--) if (sum[i]) { const b: number[] = []; for (let j = i + 1; j < n && l[j].niva > l[i].niva; j++) if (!l[j].inaktiv) b.push(j); if (!b.length) continue;
      const es = Math.min(...b.map((j) => ES[j])), ef = Math.max(...b.map((j) => EF[j])); if (es !== ES[i] || ef !== EF[i]) { ES[i] = es; EF[i] = ef; stabil = false; } }
  }
  const feil = stabil ? null : "Planen har en sirkulær avhengighet (en aktivitet venter på seg selv). Sjekk forgjengerne.";
  const aktive = l.map((a, i) => !sum[i] && !a.inaktiv);
  const slutt = Math.max(p0, ...EF.filter((_, i) => aktive[i]));
  // Seneste tider (bakover) – total slakk; fri slakk = hvor mye aktiviteten kan skyves uten å flytte en etterfølger
  const LF = new Array<Tid>(n).fill(slutt); const etterf: { s: number; f: TidLenke }[][] = l.map(() => []);
  // Som MS Project: en etterfølger som allerede har startet (faktisk start) binder ikke forgjengerens seneste tider – datoene dens er faktiske
  const startet = l.map((a) => !!a.faktiskStart);
  l.forEach((a, s) => { if (a.inaktiv || startet[s]) return; for (const f of a.forgjengere ?? []) { const p = pos.get(f.uid); if (p !== undefined && p !== s && !l[p].inaktiv) { const mal = sum[p] ? (() => { const b: number[] = []; for (let j = p + 1; j < n && l[j].niva > l[p].niva; j++) if (aktive[j]) b.push(j); return b; })() : [p]; for (const j of mal) etterf[j].push({ s, f }); } } });
  for (let r = 0; r < 400; r++) { let endret = false;
    for (let i = n - 1; i >= 0; i--) { if (!aktive[i]) continue; const K = kal[i];
      for (const { s, f } of etterf[i]) { const lag = lagAv(f); const LSs = kal[s].minus(LF[s], dur[s]); let g: Tid;
        if (f.type === "SS") g = K.pluss(K.minus(LSs, lag), dur[i]); else if (f.type === "FF") g = K.minus(LF[s], lag); else if (f.type === "SF") g = K.pluss(K.minus(LF[s], lag), dur[i]); else g = K.minus(LSs, lag);
        if (g < LF[i]) { LF[i] = g; endret = true; } } }
    if (!endret) break; }
  const r: TidResultat[] = l.map((a, i) => {
    const K = kal[i]; const mil = !sum[i] && dur[i] === 0;
    let slakk = aktive[i] ? K.mellom(EF[i], LF[i]) : 0;
    let fri = slakk; if (aktive[i]) { const ss = etterf[i]; if (ss.length) fri = Math.min(...ss.map(({ s, f }) => { const lag = lagAv(f); const t = f.type === "SS" ? K.minus(ES[s], lag) : f.type === "FF" || f.type === "SF" ? K.minus(EF[s], lag) : K.minus(ES[s], lag); return f.type === "SS" ? K.mellom(ES[i], t) : K.mellom(EF[i], t); })); fri = Math.max(0, Math.min(fri, slakk)); }
    if (sum[i]) { const b: number[] = []; for (let j = i + 1; j < n && l[j].niva > l[i].niva; j++) if (aktive[j]) b.push(j); slakk = b.length ? Math.min(...b.map((j) => kal[j].mellom(EF[j], LF[j]))) : 0; fri = slakk; }
    // Fullført (faktisk slutt): ingen slakk og ikke kritisk, som i MS Project
    if (!sum[i] && a.faktiskSlutt) { slakk = 0; fri = 0; return { start: ES[i], slutt: EF[i], varighetMin: dur[i], slakkMin: 0, friSlakkMin: 0, kritisk: false, sammendrag: false, milepael: mil }; }
    return { start: ES[i], slutt: EF[i], varighetMin: sum[i] ? K.mellom(ES[i], EF[i]) : dur[i], slakkMin: Math.max(0, slakk), friSlakkMin: fri, kritisk: (aktive[i] || sum[i]) && slakk <= 0, sammendrag: sum[i], milepael: mil };
  });
  return { r, feil, slutt };
}

// Ressursutjevning: aktiviteter som overbelaster en ressurs (over maks enheter samtidig), skyves etter hverandre i prioritert rekkefølge
// (minst slakk først, så tidligst start). Resultatet er en forsinkelse i arbeidsminutter per aktivitet (akt.utjevning).
export function utjevn(d: TidData): Record<number, number> {
  const data: TidData = { ...d, aktiviteter: d.aktiviteter.map((a) => ({ ...a, utjevning: 0 })) }; const ut: Record<number, number> = {};
  const maks = new Map((d.ressurser ?? []).map((r) => [r.uid, r.maks ?? 100]));
  for (let runde = 0; runde < 60; runde++) {
    const { r } = beregnTid(data); let flyttet = false;
    const rekke = data.aktiviteter.map((a, i) => ({ a, i, x: r[i] })).filter(({ a, x }) => !x.sammendrag && !x.milepael && !a.inaktiv && !a.faktiskStart && !a.manuell && (a.tildelinger ?? []).length)
      .sort((p, q) => p.x.start - q.x.start || p.x.slakkMin - q.x.slakkMin);
    const plassert: { i: number; s: Tid; e: Tid; t: { ressurs: number; enheter: number }[] }[] = [];
    for (const { a, i, x } of rekke) {
      // Overlapp med allerede plasserte aktiviteter på samme ressurs over maks?
      const konflikt = plassert.filter((p) => p.s < x.slutt && x.start < p.e && (a.tildelinger ?? []).some((t) => { const sumE = plassert.filter((q) => q.s < x.slutt && x.start < q.e).reduce((n, q) => n + q.t.filter((y) => y.ressurs === t.ressurs).reduce((m, y) => m + y.enheter, 0), 0); return sumE + t.enheter > (maks.get(t.ressurs) ?? 100) && p.t.some((y) => y.ressurs === t.ressurs); }));
      if (konflikt.length) { const fri = Math.max(...konflikt.map((p) => p.e)); const K = new TidKalender(d.kalender!); const mer = K.mellom(x.start, fri);
        if (mer > 0) { data.aktiviteter[i].utjevning = (data.aktiviteter[i].utjevning ?? 0) + mer; ut[a.uid] = data.aktiviteter[i].utjevning!; flyttet = true; break; } }
      plassert.push({ i, s: x.start, e: x.slutt, t: a.tildelinger ?? [] });
    }
    if (!flyttet) break;
  }
  return ut;
}
