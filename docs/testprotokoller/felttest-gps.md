# Felttest med ekte GPS (SM-4)

Protokoll for den delen av SM-4 som krever ekte GPS: *I en felttest med ekte GPS skal over 80 % av forsøkene låse opp korrekt. Protokollen (enheter, antall forsøk, nøyaktighet og falske opplåsinger) dokumenteres* (PRD §7). Den deterministiske delen er målt i [suksesskriterier-2026-12-03.md](../maalinger/suksesskriterier-2026-12-03.md). Resultatet avgjør også om opplåsingen trenger en margin for GPS-feil eller hysterese.

## Forutsetninger

- **Live-modus på en https-adresse** (Story 7.4). Demo bruker aldri ekte GPS, bare posisjonssimulatoren (`shouldTrackReal` i `src/lib/geo.js`). Over http på lokalnettet gir nettleseren ingen posisjon, fordi posisjon bare gis i en sikker kontekst.
- Migrasjonene, anonym innlogging og live-testene er kjørt (se [notatet til Stian](../notater/til-stian-2026-12-03.md)).
- Godt vær og dagslys, utendørs.

## Oppsett

1. **Velg fire steder utendørs**, for eksempel rundt campus. De skal ligge minst 150 m fra hverandre, og hvert sted skal ha et fast kjennemerke, for eksempel en lyktestolpe eller en inngang. Finn koordinatene med et kart. Minst ett sted bør ligge mellom høye bygg, der GPS er dårligst.
2. **Velg et kontrollpunkt utenfor hver post**, omtrent 100 m unna (mer enn to ganger radius). Mål avstanden med målefunksjonen i et kart på forhånd, og noter den.
3. **Lag en testtur i live:** én tur med de fire postene som geolåste poster («Krever at laget er på stedet»), radius 40 m, og ett lag. Publiser turen, og trykk «Vis destinasjon» i Admin. Før det er postene skjult for deltakerne.
4. **Enheter:** minst to telefoner, helst én iPhone (Safari) og én Android (Chrome). Gruppen har ingen Android-telefon, så felttesten gjøres med iPhone. Noter det i resultatet (se «Kjente begrensninger» i [SENSOR.md](../../SENSOR.md)). På iPhone må «Nøyaktig posisjon» være på for nettleseren. Noter modell, operativsystem og nettleser.
5. Hver testperson blir med på turen fra telefonen sin og godtar posisjonsdeling når nettleseren spør.

En publisert tur kan ikke slettes i appen. Bruk et turnavn som viser at det er en test, og be den som har tilgang til Supabase, slette den etterpå.

## Forsøk

For hver telefon og hver post:

| Forsøk | Gjør dette | Riktig resultat |
|---|---|---|
| A1 | Gå mot posten fra ett kontrollpunkt, og stopp ved kjennemerket. Vent inntil 60 s | Posten låses opp (knappen blir «Send bilde» eller «Løs oppgaven») |
| A2 | Som A1, men kom fra en annen retning | Posten låses opp |
| U | Stå stille ved kontrollpunktet utenfor i 60 s | Posten forblir låst og viser «Du er X m unna» |

Det gir 3 forsøk × 4 poster × 2 telefoner = **24 forsøk**. Flere telefoner gir flere forsøk.

- **Riktig:** A1 og A2 låses opp innen 60 s, og U forblir låst i 60 s.
- **Bom:** posten er låst ved kjennemerket etter 60 s.
- **Falsk opplåsing:** posten låses opp ved kontrollpunktet utenfor. Tell disse for seg. Kravet er bare at over 80 % er riktige, men en falsk opplåsing er verre enn en bom.

Appen viser ikke nøyaktigheten som tall, men som en blå sirkel rundt posisjonen på kartet. Noter om sirkelen er mindre, omtrent like stor eller større enn postens radius.

## Skjema

Ett skjema per telefon.

**Telefon:** ______ **Operativsystem:** ______ **Nettleser:** ______ **Testperson:** ______ **Dato og tid:** ______ **Vær:** ______

| Post | Forsøk | Låst eller opplåst | Sekunder til opplåst | Avstand appen viser når låst (m) | Sirkelen mot radius (mindre, lik, større) | Omgivelser (åpent, mellom bygg) | Riktig? |
|---|---|---|---|---|---|---|---|
| 1 | A1 | | | | | | |
| 1 | A2 | | | | | | |
| 1 | U | | | | | | |
| 2 | A1 | | | | | | |
| 2 | A2 | | | | | | |
| 2 | U | | | | | | |
| 3 | A1 | | | | | | |
| 3 | A2 | | | | | | |
| 3 | U | | | | | | |
| 4 | A1 | | | | | | |
| 4 | A2 | | | | | | |
| 4 | U | | | | | | |

## Resultat

| | Antall |
|---|---|
| Forsøk i alt | |
| Riktige | |
| Bom (låst ved posten) | |
| Falske opplåsinger | |
| **Andel riktige** (kravet er over 80 %) | |
| Median sekunder til opplåst | |

Skriv kort hvor det gikk galt (hvilke steder, telefoner og omgivelser), og om resultatet tyder på at radius bør økes, eller at opplåsingen trenger en margin for GPS-feil eller hysterese. Legg resultatet inn i [målingen av suksesskriteriene](../maalinger/suksesskriterier-2026-12-03.md) under SM-4.

## Personvern

Appen sender eller lagrer aldri posisjonen (AD-6), og sporingen stopper når Kart eller Post lukkes. Skjemaet inneholder ingen posisjoner, bare utfall og avstanden appen viser.
