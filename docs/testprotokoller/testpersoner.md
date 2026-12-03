# Test med personer (SM-1, NFR9, SM-2 og SM-6)

Protokoll for kravene som må måles med personer og ekte KI (PRD §7 og Story 7.3):

- **SM-1 og NFR1:** Tiden fra beskrivelse til publisert, fungerende deltakerside er under 30 minutter uten manuell koding, målt med 2–3 fiktive turer.
- **NFR9:** Én person uten teknisk bakgrunn har laget og publisert en tur uten hjelp, og observasjonene er notert.
- **SM-6 og NFR6:** Over 60 % av KI-postene beholdes uten redigering, talt opp for de samme turene.
- **SM-2:** Andelen genereringer som lykkes på første forsøk og etter ett nytt forsøk (målet er minst 80 % etter nytt forsøk).

Systemtiden i demo er målt i [suksesskriterier-2026-12-03.md](../maalinger/suksesskriterier-2026-12-03.md) (2,1 s). Her måles tiden en person bruker.

## Forutsetninger

- **Live-modus med ekte Claude-nøkkel.** SM-2 og SM-6 skal måles på ekte KI-output. I demo bygger mock-KI-en alltid prøveturen i Budapest uansett hva personen skriver, så tiden i SM-1 blir urealistisk lav. Kan vi ikke bruke en nøkkel, gjør vi SM-1 og NFR9 i demo og skriver det i resultatet.
- **En konto per person**, opprettet på forhånd, så innloggingen ikke er en del av tiden. Grensen er 10 utkast per konto.
- **Logg av forsøkene for SM-2.** `generate-trip` logger én linje per kall: `generate-trip forsøk {"outcome":"ok","attempts":1,"mock":false}`. `outcome` er `ok`, `validation_failed` (avvist også etter nytt forsøk) eller `ai_error` (med `code`), og `attempts` er 1 eller 2. Linjen har ingen tekst fra turen og ingen bruker-id. Les den i Supabase under Edge Functions → generate-trip → Logs, og søk etter «generate-trip forsøk». Tell bare linjer med `"mock":false`. Funksjonen må være lagt ut på nytt etter denne endringen (`npm run sync:edge` og `npx supabase functions deploy generate-trip`).
- En telefon til å åpne deltakersiden.

## Personer og turer

- **2–3 personer** som ikke har vært med på å lage appen. Minst én skal være uten teknisk bakgrunn (NFR9).
- Kall dem Person A, B og C i notatene. Spør om de vil være med, og fortell at vi måler appen og ikke dem. Ingen navn, bilder eller opptak lagres.
- Hver person får ett **turkort** med fakta, så turene kan sammenlignes. Personen skriver beskrivelsen selv, med egne ord.

| Kort | Fakta |
|---|---|
| 1 | Firmatur til Bergen for 12 personer, 2 dager, 3 lag, 4 poster. Ønsker fjelltur, fiskemarked og middag |
| 2 | Venneturen til Roma for 20 personer, 3 dager, 4 lag, 6 poster. Ønsker byvandring og felles middag |
| 3 | Utdrikningslag i Tromsø for 6 personer, 1 dag, 2 lag, 2 poster. Rebus på dagtid og middag om kvelden |

## Gjennomføring

Én observatør per person. Observatøren tar tiden og noterer, men hjelper ikke.

1. Personen er logget inn og står på Mine turer. Observatøren gir turkortet og sier bare: «Lag denne turen og gjør den klar for deltakerne.»
2. **Start klokka** når personen trykker «Ny tur».
3. Noter tiden når utkastet er klart, når turen er publisert, og når deltakersiden er åpen på telefonen (lenken eller QR-koden, bli med med navn, programmet vises). **Stopp klokka** da.
4. Står personen fast i mer enn 2 minutter, kan observatøren hjelpe. Skriv ned hva hjelpen gjaldt. Da regnes ikke turen med for NFR9.
5. Ta skjermbilder av fanen Poster i Utkast rett etter at utkastet er laget, og igjen like før publisering. De brukes til å telle postene til SM-6.
6. Still tre spørsmål til slutt: Hva var vanskelig? Var noe uklart? Ville du brukt appen til en ekte tur?

**Beholdt uten redigering (SM-6):** tittel, oppgave, poeng og plassering er uendret fra utkastet til publisering. En post som er slettet eller endret, er ikke beholdt.

## Skjema

Ett skjema per person.

**Person:** ______ **Teknisk bakgrunn (ja/nei):** ______ **Turkort:** ______ **Modus (live med ekte KI / demo):** ______ **Dato:** ______

| Tidspunkt | Klokka |
|---|---|
| Trykket «Ny tur» | |
| Utkastet er klart | |
| Turen er publisert | |
| Deltakersiden er åpen på telefonen | |
| **Totalt (minutter)** | |

| | Svar |
|---|---|
| Antall ganger utkast ble laget (også feilede) | |
| Feilmeldinger personen så | |
| Fikk personen hjelp? Hva gjaldt den? | |
| Poster i utkastet | |
| Poster beholdt uten redigering | |
| Hvor personen nølte eller gjorde feil | |
| Svar på de tre spørsmålene | |

## Resultat

| Person | Turkort | Teknisk bakgrunn | Minutter | Uten hjelp | Poster | Beholdt | Første forsøk lyktes |
|---|---|---|---|---|---|---|---|
| A | | | | | | | |
| B | | | | | | | |
| C | | | | | | | |

- **SM-1:** alle turene under 30 minutter?
- **NFR9:** laget minst én person uten teknisk bakgrunn turen uten hjelp?
- **SM-6:** beholdte poster delt på alle poster, over 60 %?
- **SM-2:** andel genereringer som lyktes på første forsøk og etter nytt forsøk, regnet av loggen i testperioden. N er alle linjer med `"mock":false`, også `ai_error` og `validation_failed`, og `ai_error` noteres i tillegg for seg. Første forsøk = linjer med `ok` og `attempts: 1` delt på N. Etter nytt forsøk = alle linjer med `ok` delt på N, målet er minst 80 %. Tre personer gir få genereringer, så noter antallet og vurder å lage flere utkast med andre beskrivelser.

Legg resultatet inn i [målingen av suksesskriteriene](../maalinger/suksesskriterier-2026-12-03.md), og noter de viktigste observasjonene som forbedringer i TODO.md.
