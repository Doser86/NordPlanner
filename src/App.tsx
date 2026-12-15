import { useEffect, useState } from "react";
import logo from "./logo.png";
import hoveSort from "./hove-logo-sort.png";
import hoveHvit from "./hove-logo-hvit.png";
import ProsjektPlanlegger from "./components/ProsjektPlanlegger";
import ProsjektKortid from "./pages/ProsjektKortid";
import { UpdateBanner, type UpdateInfo } from "./components/UpdateBanner";
import { MtnDialog } from "./components/MtnDialog";
import { MtnSynk } from "./components/MtnSynk";
import { SPRAK_LISTE, hentSprak, settSprak, useSprak } from "./sprak";
import { useMeny } from "./meny";

const np = () => (window as any).nordplanner;
type Prosjekt = { id: string; navn: string; fil?: string };
function hentTema() { return (document.documentElement.dataset.theme || localStorage.getItem("nordplanner.tema") || "light") as "light" | "dark"; }

export function App() {
  const [tema, setTema] = useState<"light" | "dark">(hentTema());
  const byttTema = () => { const ny = tema === "light" ? "dark" : "light"; localStorage.setItem("nordplanner.tema", ny); document.documentElement.dataset.theme = ny; setTema(ny); };
  const temaKnapp = <button className="np-knapp" title="Bytt tema" onClick={byttTema}>{tema === "light" ? "☽ Mørkt" : "☀ Lyst"}</button>;

  const sprakNaa = useSprak();
  const sprakVelger = (
    <select className="np-knapp np-sprak" value={sprakNaa} title="Språk / Language" onChange={(e) => settSprak(e.target.value as any)}>
      {SPRAK_LISTE.map((s) => <option key={s.kode} value={s.kode}>{s.flagg} {s.navn}</option>)}
    </select>
  );

  const [liste, setListe] = useState<Prosjekt[]>([]);
  const [valgt, setValgt] = useState<Prosjekt | null>(null);
  const [fane, setFane] = useState<"plan" | "kortid">((new URLSearchParams(window.location.search).get("fane") as any) || "plan");
  const [nyNavn, setNyNavn] = useState<string | null>(new URLSearchParams(window.location.search).get("ny") ? "Nytt prosjekt" : null);
  const [travel, setTravel] = useState("");
  const [innholdNr, setInnholdNr] = useState(0); // øker når synk har endret planene → planleggeren lastes på nytt
  const [synkKlar, setSynkKlar] = useState(false);
  const [mtn, setMtn] = useState<null | { mode: "pull" | "push"; localId?: string }>(new URLSearchParams(window.location.search).get("mtn") ? { mode: "pull" } : null);
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [updProgress, setUpdProgress] = useState<number | null>(null);
  useEffect(() => { const n = np(); if (!n?.update) return; n.update.onAvailable((i: UpdateInfo) => setUpdate(i)); n.update.onProgress((pr: number) => setUpdProgress(pr)); }, []);
  const installUpdate = async () => {
    setUpdProgress(0);
    try { const r = await np().update.install();
      if (r?.how === "opened") alert("Installasjonen er startet. Følg veiledningen, og start ViddePlanner på nytt etterpå.");
      else if (r?.how === "appimage") alert("Den nye versjonen ligger i Nedlastinger. Start den derfra.");
      else if (r?.file) alert("Filen er lastet ned til Nedlastinger. Dobbeltklikk den for å installere.");
      setUpdate(null);
    } catch { alert("Kunne ikke laste ned oppdateringen."); }
    setUpdProgress(null);
  };
  const mtnDialog = mtn ? <MtnDialog mode={mtn.mode} localId={mtn.localId} onClose={() => setMtn(null)} onOpened={(pr) => { setMtn(null); last(); setSynkKlar(false); setValgt(pr); }} /> : null;
  const updateBanner = update ? <UpdateBanner info={update} progress={updProgress} onInstall={installUpdate} onLater={() => setUpdate(null)} onSkip={() => { np().update.skip(update.version); setUpdate(null); }} /> : null;
  const last = () => np()?.liste().then((l: Prosjekt[]) => setListe(l || []));
  useEffect(() => { last(); const o = new URLSearchParams(window.location.search).get("open"); if (o) np()?.liste().then((l: Prosjekt[]) => { const p = (l || []).find((x) => x.id === o); if (p) setValgt(p); }); }, []);

  const lagProsjekt = async (navn: string) => { setNyNavn(null); const p = await np().nyttProsjekt(navn.trim() || "Nytt prosjekt"); if (p && p.id) setValgt(p); };
  const aapneFil = async () => { const p = await np().aapne(); if (p && p.id) setValgt(p); else if (p && p.feil) alert(p.feil); };
  const importer = async () => { setTravel("Leser fila ..."); try { const p = await np().importerFil(); if (p && p.id) setValgt(p); else if (p && p.feil) alert(p.feil); } finally { setTravel(""); } };

  const lukkProsjekt = () => { setValgt(null); setFane("plan"); setSynkKlar(false); last(); };
  useMeny({
    ny: () => { setValgt(null); setNyNavn("Nytt prosjekt"); }, aapne: aapneFil, importer, mtnHent: () => setMtn({ mode: "pull" }), tema: byttTema,
    lukk: !!valgt && lukkProsjekt,
    lagreSom: !!valgt && (async () => { const r = await np().lagreSom(valgt!.id); if (r?.feil) alert(r.feil); }),
    plan: !!valgt && (() => setFane("plan")), kortid: !!valgt && (() => setFane("kortid")),
  });

  if (!np()) return <div className="start-side"><p>ViddePlanner må kjøre som skrivebordsprogram.</p></div>;

  if (valgt) return (
    <div className="np-skall">
      <div className="np-topp">
        <button className="np-knapp" onClick={lukkProsjekt}>← Prosjekter</button>
        <img src={logo} alt="" /><b>{valgt.navn}</b>
        <div className="np-faner">
          <button className={fane === "plan" ? "aktiv" : ""} onClick={() => setFane("plan")}>📐 Planlegger</button>
          <button className={fane === "kortid" ? "aktiv" : ""} onClick={() => setFane("kortid")}>🗓 3-ukers plan</button>
        </div>
        <span className="np-rom" />
        <MtnSynk key={valgt.id} localId={valgt.id} onEndret={() => setInnholdNr((n) => n + 1)} onKlar={() => setSynkKlar(true)} />
        {sprakVelger}{temaKnapp}<small>ViddePlanner v0.2</small>
      </div>
      <div className="np-innhold">
        {!synkKlar ? <p className="start-travel" style={{ padding: 24 }}>Synker med MTN-reg …</p>
          : fane === "plan" ? <ProsjektPlanlegger key={`p${innholdNr}`} prosjektId={valgt.id} /> : <ProsjektKortid key={`k${innholdNr}`} prosjektId={valgt.id} />}
      </div>
      {updateBanner}{mtnDialog}
    </div>
  );

  return (
    <div className="start-side">
      <div className="start-topp"><span className="np-rom" />{sprakVelger}{temaKnapp}</div>
      <div className="start-hero">
        <img src={logo} alt="" className="start-logo" />
        <h1>ViddePlanner</h1>
        <p className="start-under">Fremdriftsplanlegging som MS Project - helt offline. Planene dine er dine egne filer.</p>
        <div className="start-knapper">
          <button className="primary" onClick={() => setNyNavn("Nytt prosjekt")}>+ Nytt prosjekt</button>
          <button className="sekundaer" onClick={aapneFil}>📂 Åpne .nplan</button>
          <button className="sekundaer" onClick={importer}>⬇ Importer fra MS Project</button>
          <button className="sekundaer" onClick={() => setMtn({ mode: "pull" })}>↓ Hent fra MTN-reg</button>
        </div>
        {travel && <p className="start-travel">{travel}</p>}
        <p className="start-hint">MS Project / Primavera: eksporter planen til XML og velg den her. (.mpp/.xer kommer når Java/MPXJ er lagt inn.)</p>
      </div>
      {liste.length > 0 && (
        <div className="start-liste">
          <h2>Siste prosjekter</h2>
          <div className="start-rutenett">
            {liste.map((p) => (
              <button key={p.id} className="start-kort" onClick={() => { setSynkKlar(false); setValgt(p); }}>
                <span className="start-kort-tekst"><b>{p.navn}</b><small>{p.fil}</small></span>
              </button>
            ))}
          </div>
        </div>
      )}
      {updateBanner}{mtnDialog}
      <div className="start-bunn"><span>Utviklet av</span><img src={tema === "light" ? hoveSort : hoveHvit} className="hove-logo" alt="Høve Automasjon & Design" /></div>

      {nyNavn !== null && (
        <div className="np-overlegg" onClick={() => setNyNavn(null)}>
          <form className="np-dialog" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); lagProsjekt(nyNavn); }}>
            <h3>Nytt prosjekt</h3>
            <label>Navn på prosjektet
              <input autoFocus value={nyNavn} onChange={(e) => setNyNavn(e.target.value)} />
            </label>
            <div className="np-dialog-knapper">
              <button type="submit" className="primary">Lag prosjekt</button>
              <button type="button" className="sekundaer" onClick={() => setNyNavn(null)}>Avbryt</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
