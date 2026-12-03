# Epic 7 Context: Løsningen kan verifiseres og leveres

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Sensor skal kunne kjøre og vurdere hele løsningen ved å følge README: kjerneflyten i demo-modus uten eksterne kontoer, målte resultater for suksesskriteriene SM-1 til SM-8, og en live-versjon på Vercel og Supabase som kan brukes på en ekte tur fra mobil. Epicen legger ikke til nye funksjonelle krav. Den verifiserer de ikke-funksjonelle kravene (NFR1–NFR10) og gjør løsningen klar til levering og eksamensdemo. Deploy er nødvendig for demo på mobil, fordi geolokasjon krever HTTPS.

## Stories

- Story 7.1: Kjerneflyten testes ende til ende
- Story 7.2: Tilgjengelighet, tekst og feltkvalitet er kontrollert
- Story 7.3: README og måling av suksesskriterier
- Story 7.4: Live-oppsett og deploy

## Requirements & Constraints

- **Demo uten kontoer (SM-8):** `npm install && npm run dev` på localhost skal holde for å kjøre hele kjeden uten nøkler: rollevalg, Lag utkast (mock), publiser, deltaker blir med, simulert opplåsing, bilde som svar, godkjenning i en annen fane og ledertavle oppdatert uten innlasting. En endring underveis (bytte sted på en programpost) skal vises i deltakerfanen med «Endret»-merke.
- **Testprotokoll:** Hvert steg i README-protokollen har et forventet resultat. Gruppen kjører den på én mobil og én PC før levering.
- **Suksesskriterier som skal måles og dokumenteres i en tabell, med målemetode for hvert:**
  - SM-1: fra prompt til publisert deltakerside på under 30 min, målt med 2–3 fiktive turer.
  - SM-2: 100 % av viste eller lagrede utkast validerer. Første forsøk, etter nytt forsøk og aksepterte utkast rapporteres hver for seg, målt på ekte KI-output og ikke mock (mål: minst 80 % etter nytt forsøk).
  - SM-3: 100 % av postene i testdata ligger innenfor turens område.
  - SM-4: 100 % riktig i deterministiske opplåsingstester (innenfor, på og utenfor radius), og over 80 % i felttest med ekte GPS. Protokollen dokumenteres: enheter, antall forsøk, nøyaktighet og falske opplåsinger.
  - SM-5: ledertavlen oppdateres innen 5 s etter godkjenning.
  - SM-6: over 60 % av KI-genererte poster beholdes uten redigering, talt på de samme turene som SM-1 og på ekte KI.
  - SM-7: median LCP under 3 s for I dag-fanen. Måles tre ganger med Lighthouse i mobilprofil med 4G-struping og kald cache på produksjonsbygget, og alle målingene lagres.
  - SM-8: se over.
- **Brukbarhet (NFR9):** Én person uten teknisk bakgrunn lager og publiserer en tur uten hjelp, og observasjonene noteres.
- **Tilgangstest live:** Med to arrangører og to turer skal ingen få lese- eller skrivetilgang til den andre turen. Testen dekker direkte tabellkall, `team_scores`, `join_trip`, RLS for innsendinger og Storage, og resultatet dokumenteres.
- **Personvern (NFR10):** Posisjon lagres aldri som historikk, og bilder er bare tilgjengelige for deltakerne på turen.

## Technical Decisions

- **To miljøer, ikke staging:** `demo` (lokal, standard for sensor) og `live` (ett Supabase-prosjekt og Vercel). Modus avgjøres av om `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY` er satt, og leses bare i `src/lib/supabase.js`. Merk: Story 7.4 nevner `VITE_APP_MODE=live`, som ikke stemmer med denne regelen. Sjekk koden og rett enten storyen eller README.
- **Live-oppsett:** Migrasjonene i `supabase/migrations/` er den eneste kilden til skjemaet. Edge Functions (`generate-trip`, og `regenerate-part` hvis Epic 6 er levert) deployes, og Claude-nøkkelen settes som Supabase-secret (`supabase secrets set`). Den private bucketen `trip-media` opprettes. Frontenden er en statisk Vite-build på Vercel.
- **Hemmeligheter:** Serverhemmeligheter som `ANTHROPIC_API_KEY` har aldri `VITE_`-prefiks og står aldri med verdi i `.env.example`. Produksjonsbygget skal sjekkes for at det ikke inneholder dem.
- **Testoppsett:** Rene funksjoner testes med `node:test` (`npm test`). Flyter testes manuelt etter testprotokollen i README. Arkitekturen sier ingen Playwright, men nettlesertestene fra Epic 4 ligger i repoet som grunnlag for 7.1. Tilgangsregler testes med en live-integrasjonstest mot et eget Supabase-prosjekt.
- **Sanntid:** Supabase Realtime i live og `BroadcastChannel` mellom faner i demo, som signal om å hente på nytt.
- Drift bruker standardloggene i Supabase og Vercel. Det kreves ingen ekstra overvåking i V1.

## UX & Interaction Patterns

- Gjennomgangen i 7.2 dekker alle flater: hver tilstand i State Patterns finnes (tomt, genererer, feil, posisjon nektet, unøyaktig posisjon, låst og opplåst post, sender, uten nett, venter, godkjent, avvist, ingen ventende, endret, deaktivert, demo-modus).
- Mikrotekst følger Voice and Tone: «du», korte hele setninger og ingen tekniske ord (JSON, API, geofencing, statuskoder).
- Tilgjengelighetsgulvet: etiketter med rolle og tilstand, status aldri bare med farge, `aria-live="polite"` på ledertavle og innsendingsstatus, ingen radanimasjon ved redusert bevegelse, trykkflater på minst 48 × 48 px, synlig fokus i leserekkefølge, og postlisten som alternativ til kartet.
- Feltkvalitet: høy kontrast i sollys, program og poster mellomlagret etter første lasting, og posisjon spores bare mens Kart eller Post er åpen. Deltakerflatene skal fungere på 360–430 px, i siste Safari på iOS og Chrome på Android.

## Cross-Story Dependencies

- 7.3 (README og SM-tabellen) samler protokollen fra 7.1, Lighthouse-målingene fra 7.2 og live-stegene fra 7.4.
- SM-2, SM-6 og SM-1 krever ekte KI-kall, og SM-4 felttest og NFR9 krever live-deploy på HTTPS. De er derfor avhengige av 7.4. I tillegg er det ekte KI-kallet i `generate-trip` ikke prøvd ennå.
- 7.4 gjentar flyten fra 7.1 manuelt på to mobiler i live.
- Epic 6 (regenerering) er ikke startet. Protokollen og deployen må enten ta den med eller si tydelig at den ikke er levert.
