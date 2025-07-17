/**
 * Clients Page JavaScript - Advanced Implementation
 * Converted from Alpine.js to vanilla JavaScript class
 */

class ClientsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('main-content');
        this.errorMessage = document.getElementById('error-message');
        
        // Data properties (equivalent to Alpine.js reactive data)
        this.clients = [];
        this.filteredClients = [];
        this.search = '';
        this.statusFilter = '';
        this.leadSourceFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        this.isAdding = false;
        this.statusPickerClientId = null;
        this.sortField = 'created';
        this.sortDirection = 'desc';
        
        // New client form data
        this.newClient = {
            name: '',
            email: '',
            phone: '',
            address: '',
            status: 'new_lead',
            lead_source: ''
        };
        
        this.init();
    }
    
    async init() {
        try {
            this.showLoading();
            
            // Fetch clients data
            await this.fetchClients();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Apply initial filters and render
            this.applyFilters();
            this.render();
            
            this.showContent();
        } catch (error) {
            console.error('Failed to initialize clients page:', error);
            
            // Initialize with empty data to show the interface
            this.clients = [];
            this.initializeEventListeners();
            this.applyFilters();
            this.render();
            
            this.showContent();
            
            // Show error notification but don't break the page
            Utils.showNotification('Unable to connect to database. Please check server configuration.', 'error');
        }
    }
    
    // ========================================
    // API METHODS
    // ========================================
    
    async fetchClients() {
        try {
            const response = await window.apiClient.getRecords('clients', {
                sort: '-created',
                expand: 'company',
                perPage: 500
            });
            
            this.clients = response.items || [];
        } catch (error) {
            console.error('Failed to fetch clients:', error);
            throw error;
        }
    }
    
    async saveNewClient() {
        try {
            // Validate required fields
            if (!this.newClient.name || !this.newClient.email) {
                Utils.showNotification('Name and email are required', 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            const companyId = user?.company?.[0];
            
            if (!companyId) {
                Utils.showNotification('User company not found', 'error');
                return;
            }
            
            const clientData = {
                ...this.newClient,
                company: companyId
            };
            
            // Debug logging to check if lead_source is included
            console.log('Saving client with data:', clientData);
            
            await window.apiClient.createRecord('clients', clientData);
            
            // Reset form and refresh data
            this.resetNewClientForm();
            this.cancelAdd();
            await this.fetchClients();
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Client added successfully', 'success');
        } catch (error) {
            console.error('Failed to save client:', error);
            Utils.showNotification('Failed to add client', 'error');
        }
    }
    
    async updateClientStatus(clientId, newStatus) {
        try {
            await window.apiClient.updateRecord('clients', clientId, {
                status: newStatus
            });
            
            // Update local data
            const client = this.clients.find(c => c.id === clientId);
            if (client) {
                client.status = newStatus;
            }
            
            this.statusPickerClientId = null;
            this.applyFilters();
            this.render();
            
            Utils.showNotification('Status updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update client status:', error);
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
        let filtered = [...this.clients];
        
        // Search filter
        if (this.search) {
            const searchTerm = this.search.toLowerCase();
            filtered = filtered.filter(client => 
                client.name?.toLowerCase().includes(searchTerm) ||
                client.email?.toLowerCase().includes(searchTerm) ||
                client.phone?.toLowerCase().includes(searchTerm) ||
                client.address?.toLowerCase().includes(searchTerm)
            );
        }
        
        // Status filter
        if (this.statusFilter) {
            filtered = filtered.filter(client => client.status === this.statusFilter);
        }
        
        // Lead source filter
        if (this.leadSourceFilter) {
            filtered = filtered.filter(client => client.lead_source === this.leadSourceFilter);
        }
        
        // Date range filter
        if (this.dateFromFilter || this.dateToFilter) {
            filtered = filtered.filter(client => {
                const clientDate = new Date(client.created);
                const fromDate = this.dateFromFilter ? new Date(this.dateFromFilter) : null;
                const toDate = this.dateToFilter ? new Date(this.dateToFilter + 'T23:59:59') : null;
                
                if (fromDate && clientDate < fromDate) return false;
                if (toDate && clientDate > toDate) return false;
                return true;
            });
        }
        
        // Apply sorting
        filtered.sort((a, b) => {
            let aVal = a[this.sortField];
            let bVal = b[this.sortField];
            
            // Handle date fields
            if (this.sortField === 'created') {
                aVal = new Date(aVal);
                bVal = new Date(bVal);
            }
            
            // Handle string fields
            if (typeof aVal === 'string') {
                aVal = aVal.toLowerCase();
                bVal = bVal.toLowerCase();
            }
            
            let result = 0;
            if (aVal < bVal) result = -1;
            if (aVal > bVal) result = 1;
            
            return this.sortDirection === 'desc' ? -result : result;
        });
        
        this.filteredClients = filtered;
    }
    
    clearFilters() {
        this.search = '';
        this.statusFilter = '';
        this.leadSourceFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        
        // Update form inputs
        document.getElementById('search-input').value = '';
        document.getElementById('status-filter').value = '';
        document.getElementById('lead-source-filter').value = '';
        document.getElementById('date-from-filter').value = '';
        document.getElementById('date-to-filter').value = '';
        
        this.applyFilters();
        this.render();
    }
    
    get hasActiveFilters() {
        return !!(this.search || this.statusFilter || this.leadSourceFilter || 
                 this.dateFromFilter || this.dateToFilter);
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
        if (this.sortField !== field) return 'fa-sort';
        return this.sortDirection === 'asc' ? 'fa-sort-up' : 'fa-sort-down';
    }
    
    // ========================================
    // FORM METHODS
    // ========================================
    
    toggleAddForm() {
        this.isAdding = !this.isAdding;
        const form = document.getElementById('add-client-form');
        form.style.display = this.isAdding ? 'block' : 'none';
        
        if (this.isAdding) {
            document.getElementById('new-client-name').focus();
        }
    }
    
    cancelAdd() {
        this.isAdding = false;
        document.getElementById('add-client-form').style.display = 'none';
        this.resetNewClientForm();
    }
    
    resetNewClientForm() {
        this.newClient = {
            name: '',
            email: '',
            phone: '',
            address: '',
            status: 'new_lead',
            lead_source: ''
        };
        
        // Reset form inputs
        document.getElementById('new-client-name').value = '';
        document.getElementById('new-client-email').value = '';
        document.getElementById('new-client-phone').value = '';
        document.getElementById('new-client-address').value = '';
        document.getElementById('new-client-status').value = 'new_lead';
        document.getElementById('new-client-lead-source').value = '';
    }
    
    // ========================================
    // STATUS PICKER METHODS
    // ========================================
    
    toggleStatusPicker(clientId) {
        this.statusPickerClientId = this.statusPickerClientId === clientId ? null : clientId;
        this.renderStatusPicker();
    }
    
    renderStatusPicker() {
        const picker = document.getElementById('status-picker');
        picker.style.display = this.statusPickerClientId ? 'block' : 'none';
        
        if (this.statusPickerClientId) {
            const client = this.clients.find(c => c.id === this.statusPickerClientId);
            if (client) {
                // Update active status in picker
                const badges = picker.querySelectorAll('.status-badge');
                badges.forEach(badge => {
                    const status = badge.getAttribute('data-status');
                    badge.classList.toggle('active', status === client.status);
                });
            }
        }
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    getStatusLabel(status) {
        const labels = {
            'new_lead': 'New Lead',
            'inspection_requested': 'Inspection Requested',
            'inspection_booked': 'Inspection Booked',
            'quote_sent': 'Quote Sent',
            'quote_accepted': 'Quote Accepted',
            'job_completed': 'Job Completed',
            'no_reply': 'No Reply',
            'not_interested': 'Not Interested'
        };
        return labels[status] || status;
    }
    
    getLeadSourceLabel(source) {
        const labels = {
            'website': 'Website',
            'facebook': 'Facebook',
            'google_ads': 'Google Ads',
            'referral': 'Referral',
            'word_of_mouth': 'Word of Mouth',
            'cold_call': 'Cold Call',
            'other': 'Other'
        };
        return labels[source] || source;
    }
    
    getStatusClass(status) {
        return `status-${status.replace('_', '-')}`;
    }
    
    formatDate(dateString) {
        if (!dateString) return '-';
        const date = new Date(dateString);
        return date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'short',
            day: 'numeric'
        });
    }
    
    formatDateRange(from, to) {
        if (!from && !to) return '';
        if (from && !to) return `From ${this.formatDate(from)}`;
        if (!from && to) return `Until ${this.formatDate(to)}`;
        return `${this.formatDate(from)} - ${this.formatDate(to)}`;
    }
    
    openCustomerPage(clientId) {
        window.location.href = `/client-detail?id=${clientId}`;
    }
    
    // ========================================
    // RENDER METHODS
    // ========================================
    
    render() {
        this.renderClientsList();
        this.renderActiveFilters();
        this.renderResultsSummary();
        this.updateSortIcons();
    }
    
    renderClientsList() {
        const container = document.getElementById('client-list-container');
        const emptyState = document.getElementById('empty-state');
        const listBody = document.getElementById('client-list-body');
        
        if (this.filteredClients.length === 0) {
            container.style.display = 'none';
            emptyState.style.display = 'block';
            
            const emptyMessage = document.getElementById('empty-message');
            emptyMessage.textContent = this.search || this.hasActiveFilters 
                ? 'No clients match your search criteria.'
                : 'Get started by adding your first client.';
            } else {
            container.style.display = 'block';
            emptyState.style.display = 'none';
            
            listBody.innerHTML = this.filteredClients.map(client => `
                <div class="client-item-group">
                    <div class="client-list-row client-grid" onclick="window.clientsPage.openCustomerPage('${client.id}')">
                        <div class="client-col-name">
                            <div class="fs-0-9">${client.name || ''}</div>
                        </div>
                        <div class="client-col-status">
                            <span class="status-badge ${this.getStatusClass(client.status)}" 
                                  onclick="event.stopPropagation(); window.clientsPage.toggleStatusPicker('${client.id}')">${this.getStatusLabel(client.status)}</span>
                        </div>
                        <div class="client-col-source">
                            <div class="fs-0-9 text-gray">${this.getLeadSourceLabel(client.lead_source) || '-'}</div>
                        </div>
                        <div class="client-col-address">
                            <div class="fs-0-9 text-gray">${client.address || '-'}</div>
                        </div>
                        <div class="client-col-email">
                            <div class="fs-0-9 text-gray">${this.formatDate(client.created)}</div>
                        </div>
                    </div>
                    ${this.statusPickerClientId === client.id ? this.renderStatusPickerForClient(client) : ''}
                </div>
            `).join('');
        }
    }
    
    renderStatusPickerForClient(client) {
        return `
            <div class="client-status-picker">
                <div class="status-picker-container">
                    <div class="status-picker-grid">
                        <div class="status-badge status-new-lead ${client.status === 'new_lead' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'new_lead')">New Lead</div>
                        <div class="status-badge status-inspection-requested ${client.status === 'inspection_requested' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'inspection_requested')">Inspection Requested</div>
                        <div class="status-badge status-inspection-booked ${client.status === 'inspection_booked' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'inspection_booked')">Inspection Booked</div>
                        <div class="status-badge status-quote-sent ${client.status === 'quote_sent' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'quote_sent')">Quote Sent</div>
                        <div class="status-badge status-quote-accepted ${client.status === 'quote_accepted' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'quote_accepted')">Quote Accepted</div>
                        <div class="status-badge status-job-completed ${client.status === 'job_completed' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'job_completed')">Job Completed</div>
                        <div class="status-badge status-no-reply ${client.status === 'no_reply' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'no_reply')">No Reply</div>
                        <div class="status-badge status-not-interested ${client.status === 'not_interested' ? 'active' : ''}" 
                             onclick="window.clientsPage.updateClientStatus('${client.id}', 'not_interested')">Not Interested</div>
                    </div>
                </div>
            </div>
        `;
    }
    
    renderActiveFilters() {
        const container = document.getElementById('active-filters');
        const clearBtn = document.getElementById('clear-filters-btn');
        
        let badges = [];
        
        if (this.statusFilter) {
            badges.push(`
                <span class="status-badge" style="background: var(--light-purple); color: white; font-size: 0.7rem;">
                    <i class="fas fa-flag" style="margin-right: 4px;"></i>
                    ${this.getStatusLabel(this.statusFilter)}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.clientsPage.removeFilter('status')"></i>
                </span>
            `);
        }
        
        if (this.leadSourceFilter) {
            badges.push(`
                <span class="status-badge" style="background: var(--dark-purple); color: white; font-size: 0.7rem;">
                    <i class="fas fa-bullhorn" style="margin-right: 4px;"></i>
                    ${this.getLeadSourceLabel(this.leadSourceFilter)}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.clientsPage.removeFilter('leadSource')"></i>
                </span>
            `);
        }
        
        if (this.dateFromFilter || this.dateToFilter) {
            badges.push(`
                <span class="status-badge" style="background: var(--text-gray); color: white; font-size: 0.7rem;">
                    <i class="fas fa-calendar" style="margin-right: 4px;"></i>
                    ${this.formatDateRange(this.dateFromFilter, this.dateToFilter)}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.clientsPage.removeFilter('date')"></i>
                </span>
            `);
        }
        
        container.innerHTML = badges.join('');
        clearBtn.style.display = this.hasActiveFilters ? 'block' : 'none';
    }
    
    renderResultsSummary() {
        const summary = document.getElementById('results-summary');
        const resultsText = document.getElementById('results-text');
        
        if (this.filteredClients.length > 0) {
            summary.style.display = 'block';
            const totalText = `Showing ${this.filteredClients.length} of ${this.clients.length} clients`;
            const filterText = this.hasActiveFilters ? ' with active filters' : '';
            resultsText.textContent = totalText + filterText;
        } else {
            summary.style.display = 'none';
        }
    }
    
    updateSortIcons() {
        // Update all sort icons
        ['name', 'status', 'lead_source', 'address', 'created'].forEach(field => {
            const iconId = field === 'lead_source' ? 'sort-source' : `sort-${field}`;
            const icon = document.getElementById(iconId);
            if (icon) {
                icon.className = `fas ${this.getSortIcon(field)}`;
            }
        });
    }
    
    removeFilter(type) {
        switch (type) {
            case 'status':
                this.statusFilter = '';
                document.getElementById('status-filter').value = '';
                break;
            case 'leadSource':
                this.leadSourceFilter = '';
                document.getElementById('lead-source-filter').value = '';
                break;
            case 'date':
                this.dateFromFilter = '';
                this.dateToFilter = '';
                document.getElementById('date-from-filter').value = '';
                document.getElementById('date-to-filter').value = '';
                break;
        }
        
        this.applyFilters();
        this.render();
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Search input
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('input', Utils.debounce((e) => {
            this.search = e.target.value.toLowerCase();
            this.applyFilters();
            this.render();
        }, 300));
        
        // Filter selects
        document.getElementById('status-filter').addEventListener('change', (e) => {
            this.statusFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('lead-source-filter').addEventListener('change', (e) => {
            this.leadSourceFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        // Date filters
        document.getElementById('date-from-filter').addEventListener('change', (e) => {
            this.dateFromFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        document.getElementById('date-to-filter').addEventListener('change', (e) => {
            this.dateToFilter = e.target.value;
            this.applyFilters();
            this.render();
        });
        
        // Clear filters button
        document.getElementById('clear-filters-btn').addEventListener('click', () => {
            this.clearFilters();
        });
        
        // Sort headers
        document.querySelectorAll('[data-sort]').forEach(header => {
            header.addEventListener('click', () => {
                this.sortBy(header.getAttribute('data-sort'));
            });
        });
        
        // Add client buttons
        document.getElementById('new-client-btn').addEventListener('click', () => {
            this.toggleAddForm();
        });
        
        document.getElementById('add-first-client-btn').addEventListener('click', () => {
            this.toggleAddForm();
        });
        
        // Form buttons
        document.getElementById('cancel-add-btn').addEventListener('click', () => {
            this.cancelAdd();
        });
        
        document.getElementById('save-client-btn').addEventListener('click', () => {
            this.saveNewClient();
        });
        
        // Form inputs
        document.getElementById('new-client-name').addEventListener('input', (e) => {
            this.newClient.name = e.target.value;
        });
        
        document.getElementById('new-client-email').addEventListener('input', (e) => {
            this.newClient.email = e.target.value;
        });
        
        document.getElementById('new-client-phone').addEventListener('input', (e) => {
            this.newClient.phone = e.target.value;
        });
        
        document.getElementById('new-client-address').addEventListener('input', (e) => {
            this.newClient.address = e.target.value;
        });
        
        document.getElementById('new-client-status').addEventListener('change', (e) => {
            this.newClient.status = e.target.value;
        });
        
        document.getElementById('new-client-lead-source').addEventListener('change', (e) => {
            this.newClient.lead_source = e.target.value;
        });
        
        // Click outside to close status picker
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.client-status-picker') && !e.target.closest('.status-badge')) {
                this.statusPickerClientId = null;
                this.renderStatusPicker();
            }
        });
    }
}

// Create global instance and initialize on DOM load
    window.clientsPage = new ClientsPage();