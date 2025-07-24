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
├── client_notes (JSON)
├── lead_source (Select) - website, facebook, google_ads [Single]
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
**Digitale signaturer**
```
Fields:
├── id (Text) - Auto-generert, Nonempty
├── quote_id (Relation) → quotes [Single, Nonempty]
├── signature_data (Text)
├── signed_at (Date) - Nonempty
├── signer_email (Email) - Nonempty
├── signer_name (Text) - Nonempty
├── created (Date) - Create
└── updated (Date) - Create/Update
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
| **JSON** | Strukturert data | line_items, client_notes |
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