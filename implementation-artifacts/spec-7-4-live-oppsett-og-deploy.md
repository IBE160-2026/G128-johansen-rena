---
title: 'Story 7.4: Live-oppsett og deploy til Vercel'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: 'b7b6854a27f71a423a851420f6e4227fddc97b6c'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/implementation-artifacts/epic-7-context.md'
  - '{project-root}/docs/notater/arbeidsmote-2026-12-03.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Appen kjører bare lokalt. Live-modus virker mot `tripbuilder-ai` (live-testene 51/51), men det finnes ingen https-adresse. Uten den kan vi ikke vise appen live på telefoner på eksamen, gjøre felttest med GPS (SM-4) eller test med personer (SM-1). Alle med en e-postadresse kan dessuten lage en arrangørkonto og få 10 KI-utkast.

**Approach:** Frontenden legges ut på Vercel som statisk Vite-build i live-modus, med en README-oppskrift som kan følges fra start. Bare inviterte arrangører kan logge inn: appen lager ikke lenger nye brukere ved innlogging, og registrering slås av i Supabase. Produksjonsbygget sjekkes for hemmeligheter, og tilgangstesten med to arrangører og to turer dokumenteres.

## Boundaries & Constraints

**Always:**
- Beslutninger fra arbeidsmøtet 3. desember (PR #53): live på eksamen med demo som reserve, bare inviterte arrangører, CAPTCHA på anonym innlogging før adressen deles.
- Beslutninger (Stian, 2026-12-03): (1) Vercel-prosjektet eies av Stians konto, og Stian gjør importen og miljøvariablene etter README. (2) CAPTCHA tas i en egen story. Vercel-adressen deles ikke utenfor gruppen før CAPTCHA er på. (3) `generate-trip` kjører fortsatt med `GENERATE_TRIP_MOCK=1`. README sier hvordan den ekte nøkkelen legges inn når betaling og kostnadsgrense er avklart. (4) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens.
- Modus avgjøres av `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` (`src/lib/supabase.js`). `VITE_APP_MODE` finnes ikke. Story 7.4 i `epics.md` rettes.
- Vercel får bare `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY`, og bare for Production. Preview-bygg får ingen nøkler og blir demo, så en PR aldri skriver til den ekte databasen.
- `SUPABASE_SECRET_KEY` og `ANTHROPIC_API_KEY` havner aldri i Vercel, `dist/` eller repoet. Vercel-bygget feiler hvis `dist/` inneholder en hemmelighet.
- Deltakere blir fortsatt med anonymt med turkode. Invitasjonskravet gjelder bare arrangører.
- Supabase-innstillinger, Vercel-prosjektet og invitasjoner gjøres for hånd av et gruppemedlem etter README. Agenten endrer ingen innstillinger i dashbordene og deployer ikke.
- Demo-modus er uendret.

**Never:**
- Ingen nye migrasjoner eller Edge Functions.
- Ikke Epic 6, ikke egendefinert domene, ikke staging-miljø, ikke overvåking utover standardloggene.
- Ikke slå av anonym innlogging.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Invitert arrangør | E-post som finnes i Supabase | Lenke sendes, «Vi har sendt deg en innloggingslenke …» | N/A |
| Ikke invitert | Ukjent e-post, registrering av | Ingen bruker lages | «Denne e-postadressen har ikke fått invitasjon. Spør gruppen som drifter appen.» |
| E-post slått av | `email_provider_disabled` | Ingen lenke | Dagens melding om at innlogging med e-post ikke er slått på |
| Deltaker blir med | Anonym innlogging + riktig kode | Blir med og får lag, som før | Dagens feilmeldinger i `joinTrip.js` |
| Hemmelighet i bygget | `dist/` inneholder `sb_secret_`, `service_role`, `SUPABASE_SECRET_KEY` eller `ANTHROPIC_API_KEY` | `npm run check:dist` feiler med fil og treff | Vercel-deployen stopper |

</frozen-after-approval>

## Code Map

- `src/lib/api.js:30` -- `sendMagicLink` med `shouldCreateUser: true`. Brukes av `Login.jsx:32` og `TripContext.jsx:262` (innlogging inne i en tur).
- `src/lib/auth.js:22` -- `authErrorMessage`. `signup_disabled` gir i dag «ikke slått på»-meldingen. Supabase svarer `otp_disabled` / «Signups not allowed for otp» for ukjent e-post når registrering er av.
- `src/pages/Login.jsx:46` -- forklaringsteksten over e-postfeltet.
- `src/lib/joinTrip.js:53` -- anonym innlogging for deltakere. Endres ikke.
- `src/lib/supabase.js:7` -- `demoMode`. Gjenbrukes, endres ikke.
- `vercel.json` -- har bare SPA-omskrivingen. Behold den.
- `README.md:19-30` -- «Live-modus med Supabase (Story 2.1)» har punktene for redirect-URL og migrasjoner. Ny samlet seksjon viser til de eksisterende i stedet for å gjenta dem.
- `tests/live/rls.live.js`, `submissions.live.js`, `join.live.js` -- dekker tilgang med to arrangører og to turer. Sjekk om `team_scores` er dekket.
- `planning-artifacts/epics.md` (Story 7.4) -- `VITE_APP_MODE=live` rettes.
- `implementation-artifacts/sprint-status.yaml` -- `7-4-live-oppsett-og-deploy`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/api.js` -- `shouldCreateUser: false` -- bare inviterte arrangører får lenke.
- [x] `src/lib/auth.js` + `tests/auth.test.js` -- `otp_disabled`, `signup_disabled` og «signups not allowed» gir invitasjonsmeldingen. `email_provider_disabled` beholder dagens melding. Testene dekker matrisen.
- [x] `src/pages/Login.jsx` -- teksten blir «Bare inviterte arrangører kan logge inn. Vi sender deg en lenke på e-post, du trenger ikke passord.».
- [x] `scripts/check-dist.mjs` + `package.json` (`check:dist`) + `tests/checkDist.test.js` -- ren funksjon som finner hemmelighetsmønstrene i tekst, og et skript som går gjennom `dist/`. Testet med treff og uten treff.
- [x] `vercel.json` -- `buildCommand` blir `npm run build && npm run check:dist`, `outputDirectory` blir `dist`.
- [x] `tests/live/rls.live.js` -- hvis `team_scores` ikke er dekket: B leser ingen poeng fra turen til A.
- [x] `README.md` -- ny seksjon «Live-oppsett og deploy (Story 7.4)» med stegene i rekkefølge. Supabase: migrasjoner, `sync:edge` og deploy av funksjonen, secrets, Site URL og redirect-URL for Vercel-adressen, registrering av, anonym innlogging på, invitere arrangører. Vercel: import, de to `VITE_`-variablene bare for Production. Sjekk: `check:dist`, `test:live`, flyten fra 7.1 på to mobiler.
- [x] `docs/maalinger/tilgangstest-live-2026-12-03.md` -- resultatet av `npm run test:live` mot `tripbuilder-ai`, med AC-punktene (tabeller, `team_scores`, `join_trip`, innsendinger, Storage) koblet til testene.
- [x] `planning-artifacts/epics.md` -- rett `VITE_APP_MODE=live` til nøklene.

**Acceptance Criteria:**
- Gitt README-seksjonen, når et gruppemedlem følger den, så kjører appen på Vercel-adressen i live-modus, og magisk lenke sender tilbake til Vercel-adressen.
- Gitt registrering av i Supabase, når en deltaker blir med anonymt med riktig kode på Vercel-adressen, så virker det som før.
- Gitt to arrangører og to turer, når `npm run test:live` kjøres, så får ingen tilgang til den andre turen, og resultatet står i tilgangsdokumentet.
- Gitt en preview-deploy fra en PR, når den åpnes, så kjører den i demo-modus.

## Design Notes

Invitasjonsmeldingen røper at en adresse ikke er invitert. Det er greit for arrangører i en liten gruppe, og arrangøren trenger å vite at hen må spørre om invitasjon. For deltakere gjelder beslutning 6 (én melding) fortsatt.

Risiko: dokumentasjonen sier ikke sikkert om «Allow new users to sign up» av også stopper anonym innlogging. Den manuelle sjekken etter deploy prøver det. Stopper den, slås registrering på igjen, `shouldCreateUser: false` beholdes, og hullet noteres i deferred-work til CAPTCHA er på.

## Verification

**Commands:**
- `npm test` -- expected: alle grønne
- `npm run build && npm run check:dist` -- expected: lykkes, ingen treff
- `npm run test:e2e` -- expected: alle grønne, demo uendret
- `npm run test:live` -- expected: alle grønne mot `tripbuilder-ai`

**Manual checks (if no CLI):**
- På Vercel-adressen: invitert arrangør logger inn, ikke-invitert får invitasjonsmeldingen, deltaker blir med anonymt fra mobil, en preview-deploy viser demo.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase eller Vercel (`npm run test:live`, `db push`, deploy) og committer ikke. Hovedøkten kjører `test:live` og fyller inn tallene i tilgangsdokumentet etterpå. Skriv dokumentet med koblingen mellom AC-punktene og testene, og la resultatlinjen stå som «fylles inn etter kjøring».

- Implementert 2026-12-03. `check:dist` ser etter en hel `sb_secret_`-nøkkel (`sb_secret_` + minst 16 tegn), ikke bare prefikset: supabase-js har selv teksten `sb_secret_` i bygget (prefikssjekk), så et rent bygg feilet. De tre andre mønstrene er rene teksttreff.
- `team_scores` var alt dekket i `submissions.live.js`, så `rls.live.js` fikk ingen `team_scores`-test. Hovedøkten la i stedet til en live-test i `rls.live.js` for ukjent e-post: Supabase svarer `otp_disabled`, appen viser invitasjonsmeldingen, og ingen bruker lages. Den består mot `tripbuilder-ai`.
- Matrisen: «Invitert arrangør» dekkes av den manuelle sjekken etter deploy (en ekte e-post sendes). De andre radene dekkes av `tests/auth.test.js`, `tests/checkDist.test.js` og live-testene.
- `npm test` 942/942, `npm run build && npm run check:dist` uten treff. Første `test:live` stoppet på Supabase sin grense for anonym innlogging (30 i timen per IP) etter mange kjøringer samme dag. Ny kjøring fra en annen IP-adresse kl. 18:35 ga 52 av 52, med «Allow new users to sign up» slått av i `tripbuilder-ai`. Anonym innlogging virker altså med registrering av, så risikoen i Design Notes er avklart, og reserveløsningen i README steg 6 trengs ikke.

## Spec Change Log

- 2026-12-14 (Stian, etter story): Registreringen åpnes igjen. Appen sender `shouldCreateUser: true`, og «Allow new users to sign up» slås på i Supabase. Grunn: sensor kan ikke lage en tur i live uten å være invitert, og gruppen vet ikke adressen på forhånd. Kostnaden har alt et tak (robotsjekk, 10 utkast per konto, 20 dollar forhåndsbetalt). Meldingen for stengt registrering er beholdt, nå som «Registrering av nye arrangører er stengt nå. Spør gruppen som drifter appen.», slik at innstillingen kan slås av igjen uten kodeendring. Rad 12 i triageloggen (`updateUser`) betyr lite med åpen registrering.

## Review Triage Log

Runde 1 (2026-12-03). Tre lag: Blind Hunter (B), Edge Case Hunter (E), Verification Gap (V).

| # | Lag | Funn | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|---|
| 1 | B1, E10 | Tilgangsdokumentet har ingen resultatlinje | medium | Linja står som «fylles inn etter kjøring». AC 3 krever resultatet i dokumentet | patch (hovedøkten: 52 av 52 kl. 18:35) |
| 2 | B2 | Tilgangsdokumentet mangler den nye live-testen for ukjent e-post, og «Utenfor testen» er delvis feil | low | Tabellen nevner ikke testen. Rettes direkte i teksten | patch (hovedøkten) |
| 3 | B3 | `last_updated` i sprint-status går bakover (18:30 → 18:11) | low | Stemmer. Direkte retting | patch (hovedøkten, i steg 5) |
| 4 | B4 | Production-bygget feiler ikke når `VITE_`-variablene mangler | low | Mangler de, blir det demo med tydelig demobanner, og Sjekk i README fanger det. Retting krever en ny vakt i bygget | avvist |
| 5 | B5, E1, E2 | `check:dist` finner navnene, ikke verdiene: `sk-ant-…` og en JWT med `service_role` slipper gjennom | medium | Stemmer: mønstrene ser bare etter `ANTHROPIC_API_KEY` og teksten `service_role`, som er base64-kodet i en JWT. Hele poenget med sjekken er å stoppe hemmeligheter | patch |
| 6 | E3, V (andre) | Kildekart kan gi falske treff på `service_role` fra kommentarer i supabase-js | low | Kildekart er av, og et ekte bygg er rent (V kjørte det). Bare hypotetisk | avvist |
| 7 | B6, E4 | Alle lesefeil i `check-dist` vises som «Fant ikke dist/» | low | Stemmer. Meldingen rettes direkte | patch |
| 8 | B6, E5 | Tom `dist/` uten `index.html` godkjennes | low | `npm run build` kjører først i `buildCommand` og feiler før en tom mappe kan sjekkes. Retting er en ny vakt | avvist |
| 9 | B7, E6, V (andre) | `listUsers({ perPage: 1000 })` leser bare første side | low | Prosjektet har én fast bruker, og testene sletter sine egne. Retting krever bla-logikk | avvist |
| 10 | E7 | En feilende kjøring kan etterlate brukeren `rls-ukjent-…` | low | Bare når testen alt feiler, og da vises det. Retting er en ny gren | avvist |
| 11 | E8 | 429 fra Supabase gir en feilende test | false | Testen feiler høyt på en grense, og det er riktig oppførsel. Ingen skjult feil | avvist |
| 12 | B8 | En anonym bruker kan kanskje legge til e-post med `updateUser({ email })` og bli arrangør med 10 nye utkast | maybe-false | Avhenger av om Supabase tillater å koble e-post når registrering er av. Avgjøres med et live-forsøk mot `tripbuilder-ai`. Hullet fantes før denne storyen (anonym innlogging), så det er ikke laget her | defer (high hvis sant, ikke verifisert) |
| 13 | B9 | README sier at en ny adresse ikke gir 10 nye utkast, uten å si at det krever steg 5 | low | Stemmer, og blir feil hvis reserveløsningen i steg 6 brukes. Direkte retting i teksten | patch |
| 14 | B10 | Kriteriet i `epics.md` sier «deployet med Claude-secret», men beslutning 3 er mock | low | Stemmer. Direkte retting i teksten | patch |
| 15 | B11 | Første innlogging via invitasjonsmail står ikke i Sjekk-lista | low | supabase-js leser `#access_token` uansett `type`, så det virker trolig, men ingen sjekk prøver det. Ett punkt i README | patch |
| 16 | B11 | Invitasjonsmeldingen står fire steder | low | Testene skal sjekke den faktiske teksten. Ingen navngitt skade utover det | avvist |
| 17 | E9 | Deltakere kan få invitasjonsmeldingen hvis anonym innlogging feiler | false | `joinLive` bruker `joinErrorText`, ikke `authErrorMessage` (`src/lib/joinTrip.js:54`) | avvist |
| 18 | E11 | `team_scores` er ikke sjekket for arrangøren av tur B | low | Deltakeren i tur B er sjekket (`submissions.live.js:230`), og samme regel gjelder medlemmer. Ny test er mer enn en direkte retting | avvist |
| 19 | V1 | Ingen test sjekker at `sendMagicLink` sender `shouldCreateUser: false` | medium | Forhåndsverifisert. Live-testen bruker sitt eget `false`. Følger repoets `*With`-mønster | patch |
| 20 | V2 | Arrangørinnlogging på `/tur/<slug>` viser rå engelsk feil | medium | `Welcome.jsx:27` viser `err.message`, så en ikke-invitert ser «Signups not allowed for otp». Feilen blir vanlig først med `shouldCreateUser: false` | patch |
| 21 | V3 | Ingen test kjører `check-dist` som skript og sjekker exit-koden | medium | Forhåndsverifisert. Det er portvakten for deployen | patch |
