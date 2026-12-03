# Sanntid og lagplassering

## 2026-12-03 kl. 10:36 — Kevin Renå

### Oppgave
Etter gjennomgangen av hva som står igjen for en fungerende live-app: skrive migrasjonene for sanntid og for plassering på lag når en deltaker blir med (Story 3.1), og rydde `issues.md`.

### Plan
- Sanntid: legge tabellene `TripContext.jsx` lytter på, inn i publikasjonen `supabase_realtime`. Ingen migrasjon gjorde det før.
- Lagplassering: `join_trip` med laget med færrest medlemmer, lås per tur og uendrede sjekker og feilmeldinger.
- Prøve alle migrasjonene på en tom Postgres (PGlite) med stubber for Supabase, med motprøve uten den nye migrasjonen.
- Live-test som Stian kan kjøre, og en enhetstest som holder tabellistene like.

### Resultat
- `supabase/migrations/202612030002_sanntid.sql` og `202612030003_story_3_1_lagplassering.sql`.
- `scripts/test-migrasjoner.mjs`: alle 16 migrasjonene går gjennom på en tom database, og 18 av 18 kontroller består (fordeling, likt antall, arrangør og den som blir med igjen beholder lag, feilmeldinger, rettigheter og publikasjonen). Uten migrasjonen 003 fikk alle deltakerne `team_id = null`.
- `tests/live/join.live.js` (bli med med små bokstaver, fordeling, sanntid innen 5 s, ingen hendelser til en som er tatt ut). Syntaks sjekket, men ikke kjørt: ingen Supabase-nøkler her.
- `tests/realtime.test.js`: tabellistene i appen og migrasjonen må være like (motprøve: feiler når `photos` fjernes).
- Funn underveis: delingssiden i demo viste «Supabase». Teksten er rettet, og `e2e/tekst.e2e.js` ser nå også etter «Supabase», «Edge Function», «RLS» og «RPC» (feilet før rettingen og består etter).
- README (ny seksjon for 3.1 og sanntid), TODO og SENSOR oppdatert.
- 932 enhetstester, 59 e2e-steg, bygget OK. Commit `9b5c660` på branchen `sanntid-og-lagplassering`. Ikke pushet.
- `issues.md`: 30 punkter krysset av etter kontroll mot koden og loggene. Punktene om ukjørte migrasjoner er flyttet til ett samlet punkt om live-test, siden Stian kjørte alle migrasjonene 29. november.
- Klokkeslettene i navnene på loggene 947–949 og i overskriftene deres (10:30, 11:00 og 11:45) ble satt uten å sjekke klokka og er senere enn det faktiske tidspunktet. Rekkefølgen (nummeret) er riktig.

### Åpne punkter
- Stian må lese og kjøre 202612030002 og 202612030003, slå på anonym innlogging og kjøre `npm run test:live`.
- Live-test av innsendinger, godkjenning, poeng, lagflytting, deaktiverte poster og bilder mangler (Story 7.4).
- Slettinger kommer ikke i sanntid (begrensning i Supabase med RLS).
