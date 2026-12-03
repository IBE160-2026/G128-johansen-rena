# Tastaturtest og microcopy

## 2026-12-03 kl. 11:45 — Kevin Renå

### Oppgave
Story 7.2, resten uten Stian: test av bare tastatur og kontroll av mikroteksten mot «Voice and Tone».

### Plan
- `page.press` i e2e-harnessen (ekte tastetrykk via CDP) og `tastatur.e2e.js`.
- `tekst.e2e.js` som leter etter tekniske ord, engelsk og for mange utropstegn på alle sider.
- Rette det testene finner.

### Resultat
- Tastaturtesten fant at alle tre vinduer (innsending, galleri, bildebevis i Admin) manglet fokus inn, fokusfelle og Escape. Ny komponent `src/components/Dialog.jsx` brukes av alle tre; fokus går tilbake til det som var valgt.
- Sidene har ellers Tab-rekkefølge som når alt, og synlig fokus overalt.
- Tekstskanningen fant ingenting (negativ kontroll viste at den kan feile). Mikroteksten er altså fri for de ordene den leter etter, men er ikke lest med tanke på tone.
- 930 enhetstester, 59 e2e-steg (var 44), bygget OK. TODO, SENSOR.md og e2e/README oppdatert. Ikke pushet.

### Åpne punkter
- Skjermleser (VoiceOver) er ikke prøvd for hånd.
- Mikroteksten er ikke lest gjennom manuelt mot tonen i EXPERIENCE.md.
- Måling på ekte telefon og publisert adresse gjenstår.
