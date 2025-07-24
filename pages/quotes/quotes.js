/**
 * Quotes Page JavaScript
 * Complete implementation based on HANDWORK_CRM_QUOTES_PAGE_SPECIFICATION.md
 */

class QuotesPage {
    constructor() {
        // Data properties
        this.quotes = [];
        this.filteredQuotes = [];
        
        // Filter state
        this.search = '';
        this.statusFilter = '';
        this.viewedFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        
        // Sort state
        this.sortField = 'date';
        this.sortDirection = 'desc';
        
        // UI state
        this.isLoading = false;
        
        this.init();
    }
    
    init() {
        this.initializeEventListeners();
        this.loadQuotes();
    }
    
    // ========================================
    // DATA MANAGEMENT
    // ========================================
    
    async loadQuotes() {
        try {
            this.setLoading(true);
            
            // Fetch quotes with client expansion
            // Note: archived field may not exist yet, so we filter client-side
            const response = await window.apiClient.getRecords('quotes', {
                sort: '-created',
                expand: 'client'
            });
            
            // Filter out archived quotes on client side (in case archived field doesn't exist in PB yet)
            const allQuotes = response.items || [];
            this.quotes = allQuotes.filter(quote => !quote.archived);
            console.log('Loaded quotes (excluding archived):', this.quotes);
            console.log('Quote IDs:', this.quotes.map(q => ({ id: q.id, title: q.title })));
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
            
        } catch (error) {
            console.error('Failed to load quotes:', error);
            Utils.showNotification('Failed to load quotes', 'error');
            this.quotes = [];
            this.renderQuotes();
        } finally {
            this.setLoading(false);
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
                const quoteDate = new Date(quote.created);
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
                    aValue = a.title || '';
                    bValue = b.title || '';
                    break;
                case 'client':
                    aValue = a.expand?.client?.name || '';
                    bValue = b.expand?.client?.name || '';
                    break;
                case 'status':
                    aValue = a.status || 'draft';
                    bValue = b.status || 'draft';
                    break;
                case 'amount':
                    aValue = parseFloat(a.total_inc_vat) || 0;
                    bValue = parseFloat(b.total_inc_vat) || 0;
                    break;
                case 'date':
                default:
                    aValue = new Date(a.created);
                    bValue = new Date(b.created);
                    break;
            }
            
            if (this.sortDirection === 'asc') {
                return aValue > bValue ? 1 : -1;
            } else {
                return aValue < bValue ? 1 : -1;
            }
        });
    }
    
    updateActiveFilters() {
        const activeFilters = document.getElementById('active-filters');
        const statusBadge = document.getElementById('status-badge');
        const viewedBadge = document.getElementById('viewed-badge');
        const dateBadge = document.getElementById('date-badge');
        
        let hasActiveFilters = false;
        
        // Status filter badge
        if (this.statusFilter) {
            statusBadge.style.display = 'inline-flex';
            document.getElementById('status-label').textContent = this.getStatusLabel(this.statusFilter);
            hasActiveFilters = true;
        } else {
            statusBadge.style.display = 'none';
        }
        
        // Viewed filter badge
        if (this.viewedFilter) {
            viewedBadge.style.display = 'inline-flex';
            const label = this.viewedFilter === 'viewed' ? 'Viewed' : 'Not viewed';
            document.getElementById('viewed-label').textContent = label;
            hasActiveFilters = true;
        } else {
            viewedBadge.style.display = 'none';
        }
        
        // Date filter badge
        if (this.dateFromFilter || this.dateToFilter) {
            dateBadge.style.display = 'inline-flex';
            let dateLabel = '';
            if (this.dateFromFilter && this.dateToFilter) {
                dateLabel = `${this.dateFromFilter} - ${this.dateToFilter}`;
            } else if (this.dateFromFilter) {
                dateLabel = `From ${this.dateFromFilter}`;
            } else {
                dateLabel = `To ${this.dateToFilter}`;
            }
            document.getElementById('date-label').textContent = dateLabel;
            hasActiveFilters = true;
        } else {
            dateBadge.style.display = 'none';
        }
        
        activeFilters.style.display = hasActiveFilters ? 'flex' : 'none';
    }
    
    clearFilters() {
        this.search = '';
        this.statusFilter = '';
        this.viewedFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        
        // Reset form inputs
        document.getElementById('search-input').value = '';
        document.getElementById('status-filter').value = '';
        document.getElementById('viewed-filter').value = '';
        document.getElementById('date-from-filter').value = '';
        document.getElementById('date-to-filter').value = '';
        
        this.applyFilters();
    }
    
    // ========================================
    // STATISTICS
    // ========================================
    
    updateStatistics() {
        const summary = this.calculateSummary();
        
        // Update summary cards
        document.getElementById('draft-count').textContent = summary.draftCount;
        document.getElementById('draft-sum').textContent = Utils.formatCurrency(summary.draftSum);
        
        document.getElementById('sent-count').textContent = summary.sentCount;
        document.getElementById('sent-sum').textContent = Utils.formatCurrency(summary.sentSum);
        
        document.getElementById('viewed-count').textContent = summary.viewedCount;
        document.getElementById('viewed-sum').textContent = Utils.formatCurrency(summary.viewedSum);
        
        document.getElementById('accepted-count').textContent = summary.acceptedCount;
        document.getElementById('accepted-sum').textContent = Utils.formatCurrency(summary.acceptedSum);
    }
    
    calculateSummary() {
        const filtered = this.filteredQuotes;
        
        return {
            draftCount: filtered.filter(q => q.status === 'draft').length,
            draftSum: filtered.filter(q => q.status === 'draft')
                .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
            sentCount: filtered.filter(q => q.status === 'sent').length,
            sentSum: filtered.filter(q => q.status === 'sent')
                .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
            viewedCount: filtered.filter(q => q.viewed_at).length,
            viewedSum: filtered.filter(q => q.viewed_at)
                .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0),
            acceptedCount: filtered.filter(q => q.status === 'accepted').length,
            acceptedSum: filtered.filter(q => q.status === 'accepted')
                .reduce((sum, q) => sum + (parseFloat(q.total_inc_vat) || 0), 0)
        };
    }
    
    // ========================================
    // RENDERING
    // ========================================
    
    renderQuotes() {
        const tableBody = document.getElementById('quotes-table-body');
        const emptyState = document.getElementById('empty-state');
        
        if (this.filteredQuotes.length === 0) {
            tableBody.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }
        
        emptyState.style.display = 'none';
        
        tableBody.innerHTML = this.filteredQuotes.map(quote => this.renderQuoteRow(quote)).join('');
    }
    
    renderQuoteRow(quote) {
        const client = quote.expand?.client || {};
        const status = quote.status || 'draft';
        const amount = parseFloat(quote.total_inc_vat) || 0;
        
        return `
            <div class="quote-list-row" onclick="quotesPage.editQuote('${quote.id}')" style="cursor: pointer;">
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
                    ${Utils.formatDate(quote.created, 'short')}
                </div>
                <div class="quote-actions" onclick="event.stopPropagation();">
                    <button class="btn-action" onclick="quotesPage.duplicateQuote('${quote.id}')" title="Duplicate Quote">
                        <i class="fas fa-copy"></i>
                    </button>
                    <button class="btn-action danger" onclick="quotesPage.deleteQuote('${quote.id}')" title="Delete Quote">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
    }
    
    updateSortHeaders() {
        const headers = document.querySelectorAll('.sortable-header');
        headers.forEach(header => {
            const field = header.dataset.sort;
            const icon = header.querySelector('i');
            
            header.classList.remove('active');
            icon.className = 'fas fa-sort';
            
            if (field === this.sortField) {
                header.classList.add('active');
                icon.className = `fas fa-sort-${this.sortDirection === 'asc' ? 'up' : 'down'}`;
            }
        });
    }
    
    // ========================================
    // QUOTE ACTIONS
    // ========================================
    
    createQuote() {
        // Navigate to quote creation page
        window.location.href = '/quote-detail/';
    }
    
    viewQuote(id) {
        window.location.href = `/quote-detail/${id}/`;
    }
    
    editQuote(id) {
        console.log('Editing quote with ID:', id);
        window.location.href = `/quote-detail/${id}/`;
    }
    
    async duplicateQuote(id) {
        try {
            const originalQuote = this.quotes.find(q => q.id === id);
            if (!originalQuote) {
                Utils.showNotification('Quote not found', 'error');
                return;
            }
            
            // Create a copy of the quote
            const quoteCopy = {
                ...originalQuote,
                title: `${originalQuote.title} (Copy)`,
                status: 'draft',
                created: new Date().toISOString(),
                updated: new Date().toISOString()
            };
            
            // Remove the id so it creates a new record
            delete quoteCopy.id;
            
            await window.apiClient.createRecord('quotes', quoteCopy);
            Utils.showNotification('Quote duplicated successfully', 'success');
            this.loadQuotes();
            
        } catch (error) {
            console.error('Failed to duplicate quote:', error);
            Utils.showNotification('Failed to duplicate quote', 'error');
        }
    }
    
    async deleteQuote(id) {
        if (!confirm('Are you sure you want to archive this quote? You can restore it from the archive later.')) {
            return;
        }
        
        try {
            await window.apiClient.updateRecord('quotes', id, {
                archived: true
            });
            Utils.showNotification('Quote archived successfully', 'success');
            this.loadQuotes();
            
        } catch (error) {
            console.error('Failed to archive quote:', error);
            Utils.showNotification('Failed to archive quote', 'error');
        }
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    getStatusLabel(status) {
        const statusMap = {
            'draft': 'Draft',
            'sent': 'Sent',
            'accepted': 'Accepted',
            'rejected': 'Rejected'
        };
        return statusMap[status] || status;
    }
    
    getStatusClass(status) {
        const classMap = {
            'draft': 'status-draft',
            'sent': 'status-sent',
            'accepted': 'status-accepted',
            'rejected': 'status-rejected'
        };
        return classMap[status] || 'status-draft';
    }
    
    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    setLoading(loading) {
        this.isLoading = loading;
        const tableBody = document.getElementById('quotes-table-body');
        
        if (loading) {
            tableBody.classList.add('loading');
        } else {
            tableBody.classList.remove('loading');
        }
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Search input with debouncing
        const searchInput = document.getElementById('search-input');
        const debouncedSearch = Utils.debounce((value) => {
            this.search = value;
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        }, 300);
        
        searchInput.addEventListener('input', (e) => {
            debouncedSearch(e.target.value);
        });
        
        // Status filter
        document.getElementById('status-filter').addEventListener('change', (e) => {
            this.statusFilter = e.target.value;
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        // Viewed filter
        document.getElementById('viewed-filter').addEventListener('change', (e) => {
            this.viewedFilter = e.target.value;
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        // Date filters
        document.getElementById('date-from-filter').addEventListener('change', (e) => {
            this.dateFromFilter = e.target.value;
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        document.getElementById('date-to-filter').addEventListener('change', (e) => {
            this.dateToFilter = e.target.value;
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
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
                
                this.updateSortHeaders();
                this.applyFilters();
                this.renderQuotes();
            });
        });
        
        // Clear filter buttons
        document.getElementById('clear-status').addEventListener('click', () => {
            this.statusFilter = '';
            document.getElementById('status-filter').value = '';
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        document.getElementById('clear-viewed').addEventListener('click', () => {
            this.viewedFilter = '';
            document.getElementById('viewed-filter').value = '';
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        document.getElementById('clear-date').addEventListener('click', () => {
            this.dateFromFilter = '';
            this.dateToFilter = '';
            document.getElementById('date-from-filter').value = '';
            document.getElementById('date-to-filter').value = '';
            this.applyFilters();
            this.updateStatistics();
            this.renderQuotes();
        });
        
        // Create quote buttons
        document.getElementById('create-quote-btn').addEventListener('click', () => {
            this.createQuote();
        });
        
        document.getElementById('create-first-quote').addEventListener('click', () => {
            this.createQuote();
        });
        
        // Archive button
        document.getElementById('archive-quotes-btn').addEventListener('click', () => {
            window.location.href = '/archived-quotes/';
        });
    }
}

// Initialize quotes page on DOM load
document.addEventListener('DOMContentLoaded', () => {
    window.quotesPage = new QuotesPage();
}); 