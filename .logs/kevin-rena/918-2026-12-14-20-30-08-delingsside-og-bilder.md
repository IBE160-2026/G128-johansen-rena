# Delingssiden og bilder som utløper (uferdig, overlevert til Stian)

## 2026-12-14 kl. 20:30 — Kevin Renå

### Oppgave
Rette to ting i live: delingssiden sier alltid at destinasjonen er skjult, og signerte bilde-URL-er utløper etter en time. Kevin går tom for tokens, så arbeidet overleveres til Stian uferdig.

### Plan
- `bmad-build`. Spesifikasjonen er godkjent av Kevin: [spec-delingsside-og-bilder-som-utloper.md](../../implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md).
- Kevins beslutning: meldingen «Bildet kunne ikke lastes.», pluss at turen hentes på nytt når den sist ble hentet for mer enn 50 minutter siden.

### Resultat
- En underagent implementerte det meste før den ble stoppet. Den skrev ingen rapport, og endringene er **ikke gjennomgått**.
- `npm test` 1119/1119 og `npm run build` OK. Nettlesertestene, `check:dist`, `sync:edge` og review er **ikke kjørt**.
- Pushet som draft-PR, ikke merget.

### Åpne punkter
- Stian: gå gjennom endringene mot oppgavelista i spesifikasjonen, kjør `npm run sync:edge`, `npm run test:e2e` og `npm run check:dist`, og så review (steg 4 i `bmad-build`) før merge.
