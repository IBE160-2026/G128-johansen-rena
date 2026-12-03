---
title: 'Personvern for bilder: samtykketekst og sletting etter 30 dager'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: 'e49b683c66b089dd1ae07636fbfa23ca495fd113'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-4-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Bilder av deltakere er personopplysninger (PRD §8 punkt 6). Arbeidsmøtet 2026-12-03 besluttet samtykketekst når man blir med, og at bildene slettes automatisk 30 dager etter turen. Ingen av delene finnes, og bildefunksjonen (Epic 4) er bygget uten dem.

**Approach:** Deltakeren ser samtykketeksten i skjemaet der man blir med, i både live og demo. En ren modul regner ut slettedatoen. I live sletter en ny Edge Function `purge-media` bildene med Storage-API-et, og den kjøres daglig. I demo fjernes de samme bildene når turen lastes.

## Boundaries & Constraints

**Always:** (1) Slettedatoen er turens `end_date` + 30 dager. Bildene slettes fra og med den datoen, regnet i dato for Europe/Oslo. (2) Både galleribilder (`photos`) og bildebevis på innsendinger (`submissions.storage_path`) slettes. Innsendingsraden beholdes, med status og poeng (AD-5). Bare `storage_path` settes til `null`. (3) Live sletter filene med Storage-API-et (`remove`), aldri ved å skrive direkte i `storage.objects`. En rad fjernes eller nullstilles bare når filen er slettet, så en ny kjøring fullfører det som feilet (idempotent). (4) `purge-media` kan bare kalles med en hemmelig nøkkel i headeren (`PURGE_MEDIA_TOKEN`, satt som Supabase-secret og sammenlignet i konstant tid). Den bruker service-rollen bare på serversiden. (5) Galleriet viser datoen da bildene slettes. (6) Demo bruker samme regel og den samme rene funksjonen som live. (7) Beslutning (Kevin, 2026-12-03): Samtykket er en avkrysning som må hakes av. Knappen for å bli med er deaktivert til boksen er krysset av, i både live og demo. Samtykket lagres ikke. Teksten er «Bilder du laster opp, kan ses av alle på turen. De slettes automatisk 30 dager etter turen, og du kan slette dine egne bilder når som helst under Bilder.», og boksen heter «Jeg har lest dette og samtykker».

**Never:** Ingen endring i noe som har med Vercel og deploy av frontend å gjøre (Story 7.4). Ingen migrasjon, tabell eller kolonne. Ingen sletting av turer, medlemmer eller innsendingsrader. Ingen nøkler eller prosjekt-URL i repoet. Ikke legg tidsplanen inn i en migrasjon (den krever nøkkelen). Den settes opp i Supabase av Stian etter dokumentasjonen.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Før datoen | I dag < `end_date` + 30 | Ingenting slettes | N/A |
| På datoen | I dag = `end_date` + 30 | Bilder og bildebevis slettes, innsendingene står | N/A |
| Månedsskifte og skuddår | `end_date` 2028-01-31 | Slettedato 2028-03-01 | N/A |
| Ugyldig dato | `end_date` mangler eller er ugyldig | Ingenting slettes | N/A |
| Delvis feil i live | `remove` feiler for noen stier | Bare slettede filer fjerner rader, resten tas neste kjøring | Antall feil i svaret |
| Feil nøkkel | Header mangler eller er feil | 401, ingenting skjer | N/A |
| Prøveturen i demo | Starter alltid i går | Ingenting slettes | N/A |
| Demo-tur fra lenge siden | Publisert med `end_date` 40 dager tilbake | Bildene er borte ved lasting, poengene står | N/A |

</frozen-after-approval>

## Code Map

- `src/pages/Welcome.jsx:43-60` -- skjemaene for å bli med (demo: «Velg deltaker», live: navn og kode). Samtykket legges her, men ikke i arrangørens innlogging.
- `src/lib/mediaRetention.js` -- NY, ren: `RETENTION_DAYS`, `purgeDate(endDate)`, `isPurgeDue(endDate, today)`, `purgeExpiredMedia(data, today)` (demo) `CONSENT_TEXT` og `CONSENT_LABEL`. Bruk `shiftDate` og `localDate` fra `core.js`.
- `src/lib/demoStore.js:119` `loadDemo` -- kaller `purgeExpiredMedia` og lagrer hvis noe ble fjernet.
- `src/pages/Gallery.jsx:28` -- linje med slettedatoen. Plassholderen for manglende bilde finnes fra før.
- `src/components/ReviewQueue.jsx:66` -- teksten «Bildebevis mangler fra eldre innsending.» blir «Bildebevis mangler eller er slettet etter 30 dager.»
- `supabase/functions/purge-media/index.ts` -- NY. Mønster for klient og env fra `generate-trip/index.ts`. Henter publiserte turer med `end_date` ≤ i dag − 30, deres `photos` og `submissions` med sti, `storage.from('trip-media').remove()` i bolker på 100, deretter `delete` og `update`.
- `scripts/sync-edge-shared.mjs` `EDGE_SHARED` -- legg til `mediaRetention.js` (og `core.js` hvis den importeres). `tests/edgeShared.test.js` sjekker kopiene.
- `supabase/config.toml` -- `[functions.purge-media] verify_jwt = false` (funksjonen sjekker nøkkelen selv, som `generate-trip`).
- `.env.example` -- `PURGE_MEDIA_TOKEN=` (tom) for live-testen.
- `README.md` (ny seksjon «Personvern for bilder», ikke i delen om deploy) og `SENSOR.md` (statustabell og kjente begrensninger).
- Ikke rør: migrasjonene, `TripContext.jsx` (bortsett fra om `loadDemo` trenger en ny parameter), Vercel.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/mediaRetention.js`, `tests/mediaRetention.test.js`, `tests/purity.test.js` -- regel, demo-rydding og tekst. Matrisen testes rent.
- [x] `src/lib/demoStore.js`, `tests/demoStore.test.js` -- rydding ved lasting.
- [x] `src/pages/Welcome.jsx` -- tekst og avkrysning, knappen deaktivert uten haken, i demo og live (beslutning 7).
- [x] `src/pages/Gallery.jsx`, `src/components/ReviewQueue.jsx` -- slettedato og tekst.
- [x] `supabase/functions/purge-media/index.ts`, `supabase/config.toml`, `scripts/sync-edge-shared.mjs`, `npm run sync:edge` -- funksjonen.
- [x] `tests/live/purge.live.js`, `.env.example` -- live-test: hoppes over uten `PURGE_MEDIA_TOKEN` eller hvis funksjonen ikke er lagt ut. Lager en tur som sluttet for 40 dager siden og en som sluttet i går, med bilde og innsending, kaller funksjonen og sjekker filer og rader. Rydder opp etterpå.
- [x] `README.md`, `SENSOR.md`, `TODO.md` -- oppsett for Stian (secret, deploy og daglig Cron i Supabase), og status.

**Acceptance Criteria:**
- Gitt skjemaet for å bli med i live eller demo, når deltakeren ser det, så står samtykketeksten der, og knappen for å bli med er deaktivert til boksen er krysset av.
- Gitt en arrangørs innlogging, når hen logger inn, så vises ikke samtykket.
- Gitt Bilder-fanen, når den åpnes, så står datoen da bildene slettes.
- Gitt `purge-media` lagt ut med nøkkelen, når den kalles to ganger, så er utløpte filer og rader borte etter første kall, og andre kall sletter ingenting.

## Verification

**Commands:**
- `npm test` -- expected: alle grønne, også `edgeShared` og purity
- `npm run build` -- expected: OK
- `npm run test:e2e` (uten `.env`) -- expected: 64/64, og teksttesten godtar samtykketeksten
- `npm run test:live` -- expected: `purge.live.js` hoppes over til Stian har lagt ut funksjonen, og resten består

**Manual checks:**
- Nettleser i demo, 390 px: skjemaet for å bli med med samtykke, og Bilder med slettedato.
