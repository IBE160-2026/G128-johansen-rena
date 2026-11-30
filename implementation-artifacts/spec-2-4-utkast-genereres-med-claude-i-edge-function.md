---
title: 'Story 2.4: Utkast genereres med Claude i Edge Function'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: 'c28d5770825b371b2338306cc379b22ed50da2d1'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** I live-modus kan arrangøren logge inn (2.1), men ikke lage en tur: «Ny tur» er skjult, `api.generateTrip` bruker alltid mock-agenten, det finnes ingen Edge Function, og et utkast kan ikke lagres i databasen.

**Approach:** En ny Edge Function `generate-trip` tar imot en `TripRequest` fra en innlogget arrangør, ber Claude om en `TripDraft` (strukturert JSON), fyller inn manglende id-er, validerer med `validateTrip(draft, req)` og gjør nøyaktig ett nytt forsøk med `issues` i prompten. Den skriver ingenting. Klienten lagrer det validerte utkastet som en tur med `status = 'draft'` (tur, programposter, poster og lag) med supabase-js. Logikken for prompt, normalisering og nytt forsøk ligger i en ren modul som testes med falske Claude-svar, siden det ikke finnes noen Anthropic-nøkkel ennå.

## Boundaries & Constraints

**Always:**
- Beslutninger (Stian, 2026-11-29): (1) Modellen er Claude Sonnet 5.5 (`claude-sonnet-5-5`). (2) Etter generering og lagring i live havner arrangøren på Mine turer, der turen står som «Utkast»; «Åpne» viser arrangørvisningen. Redigering i live kommer i 2.5. (3) Uten nøkkel: når Supabase-secret `GENERATE_TRIP_MOCK=1` er satt, bruker Edge Function mock-agenten (`buildMockDraft` med seed-turen) i stedet for Claude, men går gjennom samme normalisering, validering og svarform. Klienten kan ikke slå på mock. Uten nøkkel og uten mock gis `AI_NOT_CONFIGURED`. (4) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens. (5) Den nye migrasjonen kjøres og `generate-trip` legges ut på `tripbuilder-ai` i implementeringen, etter at Stian har sett migrasjonen.
- AD-9: Claude kalles bare i `supabase/functions/generate-trip`. `ANTHROPIC_API_KEY` leses fra Supabase-secret, har aldri `VITE_`-prefiks og står aldri med verdi i repoet. `dist/` skal ikke inneholde `ANTHROPIC` eller nøkkelverdien.
- Claude kalles med den offisielle SDK-en (`npm:@anthropic-ai/sdk` i Deno): `client.beta.messages.create({ model: 'claude-sonnet-5-5', max_tokens: 16000, betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default', output_config: { effort: 'medium', format: { type: 'json_schema', schema: TRIP_DRAFT_SCHEMA } }, system, messages })`. Ingen `thinking`-parameter (adaptiv som standard), ingen `temperature`. Sjekk `stop_reason` før innholdet leses: `refusal` gir `AI_REFUSED`, `max_tokens` teller som ugyldig svar. Bruk SDK-ens typede feilklasser, ikke tekstsammenligning. Skjemaet bruker bare det strukturert output støtter (`additionalProperties: false` på alle objekter, ingen `minimum`/`maxLength`); grensene håndheves av `validateTrip`.
- AD-2 og AD-3: svaret normaliseres (manglende UUID-er fylles inn, `status: 'active'` på poster) og valideres med `validateTrip(draft, req)`. Feiler det, gjøres nøyaktig ett nytt kall med `issues` i prompten. Feiler også det, returneres `{ ok:false, error:{ code:'VALIDATION_FAILED', issues } }`. Andre feil har egne koder i `UPPER_SNAKE` (`UNAUTHORIZED`, `INVALID_REQUEST`, `AI_NOT_CONFIGURED`, `AI_FAILED`, `AI_REFUSED`).
- AD-1: prompt, JSON-skjema, normalisering og nytt forsøk ligger i en ren modul i `src/lib/` (i `PURE`), som Edge Function importerer. Edge Function inneholder bare HTTP, autentisering, nøkkel og selve kallet.
- Edge Function godtar bare kall med en gyldig innlogget e-postbruker (ikke anonym). Ellers `UNAUTHORIZED`.
- AD-17: `generate-trip` skriver ingenting. Klienten lagrer utkastet med supabase-js: turen (med `destination` fra forespørselen, unik slug, `status = 'draft'`, `area`, `theme`), deretter `program_items`, `checkpoints` og `teams` med `trip_id`. Feiler en av innsettingene, slettes turen igjen, og arrangøren får en melding og beholder beskrivelsen.
- Utkastet tilpasses databasen: poster uten beskrivelse får tittelen som beskrivelse (kolonnen krever 1–1000 tegn), programposter uten beskrivelse får `''`, lag uten emoji får standardverdien.
- Genererer-visningen fra 2.3 (stegene plan → innhold → kontroll, «Ikke lukk siden …», låst knapp, «Prøv igjen» og «Rediger beskrivelsen») brukes også i live. Feilkodene oversettes til norsk uten tekniske ord.
- Demo-modus er uendret: mock-agenten, lokal lagring og Utkast-siden som før.

**Never:**
- Ingen `save-trip`- eller `apply_trip_change`-RPC, ingen `trips.version`, ingen KI-basert QA-steg.
- Ikke live-redigering av utkastet (2.5 i live), live-publisering eller turkode (2.7 i live), eller bli med med kode (3.1).
- Ikke send posisjonen til deltakere til serveren (AD-6).
- Ikke endre `validateTrip`, poengreglene eller kjørte migrasjoner.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Gyldig første svar | Claude gir gyldig utkast | `{ ok:true, draft }`, ett kall | — |
| Feil, så riktig | Første svar feiler validering, andre er gyldig | `{ ok:true, draft }`, nøyaktig to kall, andre prompt inneholder `issues` | — |
| Feil to ganger | Begge svar feiler | `VALIDATION_FAILED` med `issues`, nøyaktig to kall | Beskrivelsen beholdes |
| Ugyldig JSON | Svaret kan ikke tolkes | Teller som feilet validering (nytt forsøk) | — |
| Mangler id-er | Utkastet har elementer uten id | UUID-er fylles inn før validering | — |
| Avslag | `stop_reason: 'refusal'` også etter fallback | `AI_REFUSED` | Norsk melding |
| Ikke innlogget eller anonym | Kall uten gyldig e-postbruker | `UNAUTHORIZED`, Claude kalles ikke | — |
| Ugyldig forespørsel | `validateTripRequest` feiler | `INVALID_REQUEST`, Claude kalles ikke | — |
| Ingen nøkkel | `ANTHROPIC_API_KEY` mangler og `GENERATE_TRIP_MOCK` er ikke `1` | `AI_NOT_CONFIGURED` | Norsk melding |
| Mock på | `GENERATE_TRIP_MOCK=1` | Mock-utkast for forespørselen, validert som et Claude-svar | — |
| Lagring feiler | En innsetting etter turen feiler | Turen slettes, melding vises | Beskrivelsen beholdes |

</frozen-after-approval>

## Code Map

- `src/lib/validate.js` -- `validateTrip(draft, req)`, `validateTripRequest`, typedefs for `TripDraft` og `TripRequest`, `THEME_ACCENTS`, `THEME_ICONS`, `MAX_POINTS`. Gjenbruk; ikke endre.
- `src/lib/generate.js` -- `generateDraft` og `GENERATE_STEPS` (demo, 2.3). Feilformen `{ ok:false, error:{ code, issues } }` følges også i live.
- `src/lib/mockAgent.js` -- `buildMockDraft(req, seed)`; ren. Brukes i Edge Function når `GENERATE_TRIP_MOCK=1` (beslutning 3), med seed fra `src/seed/demo-trip.json`.
- `src/lib/publish.js:44` -- `slugBase(name)`; gjenbruk for slug, med tilfeldig hale.
- `src/lib/api.js` -- `generateTrip` (bare demo nå), `createTrip` (2.1: klient-id, innsetting uten `returning`), `listMyTrips`, `TRIP_COLUMNS`. Legg live-grenen for `generateTrip` (`supabase.functions.invoke('generate-trip')`) og `saveDraftTrip(draft, req)`.
- `src/pages/NyTur.jsx` -- skjema, Genererer-visning og feiltilstand (2.2, 2.3). Bruker `useTrip().isOrganizer` og `saveDraft` (localStorage). Live trenger økt fra `useSession` i stedet, og lagring via `api.saveDraftTrip`.
- `src/pages/LiveMineTurer.jsx` -- «Ny tur» skjult (2.1, beslutning 3); vises igjen.
- `src/App.jsx` -- `/ny-tur` er bak `DemoOnly`; trenger live-rute.
- `supabase/migrations/202610280001_initial.sql` -- `checkpoints.description` er `not null` 1–1000; `teams.emoji` har standard. `202611250001_story_3_4_submissions.sql` har alt `radius_m`, `requires_location`, `status` og `updated_at` på `checkpoints`; `202611250005` har `program_items.updated_at`. `202611250004` har `teams.color`. Ingen ny kolonne trengs.
- `supabase/migrations/202611290001_story_2_1_trips_access.sql` -- insert-policy og trigger for arrangørraden; ingen delete-policy på `trips`.
- `tests/live/rls.live.js` -- mønster for live-tester (admin-klient, opprydding).
- `tests/purity.test.js` -- legg den nye rene modulen til i `PURE`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/aiDraft.js` -- ren: `TRIP_DRAFT_SCHEMA`, `buildPrompt(req, issues?)`, `normalizeDraft(raw, uuid)`, `generateWithRetry(req, callModel, uuid)` som gir resultatformen og koder i matrisen.
- [x] `tests/aiDraft.test.js` -- radene i matrisen som gjelder generering, med falsk `callModel`: antall kall, `issues` i andre prompt, normalisering og feilkoder.
- [x] `supabase/functions/generate-trip/index.ts` -- CORS, sjekk av innlogget e-postbruker, `validateTripRequest`, mock eller nøkkel fra secret, Claude-kall med SDK og strukturert output, `generateWithRetry`. Skriver ingenting.
- [x] `supabase/migrations/202611290003_story_2_4_draft_delete.sql` -- `grant delete on public.trips to authenticated` og policy `trips_delete` for arrangøren når `status = 'draft'`.
- [x] `src/lib/api.js` -- live-gren i `generateTrip` med feilkoder fra Edge Function, og `saveDraftTrip(draft, req)` med opprydding ved feil.
- [x] `src/lib/draftRows.js` -- ren: gjør en `TripDraft` og `TripRequest` om til rader for `trips`, `program_items`, `checkpoints` og `teams` (med standardverdier og slug), testet i `tests/draftRows.test.js`.
- [x] `src/pages/NyTur.jsx`, `src/App.jsx`, `src/pages/LiveMineTurer.jsx` -- live-rute for Ny tur bak innlogging, «Ny tur» synlig i live, lagring i live og norske meldinger for feilkodene.
- [x] `tests/live/generate.live.js` -- Edge Function avviser kall uten innlogging og fra anonym bruker, og gir et gyldig mock-utkast når `GENERATE_TRIP_MOCK=1` er satt. Klientlagringen lagrer et gyldig utkast og rydder opp etter feil. Rydder etter seg.
- [x] `README.md` -- `supabase functions deploy generate-trip`, `supabase secrets set ANTHROPIC_API_KEY=…` (uten verdi), `GENERATE_TRIP_MOCK=1` for prøving uten nøkkel, og hva som er utsatt.

**Acceptance Criteria:**
- Given live-modus og en innlogget arrangør, when hen sender en gyldig beskrivelse, then kaller `api.generateTrip` Edge Function `generate-trip`, og et gyldig utkast lagres som en tur med `status = 'draft'`.
- Given et utkast fra KI-en, when det lagres, then har det et tema fra de faste listene og et område (`area`) rundt destinasjonen.
- Given produksjonsbygget, when det søkes etter `ANTHROPIC` og nøkkelverdien i `dist/`, then finnes ingen treff.
- Given demo-modus, when arrangøren lager en tur, then brukes mock-agenten som før.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase-prosjektet (`db push`, `functions deploy`, `secrets set`, live-testene). Hovedøkten gjør det etter at Stian har sett migrasjonen.

- Implementeringen: delte filer kopieres til `supabase/functions/_shared/` med `npm run sync:edge` (`scripts/sync-edge-shared.mjs`), og `tests/edgeShared.test.js` feiler hvis en kopi avviker (reserveløsningen i Design Notes, valgt fra start fordi utlegging ikke kunne prøves). `verify_jwt = false` for `generate-trip` i `supabase/config.toml`; funksjonen sjekker innloggingen selv. Mock-utkast får nye id-er (mock-agentens faste id-er fjernes) så to turer med samme datoer ikke kolliderer. Edge Function svarer med HTTP-status (401, 400, 503, 422, 502) og `{ ok:false, error }`. SDK låst til `npm:@anthropic-ai/sdk@1.14.0`; hovedøkten sjekket at typene har `fallbacks: 'default'`, `output_config.effort` og `format.type: 'json_schema'`. Uten `post_count` ber prompten om 6 poster, og uten `team_count` om omtrent ett lag per fire deltakere (høyst 6). «Ikke lukk siden, dette tar litt tid.» lagt til i Genererer-visningen (krav i UX, manglet fra 2.3).
- Hovedøkten 2026-11-29 (godkjent av Stian): migrasjon `202611290003` kjørt med `supabase db push`, `generate-trip` lagt ut med `supabase functions deploy --use-api --no-verify-jwt`, secret `GENERATE_TRIP_MOCK=1` satt, og samme flagg i lokal `.env` for live-testen. `npm run test:live`: 16/16. Raden «Ingen nøkkel» ble sjekket ved å fjerne mock-secreten et øyeblikk: 503 med `AI_NOT_CONFIGURED`; secreten ble satt igjen. Databasen er tom etter testene. Det ekte Claude-kallet er ikke prøvd (ingen nøkkel).

- Etter review 2026-11-29: 14 funn rettet (se Review Triage Log). Den rene tolkningen av Claude-svaret er `readClaudeResponse` i `aiDraft.js`; klientfunksjonene for live ligger i `src/lib/liveApi.js` (injiserbar klient, testet i `tests/liveApi.test.js`). Verifisert: `npm test` 873/873, bygg grønt, ingen `ANTHROPIC` eller secret key i `dist/`, `npm run test:e2e` 42/42, Edge Function lagt ut på nytt, `npm run test:live` 16/16.

## Spec Change Log

## Review Triage Log

Første review 2026-11-29 (Blind Hunter = BH, Edge Case Hunter = ECH, Verification Gap = VG). Funn med samme rotårsak står på én rad.

| # | Funn | Verdikt | Begrunnelse | Rute |
|---|------|---------|-------------|------|
| 1 | «Prøv igjen» etter `SAVE_FAILED` lager et nytt utkast (nytt betalt kall) i stedet for å lagre det som finnes (BH, ECH, VG) | medium | `canRetryGenerate('SAVE_FAILED')` er sann, og knappen kaller `generate(request)`. Teksten lover ny lagring. | patch |
| 2 | Avbryt mens lagringen pågår: turen lagres, men brukeren blir stående på skjemaet uten beskjed (BH, ECH) | medium | `NyTurFlow` sjekker `aborted` etter `await save(...)` og returnerer stille. Et nytt forsøk gir to turer. | patch |
| 3 | Uventet unntak i Edge Function gir 500 uten CORS, som klienten viser som nettfeil (ECH) | medium | Handleren har ingen `try/catch`; `getUser` eller `buildMockDraft` kan kaste. | patch |
| 4 | Manglende `SUPABASE_URL`/`SUPABASE_ANON_KEY` vises som «Logg inn på nytt» (BH, ECH) | low | `emailUser` gir `null`, som blir `UNAUTHORIZED`. Direkte retting. | patch |
| 5 | Ingen tidsgrense eller begrensning på SDK-forsøk; to kall kan gå over tidsgrensen til Edge Function (BH, ECH) | medium | SDK-ens standard er 10 min og 2 nye forsøk per kall. Settes direkte på klienten. | patch |
| 6 | Tolkningen av Claude-svaret (`refusal`, `max_tokens`, tekstblokker) er ikke testet (VG) | medium | `claudeCaller` i `index.ts` testes ikke; det er eneste vei til `AI_REFUSED`. Flyttes til ren funksjon med test. | patch |
| 7 | `generateLive` (feilkoder fra Edge Function, nettfeil, avbrudd) er ikke testet (BH, VG) | medium | Ingen test importerer `api.js`; e2e kjører demo. | patch |
| 8 | `saveDraftTrip` (validering, nytt forsøk ved opptatt slug) er ikke testet (BH, VG) | medium | Live-testen kaller `draftRows`/`saveDraftRows` direkte. | patch |
| 9 | Feiltilstanden i `NyTurFlow` er ikke sjekket i nettleser (VG) | medium | Ingen e2e når «Utkastet ble ikke laget» eller «Prøv igjen». | patch |
| 10 | `UNAUTHORIZED`-visningen har ingen lenke til innlogging (BH) | low | Teksten sier «Logg inn på nytt», men gir ingen vei dit. Direkte retting. | patch |
| 11 | `sync:edge` gjør ingenting når stien har mellomrom eller æøå (BH, ECH) | low | `import.meta.url === \`file://${argv[1]}\`` er ikke prosentkodet. Andre i gruppa kan ha slike stier. Direkte retting. | patch |
| 12 | Live-testen «publisert tur kan ikke slettes» kan bestå av feil grunn (BH, ECH) | low | Sjekker ikke at oppdateringen traff en rad, og ignorerer feil. Direkte retting. | patch |
| 13 | Kopiene i `supabase/functions/_shared/` er ikke i diffen (BH) | low | De var ikke committet ennå; `edgeShared.test.js` trenger dem. Committes med storyen. | patch |
| 14 | Logg hvilken modell som svarte når fallback slår inn (BH) | low | `response.model` logges ikke. Én linje. | patch |
| 15 | Uten `post_count`/`team_count` kan et Claude-utkast ha null poster eller lag (ECH) | maybe-false | `validateTrip` krever ikke minst én post når antallet mangler, men prompten ber om 6. Avhenger av modellens svar; kan ikke prøves uten nøkkel. Ville vært medium. | defer |
| 16 | Arrangøren kan sette en publisert tur tilbake til `draft` og så slette den (ECH) | low | Krever direkte API-kall på egen tur; akseptert risiko i AD-17 (status valideres bare i klienten). Hører hjemme i live-publisering (2.7). | avvist |
| 17 | Lagringen er ikke atomisk; lukket fane etterlater et halvt utkast (BH, ECH) | low | Intensjonen forbyr `save-trip`-RPC (AD-17). Oppryddingen dekker feil fra databasen. | avvist |
| 18 | Opprydding som treffer null rader gir ingen advarsel (ECH) | low | Ikke vist at det skjer; `trips_delete` dekker utkast fra egen bruker. | avvist |
| 19 | Beskrivelsen kan bryte ut av `<beskrivelse>`-blokken (BH) | low | Bare brukerens eget utkast påvirkes, og svaret valideres med skjema og `validateTrip`. | avvist |
| 20 | `normalizeDraft` beholder id-er som ikke er UUID (BH) | false | Skjemaet har ikke `id`, og `additionalProperties: false` hindrer modellen i å sende dem; mock fjerner id-ene. | avvist |
| 21 | `trip.description` og `announcement` klippes ikke (BH) | false | Kolonnene har ingen lengdegrense. | avvist |
| 22 | Klienten har ingen egen tidsgrense (ECH) | low | Edge Function har plattformens tidsgrense; rad 5 korter ned kallene. | avvist |
| 23 | Like lagnavn etter klipping til 80 tegn (ECH) | low | Svært usannsynlig. | avvist |
| 24 | `bearer` med liten forbokstav avvises (ECH) | false | supabase-js sender alltid `Bearer`. | avvist |
| 25 | `edgeShared.test.js` sjekker bare `./`-importer (BH) | low | Ingen av de kopierte filene har andre importer i dag. | avvist |
| 26 | Mock i Edge Function bruker rå JSON, testene `seedDraft` (BH) | low | `seedDraft` er bygget fra samme JSON; live-testen av mock består. | avvist |
| 27 | 405 gjenbruker `INVALID_REQUEST`, og feilkodene er ikke samlet i README (BH) | low | Klienten sender alltid POST. | avvist |

## Design Notes

Importen fra `src/lib/` i Deno: Edge Function importerer de rene filene med relative stier (`../../../src/lib/validate.js`). Feiler utleggingen fordi CLI-en ikke tar med filer utenfor `supabase/functions/`, kopieres de rene filene til `supabase/functions/_shared/` med et npm-skript, og en test sjekker at kopiene er like originalene.

Nytt forsøk, kjernen:

```js
for (let attempt = 0; attempt < 2; attempt++) {
  const raw = await callModel(buildPrompt(req, issues))
  const draft = normalizeDraft(raw, uuid)
  const checked = validateTrip(draft, req)
  if (checked.ok) return { ok: true, draft }
  issues = checked.issues
}
return { ok: false, error: { code: 'VALIDATION_FAILED', issues } }
```

## Verification

**Commands:**
- `npm test` -- expected: alle tester grønne, også `aiDraft` og `draftRows`.
- `npm run build` -- expected: lykkes.
- `grep -rI "ANTHROPIC" dist/` -- expected: ingen treff.
- `npm run test:e2e` -- expected: 41/41, demo uendret.
- `npm run test:live` -- expected: RLS-testen og `generate.live.js` grønne mot `tripbuilder-ai`.

**Manual checks:**
- Live med `GENERATE_TRIP_MOCK=1`: Mine turer → Ny tur → beskrivelse → generering → Mine turer viser turen som «Utkast», og «Åpne» viser den.
