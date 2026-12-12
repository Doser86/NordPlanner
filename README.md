# NordPlanner

**Your schedule. Offline.** Fremdriftsplanlegging på MS Project-nivå – helt uten nett. Planene dine er dine egne filer (`.nplan`).

Del av Nord-familien: **Nordmail**, **NordPDF**, **NordPlanner**. Utviklet av Høve Automasjon & Design.

## Funksjoner
- Full fremdriftsplanlegger: tabell + Gantt, bånd som MS Project (Fil/Oppgave/Ressurs/Rapport/Prosjekt/Visning/Format)
- Avhengigheter FS/SS/FF/SF med forsinkelse, begrensninger, frister, milepæler
- Kritisk linje, fri slakk, ressursutjevning, basisplan, % fullført, faktiske datoer
- Ressurser med arbeidstid/turnus/fravær, ressursark, ressursbruk og overbelastning, kostnad
- Visninger: Gantt, tidslinje, kalender, ressurser, rapporter, samtidighet
- **3-ukers plan** (kortidsplan) med seksjoner, firmafarger, antall uker, angre/gjør om, A3-utskrift, «hent fra hovedfremdrift»
- Import/eksport **MS Project XML**; import av .mpp/.mpx/.xer når Java/MPXJ er lagt inn
- Lyst og mørkt tema
- Alt lagres lokalt i `.nplan`-filer – ingen innlogging, ingen server

## Last ned
Hent nyeste `.deb` eller `.AppImage` (Linux), `.exe` (Windows) eller `.dmg` (Mac) fra **[Releases](https://github.com/Doser86/NordPlanner/releases/latest)**.

**Zorin / Ubuntu:** `sudo apt install ~/Nedlastinger/nordplanner_<versjon>_amd64.deb`

## Bygg fra kilde
```
npm install
npm run build
npx electron-builder --linux deb
```

## Lisens
[MIT](LICENSE) – © 2026 Høve Automasjon & Design
