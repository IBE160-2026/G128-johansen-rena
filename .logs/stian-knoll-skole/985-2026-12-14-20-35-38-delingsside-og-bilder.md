# Delingssiden og bilder som utløper

## 2026-12-14 kl. 20:35 — StianKnollSkole

### Oppgave
Fullføre spesifikasjonen [spec-delingsside-og-bilder-som-utloper.md](../../implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md), som Kevin overleverte uferdig ([Kevins logg](../kevin-rena/918-2026-12-14-20-30-08-delingsside-og-bilder.md)). Delingssiden i live skal vise riktig destinasjonsstatus og ha lenke til Admin, og bilder som ikke kan lastes skal gi en melding (og ny henting etter 50 min) i stedet for et ødelagt bilde.

### Plan
- Gå gjennom WIP-commiten `9dc487c` mot oppgavelista i spesifikasjonen.
- Kjøre `sync:edge`, `npm test`, `build`, `check:dist` og `test:e2e`, og rette det som mangler.

### Resultat
- WIP-commiten dekket alle oppgavene i spesifikasjonen (liveApi, `shareDestinationNote`, «Til Admin», `mediaNeedsRefresh`, `refreshExpiredMedia`, `SignedImage` i alle fem filer, CSS, enhetstester, e2e i `mobilflyt.e2e.js`, deferred-work).
- Lagt til: et steg i `e2e/publisering.e2e.js` som trykker «Til Admin» på delingssiden og sjekker at Admin åpnes (akseptkriterium 1, i demo).
- Oppgavene i spesifikasjonen er krysset av. `status` i frontmatter står fortsatt `in-progress` (review er ikke kjørt).
- `npm run sync:edge`: ingen endring. `npm test` 1119/1119. `npm run build` og `check:dist` OK. `npm run test:e2e` 86/86 (pluss `publisering.e2e.js` på nytt etter det nye steget, 12/12).
- Endringene her er ukommittert.

### Åpne punkter
- Review (steg 4 i `bmad-build`) er ikke kjørt på endringene.
- Fornyelsen etter 50 min er ikke prøvd i live, bare enhetstestet og dekket av e2e i demo (meldingen).
- Vinduene med bilde i stort format (Galleri, Rebus, Laget, Admin) holder en kopi av adressen. Hentes turen på nytt mens vinduet er åpent, står meldingen til vinduet lukkes og åpnes igjen.
- Galleri: et bilde som ikke lastet, ga før et eget kort med «Slett bildet». Nå vises meldingen i kortet, og sletting skjer via vinduet.
