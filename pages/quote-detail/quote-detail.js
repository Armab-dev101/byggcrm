/**
 * Quote Detail Page JavaScript
 * Handles quote creation, editing, line items, client selection, and file attachments
 */

class QuoteDetailPage {
    constructor() {
        // State management
        this.quote = null;
        this.lineItems = [];
        this.attachments = [];
        this.clients = [];
        this.products = [];
        this.quoteId = null;
        this.isPreviewMode = false;
        this.currentCurrency = 'NOK';
        this.selectedClient = null;
        
        // Available currencies
        this.availableCurrencies = ['NOK', 'USD', 'EUR'];
        
        // VAT rate (can be made configurable later)
        this.defaultVatRate = 25;
        
        // DOM elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.contentArea = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Form elements
        this.jobTitleInput = document.getElementById('jobTitle');
        this.issueDateInput = document.getElementById('issueDate');
        this.expiryDateInput = document.getElementById('expiryDate');
        this.currencySelect = document.getElementById('quoteCurrency');
        this.customerSelect = document.getElementById('customer');
        this.projectDescriptionEditor = document.getElementById('projectDescription');
        this.termsConditionsEditor = document.getElementById('termsConditions');
        
        // Rich editors
        this.activeEditor = null;
        
        this.init();
    }
    
    async init() {
        try {
            // Get quote ID from URL path (clean URLs)
            const pathParts = window.location.pathname.split('/');
            this.quoteId = pathParts[pathParts.length - 1] || null;
            
            // If the last part is empty or 'quote-detail', it's a new quote
            if (!this.quoteId || this.quoteId === 'quote-detail') {
                this.quoteId = null;
            }
            
            // Set default dates
            this.setDefaultDates();
            
            // Initialize event listeners
            this.initEventListeners();
            
            // Initialize rich editors
            this.initRichEditors();
            
            // Fetch data
            await this.fetchClients();
            await this.fetchProducts();
            
            if (this.quoteId) {
                await this.fetchQuote();
            } else {
                // New quote - generate quote number
                await this.generateQuoteNumber();
            }
            
            this.hideLoading();
            
        } catch (error) {
            console.error('Error initializing quote page:', error);
            this.showError('Failed to load quote page');
        }
    }
    
    setDefaultDates() {
        const today = new Date();
        const expiryDate = new Date(today);
        expiryDate.setDate(today.getDate() + 30); // Default 30 days
        
        this.issueDateInput.value = today.toISOString().split('T')[0];
        this.expiryDateInput.value = expiryDate.toISOString().split('T')[0];
    }
    
    initEventListeners() {
        // Header action buttons
        document.getElementById('preview-btn')?.addEventListener('click', () => this.togglePreviewMode());
        document.getElementById('save-draft-btn')?.addEventListener('click', () => this.saveQuote(false));
        document.getElementById('save-send-btn')?.addEventListener('click', () => this.saveQuote(true));
        document.getElementById('delete-quote-btn')?.addEventListener('click', () => this.deleteQuote());
        
        // Footer action buttons
        document.getElementById('cancel-btn')?.addEventListener('click', () => this.cancelQuote());
        document.getElementById('preview-btn-2')?.addEventListener('click', () => this.togglePreviewMode());
        document.getElementById('save-draft-btn-2')?.addEventListener('click', () => this.saveQuote(false));
        document.getElementById('save-send-btn-2')?.addEventListener('click', () => this.saveQuote(true));
        
        // Client selection
        this.customerSelect?.addEventListener('change', () => this.onClientChange());
        document.getElementById('new-client-btn')?.addEventListener('click', () => this.showCreateClientModal());
        
        // Line items
        document.getElementById('add-custom-line-btn')?.addEventListener('click', () => this.addLineItem());
        document.getElementById('add-from-products-btn')?.addEventListener('click', () => this.toggleProductSelector());
        document.getElementById('add-first-item-btn')?.addEventListener('click', () => this.addLineItem());
        document.getElementById('close-product-selector')?.addEventListener('click', () => this.toggleProductSelector());
        
        // Product search
        document.getElementById('product-search')?.addEventListener('input', (e) => this.filterProducts(e.target.value));
        
        // Load default content buttons
        document.getElementById('load-default-description-btn')?.addEventListener('click', () => this.loadDefaultDescription());
        document.getElementById('load-default-terms-btn')?.addEventListener('click', () => this.loadDefaultTerms());
        
        // File upload
        document.getElementById('file-upload-area')?.addEventListener('click', () => document.getElementById('file-input').click());
        document.getElementById('file-input')?.addEventListener('change', (e) => this.handleFileSelect(e));
        
        // Drag and drop for file upload
        const uploadArea = document.getElementById('file-upload-area');
        if (uploadArea) {
            uploadArea.addEventListener('dragover', (e) => this.handleDragOver(e));
            uploadArea.addEventListener('dragleave', (e) => this.handleDragLeave(e));
            uploadArea.addEventListener('drop', (e) => this.handleFileDrop(e));
        }
        
        // Currency change
        this.currencySelect?.addEventListener('change', () => this.onCurrencyChange());
        
        // Expiry time change
        document.getElementById('expiryTime')?.addEventListener('change', () => this.onExpiryTimeChange());
        
        // Form inputs for auto-save
        this.jobTitleInput?.addEventListener('input', () => this.updateQuoteTitle());
        
        // Create client modal
        document.getElementById('close-client-modal')?.addEventListener('click', () => this.hideCreateClientModal());
        document.getElementById('cancel-client-btn')?.addEventListener('click', () => this.hideCreateClientModal());
        document.getElementById('create-client-form')?.addEventListener('submit', (e) => this.createClient(e));
        
        // Edit client button
        document.getElementById('edit-client-btn')?.addEventListener('click', () => this.editSelectedClient());
    }
    
    initRichEditors() {
        // Initialize rich text editors
        this.initEditor('projectDescription');
        this.initEditor('termsConditions');
        
        // Initialize toolbar buttons
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                const command = btn.getAttribute('data-command');
                this.executeCommand(command);
            });
        });
    }
    
    initEditor(editorId) {
        const editor = document.getElementById(editorId);
        if (!editor) return;
        
        editor.addEventListener('focus', () => {
            this.activeEditor = editor;
        });
        
        editor.addEventListener('input', () => {
            this.updateEditorContent(editorId, editor.innerHTML);
        });
    }
    
    executeCommand(command) {
        if (!this.activeEditor) return;
        
        this.activeEditor.focus();
        
        if (command === 'heading') {
            document.execCommand('formatBlock', false, 'h3');
        } else {
            document.execCommand(command, false, null);
        }
        
        // Update content
        this.updateEditorContent(this.activeEditor.id, this.activeEditor.innerHTML);
    }
    
    updateEditorContent(editorId, content) {
        if (editorId === 'projectDescription') {
            this.projectDescription = content;
        } else if (editorId === 'termsConditions') {
            this.termsConditions = content;
        }
    }
    
    async fetchClients() {
        try {
            const response = await window.apiClient.getRecords('clients', {
                sort: 'name',
                filter: 'status != "archived"'
            });
            
            this.clients = response.items || [];
            this.populateClientSelect();
            
        } catch (error) {
            console.error('Error fetching clients:', error);
        }
    }
    
    async fetchProducts() {
        try {
            const response = await window.apiClient.getRecords('products', {
                sort: 'name'
            });
            
            this.products = response.items || [];
            this.renderProducts();
            
        } catch (error) {
            console.error('Error fetching products:', error);
        }
    }
    
    async fetchQuote() {
        try {
            const quote = await window.apiClient.getRecord('quotes', this.quoteId, {
                expand: 'client,lineItems,attachments'
            });
            
            this.quote = quote;
            this.populateQuoteForm(quote);
            this.updatePageTitle();
            
            // Show delete button for existing quotes
            const deleteBtn = document.getElementById('delete-quote-btn');
            if (deleteBtn) deleteBtn.style.display = 'block';
            
        } catch (error) {
            console.error('Error fetching quote:', error);
            this.showError('Quote not found');
        }
    }
    
    async generateQuoteNumber() {
        try {
            // Get the latest quote number
            const response = await window.apiClient.getRecords('quotes', {
                sort: '-created',
                perPage: 1
            });
            
            let nextNumber = 1;
            if (response.items && response.items.length > 0) {
                const lastQuote = response.items[0];
                const lastNumber = parseInt(lastQuote.quote_number?.replace(/\D/g, '')) || 0;
                nextNumber = lastNumber + 1;
            }
            
            const quoteNumber = `Q${String(nextNumber).padStart(4, '0')}`;
            document.getElementById('quote-number').textContent = quoteNumber;
            this.quoteNumber = quoteNumber;
            
        } catch (error) {
            console.error('Error generating quote number:', error);
            document.getElementById('quote-number').textContent = 'Draft';
        }
    }
    
    populateClientSelect() {
        const select = this.customerSelect;
        if (!select) return;
        
        // Clear existing options except the first one
        select.innerHTML = '<option value="">Select a client...</option>';
        
        // Add client options
        this.clients.forEach(client => {
            const option = document.createElement('option');
            option.value = client.id;
            option.textContent = client.name;
            select.appendChild(option);
        });
    }
    
    populateQuoteForm(quote) {
        // Basic quote details
        if (this.jobTitleInput) this.jobTitleInput.value = quote.job_title || '';
        if (this.issueDateInput) this.issueDateInput.value = quote.issue_date || '';
        if (this.expiryDateInput) this.expiryDateInput.value = quote.expiry_date || '';
        if (this.currencySelect) this.currencySelect.value = quote.currency || 'NOK';
        
        // Set expiry time if available
        const expiryTimeSelect = document.getElementById('expiryTime');
        if (expiryTimeSelect && quote.expiry_time) {
            expiryTimeSelect.value = quote.expiry_time;
        }
        
        // Quote number and status
        document.getElementById('quote-number').textContent = quote.quote_number || 'Draft';
        document.getElementById('quote-status').textContent = quote.status || 'draft';
        document.getElementById('quote-status').className = `status-badge ${quote.status || 'draft'}`;
        
        // Client selection
        if (quote.client && this.customerSelect) {
            this.customerSelect.value = quote.client;
            this.onClientChange();
        }
        
        // Project description and terms
        if (quote.project_description) {
            this.projectDescriptionEditor.innerHTML = quote.project_description;
            this.projectDescription = quote.project_description;
        }
        
        if (quote.terms_conditions) {
            this.termsConditionsEditor.innerHTML = quote.terms_conditions;
            this.termsConditions = quote.terms_conditions;
        }
        
        // Line items
        if (quote.expand?.lineItems) {
            this.lineItems = quote.expand.lineItems;
            this.renderLineItems();
        }
        
        // Attachments
        if (quote.expand?.attachments) {
            this.attachments = quote.expand.attachments;
            this.renderAttachments();
        }
        
        this.currentCurrency = quote.currency || 'NOK';
        this.updateSummary();
    }
    
    onClientChange() {
        const clientId = this.customerSelect.value;
        const clientInfo = document.getElementById('selected-client-info');
        
        if (clientId) {
            const client = this.clients.find(c => c.id === clientId);
            this.selectedClient = client;
            
            if (client && clientInfo) {
                // Show client info
                clientInfo.style.display = 'block';
                
                // Update client info display
                this.updateClientInfoDisplay(client);
            }
        } else {
            this.selectedClient = null;
            if (clientInfo) clientInfo.style.display = 'none';
        }
    }
    
    updateClientInfoDisplay(client) {
        const emailItem = document.getElementById('client-email-item');
        const phoneItem = document.getElementById('client-phone-item');
        const addressItem = document.getElementById('client-address-item');
        
        // Email
        if (client.email && emailItem) {
            emailItem.style.display = 'flex';
            document.getElementById('client-email').textContent = client.email;
        } else if (emailItem) {
            emailItem.style.display = 'none';
        }
        
        // Phone
        if (client.phone && phoneItem) {
            phoneItem.style.display = 'flex';
            document.getElementById('client-phone').textContent = client.phone;
        } else if (phoneItem) {
            phoneItem.style.display = 'none';
        }
        
        // Address
        if (client.address && addressItem) {
            addressItem.style.display = 'flex';
            document.getElementById('client-address').textContent = client.address;
        } else if (addressItem) {
            addressItem.style.display = 'none';
        }
    }
    
    addLineItem(productData = null) {
        const newItem = {
            id: Date.now().toString(),
            name: productData?.name || '',
            description: productData?.description || '',
            quantity: 1,
            unit: 'stk',
            unitPrice: productData ? this.calculateSellingPrice(productData) : 0,
            discount: 0,
            vatRate: this.defaultVatRate,
            costPrice: productData?.cost_price || 0,
            markupType: 'percent',
            markupValue: productData?.markup_percentage || 25
        };
        
        this.lineItems.push(newItem);
        this.renderLineItems();
        this.updateSummary();
    }
    
    removeLineItem(index) {
        this.lineItems.splice(index, 1);
        this.renderLineItems();
        this.updateSummary();
    }
    
    moveLineItem(fromIndex, toIndex) {
        if (toIndex >= 0 && toIndex < this.lineItems.length) {
            const item = this.lineItems.splice(fromIndex, 1)[0];
            this.lineItems.splice(toIndex, 0, item);
            this.renderLineItems();
        }
    }
    
    renderLineItems() {
        const container = document.getElementById('line-items-body');
        const emptyState = document.getElementById('line-items-empty');
        const summary = document.getElementById('line-items-summary');
        
        if (!container) return;
        
        if (this.lineItems.length === 0) {
            container.innerHTML = '';
            if (emptyState) emptyState.style.display = 'block';
            if (summary) summary.style.display = 'none';
            return;
        }
        
        if (emptyState) emptyState.style.display = 'none';
        if (summary) summary.style.display = 'flex';
        
        container.innerHTML = this.lineItems.map((item, index) => `
            <div class="line-items-table-row">
                <div class="line-col-name">
                    <div class="line-item-name-editable" onclick="window.quoteDetailPage.editLineItemName(${index})">
                        ${item.name || 'Click to add item name'}
                    </div>
                </div>
                <div class="line-col-qty">
                    <div class="qty-unit-compact">
                        <input type="number" min="1" placeholder="Qty" value="${item.quantity}" 
                               class="line-item-input qty-input-compact" 
                               onchange="window.quoteDetailPage.updateLineItem(${index}, 'quantity', parseFloat(this.value))">
                        <select class="line-item-select unit-select-compact" 
                                onchange="window.quoteDetailPage.updateLineItem(${index}, 'unit', this.value)">
                            <option value="stk" ${item.unit === 'stk' ? 'selected' : ''}>stk</option>
                            <option value="timer" ${item.unit === 'timer' ? 'selected' : ''}>timer</option>
                            <option value="m2" ${item.unit === 'm2' ? 'selected' : ''}>m²</option>
                            <option value="kg" ${item.unit === 'kg' ? 'selected' : ''}>kg</option>
                        </select>
                    </div>
                </div>
                <div class="line-col-price">
                    <div class="price-input-compact">
                        <input type="number" min="0" step="0.01" placeholder="0.00" value="${item.unitPrice}" 
                               class="line-item-input" onchange="window.quoteDetailPage.updateLineItem(${index}, 'unitPrice', parseFloat(this.value))">
                        <span class="currency-suffix-compact">${this.currentCurrency}</span>
                    </div>
                </div>
                <div class="line-col-discount">
                    <div class="discount-input-compact">
                        <input type="number" min="0" step="0.01" placeholder="0" value="${item.discount}" 
                               class="line-item-input" onchange="window.quoteDetailPage.updateLineItem(${index}, 'discount', parseFloat(this.value))">
                        <span class="percent-suffix-compact">%</span>
                    </div>
                </div>
                <div class="line-col-total">
                    <div class="line-item-total">${this.formatCurrency(this.calculateLineTotal(item))}</div>
                </div>
                <div class="line-col-actions">
                    <div class="line-item-actions-compact">
                        <button type="button" class="line-action-btn" onclick="window.quoteDetailPage.editLineItemSettings(${index})" title="Edit item">
                            <i class="fas fa-cog"></i>
                        </button>
                        <button type="button" class="line-action-btn" onclick="window.quoteDetailPage.moveLineItem(${index}, ${index - 1})" 
                                ${index === 0 ? 'disabled' : ''} title="Move up">
                            <i class="fas fa-chevron-up"></i>
                        </button>
                        <button type="button" class="line-action-btn" onclick="window.quoteDetailPage.moveLineItem(${index}, ${index + 1})" 
                                ${index === this.lineItems.length - 1 ? 'disabled' : ''} title="Move down">
                            <i class="fas fa-chevron-down"></i>
                        </button>
                        <button type="button" class="line-action-btn delete-btn" onclick="window.quoteDetailPage.removeLineItem(${index})" title="Delete item">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
            </div>
        `).join('');
    }
    
    updateLineItem(index, field, value) {
        if (this.lineItems[index]) {
            this.lineItems[index][field] = value;
            this.updateSummary();
            
            // Re-render to update totals
            this.renderLineItems();
        }
    }
    
    calculateLineTotal(item) {
        const subtotal = this.calculateSubtotal(item);
        const vat = this.calculateVAT(item);
        return subtotal + vat;
    }
    
    calculateSubtotal(item) {
        const baseAmount = item.quantity * item.unitPrice;
        const discountAmount = baseAmount * (item.discount / 100);
        return baseAmount - discountAmount;
    }
    
    calculateVAT(item) {
        const subtotal = this.calculateSubtotal(item);
        return subtotal * (item.vatRate / 100);
    }
    
    calculateSellingPrice(product) {
        if (!product.cost_price) return product.selling_price || 0;
        
        const costPrice = parseFloat(product.cost_price);
        const markupPercentage = parseFloat(product.markup_percentage) || 25;
        
        return costPrice * (1 + markupPercentage / 100);
    }
    
    toggleProductSelector() {
        const selector = document.getElementById('product-selector');
        if (selector) {
            const isVisible = selector.style.display !== 'none';
            selector.style.display = isVisible ? 'none' : 'block';
            
            if (!isVisible) {
                this.renderProducts();
            }
        }
    }
    
    renderProducts() {
        const container = document.getElementById('product-list');
        if (!container) return;
        
        const filteredProducts = this.getFilteredProducts();
        
        if (filteredProducts.length === 0) {
            container.innerHTML = `
                <div class="product-selector-empty">
                    <i class="fas fa-search"></i>
                    <p>No products found</p>
                </div>
            `;
            return;
        }
        
        container.innerHTML = filteredProducts.map(product => `
            <div class="product-selector-item" onclick="window.quoteDetailPage.selectProduct('${product.id}')">
                <div class="product-item-info">
                    <div class="product-item-name">${product.name}</div>
                    ${product.description ? `<div class="product-item-description">${product.description}</div>` : ''}
                </div>
                <div class="product-item-price">${this.formatCurrency(this.calculateSellingPrice(product))}</div>
                <div class="product-item-action">
                    <i class="fas fa-plus"></i>
                </div>
            </div>
        `).join('');
    }
    
    getFilteredProducts() {
        const searchTerm = document.getElementById('product-search')?.value?.toLowerCase() || '';
        
        if (!searchTerm) return this.products;
        
        return this.products.filter(product => 
            product.name.toLowerCase().includes(searchTerm) ||
            (product.description && product.description.toLowerCase().includes(searchTerm))
        );
    }
    
    filterProducts(searchTerm) {
        this.renderProducts();
    }
    
    selectProduct(productId) {
        const product = this.products.find(p => p.id === productId);
        if (product) {
            this.addLineItem(product);
            this.toggleProductSelector();
        }
    }
    
    updateSummary() {
        const subtotal = this.lineItems.reduce((sum, item) => sum + this.calculateSubtotal(item), 0);
        const vatTotal = this.lineItems.reduce((sum, item) => sum + this.calculateVAT(item), 0);
        const total = subtotal + vatTotal;
        
        // Update line items summary
        const subtotalEl = document.getElementById('subtotal-amount');
        const vatEl = document.getElementById('vat-amount');
        const totalEl = document.getElementById('total-amount');
        
        if (subtotalEl) subtotalEl.textContent = this.formatCurrency(subtotal);
        if (vatEl) vatEl.textContent = this.formatCurrency(vatTotal);
        if (totalEl) totalEl.textContent = this.formatCurrency(total);
        
        // Update quote summary card
        const summarySubtotal = document.getElementById('summary-subtotal');
        const summaryVat = document.getElementById('summary-vat');
        const summaryTotal = document.getElementById('summary-total');
        
        if (summarySubtotal) summarySubtotal.textContent = this.formatCurrency(subtotal);
        if (summaryVat) summaryVat.textContent = this.formatCurrency(vatTotal);
        if (summaryTotal) summaryTotal.textContent = this.formatCurrency(total);
    }
    
    formatCurrency(amount) {
        const formattedAmount = new Intl.NumberFormat('nb-NO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount || 0);
        
        // Return Norwegian format: "31,25 kr" instead of "NOK 31,25"
        if (this.currentCurrency === 'NOK') {
            return `${formattedAmount} kr`;
        } else {
            // For other currencies, use standard format
            return new Intl.NumberFormat('nb-NO', {
                style: 'currency',
                currency: this.currentCurrency,
                minimumFractionDigits: 2
            }).format(amount || 0);
        }
    }
    
    onCurrencyChange() {
        this.currentCurrency = this.currencySelect.value;
        this.renderLineItems();
        this.updateSummary();
    }
    
    onExpiryTimeChange() {
        const expiryTimeSelect = document.getElementById('expiryTime');
        const expiryDateInput = document.getElementById('expiryDate');
        
        if (!expiryTimeSelect || !expiryDateInput) return;
        
        const days = parseInt(expiryTimeSelect.value);
        const issueDate = new Date(this.issueDateInput.value || new Date());
        const expiryDate = new Date(issueDate);
        expiryDate.setDate(issueDate.getDate() + days);
        
        expiryDateInput.value = expiryDate.toISOString().split('T')[0];
    }
    
    updateQuoteTitle() {
        const title = this.jobTitleInput.value || 'New Quote';
        document.getElementById('quote-title').textContent = title;
    }
    
    // File handling
    handleFileSelect(event) {
        const files = Array.from(event.target.files);
        this.processFiles(files);
    }
    
    handleDragOver(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    }
    
    handleDragLeave(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    }
    
    handleFileDrop(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
        
        const files = Array.from(event.dataTransfer.files);
        this.processFiles(files);
    }
    
    processFiles(files) {
        files.forEach(file => {
            if (file.size > 10 * 1024 * 1024) { // 10MB limit
                alert(`File ${file.name} is too large. Maximum size is 10MB.`);
                return;
            }
            
            this.attachments.push({
                id: Date.now().toString() + Math.random(),
                file: file,
                name: file.name,
                size: file.size,
                type: file.type
            });
        });
        
        this.renderAttachments();
        
        // Clear file input
        const fileInput = document.getElementById('file-input');
        if (fileInput) fileInput.value = '';
    }
    
    renderAttachments() {
        const container = document.getElementById('attachment-items');
        const attachmentsList = document.getElementById('attachments-list');
        
        if (!container || !attachmentsList) return;
        
        if (this.attachments.length === 0) {
            attachmentsList.style.display = 'none';
            return;
        }
        
        attachmentsList.style.display = 'block';
        
        container.innerHTML = this.attachments.map((attachment, index) => `
            <div class="attachment-item">
                <div class="attachment-info">
                    <i class="fas fa-file"></i>
                    <div>
                        <span class="attachment-name">${attachment.name}</span>
                        <span class="file-size">(${this.formatFileSize(attachment.size)})</span>
                    </div>
                </div>
                <button type="button" class="btn-delete-attachment" onclick="window.quoteDetailPage.removeAttachment(${index})" title="Remove file">
                    <i class="fas fa-trash"></i>
                </button>
            </div>
        `).join('');
    }
    
    removeAttachment(index) {
        this.attachments.splice(index, 1);
        this.renderAttachments();
    }
    
    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }
    
    // Default content loading
    async loadDefaultDescription() {
        try {
            // This would typically load from settings or templates
            const defaultDescription = `
                <h3>Project Overview</h3>
                <p>We are pleased to provide this quote for your project. This comprehensive proposal outlines the scope of work, materials, and timeline for completion.</p>
                
                <h3>Scope of Work</h3>
                <ul>
                    <li>Initial consultation and site assessment</li>
                    <li>Material procurement and delivery</li>
                    <li>Professional installation services</li>
                    <li>Quality assurance and final inspection</li>
                    <li>Cleanup and project completion</li>
                </ul>
                
                <h3>Timeline</h3>
                <p>The estimated completion time for this project is [X] working days from the start date, weather and site conditions permitting.</p>
            `;
            
            this.projectDescriptionEditor.innerHTML = defaultDescription;
            this.projectDescription = defaultDescription;
            
        } catch (error) {
            console.error('Error loading default description:', error);
        }
    }
    
    async loadDefaultTerms() {
        try {
            // This would typically load from settings or templates
            const defaultTerms = `
                <h3>Payment Terms</h3>
                <ul>
                    <li>50% deposit required upon acceptance of quote</li>
                    <li>Remaining 50% due upon project completion</li>
                    <li>Payment terms: Net 30 days</li>
                </ul>
                
                <h3>General Terms</h3>
                <ul>
                    <li>This quote is valid for 30 days from the date issued</li>
                    <li>All work will be completed in accordance with local building codes</li>
                    <li>Any changes to the scope of work may result in additional charges</li>
                    <li>Client is responsible for obtaining necessary permits</li>
                </ul>
                
                <h3>Warranty</h3>
                <p>We provide a 12-month warranty on all workmanship from the date of completion.</p>
            `;
            
            this.termsConditionsEditor.innerHTML = defaultTerms;
            this.termsConditions = defaultTerms;
            
        } catch (error) {
            console.error('Error loading default terms:', error);
        }
    }
    
    // Quote operations
    async saveQuote(sendToClient = false) {
        try {
            const quoteData = this.gatherQuoteData();
            quoteData.status = sendToClient ? 'sent' : 'draft';
            
            let savedQuote;
            if (this.quoteId) {
                // Update existing quote
                savedQuote = await window.apiClient.updateRecord('quotes', this.quoteId, quoteData);
            } else {
                // Create new quote
                savedQuote = await window.apiClient.createRecord('quotes', quoteData);
                this.quoteId = savedQuote.id;
                this.quote = savedQuote;
                
                // Update URL without refresh (clean URLs)
                const newUrl = `/quote-detail/${this.quoteId}/`;
                window.history.replaceState({ quoteId: this.quoteId }, '', newUrl);
                
                // Show delete button
                const deleteBtn = document.getElementById('delete-quote-btn');
                if (deleteBtn) deleteBtn.style.display = 'block';
            }
            
            // Save line items
            await this.saveLineItems();
            
            // Upload attachments
            await this.uploadAttachments();
            
            // Update UI
            this.updatePageTitle();
            
            // Show success message
            const message = sendToClient ? 'Quote saved and sent successfully!' : 'Quote saved as draft!';
            this.showSuccessMessage(message);
            
            if (sendToClient) {
                // Here you would typically send the quote via email
                console.log('Sending quote to client...');
            }
            
        } catch (error) {
            console.error('Error saving quote:', error);
            this.showError('Failed to save quote');
        }
    }
    
    gatherQuoteData() {
        const expiryTimeSelect = document.getElementById('expiryTime');
        
        return {
            quote_number: this.quoteNumber || document.getElementById('quote-number')?.textContent || 'Draft',
            job_title: this.jobTitleInput?.value || '',
            client: this.customerSelect?.value || '',
            issue_date: this.issueDateInput?.value || '',
            expiry_date: this.expiryDateInput?.value || '',
            expiry_time: expiryTimeSelect?.value || '30',
            currency: this.currencySelect?.value || 'NOK',
            project_description: this.projectDescription || '',
            terms_conditions: this.termsConditions || '',
            subtotal: this.lineItems.reduce((sum, item) => sum + this.calculateSubtotal(item), 0),
            vat_total: this.lineItems.reduce((sum, item) => sum + this.calculateVAT(item), 0),
            total: this.lineItems.reduce((sum, item) => sum + this.calculateLineTotal(item), 0)
        };
    }
    
    async saveLineItems() {
        if (!this.quoteId) return;
        
        // Delete existing line items
        try {
            const existingItems = await window.apiClient.getRecords('quote_line_items', {
                filter: `quote = "${this.quoteId}"`
            });
            
            for (const item of existingItems.items || []) {
                await window.apiClient.deleteRecord('quote_line_items', item.id);
            }
        } catch (error) {
            console.error('Error deleting existing line items:', error);
        }
        
        // Create new line items
        for (const item of this.lineItems) {
            try {
                await window.apiClient.createRecord('quote_line_items', {
                    quote: this.quoteId,
                    name: item.name,
                    description: item.description,
                    quantity: item.quantity,
                    unit: item.unit,
                    unit_price: item.unitPrice,
                    discount: item.discount,
                    vat_rate: item.vatRate,
                    cost_price: item.costPrice,
                    markup_type: item.markupType,
                    markup_value: item.markupValue
                });
            } catch (error) {
                console.error('Error saving line item:', error);
            }
        }
    }
    
    async uploadAttachments() {
        if (!this.quoteId) return;
        
        for (const attachment of this.attachments) {
            if (attachment.file && !attachment.uploaded) {
                try {
                    const formData = new FormData();
                    formData.append('quote', this.quoteId);
                    formData.append('file', attachment.file);
                    formData.append('name', attachment.name);
                    
                    await window.apiClient.createRecord('quote_attachments', formData);
                    attachment.uploaded = true;
                    
                } catch (error) {
                    console.error('Error uploading attachment:', error);
                }
            }
        }
    }
    
    async deleteQuote() {
        if (!this.quoteId) return;
        
        if (!confirm('Are you sure you want to delete this quote? This action cannot be undone.')) {
            return;
        }
        
        try {
            await window.apiClient.deleteRecord('quotes', this.quoteId);
            
            // Redirect to quotes list
            window.location.href = '/quotes/';
            
        } catch (error) {
            console.error('Error deleting quote:', error);
            this.showError('Failed to delete quote');
        }
    }
    
    cancelQuote() {
        if (confirm('Are you sure you want to cancel? Any unsaved changes will be lost.')) {
            window.location.href = '/quotes/';
        }
    }
    
    togglePreviewMode() {
        this.isPreviewMode = !this.isPreviewMode;
        
        const editMode = document.getElementById('edit-mode');
        const previewMode = document.getElementById('preview-mode');
        
        if (this.isPreviewMode) {
            editMode.style.display = 'none';
            previewMode.style.display = 'block';
            this.renderPreview();
        } else {
            editMode.style.display = 'block';
            previewMode.style.display = 'none';
        }
    }
    
    renderPreview() {
        const previewContainer = document.getElementById('preview-mode');
        if (!previewContainer) return;
        
        const subtotal = this.lineItems.reduce((sum, item) => sum + this.calculateSubtotal(item), 0);
        const vatTotal = this.lineItems.reduce((sum, item) => sum + this.calculateVAT(item), 0);
        const total = subtotal + vatTotal;
        
        previewContainer.innerHTML = `
            <div class="preview-header">
                <h2>Quote Preview</h2>
                <div class="preview-actions">
                    <button class="btn btn-light" onclick="window.quoteDetailPage.togglePreviewMode()">
                        <i class="fas fa-edit"></i> Back to Edit
                    </button>
                    <button class="btn btn-success" onclick="window.quoteDetailPage.saveQuote(true)">
                        <i class="fas fa-paper-plane"></i> Send Quote
                    </button>
                </div>
            </div>
            
            <!-- Quote preview content would go here -->
            <div class="preview-content">
                <div class="card">
                    <h3>Quote Information</h3>
                    <p><strong>Quote #:</strong> ${this.quoteNumber || 'Draft'}</p>
                    <p><strong>Job Title:</strong> ${this.jobTitleInput.value || 'New Quote'}</p>
                    <p><strong>Issue Date:</strong> ${this.issueDateInput.value}</p>
                    <p><strong>Valid Until:</strong> ${this.expiryDateInput.value}</p>
                </div>
                
                ${this.selectedClient ? `
                <div class="card">
                    <h3>Client Information</h3>
                    <p><strong>Name:</strong> ${this.selectedClient.name}</p>
                    ${this.selectedClient.email ? `<p><strong>Email:</strong> ${this.selectedClient.email}</p>` : ''}
                    ${this.selectedClient.phone ? `<p><strong>Phone:</strong> ${this.selectedClient.phone}</p>` : ''}
                    ${this.selectedClient.address ? `<p><strong>Address:</strong> ${this.selectedClient.address}</p>` : ''}
                </div>
                ` : ''}
                
                ${this.projectDescription ? `
                <div class="card">
                    <h3>Project Description</h3>
                    <div>${this.projectDescription}</div>
                </div>
                ` : ''}
                
                <div class="card">
                    <h3>Line Items</h3>
                    <div class="preview-line-items">
                        ${this.lineItems.map(item => `
                            <div class="preview-line-item">
                                <div><strong>${item.name}</strong></div>
                                <div>${item.quantity} ${item.unit} × ${this.formatCurrency(item.unitPrice)} = ${this.formatCurrency(this.calculateLineTotal(item))}</div>
                                ${item.description ? `<div class="item-description">${item.description}</div>` : ''}
                            </div>
                        `).join('')}
                        
                        <div class="preview-summary">
                            <div class="summary-row">
                                <span>Subtotal:</span>
                                <span>${this.formatCurrency(subtotal)}</span>
                            </div>
                            <div class="summary-row">
                                <span>VAT:</span>
                                <span>${this.formatCurrency(vatTotal)}</span>
                            </div>
                            <div class="summary-row total">
                                <span><strong>Total:</strong></span>
                                <span><strong>${this.formatCurrency(total)}</strong></span>
                            </div>
                        </div>
                    </div>
                </div>
                
                ${this.termsConditions ? `
                <div class="card">
                    <h3>Terms and Conditions</h3>
                    <div>${this.termsConditions}</div>
                </div>
                ` : ''}
            </div>
        `;
    }
    
    // Client creation modal
    showCreateClientModal() {
        const modal = document.getElementById('create-client-modal');
        if (modal) modal.style.display = 'flex';
    }
    
    hideCreateClientModal() {
        const modal = document.getElementById('create-client-modal');
        if (modal) modal.style.display = 'none';
        
        // Reset form
        const form = document.getElementById('create-client-form');
        if (form) form.reset();
    }
    
    async createClient(event) {
        event.preventDefault();
        
        try {
            const clientData = {
                name: document.getElementById('new-client-name').value,
                status: document.getElementById('new-client-status').value,
                phone: document.getElementById('new-client-phone').value,
                email: document.getElementById('new-client-email').value,
                lead_source: document.getElementById('new-client-lead-source').value,
                address: document.getElementById('new-client-address').value
            };
            
            const newClient = await window.apiClient.createRecord('clients', clientData);
            
            // Add to clients list
            this.clients.push(newClient);
            this.populateClientSelect();
            
            // Select the new client
            this.customerSelect.value = newClient.id;
            this.onClientChange();
            
            // Hide modal
            this.hideCreateClientModal();
            
            this.showSuccessMessage('Client created successfully!');
            
        } catch (error) {
            console.error('Error creating client:', error);
            this.showError('Failed to create client');
        }
    }
    
    // Utility methods
    updatePageTitle() {
        const title = this.jobTitleInput.value || 'New Quote';
        document.title = `${title} - ByggCRM`;
        document.getElementById('quote-title').textContent = title;
    }
    
    showLoading() {
        this.loadingState.style.display = 'block';
        this.errorState.style.display = 'none';
        this.contentArea.style.display = 'none';
    }
    
    hideLoading() {
        this.loadingState.style.display = 'none';
        this.contentArea.style.display = 'block';
    }
    
    showError(message) {
        this.errorMessage.textContent = message;
        this.errorState.style.display = 'block';
        this.loadingState.style.display = 'none';
        this.contentArea.style.display = 'none';
    }
    
    showSuccessMessage(message) {
        // You could implement a toast notification system here
        alert(message); // Simple implementation for now
    }
    
    // Inline editing methods
    editLineItemName(index) {
        const row = document.querySelectorAll('.line-items-table-row')[index];
        const nameCell = row.querySelector('.line-col-name');
        const nameElement = nameCell.querySelector('.line-item-name-editable');
        const descriptionElement = nameCell.querySelector('.line-item-description');
        
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'line-item-name-input';
        input.value = this.lineItems[index].name || '';
        input.placeholder = 'Enter item name';
        
        const saveEdit = () => {
            const newValue = input.value.trim();
            this.lineItems[index].name = newValue;
            this.renderLineItems();
        };
        
        input.addEventListener('blur', saveEdit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                saveEdit();
            } else if (e.key === 'Escape') {
                this.renderLineItems();
            }
        });
        
        nameElement.style.display = 'none';
        if (descriptionElement) descriptionElement.style.display = 'none';
        nameCell.insertBefore(input, nameElement);
        input.focus();
    }
    
    editLineItemDescription(index) {
        const row = document.querySelectorAll('.line-items-table-row')[index];
        const nameCell = row.querySelector('.line-col-name');
        const nameElement = nameCell.querySelector('.line-item-name-editable');
        const descriptionElement = nameCell.querySelector('.line-item-description');
        
        const textarea = document.createElement('textarea');
        textarea.className = 'line-item-description-input';
        textarea.value = this.lineItems[index].description || '';
        textarea.placeholder = 'Enter description';
        
        const saveEdit = () => {
            const newValue = textarea.value.trim();
            this.lineItems[index].description = newValue;
            this.renderLineItems();
        };
        
        textarea.addEventListener('blur', saveEdit);
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
                saveEdit();
            } else if (e.key === 'Escape') {
                this.renderLineItems();
            }
        });
        
        nameElement.style.display = 'none';
        descriptionElement.style.display = 'none';
        nameCell.insertBefore(textarea, descriptionElement);
        textarea.focus();
    }
    
    editLineItemSettings(index) {
        const item = this.lineItems[index];
        const modal = document.getElementById('create-client-modal');
        const modalTitle = modal.querySelector('.modal-title');
        const modalBody = modal.querySelector('.modal-body');
        const submitBtn = modal.querySelector('button[type="submit"]');
        
        // Change modal content for line item editing
        modalTitle.innerHTML = '<i class="fas fa-cog"></i> Edit Line Item';
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Changes';
        
        modalBody.innerHTML = `
            <div class="form-grid">
                <div class="form-field">
                    <label for="edit-item-name">Item Name</label>
                    <input type="text" id="edit-item-name" class="input" value="${item.name || ''}" required>
                </div>
                <div class="form-field">
                    <label for="edit-item-description">Description</label>
                    <textarea id="edit-item-description" class="input" rows="3" placeholder="Enter description...">${item.description || ''}</textarea>
                </div>
                <div class="form-field">
                    <label for="edit-item-quantity">Quantity</label>
                    <input type="number" id="edit-item-quantity" class="input" value="${item.quantity || 1}" min="1" step="1">
                </div>
                <div class="form-field">
                    <label for="edit-item-unit">Unit</label>
                    <select id="edit-item-unit" class="input">
                        <option value="stk" ${item.unit === 'stk' ? 'selected' : ''}>stk</option>
                        <option value="timer" ${item.unit === 'timer' ? 'selected' : ''}>timer</option>
                        <option value="m2" ${item.unit === 'm2' ? 'selected' : ''}>m²</option>
                        <option value="kg" ${item.unit === 'kg' ? 'selected' : ''}>kg</option>
                    </select>
                </div>
                <div class="form-field">
                    <label for="edit-item-price">Unit Price</label>
                    <input type="number" id="edit-item-price" class="input" value="${item.unitPrice || 0}" min="0" step="0.01">
                </div>
                <div class="form-field">
                    <label for="edit-item-discount">Discount (%)</label>
                    <input type="number" id="edit-item-discount" class="input" value="${item.discount || 0}" min="0" max="100" step="0.01">
                </div>
            </div>
        `;
        
        // Show modal
        modal.style.display = 'flex';
        
        // Handle form submission
        const form = document.getElementById('create-client-form');
        const originalSubmitHandler = form.onsubmit;
        
        form.onsubmit = async (e) => {
            e.preventDefault();
            
            // Update line item with form data
            this.lineItems[index].name = document.getElementById('edit-item-name').value;
            this.lineItems[index].description = document.getElementById('edit-item-description').value;
            this.lineItems[index].quantity = parseFloat(document.getElementById('edit-item-quantity').value) || 1;
            this.lineItems[index].unit = document.getElementById('edit-item-unit').value;
            this.lineItems[index].unitPrice = parseFloat(document.getElementById('edit-item-price').value) || 0;
            this.lineItems[index].discount = parseFloat(document.getElementById('edit-item-discount').value) || 0;
            
            // Re-render and update summary
            this.renderLineItems();
            this.updateSummary();
            
            // Hide modal
            modal.style.display = 'none';
            
            // Reset modal to original state
            modalTitle.innerHTML = '<i class="fas fa-user-plus"></i> Add New Client';
            submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Client';
            modalBody.innerHTML = `
                <div class="form-grid">
                    <div class="form-field">
                        <label for="new-client-name">Full Name</label>
                        <input type="text" id="new-client-name" class="input" placeholder="e.g., John Doe" required>
                    </div>
                    <div class="form-field">
                        <label for="new-client-status">Status</label>
                        <select id="new-client-status" class="input">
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
                    <div class="form-field">
                        <label for="new-client-phone">Phone</label>
                        <input type="tel" id="new-client-phone" class="input" placeholder="e.g., 91234567">
                    </div>
                    <div class="form-field">
                        <label for="new-client-email">Email</label>
                        <input type="email" id="new-client-email" class="input" placeholder="e.g., john.doe@example.com">
                    </div>
                    <div class="form-field">
                        <label for="new-client-lead-source">Lead Source</label>
                        <select id="new-client-lead-source" class="input">
                            <option value="">Select source...</option>
                            <option value="website">Website</option>
                            <option value="facebook">Facebook</option>
                            <option value="google_ads">Google Ads</option>
                            <option value="referral">Referral</option>
                            <option value="word_of_mouth">Word of Mouth</option>
                            <option value="cold_call">Cold Call</option>
                            <option value="other">Other</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label for="new-client-address">Address</label>
                        <input type="text" id="new-client-address" class="input" placeholder="e.g., 123 Main St, 1234 Oslo">
                    </div>
                </div>
            `;
            
            // Restore original handler
            form.onsubmit = originalSubmitHandler;
            
            this.showSuccessMessage('Line item updated successfully!');
        };
    }
    
    // Edit selected client
    editSelectedClient() {
        if (!this.selectedClient) {
            this.showError('No client selected');
            return;
        }
        
        // Populate the create client modal with existing data
        document.getElementById('new-client-name').value = this.selectedClient.name || '';
        document.getElementById('new-client-status').value = this.selectedClient.status || 'new_lead';
        document.getElementById('new-client-phone').value = this.selectedClient.phone || '';
        document.getElementById('new-client-email').value = this.selectedClient.email || '';
        document.getElementById('new-client-lead-source').value = this.selectedClient.lead_source || '';
        document.getElementById('new-client-address').value = this.selectedClient.address || '';
        
        // Change modal title and button
        document.querySelector('.modal-title').innerHTML = '<i class="fas fa-user-edit"></i> Edit Client';
        const submitBtn = document.querySelector('#create-client-form button[type="submit"]');
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Update Client';
        
        // Show modal
        this.showCreateClientModal();
        
        // Update form submission to handle edit
        const form = document.getElementById('create-client-form');
        const originalSubmitHandler = form.onsubmit;
        
        form.onsubmit = async (e) => {
            e.preventDefault();
            await this.updateClient(e);
            
            // Restore original handler
            form.onsubmit = originalSubmitHandler;
        };
    }
    
    async updateClient(event) {
        try {
            const clientData = {
                name: document.getElementById('new-client-name').value,
                status: document.getElementById('new-client-status').value,
                phone: document.getElementById('new-client-phone').value,
                email: document.getElementById('new-client-email').value,
                lead_source: document.getElementById('new-client-lead-source').value,
                address: document.getElementById('new-client-address').value
            };
            
            const updatedClient = await window.apiClient.updateRecord('clients', this.selectedClient.id, clientData);
            
            // Update in clients list
            const clientIndex = this.clients.findIndex(c => c.id === this.selectedClient.id);
            if (clientIndex !== -1) {
                this.clients[clientIndex] = updatedClient;
            }
            
            // Update selected client
            this.selectedClient = updatedClient;
            
            // Update display
            this.updateClientInfoDisplay(updatedClient);
            
            // Hide modal
            this.hideCreateClientModal();
            
            // Reset modal title and button
            document.querySelector('.modal-title').innerHTML = '<i class="fas fa-user-plus"></i> Add New Client';
            const submitBtn = document.querySelector('#create-client-form button[type="submit"]');
            submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Client';
            
            this.showSuccessMessage('Client updated successfully!');
            
        } catch (error) {
            console.error('Error updating client:', error);
            this.showError('Failed to update client');
        }
    }
}

// Initialize the page when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.quoteDetailPage = new QuoteDetailPage();
}); 