# Epic 6 Context: Regenerering og KI-forslag

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Arrangøren kan skrive en kort instruksjon i naturlig språk, som «gjør denne posten vanskeligere», og få et nytt KI-forslag for ett element uten å starte turen på nytt og uten at resten av turen endres. Gruppen har besluttet (2026-12-03) at bare en minimal versjon bygges i V1: Story 6.1, nytt forslag for én post i Utkast, og først etter at deploy og test på telefon er gjort. Story 6.2 (en dag eller en programpost) og Story 6.3 (KI-forslag på en publisert tur) er utsatt arbeid og blir stående i backlog.

## Stories

- Story 6.1: Arrangøren regenererer én post (bygges i V1)
- Story 6.2: Arrangøren regenererer en dag eller en programpost (utsatt)
- Story 6.3: KI-forslag på en publisert tur (utsatt)

## Requirements & Constraints

- Arrangøren kan sende et nytt kall i naturlig språk for ett enkelt element. Bare det valgte elementet endres, og andre poster påvirkes ikke.
- Forslaget vises ved siden av den gjeldende posten med «Bruk» og «Behold gammel». Ingenting endres før arrangøren har trykket «Bruk».
- Ved «Bruk» slås forslaget sammen med turen, og hele turen valideres. Et ugyldig resultat tas aldri i bruk og vises aldri som akseptert. Samme kvalitetskrav som for genererte utkast gjelder: 100 % av utkast som lagres eller vises, validerer.
- Forslaget må fortsatt oppfylle regler for poster: gyldige koordinater innenfor turens område, opplåsingsradius og gyldige poeng.
- Kjerneflyten skal kunne kjøres i demo-modus uten eksterne kontoer, så regenerering må ha en mock i demo.
- Ekte KI bruker én Claude-nøkkel med lav kostnadsgrense, og den er ment for måling og eksamen. Hold antall kall lavt.
- Mikrotekst er på norsk, uten tekniske ord for brukeren. Knapper er minst 48 px høye, og status vises aldri bare med farge.

## Technical Decisions

- Klienten kaller `api.regenerate({ kind, id, instruction })` gjennom `src/lib/api.js`: en mock i demo og Edge Function `regenerate-part` i live. All datatilgang går gjennom `api.js` (AD-4).
- Claude kalles bare i `supabase/functions/`. Nøkkelen er en Supabase-secret (`ANTHROPIC_API_KEY`), har aldri `VITE_`-prefiks og finnes aldri i frontendbygget (AD-9).
- `regenerate-part` får hele turen og `{ kind, id?, instruction }`. Kontrakten tillater `kind` lik `day`, `post`, `program_item`, `new_post` og `new_program_item`, men V1 trenger bare `post`. For et eksisterende element returnerer funksjonen bare det nye elementet med samme `id` (AD-12).
- Klienten slår elementet sammen og kjører `validateTrip()` på hele turen. `TripDraft` og `validateTrip()` i `validate.js` er den eneste kontrakten (AD-2, AD-3).
- Turstruktur lagres direkte mot databasen med supabase-js, vernet av RLS og `CHECK`. Det finnes ingen `save-trip` eller versjonskontroll, og siste skriving vinner (AD-17).
- Rene funksjoner (for eksempel sammenslåing) hører hjemme i `src/lib/` og testes med `node:test`.
- For utsatt arbeid: `day` betyr alle programposter med samme `event_date`. På en publisert tur går et forslag først live etter «Bruk», og poster med innsendinger deaktiveres og slettes aldri (AD-13).

## UX & Interaction Patterns

- Regenerer-feltet ligger per element i Utkast: en kommando i fritekst og knappen «Nytt forslag». Forslaget vises ved siden av gjeldende versjon med «Bruk» og «Behold gammel».
- Utkast har to kolonner fra 1024 px. Valideringsfeil vises med rød kant og en forklaring ved feltet.
- For utsatt arbeid (6.3): «Ny post med KI» og «Nytt forslag» i Rediger underveis bruker samme mønster, men med «Bruk» og «Forkast».

## Cross-Story Dependencies

- 6.1 bygger på Utkast og redigering (Story 2.5), `validateTrip()` (Story 1.2) og mønsteret fra `generate-trip` med Claude i Edge Function (Story 2.4).
- 6.1 skal bygges etter live-oppsett og deploy (Story 7.4) og test på telefon.
- 6.2 og 6.3 ville bygge på 6.1. 6.3 ville i tillegg bruke lagring og «Endret»-merkene for endringer underveis fra Epic 5.
