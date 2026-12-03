# Arbeidsmøte 3. desember 2026

**Til stede:** Kevin og Stian

**Mål:** Ta beslutningene som styrer resten av prosjektet, og fordele arbeidet fram mot levering.

**Les før møtet:** [notatet til Stian](til-stian-2026-12-03.md) og [målingen av suksesskriteriene](maalinger/suksesskriterier-2026-12-03.md).

## 1. Status

- Alt er i `main` (PR #36–#48). 936 enhetstester og 64 nettlesersteg består.
- **Demo:** Kjerneflyten virker. SM-3, SM-7 og SM-8 er oppfylt, og SM-5 er oppfylt i demo.
- **Live:** Innlogging, KI-utkast, redigering og publisering er prøvd for hånd av Stian. Stian har kjørt de tre migrasjonene, slått på anonym innlogging og lagt ut `generate-trip`. `npm run test:live` ga 51 av 51 ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51)), så å bli med, lagplassering, sanntid, innsendinger, poeng og bilder virker mot databasen. Første kjøring ga 50 av 51 (sanntid kom ikke innen 5 s rett etter migrasjonen).
- **Gjenstår i live:** Prøve for hånd: publisere, bli med i et privat vindu, sjekke lag og at en ny beskjed fra Admin kommer uten ny lasting.

## 2. Beslutninger

Ta dem i denne rekkefølgen. De første styrer de neste.

| # | Spørsmål | Forslag | Beslutning |
|---|---|---|---|
| 1 | Viser vi appen live på telefoner eller i demo på eksamen? | Live for kjerneflyten, med demo som reserve | |
| 2 | Bygger vi Epic 6 (nye KI-forslag underveis)? | Nei. Skrives som utsatt arbeid | |
| 3 | Bruker vi en ekte Claude-nøkkel? Hvem betaler, og hva er kostnadsgrensen? | Ja, én nøkkel med lav grense hos Anthropic, bare til måling og eksamen. Uten den kan SM-2 og SM-6 ikke måles | |
| 4 | Hvem kan registrere seg som arrangør? | Bare de vi inviterer. CAPTCHA på anonym innlogging før appen får en offentlig adresse | |
| 5 | Skal destinasjonen vises med en gang turen publiseres i live? I dag er den skjult, og ingen kan sende inn før arrangøren trykker «Vis destinasjon». I demo vises den med en gang | Beholde det, siden hemmelig destinasjon er poenget med en blåtur, og si tydelig i Admin at rebusen åpner når destinasjonen vises | |
| 6 | Feil kode og en tur som ikke er publisert: én melding eller to? | Én melding, så svaret ikke røper at turen finnes. Kriteriet i 3.1 endres | |
| 7 | Personvern for bilder: samtykke, lagringstid og sletting | Samtykketekst når man blir med, og sletting et fast antall dager etter turen | |
| 8 | Hvordan viser vi sanntid på eksamen (PRD §8.4)? | To faner i demo som sikker vei, og to telefoner i live hvis deploy er klar | |
| 9 | Regnes SM-5 (5 s) fra lagret godkjenning eller fra trykket? Fra trykket blir det 5,0 s, på grunn av angrefristen | Fra lagret godkjenning. Angrefristen er et bevisst valg i UX | |

**Mindre ting** (raskt):

- Trenger vi en måte å slette publiserte turer på? (Forslag: nei, dokumentert SQL i stedet.)
- Godkjenner vi fargene og temaene i DESIGN.md som de er?
- Er UX og arkitektur godkjent av begge? (Står åpent i TODO.)
- Settes 2.1, 2.4 og 3.1 til `done` når live-testene består?
- Hvem eier Vercel-kontoen?

## 3. Test sammen

Hvis tiden strekker til:

- **Testprotokollen i SENSOR.md** på PC og mobil (Story 7.1). Telefonen kan åpne appen fra PC-en med `npm run dev -- --host`.
- **VoiceOver** på iPhone gjennom deltakerflyten (Story 7.2).
- **Testpersoner:** Hvem kan lage en tur uten hjelp (NFR9)? Hvem lager de 2–3 turene til SM-1? Se [protokollen](testprotokoller/testpersoner.md).
- **Felttest med GPS:** Når og hvor? Den krever live på en https-adresse. Se [protokollen](testprotokoller/felttest-gps.md).

## 4. Fordeling fram mot levering

| Oppgave | Hvem | Rekkefølge |
|---|---|---|
| Supabase: migrasjonene, anonym innlogging, `db push`, funksjonen og `test:live` | Stian | Gjort 3. desember (51 av 51) |
| Prøve deltakerflyten for hånd i live | | |
| Deploy til Vercel (Story 7.4) | | |
| Felttest med GPS (SM-4) | | |
| SM-1 med personer, og SM-2 og SM-6 med ekte KI | | |
| Personvern for bilder (hvis det skal bygges noe) | | |
| README og SENSOR.md til slutt, og kjøring fra ren klon | | |
| Retrospektiv for Epic 2, 3 og 7 | | |

## 5. Avtaler

- Hvor lang tid har vi til levering, og hva må være ferdig før det?
- Neste møte:
- Etter møtet skrives beslutningene inn i PRD §8, TODO.md og sprint-status. Kevin gjør det.

## Beslutninger og notater

*Fylles ut i møtet.*
