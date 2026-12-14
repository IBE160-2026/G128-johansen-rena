# Todo – videre prosess for TripBuilder AI

Oppdatert 14. desember 2026, etter PR 79–107. Detaljert status står i [sprint-status](implementation-artifacts/sprint-status.yaml), og sensor starter i [SENSOR.md](SENSOR.md).

## Status

- [x] Planlegging: brief, PRD, UX, arkitektur, epics og stories, QA av planene og sprint planning
- [x] UX og arkitekturen er gjennomgått og godkjent av begge (3. desember)
- [x] Epic 1: demomodus, prøvetur, rollevalg, program og kart
- [x] Epic 2: arrangørflyten. Det ekte KI-kallet er prøvd 3. desember, se fase C ([retrospektiv](implementation-artifacts/epic-2-retro-2026-12-03.md))
- [x] Epic 3: geolåst rebus og poeng. Felttesten med GPS er gjort og gikk bra, og appen er prøvd i live i Oslo-testen ([retrospektiv](implementation-artifacts/epic-3-retro-2026-12-03.md))
- [x] Epic 4: lag, ledertavle og bilder
- [x] Epic 5: endringer underveis
- [x] Epic 6: bare 6.1 (nytt KI-forslag for én post i Utkast). Den er `done`: merget (PR 83) og prøvd for hånd 14. desember. Epicen er lukket. Gruppen står ved valget fra arbeidsmøtet 3. desember om å utsette 6.2 (regenerere en dag eller en programpost) og 6.3 (KI-forslag på en publisert tur) til etter V1, så tiden går til fase B, C og E. Retrospektiven gjenstår (fase E)
- [x] Epic 7: 7.2, 7.3 og 7.4 er `done`, og 7.1 er droppet. Epicen og retrospektiven er ferdige (14. desember)
- [x] Alle beslutningene fra arbeidsmøtet 3. desember er tatt og ført inn i PRD §8
- [x] Gruppen testet appen live på Grünerløkka 9. desember. Seks av sju funn er rettet (PR 81 og 82), og funn 3 er utsatt

**31 av 34 stories er `done`. 7.1, 6.2 og 6.3 bygges ikke.** Appen kjører i **live-modus** på Vercel med robotsjekk, ekte KI og egen SMTP. Gruppen har prøvd hele appen på iPhone i Oslo-testen 9. desember, med felttest med GPS, og fant ingen problemer etter rettelsene i PR 81 og 82. Fase B er ferdig. `main` består `npm test` (1124) og `npm run test:e2e` (88), målt etter PR 106 kvelden 14. desember. Migrasjonstestene (56) ble målt tidligere samme dag. Ved PR 83 besto live-testene for 6.1 (`regenerate.live.js` 3 bestått, 2 hoppet over).

## Plan videre

Gruppen har ikke satt noen frist ennå. Derfor er planen ordnet etter rekkefølge, ikke datoer. Anslagene er timer for den eller de som gjør jobben. Fasene må tas i denne rekkefølgen, fordi hver bygger på den før. Punktene under «Når som helst» kan tas uavhengig av fasene.

| Fase | Hva | Hvem | Anslag | Venter på |
|---|---|---|---|---|
| A | Ferdig (6. desember) | Stian | – | – |
| B | Prøve live sammen på telefoner. Oslo-testen og felttesten med GPS er gjort, og 7.1 og VoiceOver er droppet. Ferdig (14. desember) | Begge | – | – |
| C | Ferdig (14. desember) | Begge | – | – |
| D | Ferdig (14. desember). Story 6.1 er merget og prøvd for hånd | Kevin | – | – |
| E | Avslutning og levering | Begge | 6–8 t til sammen | B og C |
| – | Når som helst | Kevin | 3–6 t | Ingenting |

Til sammen gjenstår det omtrent 3–4 arbeidsdager for dere to til sammen. Det usikre er testen med personer, som kan avdekke nye feil.

### Fase A: resten av oppsettet i Supabase og Vercel (ferdig)

Detaljene står i [notatet til Stian 3. desember kveld](docs/notater/til-stian-2026-12-03-kveld.md) og i README.

- [x] `generate-trip` er lagt ut på nytt (Stian, versjon 8, identisk med `main`), og loggen har en «generate-trip forsøk»-linje med `"mock":true` (Kevin)
- [x] Daglig Cron for `purge-media` kl. 03:00 UTC (Stian). Kjørt én gang for hånd av Kevin: svarte `ok: true` med riktig nøkkel fra Vault
- [x] Appen er lagt ut på Vercel, og CAPTCHA (Turnstile) er bygget og slått på i Supabase (PR 65 og 66)
- [x] `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` er lagt inn i Vercel for Production (Stian, 3. desember). Supabase-integrasjonen hadde bare lagt inn `SUPABASE_PUBLISHABLE_KEY` og `NEXT_PUBLIC_*`, som Vite ikke leser. Bygget fra kl. 21:07 har Supabase-URL, nøkkel og site key, og ingen hemmeligheter (logg 990)
- [x] De hemmelige nøklene som Supabase-integrasjonen la inn i Vercel, er slettet (`SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET`, `POSTGRES_*` og resten). Bare de tre `VITE_`-variablene er igjen (Stian, 3. desember)
- [ ] Integrasjonen kunne ikke kobles fra, og kan legge nøklene inn igjen. Se over Environment Variables i Vercel av og til, og slett alt som ikke begynner med `VITE_`
- [x] En invitert arrangør (Stian) har logget inn på Vercel-adressen med e-postlenken. Live-modus og robotsjekken er også sjekket
- [x] Egen SMTP i Supabase via Gmail (egen Gmail-konto for prosjektet, app-passord, `smtp.gmail.com` port 587). Første innloggingslenke gikk gjennom 3. desember kl. 21:48 (Stian). Gmail tillater rundt 500 e-poster i døgnet
- [x] Grensen for e-post er hevet til 60 i timen under Authentication → Rate Limits (Stian)
- [x] Site URL og redirect-URL peker på Vercel-adressen, og Kevin og Stian er arrangører. Testpersonene inviteres før fase C
- [x] Grensen for anonyme innlogginger per IP er hevet (Kevin)
- [x] 7.4 er `done` (14. desember), etter Oslo-testen i fase B

### Fase B: prøve live sammen på telefoner (ferdig)

Vercel-adressen finnes, og CAPTCHA er på. Vent likevel med å dele adressen utenfor gruppen til `updateUser`-risikoen er avklart (under «Når som helst»).

Gruppen har ingen Android-telefon. Testene gjøres med iPhone (Safari) og PC (Chrome), og avgrensningen står i SENSOR.md, «Kjente begrensninger» (PR 80).

- [x] Live-test med en rebus på Grünerløkka 9. desember (bare iPhone, protokollen delvis fulgt). Sju funn, se «Funn fra Oslo-testen» under
- [x] Oslo-testen er ført inn under SM-4 i [målingen av suksesskriteriene](docs/maalinger/suksesskriterier-2026-12-03.md)
- [x] ~~Story 7.1: følge testprotokollen i SENSOR.md for hånd~~ Droppet 14. desember: nettlesertestene dekker kjerneflyten i demo, og appen er prøvd i live (`deferred-work.md`)
- [x] Deltakerflyten i live, innlogging fra mobil og protokollen for live på telefoner er dekket av Oslo-testen uten problemer (meldt av Kevin 14. desember): fire geolåste poster og én åpen post, ingen opplåsing utenfor sonen, flytte en post fra Admin under turen, godkjenne og avvise innsendinger, innsending fra ulike enheter og bilder
- [x] Utløpt og brukt innloggingslenke: ingen problemer (meldt av Kevin 14. desember)
- [x] ~~Story 7.2: VoiceOver på iPhone gjennom deltakerflyten~~ Droppet 14. desember. SENSOR.md sier at appen ikke er prøvd med skjermleser (`deferred-work.md`)
- [x] Story 7.2, resten: mikroteksten og bruk på en ekte telefon mot den publiserte adressen er dekket av Oslo-testen
- [x] Felttest med GPS (SM-4). Den gikk bra og er ført inn under SM-4 (antall forsøk er ikke notert)
- [x] Sanntid ga ingen problemer i Oslo-testen

### Fase C: ekte KI og test med personer (ferdig)

- [x] Claude-nøkkelen er satt som Supabase-secret (3. desember): eget workspace hos Anthropic, 20 dollar i kreditt uten automatisk påfylling. `GENERATE_TRIP_MOCK` er fjernet, og `generate-trip` er lagt ut på nytt
- [x] Det ekte kallet og en stor bestilling er prøvd (3. desember kl. 21:07): Bergen, 3 dager, 24 deltakere, 6 lag og 12 poster. Utkastet var klart etter 23,1 s på første forsøk, og både `validateTrip` og tekstgrensene godkjente det. Observasjon til SM-6: 11 av 12 poster krever at laget er på stedet, selv om bestillingen ba om noen poster som er lette å nå
- [x] Logglinjen med `"mock":false` er sett: `outcome` var `ok` og `attempts` var 1 (Kevin)
- [ ] Måle hva et utkast koster: legge `response.usage` (tokens) inn i logglinjen, eller følge Usage i Anthropic Console. Anslag: 0,05–0,35 dollar per utkast
- [ ] Ikke ha `GENERATE_TRIP_MOCK=1` aktiv i `.env`: mock er av på serveren, så `npm run test:live` kaller da Claude og koster penger
- [x] Test med personer: gjort uten problemer (meldt av Kevin 14. desember)
- [x] Resultatene er ført inn i [målingen av suksesskriteriene](docs/maalinger/suksesskriterier-2026-12-03.md): SM-1 og NFR9 er oppfylt, og SM-6 er 60 % (3 av 5), akkurat på grensen
- [ ] SM-2: telle opp linjene «generate-trip forsøk» fra testdagen i loggen i Supabase (andel på første forsøk og etter nytt forsøk)

Testen med personer kan gjøres før fase B, i live-modus på PC-en med telefonen over lokalnettet. Den trenger bare nøkkelen.

### Fase D: Story 6.1 (ferdig)

- [x] Spesifikasjonen for Story 6.1 er skrevet, gjennomgått av en reviewer (23 funn rettet) og godkjent av Kevin ([spec](implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md)). Den har egen grense på 30 forslag per bruker
- [x] Story 6.1 er bygget (Stian, 9. desember): feltet og «Nytt forslag» i postkortet, mock med faste forslag i demo, `regenerate-part` og egen grense på 30. Gjennomgangen ga 24 funn: 13 rettet, 2 utsatt og 9 avvist
- [x] Migrasjonen `202612090002_story_6_1_post_suggestions.sql` er lest og kjørt, og `regenerate-part` er lagt ut (Stian, 9. desember)
- [x] `regenerate.live.js`: 3 bestått, 2 hoppet over (grensetesten og mock-testen krever `GENERATE_TRIP_MOCK=1` i `.env`)
- [x] Gjennomgått og merget av Kevin 14. desember (PR 83). Merget mot `main` består alle tester og bygget
- [x] Prøvd for hånd av Kevin 14. desember i live-modus med ekte KI, også på 390 px og 1280 px. 6.1 er `done` i sprint-status
- [ ] Vurdere å oppdatere AD-12 i arkitekturen: der står «validateTrip på hele turen», men kontrollen gjelder bare posten (Kevins beslutning)

### Funn fra Oslo-testen 9. desember (Stian, PR 81 og 82)

Detaljene står i [Stians logg](.logs/stian-knoll-skole/988-2026-12-09-21-01-12-oslo-funn.md).

- [x] Funn 1: Ny tur forteller at en grundigere beskrivelse gir et bedre utkast, og utkastet sier at plasseringene kan være unøyaktige
- [x] Funn 2: arrangøren kan legge til og fjerne poster og programposter i Utkast, i demo og live
- [ ] Funn 3: tydeligere adminpanel. Utsatt (`deferred-work.md`)
- [x] Funn 4: «Del turen (QR-kode)» i Admin
- [x] Funn 5: avataren logget ut med én gang. Nå åpner den et kontovindu, og en anonym deltaker blir advart før utlogging. Unike deltakernavn per tur og «Fjern» i Admin hindrer dobbeltføringer. Migrasjonen `202612090001_deltaker_dubletter.sql` er kjørt
- [x] Funn 6: bildebevis under Laget, bare for eget lag
- [x] Funn 7: bildebeviset på en rebuspost åpnes i stort format
- [ ] Rydde de tre dobbeltføringene på «Rebus på Grünerløkka» med «Fjern» i Admin
- [x] Kontovinduet, QR-lenken og bildene er prøvd på iPhone i live og virker (meldt av Kevin 14. desember)

### Fase E: avslutning og levering (begge)

- [x] Retrospektiv for Epic 7 (14. desember, [retrospektiv](implementation-artifacts/epic-7-retro-2026-12-14.md)): accepted-with-open-items, med fire nye tiltak i sprint-status. Epic 6 ble lukket uten retrospektiv (PR #90)
- [x] README og SENSOR.md er gått gjennom mot appen og oppdatert med status og testtall 14. desember
- [x] Ren klon fra GitHub 14. desember (`3381984`): `npm test` 1097/1097, bygget OK, `npm run test:e2e` 84/84
- [ ] Øve på eksamensdemoen. Gruppen viser appen **live** ved sensuren, på to telefoner. To faner i demo er reserven, siden demo virker uten Supabase og Claude
- [ ] Før appen vises live: sjekk at Claude-kreditten holder (Usage i Anthropic Console, alle kan nå lage konto og bruke av de 20 dollarene), åpne appen eller Supabase-dashbordet dagen før så prosjektet ikke står på pause, og be om en innloggingslenke for å se at e-posten fra Gmail kommer fram
- [ ] Prøv delingssiden i live for hånd: «Vis destinasjon» i Admin, så «Del turen (QR-kode)». Siden skal si at deltakerne ser destinasjonen (PR 106)
- [x] Epic 7 er `done` (14. desember). 7.1 står i backlog, som 6.2 og 6.3 i Epic 6
- [ ] Holde live-versjonen i gang til **sensuren** er ferdig, ikke bare til eksamen, siden SENSOR.md anbefaler sensor å prøve den: Supabase-prosjektet må ikke settes på pause, og Claude-kreditten må ikke gå tom. Følg med på Usage i Anthropic Console
- [ ] Slette Claude-nøkkelen i Anthropic Console, eller la den utløpe, først etter sensuren
- [ ] Etter sensuren: stenge registreringen igjen ved å slå av «Allow new users to sign up» i Supabase. Appen viser da «Registrering av nye arrangører er stengt nå.», uten kodeendring (PR 97)

### CAPTCHA (Stian, gjort)

- [x] CAPTCHA (Turnstile) på innlogging og anonym innlogging er bygget og slått på (PR 65 og 66). Live-testene logger inn med admin-lenker, og 4 tester hoppes over når CAPTCHA stopper anonym innlogging
- [x] Ingen automatisk test av at tokenet går fra skjemaet til Supabase, men robotsjekken virket fra mobil i Oslo-testen (fase B)

### Når som helst (Kevin, uten å vente på noen)

- [x] Avklare om en anonym deltaker kan legge til e-post med `updateUser({ email })` og bli arrangør (retrospektiv Epic 2, funn 2). Lukket uten avklaring 14. desember: med åpen registrering (PR 97) kan alle uansett lage en arrangørkonto med e-post, så hullet gir ikke mer enn en vanlig konto. Blir registreringen stengt igjen, gjelder risikoen på nytt
- [x] Admin-fanene, `draftRows.js` og `draftSync.js` bruker `TEXT_LIMITS` (og `MAX_DESTINATION`) i stedet for innskrevne tall, og en test passer på det (retrospektiv Epic 2, funn 3)
- [ ] Avgjøre om halve utkast ved nettbrudd skal rettes med en RPC eller godtas (retrospektiv Epic 2, funn 6)
- [x] Protokoll for live på telefoner er skrevet ([live-telefon.md](docs/testprotokoller/live-telefon.md)), og README punkt 5 under 7.4 lenker dit (retrospektiv Epic 2, funn 1)
- [x] En feil hos Supabase (svar med 5xx, for eksempel feil i SMTP-oppsettet) viser ikke lenger «Fikk ikke kontakt. Sjekk nettet …», men «Innloggingen virker ikke akkurat nå. Prøv igjen om litt, og si fra til den som drifter appen hvis det fortsetter.» (`authErrorMessage` i `auth.js`)
- [ ] Følge med på en blank side eller en fane som ikke svarer i nettlesertestene (se «Kjente forbehold» i [e2e/README.md](e2e/README.md))

## Gjort 6.–14. desember

- Fase A ferdig: Stian har logget inn på Vercel-adressen, og grensen for e-post er 60 i timen (PR 79)
- Innloggingen sier fra om feil hos Supabase i stedet for å skylde på nettet (Kevin, PR 78)
- Live-test på Grünerløkka, og seks av sju funn er rettet (Stian, PR 81 og 82)
- SENSOR.md er oppdatert, og avgrensningen om Android er ført inn (Stian, PR 80)
- Story 6.1 er bygget, lagt ut og merget (Stian, gjennomgått av Kevin, PR 83)
- Åpen registrering: alle kan lage arrangørkonto i live, så sensor ikke må være invitert (Stian, PR 97)
- Delingssiden i live viser riktig destinasjonsstatus og har «Til Admin», og bilder med utløpt adresse gir en melding og hentes på nytt (startet av Kevin, fullført av Stian, PR 106)

## Gjort 3. desember

- Migrasjonene for grensen, sanntid og lagplassering er lest av Stian og kjørt, og anonym innlogging er slått på ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51))
- Målingen av sanntid i live-testene er rettet, og appen henter turen på nytt etter et brudd ([PR 54](https://github.com/IBE160-2026/G128-johansen-rena/pull/54))
- Beslutningene fra arbeidsmøtet er tatt og ført inn i PRD §8 ([agendaen](docs/notater/arbeidsmote-2026-12-03.md), PR 53 og 55). 2.1, 2.4 og 3.1 er `done`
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
- [Notat fra Stian, 29. november](docs/notater/til-kevin-2026-11-29.md)
- [Notat til Stian, 3. desember](docs/notater/til-stian-2026-12-03.md): status, stegene i Supabase og beslutningene vi må ta
- [Notat til Stian, 3. desember kveld](docs/notater/til-stian-2026-12-03-kveld.md): utlegging av generate-trip, logglinjen for SM-2 og daglig kjøring av purge-media
- [Agenda for arbeidsmøtet 3. desember](docs/notater/arbeidsmote-2026-12-03.md), med beslutningene
