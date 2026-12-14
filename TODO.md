# Todo – videre prosess for TripBuilder AI

Oppdatert 3. desember 2026 (kveld). Detaljert status står i [sprint-status](implementation-artifacts/sprint-status.yaml), og sensor starter i [SENSOR.md](SENSOR.md).

## Status

- [x] Planlegging: brief, PRD, UX, arkitektur, epics og stories, QA av planene og sprint planning
- [x] UX og arkitekturen er gjennomgått og godkjent av begge (3. desember)
- [x] Epic 1: demomodus, prøvetur, rollevalg, program og kart
- [x] Epic 2: arrangørflyten. Det ekte KI-kallet er prøvd 3. desember, se fase C ([retrospektiv](implementation-artifacts/epic-2-retro-2026-12-03.md))
- [x] Epic 3: geolåst rebus og poeng. Felttesten med GPS og prøving for hånd i live gjenstår ([retrospektiv](implementation-artifacts/epic-3-retro-2026-12-03.md))
- [x] Epic 4: lag, ledertavle og bilder
- [x] Epic 5: endringer underveis
- [ ] Epic 6: bare 6.1 (nytt KI-forslag for én post i Utkast). 6.2 og 6.3 er utsatt arbeid
- [ ] Epic 7: 7.2 og 7.3 er delvis gjort, 7.4 står som `review` (appen er lagt ut, men sjekklista på mobil gjenstår), og 7.1 er ikke startet
- [x] Alle beslutningene fra arbeidsmøtet 3. desember er tatt og ført inn i PRD §8

**27 av 34 stories er `done`, og 7.4 står som `review`. 6.2 og 6.3 bygges ikke.** Live-testene består mot `tripbuilder-ai` (51 bestått, 0 feilet og 5 hoppet over med CAPTCHA på og mock av, hos Stian). Appen kjører i **live-modus** på Vercel fra bygget kl. 21:07 3. desember (Stian, logg 990). Robotsjekken virker på Vercel-adressen, og ekte KI-kall virker. Innlogging fra mobil og hele flyten på telefon er ikke prøvd ennå (fase B).

## Plan videre

Gruppen har ikke satt noen frist ennå. Derfor er planen ordnet etter rekkefølge, ikke datoer. Anslagene er timer for den eller de som gjør jobben. Fasene må tas i denne rekkefølgen, fordi hver bygger på den før. Punktene under «Når som helst» kan tas uavhengig av fasene.

| Fase | Hva | Hvem | Anslag | Venter på |
|---|---|---|---|---|
| A | Nesten ferdig. Gjenstår: én innlogging på Vercel og grensen for e-post | Stian | 30 min | Ingenting |
| B | Prøve live sammen på telefoner, og felttest med GPS | Begge | 4–6 t hver | Ingenting (SMTP er på plass) |
| C | Ekte KI og test med personer | Begge | 6–8 t til sammen | Klar. Ekte KI og SMTP virker |
| D | Story 6.1 | Kevin (Stian leser) | 4–8 t | B |
| E | Avslutning og levering | Begge | 6–8 t til sammen | B, C og D |
| – | Når som helst | Kevin | 3–6 t | Ingenting |

Til sammen gjenstår det omtrent 4–5 arbeidsdager for dere to til sammen, hvis live fungerer på telefonene. Det usikre er fase B: feil som bare viser seg på en ekte telefon eller i felt.

### Fase A: resten av oppsettet i Supabase og Vercel (nesten ferdig)

Detaljene står i [notatet til Stian 3. desember kveld](docs/til-stian-2026-12-03-kveld.md) og i README.

- [x] `generate-trip` er lagt ut på nytt (Stian, versjon 8, identisk med `main`), og loggen har en «generate-trip forsøk»-linje med `"mock":true` (Kevin)
- [x] Daglig Cron for `purge-media` kl. 03:00 UTC (Stian). Kjørt én gang for hånd av Kevin: svarte `ok: true` med riktig nøkkel fra Vault
- [x] Appen er lagt ut på Vercel, og CAPTCHA (Turnstile) er bygget og slått på i Supabase (PR 65 og 66)
- [x] `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` er lagt inn i Vercel for Production (Stian, 3. desember). Supabase-integrasjonen hadde bare lagt inn `SUPABASE_PUBLISHABLE_KEY` og `NEXT_PUBLIC_*`, som Vite ikke leser. Bygget fra kl. 21:07 har Supabase-URL, nøkkel og site key, og ingen hemmeligheter (logg 990)
- [x] De hemmelige nøklene som Supabase-integrasjonen la inn i Vercel, er slettet (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `POSTGRES_*` og resten). Bare de tre `VITE_`-variablene er igjen (Stian, 3. desember)
- [ ] Integrasjonen kunne ikke kobles fra, og kan legge nøklene inn igjen. Se over Environment Variables i Vercel av og til, og slett alt som ikke begynner med `VITE_`
- [ ] Sjekke på Vercel-adressen at en invitert arrangør kan logge inn. Live-modus og robotsjekken er sjekket (3. desember). Stian fikk `over_email_send_rate_limit` etter noen få lenker, se SMTP under
- [x] Egen SMTP i Supabase via Gmail (egen Gmail-konto for prosjektet, app-passord, `smtp.gmail.com` port 587). Første innloggingslenke gikk gjennom 3. desember kl. 21:48 (Stian). Gmail tillater rundt 500 e-poster i døgnet
- [ ] Heve grensen for e-post under Authentication → Rate Limits (for eksempel 30 i timen), hvis det ikke er gjort
- [x] Site URL og redirect-URL peker på Vercel-adressen, og Kevin og Stian er arrangører. Testpersonene inviteres før fase C
- [x] Grensen for anonyme innlogginger per IP er hevet (Kevin)
- [ ] Sette 7.4 til `done` når sjekklista i README er gått gjennom på to mobiler (gjøres i fase B)

### Fase B: prøve live sammen på telefoner (begge)

Vercel-adressen finnes, og CAPTCHA er på. Vent likevel med å dele adressen utenfor gruppen til `updateUser`-risikoen er avklart (under «Når som helst»).

- [ ] Story 7.1: følge testprotokollen i [SENSOR.md](SENSOR.md) i demo og i live, på PC og to mobiler
- [ ] Deltakerflyten i live: publisere, bli med i et privat vindu (med samtykket og robotsjekken), sjekke lag, og at en ny beskjed fra Admin kommer uten ny lasting
- [ ] Innlogging fra mobil: en invitert arrangør får lenken og kommer inn, og en deltaker kommer gjennom robotsjekken
- [ ] Følge [protokollen for live på telefoner](docs/testprotokoller/live-telefon.md) (22 steg). Den dekker skjermbildene som bare finnes i live: innlogging, Ny tur, Utkast, Publiser, Del, robotsjekken og å bli med
- [ ] Prøve en utløpt og en brukt innloggingslenke
- [ ] Story 7.2, resten: VoiceOver på iPhone gjennom deltakerflyten, lese mikroteksten selv, og måle på en ekte telefon mot den publiserte adressen
- [ ] Felttest med GPS (SM-4) etter [protokollen](docs/testprotokoller/felttest-gps.md): fire steder, to telefoner og 24 forsøk. Avgjør om opplåsingen trenger en margin for GPS-feil
- [ ] Notere tilkoblingstiden hvis sanntid bruker mer enn 5 s igjen

### Fase C: ekte KI og test med personer (begge)

- [x] Claude-nøkkelen er satt som Supabase-secret (3. desember): eget workspace hos Anthropic, 20 dollar i kreditt uten automatisk påfylling. `GENERATE_TRIP_MOCK` er fjernet, og `generate-trip` er lagt ut på nytt
- [x] Det ekte kallet og en stor bestilling er prøvd (3. desember kl. 21:07): Bergen, 3 dager, 24 deltakere, 6 lag og 12 poster. Utkastet var klart etter 23,1 s på første forsøk, og både `validateTrip` og tekstgrensene godkjente det. Observasjon til SM-6: 11 av 12 poster krever at laget er på stedet, selv om bestillingen ba om noen poster som er lette å nå
- [x] Logglinjen med `"mock":false` er sett: `outcome` var `ok` og `attempts` var 1 (Kevin)
- [ ] Måle hva et utkast koster: legge `response.usage` (tokens) inn i logglinjen, eller følge Usage i Anthropic Console. Anslag: 0,05–0,35 dollar per utkast
- [ ] Ikke ha `GENERATE_TRIP_MOCK=1` aktiv i `.env`: mock er av på serveren, så `npm run test:live` kaller da Claude og koster penger
- [ ] Test med 2–3 personer etter [protokollen](docs/testprotokoller/testpersoner.md): SM-1, NFR9, SM-2 (fra loggen) og SM-6
- [ ] Føre resultatene inn i [målingen av suksesskriteriene](docs/maalinger/suksesskriterier-2026-12-03.md)

Testen med personer kan gjøres før fase B, i live-modus på PC-en med telefonen over lokalnettet. Den trenger bare nøkkelen.

### Fase D: Story 6.1 (Kevin, Stian leser spesifikasjonen)

- [x] Spesifikasjonen for Story 6.1 er skrevet, gjennomgått av en reviewer (23 funn rettet) og godkjent av Kevin ([spec](implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md), `ready-for-dev`). Den har egen grense på 30 forslag per bruker, og migrasjonen må leses av Stian
- [x] Bygge Story 6.1 fra spesifikasjonen (branch `story-6-1-regenerer-post`, 9. desember): feltet og «Nytt forslag» i postkortet, mock med faste forslag i demo, `regenerate-part` og egen grense på 30. Enhetstester, `scripts/test-migrasjoner.mjs` og nettlesertestene består
- [ ] Stian leser migrasjonen `202612090002_story_6_1_post_suggestions.sql`, og så `npx supabase db push` **før** `npm run sync:edge` og `npx supabase functions deploy regenerate-part` (README, «Nytt KI-forslag for én post»)
- [ ] `npm run test:live` etter utleggingen, så `regenerate.live.js` kjøres (med `GENERATE_TRIP_MOCK=1` i `.env` for mock-testen)
- [ ] Se på postkortet med forslaget i nettleseren på 390 px og 1280 px (ingen sidelengs rulling)
- [ ] Prøve den med ekte KI (fase C)

### Fase E: avslutning og levering (begge)

- [ ] Retrospektiv for Epic 6 og 7
- [ ] Oppdatere README og SENSOR.md med endelig status og testtall
- [ ] Kjøre alt fra en ren klon (`npm install`, `npm test`, `npm run build`, `npm run test:e2e`)
- [ ] Øve på eksamensdemoen: live på to telefoner, med to faner i demo som reserve
- [ ] Sette Epic 7 til `done`
- [ ] Slette Claude-nøkkelen i Anthropic Console, eller la den utløpe, etter eksamen

### CAPTCHA (Stian, gjort)

- [x] CAPTCHA (Turnstile) på innlogging og anonym innlogging er bygget og slått på (PR 65 og 66). Live-testene logger inn med admin-lenker, og 4 tester hoppes over når CAPTCHA stopper anonym innlogging
- [ ] Ingen automatisk test av at tokenet går fra skjemaet til Supabase. Sjekkes for hånd fra mobil (fase B)

### Når som helst (Kevin, uten å vente på noen)

- [ ] Avklare om en anonym deltaker kan legge til e-post med `updateUser({ email })` og bli arrangør, og stenge det hvis det går. Stians `tests/live/anonEmail.live.js` ga ikke svar, fordi Supabase avviser `example.com`. Må prøves for hånd med en ekte e-postadresse (README). Bør gjøres før adressen deles (retrospektiv Epic 2, funn 2)
- [x] Admin-fanene, `draftRows.js` og `draftSync.js` bruker `TEXT_LIMITS` (og `MAX_DESTINATION`) i stedet for innskrevne tall, og en test passer på det (retrospektiv Epic 2, funn 3)
- [ ] Avgjøre om halve utkast ved nettbrudd skal rettes med en RPC eller godtas (retrospektiv Epic 2, funn 6)
- [x] Protokoll for live på telefoner er skrevet ([live-telefon.md](docs/testprotokoller/live-telefon.md)), og README punkt 5 under 7.4 lenker dit (retrospektiv Epic 2, funn 1)
- [x] En feil hos Supabase (svar med 5xx, for eksempel feil i SMTP-oppsettet) viser ikke lenger «Fikk ikke kontakt. Sjekk nettet …», men «Innloggingen virker ikke akkurat nå. Prøv igjen om litt, og si fra til den som drifter appen hvis det fortsetter.» (`authErrorMessage` i `auth.js`)
- [ ] Følge med på en blank side eller en fane som ikke svarer i nettlesertestene (se «Kjente forbehold» i [e2e/README.md](e2e/README.md))

## Gjort 3. desember

- Migrasjonene for grensen, sanntid og lagplassering er lest av Stian og kjørt, og anonym innlogging er slått på ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51))
- Målingen av sanntid i live-testene er rettet, og appen henter turen på nytt etter et brudd ([PR 54](https://github.com/IBE160-2026/G128-johansen-rena/pull/54))
- Beslutningene fra arbeidsmøtet er tatt og ført inn i PRD §8 ([agendaen](docs/arbeidsmote-2026-12-03.md), PR 53 og 55). 2.1, 2.4 og 3.1 er `done`
- Admin sier at rebusen åpner når destinasjonen vises (PR 56)
- Story 7.4, oppskriften: invitasjonssperre, sjekk av bygget for nøkler og tilgangstest (Stian, PR 57)
- Personvern for bilder: samtykke når man blir med, og sletting 30 dager etter turen. `purge-media` er lagt ut, og 55 av 55 live-tester består (PR 58 og 60)
- [SQL for å slette en publisert tur](docs/slette-publisert-tur.md) (PR 59)
- `generate-trip` logger forsøkene for SM-2, og KI-en får tekstgrensene (PR 61)
- Retrospektiv for Epic 2 og 3, med 10 tiltak i sprint-status (PR 63)
- Appen er lagt ut på Vercel, og CAPTCHA er slått på (Stian, PR 65 og 66)
- Supabase-delen av fase A: `generate-trip` er lagt ut, den daglige slettingen er prøvd, URL-ene stemmer, arrangørene finnes og grensen for anonyme innlogginger er hevet
- Claude-nøkkelen er satt i Supabase med 20 dollar i kreditt, og mock er slått av (Stian, PR 69)
- Vercel kjører i live-modus med robotsjekken, ekte KI-kall virker på 13–23 s, og de hemmelige nøklene er fjernet fra Vercel (Stian og Kevin, PR 72–75)
- Måling av suksesskriteriene i demo, ytelse og tilgjengelighet, tastatur og mikrotekst, protokollene for felttest og test med personer

- Egen SMTP i Supabase via Gmail (Stian)

Eldre punkter står i git-historikken og i `.logs/`.

## Slik jobber vi med en story

1. Egen branch fra oppdatert `main`.
2. Spesifikasjon med `bmad-build`, godkjent av et gruppemedlem før koding. Det gjelder også stories som tas sent (retrospektiv Epic 3, funn 1).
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
- [Agenda for arbeidsmøtet 3. desember](docs/arbeidsmote-2026-12-03.md), med beslutningene
