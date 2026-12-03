---
title: 'KI-utkast: logg av forsøk (SM-2) og tekstgrenser'
type: 'feature'
created: '2026-12-03'
status: 'ready-for-dev'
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
- [ ] `src/lib/validate.js`, `src/lib/draftEdit.js`, `tests/validate.test.js` -- `TEXT_LIMITS` og `draftTextIssues`, med matrisens tekstrader.
- [ ] `src/lib/aiDraft.js`, `tests/aiDraft.test.js` -- grensene i prompten, tekstkontroll i `generateWithRetry`, `attempts` og beslutning 6. Matrisens forsøksrader.
- [ ] `supabase/functions/generate-trip/index.ts`, `npm run sync:edge` -- loggen.
- [ ] `docs/testprotokoller/testpersoner.md`, `README.md`, `TODO.md` -- hvordan SM-2 leses av loggen. Stian må legge ut funksjonen på nytt.

**Acceptance Criteria:**
- Gitt et kall til `generate-trip`, når det er ferdig, så står det én linje «generate-trip forsøk» i loggen med utfall og antall forsøk, uten tekst fra turen.
- Gitt prompten, når den bygges, så står grensene for turnavn, beskrivelse, velkomstbeskjed, titler, beskrivelser og lagnavn i den.
- Gitt redigering i Utkast, når en tekst er for lang, så oppfører appen seg som før (samme grenser og meldinger).

## Verification

**Commands:**
- `npm test` -- expected: alle grønne, også `edgeShared` og purity
- `npm run build` -- expected: OK
- `npm run test:live` -- expected: `generate.live.js` består som før (med `GENERATE_TRIP_MOCK=1` i `.env` kjøres også mock-genereringen)
