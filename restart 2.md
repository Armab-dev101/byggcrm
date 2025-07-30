# CRM Application Rebuild Plan

## 🎯 Project Goals
- Rebuild the entire CRM application with a new folder structure
- Create individual HTML, CSS, and JS files for each page
- Implement a backend proxy to hide API calls from browser Network tab
- Maintain core functionality while improving architecture

## 📁 New Folder Structure
```
pkbyggvekst/
├── crm/                        # All CRM application files
│   ├── pages/                  # Individual page folders
│   │   ├── login/
│   │   │   ├── login.html
│   │   │   ├── login.css
│   │   │   └── login.js
│   │   ├── register/
│   │   │   ├── register.html
│   │   │   ├── register.css
│   │   │   └── register.js
│   │   ├── dashboard/
│   │   │   ├── dashboard.html
│   │   │   ├── dashboard.css
│   │   │   └── dashboard.js
│   │   ├── clients/
│   │   │   ├── clients.html
│   │   │   ├── clients.css
│   │   │   └── clients.js
│   │   ├── client-detail/
│   │   │   ├── client-detail.html
│   │   │   ├── client-detail.css
│   │   │   └── client-detail.js
│   │   ├── quotes/
│   │   │   ├── quotes.html
│   │   │   ├── quotes.css
│   │   │   └── quotes.js
│   │   ├── quote-detail/
│   │   │   ├── quote-detail.html
│   │   │   ├── quote-detail.css
│   │   │   └── quote-detail.js
│   │   ├── products/
│   │   │   ├── products.html
│   │   │   ├── products.css
│   │   │   └── products.js
│   │   └── settings/
│   │       ├── settings.html
│   │       ├── settings.css
│   │       └── settings.js
│   ├── shared/                 # Shared components and utilities
│   │   ├── css/
│   │   │   ├── global.css     # Global styles
│   │   │   ├── variables.css  # CSS variables
│   │   │   └── components.css # Reusable component styles
│   │   ├── js/
│   │   │   ├── api-client.js  # API client for backend calls
│   │   │   ├── auth.js        # Authentication utilities
│   │   │   ├── utils.js       # Common utilities
│   │   │   └── menu.js        # Menu component
│   │   └── components/
│   │       ├── menu.html      # Menu template
│   │       └── modals.html    # Modal templates
│   └── assets/                 # Static assets
│       ├── images/
│       └── fonts/
├── server.js                   # Express server with API proxy
├── package.json               # Node.js dependencies
├── .env.example               # Environment variables template
└── README.md                  # Updated documentation
```

## 🔧 Technical Implementation

### 1. Backend Proxy Server (server.js)
- Express.js server serving static files from `/crm`
- API proxy endpoints to hide PocketBase calls:
  - `/api/auth/*` → PocketBase auth endpoints
  - `/api/collections/*` → PocketBase collections
  - `/api/files/*` → PocketBase file storage
- Session management for authenticated requests
- CORS configuration for local development
- Environment variables for sensitive data

### 2. Frontend Architecture
- **No Framework Approach**: Pure HTML, CSS, JavaScript
- **Module Pattern**: Each page is self-contained
- **Shared Utilities**: Common functions in shared folder
- **API Client**: Centralized API calls through proxy
- **Local Storage**: For theme, language preferences

### 3. Page Structure Template
Each page will follow this pattern:

```html
<!-- [page].html -->
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>[Page Title] - CRM</title>
    <link rel="stylesheet" href="../../shared/css/global.css">
    <link rel="stylesheet" href="../../shared/css/components.css">
    <link rel="stylesheet" href="[page].css">
</head>
<body>
    <div id="menu-container"></div>
    <main class="main-content">
        <!-- Page specific content -->
    </main>
    <script src="../../shared/js/api-client.js"></script>
    <script src="../../shared/js/auth.js"></script>
    <script src="../../shared/js/utils.js"></script>
    <script src="[page].js"></script>
</body>
</html>
```

## 📋 Core Features to Implement

### 1. Authentication System
- Login page with email/password
- Registration with company details
- Session management through server
- Automatic redirect for unauthenticated users
- Remember me functionality

### 2. Dashboard
- Stats cards (clients, quotes, revenue)
- Revenue graph
- Recent activity feed
- Quick actions

### 3. Client Management
- Client list with search/filter
- Client detail view
- Add/Edit client forms
- Client notes/comments
- Archive functionality

### 4. Quote Management
- Quote list with status filters
- Create/Edit quote
- Product line items
- PDF preview/generation
- Status tracking (draft, sent, accepted, rejected)

### 5. Product Catalog
- Product list
- Add/Edit products
- Import/Export CSV
- Category management

### 6. Settings
- User profile
- Company details
- Preferences (language, currency)
- VAT settings
- Default values

## 🔄 Migration Steps

### Phase 1: Setup
1. Create folder structure
2. Set up server.js with proxy endpoints
3. Create shared CSS/JS utilities
4. Implement authentication flow

### Phase 2: Core Pages
1. Login & Registration
2. Dashboard
3. Menu component
4. Basic routing

### Phase 3: Feature Pages
1. Clients (list & detail)
2. Quotes (list & detail)
3. Products
4. Settings

### Phase 4: Polish
1. Error handling
2. Loading states
3. Responsive design
4. Performance optimization

## 🔐 Security Considerations
- All API calls go through backend proxy
- PocketBase credentials stored in environment variables
- Session-based authentication
- Input validation on both client and server
- XSS protection

## 🚀 Development Workflow
1. Start with `npm install`
2. Create `.env` file with credentials
3. Run `npm run dev` for development
4. Access at `http://localhost:3000`

## 📝 API Proxy Endpoints

### Authentication
- `POST /api/auth/login` - User login
- `POST /api/auth/register` - User registration
- `POST /api/auth/logout` - User logout
- `GET /api/auth/me` - Current user info

### Collections (Generic CRUD)
- `GET /api/collections/:collection` - List records
- `GET /api/collections/:collection/:id` - Get single record
- `POST /api/collections/:collection` - Create record
- `PATCH /api/collections/:collection/:id` - Update record
- `DELETE /api/collections/:collection/:id` - Delete record

### File Storage
- `GET /api/files/:collection/:record/:filename` - Get file

## 🎨 UI/UX Considerations
- Consistent design language across pages
- Dark theme by default
- Responsive design for mobile/tablet
- Loading states for all async operations
- Error messages with retry options
- Success notifications

## 📦 Dependencies
- **Backend**: express, cors, dotenv, node-fetch, express-session
- **Frontend**: Font Awesome (icons), Chart.js (graphs)
- **Development**: nodemon

## 🔄 Data Flow
1. User interacts with frontend
2. Frontend calls local API endpoints
3. Server proxies requests to PocketBase
4. Server returns data to frontend
5. Frontend updates UI

This architecture ensures:
- ✅ API calls hidden from Network tab
- ✅ Centralized authentication
- ✅ Clean separation of concerns
- ✅ Easy to maintain and extend
- ✅ No framework dependencies 