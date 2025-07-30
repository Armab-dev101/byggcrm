# ByggCRM - Construction Business CRM

A modern CRM application for construction businesses built with vanilla JavaScript and PocketBase.

## 🚀 Features

- **User Registration & Authentication**: Secure user registration with email verification
- **Company Management**: Multi-company support with detailed company profiles
- **Client Management**: Track leads, clients, and project status
- **Quote Management**: Create, send, and track quotes with digital signatures
- **Product Catalog**: Manage products and services with pricing
- **Dashboard Analytics**: Business insights and performance metrics

## 🔧 Webhooks & API Integration

The application supports webhooks for key events to integrate with external services:

### 📋 Client Creation API

Create new clients with lead source tracking. Multiple approaches for multi-company scenarios:

#### 🏢 Multi-Company Handling

**Option 1: General endpoint with company_id**
`POST /api/clients/create`

**Option 2: Company-specific endpoint** 
`POST /api/companies/{company_id}/clients/create`

**Option 3: List companies first**
`GET /api/companies`

#### 📤 Option 1: General Endpoint

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "phone": "+47 123 45 678",
  "address": "Main Street 123, Oslo",
  "source": "facebook",
  "company_id": "required_if_multiple_companies"
}
```

**Multi-Company Behavior:**
- ✅ **Single company**: `company_id` optional, uses available company
- ❌ **Multiple companies**: `company_id` required, returns error with available companies

**Error Response for Multiple Companies:**
```json
{
  "error": "Multiple companies found. Please specify company_id",
  "available_companies": [
    {"id": "comp123", "name": "Company A"},
    {"id": "comp456", "name": "Company B"}
  ],
  "help": "Add \"company_id\": \"your_company_id\" to your request body"
}
```

#### 📤 Option 2: Company-Specific Endpoint

**Endpoint:** `POST /api/companies/{company_id}/clients/create`

**Request Body:**
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "phone": "+47 123 45 678",
  "address": "Main Street 123, Oslo",
  "source": "facebook"
}
```

#### 📋 Option 3: List Available Companies

**Endpoint:** `GET /api/companies`

**Response:**
```json
{
  "companies": [
    {
      "id": "comp123",
      "name": "Company A",
      "city": "Oslo",
      "created": "2025-01-24T16:51:18.750Z"
    }
  ],
  "total": 1,
  "count": 1
}
```

**Response:**
```json
{
  "client": {
    "id": "client123",
    "name": "John Doe",
    "email": "john@example.com",
    "status": "new_lead",
    "lead_source": "facebook"
  },
  "company": {
    "id": "company123",
    "name": "Doe Construction"
  },
  "mapped_lead_source": "facebook",
  "original_source": "facebook"
}
```

#### 🎯 **Use Cases & Best Practices**

| Scenario | Recommended Approach | Example |
|----------|---------------------|---------|
| **Single Company** | Any endpoint | Facebook Lead Ads webhook |
| **Facebook Lead Ads per Company** | Company-specific endpoint | `/api/companies/comp123/clients/create` |
| **Dynamic Multi-Company** | General endpoint + `company_id` | CRM integrations |
| **Setup/Discovery** | List companies first | `/api/companies` then choose |

#### 🔗 **Lead Source Mapping**
- `facebook` / `facebook_ads` / `facebook_page` → **facebook**
- `website` → **website**  
- `google` / `google_ads` → **google_ads**
- `referral` / `other` → fallback to **website**

### 🎯 Post-Registration Webhooks

The application supports webhooks for post-registration events to integrate with external services:

### Configuration

Set the webhook URL in your environment variables:

```bash
REGISTRATION_WEBHOOK_URL=https://your-webhook-service.com/webhook/user-registered
```

### Webhook Data Format

When a new user registers, the following data is sent to the webhook URL:

```json
{
  "event": "user_registered",
  "timestamp": "2025-01-24T16:51:18.750Z",
  "user": {
    "id": "user123",
    "name": "John Doe",
    "email": "john@example.com",
    "user_type": "owner",
    "language": "norwegian",
    "currency": "NOK",
    "created": "2025-01-24T16:51:18.750Z"
  },
  "company": {
    "id": "company123",
    "name": "Doe Construction",
    "organization_number": "123456789",
    "city": "Oslo"
  },
  "registration_source": "web_form",
  "user_agent": "Mozilla/5.0..."
}
```

### 📤 Client Creation Webhook

When a new client is created via API, the following data is sent to the webhook URL:

```json
{
  "event": "client_created",
  "timestamp": "2025-01-24T16:51:18.750Z",
  "client": {
    "id": "client123",
    "name": "John Doe",
    "email": "john@example.com",
    "phone": "+47 123 45 678",
    "status": "new_lead",
    "lead_source": "facebook",
    "created": "2025-01-24T16:51:18.750Z"
  },
  "company": {
    "id": "company123",
    "name": "Doe Construction"
  },
  "source": "facebook",
  "integration_source": "api"
}
```

### Common Use Cases

- **Welcome Emails**: Send personalized welcome emails via email services
- **CRM Integration**: Sync new users/clients to external CRM systems
- **Analytics**: Track registration/lead events in analytics platforms
- **Slack Notifications**: Notify team channels of new registrations/leads
- **Marketing Automation**: Trigger welcome email sequences
- **Lead Management**: Automatically route leads to sales teams

### Supported Services

The webhook works with any service that accepts POST requests:

- **n8n**: `https://your-n8n-instance.com/webhook/new-user`
- **Zapier**: `https://hooks.zapier.com/hooks/catch/xxxxx/yyyyy/`
- **Make (Integromat)**: `https://hook.integromat.com/xxxxx`
- **Custom APIs**: Any endpoint that accepts JSON POST requests

## 🔐 Environment Variables

```bash
# Server Configuration
PORT=3000
NODE_ENV=production
SESSION_SECRET=your-secret-key

# PocketBase Configuration
PB_URL=https://pb.byggvekst.no
ADMIN_EMAIL=admin@yourcompany.com
ADMIN_PASSWORD=your-admin-password

# Webhooks (Optional)
REGISTRATION_WEBHOOK_URL=https://your-webhook-service.com/webhook/user-registered
CLIENT_CREATION_WEBHOOK_URL=https://your-webhook-service.com/webhook/client-created
```

## 🚀 Deployment

This application is deployed via GitHub to production environments. Simply push changes to the main branch and they will be automatically deployed.

## 📊 Technology Stack

- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Backend**: Node.js, Express.js
- **Database**: PocketBase
- **Deployment**: GitHub integration
- **Webhooks**: Built-in support for external integrations 