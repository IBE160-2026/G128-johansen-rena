# Ytelse og tilgjengelighet, 3. desember 2026

Måling for Story 7.2 og NFR7 (SM-7): Largest Contentful Paint på I dag-fanen under 3 sekunder, median av tre målinger, og en gjennomgang av tilgjengeligheten. Råtallene ligger i [ytelse-og-tilgjengelighet-2026-12-03.json](ytelse-og-tilgjengelighet-2026-12-03.json). Målingene kan gjentas med [scripts/lighthouse-maaling.mjs](../../scripts/lighthouse-maaling.mjs).

## Metode

- Lighthouse 13.7.0 og Chrome 158 på en av gruppens maskiner (macOS).
- Mobilprofil: skjerm 390 × 844, simulert «Slow 4G» (RTT 150 ms, 1 638 kbit/s) og 4× tregere prosessor. Dette er Lighthouse sin standardstruping for mobil, og vi regner den som «4G-struping» i kravet.
- Produksjonsbygget (`npm run build`) servert med `vite preview`, i demomodus, som første deltaker i prøveturen.
- Kald cache: en ny Chrome-profil for hver måling, og nettverkscachen tømt rett før. Målingen gjøres i samme fane som rollen settes i, ellers måler Lighthouse velkomstsiden (det skjedde ved første forsøk, og de tallene er forkastet).
- Skrifter fra Google Fonts og kartfliser hentes fra nettet som vanlig.

## Resultat: I dag-fanen

| Måling | LCP | Ytelse | Tilgjengelighet |
|---|---|---|---|
| 1 | 1 758 ms | 0,99 | 1,00 |
| 2 | 1 682 ms | 0,99 | 1,00 |
| 3 | 1 683 ms | 0,99 | 1,00 |
| **Median** | **1 683 ms** | | |

Kravet er under 3 000 ms. **Oppfylt.** LCP-elementet er overskriften i hovedinnholdet.

## Tilgjengelighet per side (Lighthouse, automatiske kontroller)

| Side | Score | Gjenstår |
|---|---|---|
| I dag, Program, Ledertavle, Laget, Bilder | 1,00 | |
| Admin, Mine turer, Ny tur | 1,00 | |
| Start og velkomstsiden | 1,00 | |
| Kart | 0,96 | to postmarkører ligger delvis oppå hverandre (for liten avstand mellom trykkflater) | **Rettet:** markørene skyves fra hverandre (`src/lib/markerSpread.js`), ny måling gir 1,0.

Utkast, delingssiden og innsendingsvinduet er ikke målt med Lighthouse. Størrelsen på trykkflatene (minst 48 px) og sidelengs rulling testes i `e2e/utseende.e2e.js`.

### Funnet og rettet 3. desember

Første måling ga 0,90–0,98. Rettet:

- **Overskriftsrekkefølge** (alle deltakersider): `h3` kom rett under `h1`. De 28 overskriftene er nå `h2`, med klassen `h3` slik at de ser ut som før. Alle 23 sider ble sammenlignet piksel for piksel før og etter, uten forskjell.
- **Kontrast:** poengmerket «+10 P» (4,36:1) og dagfanene i Program (4,3:1) er mørknet til 5,9:1 og 5,4:1.
- **Hovedområde:** velkomstsiden manglet `<main>`.

## Hva målingen ikke dekker

- Lighthouse sine automatiske kontroller finner bare en del av tilgjengelighetsfeilene. Ingen har prøvd appen med skjermleser eller bare med tastatur.
- Målt på localhost, med simulert struping, ikke mot en publisert adresse eller på en ekte telefon i felt.
- Bare I dag-fanen er målt for ytelse. Bygget varsler om én JavaScript-fil på 575 kB (177 kB komprimert). Vi har ikke undersøkt hva den består av.
- Live-modus er ikke målt.
