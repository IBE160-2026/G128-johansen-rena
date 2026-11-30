# Epic 2 Context: Arrangøren lager og publiserer en tur med KI

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Arrangøren logger inn med magisk lenke, beskriver turen i noen nøkkelfelt og fritekst, får et validert utkast med tema og område (fra mock-agenten i demo-modus eller fra Claude i en Edge Function i live-modus), redigerer program og poster og publiserer med turkode, lenke og QR-kode. Epicen gjør TripBuilder til en generator og ikke bare en visning av én tur. Den legger også tilgangsmodellen (Auth, `trips` og `trip_members`, RLS) som Epic 3–6 bygger på. Arkitekturen ble revidert 2026-11-24 og gjelder foran eldre dokumenter. Den eldre løsningsbeskrivelsens tabeller `days`, `posts` og `participants` er utdatert.

## Stories

- Story 2.1: Arrangøren logger inn med magisk lenke
- Story 2.2: Arrangøren beskriver en ny tur
- Story 2.3: Utkast genereres med mock-agenten
- Story 2.4: Utkast genereres med Claude i Edge Function
- Story 2.5: Arrangøren redigerer program og poster
- Story 2.6: Turen får tema
- Story 2.7: Arrangøren publiserer turen

## Requirements & Constraints

- Arrangøren logger inn med e-post og magisk lenke. Bare arrangøren av turen kan endre, publisere og godkjenne. En annen arrangør som prøver å lese eller skrive turen med direkte API-kall, skal avvises.
- Input er nøkkelfelt (destinasjon, fra- og til-dato, deltakere, eventuelt antall lag (1–6, ikke flere enn deltakere) og antall poster (minst 1)) og en beskrivelse (hint ved under ca. 30 tegn). Ugyldige felt gir inline-feil. Utkastet til skjemaet lagres lokalt.
- Utkastet har nøyaktig én dag per dato og minst én programpost per dag, poster med gyldige koordinater innenfor turens område, `radius_m` over 0, heltallspoeng over 0 og `requires_location` per post. 100 % av utkastene som vises eller lagres, skal validere.
- Ved valideringsfeil får KI-en nøyaktig ett nytt forsøk. Deretter vises en tydelig feil, og beskrivelsen beholdes.
- Redigering endrer bare det elementet som redigeres. Valideringsfeil teller opp og sperrer publisering.
- Publisering er en eksplisitt handling som gir `status = published`, en unik turkode, en lenke som forhåndsutfyller koden, og en QR-kode.
- Demo-modus skal gi hele arrangørflyten uten nøkler og uten innlogging (mock-agent, rollevalg). Fra prompt til publisert tur skal ta under 30 minutter.

## Technical Decisions

**Tilgang og data (2.1, 2.4, 2.5, 2.7)**
- **AD-8:** Arrangøren bruker Supabase Auth med e-post og magisk lenke. Deltakeren får anonym innlogging og `join_trip(p_slug, p_code, p_name)` (Epic 3). Arrangørskap er en `trip_members`-rad med `role = 'organizer'` som opprettes når turen opprettes. Det finnes **ingen** `organizer_id`-kolonne. En bruker kan være med på flere turer, og turen hentes fra slug eller id i URL-en, aldri bare fra første medlemskap. All tilgang håndheves med RLS, og klienten stoler aldri på roller den har avgjort selv.
- **AD-17 (revidert):** Klienten skriver turstrukturen direkte med supabase-js. RLS: medlemmer kan lese, og bare turens arrangør kan sette inn, endre og slette `program_items`, `checkpoints` og `teams` og endre `trips`. Deltakere kan bare lese, bortsett fra egne innsendinger. `CHECK` er det harde vernet (`radius_m > 0`, `points` 0–500, gyldige statusverdier, gyldig datoperiode). Det finnes **ingen** `save-trip`, `apply_trip_change` eller `trips.version`, og siste skriving vinner. Akseptert risiko: arrangøren kan med direkte API-kall omgå `validateTrip()` på sin egen tur, og publisering valideres bare i klienten.
- Datamodellen bygger på malens tabeller (`trips`, `teams`, `trip_members`, `program_items`, `checkpoints`, `submissions`, `photos`). Nye kolonner kommer i **nye** migrasjoner i `supabase/migrations/`, og kjørte migrasjoner endres aldri. 2.1 gir `trips.status` (`draft|published`) og `trips.area` og `trips.theme` (jsonb). 2.4 gir `checkpoints.radius_m`, `requires_location`, `status` (`active|deactivated`) og `updated_at`, og `program_items.updated_at` (settes av en trigger, AD-13). Det finnes ingen `days`-tabell: en dag er alle `program_items` med samme `event_date`. Invitasjonskoden lagres som hash i `private.trip_access`, aldri i en lesbar tabell.
- RLS testes med en live-integrasjonstest med to arrangører og to turer mot et eget Supabase-prosjekt, ikke «CharterFeber AI».

**KI og Edge Function (2.3, 2.4)**
- **AD-9:** Claude kalles bare i `supabase/functions/generate-trip` (senere `regenerate-part`). `ANTHROPIC_API_KEY` settes med `supabase secrets set`, har aldri `VITE_`-prefiks og står aldri med verdi i `.env.example`. `grep` etter `ANTHROPIC` og nøkkelverdien i `dist/` skal gi null treff. Klienten bruker bare `api.generateTrip()`.
- **AD-2 og AD-3:** `TripDraft` (tur, `program_items`, `checkpoints` og `teams`, beskrevet med JSDoc i `validate.js`) er den eneste kontrakten. Edge Function validerer med `validateTrip(draft, req)`, gjør nøyaktig ett nytt kall med `issues` i prompten og returnerer ellers `{ ok:false, error:{ code:"VALIDATION_FAILED", issues } }`. Det finnes ikke noe KI-basert QA-steg.
- **AD-17 for Edge Function:** `generate-trip` skriver **ingenting** til databasen. Klienten lagrer det validerte utkastet.
- **AD-1:** `validate.js`, `geo.js`, `scoring.js` og `core.js` er rene ESM-moduler uten avhengigheter. Edge Function (Deno) importerer de samme filene. Testes med `node:test`.
- **AD-15:** `req = { destination, start_date, end_date, participant_count, team_count?, post_count?, description }`. Validatoren sjekker også periode, antall lag og antall aktive poster mot `req`.
- Edge Function fyller inn manglende UUID-er før validering. Valg av modell og prompt er åpent og gjøres med tanke på kostnad. Siden må være åpen under genereringen (ingen bakgrunnsjobb i V1).

**Felles**
- **AD-4:** Modus avgjøres bare i `src/lib/supabase.js`, ut fra `VITE_SUPABASE_URL` og `VITE_SUPABASE_PUBLISHABLE_KEY`. All datatilgang går gjennom `src/lib/api.js` (demo- og supabase-implementasjon med samme funksjonsnavn). Sidene kaller aldri `supabase` direkte og har ingen `if (demo)`.
- **AD-14:** `theme = { accent: ThemeAccent, icon: ThemeIcon }`, faste lister i `validate.js` som speiles i DESIGN.md (4.5:1 kontrast). Temaet settes som CSS-variabler på toppelementet. Ugyldig tema gir standardtemaet.
- `area = { center:{lat,lng}, radius_m }`. KI-en foreslår området, og arrangøren kan flytte og endre det.
- Konvensjoner: `snake_case` i både database og JS, UUID v4 (`crypto.randomUUID()`), `YYYY-MM-DD` og `HH:mm`, resultatformen `{ ok, data } | { ok:false, error:{ code, message, issues? } }` med koder i `UPPER_SNAKE`, som UI oversetter til norsk.
- **AD-16:** Ved samtidig redigering får begge enhetene signal via Realtime på `trips`, `program_items` og `checkpoints`, og henter turen på nytt.

## UX & Interaction Patterns

- Flyt: Start → «Lag en tur» → Innlogging («Send lenke») → Mine turer (tom: «Ingen turer ennå.» og «Ny tur») → Ny tur → Genererer → Utkast → Publiser.
- Genererer viser stegene plan → innhold → kontroll og «Ikke lukk siden, dette tar litt tid.». «Lag utkast» er låst mens genereringen pågår. Nytt forsøk skjer i stillhet. Ved feil vises «Prøv igjen» og «Rediger beskrivelsen». Demo viser «Demo: KI-en er simulert, og destinasjonen er alltid prøveturens».
- Utkast har fanene Program, Poster, Lag og Poeng, autolagring og rød kant ved feil, og «N ting må rettes før publisering» sperrer Publiser. Kartvelgeren lar arrangøren dra poster, viser radius som sirkel og områdesirkel som kan endres, og avviser posisjoner utenfor området. Fra 1024 px vises to kolonner.
- Norsk mikrotekst uten tekniske ord. Knapper er minst 48 px høye, og status vises aldri bare med farge.

## Cross-Story Dependencies

- Bygger på Epic 1: `validate.js`/`validateTrip`, seed-tur, demo-implementasjonen i `api.js`, designtokens og rollevalg.
- 2.1 → alle: Auth, `trips`, `trip_members` og RLS må finnes før live-lagring i 2.4, 2.5 og 2.7.
- 2.2 (`TripRequest`) → 2.3 og 2.4. 2.3 og 2.4 deler kontrakten `api.generateTrip(req)`.
- 2.4 skal migrere `program_items`, `checkpoints` og `teams` med RLS og CHECK før redigeringen i 2.5. 2.6 krever at temalistene i `validate.js` og DESIGN.md er like.
- Epic 3 bruker `trip_members` (`participant`), `join_trip`, `private.trip_access` og turkoden fra 2.7. Epic 5 og 6 bruker `checkpoints.status` og `updated_at` og den samme modellen med direkte skriving.
