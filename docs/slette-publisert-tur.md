# Slette en publisert tur

En arrangør kan slette et utkast i appen, men ikke en publisert tur. Arbeidsmøtet 3. desember 2026 besluttet at appen ikke skal få en slik funksjon. En administrator sletter i stedet turen i Supabase med SQL-en i [sql/slett-publisert-tur.sql](sql/slett-publisert-tur.sql) (PRD §8 punkt 15).

**Slettingen kan ikke angres.** Program, poster, lag, deltakere, innsendinger, poeng og bilder forsvinner for alle. Deltakere som har turen åpen, mister tilgangen ved neste lasting. Ta skjermbilder av ledertavlen først hvis noen vil ha resultatet.

## Hvem og når

- Et gruppemedlem med tilgang til Supabase-prosjektet `tripbuilder-ai`.
- Bare når arrangøren ber om det, for eksempel for en testtur eller en tur som ble publisert ved en feil.
- Bilder trenger ikke slettes for hånd for å oppfylle personvernet. De slettes uansett 30 dager etter turen (README, «Personvern for bilder»).

## Steg for steg

Kjør hvert steg for seg i **SQL Editor**. Bytt ut `<slug>` med turens adresse, og `<tur-id>` med id-en fra steg 1.

1. **Finn turen.** Sjekk at navn, datoer og `status = published` stemmer. Slugen står i adressen til turen (`/t/<slug>`).
2. **Se hva som slettes.** Spørringen teller medlemmer, lag, programposter, poster, innsendinger, bilder og filer.
3. **Slett filene i Storage.** Åpne **Storage → trip-media**, velg mappen med turens id og slett den. Kjør steg 2 igjen. `filer` skal være 0. Skriv aldri direkte i `storage.objects`, for da blir filene liggende igjen i lagringen.
4. **Slett turen.** Alt som hører til turen, slettes med den, også turkoden. Steg 4 sletter ingenting så lenge det ligger filer i mappen, så ingen bilder blir liggende igjen uten tur. Svaret viser turen som ble slettet. Er svaret tomt, er enten id-en feil, eller så ligger det fortsatt filer igjen.

Kjør steg 2 til slutt. Alle tallene skal være 0.

## Det som blir igjen

- **Kontoene:** Deltakernes anonyme kontoer og arrangørens konto i **Authentication → Users** slettes ikke. De har ingen tur igjen. En arrangør har fortsatt sine andre turer.
- **Grensen på 10 utkast:** Arrangørens bruk av grensen (`private.ai_generations`) står, fordi den gjelder kontoen og ikke turen.

## Prøvd

`scripts/test-migrasjoner.mjs` kjører SQL-en fra fila mot alle migrasjonene på en tom Postgres. Den sjekker:

- at arrangøren ikke kan slette den publiserte turen selv;
- at steg 4 ikke sletter noe mens det ligger filer igjen;
- at alt som hører til turen er borte etterpå, også turkoden;
- at andre turer står.

Mot Supabase er SQL-en ikke kjørt.
