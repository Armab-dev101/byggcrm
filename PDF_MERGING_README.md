# PDF Merging Funksjonalitet

## Oversikt

PDF-merging funksjonaliteten slår automatisk sammen hovedtilbudet (HTML → PDF) med eventuelle PDF-vedlegg som er lastet opp til tilbudet. Resultatet er én sammenslått PDF-fil som inneholder:

1. **Hovedtilbudet** (generert fra HTML-template)
2. **PDF-vedlegg** (opplastede PDF-filer som ekstra sider bakerst)

## Implementering

### Avhengigheter
- `pdf-lib`: Brukes til å slå sammen PDF-filer
- `puppeteer`: Genererer hovedtilbudet fra HTML
- `node-fetch`: Henter PDF-vedlegg fra PocketBase

### Nye Funksjoner i `server.js`

#### 1. `mergePdfsWithAttachments(mainPdfBuffer, attachmentPdfBuffers)`
Slår sammen hovedtilbudet med PDF-vedlegg.

**Parametere:**
- `mainPdfBuffer`: Buffer med hovedtilbudet (HTML → PDF)
- `attachmentPdfBuffers`: Array med PDF-vedlegg som buffere

**Returnerer:**
- `Buffer`: Sammenslått PDF som buffer

**Feilhåndtering:**
- Hvis sammenslåing feiler, returneres hovedtilbudet uendret
- Hvis et enkelt vedlegg feiler, fortsetter prosessen med de andre

#### 2. `fetchPdfAttachments(quote, adminToken)`
Henter PDF-vedlegg fra PocketBase.

**Parametere:**
- `quote`: Tilbudsobjekt med attachments-felt
- `adminToken`: Admin token for PocketBase API

**Returnerer:**
- `Array`: Array med PDF-buffere

**Filtrering:**
- Kun `.pdf` filer inkluderes
- Andre filtyper hoppes over automatisk

### Endepunkter Oppdatert

Begge PDF-generering endepunktene er oppdatert:

1. **`/api/public/quotes/:id/pdf`** (Offentlig)
2. **`/api/quotes/:id/pdf`** (Admin)

### Arbeidsflyt

```mermaid
graph TD
    A[Motta PDF-forespørsel] --> B[Generer HTML → PDF med Puppeteer]
    B --> C[Hent PDF-vedlegg fra PocketBase]
    C --> D[Slå sammen hovedtilbud + vedlegg]
    D --> E[Send sammenslått PDF til klient]
    
    C --> C1{PDF-vedlegg funnet?}
    C1 -->|Nei| D2[Returner kun hovedtilbud]
    C1 -->|Ja| D
    
    D --> D1{Sammenslåing vellykket?}
    D1 -->|Nei| D2
    D1 -->|Ja| E
```

## Bruk

### Automatisk Aktivering
PDF-merging skjer automatisk når:
- Et tilbud genereres som PDF
- Tilbudet har PDF-vedlegg i `attachments`-feltet
- Vedleggene er tilgjengelige i PocketBase

### Eksempel på Tilbud med PDF-vedlegg

```json
{
  "id": "abc123",
  "quote_number": "Q-2024-001",
  "attachments": [
    "brosjyre.pdf",
    "teknisk_dokument.pdf",
    "bilde.jpg"  // ← Denne hoppes over (ikke PDF)
  ]
}
```

**Resultat:**
- Side 1-N: Hovedtilbudet (HTML-generert)
- Side N+1-X: brosjyre.pdf
- Side X+1-Y: teknisk_dokument.pdf

## Logging

PDF-merging prosessen logger detaljert informasjon:

```
📄 Starting PDF merge process: { mainPdfSize: 245760, attachmentCount: 2, attachmentSizes: [1024000, 512000] }
📄 Added main PDF pages: 3
📄 Processing attachment 1/2, size: 1024000 bytes
📄 Added attachment 1 pages: 5
📄 Processing attachment 2/2, size: 512000 bytes
📄 Added attachment 2 pages: 2
✅ PDF merge completed, final size: 1781760
```

## Feilhåndtering

### Hovedtilbud Feiler
- Hvis Puppeteer feiler, sendes standard feilmelding
- Ingen PDF genereres

### PDF-vedlegg Feiler
- Hvis ett vedlegg feiler, fortsetter prosessen med andre
- Hovedtilbudet + vellykkede vedlegg inkluderes
- Feil logges, men stopper ikke prosessen

### Sammenslåing Feiler
- Hvis pdf-lib feiler under sammenslåing
- Returneres kun hovedtilbudet (fallback)
- Feil logges for debugging

## Ytelse

### Optimalisering
- PDF-vedlegg hentes parallelt med hovedtilbud-generering der mulig
- Kun PDF-filer filtreres og behandles
- Buffer-basert operasjoner for minneeffektivitet

### Størrelsesgrenser
- Følger PocketBase sine filstørrelsesgrenser
- Sammenslått PDF har ingen ekstra størrelsesbegrensning
- Timeout på 60 sekunder for hele prosessen

## Testing

### Testscenarioer

1. **Tilbud uten vedlegg**
   - Kun hovedtilbudet genereres
   - Normal oppførsel

2. **Tilbud med kun PDF-vedlegg**
   - Hovedtilbud + alle PDF-vedlegg
   - Andre filtyper ignoreres

3. **Tilbud med blandet vedlegg**
   - PDF-filer inkluderes
   - Bilder, Word-dokumenter osv. ignoreres

4. **Korrupte PDF-vedlegg**
   - Hovedtilbud + gyldige vedlegg
   - Korrupte hoppes over med logging

## Fremtidige Forbedringer

### Mulige Utvidelser
- Støtte for andre dokumenttyper (Word → PDF konvertering)
- Konfigurerbar rekkefølge på vedlegg
- Vedlegg-spesifikke innstillinger (orientering, margin)
- Preview av sammenslått PDF før nedlasting

### Optimalisering
- Cached PDF-vedlegg for raskere generering
- Komprimering av store vedlegg
- Parallellisering av PDF-behandling

## Miljøvariabler

Ingen nye miljøvariabler kreves. Funksjonen bruker eksisterende:
- `POCKETBASE_URL`: For å hente vedlegg
- Puppeteer-konfigurasjon fra eksisterende setup

## Kompatibilitet

- **Node.js**: Krever v14+ (for pdf-lib)
- **PocketBase**: Alle versjoner med filvedlegg-støtte
- **Browser**: Påvirker ikke frontend-kode