# Gruppe G128

Gruppeprosjekt i **IBE160 Programmering med KI** ved Høgskolen i Molde, høsten 2026 (15 studiepoeng).

Repoet inneholder gruppens applikasjon og dokumentasjon av utvikling, testing og kvalitetssikring med KI.

> **Sensor:** Start i [SENSOR.md](SENSOR.md). Vi anbefaler å prøve appen live på <https://g128-johansen-rena.vercel.app>. SENSOR.md har en kort veiledning for live, hvordan appen kjøres lokalt uten nøkler i demomodus som reserve, testprotokollene, og hvor grunnlaget for vurderingen ligger.

## Status (14. desember 2026)

- **Fase:** Avslutning. Kjerneflyten virker i demomodus: lag og publiser en tur, spill den og følg opp underveis. Appen er lagt ut på Vercel i live-modus med Supabase, Claude og robotsjekk, og hele flyten er prøvd for hånd på iPhone i en rebus i Oslo 9. desember og i en test med tre personer 14. desember. Alle sju epics er lukket. Av Epic 6 er bare 6.1 laget, og i Epic 7 er 7.1 droppet. Se [sprint-status](implementation-artifacts/sprint-status.yaml).
- **Kjør lokalt uten nøkler:** `npm install && npm run dev`, og åpne adressen Vite viser (Node.js 22.12 eller nyere).
- **Tester:** `npm test`, `npm run build` og `npm run test:e2e` ([om nettlesertestene](e2e/README.md)). Suksesskriteriene er målt i demo, i testen med personer og i felttesten med GPS: [docs/maalinger/suksesskriterier-2026-12-03.md](docs/maalinger/suksesskriterier-2026-12-03.md).

## Hvor finner du hva

| Hva | Hvor |
|---|---|
| Veiledning for sensor og testprotokoll | [SENSOR.md](SENSOR.md) |
| Status og det som gjenstår | [TODO.md](TODO.md) og [sprint-status.yaml](implementation-artifacts/sprint-status.yaml) |
| Kursbeskrivelsen | [docs/kursbeskrivelse.md](docs/kursbeskrivelse.md) |
| Prosjektforslag, product brief og faglærers tilbakemelding | [Leveranser/](Leveranser/). [product-brief.md](Leveranser/product-brief.md) er den gjeldende briefen, og kopien i `planning-artifacts/briefs/` er arbeidskopien fra BMAD |
| PRD | [prd.md](planning-artifacts/prds/prd-G128-johansen-rena-2026-10-11/prd.md), med beslutningene fra arbeidsmøtet 3. desember i §8 |
| UX | [DESIGN.md](planning-artifacts/ux-designs/ux-G128-johansen-rena-2026-10-28/DESIGN.md) (utseende) og [EXPERIENCE.md](planning-artifacts/ux-designs/ux-G128-johansen-rena-2026-10-28/EXPERIENCE.md) (oppførsel) |
| Arkitektur | [ARCHITECTURE-SPINE.md](planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md) (beslutningene), [LOSNINGSBESKRIVELSE.md](planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/LOSNINGSBESKRIVELSE.md) og [technology.md](planning-artifacts/architecture/technology.md) |
| Epics og stories | [epics.md](planning-artifacts/epics.md) |
| Den opprinnelige planen (oktober) | [gjennomforingsplan.md](planning-artifacts/gjennomforingsplan.md) |
| Uavhengig QA av planene med en annen KI | [OpenAI_QA/](OpenAI_QA/), og oppfølgingen i [qa-oppfolging-2026-10-28.md](planning-artifacts/qa-oppfolging-2026-10-28.md) |
| Spesifikasjon, review og triage per story | `implementation-artifacts/spec-*.md` |
| Retrospektiver | `implementation-artifacts/epic-*-retro-*.md` (Epic 2, 3, 4, 5 og 7) |
| Utsatt arbeid og avgrensninger, med begrunnelse | [deferred-work.md](implementation-artifacts/deferred-work.md) |
| Testprotokoller | [docs/testprotokoller/](docs/testprotokoller/) |
| Målinger av suksesskriteriene, ytelse og tilgang | [docs/maalinger/](docs/maalinger/) |
| Oppsett av appen og Supabase | [docs/app-oppsett.md](docs/app-oppsett.md) og delene om live-modus under |
| Arbeidsnotater og arbeidsmøtet 3. desember | [docs/notater/](docs/notater/) |
| Sesjonslogger fra arbeidet med KI | `.logs/<person>/`, med åpne punkter i `issues.md` |
| Regler for KI-agentene | [AGENTS.md](AGENTS.md), [CLAUDE.md](CLAUDE.md) og `.claude/skills/` |
| Kode og tester | `src/`, `supabase/` (migrasjoner og Edge Functions), `tests/` og `e2e/` |

## Live-modus med Supabase (Story 2.1)

Live-modus slås på med `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` i `.env` (se `.env.example`). Bruk utviklingsprosjektet `tripbuilder-ai`, aldri «CharterFeber AI».

1. **Supabase-prosjekt:** Under Authentication slår du på e-post (magisk lenke). Anonym innlogging trengs for deltakerne og for én av RLS-sjekkene.
2. **Redirect-URL:** Legg `http://localhost:5173/**` (og Vercel-adressen + `/**`) til under Authentication → URL Configuration. Lenken fra innloggingen sender arrangøren til `/mine-turer`, og lenken fra innloggingen inne i en tur sender tilbake til `/t/<slug>`.
3. **Migrasjoner:** `npx supabase link --project-ref <ref>` og deretter `npx supabase db push`. Seed (`supabase/seed.sql`) er bare for lokal bruk og kjøres ikke mot prosjektet.
4. **RLS-test:** Sett `SUPABASE_SECRET_KEY` i `.env` (uten `VITE_`-prefiks) og kjør `npm run test:live`. Testen lager to arrangører med hver sin tur, sjekker at B ikke kan lese, endre eller slette turen til A, og at en anonym bruker ikke kan lage en tur. Den sletter testbrukerne og turene etterpå. Uten nøklene hoppes den over.

Flyten i live: Start → «Lag en tur» → «Send lenke» → Mine turer (turene der du er arrangør) → «Logg ut». En tur lages med `status = 'draft'`, og arrangørraden i `trip_members` lages av en trigger i databasen.

## Generering med Claude i live-modus (Story 2.4)

I live-modus lager «Ny tur» på Mine turer et utkast med Claude (`claude-sonnet-5-5`) i Edge Function `generate-trip`. Funksjonen sjekker at kallet kommer fra en innlogget e-postbruker (ikke anonym), validerer svaret med `validateTrip` og gjør ett nytt forsøk med feilene i prompten. Den skriver ingenting. Klienten lagrer utkastet som en tur med `status = 'draft'` (tur, programposter, poster og lag) og sender arrangøren til Mine turer, der turen står som «Utkast». Feiler lagringen, slettes turen igjen, og beskrivelsen beholdes.

1. **Migrasjon:** `npx supabase db push` (kjører `202611290003_story_2_4_draft_delete.sql`, som lar arrangøren slette sin egen tur mens den er et utkast).
2. **Utlegging:** `npm run sync:edge` (kopierer de rene filene til `supabase/functions/_shared/`) og deretter `npx supabase functions deploy generate-trip`. `verify_jwt` er slått av i `supabase/config.toml`, fordi funksjonen sjekker innloggingen selv.
3. **Nøkkel:** Legg inn en ekte nøkkel først når grensen under er på plass i Supabase: `npx supabase secrets set ANTHROPIC_API_KEY=<nøkkelen>`. Nøkkelen settes bare som Supabase-secret, har aldri `VITE_`-prefiks og står aldri i repoet eller i `.env.example`. `grep -rI "ANTHROPIC" dist/` skal ikke gi treff.
4. **Uten nøkkel:** `npx supabase secrets set GENERATE_TRIP_MOCK=1` får funksjonen til å bruke mock-agenten (prøveturen) i stedet for Claude, med samme validering og svarform. Klienten kan ikke slå dette på. Uten nøkkel og uten mock svarer funksjonen `AI_NOT_CONFIGURED`. Fjern det med `npx supabase secrets unset GENERATE_TRIP_MOCK`.
5. **Live-test:** `npm run test:live` kjører også `tests/live/generate.live.js` (avviser kall uten innlogging og fra anonym bruker, lagrer et utkast og rydder opp etter en feilet innsetting). Sett `GENERATE_TRIP_MOCK=1` i `.env` lokalt når secret-en er satt, så kjøres også mock-genereringen.

Destinasjonen kan være høyst 200 tegn og beskrivelsen høyst 4000, regnet av teksten slik den sendes. Prompten har tekstgrensene for utkastet (turnavn 2–120, beskrivelse og velkomstbeskjed 500, titler 120, beskrivelser av programposter og poster 1000, lagnavn 80, fra `TEXT_LIMITS` i `validate.js`), og `draftTextIssues` kontrollerer dem sammen med `validateTrip`. En for lang tekst gir det nye forsøket med feilen, og er den fortsatt for lang, svarer funksjonen `VALIDATION_FAILED` (teksten kuttes ikke).

**Hemmelig destinasjon:** Destinasjonen er skjult for deltakerne til arrangøren trykker «Vis destinasjon», så prompten sier at turnavnet, beskrivelsen, velkomstbeskjeden, programmet (tittel og beskrivelse) og lagnavnene ikke skal nevne destinasjonen, landet, bydeler, landemerker eller lokale ord som røper den. Postene kan nevne stedene, fordi de er skjult for deltakerne. `destinationLeakIssues` i `validate.js` kontrollerer de samme tekstene mot destinasjonen slik arrangøren skrev den i Ny tur: hele ord, uten forskjell på store og små bokstaver, og hvert ledd for seg («Praha, Tsjekkia» og «Praha og Wien» gir to ledd; skilletegn er `,` `;` `/` `&`, parenteser, tankestrek med mellomrom og ordet «og»). Et treff gir det nye forsøket med feilen, og er det fortsatt treff, svarer funksjonen `VALIDATION_FAILED` (teksten skrives ikke om). Kontrollen fanger ikke andre navneformer («Prague»), bøyde former («Prahas»), aksentvarianter («Malaga» for «Málaga») eller landemerker. Dem tar bare prompten. Mock-agenten kaller turen «Blåtur», og det er også reservenavnet (og slugen) når navnet mangler. I Utkast vises de samme treffene som et varsel når destinasjonen er skjult. Varselet teller ikke i «N ting må rettes» og sperrer ikke Publiser.

**Logg for SM-2:** Funksjonen skriver én linje per kall som når KI-en: `generate-trip forsøk {"outcome":"ok"|"validation_failed"|"ai_error","attempts":1|2,"code"?:…,"mock":true|false}`, uten tekst fra turen og uten bruker-id. Les den i Supabase under Edge Functions → generate-trip → Logs. SM-2 regnes slik: N er alle linjer med `"mock":false`, også `ai_error` og `validation_failed`, og `ai_error` noteres i tillegg for seg. Første forsøk = linjer med `ok` og `attempts: 1` delt på N. Etter nytt forsøk = alle linjer med `ok` delt på N, målet er minst 80 %. Se [testpersoner.md](docs/testprotokoller/testpersoner.md). Etter en endring i reglene må funksjonen legges ut på nytt (steg 2) før den gjelder i Supabase.

**Grense per bruker:** Hver bruker kan be om høyst 10 utkast, foreløpig totalt og uten nullstilling. Funksjonen tar en plass rett før den kaller KI-en (`claim_ai_generation`, migrasjon `202612030001_ai_generation_limit.sql`, endret i `202612090002` så forslag til poster fra Story 6.1 har en egen grense på 30). Alle forespørsler som når KI-en, teller, også de som mislykkes etterpå og dem med mock. Ugyldige skjemaer, manglende oppsett og ny lagring av et utkast som alt er laget, teller ikke. Å slette et utkast gir ikke plassen tilbake.

**Rekkefølge ved utlegging:** Kjør `npx supabase db push` **før** funksjonen legges ut. Uten migrasjonen kan funksjonen ikke sjekke grensen, og da lager den ingen utkast.

En administrator kan nullstille utkastene for én bruker i SQL Editor: `delete from private.ai_generations where user_id = '<bruker-id>' and kind = 'draft';` (uten `and kind = …` nullstilles også forslagene fra Story 6.1). Grensen gjelder per konto. Fra 14. desember 2026 er registreringen åpen (Supabase-steg 5 under Live-oppsett og deploy), så hver nye adresse gir 10 nye utkast. Kostnaden holdes nede av robotsjekken ved hver bestilling av innloggingslenke, av at hver adresse må åpne lenken i sin egen e-post, og av at Claude-nøkkelen har 20 dollar forhåndsbetalt uten automatisk påfylling. Brukes kreditten opp, stopper utkast og forslag fra Claude for alle til gruppen fyller på. Før en ekte nøkkel legges inn, bør det settes en kostnadsgrense hos Anthropic.

**Se også:** Publisering i live (Story 2.7) og å bli med (Story 3.1) under. Genereringen kjører som ett kall mens siden er åpen, uten jobbstatus i bakgrunnen.

## Redigering av utkast i live-modus (Story 2.5)

«Åpne» på et utkast i Mine turer går til `/utkast/<slug>`, der utkastet hentes fra databasen og redigeres med de samme fanene som i demo (Turen, Program, Poster, Lag, Poeng og Tema). Publiserte turer åpnes som før på `/t/<slug>`. Siden krever innlogget arrangør. Turen må ha `status = 'draft'` og brukeren må være arrangør, ellers vises «Fant ikke utkastet.».

Endringer lagres uten lagre-knapp: etter en kort pause sendes bare radene som er endret (én `update` per rad med supabase-js, AD-17), og statusen viser «Lagrer …», «Lagret» eller en feil. Endringer databasen godtar, lagres selv om `validateTrip` har andre feil (for eksempel en post utenfor området), og feilene telles i «N ting må rettes før publisering». Verdier databasen eller appens tekstgrenser ville avvist (poeng utenfor 0–500, tom tittel eller beskrivelse på en post, radius under 1 eller ikke et helt tall, koordinater utenfor kartet, for lang tekst (beskrivelse og velkomstbeskjed har appens grense på 500 tegn) eller et lagnavn et annet lag har nøyaktig likt) vises med «Ikke lagret» ved feltet og sendes ikke før de er rettet. RLS sørger for at bare turens arrangør kan lese og skrive. Ingen ny migrasjon.

**Legge til og fjerne (funn 2 fra Oslo-testen):** I fanene Program og Poster kan arrangøren legge til en programpost eller post nederst i lista («Legg til programpost», «Legg til post») og fjerne en med «Fjern» (etter bekreftelse). Det virker i demo og live. En ny post får 10 poeng, radius 50 m, ingen stedskrav og plass i midten av turens område. En ny programpost får kl. 12:00 og første dato uten program. I live sorteres programmet etter dato og klokkeslett neste gang utkastet lastes, så en ny programpost står ikke nødvendigvis nederst etter ny lasting. Når en post fjernes, får de andre nye nummer 1..n. I live sendes en ny rad som insert (upsert på id, så «Prøv igjen» ikke gir feil) først når tittel og beskrivelse er fylt ut. Til da står den som «Ikke lagret», og Publiser er sperret. En fjernet rad sendes som delete, og en rad som fjernes før den er lagret, sendes aldri. Grensen er 100 poster og 100 programposter. Rekkefølgen kan ikke endres, og lag kan ikke legges til eller fjernes her. Ingen ny migrasjon (RLS ga allerede arrangøren insert og delete).

`npm run test:live` kjører også `tests/live/draftEdit.live.js` (arrangøren henter og endrer sitt utkast, legger til og fjerner poster og programposter, en annen arrangør får ingen rad og kan ikke endre, sette inn eller slette, og en publisert tur hentes ikke som utkast).

**Utsatt:** Redigering fra to enheter samtidig (AD-16, Realtime): siste lagring vinner, og den andre enheten ser endringen først etter omlasting. Lag legges ikke til eller slettes i utkastet, og poster kan ikke flyttes.

## Nytt KI-forslag for én post (Story 6.1)

Hver post i fanen Poster i Utkast har et felt for en instruksjon og knappen «Nytt forslag» (3–300 tegn etter trimming, ellers er knappen deaktivert med en melding ved feltet). Forslaget vises under posten på mobil og ved siden av fra 1024 px, med alle feltene, merket «Endret» der de er endret, og «Flyttet N m» når plasseringen er endret. Det er ingen ekstra markør på kartet. «Bruk» bytter ut bare posten med samme `id` (`applyPostSuggestion` i `draftEdit.js`, gjennom samme `update` som annen redigering): demo lagrer i nettleseren, og live lagrer bare den ene `checkpoints`-raden. «Behold gammel» forkaster forslaget. Forslaget kontrolleres for bare denne posten (`validateTrip` og `draftTextIssues`, pluss oppgave og radius i hele meter som databasen krever), så feil andre steder i utkastet stopper det ikke. «Bruk» er deaktivert når forslaget er ugyldig, når posten er endret siden forslaget ble bedt om («Posten er endret siden du ba om forslaget. Be om et nytt.»), eller når posten er slettet («Posten finnes ikke lenger.»). Instruksjonen lagres ikke. Forslag finnes bare for utkast, ikke for publiserte turer, dager eller programposter (6.2 og 6.3 er utsatt).

- **Demo:** Mock-agenten har 2–3 faste forslag per post i prøveturen (`buildMockPost` i `mockAgent.js`), og neste klikk gir neste forslag. Ingen grense og ingen nøkler.
- **Live:** Edge Function `regenerate-part` (Claude, `max_tokens` 2000, skjemaet `POST_SCHEMA` i `aiRegenerate.js`). Rekkefølgen er innlogging (e-postbruker, ikke anonym), kontroll av forespørselen, eierskap (turen er et utkast, brukeren er arrangør, og posten hører til turen i databasen, ellers `NOT_FOUND`), nøkkel eller mock (`GENERATE_TRIP_MOCK=1`, samme secret som `generate-trip`), grensen og til slutt KI-en. Mock i live velger forslaget ut fra teksten i instruksjonen, så samme instruksjon gir samme forslag. Bare demo går videre til neste forslag ved hvert klikk. Ett nytt forsøk med feilene ved ugyldig svar. Funksjonen skriver ingenting til turtabellene og logger én linje per kall: `regenerate-part forsøk {"kind":"post","outcome":…,"attempts":1|2,"code"?:…,"mock":…}`.
- **Grense:** 30 forslag per bruker, i tillegg til de 10 utkastene (`claim_ai_generation('post')`, migrasjon `202612090002_story_6_1_post_suggestions.sql`). Avvisninger før grensen (innlogging, ugyldig forespørsel, `NOT_FOUND`, manglende oppsett) bruker ingen plass. En administrator nullstiller én bruker per type i SQL Editor: `delete from private.ai_generations where user_id = '<bruker-id>' and kind = 'post';` (forslag) eller `… and kind = 'draft';` (utkast).

**Utlegging, i denne rekkefølgen:**

1. Stian leser `supabase/migrations/202612090002_story_6_1_post_suggestions.sql`. Den legger kolonnen `kind` til `private.ai_generations`, sletter `claim_ai_generation()` og lager `claim_ai_generation(p_kind text default 'draft')`, så `generate-trip` virker uendret.
2. `npx supabase db push`.
3. `npm run sync:edge` (kopierer også `aiRegenerate.js` og `draftEdit.js` til `_shared/`) og `npx supabase functions deploy regenerate-part`. `verify_jwt` er slått av i `supabase/config.toml`, fordi funksjonen sjekker innloggingen selv. `generate-trip` trenger ikke legges ut på nytt, men kan legges ut med de nye kopiene.
4. `npm run test:live` kjører `tests/live/regenerate.live.js` (uten innlogging, for kort instruksjon, annen arrangør, publisert tur og ukjent post avvises uten at en plass er brukt, og et gyldig forslag med mock når `GENERATE_TRIP_MOCK=1` står i `.env`). Testen hoppes over til funksjonen er lagt ut (404).

## Publisering i live-modus (Story 2.7)

Publiser på `/utkast/<slug>` er aktiv når utkastet er uten feil og alle endringer er lagret (ingen felt med «Ikke lagret», og ingen lagring som venter, pågår eller har feilet). Arrangøren bekrefter, og RPC-en `publish_trip` lager en turkode på 6 tegn i databasen, lagrer bcrypt-hashen i `private.trip_access` og setter `status = 'published'`. Deretter vises delingssiden `/del/<slug>` med turkode, lenke (`/t/<slug>?kode=…`) og QR-kode, som i demo. Mine turer viser «Del» på publiserte turer. Destinasjonen er fortsatt hemmelig til arrangøren trykker «Vis destinasjon» i Admin.

1. **Migrasjon:** `supabase/migrations/202612020001_story_2_7_publish.sql` skal leses av et menneske før den kjøres med `npx supabase db push`. Den legger til `publish_trip`, `get_join_code`, kolonnen `private.trip_access.code` og en trigger på `trips`: en publisert tur kan ikke settes tilbake til utkast (og kan derfor ikke slettes), og et utkast kan bare publiseres med `publish_trip`.
2. **Avvik fra arkitekturen:** Turkoden lagres også i klartekst (`private.trip_access.code`) ved siden av hashen, så delingssiden kan vise den igjen (beslutning 2026-12-02). Tabellen kan ikke leses av klienten; bare turens arrangør får koden via `get_join_code`.
3. **Live-test:** `npm run test:live` kjører også `tests/live/publish.live.js` (en annen arrangør får `NOT_FOUND`, direkte oppdatering av status avvises begge veier, en ny tur kan ikke settes inn som publisert (migrasjon `202612020002`), ny publisering gir `ALREADY_PUBLISHED`, en publisert tur kan ikke slettes, og en anonym bruker blir med med riktig kode, men ikke med feil kode). `draftEdit.live.js` og `generate.live.js` publiserer nå med `publish_trip`, så de krever også migrasjonen.

**Utsatt:** Avpublisering, sletting av publiserte turer og ny turkode. Å bli med står under Story 3.1. Ingen grense på antall forsøk med feil kode. Slugen står i lenken og hjelper ikke mot gjetting. Bare bcrypt gjør hvert forsøk tregt, og hvert forsøk koster serveren én bcrypt-runde. Et utkast som er halvt lagret når nettet faller ut under generering, ryddes ikke (eget punkt i TODO).

**Slette en publisert tur:** Appen kan ikke det. En administrator gjør det i SQL Editor etter [docs/slette-publisert-tur.md](docs/slette-publisert-tur.md) (beslutning i arbeidsmøtet 3. desember).

## Bli med og sanntid i live-modus (Story 3.1, 4.3 og 5.4)

Deltakeren åpner lenken `/t/<slug>?kode=…`, skriver navnet sitt og trykker «Bli med på turen». Appen lager en anonym sesjon og kaller `join_trip` (`src/lib/joinTrip.js`). Koden skrives om til store bokstaver uten mellomrom før den sendes, og feil vises på norsk: feil kode og en tur som ikke er publisert gir begge «Fant ikke turen. Sjekk koden og prøv igjen.», med vilje, så svaret ikke røper at turen finnes.

1. **Migrasjoner:** `202612030003_story_3_1_lagplassering.sql` endrer `join_trip`, så en ny deltaker havner på laget med færrest medlemmer (likt antall: `team-1` først). En som alt er med, beholder rolle og lag. `202612030002_sanntid.sql` legger tabellene appen lytter på inn i publikasjonen `supabase_realtime`. Uten den kommer ingen endringer i sanntid. Begge skal leses av et menneske før `npx supabase db push`.
2. **Supabase:** Anonym innlogging må være slått på (Authentication → Sign In / Providers).
3. **Før Supabase:** `npm install --no-save @electric-sql/pglite` og `node scripts/test-migrasjoner.mjs` kjører alle migrasjonene på en tom Postgres i minnet og prøver lagplasseringen og publikasjonen. Supabase-delene er stubber, så dette erstatter ikke live-testen.
4. **Live-test:** `npm run test:live` kjører også `tests/live/join.live.js`: tre deltakere blir med (e-postbrukere fra admin-API-et, så testen virker med CAPTCHA på, se under) med små bokstaver i koden og fordeles på lagene, en som blir med på nytt beholder laget, deltakeren får endret beskjed og lagflytting innen 5 sekunder (SM-5), og en som er tatt ut av turen får ingen hendelser.
5. **Innsendinger og bilder:** `tests/live/submissions.live.js` prøver tilgangsreglene med to turer: innsending for eget lag (og seks varianter som skal avvises), lagring av bilder og hvem som kan åpne dem, at bare arrangøren avgjør og bare status og begrunnelse kan endres, at en avgjort innsending ikke kan skrives om, at godkjenningen når deltakeren innen 5 sekunder, at `team_scores` gir samme poeng som appen, deaktiverte poster, lagflytting og sletting i galleriet. Det samme scenarioet, uten lagrings-API-et og sanntid, kjøres lokalt av `scripts/test-migrasjoner.mjs`.

En deltaker kan ikke sende inn før arrangøren har trykket «Vis destinasjon», fordi postene er skjult til da. Appen holder Rebus lukket til samme tidspunkt.

Endringer som skjer før kanalen lytter, eller mens en telefon er uten nett, kommer aldri som hendelser. Appen henter derfor turen på nytt hver gang Supabase bekrefter at kanalen lytter, også etter et brudd (`src/lib/liveChannel.js`).

**Kjent begrensning:** Supabase kan ikke filtrere slettinger på `trip_id` når tabellen har RLS, så en slettet programpost eller et slettet bilde vises hos de andre først ved neste endring eller ny lasting.

## Utlogging for deltakere

Avataren øverst til høyre og «Logg ut» i sidemenyen åpner et kontovindu, og utloggingen skjer først der. En anonym deltaker får vite at hen ikke kan komme tilbake som seg selv, og må trykke «Logg ut likevel» (funn 5 fra Oslo-testen 9. desember).

**Kjent begrensning:** Logger en deltaker inn som arrangør i samme nettleser, byttes også den anonyme økten ut, og deltakeren kan ikke komme tilbake som seg selv. Kontovinduet advarer bare ved utlogging, ikke ved innlogging som arrangør.

### Ingen dobbeltføringer: unike navn per tur og «Fjern» i Admin

En deltaker som mistet innloggingen, ble en ny deltaker neste gang (Oslo-turen fikk tre «Kevin»). Nå avviser `join_trip` et navn som en annen deltaker på turen alt har, og arrangøren kan fjerne deltakere.

1. **Migrasjon før utlegging:** `supabase/migrations/202612090001_deltaker_dubletter.sql` skal leses av et menneske og kjøres med `npx supabase db push` før koden legges ut. Uten den finnes verken navnesjekken eller sletteregelen, og «Fjern» i Admin feiler. Legg ut frontenden rett etter push: den gamle klienten kjenner ikke «Navnet er i bruk.» og viser i stedet «Noe gikk galt da du skulle bli med. Prøv igjen.».
2. **Navnet:** Navn sammenlignes uavhengig av store og små bokstaver (også Æ, Ø og Å), uten blanke tegn i endene og med indre blanke tegn slått sammen til ett mellomrom (også tabulator og U+00A0). Usynlige tegn (for eksempel nullbredde mellomrom) fjernes, og bokstaver med full bredde regnes som vanlige bokstaver. Arrangørens navn teller ikke. Den som blir med på nytt med samme navn, godtas alltid, så dubletter fra før blir stående til arrangøren fjerner dem. Er navnet tatt, står det ved navnefeltet: «Det er allerede en deltaker som heter dette på turen. Er det deg, og har du byttet telefon eller logget ut? Be arrangøren fjerne den gamle, så kan du bli med med samme navn. …». En økt kobles aldri til en gammel deltaker på navn.
3. **Fjern i Admin → Lag:** Hver rad viser når deltakeren ble med og hvor mange innsendinger hen har, for eksempel «ble med kl. 14.02 · 2 innsendinger» (demo har ikke tidspunktet). «Fjern» spør først. Laget beholder poeng og innsendinger, og bildene blir liggende med «Tidligere deltaker» i galleriet. Arrangørrader har ingen knapp, og RLS (`members_delete`) lar bare turens arrangør slette rader med `role = 'participant'`. Klienten kan nå bare endre `team_id` i `trip_members`. Den fjernede kan bli med igjen med turkoden og havner da på laget med færrest medlemmer.
4. **Tester:** `scripts/test-migrasjoner.mjs` og `tests/live/members.live.js` (kjøres med `npm run test:live` etter `db push`) prøver navnesjekken, sletteregelen og at poeng, innsendinger og bilder står.

**Kjent begrensning:** Fjerning vises ikke i sanntid (Supabase sender ikke slettinger på tabeller med RLS filtrert på tur). Den fjernede ser siden for å bli med ved neste fokus eller ny lasting, og de andre ser endringen ved neste endring eller lasting.

## Personvern for bilder (arbeidsmøtet 3. desember)

Bilder av deltakere er personopplysninger (PRD §8 punkt 6). Gruppen har besluttet samtykketekst når man blir med, og at bildene slettes automatisk 30 dager etter turen.

- **Samtykke:** Skjemaet der en deltaker blir med (demo: «Velg deltaker», live: navn og kode) viser teksten «Bilder du laster opp, kan ses av alle på turen. De slettes automatisk 30 dager etter turen, og du kan slette dine egne bilder når som helst under Bilder.» Knappen for å bli med er deaktivert til «Jeg har lest dette og samtykker» er krysset av. Samtykket lagres ikke. Arrangørens innlogging har ikke samtykket.
- **Regelen:** Bildene slettes fra og med turens `end_date` + 30 dager, regnet i dato for Europe/Oslo. Både galleribilder (`photos`) og bildebevis på innsendinger (`submissions.storage_path`) slettes. Innsendingen beholdes med status, så poengene står (AD-5). Regelen og tekstene ligger i den rene modulen `src/lib/mediaRetention.js`, som demo, galleriet og Edge Function bruker. Galleriet viser datoen bildene slettes, og Admin viser «Bildebevis mangler eller er slettet etter 30 dager.» på en innsending uten bilde.
- **Fjernede deltakere:** Bildene til en deltaker arrangøren har fjernet (Admin → Lag), blir liggende med «Tidligere deltaker» til de slettes automatisk 30 dager etter turen. Arrangøren kan slette dem før det i galleriet.
- **Demo:** Bildene på en tur som er utløpt, fjernes når turen lastes (`loadDemo`). Prøveturen starter alltid i går, så der slettes aldri noe.
- **Live:** Edge Function `supabase/functions/purge-media` (logikken ligger i den rene modulen `src/lib/purgeMedia.js`, testet med en falsk klient i `tests/purgeMedia.test.js`) finner publiserte turer med `end_date` til og med i dag − 30 dager, sletter filene i `trip-media` med Storage-API-et (`remove`, i bolker på 100) og fjerner deretter bilderadene og nullstiller `storage_path` på innsendingene. En rad endres bare når filen er slettet, så en ny kjøring tar det som feilet. Svaret er `{ ok: true, data: { trips, files_removed, photos_deleted, submissions_cleared, failed } }`. Funksjonen kan bare kalles med headeren `x-purge-token` lik secret-en `PURGE_MEDIA_TOKEN` (sammenlignet i konstant tid), ellers gir den 401. Den bruker service-rollen bare på serveren.

**Oppsett i Supabase (Stian).** Ingen migrasjon trengs, og nøkkelen skal aldri stå i repoet.

1. Lag en lang tilfeldig nøkkel, for eksempel med `openssl rand -hex 32`, og sett den som secret: `npx supabase secrets set PURGE_MEDIA_TOKEN=<nøkkelen>`.
2. Legg ut funksjonen: `npm run sync:edge` og så `npx supabase functions deploy purge-media`. `supabase/config.toml` slår av JWT-sjekken for funksjonen (den sjekker nøkkelen selv, som `generate-trip`).
3. Daglig kjøring: slå på integrasjonene **Cron** og **Vault** i Supabase (Integrations) og utvidelsen `pg_net` (Database → Extensions). Legg nøkkelen i Vault under navnet `purge_media_token` (Vault → Add new secret), og lag en Cron-jobb (Integrations → Cron → Create job) som kjører hver natt, for eksempel `0 3 * * *` (03:00 UTC), med denne SQL-en (bytt ut `<prosjekt-ref>`):

   ```sql
   select net.http_post(
     url := 'https://<prosjekt-ref>.supabase.co/functions/v1/purge-media',
     headers := jsonb_build_object(
       'Content-Type', 'application/json',
       'x-purge-token', (select decrypted_secret from vault.decrypted_secrets where name = 'purge_media_token')
     ),
     body := '{}'::jsonb,
     timeout_milliseconds := 60000
   );
   ```

   Jobben legges ikke i en migrasjon, fordi den trenger nøkkelen. Resultatet av hver kjøring står i loggen til funksjonen (Edge Functions → purge-media → Logs).
4. **Live-test:** Sett samme nøkkel som `PURGE_MEDIA_TOKEN=` i `.env` og kjør `npm run test:live`. `tests/live/purge.live.js` lager en tur som sluttet for 40 dager siden og en som sluttet i går, begge med bilde og innsending, og sjekker at feil nøkkel gir 401, at første kall sletter filene og radene på den gamle turen (innsendingen står med status), at den nye turen er urørt, og at andre kall ikke endrer testens filer og rader. Den hoppes over uten nøkkelen eller når funksjonen ikke er lagt ut. NB: Funksjonen rydder alle utløpte turer i prosjektet, ikke bare testens.

**Avgrensning:** Turer, medlemmer og innsendingsrader slettes aldri. Bilder på utkast (som ikke er publisert) slettes ikke. Et bilde som er hentet ned før slettingen, kan ikke kalles tilbake, og en signert URL som allerede er delt, virker til den utløper.

## Live-oppsett og deploy (Story 7.4)

Frontenden legges ut på Vercel som statisk Vite-build i live-modus. Modus avgjøres bare av `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` (`src/lib/supabase.js`). Det finnes ingen `VITE_APP_MODE`. Stegene gjøres for hånd av et gruppemedlem, i denne rekkefølgen. Vercel-adressen deles ikke utenfor gruppen før CAPTCHA er på anonym innlogging (se «CAPTCHA (Turnstile) på innlogging i live»).

**Supabase** (prosjektet `tripbuilder-ai`):

1. **Migrasjoner:** `npx supabase link --project-ref <ref>` og `npx supabase db push`, som under Story 2.1 steg 3. Migrasjonene lager også den private bucketen `trip-media`.
2. **Funksjonene:** `npm run sync:edge` og `npx supabase functions deploy generate-trip`, som under Story 2.4 steg 2, og `npx supabase functions deploy regenerate-part` (Story 6.1). Kjør `db push` først.
3. **Secrets:** Inntil betaling og kostnadsgrense er avklart, kjører funksjonen med mock: `npx supabase secrets set GENERATE_TRIP_MOCK=1`. Når det er avklart, setter du kostnadsgrensen hos Anthropic, så `npx supabase secrets set ANTHROPIC_API_KEY=<nøkkelen>` og `npx supabase secrets unset GENERATE_TRIP_MOCK` (Story 2.4 steg 3–4). Nøkkelen settes aldri i Vercel.
4. **Site URL og redirect-URL:** Under Authentication → URL Configuration settes Site URL til Vercel-adressen (`https://<prosjekt>.vercel.app`), og `https://<prosjekt>.vercel.app/**` legges til under Redirect URLs ved siden av `http://localhost:5173/**` (Story 2.1 steg 2). Uten dette sender lenken i e-posten til feil adresse.
5. **Registrering på (fra 14. desember 2026):** Under Authentication → Sign In / Providers står «Allow new users to sign up» på, og appen lager en konto ved første innlogging (`shouldCreateUser: true`). Gruppen valgte dette for at sensor og andre skal kunne lage en tur i live uten invitasjon, siden kostnaden alt har et tak (se Grense per bruker). Story 7.4 hadde registreringen av, slik at bare inviterte arrangører kom inn. Skal det tilbake, slås innstillingen av. Da får en ukjent adresse meldingen «Registrering av nye arrangører er stengt nå. Spør gruppen som drifter appen.», og arrangører inviteres som i steg 7.
6. **Anonym innlogging på:** «Allow anonymous sign-ins» skal være på, fordi deltakerne blir med anonymt med turkode. Sjekk etter deploy at en deltaker fortsatt kan bli med (se under).
7. **Inviter arrangører (bare når registreringen er av):** Authentication → Users → «Invite user» med e-postadressen. Med åpen registrering trengs ingen invitasjon.

**Vercel** (prosjektet eies av Stians konto):

1. **Import:** «Add New → Project» og velg repoet. Vercel leser `vercel.json`: bygget er `npm run build && npm run check:dist`, utdata er `dist`, og alle adresser går til `index.html`.
2. **Miljøvariabler:** Legg inn `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` **bare for Production**. Preview-bygg (fra PR-er) får ingen nøkler og kjører i demo-modus, så en PR aldri skriver til den ekte databasen. `SUPABASE_SECRET_KEY` og `ANTHROPIC_API_KEY` legges aldri i Vercel.
3. **Deploy:** Deploy `main`. Noter adressen og gjør steg 4 under Supabase hvis den ikke var kjent.

**Sjekk:**

1. `npm run build && npm run check:dist` lokalt. `check:dist` (`scripts/check-dist.mjs`) feiler med fil og treff hvis `dist/` inneholder en hel `sb_secret_`-nøkkel, en Anthropic-nøkkel (`sk-ant-…`), en JWT med rollen `service_role`, teksten `service_role`, `SUPABASE_SECRET_KEY` eller `ANTHROPIC_API_KEY`, og da stopper Vercel-deployen.
2. `npm run test:live` mot `tripbuilder-ai`. Resultatet og koblingen til tilgangskravene står i [docs/maalinger/tilgangstest-live-2026-12-03.md](docs/maalinger/tilgangstest-live-2026-12-03.md).
3. Første innlogging: en ny adresse ber om lenke på `/logg-inn`, åpner lenken i e-posten, havner på Vercel-adressen og er logget inn med en ny konto.
4. På Vercel-adressen: en arrangør logger inn og kommer tilbake til adressen, en deltaker blir med anonymt fra mobil, og en preview-deploy viser demo.
5. Flyten i live gjøres for hånd etter [docs/testprotokoller/live-telefon.md](docs/testprotokoller/live-telefon.md), som er live-utgaven av testprotokollen i [SENSOR.md](SENSOR.md). Gruppen har ingen Android-telefon, så den er gjort med iPhone og PC (se «Kjente begrensninger» i SENSOR.md).

## CAPTCHA (Turnstile) på innlogging i live

Anonym innlogging er åpen for alle som har den publiserte nøkkelen, og et skript kan lage mange brukere. Derfor krever Supabase et Cloudflare Turnstile-token ved anonym innlogging og ved bestilling av innloggingslenke. Appen viser Turnstile i live-skjemaene (deltaker og arrangør på `/t/<slug>`, og `/logg-inn`) og sender `captchaToken` med i `signInAnonymously` og `signInWithOtp`. Knappen er deaktivert til Turnstile er løst, og widgeten nullstilles etter hvert kall, fordi et token bare kan brukes én gang. En deltaker som alt har en økt, trenger ikke token. Demo-modus viser aldri Turnstile.

- `VITE_TURNSTILE_SITE_KEY` er site key, og den er offentlig. Uten den vises ingen widget, og kallene går uten token, så lokal live-utvikling mot et prosjekt uten CAPTCHA virker som før.
- Den hemmelige Turnstile-nøkkelen settes **bare** i Supabase-dashbordet, aldri i repoet, Vercel eller `dist/`.
- Skriptet lastes fra `challenges.cloudflare.com` når skjemaet vises (`src/lib/turnstile.js`, `src/components/Turnstile.jsx`). Lastes det ikke, står knappen deaktivert med meldingen «Fikk ikke lastet robotsjekken. Sjekk nettet og last siden på nytt.». Avviser Supabase tokenet (`captcha_failed`), vises «Bekreft at du ikke er en robot, og prøv igjen.».

**Oppsett** (gjøres for hånd av Stian, i denne rekkefølgen):

1. **Kjør `updateUser`-testen først**, mens CAPTCHA er av: `node --test tests/live/anonEmail.live.js`. Den trenger anonym innlogging og hoppes over når CAPTCHA er på. Resultatet står under.
2. **Cloudflare:** Logg inn på dash.cloudflare.com → Turnstile → «Add widget». Navn `tripbuilder-ai`, vertsnavn: Vercel-adressen (`<prosjekt>.vercel.app`) og `localhost`. Modus «Managed» (usynlig for de fleste, viser en avkrysning bare ved mistanke). Noter site key og secret key.
3. **Supabase** (`tripbuilder-ai`): Authentication → Attack Protection → «Enable Captcha protection», velg «Turnstile by Cloudflare» og lim inn **secret key**. Lagre.
4. **Vercel:** Settings → Environment Variables → `VITE_TURNSTILE_SITE_KEY` = site key, **bare for Production** (som de to `VITE_SUPABASE_`-variablene). Deploy `main` på nytt, siden variabelen bakes inn ved bygging.
5. **Lokalt (valgfritt):** Kjører du appen lokalt mot `tripbuilder-ai` med CAPTCHA på, legger du den ekte site key i `VITE_TURNSTILE_SITE_KEY` i `.env` (`localhost` er alt tillatt i steg 2). Uten den avviser Supabase innloggingen. Cloudflares testnøkler gir bare narre-tokener, og dem avviser den ekte secret key i Supabase. De virker bare mot et prosjekt som har den tilhørende test-secret-en.

**Live-testene med CAPTCHA på:** Alle testbrukere (arrangører og deltakere) lages med `admin.createUser` og logges inn med `admin.generateLink({ type: 'magiclink' })` + `verifyOtp` (`tests/live/emailUser.js`). Det krever ikke CAPTCHA, og `join_trip` krever bare en innlogget bruker. Testene som må være anonyme (en anonym bruker kan ikke lage tur eller kalle `generate-trip`, og `updateUser`-testen), og testen av ukjent e-post (`signInWithOtp` uten token), hoppes over med en grunn som nevner CAPTCHA. Kjør `npm run test:live` både før og etter at CAPTCHA slås på.

**Sjekk etter oppsett:**

1. Et skript som kaller `signInAnonymously()` uten token, avvises av Supabase (`captcha_failed`).
2. På Vercel-adressen fra mobil: en deltaker blir med etter at Turnstile er løst, og en arrangør får lenke.

**Resultat av `updateUser`-testen** (anonym bruker kaller `updateUser({ email })`, risiko fra Story 7.4):

> **Uavklart** (kjørt 3. desember 2026 mot `tripbuilder-ai`, CAPTCHA av). Supabase avviste `updateUser({ email })` med `email_address_invalid`. Brukeren var fortsatt anonym, og `claim_ai_generation` ga ingen KI-plass. Men en vanlig e-postbruker får samme avvisning når den nye adressen er på `example.com`, så avvisningen kommer trolig av adressen og ikke av at brukeren er anonym. Testen kan derfor ikke si om hullet finnes. Det avgjøres bare med en ekte e-postadresse: logg inn som deltaker i et privat vindu, kall `updateUser({ email })` fra konsollen med en adresse du eier, åpne lenken og se om `generate-trip` godtar brukeren. Med CAPTCHA på kan ingen lage anonyme brukere uten å løse Turnstile, så risikoen blir mindre, men den er ikke borte.

## Utsatt arbeid og avgrensninger

Det som er bevisst utsatt eller ikke laget, med begrunnelse, står i [implementation-artifacts/deferred-work.md](implementation-artifacts/deferred-work.md). Oversikten over hva som er laget og ikke, og kjente begrensninger, står i del 4 av [SENSOR.md](SENSOR.md). Det viktigste:

- KI-en er simulert i demomodus. I live lager Claude utkastet og forslagene til poster.
- Live-modus er lagt ut på Vercel og prøvd for hånd på iPhone (Oslo-testen 9. desember og testen med personer 14. desember), i tillegg til live-testene mot Supabase.
- Av Epic 6 er bare 6.1 laget (nytt KI-forslag for én post i Utkast). 6.2 og 6.3 er utsatt. Story 7.1 (gruppen kjører protokollen i SENSOR.md for hånd) og gjennomgangen med skjermleser i 7.2 er droppet.
- Det er ikke avklart om en anonym deltaker kan bli arrangør med `updateUser({ email })` (se «CAPTCHA» over). Med åpen registrering har det liten betydning, fordi alle kan lage en arrangørkonto. Blir registreringen stengt igjen, gjelder risikoen på nytt.
- Sletting av bilder 30 dager etter turen kjører i live hver natt (`purge-media`, se «Personvern for bilder»).

## Medlemmer

- Stian Knoll Johansen
- Kevin Renå

## Kurset

Faglærers kursbeskrivelse står i [docs/kursbeskrivelse.md](docs/kursbeskrivelse.md).
