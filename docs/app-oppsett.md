# Oppsett av appen

TripBuilder AI bygger på Blåtur-malen. Appen har *Hjem, Program, Rebus med bildebevis/lag/poeng, Bilder* og et lite *Admin*-område. Turer åpnes på `/t/<slug>`, og demo-turen ligger på `/t/provetur` (seed i `src/seed/demo-trip.json`). I demomodus kan arrangøren også lage, redigere og publisere nye turer med en simulert KI. En testprotokoll står i [SENSOR.md](../SENSOR.md).

## Kom i gang (uten konto eller nøkler)

Krever Node.js-versjon støttet av Vite 8 (Node 20.19+ eller 22.12+).

```bash
npm install
npm run dev
```

Kjør kommandoene i repo-roten. Åpne adressen Vite viser (vanligvis `http://localhost:5173`). Velg en deltaker eller «Se som arrangør». Uten Supabase-miljøvariabler er appen i **demomodus**. Endringer i program, lag, rebus og bilder lagres lokalt i nettleseren. Galleribilder er begrenset til 450 KB; **rebusbilder komprimeres automatisk** før de lagres i `localStorage`. Ved mange bilder kan lagringsplassen fortsatt fylles opp. Arrangøren kan nullstille demoen.

### Test bildebevis fra ende til ende

1. Logg inn som deltaker, åpne **Rebus**, velg en post og trykk **Send bilde**.
2. Ta et bilde med kamera eller velg et fra bildebiblioteket. Sjekk forhåndsvisningen og send til godkjenning.
3. Logg ut, velg **Se som arrangør**, gå til **Admin → Innsendinger** og åpne bildet i stort format.
4. Godkjenn eller avvis. Logg inn som deltaker igjen: godkjente oppgaver gir laget poeng, avviste oppgaver kan leveres på nytt med et nytt bilde.

```bash
npm test
npm run build
npm run test:e2e   # nettlesertester, se e2e/README.md
```

## Koble til Supabase (nytt utviklingsprosjekt)

**Ikke kjør migrasjonen på databasen fra den gamle Blåtur-appen.** Den nye modellen erstatter ikke de gamle tabellene automatisk. Opprett et separat Supabase-prosjekt først.

1. Installer Supabase CLI (`npm install --save-dev supabase` eller global installasjon), og ha Docker/OrbStack tilgjengelig for lokal Supabase.
2. Kjør `npx supabase start` for å teste lokalt. Migrasjonene i `supabase/migrations/` kjøres i rekkefølge. De to første oppretter tabeller, RLS, en privat bilde-bucket og krever bildebevis på nye rebusinnsendinger, og de senere legger til regler fra storyene. Gruppen har et eget utviklingsprosjekt, `tripbuilder-ai`, der migrasjonene er kjørt (29. november). Se «Live-modus med Supabase» i [README](../README.md) for innlogging, KI-funksjonen og live-testene. `supabase/seed.sql` lager **kun lokalt** en prøvetur med invitasjonskode `demo-2026`.
3. Lag `.env.local` fra `.env.example`. Sett `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` til URL og publishable key for utviklingsprosjektet (for lokale nøkler: `npx supabase status`). Start Vite på nytt.
4. For en hostet Supabase-instans: kjør migrasjonen som en migrasjon via CLI mot **utviklingsinstansen**. Opprett tur/lag og kodehash for denne instansen; **ikke bruk demokoden i produksjon**.
5. Under **Authentication**: aktiver Anonymous Sign-Ins for deltakerflyten og Email OTP/magic links for arrangøren. Sett riktig Site URL/redirect URL til lokal Vite/Vercel-URL. Gruppens prosjekt har robotsjekk (Cloudflare Turnstile) på begge, se «CAPTCHA» i [README](../README.md).
6. Arrangøren logger inn via e-postlenke. En tur arrangøren selv oppretter i appen, får arrangørraden automatisk (en trigger i databasen). Bare for en tur som er lagt inn på annen måte, for eksempel fra seed, må du knytte brukeren til turen i SQL Editor (under). Når arrangøren publiserer en tur, får den en turkode (se «Publisering i live-modus» i [README](../README.md)). Deltakere bruker koden og velger navn (Story 3.1, se «Bli med og sanntid i live-modus» i [README](../README.md)).
7. For sanntid må du aktivere Postgres Changes for `trips`, `trip_members`, `teams`, `program_items`, `checkpoints`, `submissions` og `photos` i Supabase Realtime-publication. Uten dette kan deltakerne oppdatere siden manuelt for å se nye data.

Eksempel (kjør etter at arrangøren har logget inn, med **ekte** bruker-UUID):

```sql
insert into public.trip_members (trip_id, user_id, display_name, role)
values (
  '00000000-0000-4000-8000-000000000001',
  'SETT-INN-AUTH-USER-UUID',
  'Arrangør', 'organizer'
);
```

For lokal seed er tur-UUID-en som vist. For hostet miljø må du bruke faktisk UUID fra `public.trips`.

## Sikkerhet

- Ingen passord sjekkes i nettleseren. Brukere identifiseres av Supabase Auth.
- Databasens RLS gir bare turmedlemmer tilgang, og bare arrangører kan redigere oppsett eller godkjenne svar.
- Bildene lagres i en **privat** bucket. UI bruker tidsbegrensede signerte URL-er, ikke offentlige bildeadresser.
- Et lags poeng beregnes fra **godkjente** innsendinger og poengene definert på rebusposten. Deltakeren sender ikke poeng selv.
- Admin-kode eller Supabase service keys må **aldri** legges inn i en `VITE_`-variabel eller i Git.
- Medlemstilgang via invitasjonskode må rate-limites/overvåkes før offentlig bruk.

## Det som er bevisst tatt ut

Ølteller, spinnhjul, avstemninger, hemmelige oppdrag, generert vær og pakkevisning. Dette kan senere bli valgfrie moduler.

### Publisering i demo

Et gyldig utkast kan publiseres fra **Utkast**. Turen får turkode, lenke og QR-kode (laget lokalt med pakken `qrcode`) og kan spilles på `/t/<slug>` med fiktive deltakere. Den lagres bare i nettleseren den ble publisert i, så lenken og QR-koden virker ikke på andre enheter. **Tilbakestill demo** på en publisert tur setter den tilbake til slik den ble publisert. Avpublisering og sletting finnes ikke ennå.

## Avgrensninger (14. desember 2026)

Alt i kjerneflyten er laget og prøvd i live, også ekte KI, å bli med med turkode, sanntid, innsendinger, poeng, bilder og opplåsing med GPS (felttestet, se [felttest-gps.md](testprotokoller/felttest-gps.md)). Dette er bevisst ikke laget:

- En publisert tur kan ikke avpubliseres eller slettes av arrangøren i live. En administrator sletter den med SQL ([slette-publisert-tur.md](slette-publisert-tur.md)).
- Av Epic 6 er bare 6.1 laget (nytt KI-forslag for én post). 6.2 og 6.3 er utsatt til etter V1.
- Opplåsingen med GPS skjer i klienten, og posisjonen sendes aldri til serveren (AD-6). Arrangørens godkjenning er kontrollen.
- Ingen automatisk flytting av data fra databasen i den gamle Blåtur-appen.

Resten, med begrunnelse, står i [deferred-work.md](../implementation-artifacts/deferred-work.md).

## Arbeidsmåte i repoet

- Kjør `npm test` og `npm run build` etter endringer, og `npm run test:e2e` før merge. Definisjonen av ferdig står i [AGENTS.md](../AGENTS.md).
- En story bygges med spesifikasjon først, så implementering og review (`bmad-build`). Spesifikasjonen og triageloggen ligger i `implementation-artifacts/`.
- Hver økt med KI logges i `.logs/<person>/`, og åpne punkter samles i `issues.md` (se [CLAUDE.md](../CLAUDE.md)).
- Migrasjoner leses av et menneske før de kjøres mot `tripbuilder-ai`.
