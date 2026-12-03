# Todo – videre prosess for TripBuilder AI

Oppdatert 3. desember 2026. Detaljert status står i [sprint-status](implementation-artifacts/sprint-status.yaml), og sensor starter i [SENSOR.md](SENSOR.md).

## Status

- [x] Planlegging: brief, PRD, UX, arkitektur, epics og stories, QA av planene og sprint planning
- [ ] UX og arkitektur gjennomgått og godkjent av begge (bekreft, og noter beslutningen)
- [x] Epic 1: demomodus, prøvetur, rollevalg, program og kart
- [ ] Epic 2: alt er bygget. 2.1 (innlogging) og 2.4 (KI-utkast) står som `review`, og det ekte KI-kallet er ikke prøvd
- [ ] Epic 3: 3.1 (bli med med turkode og plassering på lag) er bygget og testet med fakeklient og lokal Postgres, men ikke prøvd mot Supabase
- [x] Epic 4: lag, ledertavle og bilder (godkjent for demo, med åpne punkter)
- [x] Epic 5: endringer underveis (godkjent for demo, med åpne punkter)
- [ ] Epic 6: nye KI-forslag
- [ ] Epic 7: verifisering og levering
- [x] Sensorstøtte og nettlesertester
- [ ] Live-modus: innlogging, KI-utkast, redigering av utkast og publisering med turkode virker. Å bli med (3.1) og sanntid har migrasjoner, men er ikke kjørt i Supabase. Innsendinger og bilder er ikke prøvd live

**24 av 34 stories er `done`, og 2 står som `review`.** For Epic 1–5 betyr `done` testet i demomodus. Live-delene er testet av Stian mot Supabase-prosjektet `tripbuilder-ai`.

## Neste steg

### 1. Må gjøres nå

- [x] Migrasjonene `202611290001`–`003` er lest (bekreftet 30. november)
- [x] Migrasjonene for publisering (`202612020001` og `002`) er lest av Stian og gjennomgått av meg
- [ ] Lese migrasjonene `202612030001_ai_generation_limit.sql` (grensen på 10 utkast), `202612030002_sanntid.sql` og `202612030003_story_3_1_lagplassering.sql`. Kjør gjerne `node scripts/test-migrasjoner.mjs` først (se README)
- [ ] Slå på anonym innlogging i Supabase
- [ ] Kjøre `npx supabase db push` (tar med de tre migrasjonene over) **før** funksjonen legges ut
- [ ] Legge ut KI-funksjonen på nytt, så lengdegrensen og grensen på 10 utkast gjelder i Supabase: `npm run sync:edge` og `npx supabase functions deploy generate-trip`
- [ ] Kjøre `npm run test:live`, som nå også prøver grensen, å bli med med lagplassering og sanntid innen 5 sekunder (`join.live.js`), og innsendinger, godkjenning, poeng og bilder (`submissions.live.js`)
- [ ] Prøve en utløpt eller brukt innloggingslenke for hånd
- [ ] Bestemme om 2.1 og 2.4 skal settes til `done`

### 2. Før en ekte Claude-nøkkel

- [x] Grense på 10 utkast per bruker er bygget (ikke prøvd mot Supabase ennå)
- [ ] Begrense hvem som kan registrere seg, og sette en kostnadsgrense hos Anthropic (en ny e-postadresse gir i dag 10 nye utkast)
- [ ] Prøve en stor bestilling (lang tur, mange poster): 16 000 tokens og 60 sekunder per kall kan være for lite
- [ ] Prøve det ekte kallet, og sjekke utkastene mot `validateTrip`
- [ ] La KI-en få vite tekstgrensene i Utkast (500 tegn for beskrivelse og velkomstbeskjed), eller kutte tekstene ved lagring

### 3. Resten av live-modus

- [x] Sletteregelen er tettet (PR 37). En publisert tur kan nå verken avpubliseres eller slettes. Avgjør om det trengs en administratorvei
- [ ] Hindre halve utkast hvis nettet faller ut under lagring
- [x] Live-publisering med turkode (2.7 live) er bygget (PR 37)
- [ ] Prøve publisering, delingssiden og å bli med for hånd i live (privat vindu)
- [x] Story 3.1: koden skrives om til store bokstaver og feil vises på norsk (`src/lib/joinTrip.js`, 8 tester med fakeklient). Står som `review` til den er prøvd mot Supabase
- [x] Oppsettet av sanntid ligger i en migrasjon (`202612030002_sanntid.sql`), og en ny deltaker plasseres på laget med færrest (`202612030003`)
- [x] Live-test for innsendinger, godkjenning, poeng, lag og bilder er skrevet (`tests/live/submissions.live.js`), og samme scenario består lokalt (`scripts/test-migrasjoner.mjs`)
- [ ] Kjøre live-testene for sanntid, innsendinger, poeng og bilder mot Supabase (tiltakene fra retrospektivene for Epic 4 og 5)
- [ ] Story 7.4: live-oppsett og deploy

### 4. Kvalitet og opprydding

- [ ] Følge testprotokollen i [SENSOR.md](SENSOR.md) for hånd på PC og mobil, begge. Telefonen kan nå åpne appen fra PC-en over lokalnettet (`npm run dev -- --host`, se SENSOR.md)
- [ ] Følge med på en blank side eller en fane som ikke svarer (se «Kjente forbehold» i [e2e/README.md](e2e/README.md))
- [x] `product-brief-template.md` er flyttet til `planning-artifacts/briefs/`
- [x] Spesifikasjonen for 4.1 står som `done`, med en merknad om at review ikke er dokumentert
- [x] README har en seksjon om utsatt arbeid og avgrensninger, som viser til deferred-work.md
- [x] Statustekstene i `Team.jsx` og kartkortene har nå én kilde (`SUBMISSION_STATUS`)
- [x] Dele opp de lange linjene i `Admin.jsx` (gjort: delt i fanekomponenter under `src/components/admin/`)
- [x] [epics.md](planning-artifacts/epics.md) for 4.1 og 5.1 og fremdriften i [gjennomføringsplanen](planning-artifacts/gjennomforingsplan.md) er oppdatert

### 5. Beslutninger gruppen må ta

- [ ] Samtykke, lagringstid og sletting av bilder. Må avklares før ekte bilder lastes opp i live
- [ ] Hvordan sanntid skal vises på eksamen (PRD §8.4)
- [ ] Fargene og temaene i DESIGN.md
- [ ] Om Epic 6 skal bygges, eller om tiden heller skal brukes på live-modus og levering

### 6. Før levering

- [ ] Story 7.1: ende-til-ende-test av kjerneflyten (testprotokollen og nettlesertestene er grunnlaget)
- [x] Story 7.2, ytelse og automatiske tilgjengelighetskontroller: målt 3. desember, LCP 1,7 s og tilgjengelighet 1,0 på alle sider (Kart rettet etterpå) ([resultat](docs/maalinger/ytelse-og-tilgjengelighet-2026-12-03.md))
- [x] Story 7.2: bare tastatur (`e2e/tastatur.e2e.js`) og mikrotekst mot «Voice and Tone» (`e2e/tekst.e2e.js`) er testet automatisk. Vinduene fikk riktig tastaturoppførsel (`Dialog.jsx`)
- [ ] Story 7.2, resten: prøve med skjermleser for hånd, lese mikroteksten selv (testen finner bare tekniske ord), og måle på en ekte telefon og publisert adresse
- [x] Postmarkørene som lå oppå hverandre på kartet er skjøvet fra hverandre (`markerSpread.js`). Lighthouse Kart: tilgjengelighet 1,0 (var 0,96)
- [x] Story 7.3, delen som kan måles i demo: [suksesskriteriene](docs/maalinger/suksesskriterier-2026-12-03.md) (SM-3, SM-7 og SM-8 oppfylt, SM-5 oppfylt i demo, SM-1, SM-2 og SM-4 delvis)
- [ ] Story 7.3, resten: SM-1 med 2–3 personer og én uten teknisk bakgrunn, SM-2 og SM-6 med ekte KI, felttest med GPS (SM-4), SM-5 i live, og ferdigstille README. Protokoller: [felttest med GPS](docs/testprotokoller/felttest-gps.md) og [test med personer](docs/testprotokoller/testpersoner.md)
- [ ] Før SM-2 måles: `generate-trip` må logge om utkastet lyktes på første eller andre forsøk
- [ ] Bestemme om SM-5 regnes fra lagret godkjenning (10 ms) eller fra trykket (5,0 s, på grunn av angrefristen)
- [ ] Retrospektiv for resterende epics
- [ ] Oppdatere SENSOR.md med endelig status og testtall, og kjøre alt fra en ren klon

## Slik jobber vi med en story

1. Egen branch fra oppdatert `main`.
2. Spesifikasjon med `bmad-build`, godkjent av et gruppemedlem før koding.
3. Implementering, review og retting. Før funnene i spesifikasjonens reviewlogg. Sikkerhetsendringer leses av en til.
4. `npm test`, `npm run build` og `npm run test:e2e` (og `npm run test:live` ved endringer i live). Se også på utseendet.
5. Commit, pull request og merge. Sett status i sprint-status.
6. Sesjonslogg (se [CLAUDE.md](CLAUDE.md)). Retrospektiv når en epic er ferdig.

Ikke kjør to KI-økter i samme mappe samtidig.

## Faste valg for V1

- V1 skal være begrenset og gjennomførbar.
- Appen skal alltid virke lokalt uten nøkler, med prøvetur og simulert KI.
- Kvalitetskontrollen av KI-utdata er regelbasert. Ekstra KI-QA kan komme senere.

## Referanser

- [Gjennomføringsplan](planning-artifacts/gjennomforingsplan.md)
- [Product brief](Leveranser/product-brief.md) og [tilbakemeldingen på den](Leveranser/tilbakemelding-product-brief.md)
- [PRD](planning-artifacts/prds/prd-G128-johansen-rena-2026-10-11/prd.md) og [tillegget](planning-artifacts/prds/prd-G128-johansen-rena-2026-10-11/addendum.md)
- [Epics og stories](planning-artifacts/epics.md)
- [Notat fra Stian, 29. november](docs/til-kevin-2026-11-29.md)
- [Notat til Stian, 3. desember](docs/til-stian-2026-12-03.md): status, stegene i Supabase og beslutningene vi må ta
- [Agenda for arbeidsmøtet 3. desember](docs/arbeidsmote-2026-12-03.md), med plass til beslutningene
