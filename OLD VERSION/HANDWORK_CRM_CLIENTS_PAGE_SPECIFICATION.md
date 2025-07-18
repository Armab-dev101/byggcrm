# Handwork CRM - Clients Page Complete Specification

## 🎯 Page Overview

**Clients Page** is a comprehensive client management system that allows users to create, manage, and track client relationships with advanced filtering, status management, and lead source tracking.

## 📱 Page Structure & Layout

### 1. Page Header
```html
<div class="mb-24">
    <h1 class="fs-1-5">Clients</h1>
    <p class="fs-0-9 text-gray">Manage your client database and relationships</p>
</div>
```

### 2. Action Buttons
```html
<div class="mb-24">
    <div class="flex gap-16 mb-16" style="align-items: center;">
        <button class="btn btn-dark" @click="toggleAddForm()">
            <i class="fas fa-plus" style="margin-right: 8px;"></i>
            New Client
        </button>
        <button class="btn btn-light" @click="window.location.href='/archived-clients'">
            <i class="fas fa-archive" style="margin-right: 8px;"></i>
            Archived
        </button>
    </div>
</div>
```

### 3. Advanced Filter Bar
```html
<div class="filter-card mb-12">
    <div class="sidebar-header">
        <h4 class="sidebar-title">
            <i class="fas fa-search" style="margin-right: 8px;"></i>
            Search & Filter Clients
        </h4>
    </div>
    <div class="separator-line"></div>
    <div class="flex filter-bar" style="flex-wrap: nowrap; align-items: flex-end; gap: 16px;">
        <!-- Search Field -->
        <div class="filter-group">
            <label class="fs-0-85">Search</label>
            <input type="text" placeholder="Search clients..." x-model.debounce.300ms="search">
        </div>
        
        <!-- Status Filter -->
        <div class="filter-group">
            <label class="fs-0-85">Status</label>
            <select x-model="statusFilter">
                <option value="">All Status</option>
                <option value="new_lead">New Lead</option>
                <option value="inspection_requested">Inspection Requested</option>
                <option value="inspection_booked">Inspection Booked</option>
                <option value="quote_sent">Quote Sent</option>
                <option value="quote_accepted">Quote Accepted</option>
                <option value="job_completed">Job Completed</option>
                <option value="no_reply">No Reply</option>
                <option value="not_interested">Not Interested</option>
            </select>
        </div>
        
        <!-- Lead Source Filter -->
        <div class="filter-group">
            <label class="fs-0-85">Source</label>
            <select x-model="leadSourceFilter">
                <option value="">All Sources</option>
                <option value="website">Website</option>
                <option value="facebook">Facebook</option>
                <option value="google_ads">Google Ads</option>
                <option value="referral">Referral</option>
                <option value="word_of_mouth">Word of Mouth</option>
                <option value="cold_call">Cold Call</option>
                <option value="other">Other</option>
            </select>
        </div>
        
        <!-- Date Range Filters -->
        <div class="filter-group">
            <label class="fs-0-85">From</label>
            <input type="date" x-model="dateFromFilter">
        </div>
        <div class="filter-group">
            <label class="fs-0-85">To</label>
            <input type="date" x-model="dateToFilter">
        </div>
    </div>
    
    <!-- Active Filters Display -->
    <div x-show="hasActiveFilters" class="flex gap-8">
        <span x-show="statusFilter" class="status-badge">
            <i class="fas fa-flag"></i>
            <span x-text="getStatusLabel(statusFilter)"></span>
            <i class="fas fa-times" @click="statusFilter = ''"></i>
        </span>
        <!-- ... more filter badges -->
    </div>
</div>
```

### 4. Add Client Form (Collapsible)
- **Trigger**: "New Client" button
- **Layout**: 2-column grid form
- **Fields**: Name, Status, Phone, Email, Address, Lead Source
- **Features**: Status selection, lead source tracking

### 5. Clients Table
- **Headers**: Name, Status, Phone, Email, Address, Created
- **Features**: Sortable columns, status badges, inline status editing
- **Empty State**: Shows when no clients exist

## 🎨 Design System

### Status Colors
```css
/* Client Status Colors */
--status-new-lead: #1E40AF;              /* Blue */
--status-inspection-requested: #B45309;  /* Orange */
--status-inspection-booked: #7C2D12;     /* Red */
--status-quote-sent: #3B82F6;            /* Blue */
--status-quote-accepted: #10B981;        /* Green */
--status-job-completed: #16A34A;         /* Green */
--status-no-reply: #6B7280;              /* Gray */
--status-not-interested: #DC2626;        /* Red */

/* Status Badge Styling */
.status-badge {
    padding: 4px 8px;
    border-radius: 4px;
    font-size: 0.8rem;
    font-weight: 500;
    display: inline-flex;
    align-items: center;
    gap: 4px;
}
```

### Filter Card Styling
```css
.filter-card {
    background: var(--table-bg);
    border-radius: var(--border-radius);
    border: 1px solid var(--border-dark);
    padding: 16px;
}

.filter-group {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1;
    min-width: 0;
}

.filter-group label {
    color: var(--text-gray);
    font-weight: 500;
    font-size: 0.85rem;
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function clientsApp() {
    const pb = window.authManager.pb;
    
    return {
        // State Variables
        clients: [],
        search: '',
        sortField: 'name',
        sortDirection: 'asc',
        isAdding: false,
        newClient: { 
            name: '', 
            email: '', 
            phone: '', 
            address: '', 
            status: 'new_lead', 
            leadSource: 'word_of_mouth' 
        },
        
        // Filter State
        statusFilter: '',
        leadSourceFilter: '',
        dateFromFilter: '',
        dateToFilter: '',
        
        // Methods
        async init() { ... },
        async fetchClients() { ... },
        get filteredClients() { ... },
        get hasActiveFilters() { ... },
        clearFilters() { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Advanced Filtering
```javascript
get filteredClients() {
    let filtered = this.clients;
    
    // Search filter
    if (this.search) {
        const s = this.search.toLowerCase();
        filtered = filtered.filter(c => 
            c.name.toLowerCase().includes(s) ||
            (c.email || '').toLowerCase().includes(s) ||
            (c.address || '').toLowerCase().includes(s) ||
            this.getStatusLabel(c.status).toLowerCase().includes(s)
        );
    }
    
    // Status filter
    if (this.statusFilter) {
        filtered = filtered.filter(c => c.status === this.statusFilter);
    }
    
    // Lead source filter
    if (this.leadSourceFilter) {
        filtered = filtered.filter(c => c.lead_source === this.leadSourceFilter);
    }
    
    // Date range filter
    if (this.dateFromFilter || this.dateToFilter) {
        // ... date filtering logic
    }
    
    return filtered;
}
```

#### 2. Status Management
```javascript
getStatusLabel(status) {
    const statusMap = {
        'new_lead': 'New Lead',
        'inspection_requested': 'Inspection Requested',
        'inspection_booked': 'Inspection Booked',
        'quote_sent': 'Quote Sent',
        'quote_accepted': 'Quote Accepted',
        'job_completed': 'Job Completed',
        'no_reply': 'No Reply',
        'not_interested': 'Not Interested'
    };
    return statusMap[status] || status;
}

getStatusClass(status) {
    const classMap = {
        'new_lead': 'status-new-lead',
        'inspection_requested': 'status-inspection-requested',
        'inspection_booked': 'status-inspection-booked',
        'quote_sent': 'status-quote-sent',
        'quote_accepted': 'status-quote-accepted',
        'job_completed': 'status-job-completed',
        'no_reply': 'status-no-reply',
        'not_interested': 'status-not-interested'
    };
    return classMap[status] || 'status-new-lead';
}
```

#### 3. Lead Source Management
```javascript
getLeadSourceLabel(source) {
    const sourceMap = {
        'website': 'Website',
        'facebook': 'Facebook',
        'google_ads': 'Google Ads',
        'referral': 'Referral',
        'word_of_mouth': 'Word of Mouth',
        'cold_call': 'Cold Call',
        'other': 'Other'
    };
    return sourceMap[source] || source;
}
```

## 📊 Data Structure

### Client Object
```javascript
{
    id: string,                    // Unique identifier
    name: string,                  // Client name (required)
    email: string,                 // Email address
    phone: string,                 // Phone number
    address: string,               // Physical address
    status: string,                // Current status
    lead_source: string,           // How they found us
    assigned_employee: string,     // Assigned employee ID
    company: string,               // Company reference
    archived: boolean,             // Archive status
    created: date,                 // Creation timestamp
    updated: date                  // Last update timestamp
}
```

### Database Schema (PocketBase)
```sql
CREATE TABLE clients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    phone TEXT,
    address TEXT,
    status TEXT DEFAULT 'new_lead',
    lead_source TEXT DEFAULT 'word_of_mouth',
    assigned_employee TEXT REFERENCES users(id),
    company TEXT REFERENCES companies(id),
    archived BOOLEAN DEFAULT FALSE,
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Adding New Clients
1. Click "New Client" button
2. Fill out form fields:
   - **Name** (required): Client full name
   - **Status**: Current relationship status
   - **Phone**: Contact number
   - **Email**: Email address
   - **Address**: Physical address
   - **Lead Source**: How they found the company
3. Click "Save Client"

### 2. Filtering Clients
1. **Search**: Type in search box (searches name, email, address, status)
2. **Status Filter**: Select specific status from dropdown
3. **Lead Source Filter**: Filter by how clients found the company
4. **Date Range**: Filter by creation date range
5. **Clear Filters**: Remove all active filters

### 3. Status Management
1. Click on status badge in client row
2. Select new status from dropdown
3. Status updates immediately in database
4. Visual feedback with color-coded badges

### 4. Client Navigation
1. Click on client row to view details
2. Navigate to individual client page
3. View client history and quotes

## 🎨 UI Components

### 1. Status Badges
```html
<span class="status-badge" :class="getStatusClass(client.status)">
    <i class="fas fa-flag"></i>
    <span x-text="getStatusLabel(client.status)"></span>
</span>
```

### 2. Filter Badges
```html
<span x-show="statusFilter" class="status-badge" style="background: var(--light-purple);">
    <i class="fas fa-flag"></i>
    <span x-text="getStatusLabel(statusFilter)"></span>
    <i class="fas fa-times" @click="statusFilter = ''"></i>
</span>
```

### 3. Clients Table
```html
<div class="client-list-container">
    <!-- Header -->
    <div class="client-list-header client-grid">
        <div @click="sortBy('name')" style="cursor: pointer;">
            Name
            <i class="fas" :class="getSortIcon('name')"></i>
        </div>
        <div @click="sortBy('status')" style="cursor: pointer;">
            Status
            <i class="fas" :class="getSortIcon('status')"></i>
        </div>
        <!-- ... more headers -->
    </div>
    
    <!-- Rows -->
    <div class="client-list-body">
        <template x-for="client in filteredClients" :key="client.id">
            <div class="client-list-row client-grid" @click="openCustomerPage(client.id)">
                <!-- Client data with status badges -->
            </div>
        </template>
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **User Input** → Alpine.js State → PocketBase API → Database
2. **Filter Changes** → Computed filteredClients → UI Update
3. **Status Updates** → Direct API Call → Database → UI Update

### Key State Variables
```javascript
// Client Data
clients: []                      // All clients from database
filteredClients: computed        // Filtered and sorted clients

// UI State
isAdding: false                  // Add form visibility
search: ''                       // Search query
sortField: 'name'               // Current sort field
sortDirection: 'asc'            // Sort direction

// Filter State
statusFilter: ''                 // Status filter value
leadSourceFilter: ''            // Lead source filter value
dateFromFilter: ''              // Date range start
dateToFilter: ''                // Date range end

// Form Data
newClient: {...}                 // New client form data
```

## 📱 Responsive Design

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .filter-bar {
        flex-direction: column;
        gap: 12px;
    }
    
    .filter-group {
        width: 100%;
    }
    
    .client-grid {
        grid-template-columns: 1fr;
        gap: 8px;
    }
    
    .status-badge {
        font-size: 0.7rem;
        padding: 2px 6px;
    }
}
```

## 🔐 Security & Validation

### Input Validation
```javascript
async saveNewClient() {
    if (!this.newClient.name) {
        alert('Client name is required.');
        return;
    }
    
    // Email validation
    if (this.newClient.email && !this.isValidEmail(this.newClient.email)) {
        alert('Please enter a valid email address.');
        return;
    }
}
```

### Data Sanitization
```javascript
// Remove system fields before save
const dataToSave = { ...this.newClient };
delete dataToSave.id;
delete dataToSave.created;
delete dataToSave.updated;
```

## 🚀 Performance Optimizations

### 1. Debounced Search
```html
<input x-model.debounce.300ms="search">
```

### 2. Efficient Filtering
```javascript
// Computed property for filtered results
get filteredClients() {
    // Only recalculate when dependencies change
}
```

### 3. Archive System
```javascript
// Only fetch non-archived clients by default
filter: 'archived != true'
```

## 🎯 Error Handling

### User Feedback
```javascript
try {
    await pb.collection('clients').create(data);
    // Success handling
} catch (error) {
    console.error('Failed to save new client:', error);
    alert('Error: Could not save the new client.');
}
```

### Graceful Degradation
```javascript
// Fallback for missing data
getStatusLabel(status) {
    return statusMap[status] || status || 'Unknown';
}
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Page header with title and description
- [ ] Action buttons (New Client, Archived)
- [ ] Advanced filter bar with multiple filters
- [ ] Add client form with validation
- [ ] Clients table with sortable headers
- [ ] Status badges and interactive elements
- [ ] Empty state handling

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Client CRUD operations
- [ ] Advanced filtering system
- [ ] Status management
- [ ] Lead source tracking
- [ ] Date range filtering
- [ ] Search functionality
- [ ] Sorting system

### CSS Styling
- [ ] Status badge color system
- [ ] Filter card styling
- [ ] Responsive grid layouts
- [ ] Form field styling
- [ ] Table styling
- [ ] Mobile adaptations

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] Menu integration
- [ ] Navigation to client details
- [ ] Archive system integration

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Clients page with all its advanced filtering, status management, and client relationship tracking functionality. 