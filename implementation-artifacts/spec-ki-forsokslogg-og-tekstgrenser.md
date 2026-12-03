---
title: 'KI-utkast: logg av forsøk (SM-2) og tekstgrenser'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: '2327540e026a0feb593faacf332d92cba141c0ef'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** (1) `generate-trip` prøver i stillhet på nytt når kontrollen avviser det første utkastet, og logger ikke hvor mange forsøk som trengtes. SM-2 (minst 80 % lykkes etter nytt forsøk) kan derfor ikke måles med ekte KI (`docs/testprotokoller/testpersoner.md`). (2) KI-en kjenner ikke tekstgrensene. Ingen kontroll fanger en for lang tekst før utkastet lagres. Over 500 tegn i beskrivelse eller velkomstbeskjed stopper lagring i Utkast. Over databasens grenser (turnavn 2–120, lagnavn 1–80, titler 1–120 og beskrivelser av program og poster inntil 1000) feiler selve lagringen.

**Approach:** `generateWithRetry` gir antall forsøk, og funksjonen logger én linje per kall med utfall og forsøk. Grensene står i prompten, og en ren kontroll av tekstlengdene kjøres sammen med `validateTrip`, så for lange tekster gir det nye forsøket med feilene.

## Boundaries & Constraints

**Always:** (1) Loggen er én JSON-linje per kall, `console.log('generate-trip forsøk', …)`, med `outcome` (`ok`, `validation_failed` eller `ai_error`), `attempts` (1 eller 2), `code` ved feil, og `mock` (true eller false). Ingen beskrivelse, ingen tekst fra utkastet og ingen bruker-id. (2) Grensene har én kilde, i `validate.js` (som allerede kopieres til `_shared/`). `TRIP_TEXT_LIMITS` i `draftEdit.js` bygger på den, med samme verdier som i dag. (3) Lengden telles i tegn som `length()` i Postgres (kodepunkter), som `draftSync.js` gjør. (4) Tekstkontrollen gjelder bare KI-utkast i `generateWithRetry`. `validateTrip` er uendret, så redigering, publisering og demo oppfører seg som før. (5) Svaret til klienten er uendret. (6) Beslutning (Kevin, 2026-12-03): Er en tekst fortsatt for lang etter det nye forsøket, gir kallet `VALIDATION_FAILED` som andre avvisninger. Teksten kuttes ikke.

**Never:** Ingen endring i noe som har med Vercel å gjøre. Ingen migrasjon. Ingen `maxLength` i JSON-skjemaet (strukturert output støtter det ikke, se `TRIP_DRAFT_SCHEMA`). Ingen nye nøkler eller secrets.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Første forsøk godkjent | Gyldig svar | `ok`, `attempts: 1` | N/A |
| Andre forsøk godkjent | Første avvist, andre gyldig | `ok`, `attempts: 2` | N/A |
| Begge avvist | To ugyldige svar | `VALIDATION_FAILED`, `attempts: 2` | Logges som `validation_failed` |
| KI-feil | `callModel` kaster i forsøk n | Feilkoden, `attempts: n` | Logges som `ai_error` |
| For lang beskrivelse | `trip.description` 501 tegn | Avvist med feilen i det nye forsøket | N/A |
| Nøyaktig på grensen | 500 tegn med emoji (kodepunkter) | Godtatt | N/A |
| Grensene i databasen | Lagnavn 81 tegn, tittel 121, postbeskrivelse 1001 | Avvist med feilen i det nye forsøket | N/A |

</frozen-after-approval>

## Code Map

- `src/lib/aiDraft.js` -- `SYSTEM` (linje 84-97) får grensene. `generateWithRetry` (164-182) kjører tekstkontrollen etter `validateTrip`, slår sammen feilene og gir `attempts` på både suksess og feil. `normalizeDraft` er uendret.
- `src/lib/validate.js` -- `TEXT_LIMITS` (eksportert), og en ren `draftTextIssues(draft)` med samme form som `issues` (`{ path, message }`), med stier som `trip.description` og `checkpoints[2].title`.
- `src/lib/draftEdit.js:29` -- `TRIP_TEXT_LIMITS` bygges av `TEXT_LIMITS` (name 120, description 500, announcement 500).
- `supabase/functions/generate-trip/index.ts` (linje 145-147) -- loggen. `mock` er `GENERATE_TRIP_MOCK === '1'`.
- `supabase/migrations/202610280001_initial.sql:11,32,56-64` -- grensene i databasen (les, ikke endre).
- `tests/aiDraft.test.js` -- de eksisterende `deepEqual` på resultatet får `attempts`. `tests/validate.test.js` -- tekstkontrollen.
- `npm run sync:edge` etter endringene. `tests/edgeShared.test.js` sjekker kopiene.
- `docs/testprotokoller/testpersoner.md` (Forutsetninger) og `README.md` (Story 2.4) -- hvor loggen leses (Edge Functions → generate-trip → Logs) og hvordan SM-2 regnes ut av den.
- Ikke rør: `validateTrip`, Vercel og frontenden.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/validate.js`, `src/lib/draftEdit.js`, `tests/validate.test.js` -- `TEXT_LIMITS` og `draftTextIssues`, med matrisens tekstrader.
- [x] `src/lib/aiDraft.js`, `tests/aiDraft.test.js` -- grensene i prompten, tekstkontroll i `generateWithRetry`, `attempts` og beslutning 6. Matrisens forsøksrader.
- [x] `supabase/functions/generate-trip/index.ts`, `npm run sync:edge` -- loggen.
- [x] `docs/testprotokoller/testpersoner.md`, `README.md`, `TODO.md` -- hvordan SM-2 leses av loggen. Stian må legge ut funksjonen på nytt.

**Acceptance Criteria:**
- Gitt et kall til `generate-trip`, når det er ferdig, så står det én linje «generate-trip forsøk» i loggen med utfall og antall forsøk, uten tekst fra turen.
- Gitt prompten, når den bygges, så står grensene for turnavn, beskrivelse, velkomstbeskjed, titler, beskrivelser og lagnavn i den.
- Gitt redigering i Utkast, når en tekst er for lang, så oppfører appen seg som før (samme grenser og meldinger).

## Verification

**Commands:**
- `npm test` -- expected: alle grønne, også `edgeShared` og purity
- `npm run build` -- expected: OK
- `npm run test:live` -- expected: `generate.live.js` består som før (med `GENERATE_TRIP_MOCK=1` i `.env` kjøres også mock-genereringen)

## Implementation Notes

- Implementert av en underagent ut fra spesifikasjonen. Etterpå flyttet jeg logglinjen til den rene funksjonen `attemptLogEntry(result, mock)` i `aiDraft.js`, så akseptansekriteriet om loggen (utfall, forsøk, ingen tekst) testes uten Deno. `index.ts` bare logger den.
- `generateWithRetry` gir `attempts` på alle resultater: 0 ved ugyldig forespørsel, ellers 1 eller 2. Svaret til klienten er uendret.
- `draftTextIssues` sjekker bare maksimumsgrensene. Minimum (turnavn 2 tegn, tom tittel) står i prompten. Tomme tekster fanges av `validateTrip`, men ikke et turnavn på ett tegn.
- `draftSync.js` har fortsatt egne faste grenser for program, poster og lag (de samme verdiene). Den sto ikke i Code Map og er ikke endret.
- Forespørsler som stoppes før KI-en (`INVALID_REQUEST`, `UNAUTHORIZED`, `LIMIT_REACHED`), skriver ingen linje. De teller ikke for SM-2.
- Verifisert: `npm test` 1000/1000, bygget OK, `check:dist` uten treff, e2e 64/64 uten `.env`, `test:live` 52/52 mot funksjonen som er lagt ut nå (den gamle). Den nye versjonen er ikke lagt ut eller kjørt i Supabase, og `index.ts` er ikke typesjekket med Deno.
- Etter reviewrettingene: `npm test` 1001/1001, bygget OK, `check:dist` uten treff, e2e 64/64 og `test:live` 52/52 (mot den gamle versjonen av funksjonen).

## Review Triage Log

Tre reviewere: Blind Hunter (BH), Edge Case Hunter (EC) og Verification Gap (VG). 19 funn, der noen er slått sammen fordi de gjelder det samme: 6 rader patchet, 1 utsatt og 9 avvist.

**Patchet:**
- medium (BH): prompten sier «maks 500 og 500» og «maks 120 og 120», så det er uklart hvilket tall som hører til hvilket felt. Patchet: hvert felt har sin egen grense, og testen sjekker per felt.
- low (BH): kommentaren til `TRIP_DRAFT_SCHEMA` sier at `validateTrip` håndhever grensene. Patchet.
- low (BH): kommentaren til `TEXT_LIMITS` kaller seg den eneste kilden, men Admin-fanene, `draftRows.js` og `draftSync.js` har fortsatt de samme tallene skrevet inn. Patchet: kommentaren sier nå bare det som stemmer.
- low (BH): `mock` regnes ut to ganger i `index.ts`. Patchet med én `const mock`.
- low (BH): testen av at loggen ikke har tekst, sjekker for lite. Patchet: den sjekker de tillatte nøklene og at turnavnet ikke er med.
- low (BH): det står ikke om `ai_error` teller med i N for SM-2. Patchet likt i README og testprotokollen.

**Utsatt (deferred-work.md):**
- medium (VG): koblingen av logglinjen i `index.ts` (at den skrives, og at flagget `mock` stemmer) er ikke testet, fordi repoet ikke har noe testoppsett for Deno. Den sjekkes for hånd etter utlegging (TODO.md).

**Avvist:**
- false (EC): mock-navnet blir over 120 tegn ved en lang destinasjon. `buildMockDraft` bygger navnet av prøveturens destinasjon (`tripTexts(seed.trip.destination, …)`, `mockAgent.js:52`), så det er alltid «Tur til Budapest». Jeg vurderte funnet feil først og sendte det til retting. Underagenten avkreftet det, og jeg sjekket koden selv. En test med en destinasjon på 200 tegn er lagt til som vern.
- false (EC, BH): et turnavn på ett tegn passerer kontrollen og feiler i databasen. `draftRows` (linje 33) bytter et navn under 2 tegn med «Tur til …» før lagring.
- false (EC): `INVALID_REQUEST` logges som `ai_error`. `index.ts` validerer forespørselen før `generateWithRetry` (linje 119), så det skjer aldri der.
- low (EC, BH): et unntak i `generateWithRetry` etter at plassen er tatt, gir ingen logglinje. `callModel`-feil fanges inne i funksjonen, og `normalizeDraft`, `validateTrip` og `draftTextIssues` tåler alle former. En linje i den ytre `catch` ville også logget feil fra før KI-en.
- low (EC): akseptansekriteriet sier «et kall», men tidlige avvisninger logges ikke. Det er bevisst (bare kall som når KI-en, teller for SM-2), og README sier det.
- low (EC, BH): kodepunkter mot UTF-16 i `maxLength` i editoren. Den forskjellen fantes før denne endringen (`draftSync.js` teller kodepunkter), og den gjelder bare tekster med mange emoji.
- low (BH): `chars` står både i `validate.js` og i `draftSync.js`. Samme definisjon.
- false (BH): patchen mangler kopiene i `_shared/`. Det er bevisst, og `edgeShared.test.js` sjekker at kopiene er like.
- low (VG): `draftRows` kutter fortsatt tekst ved lagring, mens README sier «kuttes ikke». For KI-utkast kan det ikke skje, fordi `draftTextIssues` avviser teksten først.

