# Story 7.4: live-oppsett og deploy

## 2026-12-03 kl. 18:37 — StianKnollSkole

### Oppgave
Bygge Story 7.4 med bmad-build: oppskrift for deploy til Vercel i live-modus, bare inviterte arrangører, sjekk av hemmeligheter i bygget og dokumentert tilgangstest. Beslutningene fra arbeidsmøtet 3. desember gjelder (PR #53).

### Plan
- Spesifikasjon: [spec-7-4-live-oppsett-og-deploy.md](../../implementation-artifacts/spec-7-4-live-oppsett-og-deploy.md), godkjent av Stian. Stian eier Vercel, CAPTCHA blir en egen story, `GENERATE_TRIP_MOCK=1` beholdes, og spesifikasjonen holdes samlet.
- Implementert av en underagent. Hovedøkten la til en live-test for ukjent e-post.
- Gjennomgang med tre lag, triagering i spesifikasjonen, og rettinger.

### Resultat
- Commit `c525a55` på `story-7-4-live-oppsett-og-deploy`, pushet. PR #57: https://github.com/IBE160-2026/G128-johansen-rena/pull/57
- Endringer:
  - `sendMagicLink` lager ikke nye brukere (`sendMagicLinkWith` i `liveApi.js`).
  - Invitasjonsmelding på `/logg-inn` og på velkomstsiden (`/tur/<slug>`), ny tekst på innloggingssiden.
  - `scripts/check-dist.mjs` i Vercel-bygget: finner `sb_secret_`-nøkler, `sk-ant-`-nøkler, en service_role-JWT og navnene på hemmelighetene, og er testet med exit-koden.
  - README-seksjonen «Live-oppsett og deploy (Story 7.4)», og `epics.md` er rettet.
  - `docs/maalinger/tilgangstest-live-2026-12-03.md`.
- Gjennomgangen ga 21 funn: 10 rettet, 10 avvist og 1 utsatt (anonym bruker kan kanskje bli arrangør med `updateUser({ email })`).
- Stian slo av «Allow new users to sign up» i `tripbuilder-ai`.
- Testresultater:
  - `npm test`: 947 av 947.
  - `build + check:dist`: ingen treff.
  - `test:e2e`: 64 av 64.
  - `test:live` kl. 18:35 fra en ny IP-adresse: 52 av 52, med registrering av. Anonym innlogging virker altså fortsatt. Kjøringen før ga 51 av 52 (sanntid > 5 s én gang).
  - Databasen er ren etterpå (1 tur, 1 bruker).
- PR #57 hadde konflikt med `main` etter PR #55 og #56. Grenen er rebaset på `main` (5db4ba8), og begge sider er beholdt i `deferred-work.md`, `sprint-status.yaml`, `tests/live/rls.live.js` (begge importene) og `issues.md`. Etterpå: `npm test` 958 av 958 og `check:dist` uten treff. PR-en kan merges.
- PR #57 er merget i `main` (8be4f53).
- Spesifikasjonen er `done`, og 7-4 står som `review` i sprint-status.

### Åpne punkter
- Stian: importer repoet i Vercel og sett de to `VITE_`-variablene bare for Production (README steg 1–3 under Vercel).
- Etter deploy: sett Site URL og redirect-URL til Vercel-adressen i Supabase, inviter arrangørene, og gå gjennom Sjekk-lista på to mobiler.
- CAPTCHA på anonym innlogging (egen story) før Vercel-adressen deles utenfor gruppen.
- Prøv om en anonym bruker kan legge til e-post med `updateUser({ email })` og bli arrangør (utsatt i deferred-work.md).
- Grensen på 30 anonyme innlogginger i timen per IP må heves i Supabase før eksamen.
- Sanntidstesten «innen 5 s» har feilet sporadisk to ganger. Følg med på den.
