---
title: 'Story 6.1: Arrangøren regenererer én post'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: '3036823220d4507e876e6e61a3fa0b3498081cff'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-6-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** En post i et KI-utkast som ikke passer, må i dag skrives om for hånd, eller så må hele turen lages på nytt (FR3). Arbeidsmøtet 2026-12-03 besluttet en minimal Epic 6: bare 6.1, nytt forslag for én post i Utkast (PRD §8 punkt 9). Den bygges etter at appen er prøvd på telefon.

**Approach:** Hver post i Utkast får et felt for en instruksjon og knappen «Nytt forslag». Forslaget vises sammen med den gjeldende posten, med «Bruk» og «Behold gammel». I demo lager mock-agenten forslaget. I live gjør en ny Edge Function, `regenerate-part`, det med Claude, etter AD-12. «Bruk» endrer bare posten med samme `id`.

## Boundaries & Constraints

**Always:**
1. **Svaret og kontrollen (AD-12 og AD-3):** Svaret er bare én post (tittel, oppgave, poeng, radius, `requires_location`, `latitude`, `longitude`). `id`, `status` og `position` tas fra den gjeldende posten. Kontrollen godtar forslaget når ingen feil fra `validateTrip` eller `draftTextIssues` gjelder denne posten (sti `checkpoints[i]…`). Feil andre steder i utkastet stopper ikke forslaget, og de vises som før. Feiler kontrollen, gjør funksjonen ett nytt forsøk med feilene. Klienten kjører den samme kontrollen før «Bruk». Et ugyldig forslag kan aldri tas i bruk.
2. **«Bruk» og «Behold gammel»:** «Bruk» går gjennom `update` i `DraftEditor` (`update((d) => applyPostSuggestion(d, id, post, base).draft)`). Demo lagrer da lokalt, og live lagrer bare den endrede `checkpoints`-raden. Er posten endret siden forslaget ble bedt om (sammenlignet med kopien `base` fra da), er «Bruk» deaktivert med «Posten er endret siden du ba om forslaget. Be om et nytt.» Er posten slettet, står det «Posten finnes ikke lenger.» «Behold gammel» forkaster forslaget uten å endre noe.
3. **Visningen:** Forslaget viser alle feltene, og de som er endret, er merket «Endret». Er posten flyttet, står det «Flyttet N m» (`distanceMeters`). Det er ingen ekstra markør på kartet. På mobil står forslaget under posten, og fra 1024 px ved siden av. Én forespørsel om gangen per post: knappen er deaktivert mens forslaget lages. Forslaget fjernes når utkastet blir skrivebeskyttet (`readOnly`).
4. **Instruksjonen:** 3–300 tegn etter trimming, sjekket i klienten (deaktivert knapp og melding ved feltet) og på serveren (`INVALID_REQUEST`). Lukketaggen fjernes fra teksten før den legges mellom `<instruksjon>` og `</instruksjon>` i prompten, og den behandles som innhold. Prompten inneholder turens område, den gjeldende posten og titler og koordinater for de andre postene (så de ikke blir duplikater), ikke hele utkastet.
5. **`regenerate-part`:** Rekkefølgen er innlogging (e-postbruker, ikke anonym, som `generate-trip`), så kontroll av forespørselen (`kind: 'post'`, `id`, `instruction`, `draft` med høyst like mange poster som `validateTrip` tillater), så eierskap, så nøkkel eller mock, så grensen og til slutt KI-en. Eierskap betyr at turen finnes med `status = 'draft'`, at brukeren er arrangør i `trip_members`, og at `id` er en post på den turen i databasen. Ellers gir den `NOT_FOUND`, uten at en plass er brukt. Funksjonen skriver ingenting til turtabellene. Den logger én linje per kall som `attemptLogEntry`, med `kind: 'post'`. `max_tokens` er cirka 2000, og et eget `POST_SCHEMA` brukes uten `id`, `status` og `position`. Mock slås på med `GENERATE_TRIP_MOCK=1`, den samme variabelen som `generate-trip` bruker.
6. **Grensen (beslutning, Kevin 2026-12-03):** 30 forslag per bruker, i tillegg til de 10 turene.
   - **Kolonnen:** `private.ai_generations` får `kind text not null default 'draft' check (kind in ('draft','post'))`.
   - **Funksjonen:** Migrasjonen sletter `claim_ai_generation()` og lager `claim_ai_generation(p_kind text default 'draft')`, med `revoke` og `grant` som før. Den teller `where user_id = v_user and kind = p_kind`, med grensen 10 for `draft` og 30 for `post`. Andre verdier gir `false`.
   - **Klienten:** `claimGeneration(client, kind)` sender `p_kind` bare når den ikke er `'draft'`, så `generate-trip` virker uendret.
   - **Rekkefølgen ved utlegging:** Stian leser migrasjonen, så kjøres `db push` før `sync:edge` og `functions deploy regenerate-part`.
7. **Mock i demo (beslutning, Kevin 2026-12-03):** Hver post i prøveturen har 2–3 faste varianter i `mockAgent.js`, for eksempel en vanskeligere eller lettere oppgave, andre poeng, eller en litt annen plassering som holdes innenfor `trip.area`. Neste klikk gir neste variant, og `id` beholdes. Det er ingen grense i demo, og den virker uten nøkler (SM-8).
8. **Feilmeldinger:** Alle feilkoder har en norsk tekst uten tekniske ord, i en egen `regenerateFailureText` (som `generateFailureText`): `VALIDATION_FAILED`, `LIMIT_REACHED`, `NOT_FOUND`, `INVALID_REQUEST`, `AI_FAILED`, `AI_REFUSED`, `AI_NOT_CONFIGURED`, `NETWORK_ERROR` og `UNAUTHORIZED`.

**Never:** Ingen endring i noe som har med Vercel å gjøre. Ingen forslag på publiserte turer (6.3 er utsatt). Ingen regenerering av dager eller programposter (6.2 er utsatt). Ingen endring i oppførselen til `generate-trip`. Ingen lagring av instruksjonen.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Gyldig forslag | Instruksjon på en post | Forslaget vises, og «Bruk» erstatter bare den posten | N/A |
| Behold gammel | Et forslag vises | Ingenting endres | N/A |
| Ugyldig etter to forsøk | Forslaget ligger utenfor området | Ingen «Bruk» | «Fikk ikke et gyldig forslag. Prøv en annen instruksjon.» |
| Andre feil i utkastet | En annen post ligger utenfor området | Forslaget for denne posten kan brukes | N/A |
| Posten endret imens | Tittelen er endret før «Bruk» | «Bruk» er deaktivert | «Posten er endret siden du ba om forslaget. Be om et nytt.» |
| Posten slettet | Posten er borte før «Bruk» | Ingenting endres | «Posten finnes ikke lenger.» |
| Feil id | `id` er ikke en post på turen | Avvist før grensen | Tekst for `NOT_FOUND` |
| Annen arrangør eller publisert tur | Ikke eget utkast | Avvist før grensen | Tekst for `NOT_FOUND` |
| Instruksjonen | 2 eller 301 tegn, eller lukketaggen | Knappen er deaktivert, serveren gir `INVALID_REQUEST`, og taggen fjernes | Melding ved feltet |
| Grensen nådd | 30 forslag er brukt | Ingen KI-kall, og grensen for turer er uendret | «Du har brukt alle forslagene dine.» |
| Turer etter forslag | 30 forslag er brukt, ingen turer | Ny tur virker (eget tak på 10) | N/A |
| Live «Bruk» | Gyldig forslag | Bare den ene `checkpoints`-raden sendes | N/A |
| Demo | Ingen nøkler | En variant med samme `id`, og neste klikk gir neste variant | N/A |

</frozen-after-approval>

## Code Map

- `src/components/DraftEditor.jsx:149-171` -- postkortene i fanen Poster. `edit`/`update` står på linje 83, og `readOnly` er en prop. Brukes både i demo (`Utkast.jsx`) og i live (`LiveDraft`, `Utkast.jsx:117`).
- `src/lib/draftEdit.js` -- `updateElement` (fjerner bare `id`). Ny ren `applyPostSuggestion(draft, id, post, base)`: tar `id`, `status` og `position` fra posten og gir `{ ok, draft }` eller `{ ok: false, code: 'CHANGED' | 'GONE' | 'INVALID', issues }`. Den gjør også kontrollen for bare denne posten.
- `src/lib/aiRegenerate.js` -- NY, ren: `POST_SCHEMA`, `buildPostPrompt`, `regeneratePostWithRetry` og `regenerateFailureText`. Mønster fra `aiDraft.js` og `generate.js:55`.
- `src/lib/mockAgent.js` -- de faste variantene per post i prøveturen, og `buildMockPost(draft, id, seed, index)`.
- `src/lib/api.js` og `src/lib/liveApi.js` -- `regenerate({ kind: 'post', id, instruction, draft, signal })`. Live etter mønsteret i `generateLiveWith` (`liveApi.js:24-50`): `error.context.json()` og `NETWORK_ERROR`.
- `src/lib/aiDraft.js:20-29` -- `claimGeneration(client, kind = 'draft')`. Ny `MAX_AI_POST_SUGGESTIONS = 30`.
- `supabase/migrations/202612090002_story_6_1_post_suggestions.sql` -- NY (se beslutning 6). `scripts/test-migrasjoner.mjs` prøver at kallet uten argument fortsatt gir 10, og at forslagene har 30 og teller for seg.
- `supabase/functions/regenerate-part/index.ts` -- NY. Mønster fra `generate-trip/index.ts` (CORS, `emailUser`, Claude og mock, logging). Eierskapet sjekkes med brukerens klient (som `loadDraftTripWith`, `liveApi.js:102-108`) og `trip_members`.
- `supabase/config.toml` -- `[functions.regenerate-part] verify_jwt = false`.
- `scripts/sync-edge-shared.mjs` -- legg til `aiRegenerate.js` og `draftEdit.js`. `tests/purity.test.js` -- legg til `aiRegenerate.js`.
- `tests/aiDraft.test.js:262-265` -- leser grensen fra migrasjonen. Den peker nå på den nye migrasjonen og begge grensene.

## Tasks & Acceptance

**Execution:**
- [x] `supabase/migrations/202612090002_story_6_1_post_suggestions.sql`, `scripts/test-migrasjoner.mjs`, `src/lib/aiDraft.js`, `tests/aiDraft.test.js` -- egen grense på 30. Stian leser migrasjonen.
- [x] `src/lib/draftEdit.js`, `tests/draftEdit.test.js` -- `applyPostSuggestion`, med matrisens rader for sammenslåing og kontroll.
- [x] `src/lib/aiRegenerate.js`, `tests/aiRegenerate.test.js`, `tests/purity.test.js` -- prompt, skjema, nytt forsøk og feilmeldinger.
- [x] `src/lib/mockAgent.js`, `tests/mockAgent.test.js` -- variantene og `buildMockPost`.
- [x] `supabase/functions/regenerate-part/index.ts`, `supabase/config.toml`, `scripts/sync-edge-shared.mjs`, `npm run sync:edge` -- funksjonen.
- [x] `src/lib/api.js`, `src/lib/liveApi.js`, `tests/liveApi.test.js` -- `regenerate`.
- [x] `src/components/DraftEditor.jsx`, `src/styles.css` -- feltet, knappen og forslaget med «Bruk» og «Behold gammel».
- [x] `tests/live/regenerate.live.js` -- annen arrangør og publisert tur avvises, og et gyldig forslag med mock. Hoppes over uten nøkler, eller når funksjonen svarer 404. `e2e/` -- et steg i demo.
- [x] `README.md` (oppsett: `db push`, `sync:edge`, `functions deploy regenerate-part` og nullstilling av grensen per `kind`), `SENSOR.md`, `TODO.md`, `sprint-status.yaml` og AD-9 i spinen (`api.regenerate`).

**Acceptance Criteria:**
- Gitt en post i Utkast, når jeg skriver en instruksjon og trykker «Nytt forslag», så vises forslaget med endrede felt merket, og med «Bruk» og «Behold gammel».
- Gitt et gyldig forslag, når jeg trykker «Bruk», så er bare posten med samme `id` endret. I live sendes bare den ene raden.
- Gitt et ugyldig forslag, en endret post eller en slettet post, når forslaget vises, så kan det ikke tas i bruk, og meldingen sier hvorfor.
- Gitt 30 brukte forslag, når jeg ber om et nytt, så avvises det, og jeg kan fortsatt lage nye turer.
- Gitt en annen arrangør, en publisert tur eller en ukjent post, når `regenerate-part` kalles, så avvises det uten at en plass er brukt.
- Gitt demo uten nøkler, når jeg ber om et nytt forslag to ganger, så kommer to ulike varianter.

## Review Triage Log

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|-------|------|-----------|-------------|------|
| 1 | alle tre | Plass brukes når posten finnes i databasen, men ikke i utkastet som sendes | low | Ekte avvik fra specen (NOT_FOUND før grensen). Krever en manipulert eller utdatert forespørsel | patch: sjekk i utkastet før `claimGeneration` |
| 2 | edge | Nøstet lukketagg overlever én runde med replace | medium | Ekte: `</instr</instruksjon>uksjon>` blir `</instruksjon>`. Svaret kontrolleres, men prompten kan brytes | patch: gjenta til uendret |
| 3 | edge | Lengden sjekkes før lukketaggen fjernes | low | Ekte: tom instruksjon gir et KI-kall og bruker en plass | patch |
| 4 | edge, blind | Den gjeldende postens tekst går uten grense inn i prompten | low | Ekte: klienten sender utkastet, og serveren klipper ikke | patch: klipp til TEXT_LIMITS |
| 5 | blind, edge | En ny post som ikke er lagret, gir NOT_FOUND med «Last siden på nytt» | medium | Ekte i live etter funn 2. Ny lasting kan miste posten | patch: ny tekst for NOT_FOUND |
| 6 | blind | INVALID_REQUEST gir alltid skyld på instruksjonens lengde | low | Ekte. Klienten stopper feil lengde før kallet | patch: generell tekst |
| 7 | blind | Skjermleser får ikke vite at forslaget er klart | low | Ekte: statusen tømmes | patch: «Forslaget er klart.» |
| 8 | blind | «Oppgave» i forslaget, men «Beskrivelse» i kortet | low | Ekte og billig | patch |
| 9 | blind | Hardkodet bakgrunnsfarge | low | Ekte og billig | patch: token |
| 10 | verification-gap, blind | Ingen test av at funksjonen stopper ved 30 og trekker fra `post` | medium | Ekte: live-testen bruker bare RPC-en | patch: live-test (kjører når funksjonen er lagt ut) |
| 11 | verification-gap, blind | «Posten finnes ikke lenger.» vises ikke i noen test | medium | Ekte | patch: e2e-steg |
| 12 | verification-gap, blind | Feilmeldingen i kortet er utestet i nettleseren | medium | Ekte. Demo har ingen feilkrok | defer |
| 13 | blind | Ingen «Avbryt» og ingen tidsgrense i klienten | medium | Ekte. Nytt grensesnittvalg | defer |
| 14 | blind | E2e-steget for endret post bruker instruksjonen fra forrige steg | low | Ekte og billig | patch |
| 15 | blind | Mock i live følger instruksjonen, demo går til neste variant | low | Ekte. Specen sier bare noe om demo | patch: README |
| 16 | blind, edge | «Bruk» kan forkaste forslaget uten forklaring hvis utkastet endres mellom tegning og klikk | low | Utkastet endres ikke av seg selv mellom tegning og klikk (autolagring endrer ikke innholdet) | avvist |
| 17 | blind | Serveren kontrollerer mot område og poster som klienten sender | low | Gjelder bare en manipulert forespørsel, og klienten kontrollerer på nytt ved «Bruk». Skader bare den som sender | avvist |
| 18 | blind | Hele utkastet sendes, uten grense for størrelse | low | Antall poster er begrenset, og tekstene i prompten klippes (#4) | avvist |
| 19 | blind | Specen og sprint-status er uenige | false | Specen settes til done og sprint-status til review i steg 5 | avvist |
| 20 | blind | `_shared`-kopiene er ikke i diffen | false | `tests/edgeShared.test.js` sjekker at kopiene er like (grønn) | avvist |
| 21 | edge | Mock-varianten velges etter plass, ikke etter post | low | Bare demo, etter at poster er fjernet. Forslaget er fortsatt gyldig | avvist |
| 22 | edge | Post uten plassering i demo gir to mislykkede forsøk | low | Feltet viser alt feilen, og retting av feltet løser det | avvist |
| 23 | edge | Ugyldig område gjør at plasseringen ikke kontrolleres | false | Området kan ikke bli ugyldig i utkastet (`updateArea`, `loadDraftTripWith`) | avvist |
| 24 | edge | Prompten sier at like titler kontrolleres, men det gjør de ikke | low | Påvirker bare KI-en. Ingen skade for brukeren | avvist |

## Verification

**Commands:**
- `npm test` -- expected: alle grønne, også `edgeShared` og purity
- `node scripts/test-migrasjoner.mjs` -- expected: alle OK, også grensene 10 og 30
- `npm run build && npm run check:dist` -- expected: OK, ingen treff
- `npm run test:e2e` (uten `.env`) -- expected: alle grønne, også det nye steget og teksttesten
- `npm run test:live` -- expected: `regenerate.live.js` hoppes over til funksjonen er lagt ut, og resten består

**Manual checks:**
- Nettleser på 390 px og 1280 px: postkortet med feltet og forslaget, uten sidelengs rulling.

## Spec Change Log

- 2026-12-03, review av spesifikasjonen (én reviewer, 23 funn) før godkjenning. Rettet:
  - **Migrasjonen:** Uten endring ville to funksjoner med samme navn gjort `rpc('claim_ai_generation')` tvetydig og ødelagt `generate-trip`. Telleren skiller nå på `kind`, og `p_kind` sendes bare for `post`.
  - **Kopiering:** `draftEdit.js` kopieres til `_shared/`.
  - **Mock:** Faste varianter, fordi prøvetur-utkastet bruker alle 6 postene.
  - **Funksjonen:** Rekkefølgen for eierskap og grense, sjekk av instruksjonen på serveren, fjerning av lukketaggen, en mindre prompt, `max_tokens` på cirka 2000, og en tabell over feilmeldinger.
  - **Grensesnittet:** én forespørsel om gangen, oppførsel med `readOnly`, og plassering på mobil og fra 1024 px.
  - **Akseptansekriterier:** utvidet med alle rader i matrisen.
  - **Kevins beslutninger:** Kontrollen gjelder bare denne posten. «Bruk» er sperret når posten er endret imens. Endrede felt og avstanden vises, uten markør på kartet. Mock bruker faste varianter.
- 2026-12-09, før implementering: Migrasjonen heter nå `202612090002_story_6_1_post_suggestions.sql`. Den gamle `202612040001` ville vært eldre enn `202612090001_deltaker_dubletter.sql`, som er kjørt i produksjon, og da avviser `db push` den. Linjenumrene i Code Map er fra før funn 2. `DraftEditor.jsx`, `draftEdit.js`, `draftSync.js` og `liveApi.js` har siden fått legg til og fjern i utkastet (spec-oslo-funn-utkast-legg-til-fjern.md). Slå opp symbolene, ikke linjene.
