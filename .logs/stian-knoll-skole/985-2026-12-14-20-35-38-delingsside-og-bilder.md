# Delingssiden og bilder som utløper

## 2026-12-14 kl. 20:35 — StianKnollSkole

### Oppgave
Fullføre spesifikasjonen [spec-delingsside-og-bilder-som-utloper.md](../../implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md), som Kevin overleverte uferdig ([Kevins logg](../kevin-rena/918-2026-12-14-20-30-08-delingsside-og-bilder.md)). Delingssiden i live skal vise riktig destinasjonsstatus og ha lenke til Admin, og bilder som ikke kan lastes skal gi en melding (og ny henting etter 50 min) i stedet for et ødelagt bilde.

### Plan
- Gå gjennom WIP-commiten `9dc487c` mot oppgavelista i spesifikasjonen.
- Kjøre `sync:edge`, `npm test`, `build`, `check:dist` og `test:e2e`, og rette det som mangler.

### Resultat
- WIP-commiten `9dc487c` dekket alle oppgavene i spesifikasjonen. Implementeringsagenten la til et steg i `e2e/publisering.e2e.js`: «Til Admin» på delingssiden åpner Admin.
- Hovedøkten:
  - Porten for ny henting er flyttet til `createMediaRefreshGate()` i `src/lib/media.js`, med tester. Mange bilder som feiler, gir én henting, og en henting som feiler, kan prøves igjen.
  - Bildevinduene i Galleri, Rebus, Laget og Admin henter adressen fra turen (`freshUrl`), så de får den nye adressen etter en ny henting.
- Review med tre lag ga 20 rader i triageloggen. 8 ble rettet, 10 avvist og 2 utsatt til `deferred-work.md` (koblingen i TripContext og `LiveDel` er ikke testet). Rettet blant annet:
  - feilmeldingen er `<span>` i stedet for `<p>` inne i `<button>`
  - `tests/live/publish.live.js` forventet ikke `destination_revealed`
  - to nye nettlesersteg: bildet kommer tilbake uten ny lasting, også i et åpent vindu, og meldingen vises i Rebus og i køen
- Det nye steget for bildevinduet er prøvd ved å fjerne rettelsen midlertidig: steget feilet.
- `npm test` 1124/1124, `npm run build && npm run check:dist` OK, `npm run test:e2e` 88/88, `publish.live.js` 10/10 mot `tripbuilder-ai`, `sync:edge` uten endringer.
- Spesifikasjonen har status `done`. Commit `24d264b` på `delingsside-og-bilder`, og PR #106 merget til `main` (`62d8a2e`) 14. desember 2026.

### Åpne punkter
- Prøv i live etter merge: «Vis destinasjon» i Admin, så «Del turen (QR-kode)». Siden skal si at deltakerne ser destinasjonen. Fornyelsen av bildeadresser etter 50 minutter er ikke prøvd i live, og koblingen i TripContext er ikke testet.
