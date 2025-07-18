/**
 * Products Page JavaScript - Advanced Implementation
 * Based on clients.js structure but adapted for product management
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
        this.categoryFilter = '';
        this.statusFilter = '';
        this.priceFromFilter = '';
        this.priceToFilter = '';
        this.isAdding = false;
        this.sortField = 'created';
        this.sortDirection = 'desc';
        
        // New product form data
        this.newProduct = {
            name: '',
            category: '',
            price: '',
            unit: '',
            status: 'active',
            description: ''
        };
        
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
            if (!this.newProduct.name || !this.newProduct.category || !this.newProduct.price) {
                Utils.showNotification('Name, category and price are required', 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            const companyId = user?.company?.[0];
            
            if (!companyId) {
                Utils.showNotification('User company not found', 'error');
                return;
            }
            
            const productData = {
                ...this.newProduct,
                price: parseFloat(this.newProduct.price) || 0,
                company: companyId
            };
            
            console.log('Saving product with data:', productData);
            
            await window.apiClient.createRecord('products', productData);
            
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
    
    async updateProductStatus(productId, newStatus) {
        try {
            await window.apiClient.updateRecord('products', productId, {
                status: newStatus
            });
            
            // Update local data
            const product = this.products.find(p => p.id === productId);
            if (product) {
                product.status = newStatus;
            }
            
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Status updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update product status:', error);
            Utils.showNotification('Failed to update status', 'error');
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
                product.description?.toLowerCase().includes(searchTerm) ||
                product.category?.toLowerCase().includes(searchTerm) ||
                product.unit?.toLowerCase().includes(searchTerm)
            );
        }
        
        // Category filter
        if (this.categoryFilter) {
            filtered = filtered.filter(product => product.category === this.categoryFilter);
        }
        
        // Status filter
        if (this.statusFilter) {
            filtered = filtered.filter(product => product.status === this.statusFilter);
        }
        
        // Price range filter
        if (this.priceFromFilter) {
            const priceFrom = parseFloat(this.priceFromFilter);
            filtered = filtered.filter(product => (product.price || 0) >= priceFrom);
        }
        
        if (this.priceToFilter) {
            const priceTo = parseFloat(this.priceToFilter);
            filtered = filtered.filter(product => (product.price || 0) <= priceTo);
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
            if (this.sortField === 'price') {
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
    
    clearFilters() {
        this.search = '';
        this.categoryFilter = '';
        this.statusFilter = '';
        this.priceFromFilter = '';
        this.priceToFilter = '';
        
        // Reset form inputs
        document.getElementById('search-input').value = '';
        document.getElementById('category-filter').value = '';
        document.getElementById('status-filter').value = '';
        document.getElementById('price-from-filter').value = '';
        document.getElementById('price-to-filter').value = '';
        
        this.applyFilters();
        this.render();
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
    
    // ========================================
    // FORM METHODS
    // ========================================
    
    showAddForm() {
        this.isAdding = true;
        this.resetNewProductForm();
        this.render();
    }
    
    cancelAdd() {
        this.isAdding = false;
        this.render();
    }
    
    resetNewProductForm() {
        this.newProduct = {
            name: '',
            category: '',
            price: '',
            unit: '',
            status: 'active',
            description: ''
        };
        
        // Reset form inputs
        const form = document.getElementById('add-product-form');
        if (form) {
            form.querySelectorAll('input, select').forEach(input => {
                if (input.type === 'text' || input.type === 'number' || input.type === 'email') {
                    input.value = '';
                } else if (input.tagName === 'SELECT') {
                    if (input.id === 'new-product-status') {
                        input.value = 'active';
                    } else {
                        input.value = '';
                    }
                }
            });
        }
    }
    
    // ========================================
    // NAVIGATION METHODS
    // ========================================
    
    navigateToProduct(productId) {
        // Navigate to product detail page when implemented
        console.log('Navigate to product:', productId);
        // window.location.href = `/product-detail/?id=${productId}`;
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    formatPrice(price) {
        const amount = parseFloat(price) || 0;
        return new Intl.NumberFormat('nb-NO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount) + ' kr';
    }
    
    formatDate(dateString) {
        if (!dateString) return '';
        const date = new Date(dateString);
        return date.toLocaleDateString('nb-NO');
    }
    
    getCategoryLabel(category) {
        const categoryLabels = {
            'materials': 'Materials',
            'tools': 'Tools',
            'labor': 'Labor',
            'equipment': 'Equipment',
            'services': 'Services',
            'other': 'Other'
        };
        return categoryLabels[category] || category;
    }
    
    getStatusLabel(status) {
        const statusLabels = {
            'active': 'Active',
            'inactive': 'Inactive'
        };
        return statusLabels[status] || status;
    }
    
    // ========================================
    // RENDER METHODS
    // ========================================
    
    render() {
        this.showContent();
        this.renderAddForm();
        this.renderProductsList();
        this.renderActiveFilters();
        this.renderSortIndicators();
        this.updateResultsSummary();
    }
    
    renderAddForm() {
        const addForm = document.getElementById('add-product-form');
        if (addForm) {
            addForm.style.display = this.isAdding ? 'block' : 'none';
        }
    }
    
    renderProductsList() {
        const emptyState = document.getElementById('empty-state');
        const listContainer = document.getElementById('product-list-container');
        const listBody = document.getElementById('product-list-body');
        
        if (this.filteredProducts.length === 0) {
            emptyState.style.display = 'block';
            listContainer.style.display = 'none';
            
            const emptyMessage = document.getElementById('empty-message');
            if (this.products.length === 0) {
                emptyMessage.textContent = 'Get started by adding your first product.';
            } else {
                emptyMessage.textContent = 'No products match your current filters.';
            }
        } else {
            emptyState.style.display = 'none';
            listContainer.style.display = 'block';
            
            listBody.innerHTML = this.filteredProducts.map(product => this.renderProductRow(product)).join('');
        }
    }
    
    renderProductRow(product) {
        const createdDate = this.formatDate(product.created);
        const price = this.formatPrice(product.price);
        
        return `
            <div class="product-list-row product-grid" onclick="window.productsPage.navigateToProduct('${product.id}')">
                <div class="product-col-name" data-label="Name">
                    <div class="fs-0-9">${Utils.escapeHtml(product.name || '')}</div>
                    ${product.description ? `<div class="fs-0-8 text-gray">${Utils.escapeHtml(product.description)}</div>` : ''}
                </div>
                <div class="product-col-category" data-label="Category">
                    <span class="category-badge ${product.category}">
                        ${this.getCategoryLabel(product.category)}
                    </span>
                </div>
                <div class="product-col-price" data-label="Price">
                    <div class="fs-0-9">${price}</div>
                </div>
                <div class="product-col-unit" data-label="Unit">
                    <div class="fs-0-9">${Utils.escapeHtml(product.unit || '')}</div>
                </div>
                <div class="product-col-status" data-label="Status">
                    <span class="product-status ${product.status}">
                        ${this.getStatusLabel(product.status)}
                    </span>
                </div>
                <div class="product-col-created" data-label="Created">
                    <div class="fs-0-9">${createdDate}</div>
                </div>
            </div>
        `;
    }
    
    renderActiveFilters() {
        const activeFiltersContainer = document.getElementById('active-filters');
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        
        const activeFilters = [];
        
        if (this.search) activeFilters.push({ type: 'search', label: `Search: ${this.search}`, value: this.search });
        if (this.categoryFilter) activeFilters.push({ type: 'category', label: `Category: ${this.getCategoryLabel(this.categoryFilter)}`, value: this.categoryFilter });
        if (this.statusFilter) activeFilters.push({ type: 'status', label: `Status: ${this.getStatusLabel(this.statusFilter)}`, value: this.statusFilter });
        if (this.priceFromFilter) activeFilters.push({ type: 'priceFrom', label: `Price from: ${this.priceFromFilter} kr`, value: this.priceFromFilter });
        if (this.priceToFilter) activeFilters.push({ type: 'priceTo', label: `Price to: ${this.priceToFilter} kr`, value: this.priceTo });
        
        if (activeFilters.length > 0) {
            activeFiltersContainer.innerHTML = activeFilters.map(filter => `
                <span class="filter-badge">
                    ${filter.label}
                    <i class="fas fa-times" onclick="window.productsPage.removeFilter('${filter.type}')"></i>
                </span>
            `).join('');
            clearFiltersBtn.style.display = 'block';
        } else {
            activeFiltersContainer.innerHTML = '';
            clearFiltersBtn.style.display = 'none';
        }
    }
    
    removeFilter(filterType) {
        switch (filterType) {
            case 'search':
                this.search = '';
                document.getElementById('search-input').value = '';
                break;
            case 'category':
                this.categoryFilter = '';
                document.getElementById('category-filter').value = '';
                break;
            case 'status':
                this.statusFilter = '';
                document.getElementById('status-filter').value = '';
                break;
            case 'priceFrom':
                this.priceFromFilter = '';
                document.getElementById('price-from-filter').value = '';
                break;
            case 'priceTo':
                this.priceToFilter = '';
                document.getElementById('price-to-filter').value = '';
                break;
        }
        
        this.applyFilters();
        this.render();
    }
    
    renderSortIndicators() {
        // Reset all sort indicators
        document.querySelectorAll('[data-sort]').forEach(header => {
            const icon = header.querySelector('i');
            if (icon) {
                icon.className = 'fas fa-sort';
                header.classList.remove('sort-asc', 'sort-desc');
            }
        });
        
        // Set active sort indicator
        const activeHeader = document.querySelector(`[data-sort="${this.sortField}"]`);
        if (activeHeader) {
            const icon = activeHeader.querySelector('i');
            if (icon) {
                icon.className = this.sortDirection === 'asc' ? 'fas fa-sort-up' : 'fas fa-sort-down';
                activeHeader.classList.add(this.sortDirection === 'asc' ? 'sort-asc' : 'sort-desc');
            }
        }
    }
    
    updateResultsSummary() {
        const resultsContainer = document.getElementById('results-summary');
        const resultsText = document.getElementById('results-text');
        
        if (this.filteredProducts.length > 0 || this.products.length > 0) {
            resultsContainer.style.display = 'block';
            resultsText.textContent = `Showing ${this.filteredProducts.length} of ${this.products.length} products`;
        } else {
            resultsContainer.style.display = 'none';
        }
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Header buttons
        document.getElementById('new-product-btn')?.addEventListener('click', () => this.showAddForm());
        document.getElementById('add-first-product-btn')?.addEventListener('click', () => this.showAddForm());
        
        // Form buttons
        document.getElementById('cancel-add-btn')?.addEventListener('click', () => this.cancelAdd());
        document.getElementById('save-product-btn')?.addEventListener('click', () => this.saveNewProduct());
        
        // Filter inputs
        document.getElementById('search-input')?.addEventListener('input', (e) => {
            this.search = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('category-filter')?.addEventListener('change', (e) => {
            this.categoryFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('status-filter')?.addEventListener('change', (e) => {
            this.statusFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('price-from-filter')?.addEventListener('input', (e) => {
            this.priceFromFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('price-to-filter')?.addEventListener('input', (e) => {
            this.priceToFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('clear-filters-btn')?.addEventListener('click', () => this.clearFilters());
        
        // Form inputs
        document.getElementById('new-product-name')?.addEventListener('input', (e) => {
            this.newProduct.name = e.target.value;
        });
        
        document.getElementById('new-product-category')?.addEventListener('change', (e) => {
            this.newProduct.category = e.target.value;
        });
        
        document.getElementById('new-product-price')?.addEventListener('input', (e) => {
            this.newProduct.price = e.target.value;
        });
        
        document.getElementById('new-product-unit')?.addEventListener('input', (e) => {
            this.newProduct.unit = e.target.value;
        });
        
        document.getElementById('new-product-status')?.addEventListener('change', (e) => {
            this.newProduct.status = e.target.value;
        });
        
        document.getElementById('new-product-description')?.addEventListener('input', (e) => {
            this.newProduct.description = e.target.value;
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