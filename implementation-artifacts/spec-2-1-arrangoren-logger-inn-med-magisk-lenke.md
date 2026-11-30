---
title: 'Story 2.1: Arrangøren logger inn med magisk lenke'
type: 'feature'
created: '2026-11-29'
status: 'done'
baseline_commit: 'd87075f4f0590e85985db304b8c40c7425b566fb'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md'
  - '{project-root}/implementation-artifacts/epic-2-context.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** I live-modus finnes det ingen inngang for arrangøren. `/` og `/mine-turer` viser bare «Åpne lenken du har fått …», innloggingen med e-post finnes bare inne i en tur, og databasen lar ingen opprette turer: `trips` mangler `status`, `area` og `theme`, og det finnes ingen policy for innsetting og ingen arrangørrad når en tur lages.

**Approach:** En ny migrasjon gir `trips` kolonnene `status`, `area` og `theme`, lar en innlogget e-postbruker (ikke anonym) sette inn en tur og lager arrangørraden i `trip_members` automatisk med en trigger. I live-modus får startsiden «Lag en tur» → innlogging med magisk lenke → Mine turer, som viser turene der brukeren er arrangør. En live-integrasjonstest med to arrangører beviser at B ikke kan lese eller endre turen til A.

## Boundaries & Constraints

**Always:**
- Beslutninger (Stian, 2026-11-29): (1) Integrasjonstesten bruker `SUPABASE_SECRET_KEY` fra `.env` (uten `VITE_`-prefiks) til å lage to testbrukere med admin-API-et, logger inn med passord og sletter brukerne etterpå. Nøkkelen brukes bare i `tests/live/` og havner aldri i frontend, `dist/` eller git. (2) Alle 8 eksisterende migrasjoner og den nye kjøres mot `tripbuilder-ai` med `supabase db push` i implementeringen, etter at migrasjonen er skrevet. Seed kjøres ikke. (3) «Ny tur» er skjult på Mine turer i live-modus til Story 2.4. (4) Spesifikasjonen beholdes samlet selv om den er over 1600 tokens.
- All Supabase-tilgang går gjennom `src/lib/api.js` (og TripContext for sentrale handlinger). Sidene kaller aldri `supabase` direkte (AD-4).
- Ny migrasjon `supabase/migrations/202611290001_story_2_1_trips_access.sql`. Eksisterende migrasjoner endres ikke.
- `trips.status text not null default 'draft' check (status in ('draft','published'))`, `trips.area jsonb` (null tillatt) og `trips.theme jsonb` (null tillatt). Lesetilgang til de nye kolonnene gis til `authenticated` (kolonnevis grant, som i den første migrasjonen).
- Innsetting i `trips`: policy `to authenticated with check` krever at brukeren ikke er anonym (`coalesce((auth.jwt()->>'is_anonymous')::boolean, false) = false`). En `after insert`-trigger (security definer, `search_path` satt) lager `trip_members`-raden med `user_id = auth.uid()`, `role = 'organizer'` og et visningsnavn fra e-posten (delen før @, 1–50 tegn, ellers «Arrangør»).
- Klienten lager turens `id` selv (`crypto.randomUUID()`) og setter inn uten `returning`, siden lesepolicyen krever medlemskap.
- Mine turer i live viser bare turer der brukeren har en `trip_members`-rad med `role = 'organizer'`. Tom liste viser «Ingen turer ennå.».
- Den magiske lenken sender brukeren tilbake til `/mine-turer` (`emailRedirectTo`).
- `loadTrip` henter også `status`, `area` og `theme`.
- Demo-modus er uendret: rollevalg uten innlogging, ingen Supabase-kall.
- Norsk mikrotekst uten tekniske ord, og trykkflater minst 48 px.

**Never:**
- Ingen `organizer_id`-kolonne, ingen `save-trip`-RPC og ingen `trips.version` (AD-8, AD-17).
- Ikke bygg live-oppretting av tur i UI, generering med Claude, live-redigering eller live-publisering (2.4, 2.5, 2.7).
- Ikke endre deltakerflyten (anonym innlogging og `join_trip`, Epic 3).
- Ingen nøkler eller passord i frontend, i `.env.example` med verdi eller i git.
- Ikke koble til eller endre prosjektet «CharterFeber AI».

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Send lenke | Gyldig e-post, live | «Vi har sendt deg en innloggingslenke. Sjekk e-posten din.» | — |
| Ugyldig e-post | Tomt felt eller uten @ | Inline-feil, ingen kall | — |
| Feil fra Auth | For mange forsøk eller nettfeil | Norsk feilmelding, feltet beholder e-posten | Ingen krasj |
| Lenke klikket | Gyldig lenke | Innlogget på Mine turer | — |
| Ikke innlogget | `/mine-turer` uten økt | Sendes til innloggingen | — |
| Anonym bruker | Deltaker prøver å sette inn en tur | Avvist av RLS | — |
| Arrangør B | Leser, endrer eller sletter turen til A med direkte API-kall | Ingen rader lest, ingen rader endret | — |
| Demo | Velger rollen arrangør | Mine turer uten innlogging, som før | — |

</frozen-after-approval>

## Code Map

- `supabase/migrations/202610280001_initial.sql` -- `trips`, `trip_members`, `private.is_member/is_organizer`, kolonnevise grants og `trips_read`/`trips_update`. Gjenbruk hjelperne. Ikke endre fila.
- `src/lib/supabase.js` -- `demoMode` og `supabase`. Uendret.
- `src/lib/api.js` -- `loadTrip` (utvid select-listene for `trips`, linje 28 og `changeRecord` linje 70) og nye `sendMagicLink`, `getSession`, `onAuthChange`, `signOutUser`, `listMyTrips`, `createTrip`.
- `src/context/TripContext.jsx:267-270` -- `organizerEmail` kaller `signInWithOtp` direkte. Flytt kallet til `api.sendMagicLink`.
- `src/App.jsx` -- `DemoOnly` for `/` og `/mine-turer`. Live trenger egne ruter uten `TripProvider`.
- `src/pages/Start.jsx`, `src/pages/MineTurer.jsx` -- demoversjoner. Behold dem. Lag live-varianter ved siden av.
- `src/pages/Welcome.jsx:52-60` -- eksisterende e-postskjema og «Vi har sendt deg …»-melding. Gjenbruk tekst og stil.
- `tests/roles.test.js`, `tests/trip-paths.test.js` -- mønster for rene tester med `node:test`.
- `.env.example` -- dokumenter nye variabler uten verdier.

## Tasks & Acceptance

**Execution:**
- [x] `supabase/migrations/202611290001_story_2_1_trips_access.sql` -- kolonner, CHECK, grants, insert-policy og organizer-trigger -- datagrunnlaget i 2.1.
- [x] `src/lib/auth.js` -- rene funksjoner: `validateEmail`, `authErrorMessage(error)` (norske tekster for vanlige Auth-feil), `displayNameFromEmail` -- testbart uten nett.
- [x] `src/lib/api.js` -- auth- og turfunksjonene over, samt utvidede select-lister -- AD-4.
- [x] `src/hooks/useSession.js` -- økt og innloggingsstatus utenfor TripProvider via api.js.
- [x] `src/pages/LiveStart.jsx`, `src/pages/Login.jsx`, `src/pages/LiveMineTurer.jsx` -- startsiden med «Lag en tur» og «Har du fått en lenke? Åpne den.», innlogging og Mine turer med «Logg ut» (uten «Ny tur», beslutning 3).
- [x] `src/App.jsx` -- ruter: demo som før; i live `/` → LiveStart, `/logg-inn` → Login, `/mine-turer` → LiveMineTurer (krever økt).
- [x] `src/context/TripContext.jsx` -- `organizerEmail` bruker `api.sendMagicLink`.
- [x] `tests/auth.test.js` -- e-postvalidering, feilmeldinger og visningsnavn.
- [x] `tests/live/rls.live.js` og npm-skriptet `test:live` -- to arrangører og to turer: hver leser bare sin egen; B kan ikke lese, endre eller slette A sin tur; en anonym bruker kan ikke sette inn en tur. Hopper over med beskjed når nøklene mangler. Rydder opp etter seg.
- [x] `.gitignore` -- `supabase/.temp/`.
- [x] `README.md` -- live-oppsett (Supabase-prosjekt, redirect-URL, `supabase db push`, `npm run test:live`) og hva som er utsatt.

**Acceptance Criteria:**
- Given live-modus, when arrangøren skriver e-posten, trykker «Send lenke» og klikker lenken, then er hen innlogget på Mine turer.
- Given migrasjonen er kjørt, when en arrangør oppretter en tur, then har turen `status = 'draft'`, og det finnes en `trip_members`-rad med `role = 'organizer'` for arrangøren.
- Given to arrangører med hver sin tur, when B prøver å lese eller endre turen til A med direkte API-kall, then avvises det.
- Given demo-modus, when brukeren velger arrangør, then hoppes innloggingen over som før.
- Given produksjonsbygget, when det søkes etter secret key i `dist/`, then finnes ingen treff.

## Implementation Notes

- Implementeringsagenten kjører ingen kommandoer mot Supabase-prosjektet (`supabase db push`, `supabase link`, live-testen). Hovedøkten kjører `supabase db push` etter at Stian har sett migrasjonen, og deretter `npm run test:live`.

- Migrasjonen `202611290001_story_2_1_trips_access.sql`: triggeren hopper over arrangørraden når ingen bruker er innlogget (for eksempel seed kjørt som postgres), fordi `trip_members.user_id` ikke kan være null. Insert-grant gjelder alle turkolonner unntatt `created_at` og `destination_revealed`.
- `src/lib/auth.js` er lagt til i lista over rene filer i `tests/purity.test.js`.
- Live-testen hopper over sjekken for anonym bruker (i stedet for å feile) når anonym innlogging er av i prosjektet. Den logger inn testbrukerne med passord, så e-post med passord må være på hos Supabase (standard).
- Hovedøkten 2026-11-29: `npm test` 834/834, `npm run build` grønt, secret-verdien finnes ikke i `dist/`. Repoet har ikke DOM-tester, så radene «Send lenke», «Lenke klikket» og «Ikke innlogget» i matrisen sjekkes for hånd i nettleseren.

- Ny migrasjon `202611290002_service_role_grants.sql`: nye Supabase-prosjekter gir ikke `service_role` tilgang til tabellene i `public` automatisk, så live-testen fikk «permission denied» da den kontrollerte og ryddet med secret key. Migrasjonen gir `service_role` select, insert, update og delete. Godkjent av Stian 2026-11-29.
- Alle 10 migrasjoner er kjørt mot `tripbuilder-ai` med `supabase db push` (Stian godkjente). Anonym innlogging er slått på i prosjektet. `npm run test:live`: 7 av 7 grønne, og databasen er tom etterpå.

## Spec Change Log

## Review Triage Log

Første review 2026-11-29 (Blind Hunter, Edge Case Hunter, Verification Gap). Funn med samme rotårsak fra flere reviewere står på én rad.

| # | Funn | Verdikt | Begrunnelse | Rute |
|---|------|---------|-------------|------|
| 1 | Utløpt eller brukt lenke: feilen i adressen (`#error_code=otp_expired`) forsvinner når Mine turer sender til innloggingen (BH, ECH) | medium | `LiveMineTurer` gir `<Navigate to="/logg-inn">` uten hash; `Login` leser ikke feilen. Meldingen for `otp_expired` i `authErrorMessage` nås aldri. | patch |
| 2 | Logg ut navigerer to ganger (BH, ECH) | low | `SIGNED_OUT` gir `<Navigate to="/logg-inn">` før `navigate('/')` kjøres. Direkte retting. | patch |
| 3 | Logg ut uten nett beholder økten (ECH) | low | auth-js fjerner ikke den lokale økten ved nettfeil. Én linje med `scope: 'local'` som reserve. | patch |
| 4 | Ingen vei ut etter «Vi har sendt deg …» ved feil adresse (BH, ECH) | low | Bare omlasting hjelper. Brukere skriver feil adresse. Én knapp som nullstiller `sent`. | patch |
| 5 | Feltfeilen i Login annonseres ikke for skjermleser, knappen mangler `type="submit"` (BH) | low | `field-error` uten `role="alert"`. Direkte retting. | patch |
| 6 | `displayNameFromEmail` er en utestet kopi av triggeren og teller UTF-16-enheter, ikke tegn (BH, VG, ECH) | medium | Enhetstestene gir falsk trygghet om triggeren; live-testen treffer bare normaltilfellet. | patch |
| 7 | Rolle-filteret og sorteringen i `listMyTrips` er ikke testet (VG) | medium | Fjernes `.eq('role','organizer')`, er alle tester fortsatt grønne. | patch |
| 8 | README nevner bare `/mine-turer` som redirect, men lenken fra en tur går til `/t/<slug>` (BH) | low | Supabase faller tilbake til Site URL. Direkte retting i dokumentasjonen. | patch |
| 9 | Live-testen sjekker ikke at arrangøren kan endre sin egen tur (BH) | low | Bare negative sjekker. Én ny test. | patch |
| 10 | Arrangøren kan sette inn en tur med `status = 'published'` direkte (BH, VG, ECH) | low | Akseptert risiko i AD-17: arrangøren kan alt publisere sin egen tur via `trips_update`. Appen setter aldri status ved oppretting. | avvist |
| 11 | Eksisterende turer blir `draft` når kolonnen legges til (ECH) | false | Databasen var tom; ingen andre prosjekter bruker dette skjemaet. | avvist |
| 12 | Nye turer får ingen `private.trip_access`-rad, så ingen kan bli med (BH, ECH) | false | Et utkast skal ikke kunne åpnes av deltakere. Turkoden lages ved publisering (2.7 live) og brukes i 3.1. Ingen UI lager turer ennå. | avvist |
| 13 | Frontend uten migrasjon gir feil på `status, area, theme` (BH, ECH) | low | Migrasjonen er kjørt mot det eneste live-prosjektet. README har migrasjonen som eget steg. | avvist |
| 14 | Magisk lenke erstatter en anonym deltakerøkt på samme enhet (ECH) | low | Sjelden, og rettingen (linkIdentity) er ny flyt i Epic 3. | avvist |
| 15 | `getSession` kan overskrive en nyere hendelse i `useSession` (ECH) | maybe-false | Ville bare vært low; supabase-js venter på initialisering før `getSession` svarer. | avvist |
| 16 | `validation_failed` gir e-postmelding også ved andre årsaker (ECH) | low | Ikke vist at Supabase sender dette for en gyldig e-post. | avvist |
| 17 | Lokal del over 64 tegn godtas i klienten (ECH) | low | Sjelden; Auth avviser med generell melding. | avvist |
| 18 | `createTrip` er ubrukt og håndterer ikke opptatt slug (BH, ECH) | low | Ingen kaller den før 2.4, som eier oppretting og slug. | avvist |
| 19 | Feil fra `useSession` vises ikke (BH) | low | `getSession` leser lokal lagring; nettfeil gir ikke feil her i praksis. | avvist |
| 20 | Migrasjonen kan ikke kjøres to ganger (BH) | false | Supabase fører migrasjonshistorikk og kjører hver migrasjon én gang. | avvist |
| 21 | Node-versjon er ikke låst for `process.loadEnvFile` (BH) | false | README og SENSOR.md krever Node 22.12 eller nyere. | avvist |
| 22 | `.env` lastes relativt til mappen testen kjøres fra (ECH) | false | `npm run` kjører alltid fra prosjektroten. | avvist |
| 23 | Rydding etterlater turer hvis slettingen feiler (ECH) | low | Skjedde én gang før `service_role` fikk rettigheter; sjelden nå. | avvist |
| 24 | `service_role` får ikke rettigheter til tabeller fra senere migrasjoner (BH, VG, ECH) | low | Ingen nye tabeller er planlagt i Epic 2; krever en ny migrasjon. | avvist |
| 25 | Live-testen sjekker ikke at en deltaker ikke kan endre turen (BH) | low | `trips_update` er fra den første migrasjonen; krever `join_trip` og turkode (Epic 3). | avvist |
| 26 | Velkomstsiden viser rå engelsk feiltekst fra den magiske lenken (VG) | medium | Gjelder `Welcome.jsx`, som denne storyen ikke endret (fantes før). | defer |
| 27 | RLS-sjekkene kjøres bare når noen kjører `npm run test:live` (VG) | medium | Bevisst valg: secret key holdes utenfor CI. | defer |

## Design Notes

Trigger i stedet for RPC: AD-17 sier at klienten skriver direkte. En `after insert`-trigger holder oppretting av tur og arrangørrad i samme transaksjon uten en egen `create_trip`-funksjon. Klienten setter `id` selv og bruker `insert` uten `select`, fordi `trips_read` krever medlemskap, og en `returning` kan bli evaluert før triggeren har laget raden.

```sql
create function private.add_trip_organizer() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into public.trip_members (trip_id, user_id, display_name, role)
  values (new.id, auth.uid(), <navn fra e-post>, 'organizer');
  return new;
end $$;
```

## Verification

**Commands:**
- `npm test` -- expected: alle tester grønne, også `tests/auth.test.js`.
- `npm run build` -- expected: bygget lykkes.
- `grep -rF "$(grep ^SUPABASE_SECRET_KEY= .env | cut -d= -f2-)" dist/` og `grep -rE "sb_secret_[A-Za-z0-9_-]{8,}" dist/` -- expected: ingen treff. (Et søk etter bare `sb_secret` treffer en prefikssjekk inne i supabase-js og er ikke en lekkasje.)
- `npm run test:live` -- expected: alle RLS-sjekker grønne mot `tripbuilder-ai`.
- `npm run test:e2e` -- expected: demo-flyten er uendret.

**Manual checks:**
- Live: logg inn med magisk lenke fra `http://localhost:5173`, havn på Mine turer, logg ut.
- Demo (uten `.env`): Start → Arrangør → Mine turer virker som før.
