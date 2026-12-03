# Todo – videre prosess for TripBuilder AI

Oppdatert 3. desember 2026. Detaljert status står i [sprint-status](implementation-artifacts/sprint-status.yaml), og sensor starter i [SENSOR.md](SENSOR.md).

## Status

- [x] Planlegging: brief, PRD, UX, arkitektur, epics og stories, QA av planene og sprint planning
- [x] UX er gjennomgått og godkjent av begge (Kevin, 3. desember)
- [ ] Arkitekturen gjennomgått og godkjent av begge (bekreft, og noter beslutningen)
- [x] Epic 1: demomodus, prøvetur, rollevalg, program og kart
- [x] Epic 2: arrangørflyten. 2.1 og 2.4 er satt til `done` etter live-testene (arbeidsmøtet 3. desember). Det ekte KI-kallet er ikke prøvd ennå
- [x] Epic 3: geolåst rebus og poeng. 3.1 er satt til `done` etter live-testen (arbeidsmøtet 3. desember), men er ikke prøvd for hånd i live
- [x] Epic 4: lag, ledertavle og bilder (godkjent for demo, med åpne punkter)
- [x] Epic 5: endringer underveis (godkjent for demo, med åpne punkter)
- [ ] Epic 6: bare 6.1 (nytt KI-forslag for én post i Utkast), etter deploy og test på telefon. 6.2 og 6.3 er utsatt arbeid
- [ ] Epic 7: verifisering og levering
- [x] Sensorstøtte og nettlesertester
- [ ] Live-modus: innlogging, KI-utkast, redigering av utkast og publisering med turkode er prøvd for hånd. Å bli med, sanntid, innsendinger, poeng, bilder og slettingen av bilder består live-testene (55 av 55 hos Stian, 3. desember), men er ikke prøvd for hånd. Appen er ikke lagt ut på Vercel ennå

**27 av 34 stories er `done`, og 7.4 står som `review`. 6.2 og 6.3 bygges ikke.** For Epic 1–5 betyr `done` testet i demomodus. Live-delene består live-testene mot Supabase-prosjektet `tripbuilder-ai` (55 av 55).

## Neste steg

### 1. Må gjøres nå

- [x] Migrasjonene `202611290001`–`003` er lest (bekreftet 30. november)
- [x] Migrasjonene for publisering (`202612020001` og `002`) er lest av Stian og gjennomgått av meg
- [x] Migrasjonene `202612030001`–`003` (grensen, sanntid og lagplassering) er lest av Stian og kjørt med `db push` (3. desember)
- [x] Anonym innlogging er slått på i Supabase
- [x] KI-funksjonen er lagt ut på nytt etter migrasjonene
- [x] `npm run test:live`: 51 av 51, også `join.live.js` og `submissions.live.js` ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51)). Første kjøring ga 50 av 51. Feilen lå i målingen i testen og er rettet ([PR 54](https://github.com/IBE160-2026/G128-johansen-rena/pull/54))
- [ ] Prøve deltakerflyten for hånd i live: publisere, bli med i et privat vindu, sjekke lag og at en ny beskjed fra Admin kommer uten ny lasting
- [ ] Prøve en utløpt eller brukt innloggingslenke for hånd
- [x] 2.1, 2.4 og 3.1 er satt til `done` (arbeidsmøtet 3. desember)

### 2. Før en ekte Claude-nøkkel

- [x] Grense på 10 utkast per bruker er bygget og prøvd mot Supabase
- [x] Bare inviterte arrangører kan logge inn: appen lager ikke nye brukere, og åpen registrering er slått av i Supabase (Story 7.4, Stian)
- [ ] Invitere arrangørene i Supabase (Authentication → Users → «Invite user»)
- [ ] Skaffe én nøkkel med lav kostnadsgrense hos Anthropic (gruppen ordner det selv), og sette den som Supabase-secret
- [ ] Prøve en stor bestilling (lang tur, mange poster): 16 000 tokens og 60 sekunder per kall kan være for lite
- [ ] Prøve det ekte kallet, og sjekke utkastene mot `validateTrip`
- [x] KI-en får tekstgrensene i prompten, og for lange tekster gir nytt forsøk (ingen kutting). `generate-trip` logger forsøkene for SM-2
- [ ] Stian: legge ut `generate-trip` på nytt (`npm run sync:edge` og `npx supabase functions deploy generate-trip`), så loggen og tekstgrensene gjelder i Supabase. Sjekk etterpå én «generate-trip forsøk»-linje i loggene i Supabase for et mock-kall (`"mock":true`), og for et ekte kall når nøkkelen er på plass

### 3. Resten av live-modus

- [x] Sletteregelen er tettet (PR 37). En publisert tur kan verken avpubliseres eller slettes i appen
- [x] SQL for å slette en publisert tur er dokumentert i [docs/slette-publisert-tur.md](docs/slette-publisert-tur.md) og prøvd mot migrasjonene (`scripts/test-migrasjoner.mjs`), men ikke kjørt mot Supabase
- [ ] Hindre halve utkast hvis nettet faller ut under lagring
- [x] Live-publisering med turkode (2.7 live) er bygget (PR 37)
- [x] Story 3.1: koden skrives om til store bokstaver og feil vises på norsk. Feil kode og en tur som ikke er publisert gir samme melding (besluttet, kriteriet i epics.md er endret)
- [x] Oppsettet av sanntid ligger i en migrasjon (`202612030002_sanntid.sql`), og en ny deltaker plasseres på laget med færrest (`202612030003`)
- [x] Live-test for innsendinger, godkjenning, poeng, lag og bilder er skrevet (`tests/live/submissions.live.js`), og samme scenario består lokalt (`scripts/test-migrasjoner.mjs`)
- [x] Live-testene for sanntid, innsendinger, poeng og bilder er kjørt mot Supabase (tiltakene fra retrospektivene for Epic 4 og 5)
- [x] Story 7.4, oppskriften: README «Live-oppsett og deploy», invitasjonssperre, sjekk av bygget for nøkler (`check:dist`) og tilgangstest ([tilgangstest-live-2026-12-03.md](docs/maalinger/tilgangstest-live-2026-12-03.md)). Står som `review` (PR #57)
- [ ] Story 7.4, utleggingen (Stian, som eier Vercel-kontoen): importere repoet i Vercel, sette de to `VITE_`-variablene bare for Production, sette Site URL og redirect-URL i Supabase, og gå gjennom sjekklista på to mobiler. Påkrevd, siden eksamensdemoen er live på telefoner med demo som reserve
- [ ] Prøve om en anonym deltaker kan legge til e-post med `updateUser({ email })` og bli arrangør (utsatt fra 7.4, high hvis det stemmer)
- [ ] Heve grensen på 30 anonyme innlogginger i timen per IP i Supabase før eksamen (alle deltakerne kan dele én IP på et nettverk)
- [ ] CAPTCHA på anonym innlogging før appen får en offentlig adresse (besluttet)
- [x] Admin sier tydelig at rebusen åpner når destinasjonen vises, og knappen heter «Vis destinasjon» eller «Skjul igjen» (`destinationTexts` i `core.js`)

### 4. Kvalitet og opprydding

- [ ] Følge testprotokollen i [SENSOR.md](SENSOR.md) for hånd på PC og mobil, begge. Telefonen kan nå åpne appen fra PC-en over lokalnettet (`npm run dev -- --host`, se SENSOR.md)
- [ ] Følge med på en blank side eller en fane som ikke svarer (se «Kjente forbehold» i [e2e/README.md](e2e/README.md))
- [x] `product-brief-template.md` er flyttet til `planning-artifacts/briefs/`
- [x] Spesifikasjonen for 4.1 står som `done`, med en merknad om at review ikke er dokumentert
- [x] README har en seksjon om utsatt arbeid og avgrensninger, som viser til deferred-work.md
- [x] Statustekstene i `Team.jsx` og kartkortene har nå én kilde (`SUBMISSION_STATUS`)
- [x] Dele opp de lange linjene i `Admin.jsx` (gjort: delt i fanekomponenter under `src/components/admin/`)
- [x] [epics.md](planning-artifacts/epics.md) for 4.1 og 5.1 og fremdriften i [gjennomføringsplanen](planning-artifacts/gjennomforingsplan.md) er oppdatert

### 5. Beslutninger

Tatt i arbeidsmøtet 3. desember og ført inn i PRD §8 ([agendaen](docs/arbeidsmote-2026-12-03.md) har begrunnelsene).

- [x] Bilder: samtykketekst når man blir med, og automatisk sletting 30 dager etter turen
- [x] Bygge samtykketeksten og slettingen av bilder (demo ferdig, Edge Function `purge-media` skrevet, se README «Personvern for bilder»)
- [x] `purge-media` er lagt ut med `PURGE_MEDIA_TOKEN`, og `test:live` ga 55 av 55 med de tre testene av slettingen (Stian, PR #60)
- [ ] Stian: sette opp daglig Cron for `purge-media` (Cron, Vault og `pg_net`, README «Personvern for bilder» steg 3) før ekte bilder lastes opp i live
- [x] Sanntid på eksamen: to faner i demo, og to telefoner i live hvis deploy er klar
- [x] Fargene og temaene i DESIGN.md er godkjent som de er
- [x] Epic 6: bare 6.1
- [x] SM-5 regnes fra lagret godkjenning

- [x] Gruppen skaffer og betaler Claude-nøkkelen selv
- [x] Stian eier Vercel-kontoen

- [x] UX er godkjent av begge (3. desember)

Ikke avklart: om arkitekturen er godkjent av begge (se Status øverst).

### 6. Før levering

- [ ] Story 7.1: ende-til-ende-test av kjerneflyten (testprotokollen og nettlesertestene er grunnlaget)
- [x] Story 7.2, ytelse og automatiske tilgjengelighetskontroller: målt 3. desember, LCP 1,7 s og tilgjengelighet 1,0 på alle sider (Kart rettet etterpå) ([resultat](docs/maalinger/ytelse-og-tilgjengelighet-2026-12-03.md))
- [x] Story 7.2: bare tastatur (`e2e/tastatur.e2e.js`) og mikrotekst mot «Voice and Tone» (`e2e/tekst.e2e.js`) er testet automatisk. Vinduene fikk riktig tastaturoppførsel (`Dialog.jsx`)
- [ ] Story 7.2, resten: prøve med skjermleser for hånd, lese mikroteksten selv (testen finner bare tekniske ord), og måle på en ekte telefon og publisert adresse
- [x] Postmarkørene som lå oppå hverandre på kartet er skjøvet fra hverandre (`markerSpread.js`). Lighthouse Kart: tilgjengelighet 1,0 (var 0,96)
- [x] Story 7.3, delen som kan måles i demo: [suksesskriteriene](docs/maalinger/suksesskriterier-2026-12-03.md) (SM-3, SM-7 og SM-8 oppfylt, SM-5 oppfylt i demo, SM-1, SM-2 og SM-4 delvis)
- [ ] Story 7.3, resten: SM-1 med 2–3 personer og én uten teknisk bakgrunn, SM-2 og SM-6 med ekte KI, felttest med GPS (SM-4) og ferdigstille README. SM-5 består live-testen (godkjenning etter 478 ms). Protokoller: [felttest med GPS](docs/testprotokoller/felttest-gps.md) og [test med personer](docs/testprotokoller/testpersoner.md)
- [x] `generate-trip` logger om utkastet lyktes på første eller andre forsøk (PR #61). Må legges ut på nytt før SM-2 måles
- [ ] Story 6.1, etter deploy og test på telefon
- [x] Retrospektiv for Epic 2 og 3 ([Epic 2](implementation-artifacts/epic-2-retro-2026-12-03.md), [Epic 3](implementation-artifacts/epic-3-retro-2026-12-03.md)): begge accepted-with-open-items, med 10 tiltak i sprint-status
- [ ] Retrospektiv for Epic 6 og 7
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
- [Notat til Stian, 3. desember kveld](docs/til-stian-2026-12-03-kveld.md): utlegging av generate-trip, logglinjen for SM-2 og daglig kjøring av purge-media
- [Agenda for arbeidsmøtet 3. desember](docs/arbeidsmote-2026-12-03.md), med plass til beslutningene
