# Handwork CRM - Products Page Complete Specification

## 🎯 Page Overview

**Products Page** is a comprehensive product catalog management system that allows users to create, edit, delete, and import products with advanced pricing calculations including cost price, markup, and VAT.

## 📱 Page Structure & Layout

### 1. Page Header
```html
<div class="mb-24">
    <h1 class="fs-1-5">Products</h1>
    <p class="fs-0-9 text-gray">Manage your product catalog and pricing</p>
</div>
```

### 2. Search and Actions Bar
```html
<div class="mb-24">
    <div class="flex gap-16 mb-16" style="align-items: center;">
        <!-- Search Container -->
        <div class="search-container" style="flex: 1;">
            <i class="fas fa-search"></i>
            <input type="text" placeholder="Search products..." class="search-input" x-model.debounce.300ms="search">
        </div>
        
        <!-- Import Button -->
        <input type="file" @change="importProducts" accept=".csv" x-ref="csvInput" class="hidden">
        <button class="btn btn-light" @click="$refs.csvInput.click()">
            <i class="fas fa-upload" style="margin-right: 8px;"></i>
            Import
        </button>
        
        <!-- New Product Button -->
        <button class="btn btn-dark" @click="toggleAddForm()">
            <i class="fas fa-plus" style="margin-right: 8px;"></i>
            New Product
        </button>
    </div>
</div>
```

### 3. Add Product Form (Collapsible)
- **Trigger**: "New Product" button
- **Layout**: 2-column grid form
- **Fields**: Name, Cost Price, Markup/Profit, VAT Rate, Description
- **Features**: Real-time price breakdown calculation

### 4. Products Table
- **Headers**: Name, Cost Price, Markup/Profit, Price (inc. VAT)
- **Features**: Sortable columns, inline editing, expandable rows
- **Empty State**: Shows when no products exist

## 🎨 Design System

### Color Scheme
```css
/* Primary Colors */
--dark-purple: #741C47;      /* Brand color */
--light-purple: #A64D79;     /* Accent color */
--text-gray: #989898;        /* Secondary text */
--text-white: #FFFFFF;       /* Primary text */

/* Status Colors */
.text-green { color: #22c55e !important; }  /* Profit amounts */
.text-blue { color: #3b82f6 !important; }   /* Markup indicators */
.text-orange { color: #f59e0b !important; } /* VAT and descriptions */

/* Background Colors */
--table-bg: #1E1E1E;         /* Table background */
--section-bg: #181820;       /* Form sections */
--main-bg: #0E0E0E;          /* Main background */
```

### Typography
- **Font Family**: Poppins (300, 400, 600 weights)
- **Font Sizes**: 
  - `fs-1-5`: 1.625rem (page title)
  - `fs-1-15`: 1.25rem (section headers)
  - `fs-0-9`: 1rem (body text)
  - `fs-0-7`: 0.8rem (secondary text)

### Layout Components
```css
/* Grid Layout */
display: grid;
grid-template-columns: 1fr 1fr;
gap: 24px;

/* Flexbox Layout */
display: flex;
gap: 16px;
align-items: center;

/* Card Styling */
.card {
    background: var(--table-bg);
    border-radius: var(--border-radius);
    border: 1px solid var(--border-dark);
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function productsApp() {
    const defaultProduct = { 
        id: null, 
        name: '', 
        description: '', 
        cost_price: 0, 
        markup_value: 25, 
        markup_type: 'fixed', 
        vat_rate: 25 
    };

    return {
        // State Variables
        products: [],
        search: '',
        sortField: 'name',
        sortDirection: 'asc',
        isAdding: false,
        newProduct: { ...defaultProduct },
        editingProductId: null,
        editableProduct: { ...defaultProduct },
        
        // Methods
        async init() { ... },
        calculateSellingPrice(product) { ... },
        calculatePriceIncVat(product) { ... },
        async fetchProducts() { ... },
        get filteredProducts() { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Price Calculations
```javascript
calculateSellingPrice(product) {
    const cost = parseFloat(product.cost_price) || 0;
    const markup = parseFloat(product.markup_value) || 0;
    if (product.markup_type === 'fixed') {
        return cost + markup;
    }
    return cost * (1 + markup / 100);
}

calculatePriceIncVat(product) {
    const sellingPrice = this.calculateSellingPrice(product);
    const vat = product.vat_rate || 0;
    return sellingPrice * (1 + vat / 100);
}
```

#### 2. Search and Filtering
```javascript
get filteredProducts() {
    let filtered = this.products;
    
    // Apply search filter
    if (this.search) {
        const searchLower = this.search.toLowerCase();
        filtered = filtered.filter(product => 
            product.name.toLowerCase().includes(searchLower) ||
            (product.description && product.description.toLowerCase().includes(searchLower))
        );
    }
    
    // Apply sorting
    filtered.sort((a, b) => {
        // ... sorting logic
    });
    
    return filtered;
}
```

#### 3. Sorting System
```javascript
sortBy(field) {
    if (this.sortField === field) {
        this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
    } else {
        this.sortField = field;
        this.sortDirection = 'asc';
    }
}

getSortIcon(field) {
    if (this.sortField !== field) {
        return 'fa-sort text-gray';
    }
    return this.sortDirection === 'asc' ? 'fa-sort-up text-white' : 'fa-sort-down text-white';
}
```

## 📊 Data Structure

### Product Object
```javascript
{
    id: string,                    // Unique identifier
    name: string,                  // Product name (required)
    description: string,           // Product description
    cost_price: number,           // Base cost price
    markup_value: number,         // Markup amount
    markup_type: 'fixed' | 'percent', // Markup type
    vat_rate: number,             // VAT percentage
    company: string,              // Company reference
    created: date,                // Creation timestamp
    updated: date                 // Last update timestamp
}
```

### Database Schema (PocketBase)
```sql
CREATE TABLE products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT,
    cost_price REAL DEFAULT 0,
    markup_value REAL DEFAULT 25,
    markup_type TEXT DEFAULT 'fixed',
    vat_rate REAL DEFAULT 25,
    company TEXT REFERENCES companies(id),
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Adding New Products
1. Click "New Product" button
2. Fill out form fields:
   - **Name** (required): Product name
   - **Cost Price**: Base cost in NOK
   - **Markup/Profit**: Amount or percentage
   - **VAT Rate**: Tax percentage
   - **Description**: Optional product description
3. View real-time price breakdown
4. Click "Save Product"

### 2. Editing Products
1. Click on any product row
2. Form expands inline with current values
3. Modify fields as needed
4. View updated price breakdown
5. Click "Save Changes" or "Cancel"

### 3. Searching Products
1. Type in search box
2. Results filter in real-time (300ms debounce)
3. Searches both name and description fields

### 4. Sorting Products
1. Click column headers to sort
2. Click again to reverse sort order
3. Visual indicators show current sort state

### 5. Importing Products
1. Click "Import" button
2. Select CSV file
3. Expected CSV format:
   ```csv
   name,description,cost_price,markup_value,markup_type,vat_rate
   "Product 1","Description 1",100,25,fixed,25
   "Product 2","Description 2",200,30,percent,25
   ```

## 🎨 UI Components

### 1. Form Fields
```html
<!-- Text Input -->
<input type="text" 
       x-model="newProduct.name" 
       placeholder="e.g., Standard Painting Work" 
       class="input">

<!-- Number Input with Suffix -->
<div class="input-with-suffix">
    <input type="number" x-model="newProduct.vat_rate" class="input">
    <span>%</span>
</div>

<!-- Markup Toggle -->
<div class="markup-toggle">
    <button @click="newProduct.markup_type = 'percent'" 
            :class="{'active': newProduct.markup_type === 'percent'}">%</button>
    <button @click="newProduct.markup_type = 'fixed'" 
            :class="{'active': newProduct.markup_type === 'fixed'}">kr</button>
</div>
```

### 2. Price Breakdown Card
```html
<div class="card" style="background: var(--section-bg);">
    <div style="padding: 16px;">
        <h4>Price Breakdown</h4>
        <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px;">
            <div class="info-item">
                <div class="info-label">Selling Price (ex. VAT)</div>
                <div x-text="formatNOK(calculateSellingPrice(newProduct))"></div>
            </div>
            <div class="info-item">
                <div class="info-label">Profit</div>
                <div x-text="formatNOK(calculateSellingPrice(newProduct) - newProduct.cost_price)" 
                     style="color: #22c55e;"></div>
            </div>
            <!-- ... more breakdown items -->
        </div>
    </div>
</div>
```

### 3. Products Table
```html
<div class="client-list-container">
    <!-- Header -->
    <div class="client-list-header client-grid">
        <div @click="sortBy('name')" style="cursor: pointer;">
            Name
            <i class="fas" :class="getSortIcon('name')"></i>
        </div>
        <!-- ... more headers -->
    </div>
    
    <!-- Rows -->
    <div class="client-list-body">
        <template x-for="product in filteredProducts" :key="product.id">
            <div class="client-item-group">
                <div class="client-list-row client-grid" @click="toggleEdit(product.id)">
                    <!-- Product data -->
                </div>
                <!-- Inline edit form -->
            </div>
        </template>
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **User Input** → Alpine.js State → PocketBase API → Database
2. **Database Changes** → PocketBase API → Alpine.js State → UI Update

### Key State Variables
```javascript
// Product Data
products: []                    // All products from database
filteredProducts: computed      // Filtered and sorted products

// UI State
isAdding: false                 // Add form visibility
editingProductId: null          // Currently editing product
search: ''                      // Search query
sortField: 'name'              // Current sort field
sortDirection: 'asc'           // Sort direction

// Form Data
newProduct: {...}               // New product form data
editableProduct: {...}          // Edit form data
```

## 📱 Responsive Design

### Breakpoints
- **Mobile** (< 768px): Single column layout, collapsed sidebar
- **Tablet** (768px - 1200px): Adaptive grid, medium touch targets
- **Desktop** (> 1200px): Full layout, hover states

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .form-grid {
        grid-template-columns: 1fr;  /* Single column */
    }
    
    .search-container {
        flex: 1;                     /* Full width search */
    }
    
    .btn {
        padding: 12px 16px;          /* Larger touch targets */
    }
}
```

## 🔐 Security & Validation

### Input Validation
```javascript
// Required field validation
if (!this.newProduct.name) {
    alert('Product name is required.');
    return;
}

// Numeric validation
const cost = parseFloat(product.cost_price) || 0;
const markup = parseFloat(product.markup_value) || 0;
```

### Data Sanitization
```javascript
// Remove system fields before update
delete dataToUpdate.collectionId;
delete dataToUpdate.collectionName;
delete dataToUpdate.created;
delete dataToUpdate.updated;
delete dataToUpdate.expand;
```

## 🚀 Performance Optimizations

### 1. Debounced Search
```html
<input x-model.debounce.300ms="search">
```

### 2. Efficient Filtering
```javascript
// Computed property for filtered results
get filteredProducts() {
    // Only recalculate when dependencies change
}
```

### 3. Lazy Loading
- Products loaded on page initialization
- No pagination (suitable for typical product catalogs)

## 🎯 Error Handling

### User Feedback
```javascript
try {
    await pb.collection('products').create(data);
    // Success handling
} catch (error) {
    console.error('Failed to save new product:', error);
    alert('Error: Could not save the new product.');
}
```

### Graceful Degradation
```javascript
// Fallback currency formatter
const getCurrencyFormatter = () => {
    if (window.currencyManager) {
        return window.currencyManager.createFormatter();
    }
    return (value) => new Intl.NumberFormat('nb-NO', { 
        style: 'currency', 
        currency: 'NOK' 
    }).format(value || 0);
};
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Page header with title and description
- [ ] Search and actions bar
- [ ] Collapsible add product form
- [ ] Products table with sortable headers
- [ ] Inline edit forms
- [ ] Empty state handling

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Product CRUD operations
- [ ] Search and filtering
- [ ] Sorting system
- [ ] Price calculations
- [ ] CSV import functionality
- [ ] Error handling

### CSS Styling
- [ ] Dark theme color scheme
- [ ] Responsive grid layouts
- [ ] Form field styling
- [ ] Table styling
- [ ] Button and interactive elements
- [ ] Mobile adaptations

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] Currency formatting
- [ ] Menu integration
- [ ] Navigation setup

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Products page with all its functionality, styling, and user interactions. 