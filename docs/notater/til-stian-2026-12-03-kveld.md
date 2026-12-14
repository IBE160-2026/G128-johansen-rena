# Til Stian, 3. desember (kveld)

Fra Kevin. Takk for oppskriften for deploy (Story 7.4) og for `purge-media`. Her er det som er merget i kveld, og det jeg trenger fra deg.

## Det du må gjøre

1. **Legge ut `generate-trip` på nytt.** PR #61 er merget. Funksjonen logger nå forsøkene for SM-2, og KI-en får tekstgrensene. Kjør:

   ```
   npm run sync:edge
   npx supabase functions deploy generate-trip
   ```

2. **Sjekke én logglinje.** Lag ett utkast i live med mock. Se så i Supabase under **Edge Functions → generate-trip → Logs** etter en linje som begynner med `generate-trip forsøk`. Den skal se omtrent slik ut: `{"outcome":"ok","attempts":1,"mock":true}`. Når Claude-nøkkelen er på plass, sjekker du det samme med `"mock":false`. Denne koblingen har ingen automatisk test, så sjekken må gjøres for hånd.

3. **Sette opp den daglige kjøringen av `purge-media`** (steg 3 i README, «Personvern for bilder»):
   - slå på Cron og Vault (under Integrations) og utvidelsen `pg_net`;
   - legg nøkkelen i Vault som `purge_media_token`;
   - lag Cron-jobben med SQL-en i README. SQL-en har nå `timeout_milliseconds := 60000`.

   Til det er gjort, slettes ikke bilder automatisk i live.

## Det som er nytt i `main`

- **Logg av forsøk og tekstgrenser (PR #61):**
  - Hvert kall som når KI-en, skriver linjen `generate-trip forsøk` med `outcome`, `attempts`, `code` og `mock`. Linjen har ingen tekst fra turen og ingen bruker-id.
  - KI-en får tekstgrensene per felt: turnavn 2–120, beskrivelse og velkomstbeskjed 500, titler 120, beskrivelser 1000 og lagnavn 80.
  - En for lang tekst gir nytt forsøk. Er den fortsatt for lang, svarer funksjonen `VALIDATION_FAILED`, og teksten kuttes ikke.
  - Hvordan SM-2 regnes ut av loggen, står i README og i `docs/testprotokoller/testpersoner.md`.
- **Sletting av publiserte turer (PR #59):** [docs/slette-publisert-tur.md](../slette-publisert-tur.md) går gjennom fire steg i SQL Editor. Steg 4 sletter ingenting så lenge det ligger filer igjen i mappen. SQL-en er prøvd mot migrasjonene i PGlite, men ikke kjørt mot Supabase.
- **Teksten om destinasjonen i Admin (PR #56):** Admin sier nå at rebusen åpner når destinasjonen vises. Knappene heter «Vis destinasjon» og «Skjul igjen».
- **Sanntid (PR #54):** Feilen der en endring ikke kom fram innen 5 s, lå i målingen i live-testen, som telte med tilkoblingen. Appen henter nå også turen på nytt når sanntid kobler seg til igjen etter et brudd.

## Verdt å vite

- **Live-testene og ekte turer:** `purge-media` rydder alle utløpte turer i prosjektet, også ekte turer, når live-testene kjøres. Det har du alt notert.
- **Sanntid over 5 s:** Loggen din for 7.4 nevner en kjøring der sanntid brukte over 5 s. Skjer det igjen, noter tilkoblingstiden testen skriver ut. Da ser vi om det er tilkoblingen eller selve hendelsen som tar tid.
- **Nøkkelen til `purge.live.js`:** Testen hoppes over hos meg, fordi jeg ikke har `PURGE_MEDIA_TOKEN` i `.env`. Send meg den hvis jeg også skal kunne kjøre den.
- **CAPTCHA:** Vercel-adressen deles ikke før CAPTCHA er på plass. Det er en egen story, slik du skrev.

## Neste

Når punkt 1–3 er gjort og appen er lagt ut på Vercel (de åpne punktene i loggen din for 7.4: import, variabler, Site URL og invitasjoner): test appen sammen på telefoner på Vercel-adressen (testprotokollen i SENSOR.md, VoiceOver og gjerne felttesten med GPS). Story 6.1 tar vi etter det.
