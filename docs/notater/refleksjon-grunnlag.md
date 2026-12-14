# Grunnlag for refleksjonsnotatet

Råmateriale hentet fra repoet 14. desember 2026: retrospektivene, kvalitetssikringen, faglærers tilbakemelding, sesjonsloggene, sprint-status og git-historikken. Hvert punkt har en kilde, så du kan slå opp og sitere. Bruk det du trenger. Det er ikke ment å leveres som det er.

**Slik er det ordnet:** Hvert tema har punkter med **Hva skjedde**, **Kilde** og **Lærdom**. Til slutt kommer forslag til hva dere ville gjort annerledes, og spørsmål du kan svare på i notatet.

---

## 1. Tall og tidslinje

| | |
|---|---|
| Periode | 8. september – 14. desember 2026 (første commit av faglærer, siste 14. desember) |
| Commits uten merge | 327: Kevin 241, Stian 80, faglærer 6 |
| Commits per måned | september 13, oktober 16, november 142, desember 156 |
| Pull requester | 102, alle merget: Kevin 80, Stian 22 |
| Sesjonslogger | Kevin 81, Stian 14 (`.logs/`) |
| Spesifikasjoner | 37 (`implementation-artifacts/spec-*.md`) |
| Reviewfunn i triageloggene | 408 rader i 22 spesifikasjoner |
| Punkter i utsatt arbeid | 82 (`implementation-artifacts/deferred-work.md`) |
| Epics og stories | 7 epics lukket, 31 av 34 stories `done`. 6.2 og 6.3 er utsatt, og 7.1 er droppet |
| Tester | 1097 enhetstester (48 filer), 84 nettlesertester (8 filer), 10 filer med live-tester mot Supabase |
| Kode | omtrent 7 400 linjer i `src/`, 18 databasemigrasjoner |
| Retrospektiver | Epic 2, 3, 4, 5 og 7 |

**Fasene i grove trekk:**
- **September–oktober:** product brief, PRD, UX, arkitektur, epics og stories med BMAD. Uavhengig QA av planene med en annen KI (OpenAI) 28. oktober.
- **24.–26. november:** Epic 1, 3 (3.2–3.6), 4 og 5 og demodelen av Epic 2 ble bygget i høyt tempo, mest av Kevin.
- **29. november – 3. desember:** live-delen med Supabase (Stian), arbeidsmøte med beslutninger, deploy til Vercel, CAPTCHA og første ekte KI-kall.
- **9. desember:** live-test med en rebus på Grünerløkka. Sju funn, seks rettet samme kveld. Story 6.1 bygget.
- **14. desember:** test med personer, retrospektiv for Epic 7, opprydding og ferdigstilling.

---

## 2. Planlegging med BMAD

**2.1 Faglærers tilbakemelding styrte omfanget.**
- **Hva skjedde:** Faglærer mente V1 var stor for to personer og satte «Kjørbar for sensor» til *stor risiko*. Han foreslo å bytte QA-agenten på OpenAI med regelbasert validering, å dele V1 i trinn og å bruke seed-data og mock, så sensor kan kjøre appen uten nøkler.
- **Kilde:** `Leveranser/tilbakemelding-product-brief.md`
- **Lærdom:** Alle tre rådene ble fulgt: `validateTrip` erstattet QA-agenten, trinnene A–E ble rekkefølgen i planen, og demomodus med prøvetur og mock har virket fra første story. Demomodus er nå reserven for sensor og grunnlaget for alle 84 nettlesertestene. Rådet kom tidlig, og det var billig å følge da.

**2.2 En uavhengig KI fant 16 feil i planene før koden fantes.**
- **Hva skjedde:** OpenAI kvalitetssikret PRD, arkitektur og stories. Fem av funnene var alvorlige, blant annet at deltakerflyten brukte en tabell før den var laget, at `VITE_`-regelen kunne legge KI-nøkkelen i klienten, og at det ikke var bestemt hvor lagring valideres. 15 av 16 funn ble tatt til følge.
- **Kilde:** `OpenAI_QA/QA-rapport.md`, `planning-artifacts/qa-oppfolging-2026-10-28.md`
- **Lærdom:** Å la en annen modell lese planene fant feil som ville vært dyre å rette i koden. Funnene ble vurdert uavhengig, ikke tatt for god fisk. Det er et godt eksempel på KI-styring.

**2.3 Planen og det bygde gled fra hverandre.**
- **Hva skjedde:**
  - Story 5.1 beskrev en egen «Turoversikt», men det ble bygget på dagens Admin etter et valg underveis.
  - QA-runden la inn AD-17 med all lagring gjennom en Edge Function (`save-trip`). 24. november bestemte gruppen å bygge på blåtur-malen, og AD-17 ble revidert til direkte lagring mot databasen, vernet av RLS og CHECK. Det var et bevisst valg som ble ført inn i arkitekturen (`ARCHITECTURE-SPINE.md`, AD-17).
  - Story 7.4 nevnte `VITE_APP_MODE`, som aldri fantes.
- **Kilde:** `implementation-artifacts/epic-5-retro-2026-11-26.md` (5-F), `planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md` (revisjonen og AD-17), `implementation-artifacts/epic-7-context.md`
- **Lærdom:** Planer blir utdaterte. Noen avvik ble ført inn i planen med vilje (AD-17), og andre ble fanget av retrospektivene og ført inn som godkjente avvik, i stedet for å late som planen ble fulgt.

---

## 3. KI-styring: spesifikasjon, review og kontroll

**3.1 Spesifikasjon først, så review: arbeidsmåten som bar prosjektet.**
- **Hva skjedde:** De fleste stories ble bygget med `bmad-build`. Det gikk slik: spesifikasjonen godkjennes av et gruppemedlem, KI-en implementerer, og tre uavhengige reviewere (blind, edge case og verification gap) går gjennom endringen. Funnene triageres i spesifikasjonen. Det ga 408 triagerader i 22 spesifikasjoner. Eksempel: Story 6.1 fikk 24 funn, der 13 ble rettet, 2 utsatt og 9 avvist.
- **Kilde:** `implementation-artifacts/spec-*.md` (Review Triage Log), `implementation-artifacts/spec-6-1-arrangoren-regenererer-en-post.md`
- **Lærdom:** Reviewen fant alvorlige feil før levering, for eksempel at tomme koordinater ble lagret som 0,0, og at poster lekket før destinasjonen var vist (Epic 5, funn 5-A). Mange funn ble avvist, så triagen var nødvendig. Ikke alt KI-revieweren sier, stemmer.

**3.2 Når arbeidsmåten ble hoppet over, kom feilene.**
- **Hva skjedde:**
  - Story 3.1 (bli med med turkode) ble bygget i fart 3. desember uten spesifikasjon og review. Live-testen målte tiden feil og feilet av og til, og et krav om to feilmeldinger kunne ikke oppfylles. Begge deler ble funnet etterpå.
  - Story 4.1 har ingen dokumentert review.
- **Kilde:** `implementation-artifacts/epic-3-retro-2026-12-03.md` (funn 1), `implementation-artifacts/epic-4-retro-2026-11-26.md` (4-E)
- **Lærdom:** Retrospektiven gjorde det til regel at alle stories går gjennom spesifikasjon og review, også når de tas sent (`epic-3-retro-item-21`). Regelen ble fulgt for 6.1 og Oslo-funnene.

**3.3 Review av én story ser ikke grensene mellom stories.**
- **Hva skjedde:**
  - En treg innsending kunne overskrive endringer fra en annen fane, fordi koden fra 3.4 ikke ble vurdert på nytt da 4.3 innførte synk mellom faner (4-A).
  - En anonym deltaker kan kanskje bli arrangør med `updateUser`. 2.1 og 3.1 møtes i samme brukertabell, men ingen av storyene så begge sidene (Epic 2, funn 2). Det er fortsatt uavklart.
- **Kilde:** `epic-4-retro-2026-11-26.md` (4-A), `epic-2-retro-2026-12-03.md` (funn 2), `README.md` (resultatet av `updateUser`-testen)
- **Lærdom:** Retrospektiven per epic er stedet der grensene mellom stories blir sett. Feil mellom to stories er de vanskeligste å finne for en KI som jobber én story om gangen.

**3.4 Nettlesertestene fant feil som review og retrospektiv ikke så.**
- **Hva skjedde:**
  - Vernet mot ekko mellom fanene kunne skrive eldre data over nyere. Det ble funnet fordi nettlesertestene feilet omtrent annenhver gang (4-J).
  - Signalet mellom fanene kunne komme før dataene. Det ble funnet ved å følge testprotokollen i SENSOR.md automatisk, der steg 15 feilet 3 av 8 ganger. Etter rettingen besto protokollen 20 av 20 (4-K).
- **Kilde:** `epic-4-retro-2026-11-26.md` (4-J, 4-K), `SENSOR.md` (del 5, «Et eksempel du kan følge fra krav til kode»)
- **Lærdom:** Ustabile tester var et signal om en ekte feil, ikke støy. Å kjøre samme test mange ganger avslørte tidsfeil.

**3.5 KI-en må kontrolleres med regler, ikke tillit.**
- **Hva skjedde:**
  - Utkastet fra Claude kontrolleres av `validateTrip` og tekstgrensene, og får ett nytt forsøk med feilene. Grensene for tekstlengde manglet i prompten frem til 3. desember, så et KI-utkast kunne bryte grensene i databasen (Epic 2, funn 3).
  - KI-en plasserer ikke alltid postene presist (Oslo, funn 1).
  - 11 av 12 poster krevde at laget var på stedet, selv om bestillingen ba om noen som var lette å nå (TODO.md, fase C).
- **Kilde:** `src/lib/validate.js`, `epic-2-retro-2026-12-03.md` (funn 3), `TODO.md`, `implementation-artifacts/spec-oslo-funn-smaafikser-og-utlogging.md`
- **Lærdom:** Regelbasert validering fanger strukturfeil, men ikke dårlig innhold. Derfor sier utkastet nå at plasseringene kan være unøyaktige, og arrangøren kan flytte postene i kartet.

---

## 4. Testing: automatisk mot virkeligheten

**4.1 Demo og live ble to utgaver av hvert skjermbilde.**
- **Hva skjedde:** Epic 2 doblet sidene (`Utkast`/`LiveUtkast`, `Del`/`LiveDel` og flere). Nettlesertestene kjører bare i demo, så en feil som bare finnes i live, fanges ikke automatisk. Stian fant en hvit side på Ny tur i live.
- **Kilde:** `epic-2-retro-2026-12-03.md` (funn 1), `e2e/README.md`
- **Lærdom:** Når en flyt bygges i to utgaver, må live-utgaven ha minst en test eller en fast sjekk for hånd. Det ble svart med en protokoll for live på telefon (`docs/testprotokoller/live-telefon.md`).

**4.2 Én tur i felt fant sju ting som over tusen tester ikke så.**
- **Hva skjedde:** Rebusen på Grünerløkka 9. desember ga sju funn. Det alvorligste: avataren øverst til høyre så ut som en profilknapp, men logget ut med én gang, og en anonym deltaker kan ikke få identiteten tilbake. Databasen hadde tre «Kevin» på samme lag. Ellers manglet det å legge til og fjerne poster i utkastet, QR-lenke i Admin og bildevisning. Seks av sju funn ble rettet samme kveld.
- **Kilde:** `.logs/stian-knoll-skole/988-2026-12-09-21-01-12-oslo-funn.md`, PR #81 og #82
- **Lærdom:** Automatiske tester sjekker det vi tenkte på. En ekte tur med ekte mennesker finner det vi ikke tenkte på. Testen burde vært gjort tidligere.

**4.3 Målingene av suksesskriteriene er ærlige, også der de ikke holder.**
- **Hva skjedde:**
  - Oppfylt: SM-1 (omtrent 6 minutter mot kravet på 30), NFR9 (personen uten teknisk bakgrunn klarte seg uten hjelp), SM-3, SM-5, SM-7 og SM-8.
  - SM-6 ble 3 av 5 poster beholdt, altså 60 %, mens kravet er *over* 60 %.
  - SM-2 med ekte KI er ikke talt opp.
  - Felttesten for SM-4 ga ingen feil, men antall forsøk ble ikke notert.
- **Kilde:** `docs/maalinger/suksesskriterier-2026-12-03.md`
- **Lærdom:** Protokollene var skrevet på forhånd (`docs/testprotokoller/`), men skjemaene ble ikke fylt ut mens testen pågikk. Derfor mangler tallene. Utvalget i SM-6 var for lite: én post flytter tallet med 20 prosentpoeng.

**4.4 Noe ble droppet bevisst.**
- **Hva skjedde:** Story 7.1 (gruppen kjører testprotokollen for hånd) og gjennomgangen med skjermleser i 7.2 ble droppet 14. desember. Begrunnelsen er at nettlesertestene dekker kjerneflyten, og at appen er prøvd i live. Begge står i `deferred-work.md`.
- **Kilde:** `deferred-work.md`, `epic-7-retro-2026-12-14.md` (F5, F6)
- **Lærdom:** Å droppe noe og skrive det ned er bedre enn å late som det er gjort. Retrospektiven fikk dommen «accepted-with-open-items» etter at gruppen overstyrte «rejected».

---

## 5. Live-oppsett: det KI-en ikke kunne gjøre for oss

Faglærer advarte om at oppsettet av Supabase og Vercel krever manuell konfigurasjon som Claude Code ikke kan gjøre. Det stemte.

**5.1 Feilene i oppsettet var ikke i koden.**
- **Hva skjedde:**
  - Vercel-bygget kjørte først i demomodus. Supabase-integrasjonen la inn `NEXT_PUBLIC_*`-variabler, som Vite ikke leser.
  - Integrasjonen la også inn hemmelige nøkler i Vercel, og de måtte slettes for hånd.
  - Den innebygde e-posten i Supabase stoppet etter noen få innloggingslenker, så det måtte settes opp egen SMTP via Gmail.
  - Grensen for anonyme innlogginger per IP ble nådd under testingen.
- **Kilde:** `TODO.md` (fase A), `.logs/kevin-rena/926-…-vercel-live.md`, `.logs/stian-knoll-skole/990-…-claude-nokkel.md`, `epic-3-retro-2026-12-03.md` (funn 4)
- **Lærdom:** Hver tjeneste har standardgrenser og standardoppførsel som først viser seg i bruk. `check:dist` stopper nå deployen hvis en hemmelig nøkkel havner i bygget.

**5.2 En test kan feile av feil grunn.**
- **Hva skjedde:** Testen av om en anonym deltaker kan bli arrangør ga ikke svar. Supabase avviste e-postadressen fordi testen brukte `example.com`, ikke fordi brukeren var anonym.
- **Kilde:** `README.md` (resultatet av `updateUser`-testen)
- **Lærdom:** Et «bestått» eller «avvist» må forstås før man stoler på det.

**5.3 Sikkerhet mot brukervennlighet: åpen registrering.**
- **Hva skjedde:** Story 7.4 gjorde innloggingen bare for inviterte. 14. desember åpnet gruppen den igjen, så sensor kan prøve live uten at gruppen må vite e-postadressen hans på forhånd. Kostnaden har et tak: 20 dollar forhåndsbetalt hos Anthropic, robotsjekk og 10 utkast per konto.
- **Kilde:** `.logs/stian-knoll-skole/986-2026-12-14-17-36-07-apen-registrering.md`, PR #97
- **Lærdom:** Et bevisst valg der risikoen er begrenset med tak, ikke fjernet. Slike avveininger egner seg godt i refleksjonen.

---

## 6. Samarbeid og prosess

**6.1 Arbeidsdelingen ble skjev, og det var et valg.**
- **Hva skjedde:**
  - Kevin: 241 commits, 80 PR-er og 81 sesjonslogger. Det meste av demodelen og dokumentasjonen.
  - Stian: 80 commits, 22 PR-er og 14 sesjonslogger. Live-delen med Supabase (2.1, 2.4, 2.5 og 2.7 i live), Vercel, CAPTCHA, SMTP, Oslo-funnene og Story 6.1.
- **Kilde:** `git log`, `gh pr list`, `.logs/`
- **Lærdom:** Delingen fulgte kompetanse og tilgang: Stian eide Vercel og Supabase. Tallene sier ikke alt om innsatsen. Reflekter gjerne over hvordan dere fordelte arbeidet, og hva det gjorde med samkjøringen.

**6.2 Ferdig arbeid ble liggende.**
- **Hva skjedde:**
  - PR #79, #80 og #83 lå 5–8 dager før de ble merget. #79 fikk konflikt i `issues.md`.
  - 14. desember trodde gruppen at Stian hadde arbeid som ikke var pushet, men Story 6.1 lå allerede i en åpen PR.
  - Kevin hadde en lokal gren med to commits som aldri ble pushet (`arkiv/todo-fase-b`).
- **Kilde:** `epic-7-retro-2026-12-14.md` (F11), `.logs/kevin-rena/924-…-pr83-story-6-1.md`
- **Lærdom:** Tiltak fra retrospektiven: merge eller si fra om en PR samme dag den er klar.

**6.3 Dokumentasjonen ble utdatert når statusen endret seg.**
- **Hva skjedde:** SENSOR.md sa at ekte KI aldri var prøvd, og at 6.1 ikke var lagt ut, lenge etter at begge var gjort. Den ble rettet i flere omganger (`8db5f92`, `2b409f1`, PR #96).
- **Kilde:** `epic-7-retro-2026-12-14.md` (F12)
- **Lærdom:** Oppdater dokumentasjonen i samme PR som statusendringen. Sensors første inntrykk kommer fra SENSOR.md.

**6.4 En regel vi satte selv, ble brutt.**
- **Hva skjedde:** Regelen var at sikkerhetsendringer i databasen skal leses av en til før de kjøres. Migrasjonene fra 9. desember ble skrevet, lest og kjørt av Stian selv. Kevin leste migrasjonen for 6.1 først i PR #83, etter at den var kjørt. SENSOR.md sier dette ærlig.
- **Kilde:** `SENSOR.md` (del 5, Prosess og KI-styring), `TODO.md` («Slik jobber vi med en story»)
- **Lærdom:** Regler som krever to personer, blir vanskelige når den ene jobber alene en kveld.

**6.5 Status ble satt ut fra muntlige meldinger.**
- **Hva skjedde:** 7.2, 7.4, fase B og fase C ble satt til ferdig 14. desember ut fra det Kevin fortalte om testene, uten at skjemaene fra protokollene ligger i repoet. Det er ført inn med «meldt av Kevin».
- **Kilde:** `epic-7-retro-2026-12-14.md` (F13), commit `369637f`
- **Lærdom:** Det er ærlig, men sensor kan ikke etterprøve det. Fyll ut skjemaet mens testen pågår.

**6.6 Sesjonsloggene ble hukommelsen.**
- **Hva skjedde:** Hver økt med KI ble logget med Oppgave, Plan, Resultat og åpne punkter (95 logger). Åpne punkter ble samlet i `issues.md`. Retrospektivene og denne oppsummeringen bygger på loggene.
- **Kilde:** `.logs/`, `CLAUDE.md` (regelen om sesjonslogg)
- **Lærdom:** Uten loggene ville det meste av *hvorfor* vært borte i chathistorikken. Det er et konkret svar på hvordan man holder kontroll på arbeidet til en KI-agent.

---

## 7. Omfang og prioritering

**7.1 Epic 6 ble kuttet til én story.**
- **Hva skjedde:** Arbeidsmøtet 3. desember valgte å bygge bare 6.1 (nytt KI-forslag for én post). 6.2 og 6.3 ble utsatt, fordi tiden heller skulle gå til live, deploy og målinger.
- **Kilde:** `docs/notater/arbeidsmote-2026-12-03.md`, PRD §8 punkt 9, `deferred-work.md`
- **Lærdom:** Faglærers råd om trinn gjorde kuttet enkelt: resten av appen var ferdig og virket uten Epic 6.

**7.2 Rekkefølgen var ikke alltid riktig.**
- **Hva skjedde:** Inngangen til deltakerflyten (3.1, bli med med kode) ble bygget sist, ni dager etter alt som bygger på den. I live ble den prøvd først 3. desember.
- **Kilde:** `epic-3-retro-2026-12-03.md` (funn 2)
- **Lærdom:** Bygg inngangen til en flyt først, også når den er enkel i demo.

**7.3 82 punkter er ført som utsatt arbeid.**
- **Hva skjedde:** Alt som ble valgt bort eller funnet og ikke rettet, står med begrunnelse i én fil.
- **Kilde:** `implementation-artifacts/deferred-work.md`
- **Lærdom:** Synlig gjeld er bedre enn skjult gjeld. Sensor kan se hva som mangler, og hvorfor.

---

## 8. Forslag til hva dere ville gjort annerledes

Hvert forslag bygger på et punkt over.

1. **Testet live med ekte mennesker tidligere.** Oslo-testen (4.2) fant de viktigste feilene for brukerne, og den kom fem dager før levering.
2. **Bygget live-utgaven tidligere og parallelt med demo**, i stedet for at demo var ferdig før live startet (4.1, 7.2).
3. **Fylt ut testskjemaene mens testene pågikk**, så SM-2, SM-4 og SM-6 hadde fått tall (4.3, 6.5).
4. **Holdt fast ved spesifikasjon og review for alle stories**, også de som kom sent (3.2).
5. **Merget PR-er og oppdatert SENSOR.md med en gang** (6.2, 6.3).
6. **Satt opp Supabase og Vercel tidlig**, så overraskelsene med grenser og integrasjoner kom før siste uke (5.1).
7. **Avklart `updateUser`-risikoen** da den ble oppdaget i Epic 2 (3.3).

---

## 9. Spørsmål du kan svare på i notatet

- Hva gjorde KI-en godt, og hvor måtte dere overstyre den? Se 3.1, 3.5 og 2.2.
- Hvordan visste dere at koden gjorde det riktige? Se 3.4, 4.2 og 4.3.
- Hva lærte dere av at planen og det bygde gled fra hverandre? Se 2.3.
- Hvilken beslutning er du mest fornøyd med? Hvilken ville du tatt annerledes? Se 2.1, 5.3 og 7.1.
- Hva betydde det at Stian eide live-delen, og du demodelen? Se 6.1.
- Hva tar du med deg til neste prosjekt med KI-agenter? Se 3.1, 6.6 og 8.

---

## Kilder samlet

- Retrospektiver: `implementation-artifacts/epic-2-retro-2026-12-03.md`, `epic-3-retro-2026-12-03.md`, `epic-4-retro-2026-11-26.md`, `epic-5-retro-2026-11-26.md`, `epic-7-retro-2026-12-14.md`
- Kvalitetssikring: `OpenAI_QA/QA-rapport.md`, `planning-artifacts/qa-oppfolging-2026-10-28.md`
- Faglærer: `Leveranser/tilbakemelding-product-brief.md`
- Målinger: `docs/maalinger/suksesskriterier-2026-12-03.md`, `docs/maalinger/ytelse-og-tilgjengelighet-2026-12-03.md`, `docs/maalinger/tilgangstest-live-2026-12-03.md`
- Utsatt arbeid: `implementation-artifacts/deferred-work.md`
- Beslutninger: `docs/notater/arbeidsmote-2026-12-03.md`, PRD §8
- Oslo-testen: `.logs/stian-knoll-skole/988-2026-12-09-21-01-12-oslo-funn.md`
- Status og plan: `TODO.md`, `implementation-artifacts/sprint-status.yaml`, `planning-artifacts/gjennomforingsplan.md`
