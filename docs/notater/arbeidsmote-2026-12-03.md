# Arbeidsmøte 3. desember 2026

**Til stede:** Kevin og Stian

**Mål:** Ta beslutningene som styrer resten av prosjektet, og fordele arbeidet fram mot levering.

**Les før møtet:** [notatet til Stian](til-stian-2026-12-03.md) og [målingen av suksesskriteriene](../maalinger/suksesskriterier-2026-12-03.md).

## 1. Status

- Alt er i `main` (PR #36–#48). 936 enhetstester og 64 nettlesersteg består.
- **Demo:** Kjerneflyten virker. SM-3, SM-7 og SM-8 er oppfylt, og SM-5 er oppfylt i demo.
- **Live:** Innlogging, KI-utkast, redigering og publisering er prøvd for hånd av Stian. Stian har kjørt de tre migrasjonene, slått på anonym innlogging og lagt ut `generate-trip`. `npm run test:live` ga 51 av 51 ([PR 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51)), så å bli med, lagplassering, sanntid, innsendinger, poeng og bilder virker mot databasen. Første kjøring ga 50 av 51. Feilen lå i målingen i testen, som telte med tilkoblingen. Den er rettet i [PR 54](https://github.com/IBE160-2026/G128-johansen-rena/pull/54), og Kevin fikk 51 av 51 to ganger etterpå.
- **Gjenstår i live:** Prøve for hånd: publisere, bli med i et privat vindu, sjekke lag og at en ny beskjed fra Admin kommer uten ny lasting.

## 2. Beslutninger

Ta dem i denne rekkefølgen. De første styrer de neste.

| # | Spørsmål | Forslag | Beslutning |
|---|---|---|---|
| 1 | Viser vi appen live på telefoner eller i demo på eksamen? | Live for kjerneflyten, med demo som reserve | Ja, live for kjerneflyten med demo som reserve. Deploy til Vercel og test på telefoner blir må-oppgaver |
| 2 | Bygger vi Epic 6 (nye KI-forslag underveis)? | Nei. Skrives som utsatt arbeid | **Stian vil ha en minimal versjon:** bare Story 6.1 (nytt forslag for én post i Utkast). 6.2 og 6.3 skrives som utsatt arbeid. Bygges etter deploy og test på telefon. **Kevin sa ja (3. desember).** |
| 3 | Bruker vi en ekte Claude-nøkkel? Hvem betaler, og hva er kostnadsgrensen? | Ja, én nøkkel med lav grense hos Anthropic, bare til måling og eksamen. Uten den kan SM-2 og SM-6 ikke måles | Ja, én nøkkel med lav kostnadsgrense hos Anthropic, bare til måling og eksamen. *Hvem betaler, og hvor høy grensen skal være, er ikke avklart* |
| 4 | Hvem kan registrere seg som arrangør? | Bare de vi inviterer. CAPTCHA på anonym innlogging før appen får en offentlig adresse | Ja, bare inviterte arrangører, og CAPTCHA på anonym innlogging før appen får en offentlig adresse |
| 5 | Skal destinasjonen vises med en gang turen publiseres i live? I dag er den skjult, og ingen kan sende inn før arrangøren trykker «Vis destinasjon». I demo vises den med en gang | Beholde det, siden hemmelig destinasjon er poenget med en blåtur, og si tydelig i Admin at rebusen åpner når destinasjonen vises | Ja, destinasjonen er fortsatt skjult. Admin skal si tydelig at rebusen åpner når destinasjonen vises |
| 6 | Feil kode og en tur som ikke er publisert: én melding eller to? | Én melding, så svaret ikke røper at turen finnes. Kriteriet i 3.1 endres | Én melding. Kriteriet i 3.1 endres |
| 7 | Personvern for bilder: samtykke, lagringstid og sletting | Samtykketekst når man blir med, og sletting et fast antall dager etter turen | Ja, samtykketekst når man blir med, og sletting et fast antall dager etter turen. *Antall dager er ikke avklart* |
| 8 | Hvordan viser vi sanntid på eksamen (PRD §8.4)? | To faner i demo som sikker vei, og to telefoner i live hvis deploy er klar | Ja, som foreslått (følger av beslutning 1) |
| 9 | Regnes SM-5 (5 s) fra lagret godkjenning eller fra trykket? Fra trykket blir det 5,0 s, på grunn av angrefristen | Fra lagret godkjenning. Angrefristen er et bevisst valg i UX | Fra lagret godkjenning |

**Mindre ting** (raskt):

- Trenger vi en måte å slette publiserte turer på? (Forslag: nei, dokumentert SQL i stedet.) **Beslutning: nei, dokumentert SQL.**
- Godkjenner vi fargene og temaene i DESIGN.md som de er? **Beslutning: ja, som de er.**
- Er UX og arkitektur godkjent av begge? (Står åpent i TODO.) *Ikke avklart.*
- Settes 2.1, 2.4 og 3.1 til `done` når live-testene består? **Beslutning: ja.** `npm run test:live` ga 51/51 3. desember. Det ekte KI-kallet i 2.4 er fortsatt et åpent punkt til vi har nøkkelen.
- Hvem eier Vercel-kontoen? *Ikke avklart.*

## 3. Test sammen

Hvis tiden strekker til:

- **Testprotokollen i SENSOR.md** på PC og mobil (Story 7.1). Telefonen kan åpne appen fra PC-en med `npm run dev -- --host`.
- **VoiceOver** på iPhone gjennom deltakerflyten (Story 7.2).
- **Testpersoner:** Hvem kan lage en tur uten hjelp (NFR9)? Hvem lager de 2–3 turene til SM-1? Se [protokollen](../testprotokoller/testpersoner.md).
- **Felttest med GPS:** Når og hvor? Den krever live på en https-adresse. Se [protokollen](../testprotokoller/felttest-gps.md).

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

Stian har svart på alle beslutningene i tabellen over (3. desember). Han fulgte forslaget overalt unntatt i Epic 6, der han ville ha en minimal versjon. Kevin sa ja til det. Beslutningene er ført inn i [PRD §8](../../planning-artifacts/prds/prd-G128-johansen-rena-2026-10-11/prd.md), [TODO.md](../../TODO.md) og [sprint-status](../../implementation-artifacts/sprint-status.yaml).

Avklart etterpå (Kevin, 3. desember):
- Bilder slettes 30 dager etter turen.
- Gruppen skaffer og betaler Claude-nøkkelen selv.
- Stian eier Vercel-kontoen.
- UX og arkitekturen er godkjent av begge (Kevin, 3. desember, etter møtet).

Alle punktene er avklart.
