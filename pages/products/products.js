/**
 * Products Page JavaScript - Based on Old Specification
 * Implements pricing calculations, markup toggles, inline editing, and CSV import
 */

class ProductsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Data properties
        this.products = [];
        this.filteredProducts = [];
        this.search = '';
        this.sortField = 'name';
        this.sortDirection = 'asc';
        this.isAdding = false;
        this.editingProductId = null;
        
        // Default product structure based on collection schema
        this.defaultProduct = { 
            id: null, 
            name: '', 
            description: '', 
            cost_price: 0, 
            markup_value: 25, 
            markup_type: 'percent', 
            vat_rate: 25,
            unit_type: 'hours',
            price: 0
        };
        
        // Form data
        this.newProduct = { ...this.defaultProduct };
        this.editableProduct = { ...this.defaultProduct };
        
        this.init();
    }
    
    async init() {
        try {
            // Fetch products data
            await this.fetchProducts();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Apply initial filters and render
            this.applyFilters();
            this.render();
            
        } catch (error) {
            console.error('Failed to initialize products page:', error);
            
            // Initialize with empty data to show the interface
            this.products = [];
            this.initializeEventListeners();
            this.applyFilters();
            this.render();
            
            // Show error notification but don't break the page
            Utils.showNotification('Unable to connect to database. Please check server configuration.', 'error');
        }
    }
    
    // ========================================
    // PRICE CALCULATION METHODS
    // ========================================
    
    calculateSellingPrice(product) {
        const cost = parseFloat(product.cost_price) || 0;
        const markup = parseFloat(product.markup_value) || 0;
        
        if (product.markup_type === 'fixed') {
            return cost + markup;
        }
        // Percentage markup
        return cost * (1 + markup / 100);
    }
    
    calculatePriceIncVat(product) {
        const sellingPrice = this.calculateSellingPrice(product);
        const vat = parseFloat(product.vat_rate) || 0;
        return sellingPrice * (1 + vat / 100);
    }
    
    calculateProfit(product) {
        const cost = parseFloat(product.cost_price) || 0;
        const sellingPrice = this.calculateSellingPrice(product);
        return sellingPrice - cost;
    }
    
    calculateVatAmount(product) {
        const sellingPrice = this.calculateSellingPrice(product);
        const vat = parseFloat(product.vat_rate) || 0;
        return sellingPrice * (vat / 100);
    }
    
    // ========================================
    // API METHODS
    // ========================================
    
    async fetchProducts() {
        try {
            const response = await window.apiClient.getRecords('products', {
                sort: '-created',
                expand: 'company',
                perPage: 500
            });
            
            this.products = response.items || [];
        } catch (error) {
            console.error('Failed to fetch products:', error);
            throw error;
        }
    }
    
    async saveNewProduct() {
        try {
            // Validate required fields
            if (!this.newProduct.name) {
                Utils.showNotification('Product name is required', 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            const companyId = user?.company?.[0];
            
            if (!companyId) {
                Utils.showNotification('User company not found', 'error');
                return;
            }
            
            // Calculate final price and prepare data
            const finalPrice = this.calculatePriceIncVat(this.newProduct);
            const productData = {
                ...this.newProduct,
                cost_price: parseFloat(this.newProduct.cost_price) || 0,
                markup_value: parseFloat(this.newProduct.markup_value) || 0,
                vat_rate: parseFloat(this.newProduct.vat_rate) || 25,
                unit_type: this.newProduct.unit_type || 'hours',
                price: finalPrice,
                company: companyId
            };
            
            console.log('Saving product with data:', JSON.stringify(productData, null, 2));
            
            const result = await window.apiClient.createRecord('products', productData);
            console.log('PocketBase create result:', result);
            
            // Reset form and refresh data
            this.resetNewProductForm();
            this.cancelAdd();
            await this.fetchProducts();
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Product added successfully', 'success');
        } catch (error) {
            console.error('Failed to save product:', error);
            Utils.showNotification('Failed to add product', 'error');
        }
    }
    
    async updateProduct(productId, productData) {
        try {
            // Calculate final price
            const finalPrice = this.calculatePriceIncVat(productData);
            const dataToUpdate = {
                ...productData,
                cost_price: parseFloat(productData.cost_price) || 0,
                markup_value: parseFloat(productData.markup_value) || 0,
                vat_rate: parseFloat(productData.vat_rate) || 25,
                unit_type: productData.unit_type || 'hours',
                price: finalPrice
            };
            
            // Remove system fields
            delete dataToUpdate.id;
            delete dataToUpdate.collectionId;
            delete dataToUpdate.collectionName;
            delete dataToUpdate.created;
            delete dataToUpdate.updated;
            delete dataToUpdate.expand;
            delete dataToUpdate.company;
            
            console.log('Updating product with data:', JSON.stringify(dataToUpdate, null, 2));
            
            const result = await window.apiClient.updateRecord('products', productId, dataToUpdate);
            console.log('PocketBase update result:', result);
            
            // Update local data
            const productIndex = this.products.findIndex(p => p.id === productId);
            if (productIndex !== -1) {
                this.products[productIndex] = { ...this.products[productIndex], ...dataToUpdate };
            }
            
            this.editingProductId = null;
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Product updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update product:', error);
            Utils.showNotification('Failed to update product', 'error');
        }
    }
    
    async deleteProduct(productId) {
        try {
            await window.apiClient.deleteRecord('products', productId);
            
            // Remove from local data
            this.products = this.products.filter(p => p.id !== productId);
            
            this.editingProductId = null;
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Product deleted successfully', 'success');
        } catch (error) {
            console.error('Failed to delete product:', error);
            Utils.showNotification('Failed to delete product', 'error');
        }
    }
    
    // ========================================
    // UI STATE METHODS
    // ========================================
    
    showLoading() {
        this.loadingState.style.display = 'flex';
        this.errorState.style.display = 'none';
        this.mainContent.style.display = 'none';
    }
    
    showError(message) {
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'block';
        this.mainContent.style.display = 'none';
        this.errorMessage.textContent = message;
    }
    
    showContent() {
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'none';
        this.mainContent.style.display = 'block';
    }
    
    // ========================================
    // FILTER & SEARCH METHODS
    // ========================================
    
    applyFilters() {
        let filtered = [...this.products];
        
        // Search filter
        if (this.search) {
            const searchTerm = this.search.toLowerCase();
            filtered = filtered.filter(product => 
                product.name?.toLowerCase().includes(searchTerm) ||
                product.description?.toLowerCase().includes(searchTerm)
            );
        }
        
        // Sort
        this.sortProducts(filtered);
        
        this.filteredProducts = filtered;
    }
    
    sortProducts(products) {
        products.sort((a, b) => {
            let aVal = a[this.sortField];
            let bVal = b[this.sortField];
            
            // Handle different field types
            if (['cost_price', 'markup_value', 'vat_rate', 'price'].includes(this.sortField)) {
                aVal = parseFloat(aVal) || 0;
                bVal = parseFloat(bVal) || 0;
            } else if (this.sortField === 'created') {
                aVal = new Date(aVal);
                bVal = new Date(bVal);
            } else {
                aVal = (aVal || '').toString().toLowerCase();
                bVal = (bVal || '').toString().toLowerCase();
            }
            
            if (aVal < bVal) return this.sortDirection === 'asc' ? -1 : 1;
            if (aVal > bVal) return this.sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }
    
    // ========================================
    // SORTING METHODS
    // ========================================
    
    sortBy(field) {
        if (this.sortField === field) {
            this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
            this.sortField = field;
            this.sortDirection = 'asc';
        }
        
        this.applyFilters();
        this.render();
    }
    
    getSortIcon(field) {
        if (this.sortField !== field) {
            return 'fa-sort';
        }
        return this.sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down';
    }
    
    // ========================================
    // FORM METHODS
    // ========================================
    
    showAddForm() {
        // Toggle functionality - if already adding, close the form
        if (this.isAdding) {
            this.isAdding = false;
            this.render();
            return;
        }
        
        this.isAdding = true;
        this.editingProductId = null;
        this.resetNewProductForm();
        this.render();
        this.updatePriceBreakdown();
    }
    
    cancelAdd() {
        this.isAdding = false;
        this.render();
    }
    
    resetNewProductForm() {
        this.newProduct = { ...this.defaultProduct };
        
        // Reset form inputs
        const form = document.getElementById('add-product-form');
        if (form) {
            document.getElementById('new-product-name').value = '';
            document.getElementById('new-product-cost-price').value = '';
            document.getElementById('new-product-markup-value').value = '25';
            document.getElementById('new-product-vat-rate').value = '25';
            document.getElementById('new-product-description').value = '';
            document.getElementById('new-product-unit-type').value = 'hours';
            
            // Reset markup toggle
            this.setMarkupType('percent');
        }
    }
    
    setMarkupType(type) {
        this.newProduct.markup_type = type;
        
        // Update button states
        const percentBtn = document.getElementById('markup-percent-btn');
        const fixedBtn = document.getElementById('markup-fixed-btn');
        
        if (percentBtn && fixedBtn) {
            if (type === 'percent') {
                percentBtn.classList.add('active');
                fixedBtn.classList.remove('active');
            } else {
                percentBtn.classList.remove('active');
                fixedBtn.classList.add('active');
            }
        }
        
        this.updatePriceBreakdown();
    }
    
    updatePriceBreakdown() {
        if (!this.isAdding) return;
        
        const cost = parseFloat(this.newProduct.cost_price) || 0;
        const profit = this.calculateProfit(this.newProduct);
        const finalPrice = this.calculatePriceIncVat(this.newProduct);
        
        // Format markup display with type indicator
        const markupValue = parseFloat(this.newProduct.markup_value) || 0;
        let markupDisplay;
        if (this.newProduct.markup_type === 'percent') {
            markupDisplay = `${this.formatNOK(profit)} (${markupValue}%)`;
        } else {
            markupDisplay = `${this.formatNOK(profit)} (${markupValue} kr)`;
        }
        
        // Update display elements
        document.getElementById('cost-display').textContent = this.formatNOK(cost);
        document.getElementById('profit-display').textContent = markupDisplay;
        document.getElementById('vat-price-display').textContent = this.formatNOK(finalPrice);
    }
    
    // ========================================
    // INLINE EDITING METHODS
    // ========================================
    
    toggleEdit(productId) {
        if (this.editingProductId === productId) {
            this.editingProductId = null;
        } else {
            this.editingProductId = productId;
            this.isAdding = false;
            
            // Copy product data for editing
            const product = this.products.find(p => p.id === productId);
            if (product) {
                this.editableProduct = { ...product };
            }
        }
        this.render();
    }
    
    cancelEdit() {
        this.editingProductId = null;
        this.render();
    }
    
    async saveEdit() {
        if (!this.editingProductId) return;
        
        console.log('Saving edit with editableProduct:', this.editableProduct);
        await this.updateProduct(this.editingProductId, this.editableProduct);
    }
    
    updateEditableProduct(field, value) {
        console.log(`Updating editableProduct field '${field}' to '${value}'`);
        this.editableProduct[field] = value;
        
        // If it's a price-related field, recalculate and update display
        if (['cost_price', 'markup_value', 'markup_type', 'vat_rate'].includes(field)) {
            this.editableProduct.price = this.calculatePriceIncVat(this.editableProduct);
            
            // If markup_type changed, re-render the entire product row to update button states
            if (field === 'markup_type') {
                this.renderEditingProductRow();
            } else {
                // Update the price display in real-time
                this.updateInlineEditPrices();
            }
        }
    }
    
    updateInlineEditPrices() {
        if (!this.editingProductId) return;
        
        const productRow = document.querySelector(`[data-product-id="${this.editingProductId}"]`);
        if (!productRow) return;
        
        // Update the main row display
        const costDisplay = productRow.querySelector('.products-col-cost .product-cost');
        const markupDisplay = productRow.querySelector('.products-col-markup .product-markup');
        const priceDisplay = productRow.querySelector('.products-col-price .product-price');
        
        if (costDisplay) {
            costDisplay.textContent = this.formatNOK(this.editableProduct.cost_price);
        }
        
        if (markupDisplay) {
            markupDisplay.textContent = this.formatMarkup(this.editableProduct);
        }
        
        if (priceDisplay) {
            priceDisplay.textContent = this.formatNOK(this.editableProduct.price);
        }
    }
    
    renderEditingProductRow() {
        if (!this.editingProductId) return;
        
        const productRow = document.querySelector(`[data-product-id="${this.editingProductId}"]`);
        if (!productRow) return;
        
        // Re-render the entire product row with updated editableProduct data
        productRow.outerHTML = this.renderProductRow(this.editableProduct);
    }
    
    // ========================================
    // CSV IMPORT METHODS
    // ========================================
    
    async importProducts(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        try {
            const text = await file.text();
            const lines = text.split('\n').filter(line => line.trim());
            
            if (lines.length === 0) {
                Utils.showNotification('CSV file is empty', 'error');
                return;
            }
            
            // Parse CSV header
            const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
            const expectedHeaders = ['name', 'description', 'cost_price', 'markup_value', 'markup_type', 'vat_rate'];
            
            // Validate headers
            const missingHeaders = expectedHeaders.filter(h => !headers.includes(h));
            if (missingHeaders.length > 0) {
                Utils.showNotification(`Missing CSV headers: ${missingHeaders.join(', ')}`, 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            const companyId = user?.company?.[0];
            
            if (!companyId) {
                Utils.showNotification('User company not found', 'error');
                return;
            }
            
            const products = [];
            
            // Parse data rows
            for (let i = 1; i < lines.length; i++) {
                const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
                const product = {};
                
                headers.forEach((header, index) => {
                    if (expectedHeaders.includes(header)) {
                        if (['cost_price', 'markup_value', 'vat_rate'].includes(header)) {
                            product[header] = parseFloat(values[index]) || 0;
                        } else {
                            product[header] = values[index] || '';
                        }
                    }
                });
                
                // Calculate price and add company
                product.price = this.calculatePriceIncVat(product);
                product.company = companyId;
                
                products.push(product);
            }
            
            // Save products to database
            let successCount = 0;
            for (const product of products) {
                try {
                    await window.apiClient.createRecord('products', product);
                    successCount++;
                } catch (error) {
                    console.error('Failed to import product:', product.name, error);
                }
            }
            
            // Refresh data and show result
            await this.fetchProducts();
            this.applyFilters();
            this.render();
            
            Utils.showNotification(`Successfully imported ${successCount} of ${products.length} products`, 'success');
            
        } catch (error) {
            console.error('Failed to import CSV:', error);
            Utils.showNotification('Failed to import CSV file', 'error');
        }
        
        // Reset file input
        event.target.value = '';
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    formatNOK(amount) {
        const value = parseFloat(amount) || 0;
        return new Intl.NumberFormat('nb-NO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(value) + ' kr';
    }
    
    formatMarkup(product) {
        const value = parseFloat(product.markup_value) || 0;
        if (product.markup_type === 'percent') {
            return `${value}%`;
        }
        return this.formatNOK(value);
    }
    
    getUnitLabel(unit) {
        const unitLabels = {
            'hours': 'Hours',
            'pieces': 'Pieces', 
            'm2': 'm²',
            'meters': 'Meters',
            'kg': 'kg',
            'liters': 'Liters',
            'days': 'Days',
            'each': 'Each'
        };
        return unitLabels[unit] || unit;
    }
    
    // ========================================
    // RENDER METHODS
    // ========================================
    
    render() {
        this.showContent();
        this.renderAddForm();
        this.renderProductsTable();
        this.renderSortIndicators();
    }
    
    renderAddForm() {
        const addForm = document.getElementById('add-product-form');
        if (addForm) {
            addForm.style.display = this.isAdding ? 'block' : 'none';
        }
    }
    
    renderProductsTable() {
        const emptyState = document.getElementById('empty-state');
        const tableContainer = document.getElementById('products-table-container');
        const tableBody = document.getElementById('products-table-body');
        
        // Always show the table container (headers)
        tableContainer.style.display = 'block';
        
        if (this.filteredProducts.length === 0) {
            // Show empty state inside table body or as separate section
            emptyState.style.display = 'block';
            
            // Clear table body when no products
            tableBody.innerHTML = '';
            
            const emptyMessage = document.getElementById('empty-message');
            if (this.products.length === 0) {
                emptyMessage.textContent = 'Get started by adding your first product.';
            } else {
                emptyMessage.textContent = 'No products match your search.';
            }
        } else {
            emptyState.style.display = 'none';
            
            // Render products in table body
            tableBody.innerHTML = this.filteredProducts.map(product => this.renderProductRow(product)).join('');
        }
    }
    
    renderProductRow(product) {
        const isEditing = this.editingProductId === product.id;
        const costPrice = this.formatNOK(product.cost_price);
        const markup = this.formatMarkup(product);
        const finalPrice = this.formatNOK(product.price);
        
        return `
            <div class="product-row ${isEditing ? 'editing' : ''}" data-product-id="${product.id}">
                <div class="products-grid" onclick="window.productsPage.toggleEdit('${product.id}')">
                    <div class="products-col-name" data-label="Name">
                        <div class="product-name">${Utils.escapeHtml(product.name || '')}</div>
                        ${product.description ? `<div class="product-description">${Utils.escapeHtml(product.description)}</div>` : ''}
                    </div>
                    <div class="products-col-cost" data-label="Cost Price">
                        <div class="product-cost">${costPrice}</div>
                    </div>
                    <div class="products-col-markup" data-label="Markup">
                        <div class="product-markup">${markup}</div>
                    </div>
                    <div class="products-col-price" data-label="Price">
                        <div class="product-price">${finalPrice}</div>
                    </div>
                </div>
                ${isEditing ? this.renderInlineEditForm(product) : ''}
            </div>
        `;
    }
    
    renderInlineEditForm(product) {
        return `
            <div class="inline-edit-form">
                <!-- First row: Name and Description side by side -->
                <div class="form-row">
                    <div class="form-field">
                        <label>Name</label>
                        <input type="text" 
                               value="${Utils.escapeHtml(product.name || '')}" 
                               onchange="window.productsPage.updateEditableProduct('name', this.value)"
                               class="input"
                               placeholder="Product name">
                    </div>
                    <div class="form-field">
                        <label>Description</label>
                        <input type="text" 
                               value="${Utils.escapeHtml(product.description || '')}" 
                               onchange="window.productsPage.updateEditableProduct('description', this.value)"
                               class="input"
                               placeholder="Optional description">
                    </div>
                </div>
                
                <!-- Second row: Unit Type, Cost, Markup, VAT -->
                <div class="quote-details-grid">
                    <div class="form-field">
                        <label>Unit Type</label>
                        <select onchange="window.productsPage.updateEditableProduct('unit_type', this.value)" class="input">
                            <option value="hours" ${product.unit_type === 'hours' ? 'selected' : ''}>Hours</option>
                            <option value="pieces" ${product.unit_type === 'pieces' ? 'selected' : ''}>Pieces</option>
                            <option value="m2" ${product.unit_type === 'm2' ? 'selected' : ''}>m²</option>
                            <option value="meters" ${product.unit_type === 'meters' ? 'selected' : ''}>Meters</option>
                            <option value="kg" ${product.unit_type === 'kg' ? 'selected' : ''}>kg</option>
                            <option value="liters" ${product.unit_type === 'liters' ? 'selected' : ''}>Liters</option>
                            <option value="days" ${product.unit_type === 'days' ? 'selected' : ''}>Days</option>
                            <option value="each" ${product.unit_type === 'each' ? 'selected' : ''}>Each</option>
                        </select>
                    </div>
                    
                    <div class="form-field">
                        <label>Cost</label>
                        <div class="input-with-suffix">
                            <input type="number" 
                                   value="${product.cost_price || 0}" 
                                   onchange="window.productsPage.updateEditableProduct('cost_price', this.value)"
                                   class="input"
                                   step="0.01"
                                   placeholder="0">
                            <span>kr</span>
                        </div>
                    </div>
                    
                    <div class="form-field">
                        <label>Markup</label>
                        <div class="markup-container">
                            <input type="number" 
                                   value="${product.markup_value || 0}" 
                                   onchange="window.productsPage.updateEditableProduct('markup_value', this.value)"
                                   class="input"
                                   step="0.01"
                                   placeholder="25">
                            <div class="markup-toggle">
                                <button type="button" 
                                        onclick="window.productsPage.updateEditableProduct('markup_type', 'percent')"
                                        class="markup-btn ${product.markup_type === 'percent' ? 'active' : ''}">%</button>
                                <button type="button" 
                                        onclick="window.productsPage.updateEditableProduct('markup_type', 'fixed')"
                                        class="markup-btn ${product.markup_type === 'fixed' ? 'active' : ''}">kr</button>
                            </div>
                        </div>
                    </div>
                    
                    <div class="form-field">
                        <label>VAT</label>
                        <div class="input-with-suffix">
                            <input type="number" 
                                   value="${product.vat_rate || 25}" 
                                   onchange="window.productsPage.updateEditableProduct('vat_rate', this.value)"
                                   class="input"
                                   step="0.1"
                                   placeholder="25">
                            <span>%</span>
                        </div>
                    </div>
                </div>
                <div class="inline-edit-actions">
                    <button class="btn btn-light" onclick="window.productsPage.cancelEdit()">
                        <i class="fas fa-times"></i> Cancel
                    </button>
                    <button class="btn btn-danger" onclick="window.productsPage.deleteProduct('${product.id}')">
                        <i class="fas fa-trash"></i> Delete
                    </button>
                    <button class="btn btn-dark" onclick="window.productsPage.saveEdit()">
                        <i class="fas fa-save"></i> Save
                    </button>
                </div>
            </div>
        `;
    }
    
    renderSortIndicators() {
        // Reset all sort indicators
        document.querySelectorAll('[data-sort]').forEach(header => {
            const icon = header.querySelector('.sort-icon');
            if (icon) {
                icon.className = 'fas fa-sort sort-icon';
                header.classList.remove('sort-asc', 'sort-desc');
            }
        });
        
        // Set active sort indicator
        const activeHeader = document.querySelector(`[data-sort="${this.sortField}"]`);
        if (activeHeader) {
            const icon = activeHeader.querySelector('.sort-icon');
            if (icon) {
                icon.className = `fas ${this.getSortIcon(this.sortField)} sort-icon`;
                activeHeader.classList.add(this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
            }
        }
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Header buttons
        document.getElementById('new-product-btn')?.addEventListener('click', () => this.showAddForm());
        document.getElementById('add-first-product-btn')?.addEventListener('click', () => this.showAddForm());
        document.getElementById('import-btn')?.addEventListener('click', () => {
            document.getElementById('csv-input').click();
        });
        
        // CSV import
        document.getElementById('csv-input')?.addEventListener('change', (e) => this.importProducts(e));
        
        // Form buttons
        document.getElementById('cancel-add-btn')?.addEventListener('click', () => this.cancelAdd());
        document.getElementById('save-product-btn')?.addEventListener('click', () => this.saveNewProduct());
        
        // Search input
        document.getElementById('search-input')?.addEventListener('input', (e) => {
            this.search = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        // Form inputs for new product
        document.getElementById('new-product-name')?.addEventListener('input', (e) => {
            this.newProduct.name = e.target.value;
        });
        
        document.getElementById('new-product-cost-price')?.addEventListener('input', (e) => {
            this.newProduct.cost_price = e.target.value;
            this.updatePriceBreakdown();
        });
        
        document.getElementById('new-product-markup-value')?.addEventListener('input', (e) => {
            this.newProduct.markup_value = e.target.value;
            this.updatePriceBreakdown();
        });
        
        document.getElementById('new-product-vat-rate')?.addEventListener('input', (e) => {
            this.newProduct.vat_rate = e.target.value;
            this.updatePriceBreakdown();
        });
        
        document.getElementById('new-product-description')?.addEventListener('input', (e) => {
            this.newProduct.description = e.target.value;
        });
        
        document.getElementById('new-product-unit-type')?.addEventListener('change', (e) => {
            console.log(`Setting newProduct unit_type to '${e.target.value}'`);
            this.newProduct.unit_type = e.target.value;
        });
        
        // Markup toggle buttons
        document.getElementById('markup-percent-btn')?.addEventListener('click', () => {
            this.setMarkupType('percent');
        });
        
        document.getElementById('markup-fixed-btn')?.addEventListener('click', () => {
            this.setMarkupType('fixed');
        });
        
        // Sort headers
        document.querySelectorAll('[data-sort]').forEach(header => {
            header.addEventListener('click', () => {
                const sortField = header.getAttribute('data-sort');
                this.sortBy(sortField);
            });
        });
    }
}

// Initialize products page on DOM load
document.addEventListener('DOMContentLoaded', () => {
    window.productsPage = new ProductsPage();
}); 