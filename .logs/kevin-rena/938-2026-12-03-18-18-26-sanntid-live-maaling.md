# Sanntid i live: måling og henting etter brudd

## 2026-12-03 kl. 18:18 — Kevin Renå

### Oppgave
Kevin la inn `.env` med Supabase-nøklene og ba meg kjøre live-testene. Etterpå ba han meg også rette `TripContext.jsx`, men ikke røre noe som har med Vercel å gjøre, fordi Stian jobber med det (Story 7.4).

### Plan
- Kjøre `npm run test:live` og finne årsaken til at sanntid av og til feilet (50/51, slik Stian også fikk).
- Prøve med egne skript mot `tripbuilder-ai`. Skriptene er slettet etterpå, og testdataene er ryddet.
- Rette målingen i live-testene og hullet i appen.

### Resultat
- **Første kjøring:** 50/51. Sanntid på `trips` kom ikke innen 5 s i `join.live.js`.
- **Forsøk:** 24 endringer, sendt som arrangør og som deltaker, kom alle fram etter 24–500 ms. Supabase sender `SUBSCRIBED` og deretter systemmeldingen `{extension: 'postgres_changes', status: 'ok'}` cirka 30 ms senere.
- **Årsaken var målingen:** Testene startet klokka før de koblet til, så tilkoblingstiden (opptil 1,5 s, mer når seks filer kjører samtidig) ble regnet med i kravet på 5 s. RLS-testen for en som er tatt ut av turen, kunne bestå uten å ha prøvd noe hvis tilkoblingen var treg.
- **Hullet i appen:** En endring mens deltakeren var frakoblet, kom aldri fram etter at forbindelsen var tilbake. Ved ny tilkobling sendes systemmeldingen igjen.
- **Rettet (a14a7d7, branch `sanntid-live-maaling`):**
  - `src/lib/liveChannel.js` (`isChangesReady`). `TripContext.jsx` henter turen på nytt når kanalen lytter, første gang og etter brudd.
  - `tests/live/realtimeWait.js` (`ready` og `listen`) brukes i `join.live.js` og `submissions.live.js`. Klokka starter rett før endringen sendes, og tilkoblingstiden skrives ut for seg.
  - `tests/live/anonSkip.js`: når grensen for anonyme innlogginger per time er nådd, sier testene det i stedet for «ikke slått på». `generate.live.js` hopper over i stedet for å feile.
  - README (sanntidsdelen) har fått én setning om dette. Den nye fila står i `PURE` i purity-testen.
- **Grensen i Supabase:** Mine gjentatte kjøringer brukte opp grensen for anonyme innlogginger per IP-adresse per time. Kevin byttet til delt internett.
- **Etter rettingen:** `test:live` ga 51/51 to ganger. Tilkobling 328 ms, beskjed 136 ms, lagflytting 228 ms og godkjenning 478 ms.
- **Ellers:** `npm test` 946/946, bygget OK, e2e 64/64 (kjørt med `.env` lagt til side, siden e2e skal kjøre i demo). Ingen endringer i noe som har med Vercel å gjøre.

### Åpne punkter
- Hentingen ved ny tilkobling er ikke prøvd i nettleseren i live-modus. Prøv den sammen med deltakerflyten for hånd.
- `.env.example` er slettet i Kevins arbeidskopi (trolig ved et uhell da `.env` ble laget). Den er ikke med i commiten og må hentes tilbake med `git checkout -- .env.example`.
