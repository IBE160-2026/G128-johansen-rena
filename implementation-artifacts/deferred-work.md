- source_spec: `implementation-artifacts/spec-1-1-appen-starter-i-demo-modus-fra-malen.md`
  summary: Live-modus på `/` er en blindgate: ingen innlogging, turliste eller omdirigering til brukerens tur.
  evidence: `Start` i `src/App.jsx` viser bare en tekst utenfor demo-modus. Start-flaten kommer i Story 1.4 og Epic 2 og 3.
- source_spec: `implementation-artifacts/spec-1-1-appen-starter-i-demo-modus-fra-malen.md`
  summary: `join()` i `TripContext.jsx` etterlater en anonym Supabase-sesjon når `join_trip` feiler.
  evidence: Finnes i malen fra før. Skal ryddes i Story 3.1.
- source_spec: `implementation-artifacts/spec-1-1-appen-starter-i-demo-modus-fra-malen.md`
  summary: Admin-lenken mangler i bunnmenyen på mobil.
  evidence: `Shell.jsx` gir `isOrganizer={false}` til bunnmenyen. Avgjøres sammen med navigasjonsmønsteret i Story 1.5.
- source_spec: `implementation-artifacts/spec-1-1-appen-starter-i-demo-modus-fra-malen.md`
  summary: Malens CLAUDE.md-regel om å samordne databaseskjema og UI-kontrakter ble borte da `template_trip/CLAUDE.md` ble fjernet.
  evidence: Rotens `AGENTS.md` har egne regler om migrasjoner og RLS, men ikke setningen om samordning. Endrer agentkontekst, så gruppen bør avgjøre.
- source_spec: `implementation-artifacts/spec-1-1-appen-starter-i-demo-modus-fra-malen.md`
  summary: Supabase-modus, brukere med flere medlemskap og utlogging er ikke testet automatisk eller mot en live-instans.
  evidence: Ingen Supabase-instans ennå. Dekkes av live-integrasjonstesten i Story 7.4.
- source_spec: `implementation-artifacts/spec-1-2-turdata-valideres-av-domenekjernen.md`
  summary: Avgjør om en tur må ha minst én post og ett lag før publisering.
  evidence: `validateTrip` godtar tomme `checkpoints` og `teams`, siden kravet ikke er fastsatt. Avgjøres i Story 2.7.
- source_spec: `implementation-artifacts/spec-1-2-turdata-valideres-av-domenekjernen.md`
  summary: Seed-turen skal valideres av `validateTrip` i en test.
  evidence: Seed-data byttes i Story 1.3, og testen skrives der.
- source_spec: `implementation-artifacts/spec-1-3-provturen-lastes-fra-seed-data.md`
  summary: Koblingen mellom `TripContext`, `DemoBanner` og demoStore (nullstilling, lagring) har ingen automatisk test.
  evidence: Repoet har ikke noe React-testoppsett. Verifisert manuelt i Chrome. Kan flyttes inn i rene funksjoner eller dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-1-3-provturen-lastes-fra-seed-data.md`
  summary: `crypto.randomUUID()` brukes i `TripContext` (opprettelse av poster og bilder) og krasjer i ikke-sikker kontekst, for eksempel over http på LAN-IP fra mobil.
  evidence: Finnes fra malen. Gjelder testing på mobil uten https, så løses før Story 7.1 (mobiltest) med en reserve-ID-funksjon i `core.js`.
- source_spec: `implementation-artifacts/spec-1-4-rollevalg-pa-startsiden.md`
  summary: Rolleflyten (Start, Mine turer, Bytt rolle) har ingen automatisk kjørende test.
  evidence: Repoet mangler React-testoppsett. Verifisert manuelt i headless Chrome. Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-1-4-rollevalg-pa-startsiden.md`
  summary: Hver demo-route har egen `TripProvider` som leser data ved montering, så en annen fane kan gi foreldet visning til siden lastes på nytt.
  evidence: Hører til sanntid i demo-modus (`BroadcastChannel`, AD-10) i Epic 4.
- source_spec: `implementation-artifacts/spec-1-5-deltakeren-ser-dagens-program.md`
  summary: Mellomlageret uten nett (hent, fallback, `online`-hendelsen), nye ruter og Home-visningen har ingen kjørende test, og mellomlageret er ikke prøvd mot en ekte Supabase-instans.
  evidence: Ingen React-testoppsett og ingen live-instans. Beslutningene ligger i rene testede funksjoner (`isNetworkError`, `clearTripCache`, `loadTripCache`). Dekkes av flyttesten og live-oppsettet i Story 7.1 og 7.4.
- source_spec: `implementation-artifacts/spec-1-6-deltakeren-ser-postene-pa-kartet.md`
  summary: `PostMap`, `PostList` og `?post=`-flyten har ingen kjørende komponenttest.
  evidence: Ingen React-testoppsett. Reglene ligger i `core.js` med tester, og flyten er verifisert i headless Chrome. Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-1-6-deltakeren-ser-postene-pa-kartet.md`
  summary: Databasen har ingen kolonne `requires_location` på `checkpoints`, så live-poster er åpne til en migrasjon legger den til.
  evidence: Malens migrasjon mangler kolonnen (og `radius_m`, `status`). Tilføyes i en ny migrasjon senest i Story 3.2.
- source_spec: `implementation-artifacts/spec-3-2-poster-laases-opp-nar-jeg-er-pa-stedet.md`
  summary: Opplåsingen bruker ikke GPS-usikkerhet eller hysterese ved radiusen, og innsending sjekker ikke opplåsingen på nytt.
  evidence: Bevisst (beslutning 3, AD-6). Feltprøve med ekte GPS (SM-4, Story 7.x) avgjør om en margin eller hysterese trengs.
- source_spec: `implementation-artifacts/spec-3-2-poster-laases-opp-nar-jeg-er-pa-stedet.md`
  summary: Kart-siden og `PostMap` har ingen kjørende komponenttest for posisjon (opplåst markør, nektet-varsel).
  evidence: Ingen React-testoppsett. Reglene og sporingen er testet som rene funksjoner, og flyten er verifisert i headless Chrome. Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-3-3-posisjonssimulator-i-demo-modus.md`
  summary: Simulatorpanelet, kartklikk og kobling til Kart-siden har ingen kjørende komponenttest.
  evidence: Ingen React-testoppsett. Posisjonskilden, flytting og normalisering er rene testede funksjoner, og flyten er verifisert i headless Chrome. Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-3-4-deltakeren-sender-bilde-som-svar.md`
  summary: Migrasjonen `202611250001_story_3_4_submissions.sql` er ikke kjørt, og innsettingsregelen, bucket-grensene og live-opplasting er ikke prøvd.
  evidence: Ingen Supabase-instans. Kjøres og testes med to arrangører og to turer i Story 7.4. Bucketen har fortsatt `file_size_limit` på 8 MB, noe komprimeringen holder seg godt under.
- source_spec: `implementation-artifacts/spec-3-4-deltakeren-sender-bilde-som-svar.md`
  summary: `TripContext.submit`, send-flyten i Kart og nettfeilstien har ingen kjørende test.
  evidence: Ingen React-testoppsett. Reglene er rene og testet, og flyten er verifisert i headless Chrome (demo). Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-3-5-arrangoren-godkjenner-eller-avviser.md`
  summary: Migrasjonen `202611250002_story_3_5_review.sql` (kolonne, kolonnerettigheter, trigger), RLS for godkjenning og live-skriving av `status` og `rejection_reason` er ikke kjørt eller prøvd.
  evidence: Ingen Supabase-instans. Testes med to arrangører og to turer i Story 7.4, inkludert at en deltaker eller en annen turs arrangør avvises.
- source_spec: `implementation-artifacts/spec-3-5-arrangoren-godkjenner-eller-avviser.md`
  summary: Godkjenningskøen (`ReviewQueue`), `TripContext.review` og Admin-fanene har ingen kjørende komponenttest, og en beslutning kan gå tapt hvis nettleseren lukkes i de 5 sekundene (`pagehide` er best effort).
  evidence: Ingen React-testoppsett. Køen og reglene er rene og testet med falsk tid, og flyten er verifisert i headless Chrome med to faner. Dekkes av flyttesten i Story 7.1.
- source_spec: `implementation-artifacts/spec-3-6-poeng-beregnes-fra-godkjente-innsendinger.md`
  summary: Visningen `team_scores`, den unike indeksen og lesetilgangen (`security_invoker`) er ikke kjørt, og `tests/fixtures/scoring-cases.json` er ikke kjørt mot databasen.
  evidence: Ingen Supabase-instans. Kjøres i Story 7.4: alle tilfeller uten `jsOnly` skal gi samme poeng og antall løste poster, og en deltaker skal bare se rader for egen tur. Appen bruker fortsatt `standings` i JS og leser ikke `team_scores` ennå.
- source_spec: `implementation-artifacts/spec-3-6-poeng-beregnes-fra-godkjente-innsendinger.md`
  summary: Admin-postskjemaet (`saveTask`) og Laget-fanen har ingen kjørende komponenttest.
  evidence: Ingen React-testoppsett. Verifisert i headless Chrome. Dekkes av flyttesten i Story 7.1.

- source_spec: `implementation-artifacts/spec-4-2-deltakeren-ser-ledertavlen.md`
  summary: Ledertavlens oppdatering, dra-ned-gest og live-melding har ingen automatiske tester.
  evidence: Repoet har ingen DOM-testoppsett; bare den rene `rankStandings` er testet. Verifiseres manuelt og i Story 7.1.
- source_spec: `implementation-artifacts/spec-4-2-deltakeren-ser-ledertavlen.md`
  summary: Merket «Oppdateres live» på ledertavlen lover mer enn 4.2 leverer.
  evidence: Det finnes ingen sanntid før Story 4.3. Teksten bør vurderes da.

- source_spec: `implementation-artifacts/spec-4-3-ledertavlen-oppdateres-i-sanntid.md`
  summary: Koblingen i `TripContext` (BroadcastChannel, ekko-vern, fokus-henting) har ingen automatiske tester.
  evidence: Ingen DOM- eller React-testoppsett i repoet; bare de rene hjelperne er testet. Dekkes av manuell to-fane-sjekk og Story 7.1.
- source_spec: `implementation-artifacts/spec-4-3-ledertavlen-oppdateres-i-sanntid.md`
  summary: En lest-på-nytt-henting kan overskrive en lokal endring som ikke ble lagret fordi demolagringen var full.
  evidence: `readDemoAgain` erstatter tilstanden med lagret kopi. Sjelden (full lagring), og feilmeldingen vises først.

- source_spec: `implementation-artifacts/spec-4-4-deltakeren-ser-turens-bilder.md`
  summary: Samlet signering i `loadTrip` (ett kall, tom liste, feil svelges) og plassholderen i galleriet har ingen automatiske tester.
  evidence: `api.js` kan ikke importeres uten Supabase-miljø i `node --test`, og repoet har ingen komponenttester. Dekkes av Story 7.4 (live) og manuell sjekk.
- source_spec: `implementation-artifacts/spec-4-4-deltakeren-ser-turens-bilder.md`
  summary: Signerte URL-er fornyes ikke før siden lastes på nytt, og ett samlet `createSignedUrls` har ingen oppdeling ved svært mange bilder.
  evidence: URL-ene varer 3600 s. Galleriet bytter nå til plassholder ved lastefeil, men henter ikke nye URL-er.

- source_spec: `implementation-artifacts/spec-5-1-arrangoren-endrer-en-publisert-tur.md`
  summary: Admin-lagringsløpet (validering før `write`, feil ved felt, bekreftelsen) og `updated_at`-stemplet i demo-`write` har ingen automatiske tester.
  evidence: Ingen DOM- eller React-testoppsett. Ren `validateChange` er testet; resten sjekket manuelt i headless Chrome. En ren `stampUpdate`/`saveChange` kan trekkes ut senere.

- source_spec: `implementation-artifacts/spec-5-2-arrangoren-legger-til-nye-poster-og-programposter.md`
  summary: `LocationPicker` (trykk, dra, avvist flytting) og Admin-skjemaenes åpne og lukkede tilstand har ingen automatiske tester.
  evidence: Ingen DOM-testoppsett. Sjekket manuelt i headless Chrome (trykk innenfor og utenfor området, lagring, deltakerens kart). Fokusflytting og tastaturflytting av markøren er ikke gjort.

- source_spec: `implementation-artifacts/spec-5-3-arrangoren-deaktiverer-en-post.md`
  summary: Lagringsregelen for opplasting av bilder (`trip_media_insert`) kjenner ikke posten, så en direkte opplasting til en deaktivert post stoppes først når innsendingen settes inn (RLS).
  evidence: Stien har ikke post-id. Resultatet er en foreldreløs fil i lagring, ikke en innsending. Vurder opprydding eller postid i stien senere.
- source_spec: `implementation-artifacts/spec-5-3-arrangoren-deaktiverer-en-post.md`
  summary: Visning av deaktiverte poster (kart, postliste, kort) og Admin-knappene har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. Ren logikk er testet (`checkpointStatus`, `visibleCheckpoints`, `acceptsSubmissions`), resten er sjekket i headless Chrome.

- source_spec: `implementation-artifacts/spec-5-4-deltakerne-ser-endringer-med-en-gang.md`
  summary: Koblingen for «Endret» (TripContext, Rebus, Home, Program, Shell: merker, banner, åpning markerer som sett) har ingen automatiske tester.
  evidence: Ingen DOM-testoppsett. Regelen i `changes.js` er testet; flyten er sjekket med to faner i headless Chrome. Skjev klokke på enheten kan gi merker for tidlig eller for sent (akseptert i AD-16).

- source_spec: `implementation-artifacts/spec-2-2-arrangoren-beskriver-en-ny-tur.md`
  summary: Ny tur-siden og «Ny tur»-lenken på Mine turer (skjema, fokus på første feil, gjenoppretting, «Start på nytt») har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. Regler og lagring er testet som rene funksjoner (`tripRequest.js`, `validateTripRequest`); flyten er sjekket i headless Chrome.
- source_spec: `implementation-artifacts/spec-2-3-utkast-genereres-med-mock-agenten.md`
  summary: Ny tur-flyten (generering, avbryt, feiltilstand, navigasjon til Utkast) og Utkast-siden har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. Orkestreringen er testet som ren funksjon (`generate.js`), utkastet i `mockAgent.js` og lagringen i `draftStore.js`; flyten er sjekket i headless Chrome.
- source_spec: `implementation-artifacts/spec-2-3-utkast-genereres-med-mock-agenten.md`
  summary: Et nytt utkast overskriver det forrige uten spørsmål (én global lagringsnøkkel).
  evidence: `saveDraft` bruker `tripbuilder-draft-v1`. Det blir et reelt problem først når flere utkast eller publisering finnes (Story 2.5 og 2.7).

- source_spec: `implementation-artifacts/spec-2-5-arrangoren-redigerer-program-og-poster.md`
  summary: Utkast-siden (autolagring, feil ved felt, kartvelger, områdefelt, Publiser-tilstand) har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. Ren logikk er testet (`draftEdit.js`, `draftStore.js`); flyten er sjekket i headless Chrome.
- source_spec: `implementation-artifacts/spec-2-5-arrangoren-redigerer-program-og-poster.md`
  summary: Områdets sirkel kan ikke dras på kartet, bare endres med felt (UX-DR14 sier «flytte og endre»). Fanene mangler pil-navigasjon.
  evidence: Bevisst avgrensning i spec (beslutning 5). Tas opp igjen om gruppen vil ha dragbart område.

- source_spec: `implementation-artifacts/spec-2-6-turen-far-tema.md`
  summary: Shells bruk av temaet og Tema-fanen i Utkast har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. Paletter, kontrast, `resolveTheme`, `themeVars` og `updateTheme` er testet som rene funksjoner; flyten er sjekket i headless Chrome.
- source_spec: `implementation-artifacts/spec-2-6-turen-far-tema.md`
  summary: Aktiv fane i sidemeny og bunnmeny bruker faste farger og følger ikke temaet; live henter ikke `trips.theme`.
  evidence: Spec begrenser temaet til toppen og primærfargede flater (beslutning 6). Live-henting av tema følger med Story 2.1 og 7.4.

- source_spec: `implementation-artifacts/spec-2-7-arrangoren-publiserer-turen.md`
  summary: Delingssiden, publiseringsknappen, Mine turer, turkoden på velkomstsiden og koblingen av `slug` i TripContext har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. `publish.js` og `demoStore.js` er testet som rene funksjoner; flyten er sjekket i headless Chrome på 390 px.
- source_spec: `implementation-artifacts/spec-2-7-arrangoren-publiserer-turen.md`
  summary: Publiserte demoturer kan ikke avpubliseres eller slettes. (Publisering i live er bygget i `spec-2-7-live-publisering.md`.)
  evidence: Bevisst avgrensning i spec (beslutning 11 og «Never»). Gamle publiserte turer tar plass i localStorage.
- source_spec: `implementation-artifacts/spec-2-7-arrangoren-publiserer-turen.md`
  summary: Er oversikten over publiserte turer ødelagt, overskrives den ved neste publisering, og eldre turer forsvinner fra Mine turer. Delvis ødelagte turer (for eksempel uten turkode) oppdages ikke.
  evidence: Funnet i review. Krever at localStorage er endret utenfor appen. Turene ligger fortsatt under egne nøkler og kan åpnes på adressen.

- source_spec: none
  summary: Story 2.4 (utkast genereres med Claude i Edge Function, med program_items, checkpoints og teams) tas etter Story 2.1.
  evidence: Delt fra ønsket om «Supabase-delene i Epic 2» 2026-11-29. 2.4 bygger på trips, trip_members og RLS fra 2.1 og kan merges hver for seg.

- source_spec: `implementation-artifacts/spec-2-1-arrangoren-logger-inn-med-magisk-lenke.md`
  summary: Velkomstsiden (`Welcome.jsx`) viser rå engelsk feiltekst fra Supabase når den magiske lenken feiler, i stedet for `authErrorMessage`.
  evidence: Funnet i review av 2.1. `handleSubmit` gjør `setError(err.message)`. Login viser norsk tekst for samme feil.
- source_spec: `implementation-artifacts/spec-2-1-arrangoren-logger-inn-med-magisk-lenke.md`
  summary: RLS-sjekkene i `tests/live/` kjøres bare for hånd med `npm run test:live`, ikke i `npm test` eller CI.
  evidence: Funnet i review av 2.1. Bevisst valg for å holde secret key utenfor CI; bør stå i definisjonen av ferdig for stories som endrer migrasjoner.

- source_spec: `implementation-artifacts/spec-2-4-utkast-genereres-med-claude-i-edge-function.md`
  summary: Uten `post_count` eller `team_count` kan et Claude-utkast ha null poster eller lag og likevel passere `validateTrip`.
  evidence: Funnet i review av 2.4 (maybe-false, ville vært medium). Prompten ber om 6 poster og omtrent ett lag per fire deltakere, men validatoren krever ikke minst én når antallet mangler. Avgjøres når det ekte Claude-kallet kan prøves.

- source_spec: `implementation-artifacts/spec-2-5-live-redigering-av-utkast.md`
  summary: Redigering av et utkast fra to enheter samtidig (AD-16, Realtime på `trips`, `program_items`, `checkpoints` og `teams`) er ikke bygget. Siste lagring vinner, og den andre enheten ser endringen først etter omlasting.
  evidence: Beslutning 3 (Stian, 2026-11-29). AD-17 aksepterer siste skriving vinner; signalet fra AD-16 kommer senere.
- source_spec: `implementation-artifacts/spec-2-5-live-redigering-av-utkast.md`
  summary: Autolagringen i live (`useDraftAutosave`) og live-varianten av Utkast har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. `draftSync.js` og `liveApi.js` er testet som rene funksjoner og med falsk klient; mot databasen dekkes de av `tests/live/draftEdit.live.js`.

- source_spec: `implementation-artifacts/spec-2-7-live-publisering.md`
  summary: Publiserte turer i live kan ikke avpubliseres eller slettes, og turkoden kan ikke byttes.
  evidence: Bevisst avgrensning i spec («Never»). Triggeren på `trips` avviser `published` → `draft`, så `trips_delete` treffer aldri en publisert tur.
- source_spec: `implementation-artifacts/spec-2-7-live-publisering.md`
  summary: Ingen grense på antall forsøk med feil turkode i `join_trip`.
  evidence: Design Notes i spec. Koden er 6 tegn (32^6). Slugen står i lenken og gir ikke vern. Bare bcrypt gjør hvert forsøk tregt, og anonym innlogging gjør skriptede forsøk billige, så hvert forsøk koster også serveren en bcrypt-runde.
- source_spec: `implementation-artifacts/spec-2-7-live-publisering.md`
  summary: Publiseringsflyten i live (`LiveDraft`, `settle` i `useDraftAutosave`) og `LiveDel` har ingen komponenttester.
  evidence: Ingen DOM-testoppsett. `publishTripWith` og `loadShareWith` er testet med falsk klient; RPC, trigger og `join_trip` dekkes av `tests/live/publish.live.js`.
- source_spec: `implementation-artifacts/spec-2-7-live-publisering.md`
  summary: En gammel redigeringsfane (`/utkast/<slug>`) lagrer fortsatt endringer etter at turen er publisert i en annen fane.
  evidence: Review 2026-12-02 (Blind Hunter). `saveDraftChangesWith` filtrerer bare på id, og arrangøren har lov å endre en publisert tur (AD-13, Epic 5). Endringene går rett til deltakerne uten at fanen vet at turen er publisert. Henger sammen med AD-16 (Realtime), som er utsatt.
- source_spec: `docs/notater/arbeidsmote-2026-12-03.md`
  summary: Story 6.2 (regenerere en dag eller en programpost) bygges ikke i V1.
  evidence: Arbeidsmøtet 2026-12-03 (PRD §8 punkt 9) valgte en minimal Epic 6 med bare Story 6.1, bygget etter deploy og test på telefon. Tiden går til live-modus, deploy og målingene.
- source_spec: `planning-artifacts/epics.md`
  summary: Story 7.1 (gruppen kjører testprotokollen i SENSOR.md for hånd på mobil og PC) gjøres ikke.
  evidence: Beslutning Kevin 2026-12-14. `npm run test:e2e` (84 tester) går gjennom kjerneflyten i demo automatisk, og appen er prøvd i live i Oslo-testen 9. desember og i felttesten med GPS. Risiko: et steg i protokollen i SENSOR.md kan være utdatert uten at noen har sett det.
- source_spec: `planning-artifacts/epics.md`
  summary: Gjennomgangen med skjermleser (VoiceOver på iPhone) i Story 7.2 gjøres ikke.
  evidence: Beslutning Kevin 2026-12-14. Lighthouse gir tilgjengelighet 1,0 på alle sider, og `e2e/tastatur.e2e.js` og `e2e/utseende.e2e.js` prøver tastatur, fokus, trykkflater og overskriftsnivåer. De automatiske kontrollene finner bare en del av feilene, og SENSOR.md sier at appen ikke er prøvd med skjermleser.
- source_spec: `docs/notater/arbeidsmote-2026-12-03.md`
  summary: Story 6.3 (KI-forslag på en publisert tur) bygges ikke i V1.
  evidence: Samme beslutning som for 6.2. Arrangøren kan fortsatt endre og legge til poster i en publisert tur for hånd (Epic 5).
- source_spec: `implementation-artifacts/spec-personvern-bilder-samtykke-og-sletting.md`
  summary: Sperren for samtykket i live-skjemaet («Bli med på turen» deaktivert til boksen er krysset av) har ingen automatisk test.
  evidence: Review 2026-12-03 (Verification Gap). Nettlesertestene kjører bare i demo, og ingen test dekker live-grensesnittet. Bør inn i testprotokollen for live når appen er lagt ut.
- source_spec: `implementation-artifacts/spec-personvern-bilder-samtykke-og-sletting.md`
  summary: HTTP-delen av Edge Function purge-media (401, 405, 503 og koblingen til purgeExpired) testes bare av tests/live/purge.live.js.
  evidence: Review 2026-12-03 (Verification Gap). Live-testen hoppes over til Stian har lagt ut funksjonen og satt PURGE_MEDIA_TOKEN. Kjør den før ekte bilder lastes opp (TODO.md).
- source_spec: `implementation-artifacts/spec-personvern-bilder-samtykke-og-sletting.md`
  summary: Slettedatoen i galleriet og teksten «Bildebevis mangler eller er slettet etter 30 dager.» har ingen nettlesertest.
  evidence: Review 2026-12-03 (Verification Gap og Blind Hunter). Regelen (purgeDate) er enhetstestet, og teksten er sett i nettleseren for hånd.
- source_spec: `implementation-artifacts/spec-7-4-live-oppsett-og-deploy.md`
  summary: CAPTCHA (Turnstile) på innlogging og anonym innlogging, med `captchaToken` i kallene og ny innlogging i live-testene, før Vercel-adressen deles utenfor gruppen.
  evidence: Skilt ut fra Story 7.4 etter beslutning (Stian, 2026-12-03). CAPTCHA i Supabase gjelder også passord og anonym innlogging, så alle live-testene må skrives om, og storyen ville blitt omtrent dobbelt så stor.

- source_spec: `implementation-artifacts/spec-7-4-live-oppsett-og-deploy.md`
  summary: En anonym deltaker kan kanskje legge til e-post med `supabase.auth.updateUser({ email })`, bli en vanlig bruker og dermed få arrangørtilgang og 10 nye KI-utkast, selv om bare inviterte skal kunne logge inn.
  evidence: Ikke verifisert (high hvis sant). Avgjøres med et live-forsøk mot `tripbuilder-ai` etter at registrering er slått av: logg inn anonymt, kall `updateUser({ email })`, bekreft lenken, og se om `is_anonymous` blir false og `generate-trip` godtar brukeren. Hullet kommer av anonym innlogging, ikke av Story 7.4. Lukkes trolig sammen med CAPTCHA-storyen.
  result: Uavklart (3. desember 2026, `node --test tests/live/anonEmail.live.js`, CAPTCHA av). Supabase avviste med `email_address_invalid`, brukeren var fortsatt anonym og fikk ingen KI-plass. En vanlig e-postbruker avvises likt når den nye adressen er på `example.com`, så avvisningen kommer trolig av adressen. Må prøves for hånd med en ekte e-postadresse (se README, «Resultat av `updateUser`-testen»). Finnes hullet, blir en serversjekk for arrangører en egen story. CAPTCHA gjør risikoen mindre.

- source_spec: `implementation-artifacts/spec-captcha-turnstile.md`
  summary: Ingen test sjekker at Turnstile-tokenet går fra skjemaet via `TripContext` og `api.sendMagicLink` til `signInAnonymously` og `signInWithOtp`.
  evidence: Bladfunksjonene testes med egne token, men ingen test importerer sidene, TripContext eller api.js, og e2e kjører bare demo. Fjernes tokenet i TripContext, består alle tester, og med CAPTCHA på feiler all innlogging. Dekkes av den manuelle sjekken på Vercel til det finnes React-tester eller e2e i live.
- source_spec: `implementation-artifacts/spec-captcha-turnstile.md`
  summary: `src/components/Turnstile.jsx` og `src/hooks/useCaptcha.js` (lastefeil, `reset()`, opprydding ved unmount) har ingen test.
  evidence: Repoet har ikke oppsett for å teste React-komponenter. Prøves for hånd: blokker `challenges.cloudflare.com` og se meldingen, og send to ganger for å se at widgeten nullstilles.
- source_spec: `implementation-artifacts/spec-ki-forsokslogg-og-tekstgrenser.md`
  summary: Koblingen av logglinjen for SM-2 i generate-trip/index.ts (at linjen skrives én gang per kall som når KI-en, og at flagget mock stemmer) har ingen automatisk test.
  evidence: Review 2026-12-03 (Verification Gap). Repoet har ikke noe testoppsett for Deno, og live-testen ser ikke loggene. attemptLogEntry er enhetstestet. Sjekkes for hånd etter utlegging (TODO.md).
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: Advarselen til en anonym deltaker i kontovinduet («Logg ut likevel») og feilen fra `signOut` i vinduet har ingen nettlesertest.
  evidence: Nettlesertestene kjører bare i demo, der ingen er anonyme og `signOut` ikke feiler. Tekstene og `isAnonymousUser` er enhetstestet i `tests/account.test.js`. Sjekkes for hånd på iPhone i live (Verification i specen).
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: Logger en deltaker inn som arrangør i samme nettleser, byttes den anonyme økten ut uten advarsel.
  evidence: Bevisst ikke bygget (Design Notes i specen). Står som kjent begrensning i README.
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: Funn 3 fra Oslo-testen, et tydeligere adminpanel (for eksempel vis og skjul rebus, destinasjon og deler av programmet), bygges ikke før levering.
  evidence: Gruppen valgte 9. desember å bygge funn 1, 2, 4, 5, 6 og 7 først. Funn 3 er en større omlegging av Admin og ble ikke valgt.
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: Feiler utloggingen i live (for eksempel uten dekning), er mellomlageret for turen allerede slettet, så en ny lasting uten nett viser ingenting.
  evidence: Fra før, ikke laget av denne endringen. `signOut()` i TripContext.jsx kaller `clearTripCache` før `supabase.auth.signOut()`. Specen sier at `signOut()` ikke skal endres. Kan rettes ved å slette mellomlageret først når utloggingen har lyktes.
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: En anonym deltaker som logger ut, blir stående som medlem på laget, og Admin har ingen måte å fjerne en deltaker på, så dobbeltføringer (som de tre fra Oslo-testen) blir liggende.
  evidence: Fra før. `trip_members`-raden slettes ikke ved utlogging, og `TeamsTab.jsx` kan bare flytte deltakere. De tre dobbeltføringene på «Rebus på Grünerløkka» kan ryddes med SQL ved behov (beslutningen om dokumentert SQL fra arbeidsmøtet 3. desember).
- source_spec: `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
  summary: Delingssiden i live sier alltid at destinasjonen er skjult til «Vis destinasjon», også når den er vist, og har ingen lenke tilbake til Admin.
  evidence: Fra før (samme side nås fra «Del» i Mine turer). Nå nås den også fra Admin midt i turen, så den utdaterte merknaden blir oftere sett. `loadShare` henter ikke `destination_revealed`.
- source_spec: `implementation-artifacts/spec-deltaker-dubletter.md`
  summary: At feilen «Navnet er i bruk» havner ved navnefeltet i Welcome (felt, `aria-invalid`, fokus, og at den tømmes ved endring), har ingen automatisk test.
  evidence: Skjemaet finnes bare i live, og nettlesertestene kjører bare i demo. `joinLive` er enhetstestet med `field: 'name'`. Sjekkes for hånd på telefon etter `db push`.
- source_spec: `implementation-artifacts/spec-deltaker-dubletter.md`
  summary: At arrangørraden i Admin → Lag ikke har «Fjern», har ingen test i nettleseren.
  evidence: I demo står arrangøren ikke i `members`, så raden vises bare i live. Både `removeMember` i teams.js og RLS (PGlite og live) stopper fjerning av arrangøren, så risikoen er en knapp som alltid feiler, ikke tap av data.
- source_spec: `implementation-artifacts/spec-deltaker-dubletter.md`
  summary: En fjernet deltaker som fortsatt har appen åpen, får en generell eller teknisk feil hvis hen sender inn eller laster opp før neste lasting, og får ikke vite at arrangøren har fjernet hen.
  evidence: Slettinger kommer ikke i sanntid. Specen godtar at ingenting skjer før neste fokus eller lasting. En egen melding («Du er fjernet fra turen») og en ny lasting ved RLS-feil krever ny feilhåndtering i innsending og opplasting.
- source_spec: `implementation-artifacts/spec-oslo-funn-utkast-legg-til-fjern.md`
  summary: En gammel utkastfane kan legge til eller fjerne poster og programposter i en tur som alt er publisert, og en fjernet post med innsendinger gir SAVE_FAILED om og om igjen.
  evidence: RLS for insert og delete i `checkpoints` og `program_items` sjekker bare `is_organizer`, ikke `status = 'draft'`. Samme svakhet fantes for oppdateringer fra før (utsatt i Story 2.7). Funn 2 gjør den større. Krever en migrasjon (sjekk av status i RLS eller trigger), som specen holder utenfor.
- source_spec: `implementation-artifacts/spec-oslo-funn-utkast-legg-til-fjern.md`
  summary: At «Legg til» og «Fjern» er skjult når utkastet er skrivebeskyttet (publiserer, publisert eller borte), har ingen test.
  evidence: `readOnly` settes bare i live, og nettlesertestene kjører bare i demo. Det samme gjelder alle andre felt i editoren. Tas når det finnes nettlesertester for live.
- source_spec: `implementation-artifacts/spec-oslo-funn-bilder-under-laget.md`
  summary: Signerte bilde-URL-er varer i en time (`createSignedUrls(paths, 3600)`), så en side som står åpen lenge, kan vise ødelagte bilder (Laget, Rebus, Galleriet og Admin), uten melding om at bildet ikke kan lastes.
  evidence: Ikke verifisert. Gjelder alle sidene fra før funn 6. Avgjøres ved å la en side stå åpen i over en time i live og se om en ny henting (fokus, sanntid) signerer på nytt før bildet trengs. `onError` med teksten for manglende bilde ville vært en enkel reserve.
- source_spec: `implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md`
  summary: Feilmeldingen i postkortet etter et mislykket forslag (for eksempel «Du har brukt alle forslagene dine.») vises ikke i noen test i nettleseren.
  evidence: Demo-forslaget lykkes alltid for ekte poster, og det finnes ingen krok for å få det til å feile (som `?mock=feil` for generering). Tekstene og kodene er enhetstestet (aiRegenerate, liveApi). Krever en ny feilkrok i demo.
- source_spec: `implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md`
  summary: Et forslag som lages, kan ikke avbrytes («Avbryt»), og klienten har ingen egen tidsgrense.
  evidence: «Behold gammel» vises først når forslaget har kommet. To Claude-forsøk kan ta rundt 90 sekunder, og kortet viser «Lager et forslag …» så lenge. Edge Function-en har en egen tidsgrense, så forespørselen ender til slutt med en feil. En «Avbryt»-knapp er et nytt grensesnittvalg.
- source_spec: `implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md`
  summary: Epic 6 er lukket 14. desember med bare Story 6.1. Gruppen står ved valget om å utsette 6.2 og 6.3 til etter V1.
  evidence: Stian og Kevin bekreftet beslutningen fra arbeidsmøtet 2026-12-03 etter at 6.1 var prøvd for hånd. Anslaget for 6.3 var 3–5 timer av gruppens tid, og den slanke varianten (bare «Nytt forslag» på poster som finnes, på en publisert tur) omtrent halvparten. Fase B, C og E i TODO går foran.
- source_spec: `implementation-artifacts/spec-7-4-live-oppsett-og-deploy.md`
  summary: Åpen registrering fra 14. desember. Alle kan lage arrangørkonto i live, og hver ny adresse gir 10 utkast og 30 forslag. Taket er de 20 dollarene som står hos Anthropic.
  evidence: Beslutning Stian 2026-12-14, fordi sensor ellers må være invitert på forhånd. Robotsjekken stopper skript, og hver adresse må åpne lenken i sin egen e-post. Den som har mange adresser, kan likevel bruke opp kreditten, og da stopper Claude for alle. Kan stenges igjen ved å slå av «Allow new users to sign up» i Supabase, uten kodeendring. Vurder å stenge etter sensuren, samtidig som Claude-nøkkelen slettes.
- source_spec: none
  summary: To små rettelser i live, tas som egen spesifikasjon rett etter turnavnet. Delingssiden sier alltid at destinasjonen er skjult, også når den er vist, og signerte bilde-URL-er som varer en time kan gi ødelagte bilder uten melding.
  evidence: Delt fra rettelsene før levering 14. desember (Kevin valgte «3 først, så 1+2»). Turnavnet som avslører destinasjonen tas først, fordi det bryter selve blåturen.
- source_spec: `implementation-artifacts/spec-turnavn-skjuler-destinasjon.md`
  summary: Kontrollen av hemmelig destinasjon fanger bare destinasjonen slik arrangøren skrev den. Andre navneformer («Prague»), bøyde former («Prahas»), aksentvarianter («Malaga» for «Málaga»), landet når arrangøren bare skrev byen, og landemerker fanges bare av prompten.
  evidence: Bevisst enkel kontroll (Design Notes i specen). En liste per by eller et ekstra KI-kall ville gitt flere feilede genereringer. Varselet i Utkast har samme begrensning, og eldre utkast laget før endringen kan fortsatt ha destinasjonen i navnet og slugen.
- source_spec: `implementation-artifacts/spec-turnavn-skjuler-destinasjon.md`
  summary: Etter publisering, før «Vis destinasjon», kan arrangøren skrive destinasjonen i turnavnet, beskrivelsen, velkomstbeskjeden eller programmet i Admin uten varsel.
  evidence: Review 2026-12-14 (Blind Hunter). Varselet finnes bare i Utkast (`destinationLeakWarnings` i `DraftEditor.jsx`). Admin-fanene (`OverviewTab.jsx`, `ProgramTab.jsx`) bruker det ikke. Kan rettes ved å vise samme varsel der når `destination_revealed === false`.
- source_spec: `implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md`
  summary: Løst 14. desember 2026. Oppføringene om delingssiden i live (alltid «skjult», ingen lenke til Admin) og om signerte bilde-URL-er som utløper (ødelagte bilder uten melding) er rettet av denne spesifikasjonen. De gamle oppføringene står urørt.
  evidence: Delingssiden henter `destination_revealed` og bruker `shareDestinationNote`, og har «Til Admin». Bildene vises med `SignedImage`, som gir «Bildet kunne ikke lastes.» og henter turen på nytt når den sist ble hentet for minst 50 minutter siden (`createMediaRefreshGate` i `media.js`, én henting om gangen). Levetiden på 3600 sekunder er uendret. Fornyelsen etter en time er ikke prøvd i live. Bare porten er enhetstestet. Koblingen i `TripContext.jsx` (`signed` etter `refresh`, `refreshExpiredMedia` fra `SignedImage`) er ikke prøvd i noen test, og nettlesertestene kjører i demo, der `refreshExpiredMedia` ikke gjør noe.
- source_spec: `implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md`
  summary: Koblingen som fornyer bildeadressene i live (`signed` etter `refresh`, og `refreshExpiredMedia` fra `SignedImage` i `TripContext.jsx`) er ikke prøvd i noen test.
  evidence: Review 2026-12-14 (Verification Gap). Bare porten (`createMediaRefreshGate`) er enhetstestet, og nettlesertestene kjører i demo, der `refreshExpiredMedia` ikke gjør noe. Fjernes kallet til `signed` eller `refreshExpiredMedia`, feiler ingen test. Krever en testrigg for React-komponenter eller en live-kjøring på over 50 minutter.
- source_spec: `implementation-artifacts/spec-delingsside-og-bilder-som-utloper.md`
  summary: Delingssiden i live (`LiveDel` i `Del.jsx`) tegnes ikke i noen test, så teksten om destinasjonen kan falle tilbake til «skjult» uten at noe feiler.
  evidence: Review 2026-12-14 (Verification Gap). `shareDestinationNote` og `loadShareWith` er enhetstestet hver for seg, men nettlesertestene kjører i demo. Bør prøves for hånd: «Vis destinasjon» i Admin, så «Del turen (QR-kode)».
