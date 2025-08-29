# NocoDB Hybrid Setup Guide

This guide explains how to set up the hybrid database configuration where:
- **PocketBase** handles authentication and user management
- **NocoDB** handles data storage (quotes, clients, companies, etc.)

## Overview

The system has been updated to support a hybrid approach where you can migrate your data from PocketBase to NocoDB while keeping authentication in PocketBase. This provides:

1. **Flexibility**: Choose which database to use for different data types
2. **Gradual Migration**: Migrate data incrementally without breaking existing functionality
3. **Fallback Support**: System automatically falls back to PocketBase if NocoDB is not configured

## Configuration

### 1. Environment Variables

Add these variables to your `.env` file:

```env
# PocketBase Configuration (for auth and users only)
PB_URL=https://pb.byggvekst.no
ADMIN_EMAIL=post@byggvekst.no
ADMIN_PASSWORD=your-admin-password

# NocoDB Configuration (for data storage)
NOCODB_URL=https://your-nocodb-instance.com
NOCODB_API_KEY=your-nocodb-api-key
NOCODB_PROJECT_ID=your-project-id
```

### 2. NocoDB Setup

1. **Install NocoDB** (if not already installed):
   ```bash
   npm install -g nocodb
   ```

2. **Start NocoDB**:
   ```bash
   nocodb
   ```

3. **Create Project and Tables**:
   - Create a new project in NocoDB
   - Create tables for: `quotes`, `clients`, `companies`, `client_comments`
   - Note the project ID and API key

### 3. Data Migration

The system includes migration scripts to move data from PocketBase to NocoDB:

```bash
# Run migration script
node import-to-nocodb.js
```

## API Endpoints

### NocoDB Endpoints

The server now includes NocoDB API endpoints:

- `GET /api/nocodb/:projectId/:table` - Get records
- `GET /api/nocodb/:projectId/:table/:id` - Get single record
- `POST /api/nocodb/:projectId/:table` - Create record
- `PATCH /api/nocodb/:projectId/:table/:id` - Update record
- `DELETE /api/nocodb/:projectId/:table/:id` - Delete record

### Updated Endpoints

The following endpoints now use NocoDB for data:

- `GET /api/public/quotes/:id` - Public quote viewing
- `POST /api/public/quotes/:id/track-open` - Quote tracking

## Frontend Changes

### JavaScript Files Updated

1. **`shared/js/nocodb-client.js`** - New NocoDB client utility
2. **`pages/quotes/quotes.js`** - Updated to use NocoDB for quote operations
3. **`pages/quote-view/quote-view.js`** - Updated to use NocoDB for quote viewing

### HTML Files Updated

1. **`pages/quotes/quotes.html`** - Added NocoDB client script
2. **`pages/quote-view/quote-view.html`** - Added NocoDB client script

## Testing

### 1. Run the Test Script

```bash
node test-nocodb-setup.js
```

This will verify:
- Server connectivity
- NocoDB configuration
- API endpoint functionality

### 2. Manual Testing

1. **Start the server**:
   ```bash
   npm start
   ```

2. **Test quote viewing**:
   - Navigate to `/quote-view/[quote-id]`
   - Should load quote data from NocoDB

3. **Test quotes page**:
   - Navigate to `/quotes`
   - Should load quotes from NocoDB

## Troubleshooting

### Common Issues

1. **"NocoDB not configured" error**:
   - Check that all NocoDB environment variables are set
   - Restart the server after adding environment variables

2. **"Quote not found" error**:
   - Verify the quote exists in NocoDB
   - Check NocoDB API key and project ID

3. **Authentication issues**:
   - PocketBase is still used for authentication
   - Check PocketBase configuration

### Debug Information

Access debug information at `/api/config` to see:
- PocketBase configuration status
- NocoDB configuration status
- Server health information

## Migration Strategy

### Phase 1: Setup (Current)
- Configure NocoDB environment variables
- Test with existing data
- Verify all functionality works

### Phase 2: Data Migration
- Export data from PocketBase
- Import data to NocoDB
- Verify data integrity

### Phase 3: Full Migration
- Update all endpoints to use NocoDB
- Remove PocketBase data dependencies
- Keep only authentication in PocketBase

## File Structure

```
├── server.js                    # Updated with NocoDB endpoints
├── shared/js/
│   ├── api-client.js           # PocketBase client (for auth)
│   └── nocodb-client.js        # NocoDB client (for data)
├── pages/quotes/
│   ├── quotes.html             # Updated with NocoDB script
│   └── quotes.js               # Updated to use NocoDB
├── pages/quote-view/
│   ├── quote-view.html         # Updated with NocoDB script
│   └── quote-view.js           # Updated to use NocoDB
├── env.example                 # Updated with NocoDB config
├── test-nocodb-setup.js        # Test script
└── NOCODB_SETUP_README.md      # This file
```

## Support

If you encounter issues:

1. Check the server logs for error messages
2. Run the test script to verify configuration
3. Ensure all environment variables are correctly set
4. Verify NocoDB is accessible and properly configured

The system is designed to gracefully handle configuration issues and fall back to PocketBase when needed.
