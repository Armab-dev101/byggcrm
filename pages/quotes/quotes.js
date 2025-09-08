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
        
        // Don't auto-init, wait for DOM and auth to be ready
    }
    
    async init() {
        try {
            // Wait for authentication to complete first
            console.log('🔧 Quotes: Waiting for authentication...');
            await window.authManager.checkAuth();
            console.log('🔧 Quotes: Authentication complete, loading quotes...');
            
            this.initializeEventListeners();
            await this.loadQuotes();
        } catch (error) {
            console.error('Failed to initialize quotes page:', error);
            this.initializeEventListeners();
            // Show empty state or error
        }
    }
    
    // ========================================
    // DATA MANAGEMENT
    // ========================================
    
    async loadQuotes() {
        try {
            this.setLoading(true);
            
            console.log('🔧 Quotes: Starting loadQuotes...');
            
            // Check if there's a company parameter in URL
            const urlParams = new URLSearchParams(window.location.search);
            const companyId = urlParams.get('company');
            
            console.log('🔧 Quotes: Company ID from URL:', companyId);
            console.log('🔧 Quotes: API Client available:', !!window.apiClient);
            
            let response;
            
            // If admin user and company parameter, use admin endpoint for that company
            if (companyId && window.apiClient.isAdminUser()) {
                console.log('Admin user fetching quotes for company:', companyId);
                response = await window.apiClient.getCompanyQuotes(companyId, {
                    filter: 'archived != true',
                    sort: '-created',
                    expand: 'client,company'
                });
            } else if (companyId) {
                // Regular user with company filter - use existing filter
                console.log('🔧 Quotes: Using company filter:', companyId);
                response = await window.apiClient.getRecords('quotes', {
                    filter: `archived != true && company="${companyId}"`,
                    sort: '-created',
                    expand: 'client,company'
                });
            } else {
                // SECURITY FIX: Always apply user-based filtering, no unrestricted access
                console.log('🔧 Quotes: Fetching quotes with user-based filtering (security enforced)');
                response = await window.apiClient.getRecords('quotes', {
                    filter: 'archived != true',
                    sort: '-created',
                    expand: 'client'
                    // Company filtering is now enforced server-side for security
                });
            }
            
            console.log('🔍 Quotes: API Response:', response);
            console.log('🔍 Quotes: Response type:', typeof response);
            console.log('🔍 Quotes: Response keys:', Object.keys(response || {}));
            console.log('🔍 Quotes: Response items:', response?.items);
            console.log('🔍 Quotes: Response list:', response?.list);
            console.log('🔍 Quotes: Response items length:', response?.items?.length);
            console.log('🔍 Quotes: Response list length:', response?.list?.length);
            
            // Handle both PocketBase and NocoDB response formats
            if (response?.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.quotes = response.items;
                console.log('🔍 Quotes: Using response.items array');
            } else if (response?.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.quotes = response.list;
                console.log('🔍 Quotes: Using response.list array');
            } else if (Array.isArray(response)) {
                // Direct array response
                this.quotes = response;
                console.log('🔍 Quotes: Using direct array response');
            } else {
                // Fallback - check if it's an error response
                this.quotes = [];
                console.log('🔍 Quotes: No valid response format, using empty array');
                console.warn('🔍 Quotes: Response that caused fallback:', response);
                
                // Show user-friendly message if we got an error or empty response
                if (response?.error || response?.details) {
                    Utils.showToast(`Database error: ${response.error || 'Connection failed'}. Check NocoDB configuration.`, 'error');
                } else if (!response || (typeof response === 'object' && Object.keys(response).length === 0)) {
                    Utils.showToast('No quotes found. This might be due to database configuration.', 'warning');
                }
            }
            
            console.log('🔍 Quotes: Final quotes array:', this.quotes);
            console.log('🔍 Quotes: Number of quotes:', this.quotes.length);
            console.log('🔍 Quotes: Sample quote structure:', this.quotes[0]);
            
            if (this.quotes.length > 0) {
                console.log('🔍 Quotes: First quote details:', {
                    id: this.quotes[0].id,
                    title: this.quotes[0].title,
                    status: this.quotes[0].status,
                    client: this.quotes[0].client,
                    expand: this.quotes[0].expand,
                    hasClientExpand: !!this.quotes[0].expand?.client
                });
            }
            
            this.applyFilters();
            this.renderQuotes();
            
        } catch (error) {
            console.error('🔥 Failed to load quotes:', error);
            console.error('🔥 Error details:', error.message, error.stack);
            
            // Provide more specific error messages
            let errorMessage = 'Failed to load quotes';
            if (error.message.includes('NocoDB')) {
                errorMessage = 'Database connection error (NocoDB). Check environment configuration.';
            } else if (error.message.includes('fetch')) {
                errorMessage = 'Network error while loading quotes. Check server connection.';
            } else if (error.message.includes('401')) {
                errorMessage = 'Authentication error. Please log in again.';
            }
            
            Utils.showToast(errorMessage, 'error');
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
                (quote.title || '').toLowerCase().includes(searchTerm) ||
                String(quote.id ?? quote.Id ?? quote.ID ?? '').toLowerCase().includes(searchTerm) ||
                (quote.expand?.client?.name || '').toLowerCase().includes(searchTerm)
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
        // Get DOM elements with null-checks (badges might not be implemented in HTML)
        const activeFilters = document.getElementById('active-filters');
        const statusBadge = document.getElementById('status-badge');
        const viewedBadge = document.getElementById('viewed-badge');
        const dateBadge = document.getElementById('date-badge');
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        
        let hasActiveFilters = false;
        
        // Status filter badge (only if badge exists)
        if (this.statusFilter) {
            if (statusBadge) {
                statusBadge.style.display = 'inline-flex';
                const statusLabel = document.getElementById('status-label');
                if (statusLabel) {
                    statusLabel.textContent = this.getStatusLabel(this.statusFilter);
                }
            }
            hasActiveFilters = true;
        } else if (statusBadge) {
            statusBadge.style.display = 'none';
        }
        
        // Viewed filter badge (only if badge exists)
        if (this.viewedFilter) {
            if (viewedBadge) {
                viewedBadge.style.display = 'inline-flex';
                const viewedLabel = document.getElementById('viewed-label');
                if (viewedLabel) {
                    const label = this.viewedFilter === 'viewed' ? 'Viewed' : 'Not viewed';
                    viewedLabel.textContent = label;
                }
            }
            hasActiveFilters = true;
        } else if (viewedBadge) {
            viewedBadge.style.display = 'none';
        }
        
        // Date filter badge (only if badge exists)
        if (this.dateFromFilter || this.dateToFilter) {
            if (dateBadge) {
                dateBadge.style.display = 'inline-flex';
                const dateLabel = document.getElementById('date-label');
                if (dateLabel) {
                    let dateLabelText = '';
                    if (this.dateFromFilter && this.dateToFilter) {
                        dateLabelText = `${this.dateFromFilter} - ${this.dateToFilter}`;
                    } else if (this.dateFromFilter) {
                        dateLabelText = `From ${this.dateFromFilter}`;
                    } else {
                        dateLabelText = `To ${this.dateToFilter}`;
                    }
                    dateLabel.textContent = dateLabelText;
                }
            }
            hasActiveFilters = true;
        } else if (dateBadge) {
            dateBadge.style.display = 'none';
        }
        
        // Show/hide clear filters button (if it exists)
        if (clearFiltersBtn) {
            clearFiltersBtn.style.display = hasActiveFilters ? 'block' : 'none';
            clearFiltersBtn.classList.toggle('hidden', !hasActiveFilters);
        }
        
        // Show active filters container (if it exists)
        if (activeFilters) {
            activeFilters.style.display = hasActiveFilters ? 'flex' : 'none';
        }
        
        console.log('🔧 Active filters updated:', { hasActiveFilters, statusFilter: this.statusFilter, viewedFilter: this.viewedFilter, dateFilters: [this.dateFromFilter, this.dateToFilter] });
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
    // RENDERING
    // ========================================
    
    renderQuotes() {
        console.log('🔍 renderQuotes called with filteredQuotes:', this.filteredQuotes.length);
        console.log('🔍 renderQuotes: filteredQuotes sample:', this.filteredQuotes[0]);
        
        const tableBody = document.getElementById('quotes-table-body');
        const emptyState = document.getElementById('empty-state');
        
        console.log('🔍 DOM elements found:', { 
            tableBody: !!tableBody, 
            emptyState: !!emptyState,
            tableBodyId: tableBody?.id,
            emptyStateId: emptyState?.id
        });
        
        if (this.filteredQuotes.length === 0) {
            console.log('🔍 No filtered quotes, showing empty state');
            if (tableBody) tableBody.innerHTML = '';
            if (emptyState) emptyState.style.display = 'block';
            return;
        }
        
        console.log('🔍 Rendering', this.filteredQuotes.length, 'quotes');
        if (emptyState) emptyState.style.display = 'none';
        
        if (tableBody) {
            const html = this.filteredQuotes.map(quote => this.renderQuoteRow(quote)).join('');
            console.log('🔍 Setting table body HTML, length:', html.length);
            console.log('🔍 Table body HTML sample:', html.substring(0, 200) + '...');
            tableBody.innerHTML = html;
        } else {
            console.error('🔥 quotes-table-body element not found!');
        }
    }
    
    renderQuoteRow(quote) {
        try {
            console.log('🔍 Rendering quote row for:', quote);
        const client = quote.expand?.client || {};
        const status = quote.status || 'draft';
        const amount = parseFloat(quote.total_inc_vat) || 0;
            const quoteId = String(quote.id ?? quote.Id ?? quote.ID);
            
            // Safe date formatting
            let formattedDate = 'No date';
            try {
                if (Utils && Utils.formatDate && quote.created) {
                    formattedDate = Utils.formatDate(quote.created, 'short');
                } else if (quote.created) {
                    // Fallback formatting
                    const date = new Date(quote.created);
                    formattedDate = date.toLocaleDateString('en-GB', { 
                        day: '2-digit', 
                        month: '2-digit', 
                        year: 'numeric' 
                    });
                }
            } catch (dateError) {
                console.warn('Date formatting error:', dateError);
                formattedDate = quote.created ? quote.created.split('T')[0] : 'No date';
            }
            
            // Safe currency formatting
            let formattedAmount = '0 NOK';
            try {
                if (Utils && Utils.formatCurrency) {
                    formattedAmount = Utils.formatCurrency(amount);
                } else {
                    // Fallback formatting
                    formattedAmount = amount ? `${amount.toLocaleString()} NOK` : '0 NOK';
                }
            } catch (currencyError) {
                console.warn('Currency formatting error:', currencyError);
                formattedAmount = amount ? `${amount} NOK` : '0 NOK';
            }
            
            const html = `
                <div class="quote-list-row" onclick="quotesPage.editQuote('${quoteId}')" style="cursor: pointer;">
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
                        ${formattedAmount}
                </div>
                <div class="quote-date">
                        ${formattedDate}
                </div>
                <div class="quote-actions" onclick="event.stopPropagation();">
                        <button class="btn-action" onclick="quotesPage.duplicateQuote('${quoteId}')" title="Duplicate Quote">
                        <i class="fas fa-copy"></i>
                    </button>
                        <button class="btn-action danger" onclick="quotesPage.deleteQuote('${quoteId}')" title="Delete Quote">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            </div>
        `;
            console.log('🔍 Generated HTML for quote row:', html);
            return html;
        } catch (error) {
            console.error('🔥 Error rendering quote row:', error, quote);
            return `<div class="quote-list-row"><div>Error rendering quote: ${quote.title || 'Unknown'}</div></div>`;
        }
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
    
    async generateQuoteNumber() {
        try {
            // Get the latest quote number (same logic as QuoteDetailPage)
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
            console.log('🔧 Generated quote number:', quoteNumber, 'from last number:', nextNumber - 1);
            return quoteNumber;
            
        } catch (error) {
            console.error('❌ Error generating quote number:', error);
            // Fallback to timestamp-based number
            const fallbackNumber = `Q${Date.now().toString().slice(-4)}`;
            console.log('🔧 Using fallback quote number:', fallbackNumber);
            return fallbackNumber;
        }
    }
    
    async duplicateQuote(id) {
        let originalQuote = null; // Declare outside try block for catch access
        
        try {
            originalQuote = this.quotes.find(q => String(q.id ?? q.Id ?? q.ID) === String(id));
            if (!originalQuote) {
                Utils.showToast('Quote not found', 'error');
                return;
            }
            
            console.log('🔧 Duplicating quote:', originalQuote.title, 'Status:', originalQuote.status);
            console.log('🔧 Original quote data:', originalQuote);
            
            // Generate a new quote number for the duplicate
            const newQuoteNumber = await this.generateQuoteNumber();
            console.log('🔧 Generated new quote number:', newQuoteNumber);
            
            // Create a clean copy with only the fields we want to duplicate
            // Include all required fields for PocketBase validation
            const quoteCopy = {
                // Required unique fields
                quote_number: newQuoteNumber,
                // Core required data
                title: `${originalQuote.title} (Copy)`,
                // Relations intentionally omitted to avoid NocoDB relation validation errors
                
                // Quote content (with fallbacks)
                project_description: originalQuote.project_description || '',
                terms_conditions: originalQuote.terms_conditions || '',
                line_items: originalQuote.line_items || [],
                
                // Financial data (with fallbacks)
                currency: originalQuote.currency || 'NOK',
                vat_amount: originalQuote.vat_amount || 0,
                total_ex_vat: originalQuote.total_ex_vat || 0,
                total_inc_vat: originalQuote.total_inc_vat || 0,
                
                // Dates (required fields)
                quote_date: new Date().toISOString().split('T')[0],
                expiry_date: originalQuote.expiry_date || null,
                
                // Reset to draft state - clean slate
                status: 'draft',
                archived: false,
                
                // Reset all tracking and email fields (explicit values)
                email_sent: false,
                email_sent_at: '',
                email_opened: false, 
                email_opened_at: '',
                viewed_at: '',
                tracking_token: '',
                last_tracking_token: '',
                user_agent: ''
                
                // Note: Explicitly NOT copying:
                // - id (will be auto-generated)
                // - quote_number (will be auto-generated) 
                // - attachments (empty array for new quote)
                // - created/updated (auto-set by PocketBase)
                // - expand (relation data, not needed for creation)
            };
            
            console.log('🔧 Creating quote copy with cleaned data:', quoteCopy);
            
            const result = await window.apiClient.createRecord('quotes', quoteCopy);
            console.log('✅ Quote duplication successful:', result);
            
            Utils.showToast(`Quote duplicated successfully! Original: "${originalQuote.title}" → Copy: "${quoteCopy.title}"`, 'success');
            
            // Navigate to the new duplicated quote
            const newQuoteId = result.id || result.Id;
            console.log('🔗 Navigating to duplicated quote:', newQuoteId);
            window.location.href = `/quote-detail/?id=${newQuoteId}`;
            
        } catch (error) {
            console.error('❌ Failed to duplicate quote:', error);
            console.error('❌ Error details:', {
                message: error.message,
                stack: error.stack,
                originalQuote: originalQuote?.title || 'Not found',
                originalStatus: originalQuote?.status || 'Unknown',
                originalId: id
            });
            
            // More specific error message
            let errorMessage = 'Failed to duplicate quote';
            if (error.message.includes('500')) {
                errorMessage = 'Server error - please check required fields';
            } else if (error.message.includes('400')) {
                errorMessage = 'Invalid data - please check quote content';
            }
            
            Utils.showToast(errorMessage + ': ' + error.message, 'error');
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
            Utils.showToast('Quote archived successfully', 'success');
            this.loadQuotes();
            
        } catch (error) {
            console.error('Failed to archive quote:', error);
            Utils.showToast('Failed to archive quote', 'error');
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
            this.renderQuotes();
        }, 300);
        
        searchInput.addEventListener('input', (e) => {
            debouncedSearch(e.target.value);
        });
        
        // Status filter
        document.getElementById('status-filter').addEventListener('change', (e) => {
            this.statusFilter = e.target.value;
            this.applyFilters();
            this.renderQuotes();
        });
        
        // Viewed filter
        document.getElementById('viewed-filter').addEventListener('change', (e) => {
            this.viewedFilter = e.target.value;
            this.applyFilters();
            this.renderQuotes();
        });
        
        // Date filters
        document.getElementById('date-from-filter').addEventListener('change', (e) => {
            this.dateFromFilter = e.target.value;
            this.applyFilters();
            this.renderQuotes();
        });
        
        document.getElementById('date-to-filter').addEventListener('change', (e) => {
            this.dateToFilter = e.target.value;
            this.applyFilters();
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
        
        // Clear all filters button (uses existing clear-filters-btn)
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', () => {
                // Clear all filter values
                this.statusFilter = '';
                this.viewedFilter = '';
                this.dateFromFilter = '';
                this.dateToFilter = '';
                
                // Reset form inputs
                const statusFilter = document.getElementById('status-filter');
                const viewedFilter = document.getElementById('viewed-filter');
                const dateFromFilter = document.getElementById('date-from-filter');
                const dateToFilter = document.getElementById('date-to-filter');
                
                if (statusFilter) statusFilter.value = '';
                if (viewedFilter) viewedFilter.value = '';
                if (dateFromFilter) dateFromFilter.value = '';
                if (dateToFilter) dateToFilter.value = '';
                
                // Update display
                this.applyFilters();
                this.renderQuotes();
            });
        }
        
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
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🔍 DOM Content Loaded, waiting for authentication...');
    
    // Wait for authentication to be ready
    if (window.authManager) {
        await window.authManager.checkAuth();
        console.log('🔍 Authentication ready, initializing quotes page...');
    } else {
        console.log('🔍 No auth manager, initializing quotes page...');
    }
    
    window.quotesPage = new QuotesPage();
    await window.quotesPage.init();
}); 