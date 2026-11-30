# Lengdegrense og oppdaterte dokumenter

## 2026-11-30 kl. 19:52 — Kevin Renå

### Oppgave
Oppdatere dokumentene etter mergingen av Supabase-arbeidet og legge inn lengdegrensen fra gjennomgangen.

### Plan
- Test først, så grensen i `validateTripRequest` og synk til Edge Function. Oppdatere dokumentene og kontrollere alt i en ren klon.

### Resultat
- Branch `grense-og-dokumenter`, commit `2282cc5` og en commit med testtall. Destinasjon høyst 200 tegn (ny), beskrivelse 4000, begge målt på teksten slik den sendes. Gjennomgangen overså at mellomrom rundt teksten kom forbi grensen for beskrivelsen.
- Grense per bruker er ikke laget.
- Oppdatert: SENSOR.md, README, docs/app-oppsett.md, TODO.md og docs/START_LOKALT.md (erstattet av henvisninger). Rapporten til Stian er merket som historisk. Det som gjelder live-testing, bygger på Stians PR-er og logger; jeg har ikke kjørt live-testene.
- Ren klon: 896 enhetstester, bygg, 42 av 42 nettlesersteg, sensorprotokollen 5 av 5 og `npm run dev` svarte. Ingen reviewere har sett på endringen.
- Lukker punktet om utdaterte dokumenter.
- Etter ønske: pushet og merget inn i `main` med PR #36. 896 enhetstester, bygg og 42 av 42 nettlesersteg grønne rett før push.

### Åpne punkter
- KI-funksjonen må legges ut på nytt i Supabase før lengdegrensen gjelder der (`npm run sync:edge` og `npx supabase functions deploy generate-trip`).
