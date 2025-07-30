# 📊 Client Import System V2 for ByggCRM

Dette oppdaterte systemet håndterer import av kunder og kommentarer fra Excel med to faner.

## 🔄 Ny struktur (V2)

### Excel-struktur:
- **Fane "rogaland prosjekt & d"**: Kundedata
  - Name, telefon, epost, adresse, status, dato for lead, Item ID (Monday's ID)
- **Fane "rogaland prosjekt & d-updates"**: Kommentarer
  - Item ID (Monday's ID), Item name, user, created at, update content

## 🚀 Rask start V2

### 1. Eksporter Excel-faner til CSV
Fra din Excel-fil (`Rogaland_Prosjekt_Design_AS_1753609814.xlsx`):

1. **Eksporter fane "rogaland prosjekt & d"** → `assets/rogaland-clients.csv`
2. **Eksporter fane "rogaland prosjekt & d-updates"** → `assets/rogaland-comments.csv`

### 2. Kjør forhåndsvisning
```bash
# Forhåndsvisning av nye strukturen
node import-clients-v2.js
```

Dette vil:
- Parse begge CSV-filene
- Koble kommentarer til kunder via Item ID
- Validere data kvalitet
- Lage `rogaland-import-preview-v2.json`

### 3. Gjennomgå forhåndsvisningen
Sjekk `rogaland-import-preview-v2.json`:
- Antall kunder og kommentarer
- Status-fordeling
- Valideringsfeil (hvis noen)
- Eksempler på koblede data

### 4. Kjør import til PocketBase
```bash
# Import til PocketBase
node import-to-pocketbase-v2.js
```

## 📋 Hva importeres

### **Kunder:**
- **Navn** (påkrevd)
- **Telefonnummer** (valideres norsk format)
- **E-post** (valideres format)
- **Adresse**
- **Status** (mappes fra Monday.com til PocketBase)
- **Lead source** (settes til 'other')
- **Opprettet dato**
- **Monday ID** (for kobling til kommentarer)

### **Kommentarer:**
- **Kommentarinnhold**
- **Opprettet dato**
- **Opprinnelig bruker** (inkluderes i kommentaren)
- **Kobles til riktig kunde** via Monday ID

## 🔗 Status mapping (oppdatert)

| Monday.com Status | PocketBase Status |
|------------------|------------------|
| `Ny Interessent` | `new_lead` |
| `Ikke svar` | `no_reply` |
| `Bedt om bilder/dokumentasjon/tilstand` | `inspection_requested` |
| `Sender info på mail` | `new_lead` |
| `Sendt sms til kunde` | `new_lead` |
| `Befaring Forespurt` | `inspection_requested` |
| `Befaring booket` | `inspection_booked` |
| `Tilbud sendt` | `quote_sent` |
| `Tilbud akseptert` | `quote_accepted` |
| `Jobb fullført` | `job_completed` |
| `Ikke interessert` | `not_interested` |

## 📁 Filstruktur V2

```
ByggCRM/
├── assets/
│   ├── Rogaland_Prosjekt_Design_AS_1753609814.xlsx    # Original Excel
│   ├── rogaland-clients.csv                           # Eksportert kundedata
│   └── rogaland-comments.csv                          # Eksportert kommentarer
├── import-clients-v2.js                               # V2 parser og preview
├── import-to-pocketbase-v2.js                        # V2 PocketBase import
├── package-import.json                                # Avhengigheter
├── IMPORT-README-V2.md                               # Denne filen
├── rogaland-import-preview-v2.json                   # Generert preview
└── import-report-v2-YYYY-MM-DD.json                  # Generert rapport
```

## 💡 Forbedringer i V2

### **🔗 Kommentarkobling**
- Automatisk kobling av kommentarer til kunder via Monday ID
- Bevarer original forfatter og tidsstempel
- Importerer kommentarer som PocketBase client_comments

### **📊 Bedre validering**
- Validerer telefonnummer (norsk format)
- Validerer e-postadresser
- Sjekker for manglende påkrevde felt
- Rapporterer valideringsfeil før import

### **📈 Detaljerte rapporter**
- Separat tracking av kunder og kommentarer
- Suksessrater for begge typer data
- Feilrapportering med detaljer

### **⚡ Optimalisert import**
- Mindre batches (3 kunder av gangen) for bedre ytelse
- Sekvensielle imports innen batch for stabilitet
- Bedre feilhåndtering

## 🎯 Eksempel på bruk

```bash
# 1. Eksporter Excel-faner til CSV
# (gjøres manuelt i Excel)

# 2. Forhåndsvisning
node import-clients-v2.js

# Output eksempel:
# 📋 IMPORT PREVIEW V2
# ====================
# Total clients: 159
# Total comments: 423
# 
# 📊 Status breakdown:
#   new_lead: 89
#   inspection_requested: 45
#   quote_sent: 15
#   inspection_booked: 10
# 
# 💬 Comment statistics:
#   Clients with comments: 134
#   Average comments per client: 2.7

# 3. Kjør import
node import-to-pocketbase-v2.js

# 4. Sjekk rapport
cat import-report-v2-2024-01-15.json
```

## ⚠️ Viktige merknader V2

1. **CSV-eksport**: Må eksporteres fra Excel med UTF-8 encoding
2. **Item ID**: Må være like i begge CSV-filer for korrekt kobling
3. **Kommentarformat**: Original bruker inkluderes som `[Bruker]: Kommentar`
4. **Batch-størrelse**: Mindre batches for å ikke overbelaste serveren
5. **Backup**: Ta alltid backup før import

## 🔍 Troubleshooting V2

### "CSV file not found"
```bash
# Sjekk at filene er riktig navngitt og plassert:
ls -la assets/rogaland-*.csv
```

### "No comments linked"
- Sjekk at Item ID kolonnene matcher mellom fanene
- Verifiser at CSV-eksport inkluderer alle kolonner

### "Validation errors"
- Se `rogaland-import-preview-v2.json` for detaljer
- Rett opp feil i Excel og eksporter på nytt

## 📊 Forventet resultat

For 159 kunder:
- **Import tid**: ~2-3 minutter
- **Kunder**: 159 importerte
- **Kommentarer**: ~400+ importerte
- **Suksessrate**: >95% (avhenger av data kvalitet)

## 🆕 Oppgraderingssteg fra V1

Hvis du har brukt V1 systemet:
1. Eksporter nye CSV-filer fra oppdatert Excel
2. Bruk `import-clients-v2.js` (ikke den gamle versjonen)
3. Bruk `import-to-pocketbase-v2.js` for import
4. V2 håndterer kommentarer automatisk 