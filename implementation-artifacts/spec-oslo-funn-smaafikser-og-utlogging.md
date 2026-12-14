---
title: 'Funn fra Oslo-testen: småfikser og trygg utlogging'
type: 'bugfix'
created: '2026-12-09'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
baseline_commit: '91433541d3f445e1d4c8d6352414b8c08c6fd075'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Felttesten i Oslo 9. desember (iPhone, Safari, live) ga fire funn. (1) Arrangøren får ikke vite at plasseringene fra KI kan være unøyaktige, eller at en grundigere beskrivelse gir et bedre utkast. (4) Admin har ingen vei til QR-koden. (7) Bildebeviset på en rebuspost kan ikke åpnes i stort format. (5) En deltaker ble ny deltaker tre ganger i samme Safari. På telefon er avataren øverst til høyre eneste utloggingsknapp. Den ser ut som en profilknapp, men logger ut med én gang, og en anonym deltaker kan aldri få identiteten tilbake.

**Approach:** (1) En fast tekst under beskrivelsen i «Ny tur» og en merknad øverst i Poster-fanen i utkastet. (4) En lenke fra Admin til `/del/:slug`. (7) Bildebeviset blir en knapp som åpner bildet i et vindu, slik Galleri og Admin gjør. (5) Avataren og «Logg ut» åpner et kontovindu. Anonyme deltakere må bekrefte at de blir en ny deltaker.

## Boundaries & Constraints

**Always:**
- Demo-modus skal virke uten nøkler som før.
- Nye vinduer bruker `Dialog.jsx` (fokus, Tab inni, Escape).
- Trykkflater er minst `--tap-min`.
- Mikroteksten følger Voice and Tone: norsk, ingen tekniske ord, ingen utropstegn (`e2e/tekst.e2e.js`).

**Never:**
- Ingen migrasjoner eller endringer i Supabase.
- Ikke fjern utloggingen helt, siden en delt telefon må kunne logges ut.
- Ikke endre `signOut()` sin virkning, bare veien dit.
- Funn 2, 3 og 6 hører ikke til denne specen.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Anonym deltaker trykker avataren | Live, `is_anonymous` | Kontovinduet viser navn og lag, og advarer: logger du ut, kan du ikke komme tilbake som <navn>, og blir med som ny deltaker. Knappene er «Logg ut likevel» og «Avbryt» | Feil fra `signOut` vises i vinduet, og vinduet blir stående |
| Arrangør eller demo trykker avataren | E-postøkt eller demo | Kontovinduet uten advarselen om ny deltaker, med «Logg ut» og «Avbryt» | Som over |
| «Logg ut» i sidemenyen (bred skjerm) | Alle | Åpner det samme kontovinduet | – |
| Avbryt eller Escape | Vinduet er åpent | Vinduet lukkes, ingenting skjer, og fokus går tilbake til knappen | – |
| Lenke til QR-siden i Admin, live | Arrangør i `/t/:slug/admin` | Lenken «Del turen (QR-kode)» går til `/del/:slug` | – |
| Lenke til QR-siden i Admin, demo | Turen er ikke publisert i demo (prøveturen) | Lenken vises ikke, fordi `/del` ikke finner prøveturen | – |
| Bildebevis på en post | Rebuskortet har `entry.url` | Trykk åpner bildet i stort format i `photo-modal`, og «×» eller Escape lukker | – |

</frozen-after-approval>

## Code Map

- `src/components/Shell.jsx` -- `logout()` kalles direkte fra `.sidebar-footer button` og `.avatar`. Sidemenyen er skjult under 720 px (`styles.css:32`), så avataren er eneste vei på telefon.
- `src/context/TripContext.jsx:244` -- `signOut()`: brukes uendret. `value` (rundt linje 404) må få `isAnonymous` (`!demoMode && session?.user?.is_anonymous === true`).
- `src/components/Dialog.jsx` -- gjenbrukes. `className="modal"` er standard, og `photo-modal` brukes til bilder.
- `src/pages/Rebus.jsx` -- `<img className="checkpoint-proof">` i kortet. Mønsteret for vinduet finnes i `Gallery.jsx:37` og `Admin.jsx:75`.
- `src/pages/Admin.jsx` -- sideoverskriften (`page-heading`). Lenken legges der.
- `src/lib/demoStore.js:84` -- `loadPublished(storage, slug)` avgjør om demo har en delingsside. Eksporteres via `src/lib/api.js`.
- `src/pages/NyTur.jsx:242-245` -- beskrivelsen. `hint` (TOO_SHORT) har id `nytur-description-hint`. Den faste teksten trenger egen id, og `aria-describedby` må peke på begge når begge vises.
- `src/components/DraftEditor.jsx` -- `postPanel`. Merknaden legges øverst. `LocationPicker` flytter posten ved trykk i kartet.
- `src/styles.css` -- `.checkpoint-proof`. Knappen rundt bildet må nullstille knappestilen.
- `e2e/` -- `tastatur.e2e.js` (vinduer), `tekst.e2e.js` (mikrotekst) og `utseende.e2e.js` (48 px). Ingen eksisterende test trykker avataren.

## Tasks & Acceptance

**Execution:**
- [x] `src/context/TripContext.jsx` -- eksponer `isAnonymous` -- Shell trenger å vite om advarselen skal vises.
- [x] `src/lib/account.js` + `tests/account.test.js` -- ren funksjon som gir tekstene og knappeteksten i kontovinduet ut fra `{ isAnonymous, name }`, og `showShareLink({ demoMode, published })` for lenken i Admin. Testene dekker radene i matrisen som e2e ikke når: anonym i live med advarsel, arrangør uten, og lenken i live og demo. E2e kjører bare i demo -- matrisen må ha tester.
- [x] `src/components/Shell.jsx` -- avatar og «Logg ut» setter `accountOpen`. Kontovinduet (`Dialog`, `aria-labelledby`) viser navn, rolle eller lag, eventuell advarsel og knappene. `logout()` kalles bare fra vinduet. Avataren får `aria-label="Konto"` og `aria-haspopup="dialog"` -- funn 5.
- [x] `src/pages/Rebus.jsx` + `src/styles.css` -- `<button className="checkpoint-proof-button" aria-label="Vis bildebeviset i stort format">` rundt bildet, og et `Dialog className="photo-modal"` med «×» -- funn 7.
- [x] `src/pages/Admin.jsx` -- `<Link className="button outline small" to={`/del/${encodeURIComponent(slug)}`}>Del turen (QR-kode)</Link>` i overskriften: alltid i live, og i demo bare når `loadPublished` finner turen -- funn 4.
- [x] `src/pages/NyTur.jsx` -- fast tekst under beskrivelsen: «Jo mer du forteller om området, stedene dere vil innom og hva dere liker å gjøre, desto bedre blir utkastet. Plasseringene til postene er forslag, og du kan flytte dem i utkastet.» -- funn 1.
- [x] `src/components/DraftEditor.jsx` -- merknad øverst i `postPanel`: «Plasseringene er forslag og kan være unøyaktige. Sjekk hver post med «Vis på kartet», og trykk i kartet for å flytte den før du publiserer.» -- funn 1.
- [x] `e2e/tastatur.e2e.js` eller `e2e/mobilflyt.e2e.js` -- ett steg: avataren åpner kontovinduet, Escape lukker, og deltakeren er fortsatt innlogget. Ett steg: bildebeviset åpnes og lukkes. I `e2e/publisering.e2e.js`: Admin på en tur som er publisert i demo har lenken til `/del/`, og prøveturen har den ikke.

**Acceptance Criteria:**
- Given en anonym deltaker på telefon, when hen trykker avataren, then logges hen ikke ut før hen har trykket «Logg ut likevel» i vinduet.
- Given en anonym deltaker som avbryter, when siden lastes på nytt, then er hen samme deltaker på samme lag.
- Given demo-modus, when hele testpakken kjøres, then består `npm test`, `npm run build` og `npm run test:e2e`.

## Implementation Notes

- `src/lib/account.js` har `isAnonymousUser`, `accountTexts`, `runLogout`, `showShareLink` og `LOGOUT_ERROR`, testet i `tests/account.test.js`. `runLogout` ble lagt til ved matriserevisjonen, så feilen fra `signOut` har en test.
- Kontovinduet har «Avbryt» først, så fokus starter der. Ved feil vises en fast norsk tekst, ikke `e.message`.
- Bildeknappen har `aria-haspopup="dialog"`. Merknaden i utkastet vises også når utkastet er skrivebeskyttet.
- E2e: `tastatur.e2e.js` (avatar, sidemeny, Escape, Avbryt, Logg ut), `mobilflyt.e2e.js` (bildebeviset) og `publisering.e2e.js` (lenken i Admin).
- README har ny utlogging og kjent begrensning. `deferred-work.md` har to nye punkter.

## Review Triage Log

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|---|
| 1 | verification-gap | Omdirigeringen til turens forside etter utlogging fra en underside er ikke testet | medium | Forhåndsverifisert: steget startet alt på `/t/provetur` | patch (test fra `/laget`) |
| 2 | verification-gap | `aria-describedby` på beskrivelsen i Ny tur er ikke testet | medium | Forhåndsverifisert: ingen test leser attributtet | patch (`tekst.e2e.js`) |
| 3 | blind + edge | Merknaden i utkastet vises også når utkastet er skrivebeskyttet og ber om å flytte poster | low | `readOnly` setter panelet i et deaktivert `fieldset`, men merknaden står | patch |
| 4 | blind + edge | Feiler utloggingen uten dekning, er mellomlageret alt slettet | low | Fra før: `signOut()` er uendret, og specen sier at den ikke skal endres | defer |
| 5 | blind | Den gamle anonyme deltakeren blir stående på laget, og Admin kan ikke fjerne deltakere | medium | Fra før: utlogging sletter ikke `trip_members`, og `TeamsTab` kan bare flytte | defer |
| 6 | blind | Specen viser ikke at avataren var årsaken | – | Avvist: rettingen er å endre specen | avvist |
| 7 | blind | Alle bildeknappene har samme `aria-label` | low | Stemmer, og rettingen er direkte | patch |
| 8 | blind | Bildevinduet har ingen feiltilstand når en signert lenke er utløpt | low | Krever at siden står over en time uten ny henting. Rettingen legger til tilstand | avvist |
| 9 | blind | Tekst- og utseendetestene når ikke kontovinduet eller Admin på en publisert tur | low | Stemmer for `tekst.e2e.js`. Utseendet ble sjekket på 390 px av implementasjonen | patch (tekst) |
| 10 | blind | Tastaturtesten åpner kontovinduet med trykk, og trykk utenfor er ikke testet | low | Stemmer. Kravet om samme lag er dekket, fordi samme bruker i demo gir samme medlemskap | patch (tester) |
| 11 | blind | Delingssiden har utdatert merknad om destinasjonen og ingen lenke tilbake til Admin | low | Fra før: samme side nås fra Mine turer | defer |
| 12 | blind | Vakten mot lukking mens noe pågår, ligger i hver kaller og ikke i `Dialog` | false | Begge kallerne vakter selv, så ingen feil oppstår | avvist |
| 13 | blind | Admin leser hele den publiserte turen fra lagringen for å få en sannhetsverdi, og `useMemo` oppdateres aldri | false/low | En publisert demotur slutter ikke å være publisert. Kostnaden gjelder bare demo | avvist |
| 14 | blind | README: utlogging og ny kjent begrensning ligger midt i avsnittet om sanntid | low | Stemmer, og rettingen er direkte | patch |
| 15 | blind | Funn 3 er ikke ført opp noe sted | low | Stemmer: intensjonen sier at funn 3 skal skrives som utsatt arbeid | patch (`deferred-work.md`) |
| 16 | edge | `signOut` som aldri svarer, låser vinduet | low | Sjelden, og rettingen legger til tidsavbrudd | avvist |
| 17 | edge | I live vises lenken også for et utkast åpnet på `/t/:slug/admin`, men `/del` finner bare publiserte turer | low | Stemmer: `api.js` henter turen uten statusfilter | patch |
| 18 | edge | Bildevinduet åpnes igjen av seg selv etter skjul og visning av destinasjonen | low | Krever at destinasjonen skjules mens vinduet er åpent. Rettingen legger til en effekt | avvist |
| 19 | edge | Fokus havner utenfor vinduet når utloggingen feiler | low | Sjelden, og rettingen legger til ref og fokusstyring | avvist |

Patchene er gjort, og deretter besto `npm test` (1026), `npm run build` og `npm run test:e2e` (71).

## Design Notes

Merknaden om kartet vises bare for arrangøren (Ny tur og utkastet), der den kan føre til handling. Deltakerne kan ikke flytte poster, så de får ingen merknad på kartet. Når en deltaker logger inn som arrangør i samme nettleser, byttes også den anonyme økten ut. Det beskrives som kjent begrensning, ikke bygges.

## Verification

**Commands:**
- `npm test` -- expected: alle består
- `npm run build` -- expected: bygger uten feil
- `npm run test:e2e` -- expected: alle består, også de nye stegene

**Manual checks (if no CLI):**
- På iPhone i live: avataren åpner vinduet, «Avbryt» beholder økten, og «Logg ut likevel» logger ut.
- Admin → «Del turen (QR-kode)» viser QR-koden.
- Et bildebevis på Kart åpnes i stort format.
