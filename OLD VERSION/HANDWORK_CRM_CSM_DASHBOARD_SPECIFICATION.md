# Handwork CRM - CSM Dashboard Page Complete Specification

## 🎯 Page Overview

**CSM Dashboard** is a comprehensive Customer Success Management interface that provides role-based access control, real-time statistics, client management, company overview, and activity tracking for CSM employees and managers.

## 📱 Page Structure & Layout

### 1. Page Header with Actions
```html
<div class="mb-24">
    <div class="flex gap-16 align-items-center" style="justify-content: space-between; flex-wrap: wrap;">
        <div>
            <h1 class="fs-1-5">CSM Dashboard</h1>
            <p class="fs-0-9 text-gray">Customer Success Management - Manage clients and track activities</p>
        </div>
        <div class="flex gap-16">
            <button class="btn btn-dark" @click="goTo('/employee-clients')">
                <i class="fas fa-users"></i> View All Clients
            </button>
            <button class="btn btn-light" @click="goTo('/clients')">
                <i class="fas fa-plus"></i> New Client
            </button>
            <button class="btn btn-light" @click="goTo('/master-map')">
                <i class="fas fa-map-marked-alt"></i> Master Map
            </button>
        </div>
    </div>
</div>
```

### 2. CSM Statistics Section
```html
<h2 class="fs-1-3" x-text="userRole === 'manager' ? 'Company Overview' : 'My Overview'"></h2>
<div class="flex gap-16 mb-48">
    <!-- Total Clients -->
    <div class="card info-item" style="flex: 1; min-width: 0;">
        <div class="info-with-icon">
            <i class="info-icon fas fa-user-friends" style="color: var(--light-purple);"></i>
            <div class="info-content">
                <div class="info-label" x-text="userRole === 'manager' ? 'TOTAL CLIENTS' : 'MY CLIENTS'"></div>
                <div class="info-value fs-1-3 font-thin" x-text="stats.myClients">0</div>
            </div>
        </div>
    </div>
    
    <!-- Pending Tasks -->
    <div class="card info-item" style="flex: 1; min-width: 0;">
        <div class="info-with-icon">
            <i class="info-icon fas fa-tasks" style="color: var(--light-purple);"></i>
            <div class="info-content">
                <div class="info-label" x-text="userRole === 'manager' ? 'PENDING TASKS' : 'MY PENDING TASKS'"></div>
                <div class="info-value fs-1-3 font-thin" x-text="stats.pendingTasks">0</div>
            </div>
        </div>
    </div>
    
    <!-- Recent Comments -->
    <div class="card info-item" style="flex: 1; min-width: 0;">
        <div class="info-with-icon">
            <i class="info-icon fas fa-comments" style="color: var(--light-purple);"></i>
            <div class="info-content">
                <div class="info-label" x-text="userRole === 'manager' ? 'TOTAL COMMENTS' : 'RECENT COMMENTS'"></div>
                <div class="info-value fs-1-3 font-thin" x-text="stats.recentComments">0</div>
            </div>
        </div>
    </div>
    
    <!-- Conversion Rate -->
    <div class="card info-item" style="flex: 1; min-width: 0;">
        <div class="info-with-icon">
            <i class="info-icon fas fa-chart-line" style="color: var(--light-purple);"></i>
            <div class="info-content">
                <div class="info-label" x-text="userRole === 'manager' ? 'COMPANY CONVERSION' : 'MY CONVERSION RATE'"></div>
                <div class="info-value fs-1-3 font-thin" x-text="stats.conversionRate + '%'">0%</div>
            </div>
        </div>
    </div>
</div>
```

### 3. Companies Table Section
```html
<div class="card mb-24">
    <div style="overflow: hidden; border-radius: var(--border-radius);">
        <div class="client-list-header client-grid" style="grid-template-columns: 2fr 1.2fr 2fr 1.5fr 1fr 2.2fr 1.2fr 1.5fr;">
            <div>Company Name</div>
            <div>Phone</div>
            <div>Email</div>
            <div>Owner</div>
            <div>Employees</div>
            <div>Job Types</div>
            <div>Rates</div>
            <div>Service Area</div>
        </div>
        <div class="client-list-body">
            <template x-if="companies.length === 0">
                <div class="empty-state" style="padding: 32px; text-align: center;">
                    <i class="fas fa-building" style="font-size: 2rem; color: var(--text-gray); margin-bottom: 16px;"></i>
                    <p class="fs-0-9 text-gray">No companies found.</p>
                </div>
            </template>
            <template x-for="company in companies" :key="company.id">
                <div class="client-list-row client-grid" 
                     style="grid-template-columns: 2fr 1.2fr 2fr 1.5fr 1fr 2.2fr 1.2fr 1.5fr; cursor: pointer;" 
                     @click="window.location.href='company?id=' + company.id">
                    <div x-text="company.name"></div>
                    <div x-text="company.phone"></div>
                    <div x-text="company.email"></div>
                    <div x-text="company.owner"></div>
                    <div x-text="company.employees"></div>
                    <div x-text="company.job_types"></div>
                    <div x-text="company.rates"></div>
                    <div x-text="company.service_area_text"></div>
                </div>
            </template>
        </div>
    </div>
</div>
```

### 4. Clients Section
```html
<h2 class="fs-1-3" x-text="userRole === 'manager' ? 'All Active Clients' : 'My Active Clients'"></h2>
<div class="card mb-24">
    <template x-if="myClients.length === 0">
        <div class="empty-state">
            <i class="fas fa-users"></i>
            <p class="fs-0-9 text-gray" x-text="userRole === 'manager' ? 'No clients found.' : 'No clients assigned to you yet.'"></p>
        </div>
    </template>
    <template x-for="client in myClients" :key="client.id">
        <div class="client-item" @click="viewClient(client.id)" style="cursor: pointer;">
            <div class="flex gap-16" style="align-items: center; padding: 16px; border-bottom: 1px solid var(--border-dark);">
                <div style="flex: 1;">
                    <h4 class="fs-1-15" x-text="client.name" style="margin-bottom: 4px;"></h4>
                    <p class="fs-0-8 text-gray" x-text="client.phone + ' • ' + client.email"></p>
                </div>
                <div class="flex gap-8" style="align-items: center;">
                    <span class="status-badge" :class="getStatusClass(client.status)" x-text="getStatusLabel(client.status)"></span>
                    <i class="fas fa-chevron-right" style="color: var(--text-gray);"></i>
                </div>
            </div>
        </div>
    </template>
</div>
```

### 5. Recent Activity Section
```html
<div class="flex gap-16 align-items-center mb-16" style="justify-content: space-between;">
    <h2 class="fs-1-3">Recent Activity</h2>
    <div class="flex gap-8">
        <button class="filter-btn fs-0-8" 
                :class="{ 'active': activityFilter === 'all' }"
                @click="setActivityFilter('all')">
            All
        </button>
        <button class="filter-btn fs-0-8" 
                :class="{ 'active': activityFilter === 'clients' }"
                @click="setActivityFilter('clients')">
            <i class="fas fa-users"></i> Clients
        </button>
        <button class="filter-btn fs-0-8" 
                :class="{ 'active': activityFilter === 'comments' }"
                @click="setActivityFilter('comments')">
            <i class="fas fa-comments"></i> Comments
        </button>
        <button class="filter-btn fs-0-8" 
                :class="{ 'active': activityFilter === 'quotes' }"
                @click="setActivityFilter('quotes')">
            <i class="fas fa-file-invoice"></i> Quotes
        </button>
    </div>
</div>
<div class="card">
    <template x-if="filteredRecentActivity.length === 0">
        <div class="empty-state">
            <i class="fas fa-clock"></i>
            <p class="fs-0-9 text-gray" x-text="getEmptyStateMessage()"></p>
        </div>
    </template>
    <template x-for="(activity, index) in filteredRecentActivity" :key="activity.id">
        <div class="activity-item" 
             @click="navigateToActivity(activity)" 
             style="cursor: pointer; transition: background-color 0.2s ease;">
            <div class="flex gap-16" style="align-items: center;">
                <div :class="`activity-${activity.type}`" style="font-size: 1rem; width: 20px; text-align: center;">
                    <i class="fas" :class="getActivityIcon(activity.type)"></i>
                </div>
                <div style="flex: 1;">
                    <div class="fs-0-9" x-text="activity.description"></div>
                    <div class="fs-0-8 text-gray" x-text="getTimeAgo(activity.created)"></div>
                </div>
            </div>
        </div>
    </template>
</div>
```

## 🎨 Design System

### Statistics Card Styling
```css
.info-item {
    background: var(--table-bg);
    border-radius: var(--border-radius);
    border: 1px solid var(--border-dark);
    padding: 16px;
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
    background: var(--section-bg);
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
    color: var(--text-white);
    font-weight: 600;
}
```

### Activity Filter Styling
```css
.filter-btn {
    padding: 6px 12px;
    background: var(--table-bg);
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    color: var(--text-gray);
    cursor: pointer;
    font-size: 0.8rem;
    transition: all 0.2s ease;
}

.filter-btn:hover {
    background: var(--border-dark);
    color: var(--text-white);
}

.filter-btn.active {
    background: var(--light-purple);
    color: var(--text-white);
    border-color: var(--light-purple);
}
```

### Activity Item Styling
```css
.activity-item {
    padding: 12px 16px;
    border-bottom: 1px solid var(--border-dark);
    transition: background-color 0.2s ease;
}

.activity-item:hover {
    background: var(--border-dark);
}

.activity-item:last-child {
    border-bottom: none;
}

.activity-clients { color: #3b82f6; }
.activity-comments { color: #10b981; }
.activity-quotes { color: #f59e0b; }
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function csmDashboard() {
    const pb = window.authManager.pb;
    
    return {
        // State Variables
        userRole: 'employee',
        stats: {
            myClients: 0,
            pendingTasks: 0,
            recentComments: 0,
            conversionRate: 0
        },
        myClients: [],
        companies: [],
        recentActivity: [],
        activityFilter: 'all',
        
        // Methods
        async init() { ... },
        async checkCSMAccess() { ... },
        async loadUserRole() { ... },
        async fetchStats() { ... },
        async fetchMyClients() { ... },
        async fetchCompanies() { ... },
        async fetchRecentActivity() { ... },
        get filteredRecentActivity() { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Access Control
```javascript
async checkCSMAccess() {
    try {
        const user = pb.authStore.model;
        if (!user) {
            window.location.href = '/';
            return false;
        }
        
        const userType = user.user_type;
        
        if (userType !== 'csm' && userType !== 'admin') {
            window.location.href = '/';
            return false;
        }
        
        return true;
    } catch (error) {
        console.error('Error checking CSM access:', error);
        window.location.href = '/';
        return false;
    }
}
```

#### 2. Role-Based Statistics
```javascript
async fetchStats() {
    try {
        const currentUser = pb.authStore.model;
        if (!currentUser) return;
        
        // Fetch clients based on user role
        let clients;
        if (this.userRole === 'manager') {
            clients = await pb.collection('clients').getFullList();
        } else {
            clients = await pb.collection('clients').getFullList({
                filter: `assigned_employee = "${currentUser.id}"`
            });
        }
        this.stats.myClients = clients.length;
        
        // Calculate pending tasks
        const pendingClients = clients.filter(c => 
            ['new_lead', 'inspection_requested', 'quote_sent'].includes(c.status)
        );
        this.stats.pendingTasks = pendingClients.length;
        
        // Fetch comments based on user role
        let comments;
        if (this.userRole === 'manager') {
            comments = await pb.collection('client_comments').getFullList({
                sort: '-created',
                perPage: 10
            });
        } else {
            comments = await pb.collection('client_comments').getFullList({
                filter: `employee = "${currentUser.id}"`,
                sort: '-created',
                perPage: 10
            });
        }
        this.stats.recentComments = comments.length;
        
        // Calculate conversion rate
        let acceptedQuotes, totalQuotes;
        if (this.userRole === 'manager') {
            acceptedQuotes = await pb.collection('quotes').getFullList({
                filter: `status = "accepted"`,
                expand: 'client'
            });
            totalQuotes = await pb.collection('quotes').getFullList({
                expand: 'client'
            });
        } else {
            acceptedQuotes = await pb.collection('quotes').getFullList({
                filter: `status = "accepted" && client.assigned_employee = "${currentUser.id}"`,
                expand: 'client'
            });
            totalQuotes = await pb.collection('quotes').getFullList({
                filter: `client.assigned_employee = "${currentUser.id}"`,
                expand: 'client'
            });
        }
        
        this.stats.conversionRate = totalQuotes.length > 0 
            ? Math.round((acceptedQuotes.length / totalQuotes.length) * 100) 
            : 0;
    } catch (error) {
        console.error("Failed to fetch stats:", error);
    }
}
```

#### 3. Company Data Transformation
```javascript
async fetchCompanies() {
    try {
        // Fetch all users with user_type = 'owner' (company owners)
        const owners = await pb.collection('users').getFullList({
            filter: 'user_type = "owner"',
            expand: 'company'
        });
        
        // Transform to company format
        this.companies = owners.map(owner => ({
            id: owner.id,
            name: owner.company_name || 'Unnamed Company',
            phone: owner.phone || '-',
            email: owner.email || '-',
            owner: owner.name || 'Unknown Owner',
            employees: owner.employees_count || '0',
            job_types: owner.job_types || 'General',
            rates: owner.hourly_rate ? `${owner.hourly_rate} kr/h` : 'Not set',
            service_area_text: owner.service_area || 'Not specified'
        }));
    } catch (error) {
        console.error("Failed to fetch companies:", error);
        this.companies = [];
    }
}
```

#### 4. Activity Filtering
```javascript
get filteredRecentActivity() {
    if (this.activityFilter === 'all') {
        return this.recentActivity;
    }
    
    return this.recentActivity.filter(activity => 
        activity.type === this.activityFilter
    );
}

setActivityFilter(filter) {
    this.activityFilter = filter;
}

getEmptyStateMessage() {
    switch (this.activityFilter) {
        case 'clients':
            return 'No client activities found.';
        case 'comments':
            return 'No comments found.';
        case 'quotes':
            return 'No quote activities found.';
        default:
            return 'No recent activity found.';
    }
}
```

#### 5. Navigation Functions
```javascript
goTo(url) {
    window.location.href = url;
}

viewClient(clientId) {
    window.location.href = `/customer?id=${clientId}`;
}

navigateToActivity(activity) {
    switch (activity.type) {
        case 'clients':
            this.viewClient(activity.client_id);
            break;
        case 'comments':
            this.viewClient(activity.client_id);
            break;
        case 'quotes':
            window.location.href = `/quote?id=${activity.quote_id}`;
            break;
        default:
            console.log('Unknown activity type:', activity.type);
    }
}
```

## 📊 Data Structure

### Statistics Object
```javascript
{
    myClients: number,           // Number of assigned clients
    pendingTasks: number,        // Number of clients needing follow-up
    recentComments: number,      // Number of recent comments
    conversionRate: number       // Quote acceptance rate percentage
}
```

### Company Object
```javascript
{
    id: string,                  // Company ID
    name: string,                // Company name
    phone: string,               // Contact phone
    email: string,               // Contact email
    owner: string,               // Owner name
    employees: string,           // Number of employees
    job_types: string,           // Types of jobs
    rates: string,               // Hourly rates
    service_area_text: string    // Service area description
}
```

### Activity Object
```javascript
{
    id: string,                  // Activity ID
    type: string,                // Activity type (clients, comments, quotes)
    description: string,         // Activity description
    client_id: string,           // Related client ID
    quote_id: string,            // Related quote ID
    created: date,               // Creation timestamp
    employee: string             // Employee who performed the activity
}
```

### Database Schema (PocketBase)
```sql
-- Users table (for role-based access)
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT UNIQUE NOT NULL,
    user_type TEXT DEFAULT 'employee',
    role TEXT DEFAULT 'employee',
    company_name TEXT,
    phone TEXT,
    employees_count INTEGER DEFAULT 0,
    job_types TEXT,
    hourly_rate REAL,
    service_area TEXT,
    assigned_employee TEXT REFERENCES users(id),
    created TEXT,
    updated TEXT
);

-- Client comments table
CREATE TABLE client_comments (
    id TEXT PRIMARY KEY,
    client TEXT REFERENCES clients(id),
    employee TEXT REFERENCES users(id),
    comment TEXT NOT NULL,
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Role-Based Access
1. **CSM Employees**: See only assigned clients and their activities
2. **CSM Managers**: See all clients and company-wide statistics
3. **Unauthorized Users**: Redirected to main dashboard

### 2. Statistics Overview
1. **Client Count**: Shows total or assigned clients based on role
2. **Pending Tasks**: Clients needing follow-up (new leads, inspections, quotes)
3. **Recent Comments**: Latest client interactions
4. **Conversion Rate**: Quote acceptance percentage

### 3. Company Management
1. **Company List**: View all company owners and their details
2. **Company Details**: Click to view detailed company information
3. **Contact Information**: Phone, email, and service areas

### 4. Client Management
1. **Client List**: View assigned or all clients based on role
2. **Client Details**: Click to view individual client information
3. **Status Tracking**: Visual status badges for client progress

### 5. Activity Tracking
1. **Activity Filtering**: Filter by clients, comments, or quotes
2. **Activity Navigation**: Click activities to view related items
3. **Time Tracking**: Shows when activities occurred

## 🎨 UI Components

### 1. Statistics Cards
```html
<div class="card info-item">
    <div class="info-with-icon">
        <i class="info-icon fas fa-user-friends" style="color: var(--light-purple);"></i>
        <div class="info-content">
            <div class="info-label">TOTAL CLIENTS</div>
            <div class="info-value fs-1-3 font-thin" x-text="stats.myClients">0</div>
        </div>
    </div>
</div>
```

### 2. Activity Filters
```html
<button class="filter-btn fs-0-8" 
        :class="{ 'active': activityFilter === 'clients' }"
        @click="setActivityFilter('clients')">
    <i class="fas fa-users"></i> Clients
</button>
```

### 3. Activity Items
```html
<div class="activity-item" @click="navigateToActivity(activity)">
    <div class="flex gap-16" style="align-items: center;">
        <div :class="`activity-${activity.type}`">
            <i class="fas" :class="getActivityIcon(activity.type)"></i>
        </div>
        <div style="flex: 1;">
            <div class="fs-0-9" x-text="activity.description"></div>
            <div class="fs-0-8 text-gray" x-text="getTimeAgo(activity.created)"></div>
        </div>
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **User Authentication** → Role Detection → Access Control
2. **Role-Based Data Fetching** → Statistics Calculation → UI Update
3. **Activity Filtering** → Computed filteredRecentActivity → UI Update

### Key State Variables
```javascript
// User State
userRole: 'employee'             // Current user role

// Statistics
stats: {
    myClients: 0,               // Client count
    pendingTasks: 0,            // Tasks needing attention
    recentComments: 0,          // Recent comment count
    conversionRate: 0           // Conversion percentage
}

// Data Collections
myClients: []                   // Assigned/all clients
companies: []                   // Company list
recentActivity: []              // Activity feed
activityFilter: 'all'          // Current activity filter
```

## 📱 Responsive Design

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .flex {
        flex-direction: column;
        gap: 12px;
    }
    
    .info-item {
        min-width: 100%;
    }
    
    .client-grid {
        grid-template-columns: 1fr;
        gap: 8px;
    }
    
    .filter-btn {
        padding: 8px 12px;
        font-size: 0.9rem;
    }
    
    .activity-item {
        padding: 16px;
    }
}
```

## 🔐 Security & Validation

### Access Control
```javascript
async checkCSMAccess() {
    const user = pb.authStore.model;
    if (!user) {
        window.location.href = '/';
        return false;
    }
    
    const userType = user.user_type;
    if (userType !== 'csm' && userType !== 'admin') {
        window.location.href = '/';
        return false;
    }
    
    return true;
}
```

### Data Validation
```javascript
// Validate user role before data fetching
async fetchStats() {
    if (!await this.checkCSMAccess()) return;
    
    // ... rest of the function
}
```

## 🚀 Performance Optimizations

### 1. Role-Based Data Loading
```javascript
// Only fetch relevant data based on user role
if (this.userRole === 'manager') {
    // Fetch all data for managers
} else {
    // Fetch only assigned data for employees
}
```

### 2. Efficient Filtering
```javascript
// Computed property for filtered activities
get filteredRecentActivity() {
    if (this.activityFilter === 'all') {
        return this.recentActivity;
    }
    return this.recentActivity.filter(activity => 
        activity.type === this.activityFilter
    );
}
```

### 3. Lazy Loading
- Statistics calculated on-demand
- Activity feed limited to recent items
- Company data loaded once per session

## 🎯 Error Handling

### User Feedback
```javascript
async fetchStats() {
    try {
        // ... data fetching logic
    } catch (error) {
        console.error("Failed to fetch stats:", error);
        // Keep default values (0) when fetch fails
    }
}
```

### Graceful Degradation
```javascript
// Fallback for missing data
getEmptyStateMessage() {
    switch (this.activityFilter) {
        case 'clients':
            return 'No client activities found.';
        case 'comments':
            return 'No comments found.';
        case 'quotes':
            return 'No quote activities found.';
        default:
            return 'No recent activity found.';
    }
}
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Page header with navigation buttons
- [ ] Statistics cards with role-based labels
- [ ] Companies table with detailed information
- [ ] Clients list with status badges
- [ ] Activity feed with filtering
- [ ] Empty states for all sections

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Access control and role management
- [ ] Role-based data fetching
- [ ] Statistics calculation
- [ ] Activity filtering system
- [ ] Navigation functions
- [ ] Error handling

### CSS Styling
- [ ] Statistics card styling
- [ ] Activity filter button styling
- [ ] Activity item styling
- [ ] Responsive grid layouts
- [ ] Status badge styling
- [ ] Mobile adaptations

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] Role-based access control
- [ ] Navigation system
- [ ] Data transformation
- [ ] Activity tracking

---

This specification provides a complete blueprint for rebuilding the Handwork CRM CSM Dashboard with all its role-based access control, statistics, and activity management functionality. 