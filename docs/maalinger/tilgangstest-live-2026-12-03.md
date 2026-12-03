# Tilgangstest i live (Story 7.4)

**Dato:** 3. desember 2026
**Prosjekt:** `tripbuilder-ai` (Supabase)
**Kommando:** `npm run test:live` (krever `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` og `SUPABASE_SECRET_KEY` i `.env`, og anonym innlogging slått på)

**Krav (Story 7.4):** Med to arrangører og to turer får ingen lese- eller skrivetilgang til den andre turen. Testen dekker direkte tabellkall, `team_scores`, `join_trip`, RLS for innsendinger og Storage.

## Resultat

**Resultat:** 52 av 52 bestått, 0 feilet, 0 hoppet over (3. desember 2026 kl. 18:35). Etterpå var databasen ren: én tur («Tur til Budapest») og én bruker.

Kjøringen ble gjort med «Allow new users to sign up» slått av og anonym innlogging på. Testene for å bli med, sanntid og innsendinger består, så deltakere kan fortsatt bli med anonymt når registrering er av.

Merknader:
- Kjøringen rett før (kl. 18:34) ga 51 av 52. Sanntidstesten «deltakeren får endringer fra arrangøren innen 5 s» fikk ingen hendelse fra `trips` innen 5 s. Den besto to ganger alene og i hele kjøringen etterpå. Testen har feilet slik én gang før, rett etter migrasjonen for sanntid.
- Supabase tillater 30 anonyme innlogginger i timen fra samme IP-adresse. Mange kjøringer samme dag stopper på den grensen, og det samme kan skje på eksamen når alle deltakerne er på samme nett. Grensen kan heves under Authentication → Rate Limits.

Testene lager egne arrangører (med `auth.admin.createUser`), turer og anonyme deltakere, og sletter alt etterpå. De påvirkes derfor ikke av at registrering er slått av.

## Kravene koblet til testene

| Krav | Test (fil → test) | Hva som sjekkes |
|---|---|---|
| Direkte tabellkall: lese | `tests/live/rls.live.js` → «hver arrangør leser bare sin egen tur», «B kan ikke lese turen eller medlemmene til A» | Arrangør B får ingen rader fra `trips` og `trip_members` for tur A |
| Direkte tabellkall: skrive | `tests/live/rls.live.js` → «B kan ikke endre turen til A», «B kan ikke slette turen til A», «B kan ikke gjøre seg selv til arrangør av turen til A», «en anonym bruker kan ikke sette inn en tur» | Oppdatering, sletting og innsetting i en annen tur avvises eller treffer ingen rader |
| Direkte tabellkall: utkast og publisering | `tests/live/draftEdit.live.js` → «en annen arrangør får ingen rad og kan ikke endre utkastet»; `tests/live/publish.live.js` → «en annen arrangør får NOT_FOUND, og ingenting endres», «delingssiden gir koden til arrangøren, ikke til andre», «trip_access kan ikke leses direkte av klienten» | En annen arrangør kan ikke lese, endre eller publisere utkastet, og får ikke turkoden |
| `team_scores` | `tests/live/submissions.live.js` → «en annen tur ser ingen innsendinger, bilder eller poeng fra tur A» | En deltaker på tur B får ingen rader fra `team_scores` (og `submissions`, `photos`, `trip_members`, `checkpoints`) for tur A |
| `join_trip` | `tests/live/publish.live.js` → «en ny bruker blir med med riktig kode, ikke med feil kode»; `tests/live/join.live.js` → «tre deltakere blir med …», «en som blir med på nytt, beholder laget», «en som ikke lenger er med på turen, får ingen hendelser fra den (RLS)» | Feil kode gir ikke medlemskap. Riktig kode gir medlemskap bare i den turen. En som er tatt ut, får ingen sanntidshendelser |
| RLS for innsendinger | `tests/live/submissions.live.js` → «en deltaker sender inn for eget lag …», «innsendinger som bryter reglene, avvises», «bare arrangøren avgjør, og bare status og begrunnelse kan endres», «en annen tur ser ingen innsendinger …» (arrangøren av tur B ser heller ingen innsendinger fra tur A) | Innsending bare for eget lag i egen tur, bare turens arrangør avgjør |
| Bare inviterte arrangører | `tests/live/rls.live.js` → «ukjent e-post får ingen lenke, ingen bruker lages, og meldingen er invitasjonsmeldingen (Story 7.4)» | Med `shouldCreateUser: false` avviser Supabase en ukjent adresse (`otp_disabled`), appen viser invitasjonsmeldingen, og ingen bruker lages |
| Storage | `tests/live/submissions.live.js` → «lagringen: egen mappe går, andres mappe, en annen tur og feil filtype avvises», «bildet kan åpnes av turens deltakere, ikke av andre» | Opplasting bare til egen mappe i egen tur i `trip-media`, og en på en annen tur får ingen lenke til bildet |

## Utenfor testen

- Dette prøves for hånd på Vercel-adressen etter deploy (se «Live-oppsett og deploy (Story 7.4)» i README):
  - at «Allow new users to sign up» er slått av i dashbordet
  - at lenken i invitasjonseposten og den magiske lenken sender tilbake til Vercel-adressen
  - at en deltaker fortsatt kan bli med anonymt når registrering er av
