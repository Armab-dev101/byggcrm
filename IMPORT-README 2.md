# 📊 Client Import System for ByggCRM

Dette systemet lar deg importere kunder fra Excel/CSV filer til PocketBase-databasen din.

## 🚀 Rask start

### 1. Installer avhengigheter
```bash
# Kopier package-import.json til package.json
cp package-import.json package.json

# Installer avhengigheter
npm install
```

### 2. Forhåndsvisning av data
```bash
# Kjør forhåndsvisning først for å se hva som vil bli importert
node import-clients.js
```

Dette vil:
- Parse CSV-filen
- Vise statistikk over statustyper og seksjoner
- Lage `rogaland-clients-preview.json` for gjennomgang

### 3. Gjennomgå forhåndsvisningen
Åpne `rogaland-clients-preview.json` og sjekk:
- At kundenavn er riktige
- At status-mapping ser fornuftig ut
- At telefonnummer og e-post er formatert riktig

### 4. Kjør den faktiske importen
```bash
# Kjør import til PocketBase
node import-to-pocketbase.js
```

Dette vil:
- Be om admin innloggingsdetaljer
- Vise tilgjengelige selskaper
- La deg velge hvilket selskap å importere til
- Importere kunder i batches (5 av gangen)
- Lage en importrapport

## 📋 Status mapping

Excel statusene mappes til PocketBase statuser slik:

| Excel Status | PocketBase Status |
|-------------|------------------|
| `Ny Interessent` | `new_lead` |
| `Ikke svar` | `no_reply` |
| `Bedt om bilder/dokumentasjon/tilstand` | `inspection_requested` |
| `Sender info på mail` | `new_lead` |
| `Sendt sms til kunde` | `new_lead` |
| `Befaring Forespurt` | `inspection_requested` |
| `Befaring booket` | `inspection_booked` |

## 📁 Filstruktur

```
ByggCRM/
├── assets/
│   └── Rogaland_Prosjekt_Design_AS_1753609814.xlsx - rogaland prosjekt & d.csv
├── import-clients.js          # CSV parser og forhåndsvisning
├── import-to-pocketbase.js    # PocketBase import
├── package-import.json        # Avhengigheter
├── IMPORT-README.md          # Denne filen
├── rogaland-clients-preview.json    # Generert forhåndsvisning
└── import-report-YYYY-MM-DD.json   # Generert importrapport
```

## 🔧 Tilpasninger

### Endre status mapping
I `import-clients.js`, endre `STATUS_MAPPING` objektet:
```javascript
const STATUS_MAPPING = {
    'Din Excel Status': 'pocketbase_status',
    // Legg til flere mappings her
};
```

### Endre lead source
Siden Excel-filen ikke spesifiserer lead sources, settes alle til `'other'`. 
Du kan endre dette i `createClientObject` metoden.

### Batch størrelse
I `import-to-pocketbase.js`, endre `batchSize` variabelen for å importere flere/færre kunder av gangen.

## 📊 Hva importeres

For hver kunde importeres:
- **Navn** (påkrevd)
- **Telefonnummer** (valgfritt)
- **E-post** (valgfritt, valideres)
- **Adresse** (valgfritt)
- **Status** (mappes fra Excel)
- **Lead source** (settes til 'other')
- **Opprettet dato** (fra Excel eller dagens dato)

Pluss:
- **Initial kommentar** med original status og importinfo
- **Neste kontakt dato** (hvis spesifisert i Excel)

## ⚠️ Viktige merknader

1. **Backup først!** Ta alltid backup av databasen før import
2. **Test på staging** Test importen på en test-database først
3. **Unike navn** Systemet sjekker ikke for duplikater automatisk
4. **Telefonnummer** Valideres mot norsk format (8 siffer)
5. **E-post** Valideres mot standard e-post format

## 🐛 Feilsøking

### "Authentication failed"
- Sjekk at admin e-post og passord er riktige
- Sjekk at kontoen har admin-tilgang

### "Failed to create client"
- Sjekk at alle påkrevde felt er fylt ut
- Se på feilmeldingen for spesifikke detaljer

### "CSV parsing errors"
- Sjekk at CSV-filen er i riktig format
- Se etter spesialtegn som kan forstyrre parsing

## 📈 Importrapport

Etter import genereres en detaljert rapport som inneholder:
- Antall suksessfulle importer
- Antall mislykkede importer
- Suksessrate i prosent
- Detaljer om mislykkede importer
- Full liste over importerte kunder

## 🆘 Support

Hvis du får problemer:
1. Sjekk feilmeldingene i konsollen
2. Se på importrapporten for detaljer
3. Verifiser at CSV-filen er riktig formatert
4. Test med et mindre datasett først

## 📝 Eksempel på bruk

```bash
# 1. Installer
npm install

# 2. Forhåndsvisning
node import-clients.js

# Output:
# 📋 IMPORT PREVIEW
# =================
# Total clients to import: 156
# 
# 📊 Status breakdown:
#   new_lead: 89
#   inspection_requested: 45
#   no_reply: 15
#   inspection_booked: 7

# 3. Gjennomgå preview filen
cat rogaland-clients-preview.json

# 4. Kjør import
node import-to-pocketbase.js

# 5. Sjekk rapport
cat import-report-2024-01-15.json
``` 