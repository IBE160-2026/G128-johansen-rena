---
title: 'Legge til og fjerne poster og programposter i utkastet (funn 2 fra Oslo-testen)'
type: 'feature'
created: '2026-12-09'
status: 'done'
baseline_commit: '7602d5a415a6d141061bcdb24ad1b98176934811'
route: 'dispatch'
review_loop_iteration: 0
context: ['{project-root}/AGENTS.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** I Utkast kan arrangøren bare redigere de postene og programpostene KI-en laget. Det går ikke an å legge til en post eller programpost, eller å fjerne en som ikke passer, før turen publiseres (funn 2 fra Oslo-testen 9. desember).

**Approach:** I fanene Program og Poster får arrangøren «Legg til programpost» og «Legg til post» nederst i lista, og «Fjern» på hvert kort (med bekreftelse). Dette virker i demo (lagres i nettleseren som før) og i live: autolagringen sender nye rader som insert og fjernede rader som delete. Rekkefølgen endres ikke (ingen flytting).

## Boundaries & Constraints

**Always:**
- Begge delene (demo og live) går gjennom `update(fn)` med rene funksjoner i `draftEdit.js`. Sidene eier lagringen som før.
- En ny post får blank tittel og beskrivelse, 10 poeng, radius 50 m, `requires_location: false`, `status: 'active'`, plassering i midten av turens område og `position` = høyeste + 1. Den velges, så kartet viser den. Fokus går til tittelfeltet.
- En ny programpost får blank tittel og beskrivelse, kl. 12:00, og første dato i perioden uten programposter (ellers turens startdato). Fokus går til tittelfeltet.
- Når en post fjernes, nummereres de resterende postene 1..n i rekkefølgen de står i. I live lagres `position` som et vanlig felt.
- Live: en ny rad sendes først når alle feltene databasen krever, er gyldige. Til da vises «Ikke lagret» ved feltet (samme mekanisme som `held`), og publisering er sperret som før. En rad som fjernes før den er lagret, sendes aldri.
- Live: insert er idempotent (upsert på id, eller duplikat regnet som lagret med de nyeste verdiene), så «Prøv igjen» etter en tapt respons ikke lager en feil. En delete som treffer null rader, regnes som lagret.
- Grense: høyst `MAX_POSTS` (100) poster og 100 programposter. Knappen er deaktivert ved grensen, med en forklaring.
- «Fjern» har aria-label med elementets tittel, og bekreftes med `window.confirm` som nevner tittelen (eller «uten tittel»). Etter fjerning går fokus til «Legg til»-knappen i samme fane.
- Skrivebeskyttet utkast (`readOnly`) skjuler eller deaktiverer knappene.
- Tekster på norsk, uten utropstegn.

**Never:**
- Ingen migrasjon. RLS gir allerede arrangøren insert og delete i `program_items` og `checkpoints`.
- Ingen flytting eller sortering, ingen endringer i Lag-fanen og ingen endringer i Admin for publiserte turer.
- Ingen plassholdertekster som kan bli publisert ved en feil (for eksempel «Skriv oppgaven her»).

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Legg til post, live | Arrangøren trykker «Legg til post» og skriver tittel og beskrivelse | Kortet vises med en gang. Etter pausen sendes én insert med `trip_id`. Status «Lagret» | Blank tittel eller beskrivelse gir «Ikke lagret» ved feltet. Ingen insert |
| Fjern lagret post, live | Bekreftet «Fjern» | Delete for raden, og patcher for `position` på postene etter | Nettfeil gir «Prøv igjen». Retry sender det samme |
| Fjern ulagret post | Ny post uten tittel fjernes | Forsvinner, ingen kall | – |
| Siste programpost på en dato fjernes | – | Fjernes. Telleren viser «Datoen … mangler programposter», og Publiser sperres | – |
| Demo | Legg til eller fjern, og last siden på nytt | Endringen er lagret i nettleseren | «Kunne ikke lagre» som før |
| Avbryt | `confirm` gir false | Ingenting endres | – |

</frozen-after-approval>

## Code Map

- `src/lib/draftEdit.js` -- nye rene funksjoner: `addProgramItem(draft, id)`, `addCheckpoint(draft, id)`, `removeElement(draft, section, id)` (nummererer poster på nytt). Id sendes inn (rene funksjoner). `updateElement` brukes som mønster
- `src/lib/draftSync.js` -- `draftChanges` gir også `{ op: 'insert', table, id, row }` for id-er bare i `next` (alle `SYNC_FIELDS` pluss `trip_id`, og for poster `status` og `position`, sjekket med `RULES`, ellers `held`) og `{ op: 'delete', table, id }` for id-er bare i `base` (bare `program_items`/`checkpoints`). `position` legges til `SYNC_FIELDS.checkpoints` med en heltallsregel. `applyPatches` legger til eller fjerner rader i `base`. Patcher uten `op` er oppdateringer som før
- `src/lib/liveApi.js` `saveDraftChangesWith` -- håndterer `op` (rekkefølge: delete, insert, update). Insert og update må gi én rad. Delete med null rader er ok
- `src/hooks/useDraftAutosave.js` -- trenger trolig ingen endring (det går gjennom `draftChanges`/`applyPatches`). Verifiser `settle` og `beforeunload` med inserts som holdes tilbake
- `src/components/DraftEditor.jsx` -- knappene i `programPanel` og `postPanel`. `selected` settes til den nye posten. Bruk `crypto.randomUUID()` (polyfill i `src/lib/uuid.js`)
- `src/lib/validate.js` -- `MAX_POSTS` gjenbrukes. Ingen endring i regler
- `src/pages/Utkast.jsx` -- ingen endring forventet (demo `apply`, live `useDraftAutosave`)
- `src/styles.css` -- plassering av knappene og «Fjern» i kortet, mobil 390 px
- Ikke endre: `draftRows.js`, migrasjoner, Admin-fanene

## Tasks & Acceptance

**Execution:**
- [x] `src/lib/draftEdit.js` -- legg til, fjern og nummerer på nytt -- ren logikk som deles av demo og live
- [x] `src/lib/draftSync.js` -- insert- og delete-patcher, tilbakeholdte inserts og `position` -- live-lagring
- [x] `src/lib/liveApi.js` -- utfør `op` idempotent -- tåle «Prøv igjen»
- [x] `src/components/DraftEditor.jsx`, `src/styles.css` -- knapper, bekreftelse, fokus og grenser
- [x] `tests/draftEdit.test.js`, `tests/draftSync.test.js`, `tests/liveApi.test.js` -- matrisen over, også fjerning før insert, ventende retry og nummerering
- [x] `e2e/` (demo, 390 px) -- legg til og fjern en post og en programpost, last på nytt, avbryt-bekreftelsen, tastaturfokus
- [x] `tests/live/draftEdit.live.js` -- insert og delete i et ekte utkast. En annen bruker får ikke sette inn eller slette
- [x] `README.md` -- kort om å legge til og fjerne i utkastet

**Acceptance Criteria:**
- Given et utkast i live, when arrangøren legger til en post med tittel og beskrivelse og laster siden på nytt, then posten er der med samme verdier og plass sist.
- Given fem poster, when post 2 fjernes, then de fire andre heter 1.–4., i live også etter ny lasting.
- Given en ny post som ikke er lagret (blank tittel), when arrangøren prøver å publisere, then Publiser er sperret.
- Given 100 poster, then «Legg til post» er deaktivert, med en forklaring.

## Implementation Notes

## Spec Change Log

## Review Triage Log

| # | Kilde | Funn | Vurdering | Begrunnelse | Rute |
|---|-------|------|-----------|-------------|------|
| 1 | verification-gap, blind | Regnskapet for `unconfirmed` i kroken er utestet | medium | Ingen test kjører kroken. Fjernes `set`-linjen, feiler ingenting | patch: ren `trackUnconfirmed` i draftSync.js med tester |
| 2 | verification-gap | `readOnly` skjuler knappene, men er utestet | medium | Ingen test rendrer live-editoren | defer (deferred-work) |
| 3 | verification-gap, blind, edge | Delete med 0 rader regnes som lagret, også ved RLS-avslag | low | Valgt i specen (frozen). Gjelder bare en lagring med bare delete etter mistet tilgang. Neste oppdatering gir NOT_FOUND | avvist |
| 4 | blind, edge | Gammel fane kan sette inn og slette i en publisert tur | medium | Ekte. RLS sjekker ikke status. Svakheten for oppdateringer er utsatt fra før | defer (krever migrasjon) |
| 5 | blind | Grensen på 100 sjekkes bare i UI | low | Krever to faner eller endret lagring. Å sjekke i validateTrip endrer reglene for publisering | avvist |
| 6 | blind | Fjerning gir én oppdatering per post etter | low | Turer har typisk ca. 10 poster. En feil sendes på nytt ved «Prøv igjen» | avvist |
| 7 | blind, edge | «Legg til post» gjør ingenting når midtpunktet er ugyldig | false | `updateArea` tar bare imot et gyldig område, og `loadDraftTripWith` avviser ugyldige. Gammel demofane får STALE_DRAFT. `selectedPost` faller tilbake til første post | avvist |
| 8 | blind, edge | Ny post kan få et nummer som er i bruk når nummer mangler | false | `normalizeDraft`, mockAgent og draftRows gir alltid `position` = i+1 | avvist |
| 9 | edge | `position` ved INT4_MAX | false | Nummer er 1..n. Kan ikke nås fra UI | avvist |
| 10 | edge | `freeProgramDate` med ugyldig startdato | false | Utkast valideres ved generering og lasting. Periode kan ikke redigeres | avvist |
| 11 | blind, edge | Ny programpost flytter seg etter ny lasting i live | low | Ekte, men ønsket (sortert etter dato og klokkeslett). README sa «nederst» | patch: én setning i README |
| 12 | edge | `next[section]` som ikke er en liste gir delete av alt | false | Alle redigeringsfunksjoner beholder listene, og editoren ville krasjet på `.map` før lagring | avvist |
| 13 | edge | Insert etter mistet tilgang gir SAVE_FAILED, ikke NOT_FOUND | low | Ekte: 42501/23503 blir «Sjekk nettet». Rettingen er en kodeoversettelse | patch |
| 14 | blind | Dupliserte datohjelpere og grense i ulike filer | low | Ingen navngitt skade | avvist |
| 15 | blind | Ingen aria-live ved fjerning, ingen angre, bekreftelsen nevner ikke datoen | low | Fokus flyttes til «Legg til» (leses opp). Telleren viser manglende dato med en gang. Angre er et nytt designvalg | avvist |
| 16 | blind | e2e mangler grense for programposter, fjerning av valgt post og beforeunload | low | Enhetstester dekker `MAX_PROGRAM_ITEMS`. `selectedPost` har fallback | avvist |

## Verification

**Commands:**
- `npm test` -- expected: alt grønt (også `tests/edgeShared.test.js`)
- `npm run build` -- expected: ingen feil
- `npm run test:e2e` -- expected: alt grønt
- `node --test tests/live/draftEdit.live.js` -- expected: grønt (kjøres alene på grunn av grensen for innlogginger)
