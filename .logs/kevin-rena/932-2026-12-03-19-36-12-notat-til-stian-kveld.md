# Notat til Stian, kveld 3. desember

## 2026-12-03 kl. 19:36 — Kevin Renå

### Oppgave
Sende Stian det han må gjøre etter PR #61 og #60. Kevin valgte et notat i repoet med PR og merge (Slack er ikke autorisert).

### Plan
- Skrive `docs/notater/til-stian-2026-12-03-kveld.md` og lenke det fra TODO.md.

### Resultat
- **Notatet:**
  - Tre steg for Stian: legge ut `generate-trip`, sjekke én logglinje (mock og ekte) og sette opp daglig Cron for `purge-media`.
  - Det som er nytt i `main` (PR #54, #56, #59 og #61).
  - Det som er verdt å vite: `purge-media` rydder ekte turer når live-testene kjøres, at sanntid en gang brukte over 5 s i loggen hans, at Kevin mangler `PURGE_MEDIA_TOKEN`, og at CAPTCHA kommer før adressen deles.
- **Commit:** `5d30ef6`.

### Åpne punkter
Ingen nye. Punktene står i issues.md fra før.
