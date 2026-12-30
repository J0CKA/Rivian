# EV punjači u Srbiji

Web aplikacija prikazuje punjače za električna vozila u Srbiji na interaktivnoj Leaflet mapi. Podaci se preuzimaju sa [Open Charge Map](https://openchargemap.org), periodično čuvaju u DynamoDB-u, a frontend se objavljuje u S3.

## Arhitektura

- **AWS Lambda `syncChargers`** – na svakih 5 minuta preuzima podatke sa Open Charge Map-a i upisuje ih u DynamoDB.
- **Amazon DynamoDB** – čuva punjače; GSI `TownIndex` omogućava pretragu po normalizovanom gradu.
- **AWS Lambda `getChargers` + API Gateway** – vraća sve punjače, punjače po gradu ili punjače u zadatom radijusu; filtriranje i računanje udaljenosti obavlja backend.
- **Amazon S3 static website** – poslužuje HTML, CSS i JavaScript aplikacije.
- **Serverless Framework + MiniStack** – infrastruktura se lokalno postavlja bez pravog AWS naloga.

## Funkcionalnosti

### Obavezni zahtevi
- Periodično preuzimanje i čuvanje podataka sa Open Charge Map-a.
- Pretraga po gradu koja ignoriše velika/mala slova, višak razmaka i razliku između latinice i ćirilice.
- Markeri na mapi i popup sa nazivom, adresom, gradom, poštanskim brojem, brojem priključaka, statusom verifikacije i ID-jem.
- Nedostajuće vrednosti se prikazuju kao „Nije dostupno“.
- Prikaz broja rezultata i link ka izvoru podataka.

### Dodatne funkcionalnosti
- **Boja markera i legenda:** boja razlikuje verifikovane, neverifikovane i punjače sa nepoznatim statusom.
- **Punjači u blizini:** klik na mapu ili korišćenje geolokacije, izbor radijusa 10/20/30/50 km, krug na mapi i lista sortirana po udaljenosti. Backend računa udaljenosti.
- **Cela Srbija:** prikaz svih zapisa iz DynamoDB-a.
- **Filter broja priključaka:** prikaz punjača sa najmanje izabranim brojem priključaka.
- **Bolji grad:** ako OCM ne navede grad, koristi se poštanski broj za Beograd ili najbliži od definisanih većih gradova prema koordinatama.

## Zahtevi

- Docker sa `docker compose` v2.
- Chrome ili Firefox.
- Besplatan API ključ za Open Charge Map.

Node.js, npm, Python i AWS nalog nisu potrebni za redovno pokretanje; Node komande se izvršavaju kroz pomoćne skripte u `bin/`.

## Najjednostavnije pokretanje (Linux)

1. Instalirajte i pokrenite Docker Desktop/Docker Engine sa Docker Compose v2.
2. Napravite `.env` iz šablona i unesite svoj Open Charge Map ključ:

   ```bash
   cp .env.example .env
   ```

   U `.env` postavite `OCM_API_KEY=vas_kljuc`. Ne šaljite `.env` na GitHub.
3. Iz korena projekta pokrenite jednu skriptu:

   ```bash
   ./start.sh
   ```

Skripta automatski proverava `.env`, pokreće MiniStack i StackDeck, instalira zavisnosti, postavlja infrastrukturu, pokreće prvo sinhronizovanje podataka i objavljuje web stranicu u S3. Na kraju ispisuje URL aplikacije. Nakon raspakivanja ZIP-a skripta sama podešava izvršne dozvole za pomoćne `bin/` fajlove.

Za zaustavljanje lokalnog okruženja pokrenite `./stop.sh`. Napomena: `docker compose down` zaustavlja MiniStack; pošto je lokalno stanje u memoriji, nakon novog pokretanja ponovo pokrenite `./start.sh` da se resursi i podaci ponovo postave.

## Ručno pokretanje (alternativa)

1. Otvorite terminal u direktorijumu projekta.
2. Pokrenite MiniStack i StackDeck:

   ```bash
   docker compose up -d
   ```

3. Aktivirajte izvršne dozvole za pomoćne skripte (potrebno nakon raspakivanja ZIP arhive):

   ```bash
   chmod +x bin/npm bin/node bin/npx bin/sls bin/_run
   ```

4. Instalirajte zavisnosti:

   ```bash
   ./bin/npm install
   ```

5. Napravite API ključ na [Open Charge Map](https://openchargemap.org), pa napravite lokalni `.env`:

   ```bash
   cp .env.example .env
   ```

   U `.env` upišite svoj ključ u promenljivu `OCM_API_KEY`. **`.env` se ne sme slati na GitHub niti deliti.** Svaki član para koristi svoj ključ.

6. Postavite infrastrukturu:

   ```bash
   ./bin/npm run deploy
   ```

7. Prvo sinhronizovanje podataka pokrenite ručno (nije potrebno čekati prvi petominutni termin):

   ```bash
   ./bin/npm run invoke -- syncChargers
   ```

8. Postavite web stranicu u S3:

   ```bash
   ./bin/npm run upload
   ```

9. Otvorite URL koji je ispisala komanda `upload`. Taj URL sadrži API adresu za trenutno pokrenuti MiniStack.

## Provera API-ja

Pronađite API adresu:

```bash
./bin/npm run url
```

Zatim zamenite `API_URL` stvarnom adresom:

```bash
curl -s "API_URL?all=true"
curl -s "API_URL?town=Beograd"
curl -s "API_URL?town=Београд"
curl -s "API_URL?lat=44.8176&lon=20.4633&radius=20"
```

API podržava i `minPoints`, na primer `?all=true&minPoints=4`.

## Korisne komande

| Komanda | Namena |
|---|---|
| `docker compose up -d` | Pokretanje MiniStack-a i StackDeck-a |
| `docker compose down` | Zaustavljanje okruženja |
| `./bin/npm install` | Instalacija zavisnosti |
| `./bin/npm run deploy` | Postavljanje infrastrukture |
| `./bin/npm run invoke -- syncChargers` | Ručno osvežavanje podataka |
| `./bin/npm run logs -- syncChargers` | Logovi sinhronizacije |
| `./bin/npm run logs -- getChargers` | Logovi API funkcije |
| `./bin/npm run url` | API adresa |
| `./bin/npm run upload` | Postavljanje stranice u S3 |
| `python3 -m unittest discover -s tests -v` | Lokalni testovi normalizacije gradova |

## Važne napomene

- MiniStack čuva stanje u memoriji. Posle `docker compose down` resursi mogu nestati; nakon ponovnog pokretanja izvršite `deploy`, `syncChargers` i `upload`.
- API ID se može promeniti nakon restarta MiniStack-a. Uvek koristite novu adresu koju prikazuje `npm run upload`.
- Browser geolokacija zahteva dozvolu korisnika. Ako nije dostupna, lokaciju možete izabrati klikom na mapu.
- Broj punjača zavisi od podataka koje Open Charge Map vrati u trenutku sinhronizacije; aplikacija prikazuje broj zapisa koji su stvarno sačuvani u DynamoDB-u.
- `node_modules/`, `.serverless/` i `.env` su lokalni fajlovi i ne pripadaju repozitorijumu.
