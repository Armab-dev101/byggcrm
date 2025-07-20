# Handwork CRM - Line Items Menu System Complete Specification

## 🎯 System Overview

**Line Items Menu System** is a comprehensive product selection and line item management interface that allows users to add products from a catalog, create custom line items, and manage pricing with advanced cost-plus markup calculations. It features real-time search, inline editing, and expandable advanced settings for each line item.

## 📱 Menu Structure & Layout

### 1. Line Items Header with Action Buttons
```html
<div class="card-header">
    <h4>Line Items</h4>
    <div class="add-line-buttons">
        <button type="button" @click="addLineItem" class="btn-secondary">
            <i class="fas fa-plus"></i> Add Custom Line
        </button>
        <button type="button" @click="showProductSelector = !showProductSelector" class="btn-primary">
            <i class="fas fa-box"></i>
            <span x-text="showProductSelector ? 'Hide Products' : 'Add from Products'"></span>
        </button>
    </div>
</div>
```

### 2. Product Selector Inline Menu
```html
<!-- Product Selector Inline Menu -->
<div x-show="showProductSelector" class="product-selector-inline" x-transition>
    <div class="product-selector-header">
        <div class="product-search-container">
            <i class="fas fa-search"></i>
            <input type="text" placeholder="Search products..." x-model="productSearch" class="product-search-input">
        </div>
        <button type="button" @click="showProductSelector = false" class="btn-close-selector">
            <i class="fas fa-times"></i>
        </button>
    </div>
    <div class="product-selector-content">
        <template x-for="product in filteredProducts" :key="product.id">
            <div class="product-selector-item" @click="selectProduct(product)">
                <div class="product-item-info">
                    <div class="product-item-name" x-text="product.name"></div>
                    <div class="product-item-description" x-show="product.description" x-text="product.description"></div>
                </div>
                <div class="product-item-price" x-text="formatCurrency(calculateSellingPrice(product), quoteCurrency)"></div>
                <div class="product-item-action">
                    <i class="fas fa-plus"></i>
                </div>
            </div>
        </template>
        <div x-show="filteredProducts.length === 0" class="product-selector-empty">
            <i class="fas fa-search"></i>
            <p>No products found</p>
        </div>
    </div>
</div>
```

### 3. Line Items Table Structure
```html
<!-- Compact Line Items Table -->
<div class="line-items-table-container">
    <!-- Table Header -->
    <div class="line-items-table-header">
        <div class="line-col-name">Item Name</div>
        <div class="line-col-qty">Qty/Unit</div>
        <div class="line-col-price">Price</div>
        <div class="line-col-discount">Discount</div>
        <div class="line-col-total">Total</div>
        <div class="line-col-actions">Actions</div>
    </div>
    
    <!-- Table Body -->
    <div class="line-items-table-body">
        <template x-for="(item, index) in lineItems" :key="index">
            <div>
                <!-- Main Row -->
                <div class="line-items-table-row">
                    <div class="line-col-name">
                        <div class="line-item-name-container">
                            <input type="text" placeholder="Item name" x-model="item.name" class="line-item-input">
                        </div>
                    </div>
                    <div class="line-col-qty">
                        <div class="qty-unit-compact">
                            <input type="number" min="1" placeholder="Qty" x-model.number="item.quantity" class="line-item-input qty-input-compact">
                            <select x-model="item.unit" class="line-item-select unit-select-compact">
                                <option value="stk">stk</option>
                                <option value="timer">timer</option>
                                <option value="m2">m²</option>
                                <option value="kg">kg</option>
                            </select>
                        </div>
                    </div>
                    <div class="line-col-price">
                        <div class="price-input-compact">
                            <input type="number" min="0" step="0.01" placeholder="0.00" x-model.number="item.unitPrice" class="line-item-input" :title="getPricingInfo(item)" @input="onUnitPriceInput(item, $event.target.value)">
                            <span class="currency-suffix-compact" x-text="quoteCurrency"></span>
                        </div>
                    </div>
                    <div class="line-col-discount">
                        <div class="discount-input-compact">
                            <input type="number" min="0" step="0.01" placeholder="0" x-model.number="item.discount" class="line-item-input">
                            <span class="percent-suffix-compact">%</span>
                        </div>
                    </div>
                    <div class="line-col-total">
                        <div class="line-item-total" x-text="formatCurrency(calculateLineItemTotal(item), quoteCurrency)"></div>
                    </div>
                    <div class="line-col-actions">
                        <div class="line-item-actions-compact">
                            <button type="button" @click="toggleItemMenu(index)" class="line-action-btn menu-btn" title="Advanced settings">
                                <i class="fas fa-cog"></i>
                            </button>
                            <button type="button" @click="moveLineItemUp(index)" class="line-action-btn" :disabled="index === 0" title="Move up">
                                <i class="fas fa-chevron-up"></i>
                            </button>
                            <button type="button" @click="moveLineItemDown(index)" class="line-action-btn" :disabled="index === lineItems.length - 1" title="Move down">
                                <i class="fas fa-chevron-down"></i>
                            </button>
                            <button type="button" @click="removeLineItem(index)" class="line-action-btn delete-btn" title="Delete item">
                                <i class="fas fa-trash"></i>
                            </button>
                        </div>
                    </div>
                </div>
                
                <!-- Expandable Advanced Settings Row -->
                <div x-show="item.showMenu" class="line-item-description-row">
                    <div class="line-item-description-cell" colspan="6">
                        <div class="inline-menu-content">
                            <div class="inline-menu-header">
                                <span>Advanced Settings</span>
                                <button type="button" @click="item.showMenu = false" class="inline-menu-close">
                                    <i class="fas fa-times"></i>
                                </button>
                            </div>
                            
                            <div class="inline-settings-grid">
                                <!-- Cost and Markup Section -->
                                <div class="inline-settings-section full-width">
                                    <div class="pricing-grid-compact">
                                        <div class="pricing-field">
                                            <label>Cost Price</label>
                                            <div class="price-input-compact">
                                                <input type="number" min="0" step="0.01" placeholder="0.00" x-model.number="item.cost_price" class="line-item-input" @input="onCostOrMarkupInput(item)">
                                                <span class="currency-suffix-compact" x-text="quoteCurrency"></span>
                                            </div>
                                        </div>
                                        <div class="pricing-field">
                                            <label>Markup/Profit</label>
                                            <div class="markup-input-group">
                                                <input type="number" min="0" step="0.01" placeholder="25" x-model.number="item.markup_value" class="line-item-input" @input="onCostOrMarkupInput(item)">
                                                <div class="line-item-markup-toggle">
                                                    <button type="button" @click="item.markup_type = 'percent'; onCostOrMarkupInput(item)" 
                                                            :class="{'active': item.markup_type === 'percent'}">%</button>
                                                    <button type="button" @click="item.markup_type = 'fixed'; onCostOrMarkupInput(item)" 
                                                            :class="{'active': item.markup_type === 'fixed'}">kr</button>
                                                </div>
                                            </div>
                                        </div>
                                        <div class="pricing-field">
                                            <label>VAT Rate</label>
                                            <div class="price-input-compact">
                                                <input type="number" min="0" step="0.01" placeholder="0" x-model.number="item.vatRate" class="line-item-input" @input="onCostOrMarkupInput(item)">
                                                <span class="currency-suffix-compact">%</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                <!-- Description Section -->
                                <div class="inline-settings-section full-width">
                                    <h5>Description</h5>
                                    <textarea 
                                        placeholder="Add description for this item..." 
                                        x-model="item.description" 
                                        rows="3" 
                                        class="inline-description-textarea"
                                    ></textarea>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </template>
    </div>
</div>
```

### 4. Summary Row
```html
<!-- Line Items Summary Row -->
<div x-show="lineItems.length > 0" class="line-items-summary-row">
    <div class="summary-item">
        <span class="summary-label">Subtotal excl. VAT:</span>
        <span class="summary-value" x-text="formatCurrency(subtotal, quoteCurrency)"></span>
    </div>
    <div class="summary-item">
        <span class="summary-label">VAT:</span>
        <span class="summary-value" x-text="formatCurrency(vatTotal, quoteCurrency)"></span>
    </div>
    <div class="summary-item total">
        <span class="summary-label">Total incl. VAT:</span>
        <span class="summary-value" x-text="formatCurrency(total, quoteCurrency)"></span>
    </div>
</div>
```

### 5. Empty State
```html
<div x-show="lineItems.length === 0" class="empty-state">
    <i class="fas fa-plus-circle"></i>
    <h4>No line items yet</h4>
    <p>Add your first line item to get started</p>
    <button type="button" @click="addLineItem" class="btn-primary">
        <i class="fas fa-plus"></i> Add First Item
    </button>
</div>
```

## 🎨 Design System

### Product Selector Styling
```css
.product-selector-inline {
    background: var(--section-bg);
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    margin-bottom: 16px;
    overflow: hidden;
}

.product-selector-header {
    display: flex;
    align-items: center;
    padding: 12px 16px;
    background: var(--table-bg);
    border-bottom: 1px solid var(--border-dark);
}

.product-search-container {
    flex: 1;
    position: relative;
    margin-right: 12px;
}

.product-search-container i {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--text-gray);
    font-size: 0.9rem;
}

.product-search-input {
    width: 100%;
    padding: 8px 12px 8px 36px;
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
}

.btn-close-selector {
    padding: 6px 8px;
    background: var(--danger-color);
    color: var(--text-white);
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.8rem;
}

.product-selector-content {
    max-height: 300px;
    overflow-y: auto;
}

.product-selector-item {
    display: flex;
    align-items: center;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border-dark);
    cursor: pointer;
    transition: background-color 0.2s;
}

.product-selector-item:hover {
    background: var(--table-bg);
}

.product-selector-item:last-child {
    border-bottom: none;
}

.product-item-info {
    flex: 1;
    margin-right: 16px;
}

.product-item-name {
    font-weight: 600;
    color: var(--text-white);
    margin-bottom: 4px;
}

.product-item-description {
    font-size: 0.8rem;
    color: var(--text-gray);
    line-height: 1.4;
}

.product-item-price {
    font-weight: 600;
    color: var(--light-purple);
    margin-right: 12px;
    min-width: 80px;
    text-align: right;
}

.product-item-action {
    color: var(--success-color);
    font-size: 1.1rem;
}

.product-selector-empty {
    padding: 32px 16px;
    text-align: center;
    color: var(--text-gray);
}

.product-selector-empty i {
    font-size: 2rem;
    margin-bottom: 8px;
    opacity: 0.5;
}
```

### Line Items Table Styling
```css
.line-items-table-container {
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    overflow: hidden;
    background: var(--section-bg);
}

.line-items-table-header {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr 1fr 1fr 120px;
    gap: 12px;
    padding: 12px 16px;
    background: var(--table-bg);
    border-bottom: 1px solid var(--border-dark);
    font-weight: 600;
    color: var(--text-white);
    font-size: 0.9rem;
}

.line-items-table-row {
    display: grid;
    grid-template-columns: 2fr 1fr 1fr 1fr 1fr 120px;
    gap: 12px;
    padding: 12px 16px;
    border-bottom: 1px solid var(--border-dark);
    align-items: center;
}

.line-items-table-row:last-child {
    border-bottom: none;
}

.line-items-table-row:nth-child(even) {
    background: var(--main-bg);
}

/* Column Styling */
.line-col-name {
    min-width: 0;
}

.line-col-qty {
    display: flex;
    align-items: center;
}

.line-col-price,
.line-col-discount {
    display: flex;
    align-items: center;
}

.line-col-total {
    font-weight: 600;
    color: var(--light-purple);
    text-align: right;
}

.line-col-actions {
    display: flex;
    justify-content: flex-end;
    gap: 4px;
}
```

### Input Styling
```css
.line-item-input {
    width: 100%;
    padding: 6px 8px;
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
    transition: border-color 0.2s;
}

.line-item-input:focus {
    outline: none;
    border-color: var(--light-purple);
}

.line-item-select {
    padding: 6px 8px;
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
    cursor: pointer;
}

.qty-unit-compact {
    display: flex;
    gap: 4px;
    align-items: center;
}

.qty-input-compact {
    width: 60px;
}

.unit-select-compact {
    width: 70px;
}

.price-input-compact,
.discount-input-compact {
    position: relative;
    display: flex;
    align-items: center;
}

.price-input-compact input,
.discount-input-compact input {
    padding-right: 30px;
}

.currency-suffix-compact,
.percent-suffix-compact {
    position: absolute;
    right: 8px;
    color: var(--text-gray);
    font-size: 0.8rem;
    pointer-events: none;
}
```

### Action Buttons Styling
```css
.line-item-actions-compact {
    display: flex;
    gap: 2px;
}

.line-action-btn {
    padding: 6px 8px;
    background: var(--table-bg);
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    color: var(--text-gray);
    cursor: pointer;
    font-size: 0.8rem;
    transition: all 0.2s;
}

.line-action-btn:hover {
    background: var(--border-dark);
    color: var(--text-white);
}

.line-action-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.line-action-btn.delete-btn:hover {
    background: var(--danger-color);
    color: var(--text-white);
}

.line-action-btn.menu-btn.active {
    background: var(--light-purple);
    color: var(--text-white);
}
```

### Expandable Menu Styling
```css
.line-item-description-row {
    background: var(--main-bg);
    border-bottom: 1px solid var(--border-dark);
}

.line-item-description-cell {
    padding: 0;
}

.inline-menu-content {
    padding: 16px;
    background: var(--section-bg);
    border-top: 1px solid var(--border-dark);
}

.inline-menu-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 16px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--border-dark);
}

.inline-menu-header span {
    font-weight: 600;
    color: var(--text-white);
}

.inline-menu-close {
    padding: 4px 8px;
    background: var(--danger-color);
    color: var(--text-white);
    border: none;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.8rem;
}

.inline-settings-grid {
    display: flex;
    flex-direction: column;
    gap: 16px;
}

.inline-settings-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
}

.inline-settings-section.full-width {
    grid-column: 1 / -1;
}

.inline-settings-section h5 {
    font-size: 0.9rem;
    font-weight: 600;
    color: var(--text-white);
    margin: 0 0 8px 0;
}

.pricing-grid-compact {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 12px;
}

.pricing-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.pricing-field label {
    font-size: 0.8rem;
    color: var(--text-gray);
    font-weight: 500;
}

.markup-input-group {
    position: relative;
    display: flex;
    align-items: center;
}

.markup-input-group input {
    padding-right: 60px;
}

.line-item-markup-toggle {
    position: absolute;
    right: 0;
    display: flex;
    border: 1px solid var(--border-dark);
    border-radius: 0 4px 4px 0;
    overflow: hidden;
}

.line-item-markup-toggle button {
    padding: 6px 8px;
    background: var(--table-bg);
    border: none;
    color: var(--text-gray);
    font-size: 0.8rem;
    cursor: pointer;
    transition: all 0.2s;
}

.line-item-markup-toggle button:hover {
    background: var(--border-dark);
    color: var(--text-white);
}

.line-item-markup-toggle button.active {
    background: var(--light-purple);
    color: var(--text-white);
}

.inline-description-textarea {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
    resize: vertical;
    min-height: 80px;
    font-family: inherit;
}
```

### Summary Row Styling
```css
.line-items-summary-row {
    display: flex;
    justify-content: flex-end;
    gap: 24px;
    padding: 16px;
    background: var(--table-bg);
    border-top: 2px solid var(--border-dark);
}

.summary-item {
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 4px;
}

.summary-label {
    font-size: 0.8rem;
    color: var(--text-gray);
}

.summary-value {
    font-weight: 600;
    color: var(--text-white);
}

.summary-item.total {
    border-left: 1px solid var(--border-dark);
    padding-left: 24px;
}

.summary-item.total .summary-label {
    font-size: 0.9rem;
    color: var(--text-white);
}

.summary-item.total .summary-value {
    font-size: 1.1rem;
    color: var(--light-purple);
}
```

### Empty State Styling
```css
.empty-state {
    padding: 48px 24px;
    text-align: center;
    color: var(--text-gray);
}

.empty-state i {
    font-size: 3rem;
    margin-bottom: 16px;
    opacity: 0.5;
}

.empty-state h4 {
    font-size: 1.2rem;
    color: var(--text-white);
    margin: 0 0 8px 0;
}

.empty-state p {
    margin: 0 0 24px 0;
    font-size: 0.9rem;
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function quoteApp() {
    return {
        // Line Items Data
        lineItems: [],
        products: [],
        productSearch: '',
        showProductSelector: false,
        
        // Computed Properties
        get filteredProducts() {
            if (!this.productSearch) return this.products;
            return this.products.filter(p => 
                p.name.toLowerCase().includes(this.productSearch.toLowerCase()) ||
                (p.description && p.description.toLowerCase().includes(this.productSearch.toLowerCase()))
            );
        },
        
        get subtotal() {
            return this.lineItems.reduce((sum, item) => sum + this.calculateLineItemTotal(item), 0);
        },
        
        get vatTotal() {
            return this.lineItems.reduce((sum, item) => {
                const itemTotal = this.calculateLineItemTotal(item);
                const vatRate = parseFloat(item.vatRate) || 25;
                return sum + (itemTotal * vatRate / 100);
            }, 0);
        },
        
        get total() {
            return this.subtotal + this.vatTotal;
        },
        
        // Methods
        addLineItem() { ... },
        selectProduct(product) { ... },
        removeLineItem(index) { ... },
        moveLineItemUp(index) { ... },
        moveLineItemDown(index) { ... },
        toggleItemMenu(index) { ... },
        calculateLineItemTotal(item) { ... },
        onUnitPriceInput(item, value) { ... },
        onCostOrMarkupInput(item) { ... },
        getPricingInfo(item) { ... }
    };
}
```

### Key Functions

#### 1. Add Custom Line Item
```javascript
addLineItem() {
    this.lineItems.push({
        name: '',
        description: '',
        quantity: 1,
        unit: 'stk',
        unitPrice: 0,
        discount: 0,
        vatRate: 25,
        cost_price: 0,
        markup_value: 25,
        markup_type: 'percent',
        showMenu: false
    });
}
```

#### 2. Select Product from Catalog
```javascript
selectProduct(product) {
    const newItem = {
        name: product.name,
        description: product.description || '',
        quantity: 1,
        unit: product.unit || 'stk',
        unitPrice: this.calculateSellingPrice(product),
        discount: 0,
        vatRate: parseFloat(product.vat_rate) || 25,
        cost_price: parseFloat(product.cost_price) || 0,
        markup_value: parseFloat(product.markup) || 25,
        markup_type: product.markup_type || 'percent',
        showMenu: false
    };
    
    this.lineItems.push(newItem);
    this.showProductSelector = false;
    this.productSearch = '';
}
```

#### 3. Line Item Management
```javascript
removeLineItem(index) {
    this.lineItems.splice(index, 1);
}

moveLineItemUp(index) {
    if (index > 0) {
        const item = this.lineItems.splice(index, 1)[0];
        this.lineItems.splice(index - 1, 0, item);
    }
}

moveLineItemDown(index) {
    if (index < this.lineItems.length - 1) {
        const item = this.lineItems.splice(index, 1)[0];
        this.lineItems.splice(index + 1, 0, item);
    }
}

toggleItemMenu(index) {
    this.lineItems[index].showMenu = !this.lineItems[index].showMenu;
}
```

#### 4. Pricing Calculations
```javascript
calculateLineItemTotal(item) {
    const quantity = parseFloat(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice) || 0;
    const discount = parseFloat(item.discount) || 0;
    
    const subtotal = quantity * unitPrice;
    const discountAmount = subtotal * (discount / 100);
    
    return subtotal - discountAmount;
}

onUnitPriceInput(item, value) {
    // Debounce price calculations
    clearTimeout(this.priceCalculationTimeout);
    this.priceCalculationTimeout = setTimeout(() => {
        item.unitPrice = parseFloat(value) || 0;
    }, 300);
}

onCostOrMarkupInput(item) {
    // Auto-calculate unit price based on cost + markup
    const costPrice = parseFloat(item.cost_price) || 0;
    const markupValue = parseFloat(item.markup_value) || 0;
    
    if (item.markup_type === 'percent') {
        item.unitPrice = costPrice * (1 + markupValue / 100);
    } else {
        item.unitPrice = costPrice + markupValue;
    }
}

getPricingInfo(item) {
    if (item.cost_price > 0) {
        const markup = item.markup_type === 'percent' ? `${item.markup_value}%` : `${item.markup_value} kr`;
        return `Cost: ${item.cost_price} kr, Markup: ${markup}`;
    }
    return 'Fixed price';
}
```

#### 5. Product Search and Filtering
```javascript
async fetchProducts() {
    try {
        const productList = await pb.collection('products').getFullList({ 
            sort: 'name',
            filter: 'archived != true'
        });
        
        this.products = productList.map(p => ({
            ...p,
            price: this.calculateSellingPrice(p)
        }));
    } catch (error) {
        console.error("Failed to fetch products:", error);
        this.products = [];
    }
}

calculateSellingPrice(product) {
    if (product.pricing_method === 'cost_plus') {
        const costPrice = parseFloat(product.cost_price) || 0;
        const markup = parseFloat(product.markup) || 0;
        
        if (product.markup_type === 'percent') {
            return costPrice * (1 + markup / 100);
        } else {
            return costPrice + markup;
        }
    }
    return parseFloat(product.selling_price) || 0;
}
```

## 📊 Data Structure

### Line Item Object
```javascript
{
    name: string,                    // Item name
    description: string,             // Item description
    quantity: number,                // Quantity
    unit: string,                    // Unit (stk, timer, m², kg)
    unitPrice: number,               // Unit price
    discount: number,                // Discount percentage
    vatRate: number,                 // VAT rate percentage
    cost_price: number,              // Cost price
    markup_value: number,            // Markup amount/percentage
    markup_type: string,             // 'percent' or 'fixed'
    showMenu: boolean                // Advanced settings visibility
}
```

### Product Object
```javascript
{
    id: string,                      // Product ID
    name: string,                    // Product name
    description: string,             // Product description
    unit: string,                    // Default unit
    cost_price: number,              // Cost price
    selling_price: number,           // Fixed selling price
    pricing_method: string,          // 'fixed' or 'cost_plus'
    markup: number,                  // Markup value
    markup_type: string,             // 'percent' or 'fixed'
    vat_rate: number,                // VAT rate
    archived: boolean                // Archive status
}
```

## 🎯 User Interactions

### 1. Product Selection
1. **Open Product Selector**: Click "Add from Products" button
2. **Search Products**: Type in search field to filter products
3. **Select Product**: Click on product to add to line items
4. **Close Selector**: Click X button or select a product

### 2. Custom Line Item Creation
1. **Add Custom Line**: Click "Add Custom Line" button
2. **Enter Details**: Fill in name, quantity, unit, price
3. **Set Discount**: Optional discount percentage
4. **Advanced Settings**: Click cog icon for cost/markup

### 3. Line Item Management
1. **Edit Values**: Click in any input field to edit
2. **Reorder Items**: Use up/down arrows to move items
3. **Delete Items**: Click trash icon to remove
4. **Advanced Settings**: Click cog icon for detailed pricing

### 4. Advanced Settings
1. **Cost Price**: Enter base cost for cost-plus pricing
2. **Markup**: Set markup as percentage or fixed amount
3. **VAT Rate**: Adjust VAT rate for the item
4. **Description**: Add detailed item description

### 5. Real-time Calculations
1. **Price Updates**: Automatic recalculation on input
2. **Total Updates**: Real-time subtotal and VAT updates
3. **Currency Formatting**: Automatic currency display
4. **Validation**: Input validation and error handling

## 🎨 UI Components

### 1. Product Selector Button
```html
<button type="button" @click="showProductSelector = !showProductSelector" class="btn-primary">
    <i class="fas fa-box"></i>
    <span x-text="showProductSelector ? 'Hide Products' : 'Add from Products'"></span>
</button>
```

### 2. Product Search Input
```html
<div class="product-search-container">
    <i class="fas fa-search"></i>
    <input type="text" placeholder="Search products..." x-model="productSearch" class="product-search-input">
</div>
```

### 3. Product Item
```html
<div class="product-selector-item" @click="selectProduct(product)">
    <div class="product-item-info">
        <div class="product-item-name" x-text="product.name"></div>
        <div class="product-item-description" x-show="product.description" x-text="product.description"></div>
    </div>
    <div class="product-item-price" x-text="formatCurrency(calculateSellingPrice(product), quoteCurrency)"></div>
    <div class="product-item-action">
        <i class="fas fa-plus"></i>
    </div>
</div>
```

### 4. Line Item Row
```html
<div class="line-items-table-row">
    <div class="line-col-name">
        <input type="text" placeholder="Item name" x-model="item.name" class="line-item-input">
    </div>
    <div class="line-col-qty">
        <div class="qty-unit-compact">
            <input type="number" min="1" x-model.number="item.quantity" class="line-item-input qty-input-compact">
            <select x-model="item.unit" class="line-item-select unit-select-compact">
                <option value="stk">stk</option>
                <option value="timer">timer</option>
                <option value="m2">m²</option>
                <option value="kg">kg</option>
            </select>
        </div>
    </div>
    <!-- ... other columns -->
</div>
```

### 5. Advanced Settings Menu
```html
<div class="inline-menu-content">
    <div class="inline-menu-header">
        <span>Advanced Settings</span>
        <button type="button" @click="item.showMenu = false" class="inline-menu-close">
            <i class="fas fa-times"></i>
        </button>
    </div>
    <div class="inline-settings-grid">
        <!-- Cost and markup fields -->
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **Product Search** → Filtered Products → UI Update
2. **Line Item Changes** → Price Recalculation → Summary Update
3. **Advanced Settings** → Cost/Markup Calculation → Price Update
4. **Item Reordering** → Array Reordering → UI Refresh

### Key State Variables
```javascript
// Product Selection
showProductSelector: false,          // Product selector visibility
productSearch: '',                   // Search term
products: [],                        // Available products
filteredProducts: [],                // Computed filtered products

// Line Items
lineItems: [],                       // Array of line items
currentItemIndex: null,              // Currently editing item

// UI State
isLoading: false,                    // Loading state
priceCalculationTimeout: null        // Debounce timeout
```

## 📱 Responsive Design

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .line-items-table-header,
    .line-items-table-row {
        grid-template-columns: 1fr 1fr 1fr 80px;
        gap: 8px;
        padding: 8px 12px;
    }
    
    .line-col-discount {
        display: none;
    }
    
    .line-col-actions {
        width: 80px;
    }
    
    .pricing-grid-compact {
        grid-template-columns: 1fr;
        gap: 8px;
    }
    
    .line-items-summary-row {
        flex-direction: column;
        gap: 12px;
        align-items: flex-end;
    }
    
    .product-selector-header {
        flex-direction: column;
        gap: 8px;
    }
    
    .product-search-container {
        margin-right: 0;
    }
}
```

### Tablet Adaptations
```css
@media (max-width: 1024px) {
    .line-items-table-header,
    .line-items-table-row {
        grid-template-columns: 2fr 1fr 1fr 1fr 1fr 100px;
        gap: 10px;
    }
    
    .line-action-btn {
        padding: 4px 6px;
        font-size: 0.7rem;
    }
}
```

## 🔐 Security & Validation

### Input Validation
```javascript
validateLineItem(item) {
    const errors = [];
    
    if (!item.name.trim()) {
        errors.push('Item name is required');
    }
    
    if (item.quantity <= 0) {
        errors.push('Quantity must be greater than 0');
    }
    
    if (item.unitPrice < 0) {
        errors.push('Unit price cannot be negative');
    }
    
    if (item.discount < 0 || item.discount > 100) {
        errors.push('Discount must be between 0 and 100%');
    }
    
    return errors;
}
```

### Data Sanitization
```javascript
sanitizeLineItem(item) {
    return {
        ...item,
        name: item.name.trim(),
        description: item.description.trim(),
        quantity: Math.max(1, parseFloat(item.quantity) || 1),
        unitPrice: Math.max(0, parseFloat(item.unitPrice) || 0),
        discount: Math.max(0, Math.min(100, parseFloat(item.discount) || 0)),
        vatRate: Math.max(0, Math.min(100, parseFloat(item.vatRate) || 25))
    };
}
```

## 🚀 Performance Optimizations

### 1. Debounced Price Calculations
```javascript
onUnitPriceInput(item, value) {
    clearTimeout(this.priceCalculationTimeout);
    this.priceCalculationTimeout = setTimeout(() => {
        item.unitPrice = parseFloat(value) || 0;
        // Trigger reactive updates
        this.$nextTick(() => {
            // Force Alpine.js to update computed properties
        });
    }, 300);
}
```

### 2. Efficient Product Filtering
```javascript
get filteredProducts() {
    if (!this.productSearch) return this.products;
    
    const searchTerm = this.productSearch.toLowerCase();
    return this.products.filter(p => 
        p.name.toLowerCase().includes(searchTerm) ||
        (p.description && p.description.toLowerCase().includes(searchTerm))
    );
}
```

### 3. Lazy Menu Rendering
```javascript
toggleItemMenu(index) {
    // Close other open menus first
    this.lineItems.forEach((item, i) => {
        if (i !== index) item.showMenu = false;
    });
    
    this.lineItems[index].showMenu = !this.lineItems[index].showMenu;
}
```

## 🎯 Error Handling

### User Feedback
```javascript
showLineItemError(message, type = 'error') {
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">&times;</button>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 3000);
}
```

### Graceful Degradation
```javascript
// Fallback for missing product data
selectProduct(product) {
    const newItem = {
        name: product.name || 'Unknown Product',
        description: product.description || '',
        quantity: 1,
        unit: product.unit || 'stk',
        unitPrice: this.calculateSellingPrice(product) || 0,
        discount: 0,
        vatRate: parseFloat(product.vat_rate) || 25,
        cost_price: parseFloat(product.cost_price) || 0,
        markup_value: parseFloat(product.markup) || 25,
        markup_type: product.markup_type || 'percent',
        showMenu: false
    };
    
    this.lineItems.push(newItem);
}
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Line items header with action buttons
- [ ] Product selector inline menu
- [ ] Product search functionality
- [ ] Line items table with columns
- [ ] Expandable advanced settings
- [ ] Summary row with totals
- [ ] Empty state display

### JavaScript Functionality
- [ ] Product search and filtering
- [ ] Line item management (add, remove, reorder)
- [ ] Pricing calculations (fixed and cost-plus)
- [ ] Real-time price updates
- [ ] Advanced settings toggle
- [ ] Input validation and sanitization
- [ ] Error handling and user feedback

### CSS Styling
- [ ] Product selector styling
- [ ] Line items table styling
- [ ] Input and form field styling
- [ ] Action buttons styling
- [ ] Expandable menu styling
- [ ] Summary row styling
- [ ] Responsive design
- [ ] Empty state styling

### Integration
- [ ] Alpine.js reactive updates
- [ ] Product catalog integration
- [ ] Currency formatting system
- [ ] VAT calculation system
- [ ] Cost-plus pricing logic
- [ ] Real-time search functionality
- [ ] Keyboard navigation support

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Line Items Menu system with all its advanced features including product selection, real-time search, pricing calculations, and expandable advanced settings. 