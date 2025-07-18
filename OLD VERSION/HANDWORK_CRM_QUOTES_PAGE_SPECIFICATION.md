# Handwork CRM - Quotes Page Complete Specification

## 🎯 Page Overview

**Quotes Page** is a comprehensive quote management system that provides overview, filtering, and management of all quotes with real-time statistics, advanced filtering, and quick actions for quote lifecycle management.

## 📱 Page Structure & Layout

### 1. Page Header
```html
<div class="mb-24">
    <h1 class="fs-1-5">Quotes</h1>
    <p class="fs-0-9 text-gray">Manage your quotes and proposals</p>
</div>
```

### 2. Action Buttons
```html
<div class="mb-24">
    <div class="flex gap-16 mb-16" style="align-items: center;">
        <button class="btn btn-dark" @click="createQuote()">
            <i class="fas fa-plus" style="margin-right: 8px;"></i>
            New Quote
        </button>
    </div>
</div>
```

### 3. Quote Summary Statistics
```html
<div class="card mb-24">
    <div style="padding: 24px;">
        <div class="sidebar-header mb-24">
            <h3 class="sidebar-title">
                <i class="fas fa-chart-bar sidebar-icon"></i>
                Quote Summary
            </h3>
        </div>
        
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 24px;">
            <!-- Draft Quotes -->
            <div class="info-item">
                <div class="info-with-icon">
                    <i class="info-icon fas fa-file-alt text-blue"></i>
                    <div class="info-content">
                        <div class="info-label">DRAFT</div>
                        <div class="info-value">
                            <div class="fs-1-15" x-text="filteredSummary.draftCount" style="font-weight: 600;"></div>
                            <div class="fs-0-9 text-gray" x-text="formatCurrency(filteredSummary.draftSum)"></div>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Sent Quotes -->
            <div class="info-item">
                <div class="info-with-icon">
                    <i class="info-icon fas fa-paper-plane text-orange"></i>
                    <div class="info-content">
                        <div class="info-label">SENT</div>
                        <div class="info-value">
                            <div class="fs-1-15" x-text="filteredSummary.sentCount" style="font-weight: 600;"></div>
                            <div class="fs-0-9 text-gray" x-text="formatCurrency(filteredSummary.sentSum)"></div>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Viewed Quotes -->
            <div class="info-item">
                <div class="info-with-icon">
                    <i class="info-icon fas fa-eye text-gray"></i>
                    <div class="info-content">
                        <div class="info-label">VIEWED</div>
                        <div class="info-value">
                            <div class="fs-1-15" x-text="filteredSummary.viewedCount" style="font-weight: 600;"></div>
                            <div class="fs-0-9 text-gray" x-text="formatCurrency(filteredSummary.viewedSum)"></div>
                        </div>
                    </div>
                </div>
            </div>
            
            <!-- Accepted Quotes -->
            <div class="info-item">
                <div class="info-with-icon">
                    <i class="info-icon fas fa-check-circle text-green"></i>
                    <div class="info-content">
                        <div class="info-label">ACCEPTED</div>
                        <div class="info-value">
                            <div class="fs-1-15" x-text="filteredSummary.acceptedCount" style="font-weight: 600;"></div>
                            <div class="fs-0-9 text-gray" x-text="formatCurrency(filteredSummary.acceptedSum)"></div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    </div>
</div>
```

### 4. Advanced Filter Bar
```html
<div class="filter-card mb-12">
    <div class="sidebar-header">
        <h4 class="sidebar-title">
            <i class="fas fa-search" style="margin-right: 8px;"></i>
            Search & Filter Quotes
        </h4>
    </div>
    <div class="separator-line"></div>
    <div class="flex filter-bar" style="flex-wrap: nowrap; align-items: flex-end; gap: 16px;">
        <!-- Search Field -->
        <div class="filter-group">
            <label class="fs-0-85">Search</label>
            <input type="text" placeholder="Search quotes..." x-model.debounce.300ms="search">
        </div>
        
        <!-- Status Filter -->
        <div class="filter-group">
            <label class="fs-0-85">Status</label>
            <select x-model="statusFilter">
                <option value="">All Status</option>
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
            </select>
        </div>
        
        <!-- Viewed Filter -->
        <div class="filter-group">
            <label class="fs-0-85">Viewed</label>
            <select x-model="viewedFilter">
                <option value="">All</option>
                <option value="viewed">Viewed</option>
                <option value="not_viewed">Not viewed</option>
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

### 5. Quotes Table
- **Headers**: Title, Client, Status, Amount, Date, Actions
- **Features**: Sortable columns, status badges, quick actions
- **Empty State**: Shows when no quotes exist

## 🎨 Design System

### Status Colors
```css
/* Quote Status Colors */
--status-draft: #6B7280;         /* Gray */
--status-sent: #F59E0B;          /* Orange */
--status-accepted: #10B981;      /* Green */
--status-rejected: #DC2626;      /* Red */
--status-viewed: #3B82F6;        /* Blue */

/* Summary Card Colors */
.text-blue { color: #3b82f6 !important; }    /* Draft */
.text-orange { color: #f59e0b !important; }  /* Sent */
.text-gray { color: #6b7280 !important; }    /* Viewed */
.text-green { color: #10b981 !important; }   /* Accepted */
```

### Summary Card Styling
```css
.info-item {
    background: var(--section-bg);
    border-radius: var(--border-radius);
    padding: 16px;
    border: 1px solid var(--border-dark);
}

.info-with-icon {
    display: flex;
    align-items: center;
    gap: 12px;
}

.info-icon {
    font-size: 1.5rem;
    width: 40px;
    height: 40px;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    background: var(--table-bg);
}

.info-content {
    flex: 1;
}

.info-label {
    font-size: 0.8rem;
    color: var(--text-gray);
    font-weight: 500;
    margin-bottom: 4px;
}

.info-value {
    display: flex;
    flex-direction: column;
    gap: 2px;
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function quotesApp() {
    const pb = window.authManager.pb;
    
    return {
        // State Variables
        quotes: [],
        search: '',
        sortField: 'date',
        sortDirection: 'desc',
        
        // Filter State
        statusFilter: '',
        dateFromFilter: '',
        dateToFilter: '',
        minAmountFilter: '',
        maxAmountFilter: '',
        viewedFilter: '',
        
        // Methods
        async init() { ... },
        async fetchQuotes() { ... },
        get filteredQuotes() { ... },
        get filteredSummary() { ... },
        get hasActiveFilters() { ... },
        clearFilters() { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Quote Statistics
```javascript
get filteredSummary() {
    const filtered = this.filteredQuotes;
    
    return {
        draftCount: filtered.filter(q => q.status === 'draft').length,
        draftSum: filtered.filter(q => q.status === 'draft')
            .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
        sentCount: filtered.filter(q => q.status === 'sent').length,
        sentSum: filtered.filter(q => q.status === 'sent')
            .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
        viewedCount: filtered.filter(q => q.viewed_at).length,
        viewedSum: filtered.filter(q => q.viewed_at)
            .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
        acceptedCount: filtered.filter(q => q.status === 'accepted').length,
        acceptedSum: filtered.filter(q => q.status === 'accepted')
            .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0)
    };
}
```

#### 2. Advanced Filtering
```javascript
get filteredQuotes() {
    let filtered = this.quotes;
    
    // Search filter
    if (this.search) {
        const s = this.search.toLowerCase();
        filtered = filtered.filter(q => 
            q.title.toLowerCase().includes(s) ||
            q.id.toLowerCase().includes(s) ||
            (q.expand?.client?.name || '').toLowerCase().includes(s)
        );
    }
    
    // Status filter
    if (this.statusFilter) {
        filtered = filtered.filter(q => 
            (q.status || 'draft').toLowerCase() === this.statusFilter.toLowerCase()
        );
    }
    
    // Viewed filter
    if (this.viewedFilter === 'viewed') {
        filtered = filtered.filter(q => !!q.viewed_at);
    } else if (this.viewedFilter === 'not_viewed') {
        filtered = filtered.filter(q => !q.viewed_at);
    }
    
    // Date range filter
    if (this.dateFromFilter || this.dateToFilter) {
        // ... date filtering logic
    }
    
    return filtered;
}
```

#### 3. Status Management
```javascript
getStatusLabel(status) {
    const statusMap = {
        'draft': 'Draft',
        'sent': 'Sent',
        'accepted': 'Accepted',
        'rejected': 'Rejected'
    };
    return statusMap[status] || status;
}

getStatusClass(status) {
    const classMap = {
        'draft': 'status-draft',
        'sent': 'status-sent',
        'accepted': 'status-accepted',
        'rejected': 'status-rejected'
    };
    return classMap[status] || 'status-draft';
}
```

## 📊 Data Structure

### Quote Object
```javascript
{
    id: string,                    // Unique identifier
    title: string,                 // Quote title
    client: string,                // Client reference
    status: string,                // Current status
    total_inc_vat: number,         // Total amount including VAT
    quote_date: date,              // Quote date
    expiry_date: date,             // Expiry date
    viewed_at: date,               // When quote was viewed
    line_items: array,             // Quote line items
    terms_conditions: string,      // Terms and conditions
    project_description: string,   // Project description
    company: string,               // Company reference
    created: date,                 // Creation timestamp
    updated: date                  // Last update timestamp
}
```

### Database Schema (PocketBase)
```sql
CREATE TABLE quotes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    client TEXT REFERENCES clients(id),
    status TEXT DEFAULT 'draft',
    total_inc_vat REAL DEFAULT 0,
    quote_date TEXT,
    expiry_date TEXT,
    viewed_at TEXT,
    line_items JSON,
    terms_conditions TEXT,
    project_description TEXT,
    company TEXT REFERENCES companies(id),
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Creating New Quotes
1. Click "New Quote" button
2. Navigate to quote creation page
3. Fill out quote details
4. Save and optionally send

### 2. Filtering Quotes
1. **Search**: Type in search box (searches title, ID, client name)
2. **Status Filter**: Select specific status from dropdown
3. **Viewed Filter**: Filter by viewed/not viewed status
4. **Date Range**: Filter by creation date range
5. **Clear Filters**: Remove all active filters

### 3. Quote Management
1. **View Quote**: Click on quote row to view details
2. **Duplicate Quote**: Create copy of existing quote
3. **Delete Quote**: Remove quote from system
4. **Status Updates**: Track quote lifecycle

### 4. Statistics Overview
- **Real-time Summary**: Shows counts and totals for each status
- **Filtered Statistics**: Updates based on active filters
- **Currency Formatting**: Proper currency display

## 🎨 UI Components

### 1. Summary Cards
```html
<div class="info-item">
    <div class="info-with-icon">
        <i class="info-icon fas fa-file-alt text-blue"></i>
        <div class="info-content">
            <div class="info-label">DRAFT</div>
            <div class="info-value">
                <div class="fs-1-15" x-text="filteredSummary.draftCount"></div>
                <div class="fs-0-9 text-gray" x-text="formatCurrency(filteredSummary.draftSum)"></div>
            </div>
        </div>
    </div>
</div>
```

### 2. Status Badges
```html
<span class="status-badge" :class="getStatusClass(quote.status)">
    <i class="fas fa-flag"></i>
    <span x-text="getStatusLabel(quote.status)"></span>
</span>
```

### 3. Quotes Table
```html
<div class="quote-list-container">
    <!-- Header -->
    <div class="quote-list-header quote-grid">
        <div @click="sortBy('title')" style="cursor: pointer;">
            Title
            <i class="fas" :class="getSortIcon('title')"></i>
        </div>
        <div @click="sortBy('client')" style="cursor: pointer;">
            Client
            <i class="fas" :class="getSortIcon('client')"></i>
        </div>
        <div @click="sortBy('status')" style="cursor: pointer;">
            Status
            <i class="fas" :class="getSortIcon('status')"></i>
        </div>
        <div @click="sortBy('amount')" style="cursor: pointer;">
            Amount
            <i class="fas" :class="getSortIcon('amount')"></i>
        </div>
        <div @click="sortBy('date')" style="cursor: pointer;">
            Date
            <i class="fas" :class="getSortIcon('date')"></i>
        </div>
        <div>Actions</div>
    </div>
    
    <!-- Rows -->
    <div class="quote-list-body">
        <template x-for="quote in filteredQuotes" :key="quote.id">
            <div class="quote-list-row quote-grid">
                <!-- Quote data with status badges and actions -->
            </div>
        </template>
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **User Input** → Alpine.js State → PocketBase API → Database
2. **Filter Changes** → Computed filteredQuotes → UI Update
3. **Statistics Update** → Computed filteredSummary → Summary Cards Update

### Key State Variables
```javascript
// Quote Data
quotes: []                        // All quotes from database
filteredQuotes: computed          // Filtered and sorted quotes
filteredSummary: computed         // Statistics based on filtered quotes

// UI State
search: ''                        // Search query
sortField: 'date'                // Current sort field
sortDirection: 'desc'            // Sort direction

// Filter State
statusFilter: ''                  // Status filter value
viewedFilter: ''                 // Viewed filter value
dateFromFilter: ''               // Date range start
dateToFilter: ''                 // Date range end
minAmountFilter: ''              // Minimum amount filter
maxAmountFilter: ''              // Maximum amount filter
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
    
    .quote-grid {
        grid-template-columns: 1fr;
        gap: 8px;
    }
    
    .info-item {
        padding: 12px;
    }
    
    .info-with-icon {
        flex-direction: column;
        text-align: center;
    }
}
```

## 🔐 Security & Validation

### Authentication Check
```javascript
async fetchQuotes() {
    try {
        if (!pb.authStore.isValid) {
            await window.authManager.authenticate();
        }
        
        this.quotes = await pb.collection('quotes').getFullList({ 
            sort: '-created',
            expand: 'client'
        });
    } catch (error) {
        if (error.status === 401) {
            window.location.href = '/login';
            return;
        }
        this.quotes = [];
    }
}
```

### Data Validation
```javascript
// Currency formatting with fallback
function formatCurrency(value, currency = null) {
    if (currency) {
        return new Intl.NumberFormat('nb-NO', { 
            style: 'currency', 
            currency: currency 
        }).format(value || 0);
    }
    const formatter = getCurrencyFormatter();
    return formatter(value);
}
```

## 🚀 Performance Optimizations

### 1. Debounced Search
```html
<input x-model.debounce.300ms="search">
```

### 2. Efficient Filtering
```javascript
// Computed properties for filtered results
get filteredQuotes() {
    // Only recalculate when dependencies change
}

get filteredSummary() {
    // Calculate statistics based on filtered quotes
}
```

### 3. Lazy Loading
- Quotes loaded on page initialization
- Client data expanded in single request
- No pagination (suitable for typical quote volumes)

## 🎯 Error Handling

### User Feedback
```javascript
try {
    await pb.collection('quotes').create(data);
    // Success handling
} catch (error) {
    console.error('Failed to create quote:', error);
    alert('Error: Could not create the quote.');
}
```

### Graceful Degradation
```javascript
// Fallback currency formatter
const getCurrencyFormatter = () => {
    if (window.currencyManager) {
        return window.currencyManager.createFormatter();
    }
    return (value) => {
        if (typeof value !== 'number') return 'kr 0,00';
        return new Intl.NumberFormat('nb-NO', { 
            style: 'currency', 
            currency: 'NOK' 
        }).format(value).replace('NOK', 'kr').replace(/\s+kr$/, ' kr');
    };
};
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Page header with title and description
- [ ] Action button (New Quote)
- [ ] Quote summary statistics cards
- [ ] Advanced filter bar with multiple filters
- [ ] Quotes table with sortable headers
- [ ] Status badges and interactive elements
- [ ] Empty state handling

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Quote CRUD operations
- [ ] Advanced filtering system
- [ ] Statistics calculation
- [ ] Status management
- [ ] Viewed tracking
- [ ] Date range filtering
- [ ] Search functionality
- [ ] Sorting system

### CSS Styling
- [ ] Summary card styling
- [ ] Status badge color system
- [ ] Filter card styling
- [ ] Responsive grid layouts
- [ ] Table styling
- [ ] Mobile adaptations

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] Currency formatting
- [ ] Menu integration
- [ ] Navigation to quote details
- [ ] Client data expansion

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Quotes page with all its statistics, filtering, and quote management functionality. 