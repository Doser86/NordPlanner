// Synk med MTN-reg for prosjektet som er åpent: synker når prosjektet åpnes og når du trykker «Synk».
// Er samme ting endret både her og i portalen, spør ViddePlanner hvilken versjon som skal gjelde.
import { useEffect, useRef, useState } from "react";
import { MtnDialog } from "./MtnDialog";

const np = () => (window as any).nordplanner;
type Konflikt = { nokkel: string; hvor: string; type: string; tittel: string; min: string; portal: string; felter: string[] };
type Svar = { ok?: boolean; opp?: number; ned?: number; meldinger?: string[]; sistSynket?: string; konflikter?: Konflikt[]; feil?: string; ikkeKoblet?: boolean };
const klokke = (s: string) => new Date(s).toLocaleTimeString("nb-NO", { hour: "2-digit", minute: "2-digit" });
const vent = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function MtnSynk({ localId, onEndret, onKlar }: { localId: string; onEndret: () => void; onKlar: () => void }) {
  const [koblet, setKoblet] = useState<{ mtnProsjektId: string | null; sistSynket: string | null } | null>(null);
  const [innlogget, setInnlogget] = useState<boolean | null>(null);
  const [status, setStatus] = useState(""); const [busy, setBusy] = useState(false);
  const [konflikter, setKonflikter] = useState<Konflikt[] | null>(null);
  const [dialog, setDialog] = useState<null | "push" | "login">(null);
  const klar = useRef(false);
  const ferdigOppstart = () => { if (!klar.current) { klar.current = true; onKlar(); } };

  async function kjor(valg: Record<string, string> = {}, ventFørst = false) {
    setBusy(true); setStatus("Synker …");
    if (ventFørst) await vent(2000); // lar autolagringen i planen bli ferdig først
    const r: Svar = await np().mtn.sync(localId, valg); setBusy(false);
    if (r?.konflikter?.length) { setKonflikter(r.konflikter); setStatus("Må velges"); ferdigOppstart(); return; }
    setKonflikter(null);
    if (r?.feil) { setStatus("⚠ " + r.feil); const s = await np().mtn.status(); setInnlogget(!!s.connected); ferdigOppstart(); return; }
    if (r?.ok) {
      setStatus(r.sistSynket ? `Synket ${klokke(r.sistSynket)}` : "Synket");
      if ((r.opp || 0) + (r.ned || 0) > 0) onEndret();
      if (r.meldinger?.length) alert(r.meldinger.join("\n\n"));
      setKoblet(await np().mtn.link(localId));
    }
    ferdigOppstart();
  }

  useEffect(() => {
    let av = false;
    (async () => {
      try {
        const k = await np().mtn.link(localId); const s = await np().mtn.status(); if (av) return;
        setKoblet(k); setInnlogget(!!s.connected);
        if (k?.mtnProsjektId && s.connected) await kjor(); else ferdigOppstart();
      } catch { setStatus("⚠ Kunne ikke synke"); ferdigOppstart(); } // planen åpnes uansett
    })();
    np().mtn.onLoggedOut?.(() => { setInnlogget(false); setStatus("Logget ut av MTN-reg"); });
    return () => { av = true; };
  }, [localId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!koblet || innlogget === null) return null;
  return (
    <>
      {!koblet.mtnProsjektId ? <button className="np-knapp" onClick={() => setDialog("push")}>↑ Koble til MTN-reg</button>
        : !innlogget ? <button className="np-knapp" onClick={() => setDialog("login")}>🔒 Logg inn for å synke</button>
        : <span className="mtn-synk"><button className="np-knapp" disabled={busy} onClick={() => kjor({}, true)}>⟳ Synk med MTN-reg</button>
            <small>{status || (koblet.sistSynket ? `Synket ${klokke(koblet.sistSynket)}` : "")}</small></span>}
      {dialog && <MtnDialog mode={dialog} localId={localId} onClose={async () => { setDialog(null); const s = await np().mtn.status(); setInnlogget(!!s.connected); setKoblet(await np().mtn.link(localId)); }}
        onOpened={() => {}} onLinked={(r: Svar) => { if (r?.konflikter?.length) setKonflikter(r.konflikter); else if ((r?.opp || 0) + (r?.ned || 0) > 0) onEndret(); }} />}
      {konflikter && <KonfliktDialog liste={konflikter} onAvbryt={() => { setKonflikter(null); setStatus("Ikke synket"); }} onFullfor={(valg) => kjor(valg)} />}
    </>
  );
}

function KonfliktDialog({ liste, onAvbryt, onFullfor }: { liste: Konflikt[]; onAvbryt: () => void; onFullfor: (valg: Record<string, string>) => void }) {
  const [valg, setValg] = useState<Record<string, string>>({});
  const alle = (v: string) => setValg(Object.fromEntries(liste.map((k) => [k.nokkel, v])));
  const mangler = liste.some((k) => !valg[k.nokkel]);
  const grupper = [...new Set(liste.map((k) => k.hvor))];
  return (
    <div className="np-overlegg">
      <div className="np-dialog" style={{ width: 640, maxHeight: "85vh", display: "flex", flexDirection: "column" }}>
        <h3>Endret begge steder</h3>
        <p className="mtn-info">Dette er endret både i ViddePlanner og i portalen siden forrige synk. Velg hvilken versjon som skal gjelde – den blir lagret begge steder.</p>
        <div className="mtn-alle"><button className="np-knapp" onClick={() => alle("min")}>Bruk min for alle</button><button className="np-knapp" onClick={() => alle("portal")}>Bruk portalens for alle</button></div>
        <div style={{ overflow: "auto", flex: 1 }}>
          {grupper.map((g) => (
            <div key={g}>
              <div className="ct-section">{g}</div>
              {liste.filter((k) => k.hvor === g).map((k) => (
                <div key={k.nokkel} className="mtn-konflikt">
                  <div className="mtn-konflikt-tittel"><b>{k.tittel}</b> <small>{k.type}{k.felter.length ? ` · endret: ${k.felter.join(", ")}` : ""}</small></div>
                  <div className="mtn-konflikt-valg">
                    <button className={valg[k.nokkel] === "min" ? "valgt" : ""} onClick={() => setValg({ ...valg, [k.nokkel]: "min" })}><small>Min (ViddePlanner)</small><span>{k.min}</span></button>
                    <button className={valg[k.nokkel] === "portal" ? "valgt" : ""} onClick={() => setValg({ ...valg, [k.nokkel]: "portal" })}><small>Portalens</small><span>{k.portal}</span></button>
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div className="np-dialog-knapper">
          <button className="primary" disabled={mangler} onClick={() => onFullfor(valg)}>Fullfør synk</button>
          <button className="sekundaer" onClick={onAvbryt}>Avbryt</button>
        </div>
      </div>
    </div>
  );
}
