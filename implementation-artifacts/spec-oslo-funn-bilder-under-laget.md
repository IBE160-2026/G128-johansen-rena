---
title: 'Bildebevis under Laget, bare for eget lag (funn 6 fra Oslo-testen)'
type: 'feature'
created: '2026-12-09'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: ['{project-root}/AGENTS.md']
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Under Laget ser deltakeren lagets innsendinger med post, tidspunkt, notat og status, men ikke bildene laget sendte inn (funn 6 fra Oslo-testen 9. desember). Stian valgte «bare eget lag».

**Approach:** Hver innsending i «Lagets innsendinger» (som alt bare viser eget lag) får bildebeviset som et lite bilde. Bildet er en knapp som åpner det i stort format i samme `photo-modal` som Rebus, Admin og Galleriet bruker. Uten URL (slettet etter 30 dager eller ikke signert) vises «Bildebevis mangler eller er slettet etter 30 dager.», som i godkjenningskøen. Notatet og avvisningsgrunnen vises som før. Gjelder demo og live. Ingen migrasjon og ingen nye data: `submissions[].url` er alt signert i `loadTripData` (live) og satt ved innsending (demo). Knappen har aria-label med postens tittel, og bildet har alt-tekst. Uten nett vises ingenting nytt (som før).

</frozen-after-approval>

## Implementation Notes

- `src/pages/Team.jsx`: hver innsending i «Lagets innsendinger» har bildebeviset som knapp (`submission-thumbnail team-proof`, samme utseende som godkjenningskøen) med aria-label «Vis bildebeviset for <post> i stort format». Bildet i knappen har tom alt-tekst, fordi knappen har aria-label. Knappen åpner `Dialog className="photo-modal"` med «Lukk bilde», som i Rebus. Uten `url` vises teksten fra godkjenningskøen.
- `src/styles.css`: `.team-proof` (trykkflate minst `--tap-min`, bildet krymper til 40vw på smale skjermer).
- `e2e/endringer.e2e.js`: nytt steg etter 4.2. Det viser at bare eget lags innsendinger vises, sjekker aria-label og alt-tekst, og åpner og lukker bildet.
- Ingen endring i data eller RLS: alle medlemmer kan alt lese alle innsendinger (`submissions_read`), og Laget har alltid filtrert på eget lag.
- Etter gjennomgangen: wrapperen har `submission-details` (`flex:1;min-width:0`), og teksten står under bildet. Uten dette gikk raden utenfor på 360 og 320 px (vist ved å fjerne rettelsen og kjøre steget på nytt). Steget legger inn en innsending fra et annet lag og en uten bilde fra arrangørfanen (storage-hendelse), og sjekker 390, 360 og 320 px.
- Verifisering: `npm test` 1063/1063, `npm run build` ok, `npm run test:e2e` 81/81.

## Review Triage Log

| # | Funn (blind hunter) | Vurdering | Begrunnelse | Rute |
|---|------|-----------|-------------|------|
| 1 | «Bare eget lag»-sjekken i testen kunne ikke feile (bare én innsending) | medium | Ekte: demo starter med `submissions: []` | patch: en innsending fra et annet lag legges inn, og testen sjekker at den ikke vises |
| 2 | Raden kan gå utenfor skjermen på smale telefoner | medium | Ekte på 360 og 320 px. Steget feilet uten rettelsen | patch: `submission-details` og teksten under bildet. Testen sjekker 390, 360 og 320 px |
| 3 | Dialogen er kopiert fra Rebus | low | Fire sider bruker samme mønster inline. Ingen konkret skade nå | avvist |
| 4 | Teksten for manglende bilde er utestet | low | Ekte og billig å teste | patch: innsending uten bilde i steget |
| 5 | Teksten for manglende bilde står i to filer | low | Ingen konkret skade, ordlyden er bevisst lik | avvist |
| 6 | Signert URL utløper etter en time, og da vises et ødelagt bilde | medium (ikke verifisert) | Gjelder Rebus, Galleriet og Admin fra før. Om ny henting skjer ofte nok, må prøves i live | defer |
| 7 | Escape og fokus tilbake er ikke testet her | low | `Dialog` er testet med tastatur i `tastatur.e2e.js` | avvist |
| 8 | `min-height` uten effekt og misvisende CSS-kommentar | low | Ekte | patch: fjernet og kommentaren skrevet om |
