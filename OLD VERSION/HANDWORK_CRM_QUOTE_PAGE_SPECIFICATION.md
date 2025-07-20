# Handwork CRM - Quote Creation/Editing Page Complete Specification

## 🎯 Page Overview

**Quote Page** is a comprehensive quote creation and editing system that allows users to create professional quotes with client selection, product line items, pricing calculations, rich text content, file attachments, and preview functionality before sending to clients.

## 📱 Page Structure & Layout

### 1. Page Header with Actions
```html
<div class="header">
    <h1 x-text="isPreviewMode ? 'Quote Preview' : (currentQuoteId ? 'Edit Quote' : 'New Quote')"></h1>
    <div class="actions" style="margin-bottom: 32px;">
        <!-- Edit Mode Actions -->
        <template x-if="!isPreviewMode">
            <button type="button" class="btn-secondary" @click="resetForm">
                <i class="fas fa-times"></i> Cancel
            </button>
        </template>
        
        <!-- Delete for existing quotes -->
        <template x-if="!isPreviewMode && currentQuoteId">
            <button type="button" class="btn-danger" @click="deleteQuote">
                <i class="fas fa-trash"></i> Delete
            </button>
        </template>
        
        <!-- Preview Toggle -->
        <template x-if="!isPreviewMode">
            <button type="button" class="btn-secondary" @click="togglePreviewMode">
                <i class="fas fa-eye"></i> Preview
            </button>
        </template>
        
        <!-- Preview Mode Actions -->
        <template x-if="isPreviewMode">
            <div class="preview-actions">
                <button type="button" class="btn-secondary" @click="togglePreviewMode">
                    <i class="fas fa-edit"></i> Back to Edit
                </button>
                <button type="button" class="btn-success" @click="sendQuote">
                    <i class="fas fa-paper-plane"></i> Send Quote
                </button>
            </div>
        </template>
        
        <!-- Save Actions -->
        <template x-if="!isPreviewMode">
            <button type="submit" class="btn-primary" @click="submitQuote(false)">
                <i class="fas fa-save"></i> Save Draft
            </button>
        </template>
        
        <template x-if="!isPreviewMode">
            <button type="button" class="btn-success" @click="submitQuote(true)">
                <i class="fas fa-paper-plane"></i> Save and Send
            </button>
        </template>
        
        <!-- Test Email for existing quotes -->
        <template x-if="!isPreviewMode && currentQuoteId">
            <button type="button" class="btn-info" @click="sendQuoteEmail">
                <i class="fas fa-envelope"></i> Test Email
            </button>
        </template>
    </div>
</div>
```

### 2. Quote Details Section
```html
<div class="card" style="margin-bottom: 32px;">
    <div class="quote-details-grid">
        <!-- Job Title and Client Selection -->
        <div class="form-grid">
            <div class="form-field">
                <label for="jobTitle">Job title</label>
                <input id="jobTitle" type="text" placeholder="E.g., Bathroom renovation" x-model="jobTitle">
            </div>
            <div class="form-field">
                <label for="customer">Client</label>
                <div class="client-select-container">
                    <select id="customer" x-model="selectedCustomer" class="client-select" @change="onCustomerChange">
                        <option value="">Select a client...</option>
                        <template x-for="customer in customers" :key="customer.id">
                            <option :value="customer.id" x-text="customer.name"></option>
                        </template>
                    </select>
                    <button type="button" @click="showCreateClientModal = true" class="btn-new-client" title="Create new client">
                        <i class="fas fa-plus"></i>
                    </button>
                </div>
                <!-- Selected Client Info -->
                <div x-show="selectedCustomer" class="selected-client-info">
                    <div class="client-info-grid">
                        <div class="client-info-item" x-show="getSelectedCustomer()?.email">
                            <i class="fas fa-envelope"></i>
                            <span x-text="getSelectedCustomer()?.email"></span>
                        </div>
                        <div class="client-info-item" x-show="getSelectedCustomer()?.phone">
                            <i class="fas fa-phone"></i>
                            <span x-text="getSelectedCustomer()?.phone"></span>
                        </div>
                        <div class="client-info-item" x-show="getSelectedCustomer()?.address">
                            <i class="fas fa-map-marker-alt"></i>
                            <span x-text="getSelectedCustomer()?.address"></span>
                        </div>
                    </div>
                </div>
            </div>
        </div>
        
        <!-- Issue/Expiry/Currency -->
        <div class="form-grid-4">
            <div class="form-field">
                <label for="issueDate">Issue Date</label>
                <input id="issueDate" type="date" x-model="issueDate">
            </div>
            <div class="form-field">
                <label for="expiryDate">Expiry date</label>
                <input id="expiryDate" type="date" x-model="expiryDate">
            </div>
            <div class="form-field">
                <label for="expiryPreset">Expiry time</label>
                <select id="expiryPreset" x-model="expiryPreset" @change="setExpiryPreset">
                    <option value="7">7 days</option>
                    <option value="30">1 month</option>
                    <option value="60">2 months</option>
                    <option value="90">3 months</option>
                </select>
            </div>
            <div class="form-field">
                <label for="quoteCurrency">Currency</label>
                <select id="quoteCurrency" x-model="quoteCurrency" @change="onCurrencyChange">
                    <template x-for="currency in availableCurrencies" :key="currency">
                        <option :value="currency" x-text="currency"></option>
                    </template>
                </select>
            </div>
        </div>
    </div>
</div>
```

### 3. Project Description Section
```html
<div class="card" style="margin-bottom: 32px;">
    <div class="card-header">
        <h4>Project Description</h4>
        <button type="button" @click="loadDefaultProjectDescription" class="btn-load-terms">
            <i class="fas fa-download"></i> Load Default Description
        </button>
    </div>
    <div class="form-field full-width">
        <div class="rich-editor-container">
            <div class="rich-editor-toolbar">
                <button type="button" @click="formatText('bold')" class="toolbar-btn" title="Bold">
                    <i class="fas fa-bold"></i>
                </button>
                <button type="button" @click="formatText('italic')" class="toolbar-btn" title="Italic">
                    <i class="fas fa-italic"></i>
                </button>
                <button type="button" @click="formatText('underline')" class="toolbar-btn" title="Underline">
                    <i class="fas fa-underline"></i>
                </button>
                <div class="toolbar-separator"></div>
                <button type="button" @click="formatText('insertUnorderedList')" class="toolbar-btn" title="Bullet List">
                    <i class="fas fa-list-ul"></i>
                </button>
                <button type="button" @click="formatText('insertOrderedList')" class="toolbar-btn" title="Numbered List">
                    <i class="fas fa-list-ol"></i>
                </button>
                <div class="toolbar-separator"></div>
                <button type="button" @click="formatText('formatBlock', 'h3')" class="toolbar-btn" title="Heading">
                    <i class="fas fa-heading"></i>
                </button>
            </div>
            <div id="projectDescription" 
                 x-model="projectDescription" 
                 class="rich-editor"
                 contenteditable="true"
                 placeholder="Describe the project scope, deliverables, and any special requirements..."
                 @input="projectDescription = $event.target.innerHTML">
            </div>
        </div>
    </div>
</div>
```

### 4. Line Items Section
```html
<div class="card" style="margin-bottom: 32px;">
    <div class="card-header">
        <h4>Line Items</h4>
        <button type="button" @click="showProductSelector = true" class="btn-add-item">
            <i class="fas fa-plus"></i> Add Item
        </button>
    </div>
    
    <!-- Line Items Table -->
    <div class="line-items-container">
        <template x-if="lineItems.length === 0">
            <div class="empty-line-items">
                <i class="fas fa-list"></i>
                <p>No items added yet. Click "Add Item" to get started.</p>
            </div>
        </template>
        
        <template x-for="(item, index) in lineItems" :key="index">
            <div class="line-item">
                <div class="line-item-header">
                    <div class="line-item-title">
                        <input type="text" x-model="item.description" placeholder="Item description" class="item-description">
                    </div>
                    <div class="line-item-actions">
                        <button type="button" @click="toggleItemMenu(index)" class="btn-item-menu">
                            <i class="fas fa-ellipsis-v"></i>
                        </button>
                        <div x-show="item.showMenu" class="item-menu">
                            <button type="button" @click="moveLineItemUp(index)" x-show="index > 0">
                                <i class="fas fa-arrow-up"></i> Move Up
                            </button>
                            <button type="button" @click="moveLineItemDown(index)" x-show="index < lineItems.length - 1">
                                <i class="fas fa-arrow-down"></i> Move Down
                            </button>
                            <button type="button" @click="removeLineItem(index)">
                                <i class="fas fa-trash"></i> Remove
                            </button>
                        </div>
                    </div>
                </div>
                
                <div class="line-item-details">
                    <div class="line-item-grid">
                        <div class="line-item-field">
                            <label>Quantity</label>
                            <input type="number" x-model="item.quantity" min="1" step="1" class="item-quantity">
                        </div>
                        <div class="line-item-field">
                            <label>Unit</label>
                            <input type="text" x-model="item.unit" placeholder="hr, pcs, m²" class="item-unit">
                        </div>
                        <div class="line-item-field">
                            <label>Unit Price</label>
                            <input type="number" x-model="item.unitPrice" step="0.01" class="item-unit-price" @input="onUnitPriceInput(item, $event.target.value)">
                        </div>
                        <div class="line-item-field">
                            <label>Subtotal</label>
                            <div class="item-subtotal" x-text="formatCurrency(calculateSubtotal(item))"></div>
                        </div>
                    </div>
                    
                    <!-- Pricing Method Selection -->
                    <div class="pricing-method">
                        <label>
                            <input type="radio" x-model="item.pricingMethod" value="fixed" @change="onCostOrMarkupInput(item)">
                            Fixed Price
                        </label>
                        <label>
                            <input type="radio" x-model="item.pricingMethod" value="cost_plus" @change="onCostOrMarkupInput(item)">
                            Cost + Markup
                        </label>
                    </div>
                    
                    <!-- Cost + Markup Fields -->
                    <div x-show="item.pricingMethod === 'cost_plus'" class="cost-markup-fields">
                        <div class="cost-markup-grid">
                            <div class="cost-markup-field">
                                <label>Cost Price</label>
                                <input type="number" x-model="item.costPrice" step="0.01" @input="onCostOrMarkupInput(item)">
                            </div>
                            <div class="cost-markup-field">
                                <label>Markup</label>
                                <div class="markup-input-group">
                                    <input type="number" x-model="item.markup" step="0.01" @input="onCostOrMarkupInput(item)">
                                    <select x-model="item.markupType">
                                        <option value="fixed">Fixed</option>
                                        <option value="percent">%</option>
                                    </select>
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

### 5. Terms & Conditions Section
```html
<div class="card" style="margin-bottom: 32px;">
    <div class="card-header">
        <h4>Terms & Conditions</h4>
        <button type="button" @click="loadDefaultTerms" class="btn-load-terms">
            <i class="fas fa-download"></i> Load Default Terms
        </button>
    </div>
    <div class="form-field full-width">
        <div class="rich-editor-container">
            <div class="rich-editor-toolbar">
                <!-- Same toolbar as project description -->
            </div>
            <div id="termsConditions" 
                 x-model="termsConditions" 
                 class="rich-editor"
                 contenteditable="true"
                 placeholder="Enter terms and conditions..."
                 @input="termsConditions = $event.target.innerHTML">
            </div>
        </div>
    </div>
</div>
```

### 6. Attachments Section
```html
<div class="card" style="margin-bottom: 32px;">
    <div class="card-header">
        <h4>Attachments</h4>
    </div>
    <div class="attachments-container">
        <div class="file-upload-area" 
             :class="{ 'drag-over': isDragOver }"
             @dragover.prevent="isDragOver = true"
             @dragleave.prevent="isDragOver = false"
             @drop.prevent="handleFileDrop($event)">
            <input type="file" multiple @change="handleFileSelect($event)" style="display: none;" ref="fileInput">
            <div class="upload-content">
                <i class="fas fa-cloud-upload-alt"></i>
                <p>Drag and drop files here or <button type="button" @click="$refs.fileInput.click()">browse</button></p>
            </div>
        </div>
        
        <!-- Attachments List -->
        <div class="attachments-list">
            <template x-for="(file, index) in attachments" :key="index">
                <div class="attachment-item">
                    <div class="attachment-info">
                        <i class="fas fa-file"></i>
                        <span x-text="getFileName(file)"></span>
                        <span class="file-size" x-text="formatFileSize(file.size)"></span>
                    </div>
                    <div class="attachment-actions">
                        <button type="button" @click="openFileInNewTab(file)" title="Preview">
                            <i class="fas fa-eye"></i>
                        </button>
                        <button type="button" @click="removeAttachment(index)" title="Remove">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </template>
        </div>
    </div>
</div>
```

## 🎨 Design System

### Button Styling
```css
.btn-primary {
    background: var(--dark-purple);
    color: var(--text-white);
    border: none;
    padding: 8px 16px;
    border-radius: var(--border-radius);
    cursor: pointer;
    font-weight: 500;
}

.btn-secondary {
    background: var(--table-bg);
    color: var(--text-white);
    border: 1px solid var(--border-dark);
    padding: 8px 16px;
    border-radius: var(--border-radius);
    cursor: pointer;
}

.btn-success {
    background: var(--success-color);
    color: var(--text-white);
    border: none;
    padding: 8px 16px;
    border-radius: var(--border-radius);
    cursor: pointer;
}

.btn-danger {
    background: var(--danger-color);
    color: var(--text-white);
    border: none;
    padding: 8px 16px;
    border-radius: var(--border-radius);
    cursor: pointer;
}
```

### Form Grid Layout
```css
.form-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px;
}

.form-grid-4 {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 16px;
}

.form-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.form-field label {
    font-size: 0.9rem;
    font-weight: 500;
    color: var(--text-white);
}

.form-field input,
.form-field select {
    padding: 8px 12px;
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
}

.form-field.full-width {
    grid-column: 1 / -1;
}
```

### Rich Editor Styling
```css
.rich-editor-container {
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
}

.rich-editor-toolbar {
    display: flex;
    gap: 4px;
    padding: 8px;
    border-bottom: 1px solid var(--border-dark);
    background: var(--section-bg);
}

.toolbar-btn {
    padding: 6px 8px;
    background: var(--table-bg);
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    color: var(--text-gray);
    cursor: pointer;
    font-size: 0.8rem;
}

.toolbar-btn:hover {
    background: var(--border-dark);
    color: var(--text-white);
}

.rich-editor {
    min-height: 120px;
    padding: 12px;
    color: var(--text-white);
    outline: none;
    line-height: 1.5;
}

.rich-editor:focus {
    background: var(--section-bg);
}
```

### Line Item Styling
```css
.line-item {
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    padding: 16px;
    margin-bottom: 12px;
    background: var(--section-bg);
}

.line-item-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 12px;
}

.line-item-title {
    flex: 1;
}

.item-description {
    width: 100%;
    padding: 8px 12px;
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
    color: var(--text-white);
}

.line-item-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 1fr 1fr;
    gap: 12px;
    margin-bottom: 12px;
}

.line-item-field {
    display: flex;
    flex-direction: column;
    gap: 4px;
}

.line-item-field label {
    font-size: 0.8rem;
    color: var(--text-gray);
}

.line-item-field input {
    padding: 6px 8px;
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    background: var(--main-bg);
    color: var(--text-white);
    font-size: 0.9rem;
}

.item-subtotal {
    padding: 6px 8px;
    background: var(--table-bg);
    border-radius: 4px;
    font-weight: 600;
    text-align: right;
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function quoteApp() {
    const pb = window.authManager.pb;
    
    return {
        // Core data
        currentQuoteId: null,
        customers: [],
        products: [],
        lineItems: [],

        // Form fields
        selectedCustomer: '',
        jobTitle: '',
        quoteNumber: null,
        issueDate: formatDate(new Date()),
        expiryDate: formatDate(new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)),
        quoteCurrency: 'NOK',
        availableCurrencies: [],
        standardExpiryDays: 30,
        expiryPreset: '30',
        termsConditions: '',
        projectDescription: '',

        // File upload
        attachments: [],
        isDragOver: false,

        // UI State
        productSearch: '',
        showCreateClientModal: false,
        showProductSelector: false,
        newClient: { name: '', email: '', phone: '', status: 'new_lead', leadSource: '', address: '' },
        isPreviewMode: false,
        isLoading: true,
        
        // Signature functionality
        showSignatureModal: false,
        signatureData: null,
        currentSignature: null,
        
        // Computed properties
        get filteredProducts() { ... },
        get subtotal() { ... },
        get vatTotal() { ... },
        get total() { ... },
        
        // Methods
        async init() { ... },
        async fetchCustomers() { ... },
        async fetchProducts() { ... },
        async loadQuoteFromUrl() { ... },
        calculateSellingPrice(product) { ... },
        calculateLineItemPrice(item) { ... },
        addLineItem() { ... },
        selectProduct(product) { ... },
        removeLineItem(index) { ... },
        moveLineItemUp(index) { ... },
        moveLineItemDown(index) { ... },
        async submitQuote(shouldSend = false) { ... },
        togglePreviewMode() { ... },
        async sendQuote() { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Quote Initialization
```javascript
async init() {
    try {
        this.isLoading = true;
        await window.authManager.authenticate();
        
        // Load user with company details
        const currentUser = await pb.collection('users').getOne(pb.authStore.model.id, {
            expand: 'company'
        });
        pb.authStore.model = currentUser;
        
        // Initialize currency manager
        if (window.currencyManager) {
            this.availableCurrencies = await window.currencyManager.getAvailableCurrencies();
            this.quoteCurrency = await window.currencyManager.getUserCurrency();
        }
        
        // Load company settings for expiry days
        let companyExpiryTime = '1 month';
        if (currentUser?.company) {
            const company = await pb.collection('companies').getOne(currentUser.company);
            companyExpiryTime = company.expiry_time || '1 month';
        }
        
        // Convert expiry time to days
        const expiryTimeToDays = {
            '7 days': '7',
            '1 month': '30',
            '2 months': '60',
            '3 months': '90'
        };
        
        this.standardExpiryDays = expiryTimeToDays[companyExpiryTime] || '30';
        this.expiryPreset = this.standardExpiryDays;
        
        // Set default dates for new quotes
        const quoteId = new URLSearchParams(window.location.search).get('id');
        if (!quoteId) {
            const today = new Date();
            const expiry = new Date(today);
            const expiryDays = parseInt(this.standardExpiryDays) || 30;
            expiry.setDate(today.getDate() + expiryDays);
            this.issueDate = formatDate(today);
            this.expiryDate = formatDate(expiry);
        }
        
        // Fetch data
        await Promise.all([
            this.fetchCustomers(),
            this.fetchProducts(),
            this.loadQuoteFromUrl()
        ]);
        
    } catch (error) {
        console.error("Failed to initialize quote app:", error);
    } finally {
        this.isLoading = false;
    }
}
```

#### 2. Pricing Calculations
```javascript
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

calculateLineItemPrice(item) {
    const quantity = parseFloat(item.quantity) || 0;
    const unitPrice = parseFloat(item.unitPrice) || 0;
    return quantity * unitPrice;
}

get subtotal() {
    return this.lineItems.reduce((sum, item) => sum + this.calculateLineItemPrice(item), 0);
}

get vatTotal() {
    return this.lineItems.reduce((sum, item) => {
        const subtotal = this.calculateLineItemPrice(item);
        const vatRate = parseFloat(item.vatRate) || 25;
        return sum + (subtotal * vatRate / 100);
    }, 0);
}

get total() {
    return this.subtotal + this.vatTotal;
}
```

#### 3. Line Item Management
```javascript
addLineItem() {
    this.lineItems.push({
        description: '',
        quantity: 1,
        unit: 'hr',
        unitPrice: 0,
        vatRate: 25,
        pricingMethod: 'fixed',
        costPrice: 0,
        markup: 0,
        markupType: 'percent',
        showMenu: false
    });
}

selectProduct(product) {
    const newItem = {
        description: product.name,
        quantity: 1,
        unit: product.unit || 'hr',
        unitPrice: this.calculateSellingPrice(product),
        vatRate: parseFloat(product.vat_rate) || 25,
        pricingMethod: product.pricing_method || 'fixed',
        costPrice: parseFloat(product.cost_price) || 0,
        markup: parseFloat(product.markup) || 0,
        markupType: product.markup_type || 'percent',
        showMenu: false
    };
    
    this.lineItems.push(newItem);
    this.showProductSelector = false;
    this.productSearch = '';
}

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
```

#### 4. Quote Submission
```javascript
async submitQuote(shouldSend = false) {
    try {
        // Validation
        if (!this.jobTitle.trim()) {
            this.showSaveNotification('Job title is required.', 'error');
            return;
        }
        
        if (!this.selectedCustomer) {
            this.showSaveNotification('Please select a client.', 'error');
            return;
        }
        
        if (this.lineItems.length === 0) {
            this.showSaveNotification('Please add at least one line item.', 'error');
            return;
        }
        
        // Prepare quote data
        const quoteData = {
            title: this.jobTitle,
            client: this.selectedCustomer,
            issue_date: this.issueDate,
            expiry_date: this.expiryDate,
            currency: this.quoteCurrency,
            line_items: this.lineItems,
            project_description: this.projectDescription,
            terms_conditions: this.termsConditions,
            status: shouldSend ? 'sent' : 'draft',
            total_inc_vat: this.total,
            subtotal: this.subtotal,
            vat_total: this.vatTotal
        };
        
        // Save to database
        let savedQuote;
        if (this.currentQuoteId) {
            savedQuote = await pb.collection('quotes').update(this.currentQuoteId, quoteData);
        } else {
            savedQuote = await pb.collection('quotes').create(quoteData);
            this.currentQuoteId = savedQuote.id;
        }
        
        // Send if requested
        if (shouldSend) {
            await this.sendQuote();
        }
        
        this.showSaveNotification(
            shouldSend ? 'Quote saved and sent successfully!' : 'Quote saved as draft.',
            'success'
        );
        
    } catch (error) {
        console.error('Failed to save quote:', error);
        this.showSaveNotification('Failed to save quote. Please try again.', 'error');
    }
}
```

#### 5. File Upload Handling
```javascript
handleFileSelect(event) {
    const files = Array.from(event.target.files);
    this.addFiles(files);
}

handleFileDrop(event) {
    this.isDragOver = false;
    const files = Array.from(event.dataTransfer.files);
    this.addFiles(files);
}

addFiles(files) {
    files.forEach(file => {
        // Validate file type and size
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            this.showSaveNotification(`File ${file.name} is too large. Maximum size is 10MB.`, 'error');
            return;
        }
        
        // Add to attachments
        this.attachments.push({
            name: file.name,
            size: file.size,
            type: file.type,
            file: file
        });
    });
}

removeAttachment(index) {
    this.attachments.splice(index, 1);
}

formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
```

## 📊 Data Structure

### Quote Object
```javascript
{
    id: string,                    // Quote ID
    title: string,                 // Job title
    client: string,                // Client reference
    issue_date: date,              // Issue date
    expiry_date: date,             // Expiry date
    currency: string,              // Currency code
    line_items: array,             // Line items array
    project_description: string,   // Project description (HTML)
    terms_conditions: string,      // Terms and conditions (HTML)
    status: string,                // Quote status
    total_inc_vat: number,         // Total including VAT
    subtotal: number,              // Subtotal
    vat_total: number,             // VAT total
    attachments: array,            // File attachments
    signature: string,             // Digital signature
    created: date,                 // Creation timestamp
    updated: date                  // Last update timestamp
}
```

### Line Item Object
```javascript
{
    description: string,           // Item description
    quantity: number,              // Quantity
    unit: string,                  // Unit (hr, pcs, m², etc.)
    unitPrice: number,             // Unit price
    vatRate: number,               // VAT rate percentage
    pricingMethod: string,         // 'fixed' or 'cost_plus'
    costPrice: number,             // Cost price (for cost_plus)
    markup: number,                // Markup amount/percentage
    markupType: string,            // 'fixed' or 'percent'
    showMenu: boolean              // UI state for item menu
}
```

### Database Schema (PocketBase)
```sql
CREATE TABLE quotes (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    client TEXT REFERENCES clients(id),
    issue_date TEXT,
    expiry_date TEXT,
    currency TEXT DEFAULT 'NOK',
    line_items JSON,
    project_description TEXT,
    terms_conditions TEXT,
    status TEXT DEFAULT 'draft',
    total_inc_vat REAL DEFAULT 0,
    subtotal REAL DEFAULT 0,
    vat_total REAL DEFAULT 0,
    attachments JSON,
    signature TEXT,
    company TEXT REFERENCES companies(id),
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Quote Creation
1. **Job Details**: Enter job title and select client
2. **Dates & Currency**: Set issue date, expiry date, and currency
3. **Project Description**: Use rich text editor for project scope
4. **Line Items**: Add products/services with pricing
5. **Terms & Conditions**: Add legal terms and conditions
6. **Attachments**: Upload relevant files
7. **Preview**: Review quote before sending
8. **Save/Send**: Save as draft or send to client

### 2. Line Item Management
1. **Add Items**: Select from product catalog or create custom items
2. **Pricing Methods**: Choose between fixed price or cost + markup
3. **Quantity & Units**: Set quantity and unit of measurement
4. **Pricing**: Set unit price or cost/markup values
5. **Reordering**: Move items up/down in the list
6. **Removal**: Remove unwanted items

### 3. Rich Text Editing
1. **Formatting**: Bold, italic, underline text
2. **Lists**: Create bullet and numbered lists
3. **Headings**: Add section headings
4. **Default Content**: Load company default descriptions
5. **Real-time Preview**: See formatting as you type

### 4. File Management
1. **Drag & Drop**: Drag files directly onto upload area
2. **Browse**: Click to select files from file system
3. **Validation**: File size and type validation
4. **Preview**: View files in new tab
5. **Removal**: Remove unwanted attachments

### 5. Quote Actions
1. **Save Draft**: Save work in progress
2. **Preview**: Switch to preview mode
3. **Send**: Send quote to client via email
4. **Test Email**: Send test email to verify delivery
5. **Delete**: Remove quote from system

## 🎨 UI Components

### 1. Action Buttons
```html
<button type="button" class="btn-primary" @click="submitQuote(false)">
    <i class="fas fa-save"></i> Save Draft
</button>
```

### 2. Client Selection
```html
<div class="client-select-container">
    <select x-model="selectedCustomer" @change="onCustomerChange">
        <option value="">Select a client...</option>
        <template x-for="customer in customers" :key="customer.id">
            <option :value="customer.id" x-text="customer.name"></option>
        </template>
    </select>
    <button type="button" @click="showCreateClientModal = true">
        <i class="fas fa-plus"></i>
    </button>
</div>
```

### 3. Line Item
```html
<div class="line-item">
    <div class="line-item-header">
        <input type="text" x-model="item.description" placeholder="Item description">
        <button type="button" @click="toggleItemMenu(index)">
            <i class="fas fa-ellipsis-v"></i>
        </button>
    </div>
    <div class="line-item-grid">
        <div class="line-item-field">
            <label>Quantity</label>
            <input type="number" x-model="item.quantity" min="1">
        </div>
        <div class="line-item-field">
            <label>Unit Price</label>
            <input type="number" x-model="item.unitPrice" step="0.01">
        </div>
        <div class="line-item-field">
            <label>Subtotal</label>
            <div class="item-subtotal" x-text="formatCurrency(calculateSubtotal(item))"></div>
        </div>
    </div>
</div>
```

### 4. File Upload
```html
<div class="file-upload-area" 
     :class="{ 'drag-over': isDragOver }"
     @dragover.prevent="isDragOver = true"
     @drop.prevent="handleFileDrop($event)">
    <div class="upload-content">
        <i class="fas fa-cloud-upload-alt"></i>
        <p>Drag and drop files here or <button type="button">browse</button></p>
    </div>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **Form Input** → Alpine.js State → Real-time Validation
2. **Line Item Changes** → Price Recalculation → UI Update
3. **Currency Change** → Price Reformatting → Display Update
4. **File Upload** → Validation → Attachment List Update

### Key State Variables
```javascript
// Quote Data
currentQuoteId: null              // Current quote being edited
jobTitle: ''                      // Job title
selectedCustomer: ''              // Selected client ID
issueDate: ''                     // Issue date
expiryDate: ''                    // Expiry date
quoteCurrency: 'NOK'              // Currency
projectDescription: ''            // Project description (HTML)
termsConditions: ''               // Terms and conditions (HTML)

// Line Items
lineItems: []                     // Array of line items
products: []                      // Available products
customers: []                     // Available clients

// UI State
isPreviewMode: false              // Preview mode toggle
isLoading: true                   // Loading state
showCreateClientModal: false      // Client creation modal
showProductSelector: false        // Product selection modal

// File Management
attachments: []                   // File attachments
isDragOver: false                 // Drag and drop state
```

## 📱 Responsive Design

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .form-grid {
        grid-template-columns: 1fr;
        gap: 12px;
    }
    
    .form-grid-4 {
        grid-template-columns: 1fr 1fr;
        gap: 12px;
    }
    
    .line-item-grid {
        grid-template-columns: 1fr 1fr;
        gap: 8px;
    }
    
    .actions {
        flex-direction: column;
        gap: 8px;
    }
    
    .rich-editor-toolbar {
        flex-wrap: wrap;
        gap: 2px;
    }
    
    .toolbar-btn {
        padding: 8px;
        font-size: 0.9rem;
    }
}
```

## 🔐 Security & Validation

### Input Validation
```javascript
async submitQuote(shouldSend = false) {
    // Required field validation
    if (!this.jobTitle.trim()) {
        this.showSaveNotification('Job title is required.', 'error');
        return;
    }
    
    if (!this.selectedCustomer) {
        this.showSaveNotification('Please select a client.', 'error');
        return;
    }
    
    if (this.lineItems.length === 0) {
        this.showSaveNotification('Please add at least one line item.', 'error');
        return;
    }
    
    // Date validation
    if (new Date(this.expiryDate) <= new Date(this.issueDate)) {
        this.showSaveNotification('Expiry date must be after issue date.', 'error');
        return;
    }
}
```

### File Validation
```javascript
addFiles(files) {
    files.forEach(file => {
        // File size validation
        const maxSize = 10 * 1024 * 1024; // 10MB
        if (file.size > maxSize) {
            this.showSaveNotification(`File ${file.name} is too large. Maximum size is 10MB.`, 'error');
            return;
        }
        
        // File type validation
        const allowedTypes = ['image/', 'application/pdf', 'text/'];
        const isAllowed = allowedTypes.some(type => file.type.startsWith(type));
        if (!isAllowed) {
            this.showSaveNotification(`File type ${file.type} is not allowed.`, 'error');
            return;
        }
        
        this.attachments.push({
            name: file.name,
            size: file.size,
            type: file.type,
            file: file
        });
    });
}
```

## 🚀 Performance Optimizations

### 1. Debounced Price Calculations
```javascript
onUnitPriceInput(item, value) {
    // Debounce price calculations to avoid excessive updates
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

### 2. Lazy Loading
```javascript
async fetchProducts() {
    try {
        const productList = await pb.collection('products').getFullList({ sort: 'name' });
        this.products = productList.map(p => ({
            ...p,
            price: this.calculateSellingPrice(p)
        }));
    } catch (error) {
        console.error("Failed to fetch products:", error);
        this.products = [];
    }
}
```

### 3. Efficient File Handling
```javascript
handleFileDrop(event) {
    this.isDragOver = false;
    const files = Array.from(event.dataTransfer.files);
    
    // Process files in chunks to avoid blocking UI
    const chunkSize = 5;
    for (let i = 0; i < files.length; i += chunkSize) {
        const chunk = files.slice(i, i + chunkSize);
        setTimeout(() => {
            this.addFiles(chunk);
        }, i * 100);
    }
}
```

## 🎯 Error Handling

### User Feedback
```javascript
showSaveNotification(message, type = 'info') {
    // Create notification element
    const notification = document.createElement('div');
    notification.className = `notification notification-${type}`;
    notification.innerHTML = `
        <span>${message}</span>
        <button onclick="this.parentElement.remove()">&times;</button>
    `;
    
    // Add to page
    document.body.appendChild(notification);
    
    // Auto-remove after 3 seconds
    setTimeout(() => {
        if (notification.parentElement) {
            notification.remove();
        }
    }, 3000);
}
```

### Graceful Degradation
```javascript
// Fallback for missing currency data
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
- [ ] Page header with action buttons
- [ ] Quote details form with client selection
- [ ] Project description rich text editor
- [ ] Line items management section
- [ ] Terms & conditions rich text editor
- [ ] File attachments section
- [ ] Preview mode toggle
- [ ] Save and send functionality

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Quote initialization and loading
- [ ] Client and product data fetching
- [ ] Line item management (add, remove, reorder)
- [ ] Pricing calculations (fixed and cost-plus)
- [ ] Rich text editing functionality
- [ ] File upload and validation
- [ ] Quote submission and sending
- [ ] Preview mode implementation
- [ ] Error handling and validation

### CSS Styling
- [ ] Button styling system
- [ ] Form grid layouts
- [ ] Rich text editor styling
- [ ] Line item styling
- [ ] File upload area styling
- [ ] Responsive design
- [ ] Preview mode styling

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] Currency management
- [ ] File upload system
- [ ] Email sending functionality
- [ ] Signature system
- [ ] Audit logging

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Quote creation/editing page with all its advanced features including pricing calculations, rich text editing, file management, and preview functionality. 