# PocketBase Collections Overview

Dette dokumentet viser strukturen for alle collections i ByggCRM PocketBase databasen.

**Sist oppdatert:** December 2024 - Inkluderar uppdaterade line items struktur och unit types.

## 🔐 Auth Collections

### users (Auth)
**Brukere og autentisering**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── password (Password) - Hidden, Nonempty
├── tokenKey (Text) - Hidden, Nonempty
├── email (Email) - Nonempty
├── emailVisibility (Bool)
├── verified (Bool)
├── name (Text)
├── avatar (File) - Single
├── website (URL)
├── theme_color (Select) - light, dark, system default [Single]
├── user_type (Select) - user, owner, admin, csm [Single]
├── language (Select) - norwegian, english, swedish [Single]
├── currency (Select) - NOK, SEK, DKK, EUR, USD, GB [Single]
├── default_vat (Number)
├── company (Relation) → companies [Multiple]
├── created (Date) - Create
└── updated (Date) - Create/Update

Indexes:
├── Unique: tokenKey
└── Unique: email
```

---

## 📊 Base Collections

### companies
**Selskaper/organisasjoner**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── name (Text) - Nonempty
├── address (Text)
├── organization_number (Text)
├── postal_code (Text)
├── city (Text)
├── company_email (Email)
├── company_phone (Text)
├── default_quote_terms (Editor)
├── default_quote_description (Editor)
├── company_logo (File) - Single
├── number_of_employees (Number)
├── service_area_coordinates (JSON)
├── job_types (Text)
├── job_rates (Text)
├── service_area_text (Text)
├── expiry_time (Select) - 7 days, 1 month, 2 months, 3 months [Single]
├── created (Date) - Create
└── updated (Date) - Create/Update
```

### clients
**Kunder og prospekter**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── name (Text) - Nonempty
├── email (Email) - Nonempty
├── phone (Text)
├── address (Text)
├── company (Relation) → companies [Single, Nonempty]
├── status (Select) - new_lead, inspection_requested, inspection_booked, 
│                     quote_sent, quote_accepted, job_completed, 
│                     no_reply, not_interested [Single]
├── lead_source (Select) - website, facebook, google_ads, referral, word_of_mouth, cold_call, other [Single]
├── facebook_campaign_id (Text)
├── facebook_lead_id (Text)
├── facebook_page_id (Text)
├── facebook_adset_id (Text)
├── facebook_ad_id (Text)
├── archived (Bool)
├── created (Date) - Create
└── updated (Date) - Create/Update
```

### quotes
**Tilbud og estimeringer**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── quote_number (Text) - Nonempty
├── client (Relation) → clients [Single, Nonempty]
├── title (Text)
├── status (Select) - draft, sent, viewed, accepted, rejected [Single]
├── currency (Select) - NOK, SEK, DKK, EUR, USD, GB [Single]
├── vat_amount (Number)
├── quote_date (Date) - Nonempty
├── expiry_date (Date)
├── line_items (JSON)
├── total_ex_vat (Number)
├── total_inc_vat (Number)
├── company (Relation) → companies [Single, Nonempty]
├── created_by (Relation) → users [Single, Nonempty]
├── viewed_at (Date)
├── project_description (Editor)
├── terms_conditions (Editor)
├── attachments (File) - Multiple
├── email_sent (Bool)
├── email_sent_at (Date)
├── email_opened (Bool)
├── email_opened_at (Date)
├── tracking_token (Text)
├── last_tracking_token (Text)
├── user_agent (Text)
├── archived (Bool)
├── created (Date) - Create
└── updated (Date) - Create/Update
```

### products
**Produkter og tjenester**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── name (Text) - Nonempty
├── description (Text)
├── unit_type (Select) - hours, pieces, m2, meters, kg, liters, days, each [Single]
├── cost_price (Number)
├── markup_type (Select) - percent, fixed [Single, Nonempty]
├── markup_value (Number)
├── vat_rate (Number)
├── price (Number)
├── company (Relation) → companies [Single, Nonempty]
├── created (Date) - Create
└── updated (Date) - Create/Update
```

### signatures
**Digitale signaturer med juridisk audit trail**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── quote_id (Relation) → quotes [Single, Nonempty]
├── signature_data (Text) - Base64 encoded signature image
├── signed_at (Date) - Nonempty
├── signer_email (Email) - Nonempty
├── signer_name (Text) - Nonempty
├── ip_address (Text) - IP-adresse ved signering
├── browser_fingerprint (JSON) - Device fingerprinting data
├── document_hash (Text) - SHA-256 hash av dokumentinnhold
├── timezone (Text) - Brukerens timezone ved signering
├── screen_resolution (Text) - Skjermoppløsning (f.eks. "1920x1080")
├── locale (Text) - Brukerens språk/region (f.eks. "no-NO")
├── created (Date) - Create
└── updated (Date) - Create/Update

Juridisk styrke:
├── ✅ IP-sporing for geografisk verifisering
├── ✅ Device fingerprinting for unike enhetsidentifikatorer
├── ✅ Document integrity hash for tamper-evident signaturer
├── ✅ Timezone tracking for nøyaktig tids-registrering
└── ✅ Detaljert audit trail for juridisk dokumentasjon
```

### client_comments
**Kommentarer på kunder**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── client (Relation) → clients [Single, Nonempty]
├── comment (Editor) - Nonempty
├── author (Relation) → users [Single, Nonempty]
├── created (Date) - Create
└── updated (Date) - Create/Update
```

---

## 📊 JSON Data Structures

### line_items (i quotes collection)
**Struktur för line items i tilbud**
```json
[
  {
    "id": "uuid-123",
    "product_id": "prod_456", // null om custom item
    "name": "Labor - Bathroom Renovation",
    "description": "Complete bathroom renovation including tiling",
    "quantity": 2.0,
    "unit": "hours", // Se unit_types nedan
    "cost_price": 100.00,
    "markup_type": "percent", // eller "fixed"
    "markup_value": 25.00,
    "unit_price": 125.00, // Beräknat från cost_price + markup
    "discount": 0.0, // Prosent rabatt
    "vat_rate": 25.0,
    "currency": "NOK",
    "line_total_ex_vat": 250.00, // quantity × unit_price × (1 - discount/100)
    "vat_amount": 62.50, // line_total_ex_vat × (vat_rate/100)
    "line_total_inc_vat": 312.50, // line_total_ex_vat + vat_amount
    "is_custom": false, // true om ikke fra product catalog
    "margin_percent": 25.0 // För analytics
  }
]
```

### unit_types (Tillgängliga enhetstyper)
**Standard enheter för produkter och line items**
```
Value     | Label
----------|------------------
hours     | Hours
pieces    | Pieces
m2        | Square Meters
meters    | Meters
kg        | Kilograms
liters    | Liters
days      | Days
each      | Each
```

---

## 🔗 Collection Relationships

```
users
├── → companies (Multiple) - Brukere kan tilhøre flere selskaper
├── ← quotes.created_by - Hvem som opprettet tilbudet
└── ← client_comments.author - Hvem som skrev kommentaren

companies
├── ← users.company - Ansatte i selskapet  
├── ← clients.company - Kunder tilknyttet selskapet
├── ← quotes.company - Tilbud fra selskapet
└── ← products.company - Produkter tilhørende selskapet

clients
├── → companies (Single) - Kundens tilknyttede selskap
├── ← quotes.client - Tilbud til kunden
└── ← client_comments.client - Kommentarer på kunden

quotes
├── → clients (Single) - Hvem tilbudet gjelder
├── → companies (Single) - Hvilket selskap som lager tilbudet
├── → users.created_by (Single) - Hvem som opprettet
└── ← signatures.quote_id - Signaturer på tilbudet

products
└── → companies (Single) - Hvilket selskap som eier produktet

signatures
└── → quotes (Single) - Hvilket tilbud som er signert

client_comments
├── → clients (Single) - Hvilken kunde kommentaren gjelder
└── → users.author (Single) - Hvem som skrev kommentaren
```

---

## 📋 Field Types Summary

| Type | Usage | Examples |
|------|-------|----------|
| **Text** | Vanlig tekst | name, address, quote_number |
| **Email** | E-postadresser | email, signer_email |
| **Number** | Numeriske verdier | vat_amount, cost_price, default_vat |
| **Bool** | Sann/usann | archived, email_sent, verified |
| **Date** | Datoer | created, updated, quote_date |
| **Select** | Forhåndsdefinerte valg | status, currency, user_type |
| **JSON** | Strukturert data | line_items |
| **Editor** | Rich text | project_description, comment |
| **File** | Filupplasting | avatar, company_logo, attachments |
| **Relation** | Kobling til annen collection | client → clients |

---

## 🔧 System Fields

Alle collections har automatiske system-felter:
- **id** - Unik identifikator 
- **created** - Opprettelsestidspunkt
- **updated** - Sist endret tidspunkt

Auth collections har i tillegg:
- **password** - Kryptert passord
- **tokenKey** - Autentiseringstoken
- **email** - Unik e-postadresse
- **emailVisibility** - Om e-post er synlig
- **verified** - Om brukeren er verifisert 

## 📧 **n8n Setup - Steg for Steg**

### **Steg 1: Opprett ny Workflow i n8n**

1. **Logg inn på n8n** og klikk **"+ New workflow"**
2. **Gi workflow navn**: "ByggCRM - Send Quote Email"

### **Steg 2: Legg til Webhook Node**

1. **Klikk "+ Add node"** → Søk etter **"Webhook"**
2. **Konfigurer Webhook**:
   ```
   HTTP Method: POST
   Path: send-quote-email
   Response Mode: Respond Immediately
   Response Code: 200
   Response Data: {"status": "success"}
   ```
3. **Klikk "Save"** og **kopier webhook URL** (trenger den senere)

### **Steg 3: Test Webhook**

1. **Klikk "Test step"** på Webhook noden
2. **Åpne ny tab** og test med curl:
   ```bash
   curl -X POST https://din-n8n-url.com/webhook/send-quote-email \
   -H "Content-Type: application/json" \
   -d '{
     "quote": {
       "id": "test123",
       "title": "Test Quote",
       "quote_number": "QT-2024-001",
       "quote_url": "https://app.byggvekst.no/quote-view/test123/?t=abc123",
       "total_inc_vat": 50000,
       "currency": "NOK"
     },
     "client": {
       "name": "Test Kunde",
       "email": "test@example.com"
     },
     "company": {
       "name": "ByggVekst AS",
       "email": "post@byggvekst.no"
     }
   }'
   ```
3. **Verifiser** at webhook mottar data

### **Steg 4: Legg til Email Node**

1. **Klikk "+", søk etter "Send Email"** (eller Gmail hvis du bruker Gmail)
2. **Koble Webhook → Email node**
3. **Konfigurer Email**:

   **If using SMTP:**
   ```
   SMTP Host: din-smtp-server.com
   Port: 587 (eller 465 for SSL)
   Security: STARTTLS
   Username: din-email@domain.com
   Password: ditt-passord
   ```

   **If using Gmail:**
   - Koble til din Gmail konto
   - Autoriser tilgang

### **Steg 5: Konfigurer Email Innhold**

**Email Settings:**
```
From Email: {{$json.company.email}}
From Name: {{$json.company.name}}
To Email: {{$json.client.email}}
Subject: Tilbud: {{$json.quote.title}} - {{$json.quote.quote_number}}
```

**Email Body (HTML):**
```html
<!DOCTYPE html>
<html>
<head>
    <style>
        body { font-family: 'Poppins', Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: #741C47; color: white; padding: 20px; text-align: center; }
        .content { background: #f9f9f9; padding: 30px; }
        .quote-details { background: white; padding: 20px; border-radius: 8px; margin: 20px 0; }
        .cta-button { 
            background: #A64D79; 
            color: white; 
            padding: 15px 30px; 
            text-decoration: none; 
            border-radius: 8px; 
            display: inline-block;
            font-weight: 600;
        }
        .footer { background: #f0f0f0; padding: 20px; text-align: center; font-size: 14px; }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>{{$json.company.name}}</h1>
        </div>
        
        <div class="content">
            <h2>Hei {{$json.client.name}}!</h2>
            
            <p>Vi har utarbeidet et tilbud for <strong>{{$json.quote.title}}</strong>.</p>
            
            <div class="quote-details">
                <h3>📋 Tilbud detaljer:</h3>
                <ul>
                    <li><strong>Tilbudsnummer:</strong> {{$json.quote.quote_number}}</li>
                    <li><strong>Prosjekt:</strong> {{$json.quote.title}}</li>
                    <li><strong>Total beløp:</strong> {{$json.quote.total_inc_vat}} {{$json.quote.currency}}</li>
                    {{#if $json.quote.expiry_date}}
                    <li><strong>Tilbudet utløper:</strong> {{$json.quote.expiry_date}}</li>
                    {{/if}}
                </ul>
            </div>
            
            <p style="text-align: center; margin: 30px 0;">
                <a href="{{$json.quote.quote_url}}" class="cta-button">
                    📄 Se fullstendig tilbud og godta digitalt
                </a>
            </p>
            
            <p>Hvis du har spørsmål, er det bare å ta kontakt!</p>
        </div>
        
        <div class="footer">
            <p><strong>{{$json.company.name}}</strong><br>
            {{#if $json.company.phone}}Telefon: {{$json.company.phone}}<br>{{/if}}
            E-post: {{$json.company.email}}</p>
        </div>
    </div>
</body>
</html>
```

### **Steg 6: Test Full Workflow**

1. **Klikk "Execute Workflow"** 
2. **Send test data** fra webhook
3. **Sjekk** at e-post mottas på test e-post adresse

### **Steg 7: Aktiver Workflow**

1. **Klikk "Save"** for å lagre workflow
2. **Aktiver workflow** (toggle switch øverst til høyre)
3. **Kopier webhook URL**

### **Steg 8: Webhook URL Format**

Din webhook URL vil være noe som:
```
https://din-n8n-instance.domain.com/webhook/send-quote-email
```

## 🔧 **Neste steg etter n8n setup:**

Når n8n er ferdig konfigurert, må du:

1. **Legg til environment variabler** på serveren din
2. **Teste integrasjonen** fra app.byggvekst.no

Vil du at jeg viser deg hvordan du setter opp environment variablene på serveren når n8n er ferdig? 

**Eller har du spørsmål om noen av n8n stegene?** 