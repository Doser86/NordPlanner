import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

// Det du har valgt på en side (fane, underside, åpnet sak, samtale, faktura …) står i adressen, så Oppdater (F5) blir stående der du var.
// Hvert sted har sitt eget navn i adressen. «fane» er reservert for innlogging i ny fane (api.ts).
type Nav = ReturnType<typeof useNavigate>;
function skriv(nav: Nav, navn: string, verdi: string | null) {
  try {
    const u = new URLSearchParams(window.location.search); const fra = u.toString();
    if (verdi === null || verdi === "") u.delete(navn); else u.set(navn, verdi);
    const q = u.toString(); if (q === fra) return;
    nav({ pathname: window.location.pathname, search: q ? `?${q}` : "", hash: window.location.hash }, { replace: true, state: window.history.state?.usr ?? null });
  } catch { /* adressen kan ikke endres her */ }
}
// Som useState, men verdien huskes i adressen (standardverdien vises ikke der)
export function useAdresse<T extends string | null>(navn: string, standard: T | (() => T)) {
  const nav = useNavigate();
  const [std] = useState<T>(standard);
  const [v, setV] = useState<T>(() => { try { const x = new URLSearchParams(window.location.search).get(navn); if (x) return x as T; } catch { /* */ } return std; });
  useEffect(() => { skriv(nav, navn, v === std ? null : v); }, [navn, v]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => skriv(nav, navn, null), [navn]); // eslint-disable-line react-hooks/exhaustive-deps
  return [v, setV] as const;
}
// Legger en verdi (f.eks. id-en til det som er åpent) i adressen så lenge komponenten vises
export function useIAdressen(navn: string, verdi: string | null | undefined) {
  const nav = useNavigate();
  useEffect(() => { skriv(nav, navn, verdi ?? null); }, [navn, verdi]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => skriv(nav, navn, null), [navn]); // eslint-disable-line react-hooks/exhaustive-deps
}
