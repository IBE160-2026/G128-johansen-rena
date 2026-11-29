# Supabase-delene i Epic 2: oppstart

## 2026-11-29 kl. 18:10 — StianKnollSkole

### Oppgave
Finne hvilke oppgaver Stian har, starte Supabase-delene i Epic 2 (Story 2.1 og 2.4), sette språket i BMAD til norsk og skrive et notat til Kevin.

### Plan
- Leste Kevins [rapport til Stian](../../docs/rapport-til-stian-2026-11-26.md) og [loggen til den](../kevin-rena/962-2026-11-26-22-24-47-rapport-til-stian.md), og begge issues-listene.
- Avklarte oppsettet med Stian: et nytt hostet Supabase-prosjekt (ikke «CharterFeber AI»). Det finnes ingen Anthropic-nøkkel ennå, så Edge Function testes med falske Claude-svar.
- `bmad-build` stoppet med `missing config value communication_language`. Rettet det før bygging.

### Resultat
- `_bmad/custom/config.toml` fikk `[core] communication_language = "Norwegian"`. Verdien sto i `_bmad/core/config.yaml`, men ikke i `_bmad/config.toml`, som skriptene leser. `render_skill.py` for `bmad-build` virker nå.
- [docs/til-kevin-2026-11-29.md](../../docs/til-kevin-2026-11-29.md) forklarer endringen og sier at Stian har begynt på 2.1 og 2.4.
- Begge ble committet på branchen `bmad-sprak-norsk` (`0bd8e8a`). Branchen er ikke pushet.
- Arbeidet med Story 2.1 og 2.4 er ikke startet. Maskinen har verken Supabase CLI eller Docker.

### Åpne punkter
- Lag et nytt Supabase-prosjekt, og legg URL og publishable key i en lokal `.env`.
- Installer Supabase CLI (brew) og kjør `supabase login`, så migrasjonene og Edge Function kan legges ut.
- Story 2.1 (magisk lenke, trips og trip_members, RLS) og 2.4 (generate-trip, program_items, checkpoints og teams) er ikke startet.
- Anthropic-nøkkel mangler; det ekte Claude-kallet i 2.4 kan ikke prøves før den finnes.
