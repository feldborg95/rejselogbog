# 🌍 Rejselogbog

Din personlige, digitale rejselogbog: opret en profil, sæt pins på et verdenskort over de steder, du har været, skriv noter og gem billederne fra hver tur.

**Funktioner**

- Profil med login (e-mail + adgangskode), glemt adgangskode og visningsnavn
- Interaktivt verdenskort (Leaflet + OpenStreetMap) med en pin pr. sted
- Tilføj steder ved at søge (by, sted, land) eller ved at klikke direkte på kortet
- Datoer, land med flag, og noter pr. sted
- Upload af billeder (træk-og-slip eller vælg fra mobilen). Billederne bliver automatisk roteret og komprimeret, og iPhone-billeder i HEIC konverteres
- Galleri med fuldskærmsvisning, swipe og piletaster, billedtekster og sletning
- **Rejser**: saml flere steder til én rejse (fx "Interrail 2023"). Ruten tegnes som en stiplet linje på kortet med km mellem stoppene
- **Ønskeliste**: lilla pins for steder, du drømmer om. Med "Jeg har været her!" flyttes de over til dine besøgte steder
- **Tidslinje**: alle dine rejser år for år med billeder, så den fungerer som en rejsedagbog
- **Stjerner og mærker** (strand, storby, vandring, mad …). Kortet kan filtreres efter dem
- **Importér billeder**: vælg mange feriebilleder på én gang. Appen læser GPS og dato fra billederne, grupperer dem pr. sted, finder stednavne og lægger dem på eksisterende eller nye steder med datoer udfyldt. Billederne gemmes uden GPS-data
- **Importér din Google Maps-historik**: Timeline.json fra telefonen (Android/iPhone) eller Google Takeout. Appen finder dit hjem, dine rejser og stederne undervejs – filen læses kun på din enhed
- **Datoforslag**: uploader du billeder til et sted uden datoer, foreslår appen datoerne ud fra, hvornår billederne er taget
- **App på telefonen**: kan installeres på hjemmeskærmen (Profil → App) og virker også uden net
- **Profil og indstillinger**: emoji-profilbillede, hjemland, tema, korttype, billedkvalitet og privatlivsvalg (fx slå automatiske stednavne-opslag fra)
- **Dine data er dine**: gendan fra backup (uden dubletter), download alt (data som JSON, CSV og GeoJSON + alle billeder) som ZIP, og slet din konto permanent med ét klik. Ingen sporing, ingen reklamer – se `/privatliv`
- **Planlagte rejser**: giv et ønske en dato, så kommer der en nedtælling ("Om 17 dage") på kortet og en tjekliste til pakning og forberedelse. Når datoen er passeret, flyttes stedet automatisk til dine besøgte steder
- **Del en rejse**: lav et hemmeligt link til én rejse, så familie og venner kan se kort, billeder, dagbog og rejsefilm uden at logge ind. Noter og dagbog kan holdes ude, og linket kan slettes når som helst. Delte sider vises ikke i søgemaskiner
- **Fuldt offline**: tilføj steder, billeder og dagbog uden net – det gemmes på enheden og sendes automatisk, når du er online igen
- **Dagbog pr. dag**: skriv et par linjer om hver dag på et sted – dagens billeder vises ved siden af. Rejsen samler det hele "dag for dag", og dagbogen ses også på tidslinjen og i søgningen
- **Rejsefilm**: en flot fuldskærmsfilm af en rejse eller et helt år – kortet flyver fra stop til stop, billederne glider langsomt ind, og dagbogen fortæller undervejs
- **Rejsekalender**: dine rejsedage farvet ind år for år, længste tur, travleste måned og hvornår på året du rejser
- **Hvor nu?**: forslag til næste rejse ud fra milepæle, lande du mangler i en region, ønsker tæt på steder du kender og nye verdensdele – beregnet på din enhed
- **Afspil dine rejser**: tryk ▶ på kortet, og se dine steder dukke op ét for ét i den rækkefølge, du har rejst – med rejsespor, dato og tællere for lande, steder og km. Spol med skyderen og vælg hastighed
- **Billedpins og flyruter**: steder med billeder vises med forsidebilledet som pin (kan slås fra), og rejseruter tegnes som buer med prikker, der bevæger sig i rejsens retning
- **Klik på et land** (når du har zoomet ud): se dine steder, billeder, nætter og første/seneste besøg i landet – og sæt en ny pin derfra
- **Klynger af pins**, når mange steder ligger tæt, og **selvvalgt forsidebillede og rækkefølge** for billeder (Arrangér billeder)
- **Farvede lande**: de lande, du har besøgt, farves på kortet (ønsker stiplet lilla), og du ser hvor mange % af verden du har set
- **Mørk tilstand** (følger enheden eller vælges manuelt, med et rigtigt mørkt kort) og **satellitkort**, som du skifter til direkte på kortet
- **Dit rejseår**: et flot årsoverblik (`/rejsear`) med lande, km, nye lande, måned for måned og højdepunkter – og et billede, du kan gemme eller dele
- **Statistik**: lande, % af verden, verdensdele, km rejst, længste tur, flest besøgte land, yderpunkter, favoritter og "dengang for et år siden"
- **Milepæle**: 29 små præstationer (første pin, 10 lande, over polarcirklen, jorden rundt i km, hele Norden …) med fremskridt og datoen, du nåede dem. Nye milepæle fejres med konfetti
- **Søg i alt** (Ctrl/⌘+K eller `/`): find steder, rejser, noter, billedtekster og sider på én gang. Søgningen ignorerer accenter, så "malmo" finder "Malmö", og virker også uden net
- **Dansk og engelsk**: sproget følger browseren og kan skiftes på forsiden eller under Profil → Udseende
- Billederne er private: kun du kan se dine egne, sikret med Row Level Security i databasen

**Teknik:** React + TypeScript + Vite på frontend, [Supabase](https://supabase.com) til login, database og billedlager (gratis plan rækker langt), og hosting på [Vercel](https://vercel.com).

---

## 1. Opsæt Supabase (ca. 5 min)

1. Opret en gratis konto på [supabase.com](https://supabase.com), og lav et **New project** (vælg fx regionen *Frankfurt* eller *Stockholm*).
2. Gå til **SQL Editor → New query**, indsæt hele indholdet af [`supabase/schema.sql`](supabase/schema.sql), og tryk **Run**.
   Det opretter tabellerne, sikkerhedsreglerne og billedlageret (`photos`-bucket).
3. Gå til **Project Settings → API** og kopiér:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / public key** → `VITE_SUPABASE_ANON_KEY`

   (Anon-nøglen må gerne ligge i frontend. Sikkerheden ligger i databasens regler. Brug **aldrig** `service_role`-nøglen her.)

## 2. Kør lokalt

Kræver Node 20 eller nyere.

```bash
npm install
```

```bash
cp .env.example .env
```

Udfyld de to værdier i `.env`, og start så:

```bash
npm run dev
```

Åbn http://localhost:5173.

## 3. Læg den på Vercel

1. Push koden til GitHub (det er allerede gjort, hvis du læser det her på GitHub).
2. På [vercel.com/new](https://vercel.com/new): **Import** repositoriet `rejselogbog`. Vercel finder selv ud af, at det er Vite.
3. Under **Environment Variables** tilføjer du `VITE_SUPABASE_URL` og `VITE_SUPABASE_ANON_KEY` med værdierne fra trin 1.
4. Tryk **Deploy**.
5. Tilbage i Supabase: **Authentication → URL Configuration**
   - **Site URL**: din Vercel-adresse, fx `https://rejselogbog.vercel.app`
   - **Redirect URLs**: tilføj den samme adresse (og `http://localhost:5173` til lokal udvikling)

   Det sørger for, at links i bekræftelses- og "glemt adgangskode"-mails peger på din app.

> **Tip:** Vil du kunne logge ind med det samme uden at bekræfte e-mailen først, kan du slå
> **Authentication → Sign In / Providers → Email → Confirm email** fra i Supabase.

## Hastighed

- **Miniaturer:** hvert billede gemmes også i en lille udgave (`*.thumb.jpg`, ~40 KB), som gallerier, kort og tidslinje bruger. Billeder uploadet før miniaturerne fandtes, vises i fuld størrelse, indtil du trykker *Profil → Billeder → Lav miniaturer til ældre billeder*.
- **Kodeopdeling:** hver side hentes først, når den åbnes, og biblioteker (React, Supabase, Leaflet) ligger i egne filer, som browseren kan genbruge fra sin cache.
- **Skrifttypen** (Inter) ligger i appen selv, så der ikke hentes noget fra Google.

## Stabilitet og sikkerhed

- **Databasen holdes vågen:** Supabase sætter gratis projekter på pause efter en uge uden aktivitet. Opgaven [`.github/workflows/keepalive.yml`](.github/workflows/keepalive.yml) kalder hver 3. dag en harmløs funktion (`public.ping`, læser ingen data) og tjekker, at hjemmesiden svarer. Fejler den, sender GitHub dig en mail. Den kræver, at du under *Settings → Secrets and variables → Actions* opretter:
  - **Secrets:** `SUPABASE_URL` og `SUPABASE_ANON_KEY` (samme værdier som `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` i Vercel)
  - **Variables:** `SITE_URL`, fx `https://rejselogbog.vercel.app` (valgfri)
  
  Kør den første gang med det samme under *Actions → Hold databasen vågen → Run workflow*.
- **Databasen vågner:** svarer databasen ikke (fx lige efter en pause), prøver appen selv igen i op til ca. 20 sekunder og viser "Databasen vågner op – et øjeblik…". Svarer den slet ikke, vises en dansk forklaring med en "Prøv igen"-knap.
- **Påmindelse om backup:** Supabases gratis plan har ingen backup, du selv kan hente. Appen minder dig om at hente dine data, når det er mere end 30 dage siden sidst.
- **Sikkerheds-headers** ([`vercel.json`](vercel.json)): en Content Security Policy tillader kun scripts fra siden selv (ingen inline-scripts eller fremmede domæner) og kun forbindelser til Supabase, OpenStreetMap, CARTO og Esri. Siden kan ikke lægges ind i en anden side (`frame-ancestors 'none'`), åbnes altid over HTTPS (HSTS), og delte links sendes aldrig videre i `Referer`. `'unsafe-eval'` er nødvendig, fordi HEIC-konverteren til iPhone-billeder bygger funktioner med `new Function`. De samme headers bruges af testserveren, så browsertestene fanger det, hvis reglen kommer til at blokere noget.

## Opdatering af databasen

Når appen får nye funktioner, kan det kræve ændringer i databasen. Kør så hele [`supabase/schema.sql`](supabase/schema.sql)
igen i SQL Editor. Filen kan køres flere gange, og dine data bliver ikke rørt.

## Tests

Der er tre slags tests, og de kører automatisk på GitHub ved hver ændring (se fanen **Actions**):

| Kommando | Hvad testes | Kræver |
| --- | --- | --- |
| `npm run test:unit` | Beregninger: afstande, gruppering af billeder, minder, rejseår, datoer | Intet |
| `npm run test:db` | Sikkerhed (kan man se andres data?), appens forespørgsler, eksport og sletning af konto – mod en rigtig database | Lokal Supabase |
| `npm run test:e2e` | Hele brugerrejsen i en rigtig browser (opret profil, pins, billeder, rejser, tidslinje, rejseår, eksport, slet konto), offline-visning og tilgængelighed (axe, WCAG 2.1 AA) i lys og mørk tilstand | Lokal Supabase |

Den lokale Supabase kører i Docker og startes med:

```bash
npm run db:start
```

Den stoppes igen med `npm run db:stop`. Testene opretter og sletter selv deres testbrugere.

## Projektstruktur

```
src/
  components/   Layout, Modal, WorldMap, PlaceSearch, PlaceForm, PhotoUploader, PhotoGallery
  pages/        MapPage, PlacePage, TripsPage/TripPage, TimelinePage, StatsPage, ProfilePage, AuthPage
  lib/          api.ts (Supabase-kald), geocode.ts (stedsøgning), image.ts (komprimering), travel.ts (afstande, minder), auth.tsx
supabase/
  schema.sql    Database, sikkerhedsregler og billedlager
vercel.json     SPA-routing, så fx /sted/123 virker ved genindlæsning
```

## Kommandoer

| Kommando            | Hvad den gør                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Udviklingsserver med hot reload     |
| `npm run build`     | Typecheck og produktionsbuild i `dist/` |
| `npm run preview`   | Kør produktionsbuildet lokalt       |

## Tredjepartstjenester

- Kortfliser: © OpenStreetMap-bidragydere (gratis, ingen API-nøgle, til let/personlig brug)
- Mørkt kort: © OpenStreetMap-bidragydere © CARTO (Dark Matter, gratis til personlig brug)
- Satellitbilleder: © Esri, Maxar, Earthstar Geographics (Esri World Imagery)
- Landegrænser: Natural Earth (public domain), forenklet med `scripts/slim-countries.cjs` til `public/countries.json`
- Stedsøgning: OpenStreetMap Nominatim (max ca. 1 søgning i sekundet, hvilket appen overholder)
