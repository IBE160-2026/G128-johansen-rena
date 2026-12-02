# Story 2.7 live – publisering med turkode

## 2026-12-02 kl. 18:37 — StianKnollSkole

### Oppgave
Fortsette Epic 2: bygge Story 2.7 i live-modus (arrangøren publiserer turen og får en turkode), og samtidig tette sletteregelen fra migrasjon 202611290003 (en publisert tur kunne settes tilbake til utkast og slettes). Spesifikasjonen skulle godkjennes av et gruppemedlem før koding.

### Plan
- bmad-build: spesifikasjon [spec-2-7-live-publisering.md](../../implementation-artifacts/spec-2-7-live-publisering.md), godkjent av Stian (kode kan vises igjen, destinasjon hemmelig, samlet spec).
- Implementering, Stian leste migrasjonen før den ble kjørt, live-tester, review med tre granskere, ny migrasjon for hullene reviewen fant.

### Resultat
- Migrasjon `202612020001_story_2_7_publish.sql`: `publish_trip` (lager 6-tegns kode og publiserer), `get_join_code` (bare arrangøren), trigger som gjør `publish_trip` til eneste vei til `published` og stopper publisert → utkast (og dermed sletting).
- Migrasjon `202612020002_story_2_7_publish_guard.sql` etter review: ny tur må opprettes som utkast, og publisering krever en `trip_access`-rad med kode. Begge kjørt mot `tripbuilder-ai` etter at Stian leste dem.
- App: Publiser i live-utkastet (`src/lib/livePublish.js`, `Utkast.jsx`, `useDraftAutosave.js`), delingsside `LiveDel` i `Del.jsx`, «Del»-lenke i Mine turer, `publishDraftTrip`/`loadShare` i `api.js`.
- Review: 17 funn, 10 rettet, 2 utsatt (i `deferred-work.md`), 5 avvist; logget i spesifikasjonen.
- Tester: `npm test` 912/912, bygg grønt, `npm run test:e2e` 42/42, `npm run test:live` 32/32. Databasen ren etterpå (bare Stians utkast «Tur til Budapest»).
- Commit `eed0619` på `story-2-7-live-publisering` (ikke pushet). Lukket punktet «live-publisering med turkode (2.7 live) mangler».

### Åpne punkter
- Manuell live-sjekk: publiser en tur, åpne delingssiden, bli med med koden i et privat vindu.
- Story 3.1: turkoden skiller store og små bokstaver i `join_trip`; deltakeren må skrive store bokstaver.
- En gammel redigeringsfane kan fortsatt lagre endringer etter at turen er publisert (utsatt i deferred-work.md).
- Live-sidene (Publiser, delingsside) har ingen komponenttester (utsatt).
