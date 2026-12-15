"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/components/planMotor.ts
var planMotor_exports = {};
__export(planMotor_exports, {
  BEGRENSNINGER: () => BEGRENSNINGER,
  Kalender: () => Kalender,
  arbeidsukeAv: () => arbeidsukeAv,
  barnAv: () => barnAv,
  begrensningAv: () => begrensningAv,
  beregn: () => beregn,
  datoerI: () => datoerI,
  erSammendrag: () => erSammendrag,
  firmaFarge: () => firmaFarge,
  fraIso: () => fraIso,
  helligdagNavn: () => helligdagNavn,
  helligdager: () => helligdager,
  iso: () => iso,
  kalenderAv: () => kalenderAv,
  lenkerTekst: () => lenkerTekst,
  mspdi: () => mspdi,
  ressursbruk: () => ressursbruk,
  standardUke: () => standardUke,
  tidUnntak: () => tidUnntak,
  tolkLenker: () => tolkLenker,
  unntakAv: () => unntakAv
});
module.exports = __toCommonJS(planMotor_exports);

// src/components/planTid.ts
var MIN = 6e4;
var DAG = 864e5;
var tilTid = (s) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2}))?)?/.exec(s);
  if (!m) return NaN;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0), +(m[6] ?? 0));
};
var fraTid = (t) => new Date(t).toISOString().slice(0, 19);
var datoAv = (t) => new Date(t).toISOString().slice(0, 10);
var TidKalender = class {
  dagCache = /* @__PURE__ */ new Map();
  def;
  constructor(def) {
    this.def = def;
  }
  // Arbeidsintervallene en dag (dagnummer = Tid / DAG)
  dag(dn) {
    let v = this.dagCache.get(dn);
    if (v) return v;
    const d = datoAv(dn * DAG);
    const u = this.def.unntak.find((x) => x.fra <= d && d <= x.til);
    v = u ? u.tider : this.def.uker[new Date(dn * DAG).getUTCDay()] ?? [];
    this.dagCache.set(dn, v);
    return v;
  }
  minutterPerDag(dn) {
    return this.dag(dn).reduce((n, [a, b]) => n + b - a, 0);
  }
  // Første arbeidstid fra og med t (står t på slutten av et intervall, gå til neste)
  neste(t) {
    let dn = Math.floor(t / DAG);
    for (let i = 0; i < 4e3; i++, dn++) {
      const m = i === 0 ? (t - dn * DAG) / MIN : -1;
      for (const [a, b] of this.dag(dn)) {
        if (m < a) return dn * DAG + a * MIN;
        if (m < b) return t;
      }
    }
    return t;
  }
  // Siste arbeidstid til og med t (står t på starten av et intervall, gå til forrige slutt)
  forrige(t) {
    let dn = Math.floor(t / DAG);
    if (t === dn * DAG) dn--;
    for (let i = 0; i < 4e3; i++, dn--) {
      const m = i === 0 ? (t - dn * DAG) / MIN : 1e9;
      const l = this.dag(dn);
      for (let k = l.length - 1; k >= 0; k--) {
        const [a, b] = l[k];
        if (m > b) return dn * DAG + b * MIN;
        if (m > a) return t;
      }
    }
    return t;
  }
  erArbeid(t) {
    const dn = Math.floor(t / DAG);
    const m = (t - dn * DAG) / MIN;
    return this.dag(dn).some(([a, b]) => m >= a && m < b);
  }
  erSlutt(t) {
    const dn = Math.floor(t / DAG);
    const m = (t - dn * DAG) / MIN;
    return this.dag(dn).some(([, b]) => m === b);
  }
  // Legg til arbeidsminutter fra t (slutter på slutten av et intervall om det går opp)
  pluss(t, min) {
    if (min < 0) return this.minus(t, -min);
    if (min === 0) return t;
    let rest = min;
    let dn = Math.floor(t / DAG);
    let m = (t - dn * DAG) / MIN;
    for (let i = 0; i < 4e4; i++, dn++, m = 0) for (const [a, b] of this.dag(dn)) {
      const s = Math.max(a, m);
      if (s >= b) continue;
      const kan = b - s;
      if (rest <= kan) return dn * DAG + (s + rest) * MIN;
      rest -= kan;
    }
    return t + min * MIN;
  }
  minus(t, min) {
    if (min <= 0) return min < 0 ? this.pluss(t, -min) : t;
    let rest = min;
    let dn = Math.floor(t / DAG);
    let m = (t - dn * DAG) / MIN;
    if (m === 0) {
      dn--;
      m = 1440;
    }
    for (let i = 0; i < 4e4; i++, dn--, m = 1440) {
      const l = this.dag(dn);
      for (let k = l.length - 1; k >= 0; k--) {
        const [a, b] = l[k];
        const e = Math.min(b, m);
        if (e <= a) continue;
        const kan = e - a;
        if (rest <= kan) return dn * DAG + (e - rest) * MIN;
        rest -= kan;
      }
    }
    return t - min * MIN;
  }
  // Arbeidsminutter mellom a og b (negativt når b < a)
  mellom(a, b) {
    if (b < a) return -this.mellom(b, a);
    let n = 0;
    let dn = Math.floor(a / DAG);
    const sl = Math.floor(b / DAG);
    for (; dn <= sl && dn - Math.floor(a / DAG) < 4e4; dn++) {
      const fra = dn === Math.floor(a / DAG) ? (a - dn * DAG) / MIN : 0;
      const til = dn === sl ? (b - dn * DAG) / MIN : 1440;
      for (const [x, y] of this.dag(dn)) n += Math.max(0, Math.min(y, til) - Math.max(x, fra));
    }
    return n;
  }
};
var tidFor = (tid, dato, kl = "00:00:00") => tid && (!dato || tid.slice(0, 10) === dato) ? tilTid(tid) : dato ? tilTid(`${dato}T${kl}`) : NaN;
var minutterAv = (dager, min, dagMin) => min != null && Math.round(min / dagMin) === Math.round(dager) ? min : Math.round(dager * dagMin);
function beregnTid(d) {
  const dagMin = d.dagMin || 480;
  const l = d.aktiviteter;
  const n = l.length;
  const prosjKal = new TidKalender(d.kalender);
  const kalMap = new Map((d.kalendere ?? []).map((k) => [k.uid, new TidKalender(k)]));
  const resKal = new Map((d.ressurser ?? []).map((r2) => [r2.uid, r2.kalender ?? null]));
  const kal = l.map((a) => {
    if (a.kalender != null && kalMap.has(a.kalender)) return kalMap.get(a.kalender);
    const k = [...new Set((a.tildelinger ?? []).map((t) => resKal.get(t.ressurs)).filter((x) => x != null))];
    return k.length === 1 && kalMap.has(k[0]) ? kalMap.get(k[0]) : prosjKal;
  });
  const sum = l.map((a, i) => i + 1 < n && l[i + 1].niva > a.niva);
  const pos = new Map(l.map((a, i) => [a.uid, i]));
  const forfedre = l.map(() => []);
  {
    const st = [];
    for (let i = 0; i < n; i++) {
      while (st.length && l[st[st.length - 1]].niva >= l[i].niva) st.pop();
      forfedre[i] = [...st];
      st.push(i);
    }
  }
  const dur = l.map((a, i) => sum[i] || a.inaktiv ? 0 : Math.max(0, minutterAv(a.varighet || 0, a.varighetMin, dagMin)));
  const lagAv = (f) => minutterAv(f.lag || 0, f.lagMin, dagMin);
  const p0 = prosjKal.neste(tilTid(d.prosjektStartTid || `${d.prosjektStart}T00:00:00`));
  const ES = new Array(n).fill(p0), EF = new Array(n).fill(p0);
  const fast = l.map((a, i) => !sum[i] && !!(a.manuell && a.manuellStart));
  const tidAv = (s) => s ? tilTid(s) : NaN;
  const krav = (i) => {
    let k = -Infinity;
    const K = kal[i];
    for (const x of [i, ...forfedre[i]]) for (const f of l[x].forgjengere ?? []) {
      const j = pos.get(f.uid);
      if (j === void 0 || j === i || l[j].inaktiv) continue;
      const lag = lagAv(f);
      const kp = f.lagKalender ? kal[j] : K;
      const pl = (t, m) => f.lagKalender === false ? t + m * MIN : kp.pluss(t, m);
      if (f.type === "SS") k = Math.max(k, pl(ES[j], lag));
      else if (f.type === "FF") k = Math.max(k, K.minus(pl(EF[j], lag), dur[i]));
      else if (f.type === "SF") k = Math.max(k, K.minus(pl(ES[j], lag), dur[i]));
      else k = Math.max(k, pl(EF[j], lag));
    }
    return k;
  };
  let stabil = false;
  for (let runde = 0; runde < 400 && !stabil; runde++) {
    stabil = true;
    for (let i = 0; i < n; i++) {
      if (sum[i]) continue;
      const a = l[i];
      const K = kal[i];
      let es, ef;
      if (fast[i]) {
        es = tidAv(a.manuellStart);
        ef = a.manuellSlutt ? tidAv(a.manuellSlutt) : K.pluss(es, dur[i]);
      } else {
        const b = a.begrensning ?? "ASAP";
        const bt = tidFor(a.begrensningTid, a.begrensningDato);
        let t = Math.max((b === "SNET" || b === "MSO") && isFinite(bt) ? bt : p0, krav(i));
        for (const x of [i, ...forfedre[i]]) {
          const bx = l[x].begrensning;
          const tx = tidFor(l[x].begrensningTid, l[x].begrensningDato);
          if (x !== i && (bx === "SNET" || bx === "MSO") && isFinite(tx)) t = Math.max(t, tx);
        }
        if (isFinite(bt) && b === "SNET") t = Math.max(t, bt);
        if (isFinite(bt) && b === "FNET") t = Math.max(t, K.minus(bt, dur[i]));
        if (isFinite(bt) && b === "MSO") t = bt;
        if (isFinite(bt) && b === "MFO") t = K.minus(bt, dur[i]);
        if (a.utjevning) t = K.pluss(K.neste(t), a.utjevning);
        const fsTid = a.faktiskStart && a.faktiskStartTid && a.faktiskStartTid.slice(0, 10) === a.faktiskStart ? a.faktiskStartTid : null;
        if (a.faktiskStart) es = fsTid ? tilTid(fsTid) : K.neste(tilTid(`${a.faktiskStart}T00:00:00`));
        else es = dur[i] === 0 ? K.erArbeid(t) || K.erSlutt(t) ? t : K.neste(t) : K.neste(t);
        const fslTid = a.faktiskSlutt && a.faktiskSluttTid && a.faktiskSluttTid.slice(0, 10) === a.faktiskSlutt ? a.faktiskSluttTid : null;
        ef = a.faktiskSlutt ? fslTid ? tilTid(fslTid) : K.forrige(tilTid(`${a.faktiskSlutt}T23:59:00`)) : dur[i] === 0 ? es : K.pluss(es, dur[i]);
      }
      if (es !== ES[i] || ef !== EF[i]) {
        ES[i] = es;
        EF[i] = ef;
        stabil = false;
      }
    }
    for (let i = n - 1; i >= 0; i--) if (sum[i]) {
      const b = [];
      for (let j = i + 1; j < n && l[j].niva > l[i].niva; j++) if (!l[j].inaktiv) b.push(j);
      if (!b.length) continue;
      const es = Math.min(...b.map((j) => ES[j])), ef = Math.max(...b.map((j) => EF[j]));
      if (es !== ES[i] || ef !== EF[i]) {
        ES[i] = es;
        EF[i] = ef;
        stabil = false;
      }
    }
  }
  const feil = stabil ? null : "Planen har en sirkul\xE6r avhengighet (en aktivitet venter p\xE5 seg selv). Sjekk forgjengerne.";
  const aktive = l.map((a, i) => !sum[i] && !a.inaktiv);
  const slutt = Math.max(p0, ...EF.filter((_, i) => aktive[i]));
  const LF = new Array(n).fill(slutt);
  const etterf = l.map(() => []);
  const startet = l.map((a) => !!a.faktiskStart);
  l.forEach((a, s) => {
    if (a.inaktiv || startet[s]) return;
    for (const f of a.forgjengere ?? []) {
      const p = pos.get(f.uid);
      if (p !== void 0 && p !== s && !l[p].inaktiv) {
        const mal = sum[p] ? (() => {
          const b = [];
          for (let j = p + 1; j < n && l[j].niva > l[p].niva; j++) if (aktive[j]) b.push(j);
          return b;
        })() : [p];
        for (const j of mal) etterf[j].push({ s, f });
      }
    }
  });
  for (let r2 = 0; r2 < 400; r2++) {
    let endret = false;
    for (let i = n - 1; i >= 0; i--) {
      if (!aktive[i]) continue;
      const K = kal[i];
      for (const { s, f } of etterf[i]) {
        const lag = lagAv(f);
        const LSs = kal[s].minus(LF[s], dur[s]);
        let g;
        if (f.type === "SS") g = K.pluss(K.minus(LSs, lag), dur[i]);
        else if (f.type === "FF") g = K.minus(LF[s], lag);
        else if (f.type === "SF") g = K.pluss(K.minus(LF[s], lag), dur[i]);
        else g = K.minus(LSs, lag);
        if (g < LF[i]) {
          LF[i] = g;
          endret = true;
        }
      }
    }
    if (!endret) break;
  }
  const r = l.map((a, i) => {
    const K = kal[i];
    const mil = !sum[i] && dur[i] === 0;
    let slakk = aktive[i] ? K.mellom(EF[i], LF[i]) : 0;
    let fri = slakk;
    if (aktive[i]) {
      const ss = etterf[i];
      if (ss.length) fri = Math.min(...ss.map(({ s, f }) => {
        const lag = lagAv(f);
        const t = f.type === "SS" ? K.minus(ES[s], lag) : f.type === "FF" || f.type === "SF" ? K.minus(EF[s], lag) : K.minus(ES[s], lag);
        return f.type === "SS" ? K.mellom(ES[i], t) : K.mellom(EF[i], t);
      }));
      fri = Math.max(0, Math.min(fri, slakk));
    }
    if (sum[i]) {
      const b = [];
      for (let j = i + 1; j < n && l[j].niva > l[i].niva; j++) if (aktive[j]) b.push(j);
      slakk = b.length ? Math.min(...b.map((j) => kal[j].mellom(EF[j], LF[j]))) : 0;
      fri = slakk;
    }
    if (!sum[i] && a.faktiskSlutt) {
      slakk = 0;
      fri = 0;
      return { start: ES[i], slutt: EF[i], varighetMin: dur[i], slakkMin: 0, friSlakkMin: 0, kritisk: false, sammendrag: false, milepael: mil };
    }
    return { start: ES[i], slutt: EF[i], varighetMin: sum[i] ? K.mellom(ES[i], EF[i]) : dur[i], slakkMin: Math.max(0, slakk), friSlakkMin: fri, kritisk: (aktive[i] || sum[i]) && slakk <= 0, sammendrag: sum[i], milepael: mil };
  });
  return { r, feil, slutt };
}

// src/components/planMotor.ts
var BEGRENSNINGER = [["ASAP", "S\xE5 snart som mulig"], ["SNET", "Start ikke tidligere enn"], ["MSO", "M\xE5 starte p\xE5"], ["FNET", "Slutt ikke tidligere enn"], ["SNLT", "Start ikke senere enn"], ["FNLT", "Slutt ikke senere enn"], ["MFO", "M\xE5 slutte p\xE5"]];
var iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
var fraIso = (s) => {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};
var leggTil = (d, n) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
function paske(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mnd = Math.floor((h + l - 7 * m + 114) / 31), dag = (h + l - 7 * m + 114) % 31 + 1;
  return new Date(y, mnd - 1, dag);
}
function helligdager(y) {
  const p = paske(y);
  const m = /* @__PURE__ */ new Map();
  const s = (d, n) => m.set(iso(d), n);
  s(new Date(y, 0, 1), "Nytt\xE5rsdag");
  s(leggTil(p, -3), "Skj\xE6rtorsdag");
  s(leggTil(p, -2), "Langfredag");
  s(p, "1. p\xE5skedag");
  s(leggTil(p, 1), "2. p\xE5skedag");
  s(new Date(y, 4, 1), "1. mai");
  s(new Date(y, 4, 17), "17. mai");
  s(leggTil(p, 39), "Kristi himmelfart");
  s(leggTil(p, 49), "1. pinsedag");
  s(leggTil(p, 50), "2. pinsedag");
  s(new Date(y, 11, 25), "1. juledag");
  s(new Date(y, 11, 26), "2. juledag");
  return m;
}
var datoerI = (fra, til, maks = 3700) => {
  const ut = [];
  for (let d = fraIso(fra); iso(d) <= (til || fra) && ut.length < maks; d = leggTil(d, 1)) ut.push(iso(d));
  return ut;
};
function standardUke(timerPerDag = 8) {
  const m = Math.round(Math.max(1, Math.min(16, timerPerDag)) * 60);
  const dag = m <= 360 ? [[420, 420 + m]] : [[420, 660], [690, 690 + m - 240]];
  const u = { 0: [], 6: [] };
  for (let d = 1; d <= 5; d++) u[d] = dag;
  return u;
}
var arbeidsukeAv = (d) => d.arbeidsuke ?? d.kalenderTid?.uker ?? standardUke(d.timerPerDag || 8);
function unntakAv(d) {
  if (d.unntak) return d.unntak;
  const hd = /* @__PURE__ */ new Set();
  const aar = new Set((d.fridager ?? []).map((f) => Number(f.slice(0, 4))));
  for (const y of aar) for (const k of helligdager(y).keys()) hd.add(k);
  const ut = [];
  const l = [...new Set(d.fridager ?? [])].filter((f) => /^\d{4}-\d{2}-\d{2}$/.test(f) && !hd.has(f)).sort();
  for (const f of l) {
    const s2 = ut[ut.length - 1];
    if (s2 && iso(leggTil(fraIso(s2.til), 1)) === f) s2.til = f;
    else ut.push({ navn: "Fridag", fra: f, til: f });
  }
  for (const u of d.kalenderTid?.unntak ?? []) if (u.tider.length) ut.push({ navn: "Arbeidsdag", fra: u.fra, til: u.til, tider: u.tider });
  return ut.sort((a, b) => a.fra.localeCompare(b.fra));
}
function tidUnntak(d, fraAar, tilAar) {
  const egne = unntakAv(d);
  const arbeid = new Set(egne.filter((u) => u.tider?.length).flatMap((u) => datoerI(u.fra, u.til)));
  const ut = egne.map((u) => ({ fra: u.fra, til: u.til || u.fra, tider: u.tider?.length ? u.tider : [], navn: u.navn }));
  for (let y = fraAar; y <= tilAar; y++) for (const [k, v] of helligdager(y)) if (!arbeid.has(k)) ut.push({ fra: k, til: k, tider: [], navn: v });
  return ut;
}
var hdCache = /* @__PURE__ */ new Map();
var helligdagNavn = (k) => {
  const y = Number(k.slice(0, 4));
  let m = hdCache.get(y);
  if (!m) hdCache.set(y, m = helligdager(y));
  return m.get(k) ?? null;
};
var kalenderAv = (d) => new Kalender(d.prosjektStart, d.fridager ?? [], { uke: arbeidsukeAv(d), unntak: unntakAv(d) });
var Kalender = class {
  dager = [];
  nr = /* @__PURE__ */ new Map();
  fri = /* @__PURE__ */ new Map();
  arbeid = /* @__PURE__ */ new Map();
  base;
  constructor(start, fridager, o) {
    this.base = leggTil(fraIso(start), -800);
    const slutt = leggTil(fraIso(start), 365 * 12);
    for (let y = this.base.getFullYear(); y <= slutt.getFullYear(); y++) for (const [k, v] of helligdager(y)) this.fri.set(k, v);
    for (const f of fridager) if (/^\d{4}-\d{2}-\d{2}$/.test(f)) this.fri.set(f, this.fri.get(f) ?? "Fridag");
    for (const u of o?.unntak ?? []) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(u.fra)) continue;
      for (const k of datoerI(u.fra, u.til || u.fra)) {
        if (u.tider?.length) this.arbeid.set(k, u.navn || "Arbeidsdag");
        else this.fri.set(k, this.fri.get(k) && helligdagNavn(k) ? this.fri.get(k) : u.navn || "Fridag");
      }
    }
    for (const k of this.arbeid.keys()) this.fri.delete(k);
    const uke = o?.uke;
    const ukeArb = (u) => uke && [0, 1, 2, 3, 4, 5, 6].some((x) => (uke[x] ?? []).length) ? (uke[u] ?? []).length > 0 : u !== 0 && u !== 6;
    for (let d = new Date(this.base); d <= slutt; d = leggTil(d, 1)) {
      const k = iso(d);
      if (this.arbeid.has(k) || ukeArb(d.getDay()) && !this.fri.has(k)) {
        this.nr.set(k, this.dager.length);
        this.dager.push(k);
      }
    }
  }
  erArbeidsdag(s) {
    return this.nr.has(s);
  }
  til(s) {
    let d = fraIso(s);
    for (let i = 0; i < 60; i++) {
      const n = this.nr.get(iso(d));
      if (n !== void 0) return n;
      d = leggTil(d, 1);
    }
    return 0;
  }
  tilBakover(s) {
    let d = fraIso(s);
    for (let i = 0; i < 60; i++) {
      const n = this.nr.get(iso(d));
      if (n !== void 0) return n;
      d = leggTil(d, -1);
    }
    return 0;
  }
  dato(n) {
    return this.dager[Math.max(0, Math.min(this.dager.length - 1, n))];
  }
  mellom(a, b) {
    return this.til(b) - this.til(a) + (this.erArbeidsdag(b) ? 1 : 0);
  }
};
function barnAv(l, i) {
  const ut = [];
  for (let j = i + 1; j < l.length && l[j].niva > l[i].niva; j++) ut.push(j);
  return ut;
}
function erSammendrag(l, i) {
  return i + 1 < l.length && l[i + 1].niva > l[i].niva;
}
function begrensningAv(a) {
  if (a.begrensning && a.begrensning !== "ASAP") return { type: a.begrensning, dato: a.begrensningDato ?? a.start ?? null };
  return a.start ? { type: "SNET", dato: a.start } : { type: "ASAP", dato: null };
}
function medKalkyle(l, r, timerIVarighet) {
  if (!l.some((a) => a.kalkyle)) return r;
  const ut = r.map((x, i) => {
    const k = l[i].kalkyle;
    if (!k || x.sammendrag || l[i].inaktiv) return x;
    const t = timerIVarighet(i);
    return { ...x, timer: k.timer, kostnad: k.kostnad ?? x.kostnad, mannskap: t > 0 ? Math.round(k.timer / t * 10) / 10 : void 0 };
  });
  for (let i = l.length - 1; i >= 0; i--) if (ut[i].sammendrag) {
    let tm = 0, ko = 0;
    for (let j = i + 1; j < l.length && l[j].niva > l[i].niva; j++) if (!ut[j].sammendrag && !l[j].inaktiv) {
      tm += ut[j].timer;
      ko += ut[j].kostnad;
    }
    ut[i] = { ...ut[i], timer: tm, kostnad: ko };
  }
  return ut;
}
function beregn(d) {
  const kal = kalenderAv(d);
  const l = d.aktiviteter;
  const n = l.length;
  const tpd = d.timerPerDag || 8;
  const pos = new Map(l.map((a, i) => [a.uid, i]));
  const sum = l.map((_, i) => erSammendrag(l, i));
  const forfedre = l.map(() => []);
  {
    const st = [];
    for (let i = 0; i < n; i++) {
      while (st.length && l[st[st.length - 1]].niva >= l[i].niva) st.pop();
      forfedre[i] = [...st];
      st.push(i);
    }
  }
  const p0 = kal.til(d.prosjektStart);
  const dur = l.map((a, i) => sum[i] || a.inaktiv ? 0 : Math.max(0, Math.round(a.varighet || 0)));
  const ES = new Array(n).fill(p0), EF = new Array(n).fill(p0);
  const lenkeKrav = (i) => {
    let k = -1e9;
    const di = Math.max(dur[i], 1);
    for (const f of l[i].forgjengere ?? []) {
      const j = pos.get(f.uid);
      if (j === void 0 || j === i || l[j].inaktiv) continue;
      const lag = Math.round(f.lag || 0);
      if (f.type === "SS") k = Math.max(k, ES[j] + lag);
      else if (f.type === "FF") k = Math.max(k, EF[j] + lag - (dur[i] === 0 ? 0 : di) + 1);
      else if (f.type === "SF") k = Math.max(k, ES[j] + lag - di + 1);
      else k = Math.max(k, EF[j] + 1 + lag);
    }
    return k;
  };
  const egetKrav = (i) => {
    const b = begrensningAv(l[i]);
    const di = Math.max(dur[i], 1);
    let k = lenkeKrav(i);
    if (b.dato && (b.type === "SNET" || b.type === "MSO")) k = Math.max(k, kal.til(b.dato));
    if (b.dato && (b.type === "FNET" || b.type === "MFO")) k = Math.max(k, kal.tilBakover(b.dato) - di + 1);
    return k;
  };
  let stabil = false;
  for (let runde = 0; runde < 300 && !stabil; runde++) {
    stabil = true;
    for (let i = 0; i < n; i++) {
      if (sum[i]) continue;
      const a = l[i];
      const b = begrensningAv(a);
      let es = Math.max(p0, egetKrav(i), ...forfedre[i].map(egetKrav));
      if (b.dato && b.type === "MSO") es = kal.til(b.dato);
      if (b.dato && b.type === "MFO") es = kal.tilBakover(b.dato) - Math.max(dur[i], 1) + 1;
      if (a.manuell && (a.manuellStart || a.start)) es = kal.til(String(a.manuellStart || a.start).slice(0, 10));
      if (a.faktiskStart) es = kal.til(a.faktiskStart);
      let ef = dur[i] === 0 ? es - 1 : es + dur[i] - 1;
      if (a.manuell && a.manuellSlutt && !a.faktiskSlutt) ef = Math.max(es, kal.tilBakover(String(a.manuellSlutt).slice(0, 10)));
      if (a.faktiskSlutt) ef = Math.max(es - (dur[i] === 0 ? 1 : 0), kal.tilBakover(a.faktiskSlutt));
      if (es !== ES[i] || ef !== EF[i]) {
        ES[i] = es;
        EF[i] = ef;
        stabil = false;
      }
    }
    for (let i = n - 1; i >= 0; i--) if (sum[i]) {
      const b = barnAv(l, i).filter((j) => !l[j].inaktiv);
      if (!b.length) continue;
      const es = Math.min(...b.map((j) => ES[j])), ef = Math.max(...b.map((j) => EF[j]));
      if (es !== ES[i] || ef !== EF[i]) {
        ES[i] = es;
        EF[i] = ef;
        stabil = false;
      }
    }
  }
  const feil = stabil ? null : "Planen har en sirkul\xE6r avhengighet (en aktivitet venter p\xE5 seg selv). Sjekk forgjengerne.";
  const vedSlutt = l.map((a, i) => {
    if (sum[i] || dur[i] !== 0 || a.inaktiv || a.faktiskStart || a.manuell || ES[i] - 1 < p0) return false;
    const bg = begrensningAv(a);
    if (bg.dato && (bg.type === "MSO" || bg.type === "MFO")) return false;
    return (a.forgjengere ?? []).some((f) => {
      const j = pos.get(f.uid);
      if (j === void 0 || j === i || l[j].inaktiv || f.type === "SS" || f.type === "SF") return false;
      return EF[j] + 1 + Math.round(f.lag || 0) === ES[i];
    });
  });
  const aktive = l.map((a, i) => !sum[i] && !a.inaktiv);
  const slutt = n ? Math.max(p0, ...EF.filter((_, i) => aktive[i])) : p0;
  const LF = new Array(n).fill(slutt);
  const LSav = () => LF.map((x, i) => x - Math.max(dur[i], 0) + 1);
  for (let r2 = 0; r2 < 300; r2++) {
    let endret = false;
    const ls2 = LSav();
    for (let i = n - 1; i >= 0; i--) if (sum[i]) {
      const b = barnAv(l, i);
      if (b.length) {
        ls2[i] = Math.min(...b.map((j) => ls2[j]));
        LF[i] = Math.max(...b.map((j) => LF[j]));
      }
    }
    for (let s = 0; s < n; s++) {
      if (l[s].inaktiv) continue;
      for (const f of l[s].forgjengere ?? []) {
        const p = pos.get(f.uid);
        if (p === void 0 || p === s || l[p].inaktiv) continue;
        const lag = Math.round(f.lag || 0);
        const dp = Math.max(dur[p], 1);
        const grense = f.type === "SS" ? ls2[s] - lag + dp - 1 : f.type === "FF" ? LF[s] - lag : f.type === "SF" ? LF[s] - lag + dp - 1 : ls2[s] - 1 - lag;
        const mal = sum[p] ? barnAv(l, p).filter((j) => aktive[j] && EF[j] === EF[p]) : [p];
        for (const j of mal) if (grense < LF[j]) {
          LF[j] = grense;
          endret = true;
        }
      }
    }
    if (!endret) break;
  }
  const ls = LSav();
  const wbs = [];
  {
    const teller = [];
    for (let i = 0; i < n; i++) {
      const nv = l[i].niva;
      teller.length = nv + 1;
      teller[nv] = (teller[nv] ?? 0) + 1;
      for (let k = 0; k < nv; k++) teller[k] = teller[k] ?? 1;
      wbs.push(teller.slice(0, nv + 1).join("."));
    }
  }
  const ress = new Map((d.ressurser ?? []).map((r2) => [r2.uid, r2]));
  const timer = l.map((a, i) => sum[i] || a.inaktiv ? 0 : (a.tildelinger ?? []).reduce((t, x) => {
    const r2 = ress.get(x.ressurs);
    return r2 && r2.type === "arbeid" ? t + dur[i] * tpd * (x.enheter || 0) / 100 : t;
  }, 0));
  const kost = l.map((a, i) => sum[i] || a.inaktiv ? 0 : (a.fastKostnad || 0) + (a.tildelinger ?? []).reduce((t, x) => {
    const r2 = ress.get(x.ressurs);
    if (!r2) return t;
    return r2.type === "arbeid" ? t + dur[i] * tpd * (x.enheter || 0) / 100 * (r2.sats || 0) : t + (x.enheter || 0) * (r2.sats || 0);
  }, 0));
  const r = l.map((a, i) => {
    const mil = !sum[i] && dur[i] === 0;
    const b = sum[i] ? barnAv(l, i).filter((j) => aktive[j]) : [];
    const slakk = sum[i] ? b.length ? Math.min(...b.map((j) => ls[j] - ES[j])) : 9999 : ls[i] - ES[i];
    const md = mil && vedSlutt[i] ? ES[i] - 1 : ES[i];
    const st = kal.dato(md), sl = kal.dato(mil ? md : EF[i]);
    const bg = begrensningAv(a);
    let konflikt = null;
    if (!sum[i] && bg.dato) {
      if (bg.type === "SNLT" && st > bg.dato) konflikt = "Starter senere enn begrensningen";
      if (bg.type === "FNLT" && sl > bg.dato) konflikt = "Slutter senere enn begrensningen";
      if (bg.type === "MSO" && lenkeKrav(i) > ES[i]) konflikt = "Avhengighetene vil ha en senere start enn \xABM\xE5 starte p\xE5\xBB";
      if (bg.type === "MFO" && EF[i] < lenkeKrav(i) + Math.max(dur[i], 1) - 1) konflikt = "Avhengighetene vil ha en senere slutt enn \xABM\xE5 slutte p\xE5\xBB";
    }
    if (a.frist && sl > a.frist) konflikt = konflikt ?? "Slutter etter fristen";
    return {
      vedDagslutt: mil && vedSlutt[i],
      es: md,
      ef: mil ? md : EF[i],
      start: st,
      slutt: sl,
      sammendrag: sum[i],
      milepael: mil,
      slakk,
      kritisk: aktive[i] && slakk <= 0,
      nr: i + 1,
      wbs: wbs[i],
      timer: sum[i] ? b.reduce((t, j) => t + timer[j], 0) : timer[i],
      kostnad: sum[i] ? b.reduce((t, j) => t + kost[j], 0) : kost[i],
      konflikt
    };
  });
  if (d.kalenderTid) {
    const dm = d.dagMin || tpd * 60;
    const t = beregnTid({ prosjektStart: d.prosjektStart, prosjektStartTid: d.prosjektStartTid, dagMin: dm, kalender: d.kalenderTid, kalendere: d.kalendere, ressurser: d.ressurser, aktiviteter: l });
    const tm = l.map((a, i) => sum[i] || a.inaktiv ? 0 : (a.tildelinger ?? []).reduce((s2, x) => {
      const q = ress.get(x.ressurs);
      return q && q.type === "arbeid" ? s2 + t.r[i].varighetMin / 60 * (x.enheter || 0) / 100 : s2;
    }, 0));
    const ko = l.map((a, i) => sum[i] || a.inaktiv ? 0 : (a.fastKostnad || 0) + (a.tildelinger ?? []).reduce((s2, x) => {
      const q = ress.get(x.ressurs);
      if (!q) return s2;
      return q.type === "arbeid" ? s2 + t.r[i].varighetMin / 60 * (x.enheter || 0) / 100 * (q.sats || 0) : s2 + (x.enheter || 0) * (q.sats || 0);
    }, 0));
    const r2 = r.map((x, i) => {
      const y = t.r[i];
      const st = datoAv(y.start), sl = datoAv(y.slutt);
      const b = x.sammendrag ? barnAv(l, i).filter((j) => aktive[j]) : [];
      return {
        ...x,
        vedDagslutt: false,
        start: st,
        slutt: sl,
        es: kal.til(st),
        ef: y.milepael ? kal.til(st) : kal.tilBakover(sl),
        slakk: Math.round(y.slakkMin / dm * 10) / 10,
        friSlakk: Math.round(y.friSlakkMin / dm * 10) / 10,
        kritisk: y.kritisk,
        startTid: fraTid(y.start),
        sluttTid: fraTid(y.slutt),
        timer: x.sammendrag ? b.reduce((s2, j) => s2 + tm[j], 0) : tm[i],
        kostnad: x.sammendrag ? b.reduce((s2, j) => s2 + ko[j], 0) : ko[i]
      };
    });
    return { r: medKalkyle(l, r2, (i) => t.r[i].varighetMin / 60), kal, feil: t.feil ?? feil, sluttNr: kal.tilBakover(datoAv(t.slutt)) };
  }
  return { r: medKalkyle(l, r, (i) => r[i].milepael ? 0 : (r[i].ef - r[i].es + 1) * tpd), kal, feil, sluttNr: slutt };
}
function ressursbruk(d, r) {
  const ut = /* @__PURE__ */ new Map();
  d.aktiviteter.forEach((a, i) => {
    if (r[i].sammendrag || r[i].milepael || a.inaktiv) return;
    for (const t of a.tildelinger ?? []) {
      let m = ut.get(t.ressurs);
      if (!m) ut.set(t.ressurs, m = /* @__PURE__ */ new Map());
      const enh = a.kalkyle && r[i].mannskap != null && (a.tildelinger ?? []).length === 1 ? Math.round(r[i].mannskap * 100) : t.enheter || 0;
      for (let k = r[i].es; k <= r[i].ef; k++) m.set(k, (m.get(k) ?? 0) + enh);
    }
  });
  return ut;
}
var TYPE = { FS: "FS", AS: "FS", SS: "SS", FF: "FF", AA: "FF", SF: "SF", SA: "SF" };
var VIS = { FS: "AS", SS: "SS", FF: "AA", SF: "SA" };
function lenkerTekst(a, nrAv) {
  return (a.forgjengere ?? []).map((f) => {
    const nr = nrAv.get(f.uid);
    if (!nr) return null;
    const pm = (v) => v > 0 ? `+${String(v).replace(".", ",")}` : String(v).replace(".", ",");
    const lag = f.lagMin ? f.lagMin % 60 === 0 ? `${pm(f.lagMin / 60)}t` : `${pm(f.lagMin)}min` : f.lag ? f.lagKalender ? `${pm(Math.round(f.lag * 7 / 5))}ed` : `${pm(f.lag)}d` : "";
    return `${nr}${f.type !== "FS" || lag ? VIS[f.type] : ""}${lag}`;
  }).filter(Boolean).join(", ");
}
function tolkLenker(t, uidAv, egen, varAv, timerPerDag = 8) {
  const ut = [];
  for (const del of t.split(/[,;]/).map((x) => x.trim().toUpperCase().replace(/\s+/g, "")).filter(Boolean)) {
    const m = /^(?:(FS|AS|SS|FF|AA|SF|SA))?(\d+)(FS|AS|SS|FF|AA|SF|SA)?(?:([+-])(\d+(?:[.,]\d+)?)(%|[A-ZÆØÅ]+)?)?$/.exec(del);
    if (!m) return `Forst\xE5r ikke \xAB${del}\xBB. Skriv som i MS Project: 3, 5SS+2d, 7AA-1d, 8SA, 4AS+3t eller 6AS+50%`;
    const uid = uidAv.get(Number(m[2]));
    if (!uid) return `Det finnes ingen rad ${m[2]}`;
    if (uid === egen) return "En aktivitet kan ikke vente p\xE5 seg selv";
    const type = TYPE[m[3] ?? m[1] ?? "FS"] ?? "FS";
    const fortegn = m[4] === "-" ? -1 : 1;
    const n = m[5] ? Number(m[5].replace(",", ".")) : 0;
    const enhet = m[6] ?? "D";
    let lag = 0;
    let lagMin;
    let lagKalender;
    const tpd = timerPerDag > 0 ? timerPerDag : 8;
    if (!m[5]) lag = 0;
    else if (enhet === "%") lag = Math.round((varAv?.get(uid) ?? 0) * n / 100);
    else if (["D", "DAG", "DAGER", "DAY", "DAYS", "DG"].includes(enhet)) lag = n;
    else if (["T", "TIME", "TIMER", "H", "HR", "HRS", "HOUR", "HOURS"].includes(enhet)) {
      lagMin = Math.round(n * 60);
      lag = n / tpd;
    } else if (["MIN", "M", "MINUTT", "MINUTTER", "MINS", "MINUTE", "MINUTES"].includes(enhet)) {
      lagMin = Math.round(n);
      lag = n / 60 / tpd;
    } else if (["U", "UKE", "UKER", "W", "WK", "WKS", "WEEK", "WEEKS"].includes(enhet)) lag = n * 5;
    else if (["MND", "MO", "MON", "M\xC5NED", "M\xC5NEDER", "MONTH", "MONTHS"].includes(enhet)) lag = n * 20;
    else if (["ED", "EDAG", "EDAGER", "EDAY", "EDAYS"].includes(enhet)) {
      lag = n * 5 / 7;
      lagKalender = true;
    } else if (["EU", "EW", "EUKE", "EWK"].includes(enhet)) lag = n * 5;
    else return `Ukjent enhet \xAB${m[6]}\xBB i \xAB${del}\xBB. Bruk d, t, min, u, mnd, ed eller %`;
    const l = { uid, type, lag: fortegn * Math.round(lag * 100) / 100 };
    if (lagMin != null) l.lagMin = fortegn * lagMin;
    if (lagKalender) l.lagKalender = true;
    ut.push(l);
  }
  return ut;
}
var PALETT = ["#93c5fd", "#fcd34d", "#86efac", "#f9a8d4", "#c4b5fd", "#fdba74", "#5eead4", "#fca5a5", "#a5b4fc", "#bef264", "#f0abfc", "#7dd3fc"];
function firmaFarge(f) {
  if (!f) return "#94a3b8";
  let h = 0;
  for (const c of f.trim().toLowerCase()) h = h * 31 + c.charCodeAt(0) >>> 0;
  return PALETT[h % PALETT.length];
}
function mspdi(d, r, navn, basis) {
  const x = (s) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f￾￿]/g, "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const tpd = d.timerPerDag || 8;
  const dm = d.kalenderTid ? d.dagMin || Math.round(tpd * 60) : Math.round(tpd * 60);
  const ltype = { FF: 0, FS: 1, SF: 2, SS: 3 };
  const ctype = { ASAP: 0, MSO: 2, MFO: 3, SNET: 4, SNLT: 5, FNET: 6, FNLT: 7 };
  const varig = (min) => {
    const m = Math.max(0, Math.round(min));
    return `PT${Math.floor(m / 60)}H${m % 60}M0S`;
  };
  const kl = (m) => {
    const v = (Math.round(m) % 1440 + 1440) % 1440;
    return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}:00`;
  };
  const uke = arbeidsukeAv(d);
  const ukeOk = [0, 1, 2, 3, 4, 5, 6].some((u) => (uke[u] ?? []).length) ? uke : standardUke(tpd);
  const vanlig = [1, 2, 3, 4, 5, 6, 0].map((u) => ukeOk[u] ?? []).find((l) => l.length) ?? [[420, 900]];
  const dagStart = kl(vanlig[0][0]), dagSlutt = kl(vanlig[vanlig.length - 1][1]);
  const tider = (l) => l.length ? `<DayWorking>1</DayWorking><WorkingTimes>${l.map(([a, b]) => `<WorkingTime><FromTime>${kl(a)}</FromTime><ToTime>${kl(b)}</ToTime></WorkingTime>`).join("")}</WorkingTimes>` : "<DayWorking>0</DayWorking>";
  const ukedager = [1, 2, 3, 4, 5, 6, 7].map((dt) => `<WeekDay><DayType>${dt}</DayType>${tider(ukeOk[dt - 1] ?? [])}</WeekDay>`).join("");
  const sisteDato = r.reduce((m, b) => b.slutt && b.slutt > m ? b.slutt : m, d.prosjektStart);
  const y0 = fraIso(d.prosjektStart).getFullYear() - 1, y1 = Math.max(y0 + 7, fraIso(sisteDato).getFullYear() + 2);
  const dag = /* @__PURE__ */ new Map();
  for (let y = y0; y <= y1; y++) for (const [k, v] of helligdager(y)) dag.set(k, { navn: v, tid: [] });
  const egne = unntakAv(d);
  if (!d.unntak) {
    for (const f of d.fridager ?? []) if (/^\d{4}-\d{2}-\d{2}$/.test(f) && !dag.has(f)) dag.set(f, { navn: "Fridag", tid: [] });
  }
  for (const u of egne) for (const k of datoerI(u.fra, u.til || u.fra)) {
    if (u.tider?.length) dag.set(k, { navn: u.navn || "Arbeidsdag", tid: u.tider });
    else if (!helligdagNavn(k) || dag.get(k)?.tid.length) dag.set(k, { navn: helligdagNavn(k) ?? (u.navn || "Fridag"), tid: [] });
  }
  const perioder = [];
  for (const k of [...dag.keys()].sort()) {
    const v = dag.get(k);
    const s2 = perioder[perioder.length - 1];
    if (s2 && s2.navn === v.navn && JSON.stringify(s2.tid) === JSON.stringify(v.tid) && iso(leggTil(fraIso(s2.til), 1)) === k) s2.til = k;
    else perioder.push({ fra: k, til: k, navn: v.navn, tid: v.tid });
  }
  const unntak = perioder.map((p) => `<Exception><EnteredByOccurrences>0</EnteredByOccurrences><TimePeriod><FromDate>${p.fra}T00:00:00</FromDate><ToDate>${p.til}T23:59:00</ToDate></TimePeriod><Occurrences>1</Occurrences><Name>${x(p.navn)}</Name><Type>1</Type>${tider(p.tid)}</Exception>`).join("");
  const kalender = `<Calendars><Calendar><UID>1</UID><Name>${x(d.kalenderTid?.navn || "Norsk arbeidskalender")}</Name><IsBaseCalendar>1</IsBaseCalendar><BaseCalendarUID>-1</BaseCalendarUID><WeekDays>${ukedager}</WeekDays><Exceptions>${unntak}</Exceptions></Calendar></Calendars>`;
  const samme = (t, dato) => t && t.slice(0, 10) === dato && /T\d{2}:\d{2}/.test(t) ? `${t.slice(0, 16)}:00` : null;
  const minAv = (i) => {
    const a = d.aktiviteter[i], b = r[i];
    return b.milepael ? 0 : d.kalenderTid && a.varighetMin != null && !b.sammendrag ? a.varighetMin : Math.max(0, b.ef - b.es + 1) * dm;
  };
  const pstAv = (i) => r[i].sammendrag ? 0 : Math.max(0, Math.min(100, Math.round(d.aktiviteter[i].ferdig || 0)));
  const erArbeid = (uid) => (d.ressurser ?? []).find((q) => q.uid === uid)?.type === "arbeid";
  const tildAv = (i) => (d.aktiviteter[i].tildelinger ?? []).filter((t) => (d.ressurser ?? []).some((q) => q.uid === t.ressurs));
  const startAv = (i) => r[i].startTid ?? `${r[i].start}T${r[i].vedDagslutt ? dagSlutt : dagStart}`;
  const sluttAv = (i) => r[i].milepael ? startAv(i) : r[i].sluttTid ?? `${r[i].slutt}T${dagSlutt}`;
  const faktiskStart = (i) => {
    const a = d.aktiviteter[i];
    return a.faktiskStart ? samme(a.faktiskStartTid, a.faktiskStart) ?? `${a.faktiskStart}T${dagStart}` : pstAv(i) > 0 ? startAv(i) : null;
  };
  const faktiskSlutt = (i) => {
    const a = d.aktiviteter[i];
    return a.faktiskSlutt ? samme(a.faktiskSluttTid, a.faktiskSlutt) ?? `${a.faktiskSlutt}T${dagSlutt}` : pstAv(i) >= 100 ? sluttAv(i) : null;
  };
  const tk = new TidKalender(d.kalenderTid ?? { uid: 1, navn: "", uker: ukeOk, unntak: tidUnntak(d, fraIso(d.prosjektStart).getFullYear() - 1, fraIso(d.prosjektStart).getFullYear() + 12) });
  const stoppAv = (i) => {
    const p = pstAv(i);
    if (p <= 0 || r[i].sammendrag) return null;
    if (p >= 100) return faktiskSlutt(i);
    const fs = faktiskStart(i);
    if (!fs) return null;
    const t = tk.pluss(tilTid(fs), Math.round(minAv(i) * p / 100));
    return Number.isFinite(t) ? fraTid(t) : null;
  };
  const tasks = d.aktiviteter.map((a, i) => {
    const b = r[i];
    const bg = begrensningAv(a);
    const bs = basis?.[a.uid];
    const stopp = stoppAv(i);
    const min = minAv(i);
    const st = startAv(i);
    const sl = sluttAv(i);
    const p = pstAv(i);
    const fs = faktiskStart(i), ff = faktiskSlutt(i);
    const arb = b.sammendrag ? 0 : tildAv(i).filter((t) => erArbeid(t.ressurs)).reduce((n, t) => n + min * (t.enheter || 0) / 100, 0);
    const fMin = Math.round(min * p / 100), fArb = Math.round(arb * p / 100);
    const lenke = (f) => {
      const lag = f.lagMin != null ? f.lagMin * 10 : f.lagKalender ? Math.round(f.lag * 7 / 5) * 14400 : Math.round((f.lag || 0) * dm * 10);
      return `<PredecessorLink><PredecessorUID>${f.uid}</PredecessorUID><Type>${ltype[f.type]}</Type><CrossProject>0</CrossProject><LinkLag>${lag}</LinkLag><LagFormat>${f.lagMin != null ? 5 : f.lagKalender ? 8 : 7}</LagFormat></PredecessorLink>`;
    };
    return `<Task><UID>${a.uid}</UID><ID>${i + 1}</ID><Name>${x(a.navn)}</Name><Active>${a.inaktiv ? 0 : 1}</Active><Manual>${a.manuell && !b.sammendrag ? 1 : 0}</Manual><Type>0</Type><WBS>${x(b.wbs)}</WBS><OutlineNumber>${x(b.wbs)}</OutlineNumber><OutlineLevel>${a.niva + 1}</OutlineLevel><Start>${st}</Start><Finish>${sl}</Finish><Duration>${varig(min)}</Duration><DurationFormat>7</DurationFormat>${arb > 0 ? `<Work>${varig(arb)}</Work>` : ""}${stopp ? `<Stop>${stopp}</Stop><Resume>${stopp}</Resume>` : ""}<Milestone>${b.milepael ? 1 : 0}</Milestone><Summary>${b.sammendrag ? 1 : 0}</Summary><Critical>${b.kritisk ? 1 : 0}</Critical><FixedCost>${Math.round((a.fastKostnad || 0) * 100)}</FixedCost><PercentComplete>${p}</PercentComplete>${b.sammendrag ? "" : `<PercentWorkComplete>${p}</PercentWorkComplete>`}${fs ? `<ActualStart>${fs}</ActualStart>` : ""}${ff ? `<ActualFinish>${ff}</ActualFinish>` : ""}${b.sammendrag ? "" : `<ActualDuration>${varig(fMin)}</ActualDuration>${arb > 0 ? `<ActualWork>${varig(fArb)}</ActualWork>` : ""}<RemainingDuration>${varig(min - fMin)}</RemainingDuration>${arb > 0 ? `<RemainingWork>${varig(arb - fArb)}</RemainingWork>` : ""}`}<ConstraintType>${ctype[bg.type]}</ConstraintType>${bg.dato && bg.type !== "ASAP" ? `<ConstraintDate>${samme(a.begrensningTid, bg.dato) ?? `${bg.dato}T${bg.type === "FNET" || bg.type === "FNLT" || bg.type === "MFO" ? dagSlutt : dagStart}`}</ConstraintDate>` : ""}${a.frist ? `<Deadline>${a.frist}T${dagSlutt}</Deadline>` : ""}${a.notat ? `<Notes>${x(a.notat)}</Notes>` : ""}${(a.forgjengere ?? []).filter((f) => d.aktiviteter.some((y) => y.uid === f.uid)).map(lenke).join("")}${a.firma ? `<ExtendedAttribute><FieldID>188743731</FieldID><Value>${x(a.firma)}</Value></ExtendedAttribute>` : ""}${bs ? `<Baseline><Number>0</Number><Start>${bs.s}T${dagStart}</Start><Finish>${bs.e}T${dagSlutt}</Finish></Baseline>` : ""}</Task>`;
  }).join("\n");
  const ressurser = (d.ressurser ?? []).map((q) => `<Resource><UID>${q.uid}</UID><ID>${q.uid}</ID><Name>${x(q.navn)}</Name><Type>${q.type === "arbeid" ? 1 : q.type === "materiale" ? 0 : 2}</Type>${q.gruppe ? `<Group>${x(q.gruppe)}</Group>` : ""}${q.type === "kostnad" ? "" : `<MaxUnits>${(q.maks || 100) / 100}</MaxUnits><StandardRate>${q.sats || 0}</StandardRate><StandardRateFormat>2</StandardRateFormat>`}</Resource>`).join("");
  let au = 1;
  const tildelinger = d.aktiviteter.flatMap((a, i) => tildAv(i).map((t) => {
    const p = pstAv(i);
    const w = erArbeid(t.ressurs) ? Math.round(minAv(i) * (t.enheter || 0) / 100) : 0;
    const fw = Math.round(w * p / 100);
    const fs = faktiskStart(i), ff = faktiskSlutt(i);
    return `<Assignment><UID>${au++}</UID><TaskUID>${a.uid}</TaskUID><ResourceUID>${t.ressurs}</ResourceUID><PercentWorkComplete>${p}</PercentWorkComplete>${ff ? `<ActualFinish>${ff}</ActualFinish>` : ""}${fs ? `<ActualStart>${fs}</ActualStart>` : ""}${w > 0 ? `<ActualWork>${varig(fw)}</ActualWork><RegularWork>${varig(w)}</RegularWork><RemainingWork>${varig(w - fw)}</RemainingWork>` : ""}${stoppAv(i) ? `<Stop>${stoppAv(i)}</Stop><Resume>${stoppAv(i)}</Resume>` : ""}<Units>${(t.enheter || 0) / 100}</Units>${w > 0 ? `<Work>${varig(w)}</Work>` : ""}</Assignment>`;
  })).join("");
  const arbDager = [0, 1, 2, 3, 4, 5, 6].filter((u) => (ukeOk[u] ?? []).length).length || 5;
  const tider0 = d.aktiviteter.map((_, i) => r[i]).filter((b) => b && b.start);
  const forsteStart = tider0.reduce((m, b) => {
    const t = b.startTid ?? `${b.start}T${dagStart}`;
    return t < m ? t : m;
  }, `${d.prosjektStart}T${dagStart}`);
  const sisteSlutt = tider0.reduce((m, b) => {
    const t = b.milepael ? b.startTid ?? `${b.start}T${b.vedDagslutt ? dagSlutt : dagStart}` : b.sluttTid ?? `${b.slutt}T${dagSlutt}`;
    return t > m ? t : m;
  }, forsteStart);
  const oppgave0 = `<Task><UID>0</UID><ID>0</ID><Name>${x(navn)}</Name><Active>1</Active><Manual>0</Manual><Type>1</Type><WBS>0</WBS><OutlineNumber>0</OutlineNumber><OutlineLevel>0</OutlineLevel><Start>${forsteStart}</Start><Finish>${sisteSlutt}</Finish><DurationFormat>7</DurationFormat><Milestone>0</Milestone><Summary>1</Summary><Critical>0</Critical><ConstraintType>0</ConstraintType></Task>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Project xmlns="http://schemas.microsoft.com/project"><SaveVersion>14</SaveVersion><Name>${x(navn)}</Name><Title>${x(navn)}</Title><ScheduleFromStart>1</ScheduleFromStart><StartDate>${forsteStart}</StartDate><CurrencySymbol>kr</CurrencySymbol><CurrencyCode>NOK</CurrencyCode><CalendarUID>1</CalendarUID><DefaultStartTime>${dagStart}</DefaultStartTime><DefaultFinishTime>${dagSlutt}</DefaultFinishTime><MinutesPerDay>${dm}</MinutesPerDay><MinutesPerWeek>${dm * arbDager}</MinutesPerWeek><DaysPerMonth>20</DaysPerMonth><DefaultTaskType>0</DefaultTaskType><DurationFormat>7</DurationFormat><WorkFormat>2</WorkFormat><HonorConstraints>1</HonorConstraints><NewTasksEstimated>1</NewTasksEstimated><SplitsInProgressTasks>1</SplitsInProgressTasks><TaskUpdatesResource>1</TaskUpdatesResource><WeekStartDay>1</WeekStartDay><AutoAddNewResourcesAndTasks>1</AutoAddNewResourcesAndTasks><Autolink>1</Autolink><NewTasksAreManual>0</NewTasksAreManual>
<ExtendedAttributes><ExtendedAttribute><FieldID>188743731</FieldID><FieldName>Text1</FieldName><Alias>Fag/firma</Alias></ExtendedAttribute></ExtendedAttributes>
${kalender}
<Tasks>
${oppgave0}
${tasks}
</Tasks><Resources>${ressurser}</Resources><Assignments>${tildelinger}</Assignments></Project>`;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  BEGRENSNINGER,
  Kalender,
  arbeidsukeAv,
  barnAv,
  begrensningAv,
  beregn,
  datoerI,
  erSammendrag,
  firmaFarge,
  fraIso,
  helligdagNavn,
  helligdager,
  iso,
  kalenderAv,
  lenkerTekst,
  mspdi,
  ressursbruk,
  standardUke,
  tidUnntak,
  tolkLenker,
  unntakAv
});
