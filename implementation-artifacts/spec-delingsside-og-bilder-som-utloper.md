---
title: 'Delingssiden viser riktig destinasjonsstatus, og utløpte bilder gir melding i stedet for et ødelagt bilde'
type: 'bugfix'
created: '2026-12-14'
status: 'done'
baseline_commit: '5daead4d822ffa74ecf877b3b933aac5f00eec36'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:**
1. **Delingssiden i live** (`/del/<slug>`) sier alltid «Destinasjonen og rebusen er skjult for deltakerne til du trykker «Vis destinasjon» i Admin», også når destinasjonen er vist. Siden nås fra «Del turen (QR-kode)» i Admin midt i turen, men har ingen lenke tilbake til Admin.
2. **Bildene i live** har signerte adresser som varer en time (`createSignedUrls(paths, 3600)` i `api.js`). Har en fane stått synlig i over en time uten ny henting, og viser så et bilde den ikke har lastet før, vises et ødelagt bilde uten melding. Det gjelder Laget, Rebus, Galleri, Admin og godkjenningskøen.

**Approach:**
1. Delingssiden henter `destination_revealed` og viser teksten for riktig tilstand. Den får også en lenke til Admin for turen.
2. Et bilde som ikke kan lastes, viser en kort melding i stedet for et ødelagt bilde.

**Beslutninger (Kevin, 14. desember):**
- De to rettelsene tas sammen i én spesifikasjon.
- Når et bilde ikke kan lastes, vises en melding. I tillegg hentes turen på nytt hvis den sist ble hentet for mer enn 50 minutter siden, så adressene signeres på nytt og bildet kommer tilbake av seg selv. Ble turen hentet nylig, vises bare meldingen, så det ikke blir en løkke.

## Boundaries & Constraints

**Always:**
- Teksten om destinasjonen er norsk, uten tekniske ord, og stemmer med `destinationTexts` i `core.js` (samme ordbruk som Admin).
- Demo endres ikke: der er destinasjonen vist med en gang, og bildene er data-URL-er som ikke utløper.
- Bildene vises likt overalt. Det som skjer ved feil, ligger ett sted (én komponent eller én ren hjelper), ikke kopiert seks steder.

**Never:**
- Ingen migrasjon, ingen endring i RLS og ingen ny Edge Function.
- Ikke endre levetiden på de signerte adressene. Den er et bevisst personvernvalg.
- Ikke hente turen på nytt igjen og igjen når et bilde er slettet for godt (for eksempel etter 30 dager).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Skjult destinasjon | Live, `destination_revealed` er `false` | Delingssiden sier at destinasjonen og rebusen er skjult til «Vis destinasjon», og har en lenke til Admin | N/A |
| Vist destinasjon | Live, `destination_revealed` er `true` | Delingssiden sier at deltakerne ser destinasjonen og at rebusen er åpen, og har en lenke til Admin | N/A |
| Demo | Delingssiden i demo | Som før, med teksten om fiktive deltakere | N/A |
| Bildet lastes | Gyldig signert adresse | Bildet vises som før | N/A |
| Utløpt adresse | `<img>` feiler, og turen ble hentet for mer enn 50 min siden | En kort melding vises der bildet skulle vært. Turen hentes på nytt én gang, og bildet vises når den nye adressen kommer | N/A |
| Slettet bilde | `<img>` feiler, og turen ble hentet for under 50 min siden | Bare meldingen. Ingen ny henting | N/A |
| Flere bilder feiler samtidig | Galleri med mange utløpte bilder | Turen hentes på nytt bare én gang | N/A |
| Bildet mangler | `url` er `null` (slettet eller ikke signert) | Som før: «Bildebevis mangler eller er slettet etter 30 dager.» der det finnes i dag | N/A |

</frozen-after-approval>

## Code Map

- `src/lib/liveApi.js:240-264` -- `loadShareWith` henter `id,slug,name` fra `trips`. Legg til `destination_revealed` i `select` og i `data.trip`. Kolonnen kan alt leses (`DRAFT_TRIP_COLUMNS`).
- `src/pages/Del.jsx` -- `LiveDel` gir `ShareView` en fast `note`. Den bruker `ShareMessage` og `ShareView`, som demo og live deler. Lenken til Admin er `tripPath(slug, 'admin')` (`core.js:44`).
- `src/lib/core.js:217` -- `destinationTexts(revealed)` har teksten Admin bruker, og kan gjenbrukes eller speiles.
- `src/lib/api.js:96` -- signeringen (3600 s). Endres ikke.
- `src/context/TripContext.jsx:69` (`refresh`, som henter med `loadTrip` og dermed signerer på nytt) og `:147-162` (ny henting ved fokus eller synlighet). `lastFetchRef` settes bare der, ikke ved ny henting fra sanntid eller første lasting, så den kan ikke brukes som tidspunktet for signeringen. `value` (linje 425) er det komponentene får.
- `src/lib/media.js` -- `pathsToSign` og `applySignedUrls`. Den rene tidsregelen legges her.
- Bilder med signert `url`: `src/components/ReviewQueue.jsx:66`, `src/pages/Admin.jsx:85`, `src/pages/Rebus.jsx:95` og `:99`, `src/pages/Team.jsx:21-22`, `src/pages/Gallery.jsx:36-37`. Ikke rør QR-koden i `Del.jsx`, som er en data-URL.
- `tests/liveApi.test.js` -- har tester for `loadShareWith` med en falsk klient.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/liveApi.js` -- `loadShareWith` henter også `destination_revealed` og returnerer den i `data.trip` -- delingssiden trenger tilstanden.
- [x] `src/lib/core.js` -- ren `shareDestinationNote(revealed)`, med samme ordbruk som `destinationTexts`, for eksempel skjult: «Destinasjonen og rebusen er skjult for deltakerne til du trykker «Vis destinasjon» i Admin.» og vist: «Deltakerne ser destinasjonen, og rebusen er åpen.» -- tekstene ett sted og testbare.
- [x] `src/pages/Del.jsx` -- `LiveDel` bruker `shareDestinationNote(trip.destination_revealed)`. `ShareView` får en lenke «Til Admin» (`tripPath(slug, 'admin')`) i både demo og live -- arrangøren kommer tilbake midt i turen.
- [x] `src/lib/media.js` -- ren `mediaNeedsRefresh(signedAt, now)` med konstanten `MEDIA_REFRESH_AFTER_MS` = 50 min. Gir `true` bare når `signedAt` er et tall og alderen er minst grensen -- regelen som hindrer løkker.
- [x] `src/context/TripContext.jsx` -- husk når turen sist ble hentet og signert i live (sett tidspunktet når `refresh` lykkes), og legg til `refreshExpiredMedia()` i `value`. Den henter på nytt bare når `mediaNeedsRefresh` sier ja, og setter tidspunktet før kallet, så mange feil samtidig gir én henting. I demo gjør den ingenting.
- [x] `src/components/SignedImage.jsx` (ny) -- `<img>` med `onError`: den husker at akkurat denne `src` feilet, kaller `refreshExpiredMedia()` og viser i stedet `<p className="image-error">Bildet kunne ikke lastes.</p>`. Kommer en ny `src`, prøves bildet igjen. Andre props (`alt`, `className`, `width` og så videre) sendes videre -- feilhåndteringen ligger ett sted.
- [x] Bruk `SignedImage` for de signerte bildene i `ReviewQueue.jsx`, `Admin.jsx`, `Rebus.jsx`, `Team.jsx` og `Gallery.jsx`. Ikke for QR-koden i `Del.jsx`.
- [x] `src/styles.css` -- `.image-error` passer inn der bildet skulle vært (dempet tekst, ikke rød feil).
- [x] Tester: `tests/liveApi.test.js` (`destination_revealed` følger med), `tests/core.test.js` (`shareDestinationNote` for begge tilstander), `tests/media.test.js` (`mediaNeedsRefresh`: under grensen, på grensen, over grensen og uten tidspunkt), og et steg i en eksisterende nettlesertest (for eksempel `e2e/mobilflyt.e2e.js` eller `e2e/endringer.e2e.js`) der en ødelagt `url` gir meldingen i Galleri i stedet for et ødelagt bilde.
- [x] `implementation-artifacts/deferred-work.md` -- merk de to oppføringene (delingssiden og signerte URL-er) som løst av denne spesifikasjonen. Legg til en ny oppføring, ikke endre de gamle.

**Acceptance Criteria:**
- Gitt en publisert tur i live der destinasjonen er vist, når arrangøren åpner «Del turen (QR-kode)» fra Admin, så sier delingssiden at deltakerne ser destinasjonen, og «Til Admin» går tilbake til Admin.
- Gitt en fane i live som har stått synlig i over 50 minutter uten ny henting, når et bilde som ikke er lastet før vises og feiler, så vises meldingen, turen hentes på nytt én gang, og bildet vises med den nye adressen.
- Gitt et bilde som feiler rett etter en henting, når det vises, så står meldingen, og turen hentes ikke på nytt.

## Implementation Notes

- Implementeringen ble startet av Kevin (WIP-commit `9dc487c`), som gikk tom for tokens. Stian fortsatte 14. desember med `bmad-build` fra steg 3.
- En ny implementeringsagent fant alle oppgavene gjort, og la til et steg i `e2e/publisering.e2e.js`: «Til Admin» på delingssiden går til Admin (kriterium 1 i demo).
- Hovedøkten flyttet porten for ny henting ut av `TripContext.jsx` til den rene `createMediaRefreshGate()` i `media.js`, så raden «Flere bilder feiler samtidig» kan testes (`tests/media.test.js`). TripContext kaller `signed(at)` når `refresh` lykkes, og `claim(now)` i `refreshExpiredMedia`. Alle hentinger, også første innlasting, går gjennom `refresh`.
- Kriterium 2 sier at bildet kommer tilbake med den nye adressen. Bildevinduene i Galleri, Rebus, Laget og Admin holdt en kopi av adressen fra da de ble åpnet, og viste meldingen til de ble lukket. De henter nå adressen fra turen med `freshUrl(items, id, fallback)` i `media.js`. Rebus og Laget husker også `id` i `proof`.
- Dekning av matrisen: skjult og vist destinasjon i `core.test.js` og `liveApi.test.js` (selve `LiveDel` tegnes ikke i noen test). Demo og «Til Admin» i `publisering.e2e.js`. Bildet lastes og meldingen i Galleri i `mobilflyt.e2e.js`. Utløpt adresse, slettet bilde og flere bilder samtidig i `media.test.js`. Bildet mangler i `endringer.e2e.js` (funn 6). At `SignedImage` prøver igjen med ny `src`, og fornyelsen etter en time i live, er ikke prøvd i noen test.
- `npm test` 1123/1123, `npm run build && npm run check:dist` OK, `npm run test:e2e` 86/86, `npm run sync:edge` uten endringer.
- Etter review (rad 1, 3, 8, 11, 15, 18, 19, 20): `npm test` 1124/1124, `npm run build && npm run check:dist` OK, `npm run test:e2e` 88/88, `node --env-file=.env --test tests/live/publish.live.js` 10/10, `npm run sync:edge` uten endringer.

## Spec Change Log

## Review Triage Log

Review 14. desember 2026 (Stian): Blind Hunter (B), Edge Case Hunter (E) og Verification Gap (V). Ingen intent_gap eller bad_spec, så ingen ny runde.

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|---|
| 1 | B1, E5 | `SignedImage` gir `<p>` inne i `<button>` (Galleri, kø, Laget, Rebus), som er ugyldig HTML | low | Stemmer. React og konsollen sier ingenting, men skjermlesere kan oppføre seg ulikt. Direkte retting: `<span>` (CSS-en er alt `display:flex`). Oppgavelista sa `<p>`, men intensjonen sier ingenting om elementet | patch |
| 2 | B2, E7, V6 | Et bilde som ikke laster i Galleri, mister «Slett bildet» i rutenettet | low | Stemmer, men slettingen finnes i bildevinduet ett trykk unna, og tilfellet er sjeldent (adressen finnes, men laster ikke etter ny henting). Å få tilbake kortet krever en ny vei i `SignedImage` | avvist |
| 3 | B3, E1, E8 | Porten flytter tidspunktet før hentingen. Feiler hentingen, prøves den ikke igjen før om 50 minutter | medium | Stemmer: `refresh` setter ikke tidspunktet ved feil, men `claim` hadde alt flyttet det. Kriterium 2 holdt bare når hentingen lyktes. Porten merker nå at en henting pågår, og `settle()` slipper den i `finally`. Test for feil og nytt forsøk i `media.test.js` | patch |
| 4 | B3, E2 | En feil i hentingen etter et bilde gir feilmeldingen for hele siden | low | Stemmer, men slik er det for alle bakgrunnshentinger (sanntid, fokus, nett tilbake). Å skjule den bare her er en ny gren i `refresh` | avvist |
| 5 | B4 | Meldingen har ingen «Prøv igjen», og sier ikke om bildet er borte | low | Intensjonen er en kort melding. Bildet kommer tilbake med en ny adresse. En knapp er et nytt grensesnittvalg | avvist |
| 6 | B5 | Meldingen erstatter `alt`, så det tilgjengelige navnet blir borte | low | Meldingen leses opp. Galleri-knappen har fortsatt opplasterens navn, og bildevinduene har `aria-label` med tittelen | avvist |
| 7 | B6 | Tellingen av ødelagte `<img>` i nettlesertesten kan ikke feile | low | Den fanger et vanlig `<img>` som ikke er byttet ut, men `waitFor` på meldingen feiler først, så den er overflødig og ufarlig. Hullene i dekningen er tatt i rad 20 og 21 | avvist |
| 8 | B7 | Den nye `liveApi`-testen bygger klienten for hånd, og at `destination_revealed` blir `false` er ikke testet | low | Stemmer. Direkte retting: bruker `shareClient({ tables })`, og prøver `null`, `undefined` og `'true'` | patch |
| 9 | B8 | Delingssiden i demo viser ikke tilstanden til destinasjonen | false | I demo er destinasjonen vist med en gang, og demo skal ikke endres (Boundaries, Always) | avvist |
| 10 | B9 | Ny henting for ett bilde laster hele turen og alle bildene på nytt | low | Stemmer, men skjer høyst én gang per 50 minutter etter en feil. Egen signering av bare bildene er en ny kodevei | avvist |
| 11 | B10 | Oppføringen i `deferred-work.md` mangler år, sier «én gang», og de gamle oppføringene er urørt | low | År og «én gang» rettet. At de gamle oppføringene står urørt, er det oppgavelista ber om | patch |
| 12 | B11 | Et bildevindu som er åpent når bildet slettes av en annen, viser den gamle adressen og «Slett bildet» | low | Fantes før: vinduet holdt hele objektet. Sjeldent. Å lukke vinduet er en ny gren | avvist |
| 13 | E3 | Er turen lest fra hurtigbufferen etter en nettfeil, har porten ikke noe tidspunkt | low | Hurtigbufferen brukes bare ved nettfeil. Når nettet kommer tilbake, henter `online` eller fokus turen, og adressene signeres | avvist |
| 14 | E4 | Går klokka bakover, sier porten nei til klokka tar igjen | low | Sjeldent, og en henting ved fokus retter det | avvist |
| 15 | E6 | Nettlesertesten kaster `TypeError` hvis galleriet er tomt | low | Direkte retting: `data.photos?.[0]`, så påstanden «galleriet skal ha et bilde» feiler i stedet | patch |
| 16 | V1 | Koblingen i `TripContext.jsx` (`signed` etter `refresh`, `refreshExpiredMedia` fra `SignedImage`) er ikke prøvd i noen test | forhåndsverifisert | Krever en testrigg for komponenter eller en live-kjøring på over 50 minutter. Teksten i `deferred-work.md` er rettet så den sier dette | defer |
| 17 | V4 | Delingssiden i live (`LiveDel`) tegnes ikke i noen test | forhåndsverifisert | Én linje som kobler to enhetstestede deler. Repoet kan ikke tegne live-sider i tester | defer |
| 18 | V5 | `tests/live/publish.live.js` sammenligner hele svaret fra `loadShareWith` og feiler nå | medium | Stemmer. La til `destination_revealed: false`. `publish.live.js` 10/10 mot `tripbuilder-ai` | patch |
| 19 | V2 | At bildet prøves igjen med ny `src`, og at et åpent bildevindu får den nye adressen, er ikke testet | forhåndsverifisert | Nytt steg i `mobilflyt.e2e.js`: arrangørens fane skriver den gode adressen, og bildet vises i vinduet og i rutenettet uten ny lasting. Prøvd ved å sette vinduet i Galleri tilbake til `focused.url`: steget feilet | patch |
| 20 | V3 | Bare meldingen i Galleri er testet, ikke de andre stedene med `SignedImage` | forhåndsverifisert | Nytt steg: ødelagte bildebevis gir meldingen på posten i Rebus og i køen, og bildet kommer tilbake i køen. Laget og bildevinduet i Admin er fortsatt ikke testet | patch |

## Verification

**Commands:**
- `npm test` -- expected: alle består, også nye tester
- `npm run build && npm run check:dist` -- expected: OK
- `npm run test:e2e` -- expected: alle består
