---
title: 'CAPTCHA (Turnstile) på innlogging i live'
type: 'feature'
created: '2026-12-03'
status: 'done'
baseline_commit: 'a1934bf4493eab495c020e80f2fbe5f171f384a2'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/implementation-artifacts/spec-7-4-live-oppsett-og-deploy.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Anonym innlogging er åpen for alle som har den publiserte nøkkelen. Et skript kan lage mange brukere, og grensen er 30 i timen per IP. Arbeidsmøtet 3. desember (PR #53, beslutning 4) bestemte CAPTCHA før Vercel-adressen deles utenfor gruppen. En utsatt risiko fra Story 7.4 er ikke prøvd: kanskje kan en anonym bruker legge til e-post med `updateUser({ email })` og bli arrangør.

**Approach:** Cloudflare Turnstile slås på i Supabase (Attack Protection). Appen viser Turnstile i live-skjemaene og sender `captchaToken` med i `signInAnonymously` og `signInWithOtp`. Live-testene logger inn uten CAPTCHA via admin-lenker. Risikoen med `updateUser` prøves i en live-test og dokumenteres.

## Boundaries & Constraints

**Always:**
- Nøkkelen for nettstedet (site key) ligger i `VITE_TURNSTILE_SITE_KEY`, og den er offentlig. Den hemmelige Turnstile-nøkkelen settes bare i Supabase-dashbordet, aldri i repoet, Vercel eller `dist/`.
- Uten `VITE_TURNSTILE_SITE_KEY` vises ingen widget, og kallene går uten token, som i dag. Lokal live-utvikling mot et prosjekt uten CAPTCHA virker fortsatt.
- Demo-modus er uendret og viser aldri Turnstile. Nettlesertestene (demo) endres ikke.
- Et token brukes én gang. Etter et kall, eller når tokenet utløper, nullstilles widgeten. Knappen er deaktivert til et token finnes (bare når site key er satt).
- Feil fra CAPTCHA gir en norsk melding, både i `authErrorMessage` og i `joinErrorText`.
- Beslutninger (Stian, 2026-12-03): (1) Live-testene logger inn arrangører og deltakere som e-postbrukere via `admin.generateLink` + `verifyOtp` (ingen CAPTCHA på `/verify`, og `join_trip` krever bare en innlogget bruker). Tester som må være anonyme, hoppes over med en tydelig grunn når CAPTCHA blokkerer. (2) Risikoen med `updateUser({ email })` prøves i en live-test og dokumenteres i README og `deferred-work.md`. Finnes hullet, blir en serversjekk for arrangører en egen story. (3) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens.
- Stian lager Turnstile-widgeten i Cloudflare, setter den hemmelige nøkkelen i Supabase og legger site key i Vercel (Production) etter README. Agenten endrer ingen dashbord.

**Never:**
- Ingen nye migrasjoner eller Edge Functions.
- Ingen ny npm-avhengighet. Turnstile-skriptet lastes fra `challenges.cloudflare.com` når det trengs.
- Ikke slå av anonym innlogging, og ikke endre kravet om invitasjon fra Story 7.4.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Deltaker blir med | Site key satt, Turnstile løst, riktig kode | `signInAnonymously({ options: { captchaToken } })`, så `join_trip` | N/A |
| Har allerede økt | Deltaker med økt blir med på nytt | Ingen ny innlogging, så token trengs ikke | N/A |
| Arrangør ber om lenke | Turnstile løst, invitert e-post | `signInWithOtp` med `captchaToken` | N/A |
| Token mangler eller er ugyldig | Supabase svarer `captcha_failed` | Ingen innlogging | «Bekreft at du ikke er en robot, og prøv igjen.» Widgeten nullstilles |
| Skriptet lastes ikke | Nett eller blokkering | Knappen forblir deaktivert | «Fikk ikke lastet robotsjekken. Sjekk nettet og last siden på nytt.» |
| Ingen site key | `VITE_TURNSTILE_SITE_KEY` tom | Ingen widget, kall uten token | Som i dag |

</frozen-after-approval>

## Code Map

- `src/lib/joinTrip.js:52` -- `joinLive` kaller `signInAnonymously()` bare når det ikke finnes en økt. Får `captchaToken` som valgfritt felt. `joinErrorText` får CAPTCHA-meldingen.
- `src/lib/liveApi.js:15` -- `sendMagicLinkWith(client, email, redirectTo)`. Får valgfri `captchaToken` i `options`.
- `src/lib/api.js` -- `sendMagicLink` sender den videre.
- `src/lib/auth.js:22` -- `authErrorMessage`. Ny gren for `captcha_failed` og meldinger med «captcha».
- `src/context/TripContext.jsx:258,264` -- `join(name, code)` og `organizerEmail(email)` får tokenet med.
- `src/pages/Login.jsx`, `src/pages/Welcome.jsx` -- skjemaene der widgeten vises (bare i live, ikke i demo-grenen i Welcome).
- `src/components/` -- ny `Turnstile.jsx`. `src/lib/supabase.js` endres ikke.
- `tests/live/*.live.js` -- 7 filer lager brukere med `admin.createUser` + `signInWithPassword` og deltakere med `signInAnonymously`. Ny felles hjelpefil i `tests/live/` (mønster: `anonSkip.js`).
- `.env.example`, `README.md` («Live-oppsett og deploy (Story 7.4)») -- ny variabel og stegene for Cloudflare og Supabase.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/turnstile.js` + `src/components/Turnstile.jsx` -- laster skriptet én gang (`render=explicit`), viser widgeten med `language: 'nb'`, og gir token, utløp og feil via callbacks. `reset()` kan kalles utenfra. Ren hjelpelogikk testes i `tests/turnstile.test.js`.
- [x] `src/lib/joinTrip.js`, `src/lib/liveApi.js`, `src/lib/api.js`, `src/lib/auth.js` -- `captchaToken` sendes med når det finnes, og CAPTCHA-feil gir norsk melding. Tester i `tests/joinTrip.test.js`, `tests/liveApi.test.js` og `tests/auth.test.js` dekker matrisen.
- [x] `src/context/TripContext.jsx`, `src/pages/Login.jsx`, `src/pages/Welcome.jsx` -- widgeten i live-skjemaene, knappen deaktivert uten token, og nullstilling etter hvert kall.
- [x] `tests/live/` -- felles hjelpefil som lager en e-postbruker med `admin.createUser` og logger den inn med `admin.generateLink({ type: 'magiclink' })` + `verifyOtp({ token_hash, type: 'magiclink' })`. Alle live-testene bruker den i stedet for `signInWithPassword`, og deltakerne blir e-postbrukere i stedet for anonyme. Testene som må være anonyme, hoppes over med en grunn som nevner CAPTCHA.
- [x] `tests/live/` -- ny live-test: en anonym bruker kaller `updateUser({ email })`, og testen registrerer om e-posten godtas og om `is_anonymous` endres. Hovedøkten kjører den før CAPTCHA slås på.
- [x] `.env.example`, `README.md` -- `VITE_TURNSTILE_SITE_KEY`, stegene for Cloudflare, Supabase og Vercel, og resultatet av `updateUser`-testen.

**Acceptance Criteria:**
- Gitt CAPTCHA på i Supabase og site key i Vercel, når en deltaker blir med fra mobil på Vercel-adressen, så virker det etter at Turnstile er løst.
- Gitt CAPTCHA på, når et skript kaller `signInAnonymously` uten token, så avviser Supabase det.
- Gitt CAPTCHA på, når `npm run test:live` kjøres, så består testene eller hoppes over med en tydelig grunn.

## Design Notes

Turnstile i modusen «Managed» er usynlig for de fleste og viser en avkrysning bare ved mistanke. Modusen velges i Cloudflare, ikke i koden.

## Verification

**Commands:**
- `npm test` -- expected: alle grønne
- `npm run build && npm run check:dist` -- expected: ingen treff
- `npm run test:e2e` -- expected: alle grønne, demo uendret
- `npm run test:live` -- expected: alle grønne mot `tripbuilder-ai`, før og etter at CAPTCHA er slått på

**Manual checks (if no CLI):**
- På Vercel-adressen med CAPTCHA på: deltaker blir med fra mobil, og arrangør får lenke.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase, Cloudflare eller Vercel (heller ikke `npm run test:live`) og committer ikke. Hovedøkten kjører live-testene, `updateUser`-testen først, og skriver resultatet i README og `deferred-work.md` etterpå. La en tydelig plassholder stå der resultatet skal inn. At `/verify` ikke krever CAPTCHA, er en antakelse som hovedøkten prøver.
- Implementert 2026-12-03. Hjelpefila er `tests/live/emailUser.js` (`createEmailUser`, `signInEmail`, `isCaptchaError` fra `src/lib/auth.js`). `anonSkipReason` gir en CAPTCHA-grunn for `captcha_failed`. Anonyme fortsatt: `rls.live.js` (anonym kan ikke sette inn tur), `generate.live.js` (anonym får UNAUTHORIZED) og den nye `anonEmail.live.js`. Testen av ukjent e-post i `rls.live.js` bruker `signInWithOtp` uten token og hoppes også over med CAPTCHA-grunn. Deltakeren i `publish.live.js` er nå en e-postbruker.
- `anonEmail.live.js` skriver resultatet som diagnostikk (`updateUser`, `email`, `new_email`, `is_anonymous` i auth og i ny JWT, `claim_ai_generation`) og en linje HULL / DELVIS / INGEN HULL. Den feiler bare hvis en anonym bruker uten bekreftet e-post får KI-plass. Bekreftelseslenken går til example.com, så testen kan ikke fullføre byttet: DELVIS betyr at en ekte e-postadresse trolig gjør deltakeren til vanlig bruker.
- Welcome: en deltaker med økt (`userId`) trenger ikke token, så widgeten vises ikke og knappen er ikke sperret for den. Arrangørmodus krever alltid token. Widgeten nullstilles etter hvert kall som brukte token, og tokenet slettes når widgeten fjernes.
- Plassholdere: README «Resultat av `updateUser`-testen» og `result:` under updateUser-punktet i `deferred-work.md`.
- `npm test` 1002/1002, `npm run build && npm run check:dist` uten treff, `npm run test:e2e` 64/64. Live-testene er bare sjekket for syntaks og lasting (alle 8 hoppes over uten nøkler), ikke kjørt mot Supabase.

## Spec Change Log

## Review Triage Log

| # | Funn (kilde) | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|
| 1 | `error-callback` fra widgeten gir ingen melding (Blind, Edge, Gap) | medium | `Turnstile.jsx` sender ikke `onError` til `widgetOptions`, så feil vertsnavn eller ugyldig nøkkel gir bare en deaktivert knapp. Callbacken returnerer heller ikke `true`. | patch |
| 2 | `loadError` nullstilles aldri (Blind, Edge) | low | `useCaptcha` kaller `setLoadError` bare med tekst. Etter bytte av modus i Welcome kan gammel melding stå ved en widget som virker. Rettes med én linje. | patch |
| 3 | Ingen live-test med anonym deltaker lenger (Blind, Gap) | medium | Alle deltakere er nå e-postbrukere, mens deltakere i produksjon er anonyme og RLS leser `is_anonymous`. Passer med beslutning 1 som en test som må være anonym og faller tilbake når CAPTCHA blokkerer. | patch |
| 4 | `needsToken` i Welcome er utestet logikk i komponenten (Blind, Gap) | low | Regelen `mode === 'organizer' \|\| !userId` har ingen test. Flyttes til en ren funksjon i `turnstile.js` med test. | patch |
| 5 | `anonSkip.js` henter `isCaptchaError` via `emailUser.js` og laster supabase-js i enhetstestene (Blind, Gap) | low | Riktig. Importeres direkte fra `src/lib/auth.js`. | patch |
| 6 | `upgradedNow` i `anonEmail.live.js` ser ikke på `is_anonymous` i ny JWT (Blind) | low | Verdien regnes ut, men brukes ikke i dommen. Én betingelse til. | patch |
| 7 | README steg 5 om testnøkler er misvisende (Blind) | low | Testnøklene fra Cloudflare gir token som den ekte hemmelige nøkkelen i Supabase avviser. | patch |
| 8 | Lasting av skriptet uten tidsgrense (Edge) | low | Nettleseren gir `onerror` ved nettfeil. Et skript som henger for alltid er sjeldent, og en tidsgrense legger til tilstand. | avvist |
| 9 | Ingen «Prøv igjen» etter lastefeil (Blind) | low | Meldingen sier «last siden på nytt», som spesifikasjonen krever. Knapp legger til UI. | avvist |
| 10 | `isCaptchaError` treffer for bredt (Blind) | low | Supabase bruker `captcha_failed` og «captcha protection» for CAPTCHA-feil. Robotmeldingen ved en CAPTCHA-feil hos Cloudflare er akseptabel. | avvist |
| 11 | `localhost` i produksjonswidgeten svekker vernet (Blind) | false | Vertsnavnet er ikke vernet. Utfordringen må fortsatt løses i en ekte nettleser for å få et token. | avvist |
| 12 | Tokenet nullstilles to ganger (Blind) | low | Ufarlig, ingen feil for brukeren. | avvist |
| 13 | `anonEmail.live.js` kjører ved hver `test:live` (Blind) | low | Brukeren slettes etterpå, og `updateUser` avvises før e-post sendes. | avvist |
| 14 | Hooken `useCaptcha.js` står ikke i spesifikasjonen (Blind) | low | Rettingen er å endre spesifikasjonen. | avvist |
| 15 | Live-kjøring med CAPTCHA på er ikke gjort (Blind) | low | Hovedøkten kjører den når Stian har slått på CAPTCHA (Verification). 56/56 med CAPTCHA av 3. desember. | avvist |
| 16 | Tom site key og CAPTCHA på gir robotmelding uten widget (Edge) | low | Feil oppsett. README sier at site key må ligge i Vercel og at siden må bygges på nytt. | avvist |
| 17 | Ingen test for at tokenet går fra skjema via TripContext og api til Supabase (Gap) | medium | Ingen React-testoppsett, og e2e kjører bare demo. Den manuelle sjekken på Vercel dekker det. | defer |
| 18 | `Turnstile.jsx` (lastefeil, reset, opprydding) er utestet (Gap) | medium | Samme grunn som 17. Prøves for hånd med nettet blokkert. | defer |
