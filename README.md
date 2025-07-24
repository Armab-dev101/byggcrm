# ByggCRM - Construction Business CRM

A modern CRM application for construction businesses built with vanilla JavaScript and PocketBase.

## 🚀 Features

- **User Registration & Authentication**: Secure user registration with email verification
- **Company Management**: Multi-company support with detailed company profiles
- **Client Management**: Track leads, clients, and project status
- **Quote Management**: Create, send, and track quotes with digital signatures
- **Product Catalog**: Manage products and services with pricing
- **Dashboard Analytics**: Business insights and performance metrics

## 🔧 Post-Registration Webhooks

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

### Common Use Cases

- **Welcome Emails**: Send personalized welcome emails via email services
- **CRM Integration**: Sync new users to external CRM systems
- **Analytics**: Track registration events in analytics platforms
- **Slack Notifications**: Notify team channels of new registrations
- **Marketing Automation**: Trigger welcome email sequences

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

# Registration Webhook (Optional)
REGISTRATION_WEBHOOK_URL=https://your-webhook-service.com/webhook/user-registered
```

## 🚀 Deployment

This application is deployed via GitHub to production environments. Simply push changes to the main branch and they will be automatically deployed.

## 📊 Technology Stack

- **Frontend**: Vanilla JavaScript, HTML5, CSS3
- **Backend**: Node.js, Express.js
- **Database**: PocketBase
- **Deployment**: GitHub integration
- **Webhooks**: Built-in support for external integrations 