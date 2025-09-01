/**
 * Archived Quotes Page JavaScript - Based on QuotesPage
 * Shows only archived quotes with unarchive functionality
 */

class ArchivedQuotesPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Data properties
        this.quotes = [];
        this.filteredQuotes = [];
        this.search = '';
        this.statusFilter = '';
        this.viewedFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        this.sortField = 'updated';
        this.sortDirection = 'desc';
        
        this.init();
    }
    
    async init() {
        try {
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Load archived quotes
            await this.loadQuotes();
            
        } catch (error) {
            console.error('Failed to initialize archived quotes page:', error);
            this.quotes = [];
            this.initializeEventListeners();
            this.applyFilters();
            this.renderQuotes();
            Utils.showToast('Unable to connect to database. Please check server configuration.', 'error');
        }
    }
    
    // ========================================
    // DATA MANAGEMENT
    // ========================================
    
    async loadQuotes() {
        try {
            this.setLoading(true);
            
            // Fetch only archived quotes with client expansion
            const response = await window.apiClient.getRecords('quotes', {
                filter: 'archived = true',
                sort: '-updated',
                expand: 'client'
            });
            
            console.log('🔍 Archived Quotes: API Response:', response);
            console.log('🔍 Archived Quotes: Response items:', response.items);
            console.log('🔍 Archived Quotes: Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.quotes = response.items;
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.quotes = response.list;
            } else if (Array.isArray(response)) {
                // Direct array response
                this.quotes = response;
            } else {
                // Fallback
                this.quotes = [];
            }
            
            console.log('🔍 Archived Quotes: Final quotes array:', this.quotes);
            console.log('🔍 Archived Quotes: Number of quotes:', this.quotes.length);
            console.log('Loaded archived quotes:', this.quotes);
            this.applyFilters();
            this.renderQuotes();
            
        } catch (error) {
            console.error('Failed to load archived quotes:', error);
            Utils.showToast('Failed to load archived quotes', 'error');
            this.quotes = [];
            this.renderQuotes();
        } finally {
            this.setLoading(false);
        }
    }
    
    async unarchiveQuote(id) {
        if (!confirm('Are you sure you want to restore this quote? It will be moved back to the active quotes list.')) {
            return;
        }
        
        try {
            await window.apiClient.updateRecord('quotes', id, {
                archived: false
            });
            
            // Remove from local data
            this.quotes = this.quotes.filter(q => q.id !== id);
            
            this.applyFilters();
            this.renderQuotes();
            
            Utils.showToast('Quote restored successfully', 'success');
        } catch (error) {
            console.error('Failed to restore quote:', error);
            Utils.showToast('Failed to restore quote', 'error');
        }
    }
    
    async permanentlyDeleteQuote(id) {
        if (!confirm('Are you sure you want to permanently delete this quote? This action cannot be undone!')) {
            return;
        }
        
        try {
            await window.apiClient.deleteRecord('quotes', id);
            
            // Remove from local data
            this.quotes = this.quotes.filter(q => q.id !== id);
            
            this.applyFilters();
            this.renderQuotes();
            
            Utils.showToast('Quote permanently deleted', 'success');
        } catch (error) {
            console.error('Failed to permanently delete quote:', error);
            Utils.showToast('Failed to permanently delete quote', 'error');
        }
    }
    
    // ========================================
    // FILTERING & SORTING
    // ========================================
    
    applyFilters() {
        let filtered = [...this.quotes];
        
        // Search filter
        if (this.search) {
            const searchTerm = this.search.toLowerCase();
            filtered = filtered.filter(quote => 
                quote.title?.toLowerCase().includes(searchTerm) ||
                quote.id?.toLowerCase().includes(searchTerm) ||
                quote.expand?.client?.name?.toLowerCase().includes(searchTerm)
            );
        }
        
        // Status filter
        if (this.statusFilter) {
            filtered = filtered.filter(quote => 
                (quote.status || 'draft').toLowerCase() === this.statusFilter.toLowerCase()
            );
        }
        
        // Viewed filter
        if (this.viewedFilter === 'viewed') {
            filtered = filtered.filter(quote => !!quote.viewed_at);
        } else if (this.viewedFilter === 'not_viewed') {
            filtered = filtered.filter(quote => !quote.viewed_at);
        }
        
        // Date range filter
        if (this.dateFromFilter || this.dateToFilter) {
            filtered = filtered.filter(quote => {
                const quoteDate = new Date(quote.updated);
                const fromDate = this.dateFromFilter ? new Date(this.dateFromFilter) : null;
                const toDate = this.dateToFilter ? new Date(this.dateToFilter) : null;
                
                if (fromDate && quoteDate < fromDate) return false;
                if (toDate && quoteDate > toDate) return false;
                return true;
            });
        }
        
        // Apply sorting
        this.sortQuotes(filtered);
        
        this.filteredQuotes = filtered;
        this.updateActiveFilters();
    }
    
    sortQuotes(quotes) {
        quotes.sort((a, b) => {
            let aValue, bValue;
            
            switch (this.sortField) {
                case 'title':
                    aValue = (a.title || '').toLowerCase();
                    bValue = (b.title || '').toLowerCase();
                    break;
                case 'client':
                    aValue = (a.expand?.client?.name || '').toLowerCase();
                    bValue = (b.expand?.client?.name || '').toLowerCase();
                    break;
                case 'status':
                    aValue = a.status || 'draft';
                    bValue = b.status || 'draft';
                    break;
                case 'amount':
                    aValue = parseFloat(a.total_inc_vat) || 0;
                    bValue = parseFloat(b.total_inc_vat) || 0;
                    break;
                case 'updated':
                default:
                    aValue = new Date(a.updated);
                    bValue = new Date(b.updated);
                    break;
            }
            
            if (aValue < bValue) return this.sortDirection === 'asc' ? -1 : 1;
            if (aValue > bValue) return this.sortDirection === 'asc' ? 1 : -1;
            return 0;
        });
    }
    
    updateActiveFilters() {
        // Implementation for active filter badges
        const activeFilters = document.getElementById('active-filters');
        if (!activeFilters) return;
        
        let badges = [];
        
        if (this.statusFilter) {
            badges.push(`<span class="filter-badge">Status: ${this.getStatusLabel(this.statusFilter)}</span>`);
        }
        
        if (this.viewedFilter) {
            badges.push(`<span class="filter-badge">Viewed: ${this.viewedFilter === 'viewed' ? 'Yes' : 'No'}</span>`);
        }
        
        if (this.dateFromFilter || this.dateToFilter) {
            badges.push(`<span class="filter-badge">Date: ${this.formatDateRange()}</span>`);
        }
        
        activeFilters.innerHTML = badges.join('');
    }
    
    // ========================================
    // RENDERING
    // ========================================
    
    renderQuotes() {
        const container = document.getElementById('quote-list-container');
        const emptyState = document.getElementById('empty-state');
        const resultsText = document.getElementById('results-text');
        const resultsDiv = document.getElementById('results-summary');
        
        if (this.filteredQuotes.length === 0) {
            if (container) container.style.display = 'none';
            if (emptyState) emptyState.style.display = 'block';
            if (resultsDiv) resultsDiv.style.display = 'none';
            return;
        }
        
        if (container) container.style.display = 'block';
        if (emptyState) emptyState.style.display = 'none';
        if (resultsDiv) resultsDiv.style.display = 'block';
        
        if (resultsText) {
            resultsText.textContent = `Showing ${this.filteredQuotes.length} archived quote${this.filteredQuotes.length !== 1 ? 's' : ''}`;
        }
        
        const tbody = document.getElementById('quotes-table-body');
        if (!tbody) return;
        
        tbody.innerHTML = this.filteredQuotes.map(quote => this.renderQuoteRow(quote)).join('');
    }
    
    renderQuoteRow(quote) {
        const client = quote.expand?.client || {};
        const status = quote.status || 'draft';
        const amount = parseFloat(quote.total_inc_vat) || 0;
        
        return `
            <div class="quote-list-row">
                <div>
                    <div class="quote-title">${this.escapeHtml(quote.title || 'Untitled Quote')}</div>
                </div>
                <div>
                    <div class="client-name">${this.escapeHtml(client.name || 'Unknown Client')}</div>
                </div>
                <div>
                    <span class="status-badge-quote ${this.getStatusClass(status)}">
                        <i class="fas fa-flag"></i>
                        ${this.getStatusLabel(status)}
                    </span>
                    ${quote.viewed_at ? '<br><small class="text-gray">Viewed</small>' : ''}
                </div>
                <div class="quote-amount">
                    ${Utils.formatCurrency(amount)}
                </div>
                <div class="quote-date">
                    ${Utils.formatDate(quote.updated, 'short')}
                </div>
                <div class="quote-actions" onclick="event.stopPropagation();">
                    <button class="btn-action" onclick="archivedQuotesPage.unarchiveQuote('${quote.id}')" title="Restore Quote">
                        <i class="fas fa-undo"></i>
                    </button>
                    <button class="btn-action danger" onclick="archivedQuotesPage.permanentlyDeleteQuote('${quote.id}')" title="Permanently Delete">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </div>
            </div>
        `;
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    getStatusClass(status) {
        switch (status?.toLowerCase()) {
            case 'draft': return 'status-draft';
            case 'sent': return 'status-sent';
            case 'accepted': return 'status-accepted';
            case 'rejected': return 'status-rejected';
            case 'viewed': return 'status-viewed';
            default: return 'status-draft';
        }
    }
    
    getStatusLabel(status) {
        switch (status?.toLowerCase()) {
            case 'draft': return 'Draft';
            case 'sent': return 'Sent';
            case 'accepted': return 'Accepted';
            case 'rejected': return 'Rejected';
            case 'viewed': return 'Viewed';
            default: return 'Draft';
        }
    }
    
    formatDateRange() {
        if (this.dateFromFilter && this.dateToFilter) {
            return `${this.dateFromFilter} to ${this.dateToFilter}`;
        } else if (this.dateFromFilter) {
            return `From ${this.dateFromFilter}`;
        } else if (this.dateToFilter) {
            return `Until ${this.dateToFilter}`;
        }
        return '';
    }
    
    escapeHtml(unsafe) {
        return unsafe
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }
    
    setLoading(isLoading) {
        if (this.loadingState) {
            this.loadingState.style.display = isLoading ? 'flex' : 'none';
        }
        if (this.mainContent) {
            this.mainContent.style.display = isLoading ? 'none' : 'block';
        }
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Search input with debouncing
        const searchInput = document.getElementById('search-input');
        if (searchInput) {
            const debouncedSearch = Utils.debounce((value) => {
                this.search = value;
                this.applyFilters();
                this.renderQuotes();
            }, 300);
            
            searchInput.addEventListener('input', (e) => {
                debouncedSearch(e.target.value);
            });
        }
        
        // Filter event listeners
        const statusFilter = document.getElementById('status-filter');
        if (statusFilter) {
            statusFilter.addEventListener('change', (e) => {
                this.statusFilter = e.target.value;
                this.applyFilters();
                this.renderQuotes();
            });
        }
        
        const viewedFilter = document.getElementById('viewed-filter');
        if (viewedFilter) {
            viewedFilter.addEventListener('change', (e) => {
                this.viewedFilter = e.target.value;
                this.applyFilters();
                this.renderQuotes();
            });
        }
        
        const dateFromFilter = document.getElementById('date-from-filter');
        if (dateFromFilter) {
            dateFromFilter.addEventListener('change', (e) => {
                this.dateFromFilter = e.target.value;
                this.applyFilters();
                this.renderQuotes();
            });
        }
        
        const dateToFilter = document.getElementById('date-to-filter');
        if (dateToFilter) {
            dateToFilter.addEventListener('change', (e) => {
                this.dateToFilter = e.target.value;
                this.applyFilters();
                this.renderQuotes();
            });
        }
        
        // Sort headers
        document.querySelectorAll('.sortable-header').forEach(header => {
            header.addEventListener('click', () => {
                const field = header.dataset.sort;
                if (this.sortField === field) {
                    this.sortDirection = this.sortDirection === 'asc' ? 'desc' : 'asc';
                } else {
                    this.sortField = field;
                    this.sortDirection = 'asc';
                }
                
                this.applyFilters();
                this.renderQuotes();
            });
        });
    }
}

// Initialize the page when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.archivedQuotesPage = new ArchivedQuotesPage();
}); 