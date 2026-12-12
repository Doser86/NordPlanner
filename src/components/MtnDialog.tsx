import { useEffect, useState } from "react";

const np = () => (window as any).nordplanner;
type Status = { connected: boolean; user: { navn?: string } | null } | null;
type PortalProsjekt = { id: string; navn: string; nummer?: string | null };

export function MtnDialog({ mode, localId, onClose, onOpened }: { mode: "pull" | "push"; localId?: string; onClose: () => void; onOpened: (p: { id: string; navn: string }) => void }) {
  const [status, setStatus] = useState<Status>(null);
  const [projects, setProjects] = useState<PortalProsjekt[]>([]);
  const [busy, setBusy] = useState("");

  const last = async () => {
    const s = await np().mtn.status(); setStatus(s);
    if (s.connected) { const p = await np().mtn.projects(); setProjects(Array.isArray(p) ? p : []); if (p && p.feil) alert(p.feil); }
  };
  useEffect(() => { last(); }, []);

  const login = async () => { setBusy("Åpner portalens innlogging …"); const r = await np().mtn.login(); setBusy(""); if (r?.feil) alert(r.feil); else last(); };
  const pull = async (pid: string) => { setBusy("Henter planer fra portalen …"); const r = await np().mtn.pull(pid); setBusy(""); if (r?.feil) alert(r.feil); else onOpened(r); };
  const push = async (pid: string) => { setBusy("Sender planer til portalen …"); const r = await np().mtn.push(localId, pid); setBusy(""); if (r?.feil) alert(r.feil); else { alert(`Sendt: ${r.nye} ny(e) og ${r.oppdatert} oppdatert plan(er) i portalen.`); onClose(); } };

  return (
    <div className="np-overlegg" onClick={onClose}>
      <div className="np-dialog" style={{ width: 480 }} onClick={(e) => e.stopPropagation()}>
        <h3>MTN-reg {mode === "push" ? "– send plan" : "– hent plan"}</h3>
        {!status ? <p className="ct-hint">Laster …</p> : !status.connected ? (
          <>
            <p className="mtn-info">Logg inn på MTN-reg-portalen for å {mode === "push" ? "sende" : "hente"} planer. Passordet ditt går via portalen – aldri via NordPlanner.</p>
            <button className="primary" onClick={login} disabled={!!busy}>{busy || "Logg inn på MTN-reg"}</button>
          </>
        ) : (
          <>
            <div className="mtn-bruker">Innlogget{status.user?.navn ? ` som ${status.user.navn}` : ""}<button className="ub-link" onClick={async () => { await np().mtn.logout(); last(); }}>Logg ut</button></div>
            <div className="ct-section">Prosjekter i portalen <span>{projects.length}</span></div>
            {busy && <p className="start-travel">{busy}</p>}
            <div className="mtn-liste">
              {projects.length === 0 && <p className="ct-hint">Ingen prosjekter funnet i portalen.</p>}
              {projects.map((p) => (
                <div key={p.id} className="c-row static">
                  <div style={{ flex: 1, minWidth: 0 }}>{p.navn}{p.nummer ? ` · ${p.nummer}` : ""}</div>
                  <button className="np-knapp" disabled={!!busy} onClick={() => (mode === "push" ? push(p.id) : pull(p.id))}>{mode === "push" ? "Send hit ↑" : "Hent ↓"}</button>
                </div>
              ))}
            </div>
          </>
        )}
        <div className="np-dialog-knapper"><button className="sekundaer" onClick={onClose}>Lukk</button></div>
      </div>
    </div>
  );
}
