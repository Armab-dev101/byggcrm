# Handwork CRM - Quote Preview System Complete Specification

## 🎯 System Overview

**Quote Preview System** is an integrated preview functionality within the quote creation/editing page that allows users to see exactly how their quote will appear to clients before sending. It provides a professional, print-ready layout with all quote details, line items, pricing, and company branding.

## 📱 Preview Mode Structure

### 1. Preview Mode Toggle
```html
<!-- Toggle between Edit and Preview modes -->
<template x-if="!isPreviewMode">
    <button type="button" class="btn-secondary" @click="togglePreviewMode">
        <i class="fas fa-eye"></i> Preview
    </button>
</template>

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
```

### 2. Preview Container
```html
<!-- Preview Mode Display -->
<div x-show="isPreviewMode" class="quote-preview-container">
    <div class="quote-preview-document">
        <!-- Company Header -->
        <div class="company-header">
            <div class="company-info">
                <h1 class="company-name" x-text="currentCompany?.name || 'Company Name'"></h1>
                <div class="company-details">
                    <p x-show="currentCompany?.address" x-text="currentCompany.address"></p>
                    <p x-show="currentCompany?.phone" x-text="'Phone: ' + currentCompany.phone"></p>
                    <p x-show="currentCompany?.email" x-text="'Email: ' + currentCompany.email"></p>
                    <p x-show="currentCompany?.organization_number" x-text="'Org. No: ' + currentCompany.organization_number"></p>
                </div>
            </div>
            <div class="company-logo">
                <img x-show="currentCompany?.logo" :src="currentCompany.logo" alt="Company Logo">
            </div>
        </div>

        <!-- Quote Header -->
        <div class="quote-header">
            <div class="quote-title">
                <h2>QUOTE</h2>
                <p class="job-title" x-text="jobTitle || 'Job Title'"></p>
            </div>
            <div class="quote-meta">
                <div class="quote-number" x-text="'Quote #: ' + (quoteNumber || 'DRAFT')"></div>
                <div class="quote-date" x-text="'Date: ' + formatDate(issueDate)"></div>
                <div class="quote-expiry" x-text="'Valid until: ' + formatDate(expiryDate)"></div>
            </div>
        </div>

        <!-- Client Information -->
        <div class="client-section">
            <h3>Client Information</h3>
            <div class="client-details">
                <div class="client-name" x-text="getSelectedCustomer()?.name || 'Client Name'"></div>
                <div class="client-contact">
                    <p x-show="getSelectedCustomer()?.email" x-text="getSelectedCustomer()?.email"></p>
                    <p x-show="getSelectedCustomer()?.phone" x-text="getSelectedCustomer()?.phone"></p>
                    <p x-show="getSelectedCustomer()?.address" x-text="getSelectedCustomer()?.address"></p>
                </div>
            </div>
        </div>

        <!-- Project Description -->
        <div x-show="projectDescription" class="project-description-section">
            <h3>Project Description</h3>
            <div class="project-content" x-html="projectDescription"></div>
        </div>

        <!-- Line Items Table -->
        <div class="line-items-section">
            <h3>Services & Products</h3>
            <div class="line-items-table">
                <div class="table-header">
                    <div class="col-description">Description</div>
                    <div class="col-quantity">Qty</div>
                    <div class="col-unit">Unit</div>
                    <div class="col-price">Unit Price</div>
                    <div class="col-total">Total</div>
                </div>
                
                <template x-for="(item, index) in lineItems" :key="index">
                    <div class="table-row">
                        <div class="col-description" x-text="item.description"></div>
                        <div class="col-quantity" x-text="item.quantity"></div>
                        <div class="col-unit" x-text="item.unit"></div>
                        <div class="col-price" x-text="formatCurrency(item.unitPrice, quoteCurrency)"></div>
                        <div class="col-total" x-text="formatCurrency(calculateSubtotal(item), quoteCurrency)"></div>
                    </div>
                </template>
            </div>
        </div>

        <!-- Totals Section -->
        <div class="totals-section">
            <div class="totals-table">
                <div class="total-row">
                    <span class="total-label">Subtotal:</span>
                    <span class="total-value" x-text="formatCurrency(subtotal, quoteCurrency)"></span>
                </div>
                <div class="total-row">
                    <span class="total-label">VAT (25%):</span>
                    <span class="total-value" x-text="formatCurrency(vatTotal, quoteCurrency)"></span>
                </div>
                <div class="total-row total-final">
                    <span class="total-label">Total:</span>
                    <span class="total-value" x-text="formatCurrency(total, quoteCurrency)"></span>
                </div>
            </div>
        </div>

        <!-- Terms & Conditions -->
        <div x-show="termsConditions" class="terms-section">
            <h3>Terms & Conditions</h3>
            <div class="terms-content" x-html="termsConditions"></div>
        </div>

        <!-- Attachments -->
        <div x-show="attachments.length > 0" class="attachments-section">
            <h3>Attachments</h3>
            <div class="attachments-list">
                <template x-for="(file, index) in attachments" :key="index">
                    <div class="attachment-item">
                        <i class="fas fa-paperclip"></i>
                        <span x-text="getFileName(file)"></span>
                        <span class="file-size" x-text="formatFileSize(file.size)"></span>
                    </div>
                </template>
            </div>
        </div>

        <!-- Signature Section -->
        <div class="signature-section">
            <div class="signature-line"></div>
            <div class="signature-info">
                <p>Authorized Signature</p>
                <p x-text="currentUser?.name || 'Your Name'"></p>
                <p x-text="currentCompany?.name || 'Company Name'"></p>
            </div>
        </div>
    </div>
</div>
```

## 🎨 Preview Design System

### Preview Container Styling
```css
.quote-preview-container {
    background: var(--main-bg);
    padding: 24px;
    border-radius: var(--border-radius);
    border: 1px solid var(--border-dark);
}

.quote-preview-document {
    background: white;
    color: #333;
    max-width: 800px;
    margin: 0 auto;
    padding: 40px;
    box-shadow: 0 4px 6px rgba(0, 0, 0, 0.1);
    font-family: 'Arial', sans-serif;
    line-height: 1.6;
}

/* Print-specific styles */
@media print {
    .quote-preview-document {
        box-shadow: none;
        padding: 20px;
        max-width: none;
    }
    
    .preview-actions {
        display: none;
    }
}
```

### Company Header Styling
```css
.company-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 40px;
    padding-bottom: 20px;
    border-bottom: 2px solid #333;
}

.company-info {
    flex: 1;
}

.company-name {
    font-size: 2rem;
    font-weight: bold;
    color: var(--dark-purple);
    margin: 0 0 12px 0;
}

.company-details {
    font-size: 0.9rem;
    color: #666;
}

.company-details p {
    margin: 4px 0;
}

.company-logo {
    width: 120px;
    height: 80px;
    display: flex;
    align-items: center;
    justify-content: center;
}

.company-logo img {
    max-width: 100%;
    max-height: 100%;
    object-fit: contain;
}
```

### Quote Header Styling
```css
.quote-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 30px;
}

.quote-title h2 {
    font-size: 1.5rem;
    font-weight: bold;
    color: #333;
    margin: 0 0 8px 0;
}

.job-title {
    font-size: 1.2rem;
    color: var(--dark-purple);
    margin: 0;
    font-weight: 600;
}

.quote-meta {
    text-align: right;
    font-size: 0.9rem;
    color: #666;
}

.quote-meta > div {
    margin: 4px 0;
}
```

### Client Section Styling
```css
.client-section {
    margin-bottom: 30px;
    padding: 20px;
    background: #f8f9fa;
    border-radius: 8px;
}

.client-section h3 {
    font-size: 1.1rem;
    font-weight: bold;
    color: #333;
    margin: 0 0 12px 0;
}

.client-name {
    font-size: 1.1rem;
    font-weight: 600;
    color: #333;
    margin-bottom: 8px;
}

.client-contact p {
    margin: 4px 0;
    color: #666;
    font-size: 0.9rem;
}
```

### Line Items Table Styling
```css
.line-items-section {
    margin-bottom: 30px;
}

.line-items-section h3 {
    font-size: 1.1rem;
    font-weight: bold;
    color: #333;
    margin: 0 0 16px 0;
}

.line-items-table {
    border: 1px solid #ddd;
    border-radius: 6px;
    overflow: hidden;
}

.table-header {
    display: grid;
    grid-template-columns: 3fr 1fr 1fr 1fr 1fr;
    background: var(--dark-purple);
    color: white;
    font-weight: 600;
    padding: 12px 16px;
}

.table-row {
    display: grid;
    grid-template-columns: 3fr 1fr 1fr 1fr 1fr;
    padding: 12px 16px;
    border-bottom: 1px solid #eee;
}

.table-row:last-child {
    border-bottom: none;
}

.table-row:nth-child(even) {
    background: #f8f9fa;
}

.col-description {
    font-weight: 500;
}

.col-quantity,
.col-unit,
.col-price,
.col-total {
    text-align: center;
}

.col-total {
    font-weight: 600;
}
```

### Totals Section Styling
```css
.totals-section {
    margin-bottom: 30px;
}

.totals-table {
    margin-left: auto;
    width: 300px;
}

.total-row {
    display: flex;
    justify-content: space-between;
    padding: 8px 0;
    border-bottom: 1px solid #eee;
}

.total-row:last-child {
    border-bottom: none;
}

.total-label {
    font-weight: 500;
    color: #333;
}

.total-value {
    font-weight: 600;
    color: #333;
}

.total-final {
    font-size: 1.1rem;
    font-weight: bold;
    color: var(--dark-purple);
    border-top: 2px solid #333;
    padding-top: 12px;
    margin-top: 8px;
}
```

### Content Sections Styling
```css
.project-description-section,
.terms-section {
    margin-bottom: 30px;
}

.project-description-section h3,
.terms-section h3 {
    font-size: 1.1rem;
    font-weight: bold;
    color: #333;
    margin: 0 0 16px 0;
    padding-bottom: 8px;
    border-bottom: 1px solid #ddd;
}

.project-content,
.terms-content {
    line-height: 1.6;
    color: #333;
}

/* Rich text content styling */
.project-content h3,
.terms-content h3 {
    font-size: 1.1rem;
    font-weight: bold;
    margin: 16px 0 8px 0;
    color: var(--dark-purple);
}

.project-content ul,
.terms-content ul,
.project-content ol,
.terms-content ol {
    margin: 8px 0;
    padding-left: 20px;
}

.project-content li,
.terms-content li {
    margin: 4px 0;
}
```

### Attachments Section Styling
```css
.attachments-section {
    margin-bottom: 30px;
}

.attachments-section h3 {
    font-size: 1.1rem;
    font-weight: bold;
    color: #333;
    margin: 0 0 16px 0;
}

.attachments-list {
    background: #f8f9fa;
    border-radius: 6px;
    padding: 16px;
}

.attachment-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 0;
    border-bottom: 1px solid #eee;
}

.attachment-item:last-child {
    border-bottom: none;
}

.attachment-item i {
    color: var(--dark-purple);
    width: 16px;
}

.file-size {
    color: #666;
    font-size: 0.8rem;
    margin-left: auto;
}
```

### Signature Section Styling
```css
.signature-section {
    margin-top: 60px;
    padding-top: 40px;
    border-top: 1px solid #ddd;
}

.signature-line {
    width: 200px;
    height: 1px;
    background: #333;
    margin-bottom: 20px;
}

.signature-info {
    text-align: center;
}

.signature-info p {
    margin: 4px 0;
    color: #666;
    font-size: 0.9rem;
}

.signature-info p:first-child {
    font-weight: 600;
    color: #333;
}
```

## 🔧 JavaScript Functionality

### Preview Mode Toggle
```javascript
togglePreviewMode() {
    this.isPreviewMode = !this.isPreviewMode;
    
    if (this.isPreviewMode) {
        // Scroll to top when entering preview mode
        window.scrollTo(0, 0);
        
        // Update page title for preview
        document.title = 'Quote Preview - Handwork CRM';
    } else {
        // Restore original title
        document.title = 'Handwork - Quote';
    }
}
```

### Preview Data Computations
```javascript
// Computed properties for preview
get currentUser() {
    return pb.authStore.model;
}

get currentCompany() {
    const user = pb.authStore.model;
    if (user?.expand?.company) {
        return user.expand.company;
    }
    return null;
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

### Date Formatting for Preview
```javascript
formatDate(dateString) {
    if (!dateString) return '';
    
    const date = new Date(dateString);
    return date.toLocaleDateString('nb-NO', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    });
}
```

### Currency Formatting for Preview
```javascript
formatCurrency(value, currency = null) {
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

### File Name and Size Formatting
```javascript
getFileName(file) {
    if (file.name) {
        return file.name;
    }
    if (file.file) {
        return file.file.name;
    }
    return 'Unknown file';
}

formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}
```

## 📊 Preview Data Structure

### Preview Quote Object
```javascript
{
    // Quote Details
    jobTitle: string,              // Job title
    quoteNumber: string,           // Quote number
    issueDate: date,               // Issue date
    expiryDate: date,              // Expiry date
    quoteCurrency: string,         // Currency code
    
    // Client Information
    selectedCustomer: string,      // Client ID
    customer: {                    // Client object
        name: string,
        email: string,
        phone: string,
        address: string
    },
    
    // Content
    projectDescription: string,    // HTML content
    termsConditions: string,       // HTML content
    
    // Line Items
    lineItems: [                   // Array of line items
        {
            description: string,
            quantity: number,
            unit: string,
            unitPrice: number,
            vatRate: number
        }
    ],
    
    // Attachments
    attachments: [                 // Array of files
        {
            name: string,
            size: number,
            type: string
        }
    ],
    
    // Company Information
    company: {                     // Company object
        name: string,
        address: string,
        phone: string,
        email: string,
        organization_number: string,
        logo: string
    }
}
```

## 🎯 User Interactions

### 1. Preview Mode Navigation
1. **Enter Preview**: Click "Preview" button from edit mode
2. **Exit Preview**: Click "Back to Edit" button
3. **Send from Preview**: Click "Send Quote" button
4. **Print Preview**: Use browser print function

### 2. Preview Content Display
1. **Company Header**: Shows company logo, name, and contact details
2. **Quote Information**: Displays quote number, dates, and job title
3. **Client Details**: Shows selected client information
4. **Project Description**: Renders rich text content
5. **Line Items**: Displays formatted table with pricing
6. **Totals**: Shows subtotal, VAT, and final total
7. **Terms & Conditions**: Renders legal terms
8. **Attachments**: Lists attached files
9. **Signature Area**: Shows signature line and company info

### 3. Print Functionality
1. **Print Preview**: Browser's print preview
2. **Print Settings**: Configure paper size and margins
3. **Print to PDF**: Save as PDF document
4. **Print to Paper**: Physical printing

## 🎨 UI Components

### 1. Preview Toggle Button
```html
<button type="button" class="btn-secondary" @click="togglePreviewMode">
    <i class="fas fa-eye"></i> Preview
</button>
```

### 2. Preview Actions
```html
<div class="preview-actions">
    <button type="button" class="btn-secondary" @click="togglePreviewMode">
        <i class="fas fa-edit"></i> Back to Edit
    </button>
    <button type="button" class="btn-success" @click="sendQuote">
        <i class="fas fa-paper-plane"></i> Send Quote
    </button>
</div>
```

### 3. Preview Document Container
```html
<div class="quote-preview-document">
    <!-- All preview content -->
</div>
```

### 4. Line Items Table
```html
<div class="line-items-table">
    <div class="table-header">
        <div class="col-description">Description</div>
        <div class="col-quantity">Qty</div>
        <div class="col-unit">Unit</div>
        <div class="col-price">Unit Price</div>
        <div class="col-total">Total</div>
    </div>
    <!-- Table rows -->
</div>
```

## 🔄 State Management

### Preview Mode State
```javascript
// UI State
isPreviewMode: false,              // Preview mode toggle
isLoading: true,                   // Loading state

// Preview Data
currentQuoteId: null,              // Current quote being previewed
jobTitle: '',                      // Job title for preview
selectedCustomer: '',              // Selected client
issueDate: '',                     // Issue date
expiryDate: '',                    // Expiry date
quoteCurrency: 'NOK',              // Currency for formatting
projectDescription: '',            // Project description HTML
termsConditions: '',               // Terms and conditions HTML
lineItems: [],                     // Line items array
attachments: []                    // File attachments
```

### Reactive Data Flow
1. **Edit Mode Changes** → Alpine.js State → Preview Content Update
2. **Preview Toggle** → UI Mode Switch → Document Layout Change
3. **Data Updates** → Real-time Preview Refresh → Content Synchronization

## 📱 Responsive Design

### Print Optimizations
```css
@media print {
    .quote-preview-document {
        box-shadow: none;
        padding: 20px;
        max-width: none;
        margin: 0;
    }
    
    .preview-actions,
    .menu-container,
    .header-actions {
        display: none !important;
    }
    
    .company-header {
        page-break-inside: avoid;
    }
    
    .line-items-table {
        page-break-inside: avoid;
    }
    
    .totals-section {
        page-break-inside: avoid;
    }
}
```

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .quote-preview-document {
        padding: 20px;
        margin: 0;
    }
    
    .company-header {
        flex-direction: column;
        gap: 16px;
    }
    
    .quote-header {
        flex-direction: column;
        gap: 16px;
    }
    
    .table-header,
    .table-row {
        grid-template-columns: 2fr 1fr 1fr 1fr;
    }
    
    .col-unit {
        display: none;
    }
    
    .totals-table {
        width: 100%;
    }
}
```

## 🔐 Security & Validation

### Content Sanitization
```javascript
// Sanitize HTML content for preview
sanitizeHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = html;
    
    // Remove potentially dangerous tags
    const dangerousTags = ['script', 'iframe', 'object', 'embed'];
    dangerousTags.forEach(tag => {
        const elements = div.getElementsByTagName(tag);
        while (elements.length > 0) {
            elements[0].parentNode.removeChild(elements[0]);
        }
    });
    
    return div.innerHTML;
}
```

### Preview Data Validation
```javascript
validatePreviewData() {
    const errors = [];
    
    if (!this.jobTitle.trim()) {
        errors.push('Job title is required');
    }
    
    if (!this.selectedCustomer) {
        errors.push('Client selection is required');
    }
    
    if (this.lineItems.length === 0) {
        errors.push('At least one line item is required');
    }
    
    if (new Date(this.expiryDate) <= new Date(this.issueDate)) {
        errors.push('Expiry date must be after issue date');
    }
    
    return errors;
}
```

## 🚀 Performance Optimizations

### 1. Lazy Preview Rendering
```javascript
togglePreviewMode() {
    this.isPreviewMode = !this.isPreviewMode;
    
    if (this.isPreviewMode) {
        // Validate data before showing preview
        const errors = this.validatePreviewData();
        if (errors.length > 0) {
            this.showSaveNotification(errors.join(', '), 'error');
            this.isPreviewMode = false;
            return;
        }
        
        // Scroll to top for better UX
        window.scrollTo(0, 0);
    }
}
```

### 2. Efficient Content Updates
```javascript
// Use Alpine.js reactive updates for real-time preview
@input="projectDescription = $event.target.innerHTML"
@change="onCustomerChange"
```

### 3. Print Optimization
```css
/* Optimize for printing */
@media print {
    * {
        -webkit-print-color-adjust: exact;
        color-adjust: exact;
    }
    
    .quote-preview-document {
        font-size: 12pt;
        line-height: 1.4;
    }
}
```

## 🎯 Error Handling

### Preview Validation
```javascript
showPreviewValidationErrors() {
    const errors = this.validatePreviewData();
    if (errors.length > 0) {
        this.showSaveNotification(
            'Please fix the following issues before previewing: ' + errors.join(', '),
            'error'
        );
        return false;
    }
    return true;
}
```

### Graceful Degradation
```javascript
// Fallback for missing company data
get currentCompany() {
    const user = pb.authStore.model;
    if (user?.expand?.company) {
        return user.expand.company;
    }
    return {
        name: 'Your Company',
        address: 'Company Address',
        phone: 'Phone Number',
        email: 'email@company.com',
        organization_number: 'Org Number'
    };
}
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Preview mode toggle button
- [ ] Preview actions (Back to Edit, Send Quote)
- [ ] Preview document container
- [ ] Company header with logo and details
- [ ] Quote header with title and metadata
- [ ] Client information section
- [ ] Project description section
- [ ] Line items table
- [ ] Totals section
- [ ] Terms & conditions section
- [ ] Attachments section
- [ ] Signature section

### JavaScript Functionality
- [ ] Preview mode toggle
- [ ] Data validation before preview
- [ ] Real-time content updates
- [ ] Date and currency formatting
- [ ] File name and size formatting
- [ ] Print functionality
- [ ] Error handling and validation

### CSS Styling
- [ ] Preview container styling
- [ ] Company header styling
- [ ] Quote header styling
- [ ] Client section styling
- [ ] Line items table styling
- [ ] Totals section styling
- [ ] Content sections styling
- [ ] Attachments section styling
- [ ] Signature section styling
- [ ] Print-specific styles
- [ ] Mobile responsive design

### Integration
- [ ] Alpine.js reactive updates
- [ ] Rich text content rendering
- [ ] Currency formatting system
- [ ] File attachment display
- [ ] Company branding integration
- [ ] Print functionality
- [ ] Email sending integration

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Quote Preview system with all its professional layout, print optimization, and real-time content updates functionality. 