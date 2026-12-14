# Sensorstøtte for TripBuilder AI

Gruppe G128, IBE160 Programmering med KI. Status per 14. desember 2026.

TripBuilder AI lar en arrangør beskrive en gruppetur, få et utkast til program og rebus, redigere og publisere det, og følge deltakerne underveis.

**Det viktigste å vite før du starter:**

- **Vi anbefaler at du prøver appen live:** <https://g128-johansen-rena.vercel.app>. Der lager Claude utkastet, deltakerne blir med fra mobilen, og postene låses opp med ekte GPS. Du logger inn med din egen e-postadresse, uten invitasjon. Se [Prøv appen live](#prøv-appen-live-anbefalt) rett under.
- **Demomodus er reserven**, og den kjører lokalt **uten nøkler, kontoer eller betalte tjenester** (del 1 og 2). Der er KI-en simulert (en mock): den bygger utkastet fra prøveturen, så destinasjon og poster er alltid fra Budapest. Bruk demomodus hvis live-adressen ikke svarer, eller hvis du vil prøve alt på én PC uten e-post og GPS. I demomodus lagres alt bare i nettleseren din.
- Hele flyten er prøvd for hånd i live på iPhone: i en rebus på Grünerløkka i Oslo 9. desember (med GPS) og i en test med tre personer 14. desember. Live-testene for å bli med, sanntid, innsendinger, poeng og bilder består mot gruppens Supabase-prosjekt. Se del 4.

## Prøv appen live (anbefalt)

Du trenger en PC og en mobiltelefon. PC-en er arrangøren, og mobilen er deltakeren. Det tar omtrent et kvarter.

| # | Hvor | Gjør dette | Forventet resultat |
|---|---|---|---|
| 1 | PC | Åpne <https://g128-johansen-rena.vercel.app> og trykk **Lag en tur**. Skriv e-postadressen din, løs robotsjekken og trykk **Send lenke**. Åpne lenken i e-posten i samme nettleser. | Du er logget inn og ser **Mine turer**. Kontoen lages første gang. |
| 2 | PC | Trykk **Ny tur**. Vi anbefaler en tur i **Molde**, så postene havner der du er og kan låses opp med ekte GPS. Fyll inn feltene og lim inn beskrivelsen fra [Forslag til tur i Molde](#forslag-til-tur-i-molde) under tabellen. Trykk **Lag utkast**. | Claude lager utkastet. Det tar omtrent ett minutt, og så åpnes **Utkast**. Postene ligger ved kjente steder i Molde. |
| 3 | PC | Se gjennom fanene i **Utkast**. Under **Poster**: skriv en instruksjon, for eksempel `Gjør oppgaven lettere`, og trykk **Nytt forslag**. Fjern avkrysningen **Krever at laget er på stedet** på én post, så du kan løse den uten å gå dit. | Forslaget vises med endrede felt merket **Endret**. **Bruk** endrer bare den posten. |
| 4 | PC | Trykk **Publiser** og bekreft. | Delingssiden viser turkode, lenke og QR-kode. |
| 5 | Mobil | Skann QR-koden. Skriv navnet ditt, løs robotsjekken, kryss av for samtykket og trykk **Bli med på turen**. | Du ser **I dag** og er på et lag. **Kart** sier at rebusen ikke er åpnet ennå. |
| 6 | PC | Åpne turen, gå til **Admin** og trykk **Vis destinasjon**. | Hos deltakeren vises destinasjonen og postene innen noen sekunder, uten ny lasting. |
| 7 | Mobil | Åpne **Kart** og godta posisjonsdeling. Åpne posten uten stedskrav (eller gå til en annen post), trykk **Send bilde** og send et bilde med et kort notat. | Posten venter på godkjenning. En post med stedskrav forblir låst til du er innenfor radiusen. |
| 8 | PC | **Admin → Innsendinger**: trykk **Godkjenn** og vent fem sekunder. | Hos deltakeren får laget poengene på **Ledertavle** innen 5 sekunder. |
| 9 | PC | **Admin → Program**: endre tittelen på en programpost og trykk **Lagre endringer**. | Deltakeren får et banner og ser punktet merket **Endret**. |

### Forslag til tur i Molde

| Felt | Verdi |
|---|---|
| Destinasjon | `Molde` |
| Fra / Til | en fredag og søndagen etter, gjerne denne helgen |
| Deltakere | `12` |
| Lag | `3` |
| Antall poster | `6` |

Beskrivelse:

```
Helgetur i Molde for tolv kolleger fra fredag ettermiddag til søndag formiddag, delt i tre lag som konkurrerer i en byrebus gjennom helgen.

Fredag: Vi kommer til Molde rundt klokka 16 og sjekker inn på et hotell i sentrum. Felles middag med fisk og sjømat klokka 19, og en rolig kveld etterpå.

Lørdag: Frokost på hotellet. Rebusen starter klokka 10 ved kaia i sentrum og går gjennom sentrum, forbi domkirken og rådhuset med rosehagen på taket, og opp mot utsiktspunktet Varden. Lunsj underveis. Ettermiddagen er fri, med forslag om Romsdalsmuseet eller en tur langs sjøen. Middag og premieutdeling klokka 20.

Søndag: Frokost, en kort tur i Reknesparken, og avreise klokka 12.

Rebusen: Seks poster ved kjente steder i Molde, for eksempel kaia, Molde domkirke, rosehagen på rådhustaket, Romsdalsmuseet, Reknesparken og Varden. Hver post skal ha en konkret oppgave knyttet til stedet: finne noe man bare ser der (et årstall, en statue, en plakett), ta et lagbilde med utsikten mot Moldepanoramaet, eller løse en liten gåte om byens historie. Oppgavene skal ha ulik vanskelighetsgrad, og de vanskeligste skal gi flest poeng. Svaret sendes som bilde.

To av postene skal kunne løses uten å være på stedet, for eksempel en gåte om Molde som rosenes by eller et bilde av en rose, så lag som henger etter kan ta inn poeng. De andre fire krever at laget er på stedet.

Velkomstbeskjeden skal være kort og fortelle at rebusen åpner lørdag morgen.
```

Er du et annet sted enn i Molde, bytter du ut byen og stedene med ditt eget sted, eller velger en post uten stedskrav i steg 7.

**Kjent for live:** Hver konto kan lage høyst 10 utkast og be om 30 forslag fra KI. KI-kallene betales av gruppens forhåndsbetalte kreditt hos Anthropic. Feiler genereringen flere ganger på rad, kan kreditten være brukt opp. Bruk da demomodus, og si gjerne fra til gruppen. Gruppens egen, lengre protokoll for live står i [docs/testprotokoller/live-telefon.md](docs/testprotokoller/live-telefon.md).

## 1. Start appen lokalt i demomodus (reserve)

Du trenger [Node.js](https://nodejs.org) 22.12 eller nyere.

```bash
npm install
npm run dev
```

Kjør kommandoene i mappen med `package.json`, og åpne adressen Vite viser, vanligvis <http://localhost:5173>.

Ikke lag en `.env`-fil. Uten Supabase-variablene starter appen i demomodus, og et banner øverst viser **DEMOMODUS**.

Appen er laget for mobil. På PC kan du slå på mobilvisning i nettleserens utviklerverktøy, for eksempel med 390 px bredde.

På en ekte telefon: kjør `npm run dev -- --host`, og åpne adressen Vite viser under «Network» på en telefon i samme Wi-Fi. Demodataene lagres i nettleseren på hver enhet, så telefonen og PC-en deler ikke tur. Posisjonen fra GPS virker bare over https, så bruk posisjonssimulatoren.

## 2. Testprotokoll i demomodus (omtrent hele kjerneflyten)

Du bruker **to faner i samme nettleservindu**: fane A er arrangøren, og fane B er deltakeren. Rollen huskes per fane, mens turen deles mellom fanene.

> Bruk ikke et privat vindu eller en annen nettleser for fane B. De deler ikke lagringen. Lag en **ny, tom fane** og lim inn adressen. Ikke dupliser fane A, for da følger arrangørrollen med.

| # | Fane | Gjør dette | Forventet resultat |
|---|---|---|---|
| 1 | A | Åpne appen og velg **Arrangør**. | **Mine turer** vises med prøveturen. |
| 2 | A | Trykk **Ny tur**. Fyll inn destinasjon `Budapest`, to datoer med tre dager, `9` deltakere, `3` lag og `4` poster. Skriv i beskrivelsen: `En blåtur med rebus, middag og byvandring for hele gjengen.` Trykk **Lag utkast**. | Fremdriften vises, og så åpnes **Utkast**. |
| 3 | A | Se gjennom fanene **Turen, Program, Poster, Lag, Poeng** og **Tema**. Endre navnet på turen, og velg en annen aksentfarge under **Tema**. | Endringene lagres med en gang. |
| 4 | A | Slett navnet på turen, og se på knappen **Publiser**. Skriv så inn navnet igjen. | Uten navn er **Publiser** deaktivert, og feilen vises ved feltet. |
| 5 | A | Trykk **Publiser** og bekreft. | Delingssiden viser turkode, lenke og QR-kode. |
| 6 | A → B | Trykk **Kopier lenke**. Åpne en ny, tom fane, og lim inn lenken. | Velkomstsiden viser turen og «Turkode fra lenken». |
| 7 | B | Velg et navn under **Velg deltaker**. Les samtykket om bilder, kryss av **Jeg har lest dette og samtykker**, og trykk **Gå inn på turen**. | Knappen er deaktivert til boksen er krysset av. Så vises siden **I dag** med fargen du valgte. |
| 8 | B | Trykk **Kart** nederst. | Fire poster vises, og de er låst. |
| 9 | B | Trykk **Gå til post 1** i posisjonssimulatoren. | Post 1 låses opp. |
| 10 | B | Trykk **Send bilde** på post 1. Velg et bilde (JPG, PNG eller WebP), skriv et kort notat, og trykk **Send til godkjenning**. Trykk så **Lukk**. | Kvittering vises, og posten venter på godkjenning. |
| 11 | A | Trykk **Åpne turen**, deretter **Admin** øverst og fanen **Innsendinger**. | Innsendingen vises med bilde og notat. |
| 12 | A | Trykk **Godkjenn**, og vent fem sekunder (du kan angre imens). | Innsendingen er godkjent. |
| 13 | B | Uten å laste siden på nytt: se på post 1, og trykk **Ledertavle**. | Posten er godkjent, og laget har fått poengene. |
| 14 | A | Gå til fanen **Program** i Admin. Trykk **Rediger** på et punkt, endre tittelen, og trykk **Lagre endringer**. | «Lagret. Deltakerne ser endringen nå.» |
| 15 | B | Se øverst på siden, og trykk **Se endringer**. | Banneret «Programmet er oppdatert.» vises, og punktet er merket **Endret**. |
| 16 | B | Trykk **I dag**, deretter **Se bildene**, og del et bilde (maks 450 KB i demo). | Bildet vises i galleriet. |

**Blir en side blank, eller oppdateres ikke den andre fanen:** Last siden på nytt. Rollen og turen beholdes.

**Starte på nytt:** **Tilbakestill demo** i banneret setter turen du står på, tilbake til utgangspunktet. En publisert tur går tilbake til slik den ble publisert.

**Raskere vei:** Vil du bare prøve deltakersiden, velger du **Deltaker** på startsiden. Da kommer du rett inn i den ferdige prøveturen.

**Flere ting å prøve:** I **Utkast** under **Poster**: skriv en instruksjon som `Gjør posten vanskeligere` og trykk **Nytt forslag** (Story 6.1). Forslaget vises med endrede felt merket **Endret**, og **Bruk** endrer bare den posten, mens **Behold gammel** ikke endrer noe. Neste klikk gir et annet forslag. Avvis en innsending med begrunnelse (laget kan sende på nytt). Deaktiver en post under **Rebusposter** (laget beholder poengene). Flytt en deltaker til et annet lag under **Lag**. Se feiltilstanden ved generering ved å legge `?mock=feil` bak adressen på **Ny tur**.

## 3. Kjør testene

```bash
npm test            # enhetstester av reglene, uten nettleser
npm run build       # produksjonsbygg
npm run test:e2e    # nettlesertester i headless Chrome
```

Det finnes også `npm run test:live`, som tester tilgangsregler og lagring mot Supabase. Den hoppes over uten gruppens nøkler, så du trenger den ikke. Ifølge [pull request 51](https://github.com/IBE160-2026/G128-johansen-rena/pull/51) besto 51 av 51 live-tester 3. desember, etter at migrasjonene for grensen på 10 utkast, sanntid og lagplassering var kjørt. Den første kjøringen ga 50 av 51: en endring kom ikke fram i sanntid innen 5 s rett etter migrasjonen. Testen besto alene tre ganger (under 1 s) og i en ny full kjøring. Årsaken er trolig at sanntid ikke hadde fått med seg migrasjonen ennå, men det er ikke bevist.

`npm run test:e2e` krever i tillegg Google Chrome eller Chromium. Finner testen ikke programmet, setter du `CHROME_PATH`. Nettlesertestene er utviklet og kjørt på macOS. Ifølge Stian besto de også hos ham, men operativsystemet er ikke notert, og Linux og Windows er ikke prøvd. Les [e2e/README.md](e2e/README.md) for hva de dekker.

14. desember 2026 besto 1097 av 1097 enhetstester og 84 av 84 nettlesertester i en ny klon av repoet fra GitHub (commit `3381984`) på en av gruppens maskiner (macOS, Node 26.12, npm 11.20), og bygget gikk gjennom. `npm install` kan skrive et varsel om «install-scripts». Det hadde ingen betydning for testene. Nettlesertestene kan feile av og til uten at appen har en feil. Se «Kjente forbehold» i [e2e/README.md](e2e/README.md). Bygget varsler om én JavaScript-fil over 500 kB.

**Automatiske kontroller av utkast fra KI.** `validateTrip` i [src/lib/validate.js](src/lib/validate.js) avviser blant annet utkast der påkrevde felt mangler, en post ligger utenfor turens område, en programpost ligger utenfor perioden, en dag mangler program, eller antall lag og poster ikke stemmer med bestillingen. Se [tests/validate.test.js](tests/validate.test.js) og [tests/mockAgent.test.js](tests/mockAgent.test.js). I live-modus kjører KI-funksjonen den samme kontrollen og ber om ett nytt forsøk med feilene hvis utkastet avvises. Se [aiDraft.js](src/lib/aiDraft.js), [funksjonen generate-trip](supabase/functions/generate-trip/index.ts) og [tests/aiDraft.test.js](tests/aiDraft.test.js). Kontrollene er også brukt på svar fra Claude: en stor bestilling 3. desember (gyldig på første forsøk) og turene i testen med personer 14. desember. Andelen som lykkes på første forsøk og etter nytt forsøk (SM-2), er ikke talt opp fra loggen.

**Opplåsing uten å gå ut i felt** testes med posisjonssimulatoren og med faste koordinater i enhetstestene. **Felttest med ekte GPS** ble gjort i live på iPhone 9. desember etter [protokollen](docs/testprotokoller/felttest-gps.md): fire geolåste poster låste opp innenfor sonen, ingen åpnet seg utenfor radius, og ingen trengte margin for GPS-feil. Antall forsøk ble ikke notert ([SM-4](docs/maalinger/suksesskriterier-2026-12-03.md)).

## 4. Hva som er laget

| Område | Status |
|---|---|
| Demomodus, prøvetur, rollevalg, program og kart (Epic 1) | Ferdig i demo |
| Beskrive tur, utkast fra mock-KI, redigering, tema og publisering (Story 2.2, 2.3, 2.5–2.7) | Ferdig i demo |
| Geolåste poster, simulator, bilde som svar, godkjenning og poeng (Story 3.2–3.6) | Ferdig i demo |
| Lag, ledertavle, oppdatering mellom faner og bildegalleri (Epic 4) | Ferdig i demo |
| Personvern for bilder: samtykke når man blir med, og sletting 30 dager etter turen (arbeidsmøtet 3. desember) | Ferdig i demo og live. I live sletter Edge Function `purge-media` bildene hver natt kl. 03:00 UTC (Cron i Supabase), og live-testen `purge.live.js` består (README, «Personvern for bilder») |
| Endre, legge til og deaktivere under turen, med varsel til deltakerne (Epic 5) | Ferdig i demo |
| Innlogging for arrangør med magisk lenke og tilgangsregler (Story 2.1) | Laget for live-modus og testet mot Supabase. `done` |
| Utkast fra språkmodell gjennom en Supabase-funksjon (Story 2.4) | Ferdig i live. Det ekte kallet til Claude er prøvd 3. desember, også med en stor bestilling (12 poster, klart etter 23 s). Hver konto kan lage høyst 10 utkast |
| Redigering av utkast i databasen (Story 2.5, live) | Laget for live-modus |
| Grense på 10 KI-utkast per bruker (live) | Laget, kjørt i Supabase og testet med live-testene 3. desember |
| Publisering med turkode i live-modus (Story 2.7, live) | Laget for live-modus. En publisert tur kan ikke avpubliseres eller slettes |
| Bli med med turkode og navn (Story 3.1) | Bygget: koden skrives om til store bokstaver, feil vises på norsk, og en ny deltaker havner på laget med færrest medlemmer. Testet med fakeklient, på en lokal Postgres (`scripts/test-migrasjoner.mjs`), med live-testen `join.live.js` mot Supabase 3. desember og for hånd i live 9. desember. `done`. Feil kode og en tur som ikke er publisert gir samme melding, etter beslutning 3. desember |
| Nytt forslag fra KI for én post i Utkast (Story 6.1) | Ferdig i demo (mock-KI med faste forslag, prøv det i fanen Poster i Utkast). I live lager Claude forslaget gjennom Edge Function `regenerate-part`, med en egen grense på 30 forslag per bruker. Den er lagt ut og prøvd for hånd med ekte KI 14. desember. Forslag for dager, programposter og publiserte turer (6.2 og 6.3) er utsatt |
| Ytelse og tilgjengelighet (Story 7.2) | Målt med Lighthouse 3. desember: LCP på I dag 1,7 s (kravet er under 3 s), tilgjengelighet 1,0 på alle sider (Kart etter retting). Bare tastatur og mikroteksten er testet automatisk. Ikke prøvd med skjermleser: gruppen valgte 14. desember å ikke gjøre den gjennomgangen. Se [docs/maalinger/](docs/maalinger/ytelse-og-tilgjengelighet-2026-12-03.md) |
| Funn fra live-testen i Oslo 9. desember (PR 81 og 82) | Ferdig i demo og live: kontovindu før utlogging, unike deltakernavn per tur og «Fjern» i Admin, legge til og fjerne poster og programposter i Utkast, «Del turen (QR-kode)» i Admin, bildebevis i stort format og under Laget. Funn 3 (tydeligere adminpanel) er utsatt |
| Måling, deploy og sluttkontroll (Epic 7) | Appen er lagt ut på Vercel (7.4), tilgjengelighet og ytelse er kontrollert (7.2), og suksesskriteriene er målt (7.3, se [målingen](docs/maalinger/suksesskriterier-2026-12-03.md)). Story 7.1 (gruppen kjører protokollen for hånd) er droppet, fordi nettlesertestene går gjennom kjerneflyten i demo. [Retrospektiv](implementation-artifacts/epic-7-retro-2026-12-14.md) |

«Ferdig i demo» betyr testet i nettleseren uten database. For live-delene oppgir pull requestene fra 29. november og 2. desember at live-testene besto (32 av 32 sist), og at innlogging, ny tur og redigering er prøvd for hånd i nettleseren. 3. desember kjørte Stian migrasjonene for grensen, sanntid og lagplassering (`202612030001`–`003`) og slo på anonym innlogging, og alle 51 live-tester besto. De prøver å bli med, lagplassering, sanntid, innsendinger, godkjenning, poeng og bilder mot databasen. Publisering, delingssiden og å bli med er prøvd for hånd i live på iPhone i Oslo-testen 9. desember. De fire live-delene (2.1, 2.4, 2.5 og 2.7 i live) har egne spesifikasjoner med reviewlogg: [2.1](implementation-artifacts/spec-2-1-arrangoren-logger-inn-med-magisk-lenke.md), [2.4](implementation-artifacts/spec-2-4-utkast-genereres-med-claude-i-edge-function.md), [2.5](implementation-artifacts/spec-2-5-live-redigering-av-utkast.md) og [2.7](implementation-artifacts/spec-2-7-live-publisering.md). Oppsettet står i [README](README.md) og [docs/app-oppsett.md](docs/app-oppsett.md).

Fullstendig status: [sprint-status.yaml](implementation-artifacts/sprint-status.yaml).

### Kjente begrensninger

- Lenken og QR-koden til en publisert tur virker bare i nettleseren den ble publisert i.
- Demolagringen har begrenset plass. Mange bilder kan fylle den.
- Publiserte demoturer kan ikke slettes.
- I live-modus kan hver konto be om høyst 10 utkast. Alle kan lage en konto med e-postadressen sin, og innloggingen krever robotsjekk. Claude-nøkkelen ligger i et eget workspace hos Anthropic med 20 dollar forhåndsbetalt kreditt uten automatisk påfylling, så kostnaden kan ikke bli høyere enn det. Brukes kreditten opp, lager Claude ingen utkast før gruppen fyller på.
- Det er ikke avklart om en anonym deltaker kan legge til en e-postadresse (`updateUser`) og dermed bli arrangør. Med åpen registrering gir det ikke mer enn en vanlig konto, så det betyr lite nå ([deferred-work.md](implementation-artifacts/deferred-work.md)).
- I live-modus kan en publisert tur verken avpubliseres eller slettes av arrangøren. En administrator sletter den med dokumentert SQL ([docs/slette-publisert-tur.md](docs/slette-publisert-tur.md)).
- Slettinger (en programpost, et bilde eller en fjernet deltaker) kommer ikke fram i sanntid, se README.
- I live-modus overskriver to enheter hverandre ved samtidig redigering. Siste lagring vinner.
- Gruppen har ikke tilgang til en Android-telefon. [EXPERIENCE.md](planning-artifacts/ux-designs/ux-G128-johansen-rena-2026-10-28/EXPERIENCE.md) sier at appen skal støtte siste versjon av Safari på iOS og Chrome på Android. Testene på telefon ([live på telefoner](docs/testprotokoller/live-telefon.md) og [felttest med GPS](docs/testprotokoller/felttest-gps.md)) gjøres derfor med iPhone (Safari) og PC (Chrome), og Chrome på Android er ikke prøvd på en fysisk telefon. Chrome på PC og Chrome på Android bruker samme nettlesermotor, så risikoen ligger mest i det som er særegent for en Android-telefon: tillatelse til posisjon og GPS-nøyaktighet, kamera og bildeopplasting, og robotsjekken.
- På kartet kan noen av postene i prøveturen ligge delvis oppå hverandre.
- Bildene slettes 30 dager etter turen. I demo skjer det når turen lastes, og i live gjør `purge-media` det hver natt. Samtykket lagres ikke.
- Suksesskriteriene i PRD er målt i demo, i testen med tre personer og i felttesten med GPS ([oversikt](docs/maalinger/suksesskriterier-2026-12-03.md)). SM-1 (omtrent 6 min), NFR9, SM-3, SM-7 og SM-8 er oppfylt, og SM-5 er oppfylt regnet fra lagret godkjenning. SM-4 er oppfylt i testene, og felttesten ga ingen feil, men antall forsøk ble ikke notert. SM-6 ble 60 % (3 av 5 poster), akkurat på grensen og ikke over kravet. For SM-2 med ekte KI er loggen ikke talt opp.
- På kartet ligger to postmarkører delvis oppå hverandre, så Lighthouse gir Kart 0,96 for trykkflater.

Utsatt arbeid med begrunnelser står i [deferred-work.md](implementation-artifacts/deferred-work.md).

## 5. Hvor du finner grunnlaget for vurderingen

Inndelingen følger kriteriene for del 1, slik de står i [faglærers tilbakemelding på product brief](Leveranser/tilbakemelding-product-brief.md).

### Prosess og KI-styring

Utviklingen følger BMAD-metoden, med Claude Code til implementering.

| Steg | Her finner du det |
|---|---|
| Product brief (gjeldende) | [Leveranser/product-brief.md](Leveranser/product-brief.md) |
| PRD | [planning-artifacts/prds/](planning-artifacts/prds/) |
| UX: utseende og oppførsel | [planning-artifacts/ux-designs/](planning-artifacts/ux-designs/) |
| Arkitektur | [planning-artifacts/architecture/](planning-artifacts/architecture/) |
| Epics og stories | [planning-artifacts/epics.md](planning-artifacts/epics.md) |
| Spesifikasjon per story, med funn fra review | [implementation-artifacts/](implementation-artifacts/) (`spec-*.md`) |
| Retrospektiv | [Epic 2](implementation-artifacts/epic-2-retro-2026-12-03.md), [Epic 3](implementation-artifacts/epic-3-retro-2026-12-03.md), [Epic 4](implementation-artifacts/epic-4-retro-2026-11-26.md), [Epic 5](implementation-artifacts/epic-5-retro-2026-11-26.md) og [Epic 7](implementation-artifacts/epic-7-retro-2026-12-14.md). Epic 1 og 6 har ingen |
| Logger fra arbeidsøktene med KI | [.logs/](.logs/) (én mappe per gruppemedlem) |
| Uavhengig kvalitetssikring av planene | [OpenAI_QA/](OpenAI_QA/) og [oppfølgingen](planning-artifacts/qa-oppfolging-2026-10-28.md) |
| Regler for KI-agentene | [AGENTS.md](AGENTS.md) og [CLAUDE.md](CLAUDE.md) |
| Pull requester | [Lukkede pull requester på GitHub](https://github.com/IBE160-2026/G128-johansen-rena/pulls?q=is%3Apr+is%3Aclosed) |

Slik styres en story: Spesifikasjonen skrives og godkjennes av et gruppemedlem før koden lages. Etterpå går KI-reviewere gjennom endringen, og funnene vurderes og føres i spesifikasjonens reviewlogg. Ikke alt har fulgt dette: Story 4.1 har ingen dokumentert review, og noen senere feilrettinger er laget uten. Sikkerhetsendringer i databasen skal leses av et annet gruppemedlem før de kjøres («Slik jobber vi med en story» i [TODO.md](TODO.md)). Migrasjonene fra 29. november er lest av Kevin, og de fra 2. desember av Stian og gjennomgått med KI-støtte av Kevin. De tre migrasjonene fra 3. desember (grensen, sanntid og lagplassering) er skrevet av Kevin med KI-støtte og lest av Stian før de ble kjørt. De to fra 9. desember (unike deltakernavn og grensen for forslag i Story 6.1) er skrevet av Stian med KI-støtte og lest og kjørt av Stian selv. Her ble regelen ikke fulgt: Kevin leste migrasjonen for 6.1 først i gjennomgangen av pull request 83, etter at den var kjørt. Gjennomgangene av Stians pull requester ligger i sesjonslogger i [.logs/kevin-rena/](.logs/kevin-rena/).

**Et eksempel du kan følge fra krav til kode** er at poengene skal oppdateres hos deltakerne innen fem sekunder:

1. Kravet: FR9 i [epics.md](planning-artifacts/epics.md), og FR-9 og SM-5 i PRD.
2. Storyen: [spesifikasjonen for 4.3](implementation-artifacts/spec-4-3-ledertavlen-oppdateres-i-sanntid.md), med reviewlogg.
3. Koden: [pull request 17](https://github.com/IBE160-2026/G128-johansen-rena/pull/17), [signal.js](src/lib/signal.js) og [TripContext.jsx](src/context/TripContext.jsx).
4. Testene: [tests/signal.test.js](tests/signal.test.js) og [e2e/endringer.e2e.js](e2e/endringer.e2e.js).
5. Feil funnet etterpå: Verken review eller retrospektivet oppdaget først at en fane kunne skrive eldre data over nyere. Nettlesertestene avdekket det. Senere viste en gjennomkjøring av testprotokollen at signalet også kunne komme før de nye dataene var synlige. Den første feilen ble rettet i [pull request 30](https://github.com/IBE160-2026/G128-johansen-rena/pull/30), og begge er dokumentert (funn 4-J og 4-K) i [retrospektivet](implementation-artifacts/epic-4-retro-2026-11-26.md).

I live-modus sjekker `tests/live/join.live.js` og `tests/live/submissions.live.js` at en endring og en godkjenning når deltakeren innen 5 sekunder. Begge besto mot Supabase 3. desember. Tiden er ikke målt med flere kjøringer slik som i demo.

### Funksjonalitet og omfang

Se testprotokollen i del 2 og tabellen i del 4. Omfanget er delt i trinn etter faglærers råd, og den regelbaserte valideringen har erstattet en egen QA-agent i første versjon.

### Kvalitetssikring og testing

Se del 3, [tests/](tests/), [e2e/](e2e/), reviewloggene i spesifikasjonene og retrospektivene.

### Design og brukeropplevelse

[DESIGN.md og EXPERIENCE.md](planning-artifacts/ux-designs/) beskriver utseende, flyter og tilstander. [e2e/utseende.e2e.js](e2e/utseende.e2e.js) måler på 390 px at trykkflatene er minst 48 px, at sidene ikke kan rulles sidelengs, at overskriftene ikke hopper over nivåer og at hver side har ett hovedområde. Lighthouse-målinger av ytelse og tilgjengelighet 3. desember står i [docs/maalinger/](docs/maalinger/ytelse-og-tilgjengelighet-2026-12-03.md). De automatiske kontrollene finner bare en del av feilene, og gruppen valgte å ikke gjøre en gjennomgang med skjermleser. [e2e/tastatur.e2e.js](e2e/tastatur.e2e.js) prøver bare tastatur (Tab, fokusmarkering, vinduer og Escape), og [e2e/tekst.e2e.js](e2e/tekst.e2e.js) leter etter tekniske ord og for mange utropstegn i mikroteksten.

### Kodekvalitet og arkitektur

Start med [løsningsbeskrivelsen](planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/LOSNINGSBESKRIVELSE.md). De bindende reglene står i [ARCHITECTURE-SPINE.md](planning-artifacts/architecture/architecture-G128-johansen-rena-2026-10-28/ARCHITECTURE-SPINE.md).

| Mappe | Innhold |
|---|---|
| `src/lib/` | Regler og logikk. De fleste filene er rene og testes uten nettleser |
| `src/context/` | Felles tilstand og handlinger |
| `src/pages/` og `src/components/` | Skjermbildene |
| `src/seed/` | Prøveturen |
| `supabase/` | Databasemigrasjoner, KI-funksjonen (`functions/`) og lokal seed for live-modus |
| `tests/` og `e2e/` | Enhetstester og nettlesertester |

### README og kjørbarhet

Del 1 til 3 i dette dokumentet. Oppsett av Supabase står i [docs/app-oppsett.md](docs/app-oppsett.md).

### Ryddighet i repoet

Hemmeligheter skal ligge i `.env` eller `.env.local`, som ikke sjekkes inn (`.gitignore`). [.env.example](.env.example) viser hvilke variabler som finnes. Mappene i roten:

| Mappe | Innhold |
|---|---|
| `Leveranser/` | Prosjektforslaget (`prosjektforslag.md`) og den gjeldende product brief, med faglærers tilbakemelding |
| `planning-artifacts/` | Planene: PRD, UX, arkitektur, epics og stories. `briefs/` har en arbeidskopi av briefen |
| `implementation-artifacts/` | Arbeid underveis: spesifikasjoner per story, sprint-status, retrospektiver og utsatt arbeid |
| `docs/` | Oppsett, målinger (`maalinger/`), testprotokoller (`testprotokoller/`), notater mellom gruppemedlemmene (`notater/`) og kursbeskrivelsen |
| `OpenAI_QA/` | Den uavhengige kvalitetssikringen av planene, med oppdraget (`oppdrag.md`) |
| `.logs/` | Sesjonslogger fra arbeidet med KI, én mappe per gruppemedlem |
| `src/`, `supabase/`, `tests/`, `e2e/` og `scripts/` | Koden og testene |
| `_bmad/` og `.claude/` | BMAD-metoden og skillene KI-agentene bruker |
