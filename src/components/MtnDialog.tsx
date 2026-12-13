import { useEffect, useState } from "react";

const np = () => (window as any).nordplanner;
type Status = { connected: boolean; user: { navn?: string; kunde?: { navn?: string } } | null } | null;
type PortalProsjekt = { id: string; navn: string; nummer?: string | null };
type Kunde = { kontaktId: string; kundeNavn: string };

// Innlogging med e-post og passord (samme som i portalen). Har brukeren flere kunder, velges kunden her.
export function MtnInnlogging({ onInnlogget }: { onInnlogget: () => void }) {
  const [epost, setEpost] = useState(""); const [passord, setPassord] = useState("");
  const [kunder, setKunder] = useState<{ liste: Kunde[]; valgToken: string } | null>(null);
  const [busy, setBusy] = useState(false); const [feil, setFeil] = useState("");
  async function loggInn(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setFeil("");
    const r = await np().mtn.login(epost.trim(), passord); setBusy(false);
    if (r?.feil) { setFeil(r.feil); return; }
    setPassord("");
    if (r?.velg) { setKunder({ liste: r.velg, valgToken: r.valgToken }); return; }
    onInnlogget();
  }
  async function velg(k: Kunde) {
    if (!kunder) return; setBusy(true); setFeil("");
    const r = await np().mtn.chooseCustomer(k.kontaktId, kunder.valgToken); setBusy(false);
    if (r?.feil) { setFeil(r.feil); setKunder(null); return; }
    onInnlogget();
  }
  if (kunder) return (
    <>
      <p className="mtn-info">Du har tilgang til flere kunder. Velg hvilken ViddePlanner skal kobles til:</p>
      {feil && <p className="mtn-feil">{feil}</p>}
      <div className="mtn-liste">
        {kunder.liste.map((k) => <div key={k.kontaktId} className="c-row static"><div style={{ flex: 1, minWidth: 0 }}>{k.kundeNavn}</div><button className="np-knapp" disabled={busy} onClick={() => velg(k)}>Velg</button></div>)}
      </div>
    </>
  );
  return (
    <form onSubmit={loggInn} className="mtn-skjema">
      <p className="mtn-info">Logg inn med samme e-post og passord som i MTN-reg-portalen. PC-en blir koblet til portalen, og koblingen kan fjernes i portalen under Min profil.</p>
      <label>E-post<input type="email" autoFocus required value={epost} onChange={(e) => setEpost(e.target.value)} /></label>
      <label>Passord<input type="password" required value={passord} onChange={(e) => setPassord(e.target.value)} /></label>
      {feil && <p className="mtn-feil">{feil}</p>}
      <div className="np-dialog-knapper"><button type="submit" className="primary" disabled={busy}>{busy ? "Logger inn …" : "Logg inn"}</button></div>
    </form>
  );
}

// pull: hent et portalprosjekt hit. push: koble dette prosjektet til et portalprosjekt (og synk). login: bare logg inn.
export function MtnDialog({ mode, localId, onClose, onOpened, onLinked }: { mode: "pull" | "push" | "login"; localId?: string; onClose: () => void; onOpened: (p: { id: string; navn: string }) => void; onLinked?: (r: any) => void }) {
  const [status, setStatus] = useState<Status>(null);
  const [projects, setProjects] = useState<PortalProsjekt[]>([]);
  const [busy, setBusy] = useState("");

  const last = async () => {
    const s = await np().mtn.status(); setStatus(s);
    if (s.connected && mode !== "login") { const p = await np().mtn.projects(); setProjects(Array.isArray(p) ? p : []); if (p && p.feil) alert(p.feil); }
  };
  useEffect(() => { last(); }, []);

  const pull = async (pid: string) => { setBusy("Henter planer fra portalen …"); const r = await np().mtn.pull(pid); setBusy(""); if (r?.feil) alert(r.feil); else onOpened(r); };
  const push = async (pid: string) => { setBusy("Kobler til og synker …"); const r = await np().mtn.push(localId, pid); setBusy(""); if (r?.feil) alert(r.feil); else { onLinked?.(r); onClose(); } };
  const tittel = mode === "push" ? "Koble til et prosjekt" : mode === "pull" ? "Hent prosjekt" : "Logg inn";

  return (
    <div className="np-overlegg" onClick={onClose}>
      <div className="np-dialog" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <h3>MTN-reg – {tittel}</h3>
        {!status ? <p className="ct-hint">Laster …</p> : !status.connected ? (
          <MtnInnlogging onInnlogget={() => { if (mode === "login") onClose(); else last(); }} />
        ) : (
          <>
            <div className="mtn-bruker">Innlogget{status.user?.navn ? ` som ${status.user.navn}` : ""}{status.user?.kunde?.navn ? ` · ${status.user.kunde.navn}` : ""}<button className="ub-link" onClick={async () => { await np().mtn.logout(); last(); }}>Logg ut</button></div>
            {mode === "login" ? <p className="mtn-info">Du er logget inn.</p> : <>
              <div className="ct-section">Prosjekter i portalen <span>{projects.length}</span></div>
              {mode === "push" && <p className="mtn-info">Velg prosjektet i portalen som dette prosjektet hører til. Planene synkes da begge veier.</p>}
              {busy && <p className="start-travel">{busy}</p>}
              <div className="mtn-liste">
                {projects.length === 0 && <p className="ct-hint">Ingen prosjekter funnet i portalen.</p>}
                {projects.map((p) => (
                  <div key={p.id} className="c-row static">
                    <div style={{ flex: 1, minWidth: 0 }}>{p.navn}{p.nummer ? ` · ${p.nummer}` : ""}</div>
                    <button className="np-knapp" disabled={!!busy} onClick={() => (mode === "push" ? push(p.id) : pull(p.id))}>{mode === "push" ? "Koble til" : "Hent ↓"}</button>
                  </div>
                ))}
              </div>
            </>}
          </>
        )}
        <div className="np-dialog-knapper"><button className="sekundaer" onClick={onClose}>Lukk</button></div>
      </div>
    </div>
  );
}
