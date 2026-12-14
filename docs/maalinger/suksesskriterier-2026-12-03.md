# Suksesskriteriene, 3. desember 2026

Måling for Story 7.3 av suksesskriteriene i [PRD §7](../../planning-artifacts/prds/prd-G128-johansen-rena-2026-10-11/prd.md). Målingen ble først gjort i demomodus 3. desember. Testen med personer og felttesten med GPS er lagt til 14. desember. Råtallene ligger i [suksesskriterier-2026-12-03.json](suksesskriterier-2026-12-03.json), og målingen kan gjentas med [scripts/maal-suksesskriterier.mjs](../../scripts/maal-suksesskriterier.mjs).

## Oversikt

| | Krav | Målt | Status |
|---|---|---|---|
| SM-1 | Under 30 min fra beskrivelse til publisert deltakerside | Demo: systemtid 2,1 s. Test med tre personer i live med ekte KI: omtrent 6 min, og selve genereringen tok omtrent 1 min | Oppfylt |
| SM-2 | 100 % av viste utkast validerer, og ≥ 80 % lykkes etter nytt forsøk med ekte KI | Mock: 1 323 av 1 323. Ekte KI: ingen feil i testen med personer, men loggen er ikke talt opp | Delvis målt |
| SM-3 | 100 % av postene i testdata ligger innenfor turens område | Prøveturen 6 av 6, mock-utkast 41 av 41 | Oppfylt for testdataene |
| SM-4 | 100 % av de deterministiske testene, og > 80 % i felttest med GPS | 37 av 37 enhetstester og 192 av 192 posisjoner. Felttest i Oslo 9. desember: alle fire geolåste poster låste opp innenfor sonen, og ingen åpnet seg utenfor. Antall forsøk er ikke notert | Oppfylt i tester. Felttesten ga ingen feil, men uten prosent |
| SM-5 | Ledertavlen oppdateres innen 5 s etter godkjenning | Demo: 10 ms (median) etter at godkjenningen er lagret. Live: live-testen for innen 5 s besto 3. desember, men tiden er ikke målt med flere kjøringer | Oppfylt i demo, bestått i live-testen |
| SM-6 | > 60 % av KI-postene beholdes uten redigering | 3 av 5 poster beholdt (60 %). Én fikk ny plassering og én ny oppgave | Akkurat på grensen, ikke over |
| SM-7 | LCP på I dag under 3 s | 1 683 ms (median av 3), [egen måling](ytelse-og-tilgjengelighet-2026-12-03.md) | Oppfylt |
| SM-8 | Kjerneflyten kjører i demo uten eksterne kontoer | Uten `.env`, 0 konsollfeil, ingen kall til andre tjenester enn skrifter | Oppfylt |

## Miljø

macOS 26.7, Chrome 158 (headless), Node 26.12. Vite i utviklingsmodus på `127.0.0.1`, demomodus uten `.env`. Skrifter fra Google Fonts og kartfliser blokkeres, som i nettlesertestene. Målt 3. desember 2026 på en av gruppens maskiner.

## SM-1: tid fra beskrivelse til publisert tur

Tre fiktive turer, laget i nettleseren fra «Lag utkast» til en deltaker har åpnet turen på `/t/<slug>`:

| Tur | Dager | Lag | Poster | Til utkast | Publisering | Til deltakersiden | Totalt |
|---|---|---|---|---|---|---|---|
| Bergen | 2 | 3 | 4 | 1,61 s | 0,09 s | 0,44 s | 2,14 s |
| Roma | 3 | 4 | 6 | 1,60 s | 0,09 s | 0,40 s | 2,09 s |
| Tromsø | 1 | 2 | 2 | 1,60 s | 0,09 s | 0,40 s | 2,09 s |

Mock-KI-en venter med vilje 0,5 s per steg, så utkastet tar 1,6 s.

**Test med personer (live med ekte KI, meldt av Kevin 14. desember):** Tre personer, to med teknisk bakgrunn og én uten, laget og publiserte en tur etter [protokollen](../testprotokoller/testpersoner.md). Det tok omtrent 6 minutter fra beskrivelse til publisert tur, og selve genereringen med Claude tok omtrent 1 minutt. Tiden avhenger mest av hvor mye personen endrer i utkastet. Ingen trengte hjelp.

- **SM-1:** oppfylt. Omtrent 6 minutter er godt under kravet på 30 minutter.
- **NFR9:** oppfylt. Personen uten teknisk bakgrunn laget og publiserte turen uten hjelp.
- **Ikke notert:** tid per person med klokke. Tallet over er et omtrentlig anslag.

## SM-2: utkast som validerer

- **Mock-delen:** 1 323 forespørsler med 1–7 dager, tomt eller 1–6 lag, tomt eller 1–12 poster og 6, 12 eller 30 deltakere, bygget med samme funksjon som skjemaet (`buildTripRequest`). Alle ga et utkast, og alle 1 323 validerer med `validateTrip`.
- **Hvorfor tallet er 100 % også med ekte KI:** Appen viser aldri et utkast som ikke validerer. `generateDraft` (demo) og `generate-trip` (live) gir en feilkode i stedet, og live prøver én gang til med feilene (enhetstestene i `tests/generate.test.js` og `tests/aiDraft.test.js`).
- **Ikke målt:** Andelen som lykkes på første forsøk og etter nytt forsøk med ekte KI (målet er minst 80 %). Mock-utkastene bygges av prøveturen og sier ingenting om dette.
- **Første ekte kall (3. desember kl. 21:07):** En stor bestilling (Bergen, 3 dager, 24 deltakere, 6 lag og 12 poster) ga et gyldig utkast på første forsøk etter 23,1 s. Loggen viser `"mock":false` og `attempts` 1.
- **Testen med personer (14. desember):** Alle tre fikk et utkast, uten feilmelding. Andelen på første forsøk og etter nytt forsøk er ikke talt opp fra loggen i Supabase (Edge Functions → `generate-trip` → Logs, linjene «generate-trip forsøk»). Kravet om minst 80 % er derfor ikke målt.

## SM-6: KI-poster som beholdes uten redigering

Talt opp for alle tre turene samlet i testen med personer 14. desember (meldt av Kevin). En post er beholdt når tittel, oppgave, poeng og plassering er uendret fra utkast til publisering.

| Poster | Beholdt | Endret plassering | Endret oppgave |
|---|---|---|---|
| 5 | 3 | 1 | 1 |

3 av 5 er 60 %. Kravet er over 60 %, så resultatet er akkurat på grensen og ikke over. Utvalget er lite, og én post mer eller mindre flytter tallet med 20 prosentpoeng. Den flyttede posten stemmer med funn 1 fra Oslo-testen: KI-en plasserer ikke alltid postene presist. Derfor sier utkastet nå at plasseringene kan være unøyaktige, og arrangøren kan flytte dem i kartet.

## SM-3: postene ligger innenfor turens område

- **Prøveturen:** 6 av 6 poster innenfor området (radius 6 000 m). Den som ligger lengst unna, er 3 798 m fra midtpunktet.
- **Mock-utkast:** 41 av 41 poster innenfor, fra utkast med 1–12 poster.
- **Hvordan kravet holdes:** `validateTrip` avviser en post utenfor området, så utkastet kan ikke publiseres. Kartvelgeren avviser et punkt utenfor området (`tests/pickLocation.test.js`). Arrangøren ser og kan endre området i Utkast før publisering.
- **Ikke målt:** Utkast fra ekte KI.

## SM-4: opplåsing ved posisjon

- **Enhetstester:** 37 av 37 i `tests/unlock.test.js` og `tests/geo.test.js` består. De dekker midt på posten, innenfor, nøyaktig på radius, rett utenfor og langt unna.
- **Rutenett:** De fire geolåste postene i prøveturen, 8 retninger og 6 avstander (0, halve radius, radius − 0,5 m, radius + 0,5 m, dobbel radius og 1 km). Alle 192 gir riktig svar.
- **Felttest med ekte GPS (9. desember, Grünerløkka i Oslo, iPhone og live på Vercel):** Turen hadde fire geolåste poster og én åpen post. Alle de geolåste postene låste opp slik det var tenkt så snart laget var innenfor sonen, og den åpne posten virket. Gruppen prøvde å åpne postene utenfor radius, og det gikk ikke. Det ga ingen falske opplåsinger. Ingen post trengte ekstra margin for GPS-feil.
- **Ellers prøvd i samme test:** Arrangøren flyttet en post fra Admin mens turen pågikk, så en post som står feil sted, kan rettes underveis. Arrangøren godkjente og avviste innsendinger, og begge deler virket. Innsendinger fra ulike enheter og bildefunksjonen virket etter rettelsene i PR 81 og 82.
- **Ikke notert:** antall forsøk og GPS-nøyaktighet per forsøk, slik protokollen ber om. Derfor finnes det ingen prosent å sammenligne med kravet om > 80 %.

## SM-5: ledertavlen etter godkjenning

10 kjøringer, hver i en ny nettleserøkt. Deltakeren og arrangøren er i hvert sitt synlige vindu i samme nettleser, slik to faner brukes i demo. Deltakeren sender inn et bilde, åpner Ledertavle, og arrangøren godkjenner. Tiden noteres i nettleseren: når arrangøren trykker «Godkjenn», når godkjenningen er lagret, og når lagets nye poeng står på ledertavlen hos deltakeren.

| | Median | Høyest |
|---|---|---|
| Fra lagret godkjenning til poengene vises | 10 ms | 17 ms |
| Fra trykk på «Godkjenn» til poengene vises | 5 035 ms | 5 038 ms |

Tallene har en usikkerhet på omtrent 10 ms.

**Tolkning:** Beslutningen sendes først etter angrefristen på 5 s (EXPERIENCE.md, Godkjenningskort), og «Angre» i den tiden gjør at ingenting skjer. Regner vi godkjenningen fra når den er lagret, er kravet oppfylt med god margin. Regner vi fra trykket, tar det 5,0 s, akkurat over kravet, og det følger av angrefristen og ikke av synkroniseringen. Gruppen bestemte 3. desember at kravet regnes fra lagret godkjenning (PRD §8 punkt 14).

**Live:** `tests/live/submissions.live.js` (godkjenning innen 5 s fra lagret godkjenning) og `tests/live/join.live.js` (endret beskjed innen 5 s) besto mot Supabase 3. desember, 51 av 51 ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51)). Den første kjøringen, rett etter migrasjonen for sanntid, ga én feil: en endring kom ikke fram innen 5 s. Testen besto alene tre ganger (under 1 s) og i en ny full kjøring. Live-testen sjekker bare grensen og gir ikke en median som i demo.

## SM-8: demo uten eksterne kontoer

- Ingen `.env`, altså ingen Supabase og ingen Claude-nøkkel.
- Målingen over kjører med 0 konsollfeil og uten kall til andre adresser enn appen selv. Det samme sjekkes i fem av nettlesertestene (mobilflyten, endringer, publisering, utseende og lokalnett), og alle 64 stegene kjører uten `.env`. Skrifter og kartfliser blokkeres, og kjerneflyten virker likevel. Kartet vises da uten bakgrunn.
- Bare `fonts.googleapis.com` ble forsøkt i denne målingen. Kartfliser hentes når Kart åpnes.

## Det som gjenstår for Story 7.3

Protokollene ligger i [felttest-gps.md](../testprotokoller/felttest-gps.md) (SM-4) og [testpersoner.md](../testprotokoller/testpersoner.md) (SM-1, NFR9, SM-2 og SM-6).

- SM-1 og NFR9 er målt i testen med personer 14. desember, men med omtrentlig tid.
- SM-2: andelen på første forsøk og etter nytt forsøk er ikke talt opp fra loggen.
- SM-6: 3 av 5 poster beholdt, altså 60 %. Det er akkurat på grensen og ikke over kravet.
- SM-4: felttesten er gjort (9. desember, bare iPhone), men uten tall per forsøk.
- Chrome på Android prøves ikke på en fysisk telefon, av samme grunn. Avgrensningen står under «Kjente begrensninger» i [SENSOR.md](../../SENSOR.md).
- SM-5 i live: grensen på 5 s er bestått i live-testen. En måling med flere kjøringer, som i demo, er ikke gjort.
