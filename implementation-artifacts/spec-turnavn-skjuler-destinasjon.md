---
title: 'Turnavnet og andre synlige tekster avslører ikke den hemmelige destinasjonen'
type: 'bugfix'
created: '2026-12-14'
status: 'done'
baseline_commit: 'e85c3d1a119431fcd634d948e4372634d28bd4bc'
route: 'dispatch'
review_loop_iteration: 0
context:
  - '{project-root}/AGENTS.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** I live er destinasjonen hemmelig for deltakerne til arrangøren trykker «Vis destinasjon» (PRD §8 punkt 12). Claude lager likevel turnavn som «Guttetur til Praha», og deltakerne ser turnavnet fra første stund, også i adressen (`/t/<slug>`). Dermed røpes blåturen.

**Approach:** KI-en får beskjed om at destinasjonen er hemmelig, og om at tekstene deltakerne ser før den vises, ikke skal nevne den. Kontrollen av utkastet oppdager destinasjonsnavnet i disse tekstene og ber om nytt forsøk, og Utkast varsler arrangøren uten å stoppe publisering.

**Beslutninger (Kevin, 14. desember):**
- Regelen gjelder **alt deltakerne ser før avsløringen**: turnavnet, beskrivelsen, velkomstbeskjeden, programmet (tittel og beskrivelse) og lagnavnene.
- Kontrollen er **prompt + automatisk kontroll med nytt forsøk + varsel i Utkast**. Varselet stopper ikke publisering.

## Boundaries & Constraints

**Always:**
- Postene (tittel, oppgave og koordinater) og `trips.destination` er allerede skjult for deltakerne (`checkpoints_read`, kolonnerettighetene på `trips`). De kan fortsatt nevne destinasjonen fritt.
- Kontrollen sammenligner med destinasjonen arrangøren skrev i **Ny tur** (`req.destination`), med hele ord og uten forskjell på store og små bokstaver.
- Prompten og kontrollen ligger i de rene modulene og kopieres til `_shared/` med `npm run sync:edge`.

**Never:**
- Ingen migrasjon og ingen endring i RLS. Ikke endre hvordan «Vis destinasjon» virker.
- Ikke kutte eller skrive om tekstene automatisk.
- Varselet i Utkast teller ikke med i «N ting må rettes» og sperrer ikke **Publiser**.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Godt utkast | Destinasjon «Praha», ingen synlig tekst nevner Praha | Godtas på første forsøk | N/A |
| Navnet røper | `trip.name` «Guttetur til Praha» | Feil på `trip.name`, og Claude får nytt forsøk med feilen | Røper det også andre gang: `VALIDATION_FAILED`, og beskrivelsen beholdes |
| Programmet røper | `program_items[2].title` «Lunsj i Praha» | Feil på `program_items[2].title` | Som over |
| Store og små bokstaver | «guttetur i PRAHA» | Oppdages | Som over |
| Flere ledd | Destinasjon «Praha, Tsjekkia» | «Praha» og «Tsjekkia» sjekkes hver for seg | Som over |
| Ord inni et annet ord | Destinasjon «Bø», navn «Bøttetur» | Ingen feil | N/A |
| Posten nevner byen | Post «Finn uret i Praha» | Ingen feil | N/A |
| Arrangøren skriver byen (live) | Utkast med `destination_revealed === false`, navnet endres til «Helg i Praha» | Varsel ved status: navnet nevner destinasjonen. **Publiser** er fortsatt aktiv | N/A |
| Demo | `destination_revealed` er ikke `false` | Ingen varsel | N/A |

</frozen-after-approval>

## Code Map

- `src/lib/validate.js` -- `draftTextIssues` og `TEXT_LIMITS`. Den nye rene funksjonen `destinationLeakIssues(draft, destination)` legges ved siden av, og gir `{ path, message }` som `draftTextIssues`.
- `src/lib/aiDraft.js` -- `SYSTEM` (regellisten i prompten) og `generateWithRetry`, som samler feilene for nytt forsøk. `buildPrompt` sender `req.destination`.
- `src/lib/mockAgent.js:21-29` -- `tripTexts` lager «Tur til ${destination}» og «… i ${destination}». Mock går gjennom `generateWithRetry` i live (`GENERATE_TRIP_MOCK`), og ville feilet kontrollen.
- `src/lib/draftRows.js:34` -- reservenavnet `Tur til ${req.destination}` når navnet er for kort. Det blir også slugen.
- `src/components/DraftEditor.jsx` -- `draft-status` (rundt linje 457) viser feil og **Publiser**. `trip.destination_revealed === false` er allerede testen for «hemmelig» (linje 404). `trip.destination` finnes i live via `get_trip_destination` (`liveApi.js:152-160`).
- `supabase/functions/_shared/` -- kopier fra `npm run sync:edge`. Endres aldri for hånd.
- Ikke endre: `aiRegenerate.js` (forslag gjelder bare poster), migrasjonene, `OverviewTab.jsx` og `src/seed/demo-trip.json`.

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/validate.js` -- legg til `destinationLeakIssues(draft, destination)`. Leddene i destinasjonen deles på `,`, `;`, `/` og parenteser, trimmes, og ledd med færre enn to bokstaver hoppes over. Et treff er hele ord (ikke bokstav eller tall rett før eller etter), uten forskjell på store og små bokstaver, i `trip.name`, `trip.description`, `trip.announcement`, `program_items[i].title` og `.description`, og `teams[i].name`. Meldingen er norsk og uten tekniske ord, for eksempel «Teksten nevner destinasjonen «Praha». Deltakerne ser den før du viser destinasjonen.» -- én ren regel, testbar uten nettleser.
- [x] `src/lib/aiDraft.js` -- ny regel i `SYSTEM`: destinasjonen er hemmelig til arrangøren viser den. Turnavnet, beskrivelsen, velkomstbeskjeden, programmet og lagnavnene skal ikke nevne destinasjonen, landet, bydeler, landemerker eller lokale ord som røper den. Bruk nøytrale beskrivelser («Lunsj ved elva»). Postene kan nevne stedene. I `generateWithRetry` legges `destinationLeakIssues(draft, req.destination)` til feilene -- samme flyt som tekstgrensene.
- [x] `src/lib/mockAgent.js` -- `tripTexts` uten destinasjon, for eksempel navnet «Blåtur» og beskrivelsen «3 dager for 9 deltakere, med program og rebus.» -- mock skal bestå den nye kontrollen.
- [x] `src/lib/draftRows.js` -- reservenavnet blir «Blåtur» -- slugen røper ikke destinasjonen.
- [x] `src/components/DraftEditor.jsx` -- når `trip.destination_revealed === false` og `trip.destination` finnes, vis treffene fra `destinationLeakIssues` som et varsel i `draft-status`. Bruk en egen klasse, ikke `field-error`, og ikke tell dem i `errors.count` -- arrangøren får vite det, men kan publisere.
- [x] `npm run sync:edge` -- oppdater `_shared/`.
- [x] Tester: `tests/validate.test.js` (alle radene i matrisen), `tests/aiDraft.test.js` (regelen står i prompten, og en lekkasje gir nytt forsøk og så `VALIDATION_FAILED`), `tests/mockAgent.test.js` og `tests/draftRows.test.js` (oppdater forventningene til «Tur til …»).
- [x] `README.md` (Generering med Claude) og `implementation-artifacts/deferred-work.md` -- beskriv regelen, og at landemerker og andre navneformer (for eksempel «Prague») ikke fanges av kontrollen, bare av prompten.

**Acceptance Criteria:**
- Gitt en forespørsel til «Praha» og et svar fra KI-en der et program-, lag- eller turnavn nevner Praha, når `generateWithRetry` kjører, så får andre forsøk feilen med stien, og utkastet godtas bare uten lekkasje.
- Gitt mock-agenten i demo og i live, når et utkast lages, så består det kontrollen, og ingen synlig tekst nevner destinasjonen.
- Gitt et utkast i live der destinasjonen er skjult, når arrangøren skriver destinasjonen i turnavnet, så vises varselet, og **Publiser** kan fortsatt trykkes når utkastet ellers er uten feil.

## Implementation Notes

- `destinationLeakIssues` ligger i `validate.js`. Betingelsen for varselet i Utkast er skilt ut som den rene funksjonen `destinationLeakWarnings(draft)` i `draftEdit.js`, så radene «Arrangøren skriver byen» og «Demo» i matrisen har enhetstester (`tests/draftEdit.test.js`). `DraftEditor.jsx` bruker den.
- Varselet vises som `ul.draft-general.draft-warning` i fargen `--warning` (#b45309, omtrent 5:1 mot hvitt), med et feltnavn foran (`leakLabel`), for eksempel «Programmet, Lunsj: …».
- `draftRows.js`: slugen lages nå av det endelige navnet, så et for kort navn gir `blatur-xxxxxx`.
- `e2e/publisering.e2e.js` er oppdatert til mock-teksten «Blåtur» og «3 dager for 9 deltakere …». Den sto ikke i spesifikasjonen, men nettlesertestene ville feilet uten.
- `npm run sync:edge` kopierte `validate.js`, `aiDraft.js`, `mockAgent.js` og `draftEdit.js` til `_shared/`.
- Verifisert: `npm test` 1111/1111, `npm run build && npm run check:dist` OK, migrasjonstestene OK og `npm run test:e2e` 84/84. Ikke verifisert i live: det krever `npx supabase functions deploy generate-trip`.
- Etter review (8 rettelser, se triageloggen):
  - Destinasjonen normaliseres (NFC) og deles også på «&», bindestrek med mellomrom rundt og ordet «og». Mellomrom i et ledd treffer `\s+`.
  - Meldingen er nøytral, så den passer både for arrangøren og for KI-en.
  - `leakLabel` og `named` ligger nå i `draftEdit.js` med tester.
  - Varselet har `role="status"`.
  - Nytt steg i `e2e/utkast.e2e.js` viser varselet og at **Publiser** er aktiv.
  - Verifisert på nytt: `npm test` 1115/1115, bygget og `check:dist` OK, migrasjonstestene OK og `npm run test:e2e` 85/85.

## Spec Change Log

## Review Triage Log

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|---|---|---|---|---|
| 1 | verification-gap | Varselet i Utkast vises aldri i noen test, og **Publiser** kan bli sperret uten at noen test merker det | medium | Bekreftet: e2e kjører i demo med `destination_revealed: true`, og ingen test rendrer `DraftEditor`. Akseptansekriterium 3 er bare dekket av den rene funksjonen | patch |
| 2 | edge-case | Destinasjoner som er vanlige ord («Ski») kan gi `VALIDATION_FAILED` | low | Ekte, men sjeldent for en blåtur, og KI-en får feilen med ordet i det nye forsøket. En stoppordliste ville lagt til kompleksitet | avvist |
| 3 | edge-case, blind | Ledd skilt med « og », « - », « – » eller «&» blir ett ledd, så «Praha og Wien» fanger ikke «Praha» | medium | Bekreftet: `split(/[,;/()]/)` gir ett ledd. Destinasjonen er fritekst | patch |
| 4 | edge-case, blind | Ingen NFC-normalisering, og mellomrom i leddet må stemme nøyaktig («New  York», NBSP) | low | Ekte. Rettelsen er direkte: NFC på begge sider og `\s+` for mellomrom i leddet | patch |
| 5 | blind | Aksenter brettes ikke («Malaga» for «Málaga») | low | Ekte, men samme klasse som «Prague», som spesifikasjonen godtar. Føres inn i begrensningene i README og deferred-work | patch (bare dokumentasjon) |
| 6 | edge-case, blind | `leakLabel` gir rare etiketter for tom tittel eller tomt lagnavn, sier ikke om tittel eller beskrivelse traff, og ligger utestet i komponenten | low | Bekreftet ved lesing. Flyttes til `draftEdit.js` med test, og bruker `named` | patch |
| 7 | edge-case | Slugen kan fortsatt røpe destinasjonen når navnet har minst to tegn | false | Navnet er kontrollert av `generateWithRetry` før `draftRows` lagrer det, og slugen endres ikke ved redigering. Gamle utkast står alt i deferred-work | avvist |
| 8 | blind | Meldingen sier «du», men sendes også til KI-en, og sier ikke hva som skal gjøres | low | Ekte. Rettelsen er en direkte endring av teksten | patch |
| 9 | blind | Loggen for SM-2 skiller ikke lekkasjer fra andre feil | low | Ekte, men ny form på logglinjen. Ikke nødvendig for denne endringen | avvist |
| 10 | blind | Arrangøren får en generell melding når genereringen feiler på grunn av lekkasje | low | Ekte, men det krever to lekkasjer på rad etter tydelig tilbakemelding. En egen melding er ny gren | avvist |
| 11 | blind | Testen «… teksten skrives ikke om» sjekker inndataobjektet og beviser ingenting | low | Bekreftet: `leak.trip.name` er den falske modellens objekt | patch |
| 12 | blind | De nye mock-tilfellene «Bergen» og «Praha, Tsjekkia» består alltid | low | Bekreftet: `buildMockDraft` bruker ikke `req.destination`. En kommentar gjør det tydelig | patch |
| 13 | blind | Varselet er ikke `aria-live`, og skriften er 13 px | low | Ekte. Rettelsen er direkte: `role="status"` og samme størrelse som resten | patch |
| 14 | blind | Varselet forsvinner stille hvis destinasjonen ikke kan hentes | low | Ekte, men feilen fantes før og logges. En egen melding er ny gren | avvist |
| 15 | blind | Ingen varsel i Admin etter publisering, og gamle utkast har fortsatt «Tur til X» i slugen | medium | Ekte, men intensjonen gjelder varsel i Utkast. Gamle utkast står alt i deferred-work | defer |

## Design Notes

Kontrollen er bevisst enkel: den fanger destinasjonen slik arrangøren skrev den, ikke andre språkformer («Prague»), bøyde former («Prahas») eller landemerker. Prompten tar resten. En kontroll av landemerker ville krevd en liste per by, eller et nytt KI-kall, og flere genereringer ville feilet.

## Verification

**Commands:**
- `npm test` -- expected: alle består, også de nye testene
- `npm run build && npm run check:dist` -- expected: OK
- `npm run test:e2e` -- expected: alle består
- `npm run sync:edge && git status --short supabase/functions/_shared` -- expected: bare de tilsiktede kopiene er endret

**Manual checks (if no CLI):**
- Live, etter `npx supabase functions deploy generate-trip`: lag en tur til en ekte by. Ingen synlig tekst nevner byen. Skriv byen i turnavnet i Utkast, så vises varselet, og **Publiser** er fortsatt aktiv.
