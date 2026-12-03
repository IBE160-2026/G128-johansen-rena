# Teksten om destinasjonen i Admin

## 2026-12-03 kl. 18:30 — Kevin Renå

### Oppgave
Følge opp beslutning 5 fra arbeidsmøtet (PRD §8 punkt 12): Admin skal si tydelig at rebusen åpner når destinasjonen vises.

### Plan
- Flytte tekstene til en ren funksjon (`destinationTexts` i `src/lib/core.js`) og bruke den i `OverviewTab.jsx`.
- Gjøre knappen til en handling i stedet for en tilstand.
- Se resultatet i nettleseren på 390 px.

### Resultat
- **Skjult:** «Destinasjonen er skjult». Deltakerne ser verken byen eller rebusen, rebusen åpner når du viser destinasjonen, og lagene kan ikke sende inn før det. Knappen heter «Vis destinasjon» og er primær.
- **Synlig:** «Destinasjonen er synlig». Deltakerne ser byen, og rebusen er åpen. Skjuler du destinasjonen igjen, stenges rebusen. Knappen heter «Skjul igjen» og er en omriss-knapp.
- **Før:** «Vis destinasjon» med «Avslør byen for alle deltakere», og en knapp som viste tilstanden («Hemmelig» eller «Synlig ✓»).
- **Delingssiden i live** sier nå at både destinasjonen og rebusen er skjult til arrangøren trykker «Vis destinasjon».
- **Commit:** ed41917.
- **Tester og kontroll:**
  - Én ny enhetstest, og `npm test` 947/947.
  - e2e 64/64 og bygget OK.
  - Et midlertidig nettleserskript i demo viste begge tilstandene, ingen sidelengs rulling og ingen trykkflater under 48 px. Deltakeren ser «Rebusen er ikke åpnet» når destinasjonen er skjult.
  - Skriptet er slettet. Skjermbildene ligger i `e2e/artifacts/`, som git ignorerer.
- **Knappefargen:** Knappen så grå ut i det første skjermbildet. Det var overgangen på 0,15 s, og etter den er fargen den samme som på de andre primærknappene.

### Åpne punkter
Ingen.
