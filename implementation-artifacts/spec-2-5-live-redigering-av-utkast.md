---
title: 'Story 2.5 (live): Arrangøren redigerer et utkast i databasen'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: '5777c3d54b51ed35d9abc93995eb2f3c62b36e84'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-2-context.md'
  - '{project-root}/implementation-artifacts/spec-2-5-arrangoren-redigerer-program-og-poster.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Story 2.5 er ferdig i demo, men et utkast som er laget i live (2.4) ligger i Supabase og kan ikke redigeres: Utkast-siden leser og skriver bare det lokale utkastet, og Mine turer åpner turen i deltaker- og arrangørvisningen.

**Approach:** Utkast-siden får en live-variant på `/utkast/:slug` som henter utkastet fra databasen som en `TripDraft`, bruker de samme rene redigeringsfunksjonene (`draftEdit.js`) og den samme visningen, og lagrer hver endring i raden som ble endret med supabase-js. RLS sørger for at bare turens arrangør kan lese og skrive.

## Boundaries & Constraints

**Always:**
- Beslutninger (Stian, 2026-11-29): (1) I Mine turer går «Åpne» på et utkast til `/utkast/:slug`; publiserte turer åpnes som før (`/t/:slug`). (2) Endringer databasen godtar, lagres med en gang, også når `validateTrip` har andre feil (for eksempel en post utenfor området). Felt med verdier databasen ville avvist (poeng utenfor 0–500, tom tittel eller beskrivelse på post, radius under 1, koordinater utenfor ±90/±180, tekst over grensene, lagnavn som allerede finnes i turen) vises med feil og «Ikke lagret» og sendes ikke før de er rettet. (3) Redigering fra to enheter samtidig (AD-16, Realtime) er utsatt: siste lagring vinner, og den andre enheten ser endringen etter omlasting. Noteres i `deferred-work.md`. (4) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens.
- Samme oppførsel som demo-versjonen av 2.5 (se spesifikasjonen i `context`): fanene Program, Poster, Lag og Poeng, turens tekster og tema, områdefeltene, kartvelgeren, feil ved felt, «N ting må rettes før publisering», og bare elementet som endres, endres.
- AD-17: klienten skriver direkte med supabase-js mot `trips`, `program_items`, `checkpoints` og `teams`. Ingen RPC, ingen `trips.version`; siste skriving vinner.
- All databasetilgang går gjennom `src/lib/api.js` og rene hjelpere (AD-4). Visningen deles mellom demo og live; ingen `if (demo)` spredt i komponentene utover valget av lagring.
- Endringer lagres per element uten lagre-knapp. Raske endringer i samme felt slås sammen (kort forsinkelse) før lagring, så hvert tastetrykk ikke blir et kall. Statusen viser «Lagrer …», «Lagret» eller en feil.
- Utkastet hentes fra slug i adressen, og siden viser «Fant ikke utkastet.» når turen ikke finnes, ikke er et utkast, eller brukeren ikke er arrangør (RLS gir ingen rad).
- Siden krever innlogget e-postbruker; uten økt sendes brukeren til innloggingen.
- «Publiser» er deaktivert i live med teksten «Publisering kommer i neste steg» til live-publisering (2.7 live).
- Demo-modus er uendret.

**Never:**
- Ingen ny migrasjon med mindre en databaseregel mangler for en endring som skal støttes.
- Ikke legge til eller slette programposter, poster eller lag (som i demo-versjonen).
- Ikke live-publisering, turkode eller deltakere (2.7, 3.1).
- Ikke endre `validateTrip` eller poengreglene.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Åpne utkast | Arrangør, gyldig slug til eget utkast | Utkastet vises med fanene | — |
| Fremmed tur | Slug til en annen arrangørs tur | «Fant ikke utkastet.» | — |
| Publisert tur | Slug til en publisert tur | «Fant ikke utkastet.» (redigering av publisert tur er Story 5.1) | — |
| Endre felt | Ny tittel på en post | Bare den raden oppdateres; «Lagret» | — |
| Raske endringer | Flere tastetrykk i samme felt | Ett kall etter kort pause | — |
| Lagring feiler | Nettfeil eller avvist av databasen | Feilmelding; endringen er ikke lagret | Feltet beholder verdien |
| Verdi databasen avviser | For eksempel poeng 600 eller tom posttittel | Feil ved feltet og «Ikke lagret»; ingen kall | Lagres når verdien rettes |
| Feil som databasen godtar | Post utenfor området | Lagres; feilen telles i «N ting må rettes» | — |
| Endre område | Nytt midtpunkt eller radius | `trips.area` oppdateres; poster utenfor får feil | Ugyldig område lagres ikke |
| Ikke innlogget | Ingen økt | Sendes til innloggingen | — |

</frozen-after-approval>

## Code Map

- `src/pages/Utkast.jsx` -- demo-siden: `apply(next)` lagrer hele utkastet med `saveDraft`; `edit(section, id, patch)` via `updateElement`; `updateTripText`, `updateArea`, `updateTheme`; `publish()` (demo). Del visningen ut slik at lagringen kan byttes.
- `src/lib/draftEdit.js` -- rene redigeringsfunksjoner og `draftErrors`, `TRIP_TEXT_LIMITS`. Gjenbruk uendret.
- `src/lib/draftRows.js` (2.4) -- `TripDraft` → rader, med klipping og standardverdier. Gjenbruk regler for kolonner og grenser.
- `src/lib/liveApi.js` (2.4) -- mønster for injiserbar klient (`generateLiveWith`, `saveDraftTripWith`) og tester med falsk klient.
- `src/lib/api.js` -- `changeRecord(table, id, patch)`, `TRIP_COLUMNS` (`status`, `area`, `theme`). Legg `loadDraftTrip(slug)` og lagring per element.
- `src/hooks/useSession.js`, `src/pages/LiveMineTurer.jsx` -- økt og lenkene fra Mine turer.
- `src/App.jsx:31` -- `/utkast` er bak `DemoOnly`; legg live-ruten `/utkast/:slug`.
- `supabase/migrations/202610280001_initial.sql` -- `program_update`, `checkpoints_update`, `teams_update`, `trips_update` gir arrangøren skriving; `teams` har `unique (trip_id, name)`; `checkpoints` har `CHECK` på poeng, koordinater og tekst. `checkpoints_read` krever arrangør eller avslørt destinasjon (arrangøren ser alltid).
- `tests/live/generate.live.js` -- mønster for live-test med opprydding.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/draftSync.js` -- ren: finner hva som er endret mellom to utkast (`trip`-felt, og rad per seksjon) og gir patcher per tabell og id, med kolonnene databasen godtar, og skiller ut felt med verdier databasen ville avvist (beslutning 2).
- [x] `tests/draftSync.test.js` -- endret felt gir én patch; uendret gir ingen; område og tema gir `trips`-patch; flere endringer i samme element slås sammen; verdier databasen ville avvist holdes tilbake og meldes som «Ikke lagret».
- [x] `src/lib/liveApi.js` -- `loadDraftTripWith(client, slug)` (bygger `TripDraft` fra radene, bare `status = 'draft'`) og `saveDraftChangesWith(client, patches)`; tester med falsk klient i `tests/liveApi.test.js`.
- [x] `src/lib/api.js` -- `loadDraftTrip(slug)` og `saveDraftChanges(patches)` som sender inn `supabase`.
- [x] `src/pages/Utkast.jsx` -- del ut visningen; demo bruker lokal lagring som før, live (`/utkast/:slug`) henter og lagrer via api.js med sammenslåing av raske endringer og status.
- [x] `src/App.jsx`, `src/pages/LiveMineTurer.jsx` -- live-rute og «Åpne» på utkast går til `/utkast/:slug` (beslutning 1).
- [x] `tests/live/draftEdit.live.js` -- arrangøren henter og endrer sitt utkast; en annen arrangør får ingen rad og kan ikke endre; en publisert tur hentes ikke som utkast. Rydder etter seg.
- [x] `README.md` -- live-redigering og hva som er utsatt.
- [x] `implementation-artifacts/deferred-work.md` -- redigering fra to enheter samtidig (AD-16) er utsatt (beslutning 3).

**Acceptance Criteria:**
- Given et utkast laget i live, when arrangøren åpner det og endrer tittelen på en post, then er bare den posten endret i databasen, og endringen er der etter omlasting.
- Given demo-modus, when arrangøren redigerer utkastet, then virker det som før.
- Given `npm run test:e2e`, then er demo-flyten uendret.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase-prosjektet (live-testene, `db push`, utlegging). Hovedøkten gjør det.

- Hovedøkten 2026-11-29: `npm test` 891/891, bygg grønt, ingen `ANTHROPIC` i `dist/`, `npm run test:e2e` 42/42, `npm run test:live` 22/22 (6 nye i `draftEdit.live.js`), databasen tom etterpå. Ingen migrasjon eller utlegging trengtes.

- Etter review 2026-11-29: 13 funn rettet (se Review Triage Log). I tillegg lagrer `saveDraftChangesWith` én rad om gangen, så et navnebytte mellom to lag i samme lagring ikke treffer `unique (trip_id, name)`. `openTripPath(trip)` i `core.js` velger lenken fra Mine turer. Verifisert: `npm test` 895/895, bygg grønt, `npm run test:e2e` 42/42, `npm run test:live` 22/22, databasen tom etterpå.

## Spec Change Log

## Review Triage Log

Første review 2026-11-29 (BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap).

| # | Funn | Verdikt | Begrunnelse | Rute |
|---|------|---------|-------------|------|
| 1 | Fanen kan lukkes uten advarsel når en lagring har feilet eller felt er «Ikke lagret» (BH, ECH) | medium | `beforeunload` sjekker bare timer og pågående lagring. | patch |
| 2 | Redigering fortsetter etter «Utkastet finnes ikke lenger», og hver endring feiler (BH) | medium | Status `gone` stopper ikke autolagringen. | patch |
| 3 | Blandede feil i én lagring: rekkefølgen avgjør om brukeren ser «finnes ikke» eller «prøv igjen» (BH, ECH) | low | `results.find` tar første feil. Én linje. | patch |
| 4 | Lagnavn sammenlignes med trim og mot både lagret og nytt utkast, ulikt den unike regelen i databasen (BH, VG, ECH) | medium | `' Rød '` holdes tilbake selv om databasen godtar det, og navn som byttes mellom to lag blir stående «Ikke lagret» for alltid. Sammenlign nøyaktig mot de andre lagene i det nye utkastet. | patch |
| 5 | Radius over heltallsgrensen i Postgres sendes og avvises for hele raden (ECH) | low | Regelen mangler øvre grense. Direkte retting. | patch |
| 6 | «Utkastet er klart for publisering» vises grønt mens Publiser alltid er deaktivert i live (BH) | low | Motstridende tekst. Direkte retting. | patch |
| 7 | Lagringsfeil vises i publiseringsfeltet, med knapp inne i `role="alert"` (BH) | low | Feil sted og dårlig for skjermleser. Eget felt ved lagringsstatusen. | patch |
| 8 | Feil fra `getSession` vises som «Fant ikke utkastet» (ECH) | low | Bør være `LOAD_FAILED` med «prøv igjen». Direkte retting. | patch |
| 9 | Feil ved henting av destinasjon skjules (BH) | low | Ingen logging. Én linje. | patch |
| 10 | README og `draftSync.js` sier at alt som holdes tilbake, ville blitt avvist av databasen, men grensen på 500 tegn for beskrivelse og kunngjøring er en regel i appen (BH) | low | Dokumentasjonen er unøyaktig. Omformuleres. | patch |
| 11 | Lenken fra Mine turer (utkast → `/utkast/<slug>`, publisert → `/t/<slug>`) er ikke testet (VG) | medium | Ingen test viser at valget er riktig. Ren hjelpefunksjon med test. | patch |
| 12 | Kravet om arrangørrolle i `loadDraftTripWith` er ikke testet (VG) | medium | Fjernes `.eq('role','organizer')`, består alle tester; en deltaker kan lese turen etter RLS. | patch |
| 13 | Flere tester mangler: blandede feil, tema som ikke er null, umulige datoer som `2027-02-30` (BH) | low | Små tester ved siden av rettingene over. | patch |
| 14 | Autolagringen (`useDraftAutosave`) er ikke testet (BH, VG) | medium | Står alt i `deferred-work.md`; repoet har ikke oppsett for hook-tester. | defer |
| 15 | En lagring som feiler etter at siden er forlatt, får ingen tilbakemelding (BH, ECH) | low | Krever nettfeil akkurat ved navigering; retting krever global melding. | avvist |
| 16 | Samme feilmelding for alle lagringsfeil; en rad med avvist felt sperrer de andre feltene i raden (BH, ECH) | low | Reglene i `draftSync` dekker databasens `CHECK`-er (rad 5 tetter siste hull). | avvist |
| 17 | En gammel redigeringsfane kan overskrive en tur som er publisert et annet sted (ECH) | false | Live-publisering finnes ikke ennå (2.7). Hører hjemme der. | avvist |
| 18 | Antall deltakere vises ikke i live (BH) | false | Antallet lagres ikke i databasen (forespørselen lagres ikke). | avvist |
| 19 | Et utkast med ugyldig område meldes som «Fant ikke utkastet» (BH) | low | Utkast fra 2.4 har alltid gyldig område (validert før lagring). | avvist |
| 20 | Tema sammenlignes med `JSON.stringify`, så nøkkelrekkefølgen gir en unødvendig lagring (BH) | low | Bare én ekstra oppdatering uten endring. | avvist |
| 21 | Bytte av navn mellom to lag krever et midlertidig navn i databasen (ECH) | low | Den unike regelen sjekkes per oppdatering; rad 4 fjerner den evige sperren i appen. | avvist |
| 22 | Spesifikasjonen er ikke med i diffen (BH) | false | Holdt utenfor med vilje; spesifikasjonen ligger i repoet. | avvist |

## Verification

**Commands:**
- `npm test` -- expected: alle grønne, også `draftSync` og `liveApi`.
- `npm run build` -- expected: lykkes.
- `npm run test:e2e` -- expected: alle grønne, demo uendret.
- `npm run test:live` -- expected: alle grønne mot `tripbuilder-ai`.

**Manual checks:**
- Live: Mine turer → utkast → endre en post → last siden på nytt → endringen er der.
