# Live på telefoner (Story 7.1, 7.2 og 7.4)

Protokoll for gruppen. Den prøver kjerneflyten i live-modus på Vercel-adressen med to telefoner. Den gjelder særlig skjermbildene som bare finnes i live: Ny tur, Utkast, Publiser og Del i live, innloggingen med magisk lenke, robotsjekken og å bli med med turkode. Ingen nettlesertest dekker dem (retrospektiv Epic 2, funn 1). Protokollen er live-utgaven av punkt 5 i sjekklista for 7.4 i README. Testprotokollen i [SENSOR.md](../../SENSOR.md) gjelder demo.

## Forutsetninger

- Vercel-adressen kjører i **live-modus**. Det står ikke DEMOMODUS øverst. Bygget må ha `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` og `VITE_TURNSTILE_SITE_KEY` for Production.
- **Telefon A** er arrangøren, logget inn med e-post. **Telefon B** er deltakeren, gjerne i et privat vindu. Bruk helst én iPhone og én Android. Gruppen har ingen Android-telefon: bruk iPhone som den ene og PC (Chrome, privat vindu) som den andre, og noter hvilke enheter som ble brukt. Avgrensningen står under «Kjente begrensninger» i [SENSOR.md](../../SENSOR.md).
- Claude-nøkkelen er satt, og mock er av. Ett utkast koster omtrent 0,05–0,35 dollar, og hver konto kan lage 10.
- Del ikke adressen utenfor gruppen under testen.

## Steg

| # | Telefon | Gjør dette | Forventet resultat |
|---|---|---|---|
| 1 | A | Åpne Vercel-adressen og trykk **Lag en tur**. Skriv e-postadressen din, løs robotsjekken og trykk **Send lenke**. | «Vi har sendt deg en innloggingslenke. Sjekk e-posten din.» |
| 2 | A | Åpne lenken i e-posten **på samme telefon**. | Du havner på Vercel-adressen, logget inn, på **Mine turer**. |
| 3 | A | Logg ut, og logg inn med en adresse som ikke har brukt appen før. Åpne lenken. Logg så inn igjen med adressen fra steg 1. | Den nye adressen får lenke og en ny konto med tom **Mine turer** (åpen registrering fra 14. desember 2026). |
| 4 | A | Trykk **Ny tur** og fyll inn en ekte destinasjon (ikke Budapest), datoer, deltakere, lag og poster, og en beskrivelse. Trykk **Lag utkast**. | Fremdriften vises, og utkastet kommer innen 60 s. Postene ligger i destinasjonen. |
| 5 | A | I **Utkast**: endre navnet på turen, og endre tittel og poeng på en post. | Statusen viser «Lagrer …» og så «Lagret». Ingen felt viser «Ikke lagret». |
| 6 | A | Last siden på nytt. | Endringene står. |
| 7 | A | Trykk **Publiser** og bekreft. | Delingssiden viser turkode, lenke og QR-kode. Teksten sier at destinasjonen og rebusen er skjult til du trykker «Vis destinasjon». |
| 8 | B | Skann QR-koden med telefon B. | Velkomstsiden viser turen, med koden fylt inn. |
| 9 | B | Skriv inn navnet ditt, løs robotsjekken, kryss av for samtykket, og trykk **Bli med på turen**. | Knappen er deaktivert til både robotsjekken og samtykket er gjort. Deretter vises **I dag**, og du er på et lag (**Laget**). |
| 10 | B | Lukk nettleseren og åpne lenken på nytt. | Du er fortsatt med, på samme lag. |
| 11 | B | Prøv å bli med med feil kode i et annet privat vindu. | «Fant ikke turen. Sjekk koden og prøv igjen.» Det du skrev, blir stående. |
| 12 | B | Åpne **Kart**. | «Rebusen er ikke åpnet.» |
| 13 | A | Åpne turen, gå til **Admin** og trykk **Vis destinasjon**. | Teksten bytter til «Destinasjonen er synlig», og knappen heter **Skjul igjen**. |
| 14 | B | Uten å laste siden på nytt: se på **I dag** og **Kart**. | Destinasjonen og postene vises innen noen sekunder. Nettleseren spør om posisjon. |
| 15 | B | Godta posisjonsdeling. Velg en post som ikke krever at laget er på stedet, eller gå til en som gjør det. Send et bilde med et kort notat. | Kvitteringen vises, og posten venter på godkjenning. |
| 16 | A | **Admin → Innsendinger**: trykk **Godkjenn** og vent fem sekunder. | Innsendingen er godkjent. |
| 17 | B | Uten å laste siden på nytt: åpne **Ledertavle**. | Laget har fått poengene innen 5 s (SM-5). |
| 18 | A | **Admin → Oversikt**: skriv en ny felles beskjed og lagre. | — |
| 19 | B | Uten å laste siden på nytt: se på **I dag**. | Den nye beskjeden vises innen 5 s. |
| 20 | B | Slå på flymodus i 30 s. Endre beskjeden igjen på telefon A imens. Slå av flymodus. | Den siste beskjeden vises uten ny lasting (turen hentes når sanntid kobler seg til igjen). |
| 21 | B | Åpne **Bilder** og del et bilde. | Bildet vises, og siden viser datoen da bildene slettes, 30 dager etter turen. |
| 22 | A | Åpne en gammel innloggingslenke som alt er brukt, og en som er eldre enn én time. | «Lenken er utløpt eller allerede brukt. Be om en ny lenke.» |

Står du fast i mer enn to minutter på et steg, noter hva som skjedde og gå videre.

## Skjema

**Dato og tid:** ______ **Telefon A (modell, OS, nettleser):** ______ **Telefon B:** ______ **Testet av:** ______

| # | Riktig? (ja/nei) | Merknad (feilmelding, tid, skjermbilde) |
|---|---|---|
| 1–3 | | |
| 4 (sekunder til utkast: ___) | | |
| 5–7 | | |
| 8–11 | | |
| 12–14 | | |
| 15–17 (sekunder til poeng: ___) | | |
| 18–20 | | |
| 21–22 | | |

## Etterpå

- Avvik føres som punkter i TODO.md og i sesjonsloggen.
- Består stegene 1–3 og 8–10, kan Story 7.4 settes til `done`, når sjekklista i README også er gått gjennom.
- Den testturen er publisert og kan ikke slettes i appen. Slett den med [SQL-en](../slette-publisert-tur.md) hvis den ikke skal brukes videre.
- VoiceOver (Story 7.2) prøves på telefon B etter dette, gjennom stegene 8–17.
