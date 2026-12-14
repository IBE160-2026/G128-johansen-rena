# Turnavnet skjuler destinasjonen

## 2026-12-14 kl. 20:15 — Kevin Renå

### Oppgave
Kevin hadde tid igjen før levering og valgte tre rettelser. Først tas den han selv fant: KI-en lager turnavn som «Guttetur til Praha», og deltakerne ser navnet før destinasjonen vises, så blåturen røpes. Delingssiden og bildene som utløper etter en time, tas i en egen spesifikasjon etterpå (`deferred-work.md`).

### Plan
- `bmad-build` med spesifikasjon, underagent som implementerer og review med tre underagenter.
- Spesifikasjon: [spec-turnavn-skjuler-destinasjon.md](../../implementation-artifacts/spec-turnavn-skjuler-destinasjon.md).
- Kevins beslutninger:
  - Regelen gjelder alt deltakerne ser før avsløringen: turnavnet, beskrivelsen, velkomstbeskjeden, programmet og lagnavnene.
  - Kontrollen er prompt, automatisk kontroll med nytt forsøk, og et varsel i Utkast som ikke sperrer **Publiser**.

### Resultat
- **Prompten:** en ny regel i `aiDraft.js`.
- **Kontrollen:** `destinationLeakIssues` i `validate.js` finner destinasjonen som helt ord, uten forskjell på store og små bokstaver. Den deler destinasjonen på flere ledd, normaliserer med NFC og lar mellomrom treffe fleksibelt.
- **Varselet i Utkast:** `destinationLeakWarnings` og `leakLabel` i `draftEdit.js`.
- **To lekkasjer til er rettet:** mock-agenten og reservenavnet i `draftRows.js` nevner ikke destinasjonen lenger.
- **Review:** 19 funn fra tre reviewere, samlet til 15 rader. 9 er rettet, 1 er utsatt (varsel i Admin etter publisering) og 5 er avvist, med begrunnelse i triageloggen.
- **Verifisert:** `npm test` 1115/1115, bygget og `check:dist` OK, migrasjonstestene OK og `npm run test:e2e` 85/85. Commit `8e686ab`.

### Åpne punkter
- `generate-trip` må legges ut på nytt i Supabase (`npm run sync:edge` og `npx supabase functions deploy generate-trip`) før endringen gjelder i live, og så må en tur til en ekte by prøves.
- Neste spesifikasjon: delingssiden som sier feil om destinasjonen, og bilder som utløper etter en time.

## 2026-12-14 kl. 20:22 — Kevin Renå

### Oppgave
Legge ut `generate-trip` på nytt, så den nye regelen om hemmelig destinasjon gjelder i live.

### Plan
- `npm run sync:edge`, og så legge ut funksjonen til «tripbuilder-ai» etter Kevins bekreftelse. Supabase CLI krever egen bekreftelse for produksjon.

### Resultat
- `npm run sync:edge` ga ingen endringer, fordi `_shared/` alt var i takt med `main` (PR #104).
- Supabase CLI var ikke koblet til prosjektet på Kevins maskin. Referansen til «tripbuilder-ai» ble kontrollert mot `VITE_SUPABASE_URL` i `.env` før utleggingen, og prosjektet «CharterFeber AI» ble ikke rørt.
- `npx supabase functions deploy generate-trip --remote=<ref> --yes`: «Deployed Functions». `generate-trip` er `ACTIVE` i versjon 17.
- Røyktest: et kall uten innlogging gir `401 UNAUTHORIZED`, og ingen KI-kreditt ble brukt.

### Åpne punkter
- Prøve en tur til en ekte by i live og sjekke at turnavnet, beskrivelsen og programmet ikke nevner byen.
