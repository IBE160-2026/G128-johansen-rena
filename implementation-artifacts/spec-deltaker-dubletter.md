---
title: 'Ingen dobbeltføringer av deltakere: unike navn per tur og «Fjern» i Admin'
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '02ef99851bf9786b5f32dd124ef91a2116881093'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** En anonym deltaker som mister innloggingen (logger ut, bytter telefon eller sletter data), blir ny deltaker neste gang. Oslo-turen fikk tre «Kevin». Ingenting hindrer like navn, og arrangøren kan ikke fjerne noen.

**Approach:** `join_trip` avviser et navn som en annen deltaker på turen alt har. Arrangøren kan fjerne en deltaker i Admin → Lag og ser når hver deltaker ble med, og hvor mange innsendinger hen har. Alt ligger i én ny migrasjon. Godkjent av Stian 9. desember.

## Boundaries & Constraints

**Always:**
- Navnene sammenlignes som nøkkel: NFC, små bokstaver, uten mellomrom og blanke tegn i endene (også tabulator og U+00A0), og indre blanke tegn slått sammen til ett mellomrom. Æ, Ø og Å regnes som like uansett store eller små bokstaver.
- Sjekken gjelder bare andre rader med `role = 'participant'` (arrangørnavn teller ikke). Den gjelder ved ny innmelding, og når egen nøkkel endres. Den som blir med på nytt med samme nøkkel, godtas alltid, også når det alt finnes dubletter.
- Navnet lagres trimmet og med indre mellomrom slått sammen.
- Feilmeldingen er: «Det er allerede en deltaker som heter dette på turen. Er det deg, og har du byttet telefon eller logget ut? Be arrangøren fjerne den gamle, så kan du bli med med samme navn. Er det en annen, bruk et annet navn, for eksempel med forbokstaven i etternavnet.»
- Slettingen styres av RLS: bare turens arrangør, og bare rader med `role = 'participant'`. Klienten kan bare oppdatere `team_id` i `trip_members`, slik at roller ikke kan endres for å omgå regelen.
- Hver rad i Admin → Lag viser for eksempel «ble med kl. 14.02 · 2 innsendinger», og det samme står i bekreftelsen.
- Laget beholder poeng og innsendinger, og bildene blir liggende.
- Fjerning virker også i demo.
- Migrasjonen leses av et menneske før `db push`. Agenten kjører den ikke.

**Never:**
- Ikke koble en økt til en gammel deltaker på navn.
- Ingen unik indeks, ingen PIN og ingen godkjenningskø.
- Ikke endre lagplasseringen, kodesjekken eller feilmeldingene som finnes fra før.
- Ingen endringer i dashbordet.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Tatt navn | «kevin», «Kevin  » eller «Kevin» med tabulator, når en deltaker heter «Kevin» | Ingen rad lages. Meldingen vises ved navnefeltet | `Navnet er i bruk.` oversettes. Databasens tekst vises aldri |
| Æ, Ø og Å | «øystein» når «Øystein» finnes | Avvises som over | – |
| Indre mellomrom | «Kari  Nordmann» når «Kari Nordmann» finnes | Avvises | – |
| Arrangørens navn | Deltaker skriver arrangørens `display_name` | Godtas | – |
| Samme økt, samme navn | Det finnes alt flere «Kevin», og én av dem blir med på nytt som «Kevin» | Godtas, og laget beholdes | – |
| Samme økt, tatt navn | Egen rad «Ola», og «Kevin» finnes | Avvises, og navnet blir «Ola» | Som over |
| Fjerning | Arrangøren bekrefter «Fjern» | Raden slettes. Laget beholder poeng og innsendinger. Den fjernedes bilder står som «Tidligere deltaker» | 0 rader gir: «Fant ikke deltakeren. Den kan alt være fjernet.» |
| Arrangørrad | `role = 'organizer'` | Ingen knapp, og RLS stopper slettingen | – |
| Uvedkommende | En deltaker, eller arrangøren av en annen tur, sletter eller endrer `role` | 0 rader, eller avvist | – |
| Den fjernede blir med igjen | Samme navn og koden | Godtas, og havner på laget med færrest medlemmer. Arrangøren kan flytte hen | – |
| Den fjernede har appen åpen | Ingen sanntidshendelse | Ingenting skjer før neste fokus eller ny lasting. Da vises siden for å bli med | – |

</frozen-after-approval>

## Code Map

- `supabase/migrations/202612030003_story_3_1_lagplassering.sql` -- dagens `join_trip`. Sjekken legges etter `pg_advisory_xact_lock`. Lagplasseringen (linje 39–45) teller alle rader.
- `supabase/migrations/202610280001_initial.sql:45,173-174,231` -- `joined_at`, `members_update` og `grant update` på hele tabellen. Det finnes ingen sletteregel.
- `supabase/migrations/202612030002_sanntid.sql:8-10` -- slettinger på tabeller med RLS sendes ikke i sanntid.
- `src/lib/joinTrip.js` + `tests/joinTrip.test.js:49` -- testen sammenligner hele objektet, så `field` legges bare på når det er satt.
- `src/context/TripContext.jsx`:
  - `:78` -- `refresh()` tømmer `setError`.
  - `join` kaster `new Error(result.message)`.
  - `:348-349` -- `moveMember` med `refresh` i `finally`.
  - `:407-411` -- `value`.
- `src/pages/Welcome.jsx:47-48,65` -- feilen går i dag til felles `setError`.
- `src/lib/api.js:124` -- `removeRecord` brukes også for program, poster og bilder. Den skal ikke endres.
- `src/pages/Admin.jsx:20,73` og `src/components/admin/TeamsTab.jsx` -- `removeMember` sendes ned. Mønsteret for bekreftelse og `row-buttons` finnes i `CheckpointsTab.jsx:92-93`.
- `src/lib/teams.js` -- `applyMove` gir `{ members, changed, error }`. TripContext importerer den med alias.
- `src/pages/Gallery.jsx:36-37` -- faller tilbake til «Arrangør» for ukjente opplastere.
- `scripts/test-migrasjoner.mjs` (PGlite) og `tests/live/join.live.js` -- mønstrene for testene.
- `e2e/endringer.e2e.js:78` -- steg 4.1. Deltakerfanen spiller første deltaker (`core.js:69`).

## Tasks & Acceptance

**Execution:**
- [x] `supabase/migrations/202612090001_deltaker_dubletter.sql` -- en navnenøkkel i `private` og ny `join_trip` etter reglene over (samme `revoke`/`grant`). `revoke update` og deretter `grant update (team_id)` på `trip_members`. `grant delete` og policyen `members_delete … using ((select private.is_organizer(trip_id)) and role = 'participant')`. Kommentarhode.
- [x] `src/lib/joinTrip.js` + test -- `NAME_TAKEN`, oversettelse, `field: 'name'` for NAME og NAME_TAKEN. `validateJoin` slår sammen indre mellomrom.
- [x] `src/context/TripContext.jsx` + `src/pages/Welcome.jsx` -- `join` kaster en feil med `field`. Welcome har feltfeilen i egen tilstand med id, `aria-describedby` og `aria-invalid`, setter fokus på feltet og tømmer feilen når navnet endres. Andre feil vises som før.
- [x] `src/lib/teams.js` + test -- `removeMember(members, id)` gir `{ members, changed, error }` og avviser arrangør og ukjent id. `memberDetails(member, submissions)` gir «ble med kl. 14.02 · 2 innsendinger», med dato når det ikke er i dag.
- [x] `src/lib/api.js` -- egen funksjon som sletter med `.select('id')` og kaster feilen fra matrisen ved 0 rader.
- [x] `src/context/TripContext.jsx` -- `removeMember(memberId)`: bare for arrangør. Demo bruker hjelperen, live bruker api-funksjonen, `refresh` kjøres i `finally`. Legges i `value`.
- [x] `src/pages/Admin.jsx` + `src/components/admin/TeamsTab.jsx` -- radene viser detaljene. «Fjern» med `window.confirm('Fjerne <navn> (<detaljer>) fra turen? Laget beholder poengene og innsendingene. <navn> kan bli med igjen med turkoden.')`. Ingen knapp på arrangørrader. Trykkflaten er minst `--tap-min`.
- [x] `src/pages/Gallery.jsx` -- en opplaster som ikke er medlem, vises som «Arrangør» bare når det er demoarrangøren, ellers som «Tidligere deltaker».
- [x] `scripts/test-migrasjoner.mjs` -- alle radene i matrisen som gjelder databasen.
- [x] `tests/live/members.live.js` -- de samme radene mot Supabase. Ingen forventning om sanntidshendelse. Opprydding som i `join.live.js`.
- [x] `e2e/endringer.e2e.js` (etter steg 4.1) -- arrangøren fjerner en annen deltaker enn den deltakerfanen spiller, og deltakeren forsvinner fra lagsiden. Siste steg fjerner deltakeren fanen spiller, og fanen går tilbake til rollevalg.
- [x] `README.md` -- under «Utlogging for deltakere»: migrasjonen og `db push` før utlegging, fjerning i Admin, og at fjerning ikke vises i sanntid.

**Acceptance Criteria:**
- Given migrasjonen er kjørt, when en som har mistet innloggingen skriver navnet sitt, then lages ingen ny rad, og meldingen forteller hen hvordan hen kommer tilbake.
- Given demo-modus, when testpakken kjøres, then består `npm test`, `npm run build`, `npm run test:e2e` og `node scripts/test-migrasjoner.mjs`.

## Review Triage Log

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|---|
| 1 | verification-gap | `removeTripMember` (sletting i live, 0 rader gir GONE) kjøres ikke av noen test | medium | Forhåndsverifisert: live-testen kopierer spørringen | patch (`removeTripMemberWith` med test) |
| 2 | verification-gap + blind | Feltfeilen i Welcome (navn i bruk) er ikke testet i grensesnittet | medium | Skjemaet finnes bare i live, og e2e kjører i demo | defer |
| 3 | verification-gap | «Arrangør» for demoarrangørens bilder i galleriet er ikke testet | low | `uploaderName` var privat i siden | patch (flyttet til core.js med test) |
| 4 | verification-gap | At arrangørraden mangler «Fjern», er ikke testet | low | Gjelder bare live. Hjelperen og RLS stopper fjerningen | defer |
| 5 | blind + edge | Mønsteret for blanke tegn er usynlige tegn kopiert tre ganger, og tegn med null bredde eller full bredde gir en annen nøkkel | medium | Den som leser migrasjonen, kan ikke kontrollere mønsteret, og «Kevin» med U+200B slipper gjennom | patch (`\u`-escapes, NFKC i nøkkelen, formattegn fjernes) |
| 6 | blind | Store og små bokstaver virker bare for Æ, Ø og Å | false | Supabase har `en_US.UTF-8`. `lower('ANDRÉ ÄNNE ØYSTEIN')` ga «andré änne øystein» (lest 9. desember) | avvist |
| 7 | blind | Navnet lagres ikke i NFC, så lengdesjekkene kan gi ulikt svar | low | En dekomponert «Å» lagres som to kodepunkter | patch (sammen med 5) |
| 8 | blind | Like navn gir like `aria-label` i Lag, nettopp når det finnes dubletter | medium | Tre «Kevin» gir tre «Fjern Kevin» | patch |
| 9 | blind | Bekreftelsen i demo sier «bli med igjen med turkoden», men demo har ingen turkode | low | Demo bruker en liste over medlemmene | patch |
| 10 | blind | Bekreftelsen sier ikke hvilket lag deltakeren var på | low | Etter fjerningen finnes laget ingen steder | patch |
| 11 | blind + edge | Feilen ved navnefeltet leses ikke opp når feltet alt har fokus | medium | `focus()` gjør ingenting, og `role="alert"` mangler | patch |
| 12 | blind | `write` og `destroy` gjør fortsatt om `members` til `trip_members` | low | Ingen kaller dem slik. `destroy('members')` ville gått forbi vakten for arrangøren | patch (tilordningen fjernet) |
| 13 | blind + edge | En fjernet deltaker med appen åpen får generelle eller tekniske feil | medium | Stemmer, men specen godtar at ingenting skjer før neste lasting | defer |
| 14 | blind | Personvernavsnittet i README nevner ikke bildene til en fjernet deltaker | low | Arrangøren kan slette dem, og de slettes etter 30 dager | patch (README) |
| 15 | blind | Mellom `db push` og ny utlegging gir den gamle klienten en generell melding | low | `joinErrorText` i den gamle klienten kjenner ikke meldingen | patch (README) |
| 16 | blind | Akseptkriteriene i specen dekker ikke fjerningen | – | Avvist: rettingen er å endre specen | avvist |
| 17 | blind | Misvisende navn og oppsett i testene | low | Brukere som ikke brukes, feil variabelnavn, og en sjekk som ikke stemmer med meldingen | patch |
| 18 | blind | `memberDetails` formaterer datoer for hånd | false | Ingen feil oppstår. Formatet «kl. 14.02» er bevisst | avvist |
| 19 | edge | Arrangøren sletter en rad mellom `select` og `update` i `join_trip` | low | Svært sjeldent. Følgen er at deltakeren blir med på nytt, og rettingen legger til en gren | avvist |

Patchene er gjort. Deretter besto `npm test` (1042), `npm run build`, `node scripts/test-migrasjoner.mjs` (47) og `npm run test:e2e` (73). `npm run sync:edge` oppdaterte `supabase/functions/_shared/core.js` med `uploaderName`, som Edge-funksjonene ikke bruker. Live-testen gjenstår til etter `db push`.

## Verification

**Commands:**
- `npm test`, `npm run build` og `npm run test:e2e` -- expected: alle består
- `npm install --no-save @electric-sql/pglite && node scripts/test-migrasjoner.mjs` -- expected: alle sjekker består
- `npm run test:live` -- kjøres av Stian etter `db push`

**Manual checks (if no CLI):**
- Stian leser migrasjonen før `npx supabase db push`.
