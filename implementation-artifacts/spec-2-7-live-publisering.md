---
title: 'Story 2.7 (live): Arrangøren publiserer turen med turkode'
type: 'feature'
created: '2026-12-02'
status: 'done'
baseline_commit: '231ea53bcaa7bae5114b1d414dec350a2dfc0977'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-2-context.md'
  - '{project-root}/implementation-artifacts/spec-2-7-arrangoren-publiserer-turen.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** I live kan arrangøren lage og redigere et utkast (2.4, 2.5), men ikke publisere det: Publiser er deaktivert, og ingen turkode finnes. I tillegg kan sletteregelen fra migrasjon `202611290003` omgås: arrangøren kan sette en publisert tur tilbake til `draft` og så slette den.

**Approach:** En ny migrasjon gir RPC-en `publish_trip(p_trip)`. Den lager turkoden i databasen, lagrer hashen i `private.trip_access` og setter `status = 'published'`. En trigger sørger for at status bare kan gå fra utkast til publisert via denne funksjonen, og aldri tilbake. Utkast-siden i live publiserer etter bekreftelse og sender arrangøren til delingssiden `/del/:slug` med kode, lenke og QR-kode, som i demo.

## Boundaries & Constraints

**Always:**
- Beslutninger (Stian, 2026-12-02): (1) Turkoden kan vises igjen. `private.trip_access` får kolonnen `code` med koden i klartekst ved siden av hashen, og bare turens arrangør kan lese den, via RPC-en `get_join_code(p_trip)`. Delingssiden viser kode, lenke og QR-kode når som helst. Avviket fra arkitekturen («bare hash») noteres i ARCHITECTURE-SPINE.md. (2) Destinasjonen avsløres ikke ved publisering. Den er hemmelig til arrangøren trykker «Vis destinasjon» i Admin. Delingssiden sier dette. (3) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens. (4) Etter review (Stian, 2026-12-02): hullet ved innsetting tettes med en ny migrasjon `202612020002`. En ny tur må opprettes som `draft`, og `draft` → `published` krever en `trip_access`-rad med kode.
- Publiser er aktiv bare når `canPublish(draft)` er sann, ingen felt er «Ikke lagret», og ingen lagring venter, pågår eller har feilet. Ventende endringer lagres før publisering. Trykk ber om bekreftelse.
- `publish_trip` (security definer, `search_path` med `extensions`): krever at kalleren er turens arrangør og at turen er `draft`. Lager en kode på 6 tegn fra `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` med `gen_random_bytes`, lagrer `crypt(kode, gen_salt('bf'))` i `private.trip_access`, setter `status = 'published'` og returnerer koden. Feil gis som `NOT_FOUND` (ingen tur eller ikke arrangør) eller `ALREADY_PUBLISHED`.
- Trigger på `trips` (før oppdatering): `published` → noe annet avvises alltid. `draft` → `published` avvises når turen mangler en rad i `private.trip_access`. Andre felt kan fortsatt endres på en publisert tur (AD-13, Epic 5).
- Koden fungerer med den eksisterende `join_trip(p_slug, p_code, p_name)`.
- Klientkall går gjennom `api.js` og en injiserbar funksjon i `liveApi.js`, med resultatformen `{ ok, data } | { ok:false, error:{ code } }` (AD-4).
- Delingssiden i live krever innlogget arrangør av turen. Ellers vises «Fant ikke turen.». Teksten om fiktive deltakere vises bare i demo.
- Mine turer i live viser «Del» på publiserte turer.
- Kjørte migrasjoner endres ikke. Den nye migrasjonen skal leses av et menneske før den kjøres (AGENTS.md).
- Demo-modus er uendret.

**Never:**
- Ikke bygge bli-med-flyten (Story 3.1), avpublisering, sletting av publiserte turer eller ny kode.
- Ikke endre `validateTrip`, `join_trip` eller kjørte migrasjoner.
- Ikke lagre turkoden i en tabell eller kolonne som klienten kan lese direkte.
- Ikke rette at halve utkast kan bli liggende når nettet faller ut (eget punkt i TODO).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Gyldig utkast | Arrangør, alt lagret | Bekreftelse → `status = published`, kode → `/del/<slug>` | N/A |
| Feil i utkastet | `validateTrip` gir feil | Publiser deaktivert med «N ting må rettes» | N/A |
| Ulagrede felt | Felt holdt tilbake eller lagring feilet | Publiser deaktivert med forklaring | N/A |
| Avbrutt | Arrangøren sier nei | Ingenting skjer | N/A |
| Fremmed arrangør | RPC på en annens tur | `NOT_FOUND`, ingenting endres | Melding |
| Alt publisert | Gammel fane publiserer på nytt | `ALREADY_PUBLISHED` | «Turen er alt publisert» og lenke til delingssiden |
| Tilbake til utkast | `update trips set status='draft'` på publisert tur | Avvist av triggeren; turen kan derfor ikke slettes | N/A |
| Publisere uten RPC | `update trips set status='published'` direkte | Avvist (ingen `trip_access`-rad) | N/A |
| Riktig kode | Anonym bruker: `join_trip(slug, kode, navn)` | Blir medlem | N/A |
| Feil kode | `join_trip` med en annen kode | Feiler | N/A |
| Nettfeil | RPC-kallet feiler | Utkastet beholdes | «Kunne ikke publisere. Prøv igjen.» |

</frozen-after-approval>

## Code Map

- `supabase/migrations/202610280001_initial.sql` -- `private.trip_access(trip_id, code_hash)`, `join_trip` (bcrypt med `crypt`), `private.is_organizer`, `trips_update`, og `pgcrypto` i `extensions`. Endres ikke.
- `supabase/migrations/202611290003_story_2_4_draft_delete.sql` -- `trips_delete` krever `status = 'draft'`. Triggeren tetter hullet; endres ikke.
- `supabase/migrations/202612020001_story_2_7_publish.sql` -- NY: `publish_trip`, triggeren, kolonnen `private.trip_access.code`, `get_join_code`, og rettigheter (`revoke` fra public/anon, `grant execute` til authenticated).
- `supabase/seed.sql` -- setter inn en `trip_access`-rad direkte (kode `demo-2026`). Triggeren gjelder bare oppdatering, så seed er upåvirket.
- `src/lib/liveApi.js` -- mønsteret `*With(client, …)` med falsk klient i `tests/liveApi.test.js`. Legg til `publishTripWith(client, tripId)` (og `loadShareWith(client, slug)` for delingssiden).
- `src/lib/api.js` -- `publishDraft` er demo; legg til live-varianter som sender inn `supabase`. `canPublish` er re-eksportert fra `publish.js`.
- `src/hooks/useDraftAutosave.js` -- gir `status` og `held`. Trenger en måte å sende ventende endringer og vente (gjenbruk `flush`) før publisering.
- `src/pages/Utkast.jsx` -- `LiveDraft` sender `publishAllowed={false}` og `publishNote`. Koble til publisering som i demo-`publish()`.
- `src/components/DraftEditor.jsx:268-276` -- Publiser-knappen, `publishNote` og `publishError`. Gjenbrukes.
- `src/pages/Del.jsx` -- demo-siden med QR (`qrcode`), kopiering og lenken `tripPath(slug)?kode=`. Del ut visningen og lag en live-variant som henter turen og koden.
- `src/App.jsx` -- `/del/:slug` er bak `DemoOnly`; legg til en live-rute som for `/utkast/:slug`.
- `src/pages/LiveMineTurer.jsx` -- legg til «Del» for publiserte turer.
- `src/pages/Welcome.jsx` -- forhåndsutfyller allerede `?kode=` i live. Endres ikke.
- `tests/live/draftEdit.live.js` og `tests/live/rls.live.js` -- mønster for live-test med to arrangører, `SUPABASE_SECRET_KEY` og opprydding.

## Tasks & Acceptance

**Execution:**
- [x] `supabase/migrations/202612020001_story_2_7_publish.sql` -- `publish_trip`, statustriggeren, `trip_access.code`, `get_join_code` og rettigheter -- tetter sletteregelen og lar klienten publisere uten å se hashen
- [x] `src/lib/liveApi.js`, `tests/liveApi.test.js` -- `publishTripWith` og henting til delingssiden, med feilkoder og tester med falsk klient
- [x] `src/lib/api.js` -- live-funksjoner for publisering og delingssiden
- [x] `src/hooks/useDraftAutosave.js`, `src/pages/Utkast.jsx` -- Publiser i live: lagre ventende endringer, bekreft, publiser, gå til `/del/<slug>` og vis feil
- [x] `src/pages/Del.jsx`, `src/App.jsx` -- delingsside i live som deler visningen med demo
- [x] `src/pages/LiveMineTurer.jsx` -- «Del» på publiserte turer
- [x] `tests/live/publish.live.js` -- radene i matrisen for RPC, trigger og `join_trip`, og at sletting av en publisert tur avvises. Rydder etter seg
- [x] `README.md`, `implementation-artifacts/deferred-work.md`, `planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md` -- avviket om klartekstkode (beslutning 1), live-publisering, hva som er utsatt, og at migrasjonen må leses og kjøres

**Acceptance Criteria:**
- Given et gyldig og lagret utkast i live, when arrangøren trykker Publiser og bekrefter, then er turen `published`, og delingssiden viser kode, lenke og QR-kode.
- Given den publiserte turen, when en ny bruker åpner lenken og blir med med navn og kode, then blir brukeren medlem av turen.
- Given en publisert tur, when arrangøren prøver å sette den tilbake til utkast eller slette den med direkte API-kall, then avvises begge.
- Given demo-modus, then er publisering uendret, og `npm run test:e2e` er grønn.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase-prosjektet (migrasjon, `db push`, `npm run test:live`). Hovedøkten gjør det etter at et menneske har lest migrasjonen. Ingen commit eller push.
- Implementeringen endret også `tests/live/draftEdit.live.js` og `tests/live/generate.live.js`: de satte `status = 'published'` direkte, og det avviser triggeren nå. De publiserer med `publish_trip`.
- Hovedøkten 2026-12-02: Stian leste migrasjonen og ga klarsignal. `npx supabase db push --remote` kjørte `202612020001` mot `tripbuilder-ai`. `npm run test:live` 31/31 (9 nye i `publish.live.js`). Etterpå er bare Stians eget utkast «Tur til Budapest» igjen i databasen.
- Matrisesjekk: radene «Feil i utkastet», «Ulagrede felt», «Avbrutt» og «Alt publisert» lå bare i komponenten, uten tester. Reglene er flyttet til den rene `src/lib/livePublish.js` (`livePublishState`, `runLivePublish`), som `LiveDraft` bruker, med 8 tester i `tests/livePublish.test.js`. Verifisert: `npm test` 911/911, bygg grønt, `npm run test:e2e` 42/42.
- Etter review 2026-12-02: Stian leste `202612020002_story_2_7_publish_guard.sql` og ga klarsignal. `db push --remote` kjørte den mot `tripbuilder-ai`. `npm run test:live` 32/32 (ny test: tur kan ikke settes inn som publisert). Databasen er ren etterpå. `npm test` 912/912, bygg grønt, e2e 42/42.

## Spec Change Log

## Review Triage Log

Første review 2026-12-02 (BH = Blind Hunter, ECH = Edge Case Hunter, VG = Verification Gap).

| # | Funn | Verdikt | Begrunnelse | Rute |
|---|------|---------|-------------|------|
| 1 | Triggeren gjelder bare oppdatering; en ny tur kan settes inn som `published` uten kode og kan aldri slettes (ECH, VG) | medium | `202611290001` gir `insert (… status …)`, og `trips_insert` sjekker bare at brukeren ikke er anonym. Strider mot «eneste veien til published». | intent_gap → Stian valgte ny migrasjon `202612020002` (beslutning 4) |
| 2 | Triggeren godtar enhver `trip_access`-rad, også seedens rad uten kode (ECH, VG, BH) | low | Seed-turen er et utkast med rad fra `seed.sql`. Rettet i samme migrasjon (krever `code is not null`). | patch (i 202612020002) |
| 3 | Feilmeldingen nevner bare «tilbake til utkast», men alle statusendringer avvises (BH) | low | Direkte tekstretting i samme migrasjon. | patch (i 202612020002) |
| 4 | Publiser blir stående sperret når en feilet endring angres (BH) | medium | `flush` returnerte tidlig uten patcher, så `failed` og `status = 'error'` ble stående, og «Prøv igjen» gjorde ingenting. | patch |
| 5 | `clean` i `settle` er utestet (VG, BH) | medium | Regelen er flyttet til den rene `isSettled` med test. Promise-kjeden i `flush` krever hook-tester. | patch (+ står i deferred-work) |
| 6 | `LiveDel` viser «Logg inn» ved feil fra `useSession` (ECH) | low | Direkte retting: egen melding ved feil. | patch |
| 7 | Dokumentasjonen sier at slug gjør gjetting treg (BH) | low | Slugen står i lenken. README og deferred-work rettet. | patch |
| 8 | Kriterium 2 og README er uenige om bli-med i appen (BH) | low | Skjemaet fra malen (`join` i TripContext med anonym innlogging) virker. README rettet: flyten finnes, men er ikke gjennomgått som 3.1, og koden må skrives med store bokstaver. | patch |
| 9 | Delingssiden i live sier ikke at lenken ikke virker ennå (BH) | false | Lenken virker med malens skjema (se 8). | avvist |
| 10 | `generate.live.js` sjekker ikke koden (BH) | low | Én linje. | patch |
| 11 | Datoen i README-status er gammel (BH) | low | Én linje. | patch |
| 12 | Gammel redigeringsfane lagrer etter publisering (BH) | low | Lov etter AD-13 (arrangøren kan endre en publisert tur); krever Realtime (AD-16) for å vises. | defer |
| 13 | Live-sidene (navigasjon, `LiveDel`, «Del») er bare verifisert i demo (VG) | medium | Ingen DOM-testoppsett; står i deferred-work; manuell sjekk står i spec. | defer |
| 14 | Turer publisert før migrasjonen har ingen kode, så «Del» gir «Fant ikke turen» (ECH, VG, BH) | low | Ingen slike turer finnes i `tripbuilder-ai` (bare ett utkast). | avvist |
| 15 | `loadShareWith` sjekker tilgang tre ganger (BH) | low | Ingen navngitt skade; databasen er det harde vernet. | avvist |
| 16 | Migrasjonen ble kjørt før review (BH) | false | Stian leste og godkjente den; står i Implementation Notes. Rettinger går i ny migrasjon. | avvist |
| 17 | Live-testene avhenger av rekkefølgen; slettingen sjekkes ikke (BH) | false | Slettetesten sjekker med admin at turen finnes etterpå; rekkefølgen er bevisst. | avvist |

## Design Notes

Triggeren gjør `publish_trip` til den eneste veien til `published`, uten å endre de brede `update`-rettighetene på `trips`, som Epic 5 trenger. Rekkefølgen i RPC-en: sett inn `trip_access`, deretter oppdater `status`. Da ser triggeren raden. Koden er bare 6 tegn, men `join_trip` krever også slug, og bcrypt gjør gjetting tregt. Grense på antall forsøk er ikke med her.

## Verification

**Commands:**
- `npm test` -- expected: alle grønne
- `npm run build` -- expected: lykkes
- `npm run test:e2e` -- expected: alle grønne, demo uendret
- `npm run test:live` -- expected: alle grønne mot `tripbuilder-ai` etter at migrasjonen er kjørt (hovedøkten kjører den etter at et menneske har lest den)

**Manual checks:**
- Live: Mine turer → utkast → Publiser → delingssiden → åpne lenken i et privat vindu → bli med med navn → turen vises.
