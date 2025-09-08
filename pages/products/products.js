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
        this.sortField = 'created';
        this.sortDirection = 'desc';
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
        
        // Don't auto-init, wait for DOM and auth to be ready
    }
    
    async init() {
        try {
            // Wait for authentication to complete first
            console.log('🔧 Products: Waiting for authentication...');
            await window.authManager.checkAuth();
            console.log('🔧 Products: Authentication complete, fetching products...');
            
            // Fetch products data after auth is ready
            await this.fetchProducts();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Apply initial filters and render
            this.applyFilters();
            this.render();
            
            // Force a re-render to ensure display
            setTimeout(() => {
                console.log('🔄 Force re-rendering products...');
                this.render();
                
                // Add debug info to page
                const debugInfo = document.createElement('div');
                debugInfo.style.cssText = 'position: fixed; top: 10px; right: 10px; background: #333; color: white; padding: 10px; border-radius: 5px; z-index: 9999; font-size: 12px;';
                debugInfo.innerHTML = `
                    <strong>Debug Info:</strong><br>
                    Total Products: ${this.products.length}<br>
                    Filtered Products: ${this.filteredProducts.length}<br>
                    Has Filters: ${this.hasActiveFilters}<br>
                    Search: "${this.search || 'none'}"
                `;
                document.body.appendChild(debugInfo);
            }, 100);
            
        } catch (error) {
            console.error('Failed to initialize products page:', error);
            
            // Initialize with empty data to show the interface
            this.products = [];
            this.initializeEventListeners();
            this.applyFilters();
            this.render();
            
            // Show error notification but don't break the page
            Utils.showToast('Unable to connect to database. Please check server configuration.', 'error');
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
            console.log('🔍 fetchProducts: Starting to fetch products...');
            const response = await window.apiClient.getRecords('products');
            console.log('🔍 fetchProducts: API Response received:', response);
            console.log('🔍 fetchProducts: Response type:', typeof response);
            console.log('🔍 fetchProducts: Response keys:', Object.keys(response || {}));
            
            if (response && response.items) {
                this.products = response.items;
                console.log('🔍 fetchProducts: Using response.items, count:', this.products.length);
            } else if (response && response.list) {
                this.products = response.list;
                console.log('🔍 fetchProducts: Using response.list, count:', this.products.length);
            } else if (Array.isArray(response)) {
                this.products = response;
                console.log('🔍 fetchProducts: Using response as array, count:', this.products.length);
            } else {
                console.error('🔍 fetchProducts: Unexpected response format:', response);
                this.products = [];
            }
            
            console.log('🔍 Products: Final products array:', this.products);
            console.log('🔍 Products: Number of products:', this.products.length);
            console.log('🔍 Products: Sample product data:', this.products[0]);
        } catch (error) {
            console.error('Failed to fetch products:', error);
            console.error('Products fetch error details:', error.message, error.stack);
            
            // Show user-friendly error message
            let errorMessage = 'Failed to load products';
            if (error.message.includes('NocoDB')) {
                errorMessage = 'Products database (NocoDB) connection error. Products may not be migrated yet.';
            } else if (error.message.includes('401')) {
                errorMessage = 'Authentication error loading products. Please log in again.';
            }
            
            Utils.showToast(errorMessage, 'error');
            this.products = [];
        }
    }
    
    async saveNewProduct() {
        try {
            // Validate required fields
            if (!this.newProduct.name) {
                Utils.showToast('Product name is required', 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            let companyId = user?.company?.[0];
            
            // Handle different company ID formats
            if (companyId) {
                // If it's a string (NocoDB company_id), we need to find the numeric ID
                if (typeof companyId === 'string' && companyId.length > 10) {
                    // This is likely a NocoDB company_id, we need to use the numeric ID
                    // For now, use company ID 3 as default (Byggvekst.no AS)
                    companyId = "3";
                    console.log('🔧 Using default company ID 3 for NocoDB company_id:', user?.company?.[0]);
                }
            }
            
            if (!companyId) {
                Utils.showToast('User company not found', 'error');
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
                company: companyId,
                pb_user_id: 'k4hc1qeu2yy258m', // Add required user ID field
                created_by: 'k4hc1qeu2yy258m', // Add created by field
                updated_by: 'k4hc1qeu2yy258m'  // Add updated by field
            };
            
            console.log('🔧 Creating product using direct API call...');
            
            // Use direct API call to avoid NocoDB mapping issues
            const response = await fetch('/api/products/create', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(productData)
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`Failed to create product: ${response.status} - ${errorText}`);
            }
            
            const result = await response.json();
            console.log('✅ Product created successfully:', result);
            
            // Reset form and refresh data
            this.resetNewProductForm();
            this.cancelAdd();
            await this.fetchProducts();
            this.applyFilters();
            this.render();
            
            Utils.showToast('Product added successfully', 'success');
        } catch (error) {
            console.error('Failed to save product:', error);
            Utils.showToast('Failed to add product', 'error');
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
            
            // Remove typo field if it exists (legacy data cleanup)
            delete dataToUpdate.unti_type;
            
            console.log('🔧 Updating product using API client...');
            await window.apiClient.updateRecord('products', productId, dataToUpdate);
            
            // Update local data
            const productIndex = this.products.findIndex(p => p.id === productId);
            if (productIndex !== -1) {
                this.products[productIndex] = { ...this.products[productIndex], ...dataToUpdate };
            }
            
            this.editingProductId = null;
            this.applyFilters();
            this.render();
            
            Utils.showToast('Product updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update product:', error);
            Utils.showToast('Failed to update product', 'error');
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
            
            Utils.showToast('Product deleted successfully', 'success');
        } catch (error) {
            console.error('Failed to delete product:', error);
            Utils.showToast('Failed to delete product', 'error');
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
        
        await this.updateProduct(this.editingProductId, this.editableProduct);
    }
    
    updateEditableProduct(field, value) {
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
    // IMPORT MODAL METHODS
    // ========================================
    
    showImportModal() {
        this.importState = {
            currentStep: 1,
            file: null,
            products: [],
            errors: [],
            totalValue: 0
        };
        
        this.showImportStep(1);
        document.getElementById('import-products-modal').style.display = 'flex';
    }
    
    hideImportModal() {
        document.getElementById('import-products-modal').style.display = 'none';
        this.resetImportModal();
    }
    
    resetImportModal() {
        this.importState = null;
        this.showImportStep(1);
        document.getElementById('products-file-input').value = '';
        document.getElementById('products-file-info').style.display = 'none';
        document.getElementById('import-next-btn').disabled = true;
    }
    
    showImportStep(step) {
        // Hide all steps
        for (let i = 1; i <= 4; i++) {
            const stepEl = document.getElementById(`import-step-${i}`);
            if (stepEl) stepEl.style.display = 'none';
        }
        
        // Show current step
        const currentStepEl = document.getElementById(`import-step-${step}`);
        if (currentStepEl) currentStepEl.style.display = 'block';
        
        // Update navigation buttons
        const backBtn = document.getElementById('import-back-btn');
        const nextBtn = document.getElementById('import-next-btn');
        const startBtn = document.getElementById('import-start-btn');
        
        if (backBtn) backBtn.style.display = step > 1 ? 'inline-flex' : 'none';
        if (nextBtn) nextBtn.style.display = step < 3 ? 'inline-flex' : 'none';
        if (startBtn) startBtn.style.display = step === 2 ? 'inline-flex' : 'none';
        
        this.importState.currentStep = step;
    }
    
    initializeImportModalListeners() {
        // Modal close buttons
        document.getElementById('close-import-modal')?.addEventListener('click', () => this.hideImportModal());
        document.getElementById('import-cancel-btn')?.addEventListener('click', () => this.hideImportModal());
        document.getElementById('close-import-success')?.addEventListener('click', () => this.hideImportModal());
        
        // Navigation buttons
        document.getElementById('import-back-btn')?.addEventListener('click', () => {
            if (this.importState.currentStep > 1) {
                this.showImportStep(this.importState.currentStep - 1);
            }
        });
        
        document.getElementById('import-next-btn')?.addEventListener('click', () => {
            if (this.importState.currentStep === 1 && this.importState.file) {
                this.processImportFile();
            }
        });
        
        document.getElementById('import-start-btn')?.addEventListener('click', () => {
            this.startImport();
        });
        
        // File upload
        document.getElementById('products-upload-area')?.addEventListener('click', () => {
            document.getElementById('products-file-input').click();
        });
        
        document.getElementById('products-file-input')?.addEventListener('change', (e) => {
            this.handleFileUpload(e);
        });
        
        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const tab = e.target.dataset.tab;
                this.switchTab(tab);
            });
        });
    }
    
    handleFileUpload(event) {
        const file = event.target.files[0];
        if (!file) return;
        
        // Validate file type
        if (!file.name.toLowerCase().endsWith('.csv')) {
            Utils.showToast('Please select a CSV file', 'error');
            return;
        }
        
        this.importState.file = file;
        
        // Show file info
        const fileInfo = document.getElementById('products-file-info');
        fileInfo.innerHTML = `
            <div class="file-selected">
                <i class="fas fa-file-csv"></i>
                <span>${file.name}</span>
                <small>(${(file.size / 1024).toFixed(1)} KB)</small>
            </div>
        `;
        fileInfo.style.display = 'block';
        
        // Enable next button
        document.getElementById('import-next-btn').disabled = false;
    }
    
    async processImportFile() {
        if (!this.importState.file) return;
        
        try {
            const text = await this.importState.file.text();
            const lines = text.split('\n').filter(line => line.trim());
            
            if (lines.length === 0) {
                Utils.showToast('CSV file is empty', 'error');
                return;
            }
            
            // Parse CSV header
            const headers = lines[0].split(',').map(h => h.trim().replace(/"/g, ''));
            const expectedHeaders = ['name', 'description', 'cost_price', 'markup_value', 'markup_type', 'vat_rate', 'unit_type'];
            
            // Validate headers
            const missingHeaders = expectedHeaders.filter(h => !headers.includes(h));
            this.importState.errors = [];
            
            if (missingHeaders.length > 0) {
                this.importState.errors.push({
                    type: 'header',
                    message: `Missing required CSV headers: ${missingHeaders.join(', ')}`
                });
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            const companyId = user?.company?.[0];
            
            if (!companyId) {
                this.importState.errors.push({
                    type: 'system',
                    message: 'User company not found'
                });
            }
            
            const products = [];
            let totalValue = 0;
            
            // Parse data rows
            for (let i = 1; i < lines.length; i++) {
                const values = lines[i].split(',').map(v => v.trim().replace(/"/g, ''));
                const product = { row: i + 1 };
                
                headers.forEach((header, index) => {
                    if (expectedHeaders.includes(header)) {
                        if (['cost_price', 'markup_value', 'vat_rate'].includes(header)) {
                            product[header] = parseFloat(values[index]) || 0;
                        } else {
                            product[header] = values[index] || '';
                        }
                    }
                });
                
                // Validate required fields
                if (!product.name) {
                    this.importState.errors.push({
                        type: 'validation',
                        row: i + 1,
                        message: 'Product name is required'
                    });
                    continue;
                }
                
                // Validate markup_type
                if (product.markup_type && !['percent', 'fixed'].includes(product.markup_type)) {
                    this.importState.errors.push({
                        type: 'validation',
                        row: i + 1,
                        message: 'markup_type must be either "percent" or "fixed"'
                    });
                }
                
                // Set defaults
                product.markup_type = product.markup_type || 'percent';
                product.unit_type = product.unit_type || 'hours';
                product.vat_rate = product.vat_rate || 25;
                
                // Calculate price and add company
                product.price = this.calculatePriceIncVat(product);
                product.company = companyId;
                
                totalValue += product.price;
                products.push(product);
            }
            
            this.importState.products = products;
            this.importState.totalValue = totalValue;
            
            // Update preview
            this.updateImportPreview();
            
            // Move to step 2
            this.showImportStep(2);
            
        } catch (error) {
            console.error('Failed to process CSV file:', error);
            Utils.showToast('Failed to process CSV file', 'error');
        }
    }
    
    updateImportPreview() {
        // Update stats
        document.getElementById('preview-products-count').textContent = this.importState.products.length;
        document.getElementById('preview-errors-count').textContent = this.importState.errors.length;
        document.getElementById('preview-total-value').textContent = this.formatNOK(this.importState.totalValue);
        
        // Update products preview
        this.renderProductsPreview();
        this.renderErrorsPreview();
    }
    
    renderProductsPreview() {
        const header = document.getElementById('products-preview-header');
        const body = document.getElementById('products-preview-body');
        
        header.innerHTML = `
            <tr>
                <th>Name</th>
                <th>Description</th>
                <th>Cost Price</th>
                <th>Markup</th>
                <th>VAT Rate</th>
                <th>Final Price</th>
                <th>Unit Type</th>
            </tr>
        `;
        
        body.innerHTML = this.importState.products.slice(0, 10).map(product => `
            <tr>
                <td>${product.name}</td>
                <td>${product.description || '-'}</td>
                <td>${this.formatNOK(product.cost_price)}</td>
                <td>${product.markup_value}${product.markup_type === 'percent' ? '%' : ' kr'}</td>
                <td>${product.vat_rate}%</td>
                <td>${this.formatNOK(product.price)}</td>
                <td>${product.unit_type}</td>
            </tr>
        `).join('');
        
        if (this.importState.products.length > 10) {
            body.innerHTML += `<tr><td colspan="7" style="text-align: center; color: var(--text-secondary);">... and ${this.importState.products.length - 10} more</td></tr>`;
        }
    }
    
    renderErrorsPreview() {
        const errorsList = document.getElementById('errors-list');
        
        if (this.importState.errors.length === 0) {
            errorsList.innerHTML = `
                <div class="no-errors">
                    <i class="fas fa-check-circle text-success"></i>
                    <p>No validation errors found. Your data is ready for import!</p>
                </div>
            `;
        } else {
            errorsList.innerHTML = this.importState.errors.map(error => `
                <div class="error-item">
                    <i class="fas fa-exclamation-triangle text-warning"></i>
                    <div>
                        ${error.row ? `<strong>Row ${error.row}:</strong> ` : ''}
                        ${error.message}
                    </div>
                </div>
            `).join('');
        }
    }
    
    switchTab(tab) {
        // Update tab buttons
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.tab === tab);
        });
        
        // Update tab content
        document.querySelectorAll('.tab-content').forEach(content => {
            content.classList.toggle('active', content.id === `preview-${tab}`);
        });
    }
    
    async startImport() {
        if (this.importState.products.length === 0) {
            Utils.showToast('No products to import', 'error');
            return;
        }
        
        this.showImportStep(3);
        
        const progressFill = document.getElementById('import-progress-fill');
        const progressText = document.getElementById('import-progress-text');
        const importLog = document.getElementById('import-log');
        
        let successCount = 0;
        let errorCount = 0;
        const total = this.importState.products.length;
        
        for (let i = 0; i < this.importState.products.length; i++) {
            const product = this.importState.products[i];
            
            try {
                // Update progress
                const progress = ((i + 1) / total) * 100;
                progressFill.style.width = `${progress}%`;
                progressText.textContent = `Importing product ${i + 1} of ${total}: ${product.name}`;
                
                // Remove row number from product data
                const { row, ...productData } = product;
                
                // Import product
                await window.apiClient.createRecord('products', productData);
                
                successCount++;
                importLog.innerHTML += `<div class="log-entry success">✓ Imported: ${product.name}</div>`;
                
            } catch (error) {
                errorCount++;
                console.error('Failed to import product:', product.name, error);
                importLog.innerHTML += `<div class="log-entry error">✗ Failed: ${product.name} - ${error.message}</div>`;
            }
            
            // Scroll to bottom of log
            importLog.scrollTop = importLog.scrollHeight;
            
            // Small delay to show progress
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        
        // Update results
        document.getElementById('results-products-success').textContent = successCount;
        document.getElementById('results-errors').textContent = errorCount;
        
        // Refresh data
        await this.fetchProducts();
        this.applyFilters();
        this.render();
        
        // Show completion step
        this.showImportStep(4);
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    get hasActiveFilters() {
        return !!(this.search || this.categoryFilter);
    }
    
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
    
    initializeFilters() {
        // Initialize filter properties
        this.search = '';
        this.categoryFilter = '';
        // Note: hasActiveFilters is a computed getter, don't set it directly
    }
    
    initializeEventListeners() {
        // Header buttons
        document.getElementById('new-product-btn')?.addEventListener('click', () => this.showAddForm());
        document.getElementById('add-first-product-btn')?.addEventListener('click', () => this.showAddForm());
        document.getElementById('import-btn')?.addEventListener('click', () => {
            this.showImportModal();
        });
        
        // Import modal event listeners
        this.initializeImportModalListeners();
        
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

// Create global instance and initialize on DOM load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🔍 DOM Content Loaded, waiting for authentication...');
    
    // Wait for authentication to be ready
    if (window.authManager) {
        await window.authManager.checkAuth();
        console.log('🔍 Authentication ready, initializing products page...');
    } else {
        console.log('🔍 No auth manager, initializing products page...');
    }
    
    window.productsPage = new ProductsPage();
    await window.productsPage.init();
}); 