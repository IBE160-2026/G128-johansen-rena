# Live-test for innsendinger og bilder

## 2026-12-03 kl. 11:13 — Kevin Renå

### Oppgave
Skrive live-testen for innsendinger, godkjenning, poeng og bilder (Story 7.4, kriterium 2), som Stian skal kjøre.

### Plan
- Lese tilgangsreglene i migrasjonene (innsendinger, lagring, godkjenning, `team_scores`, deaktiverte poster og lagflytting).
- Prøve forventningene på en lokal Postgres (PGlite) før de skrives som live-test, og ta med samme scenario i `scripts/test-migrasjoner.mjs`.
- Bygge radene med appens egne funksjoner (`buildSubmissionEntry`, `buildReviewUpdate`, `teamScores`).

### Resultat
- `tests/live/submissions.live.js`: to turer, tre deltakere på tur A og én på tur B. 14 tester: skjulte poster før visning, lagring (egen mappe, andres mappe, annen tur, feil filtype), innsending og seks varianter som skal avvises, dobbel innsending, hvem som kan åpne bildet, ingen innsyn fra en annen tur, at bare arrangøren avgjør og bare status og begrunnelse kan endres, avvisning som ikke kan skrives om, godkjenning i sanntid innen 5 s, `team_scores` mot `teamScores`, deaktiverte poster, lagflytting og galleriet. Syntaks sjekket, og den hoppes over uten nøkler. Ikke kjørt mot Supabase.
- `scripts/test-migrasjoner.mjs`: samme scenario lokalt, uten lagrings-API-et, filtyper og sanntid. 34 av 34 kontroller består.
- Funn: en deltaker kan ikke sende inn før arrangøren trykker «Vis destinasjon». Det følger av innsettingsregelen fra 5.3, som slår opp posten (motprøve: uten migrasjonen 202611260001 går innsendingen gjennom). Det stemmer med at Rebus er lukket til da. I demo viser en publisert tur destinasjonen med en gang, i live ikke.
- README, TODO og notatet til Stian oppdatert. Commit `72f7ec8` på branchen `live-test-innsendinger`. 932 enhetstester og bygget OK. Ikke pushet.

### Åpne punkter
- `submissions.live.js` er aldri kjørt. Den kjøres med `npm run test:live` (se punktet om Stians steg).
- I demo viser en publisert tur destinasjonen med en gang, i live er den skjult til arrangøren viser den, og da kan ingen sende inn. Avklar om det er ønsket.
