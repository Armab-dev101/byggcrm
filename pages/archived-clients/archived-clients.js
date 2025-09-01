/**
 * Archived Clients Page JavaScript - Based on ClientsPage
 * Shows only archived clients with unarchive functionality
 */

class ArchivedClientsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Data properties (equivalent to Alpine.js reactive data)
        this.clients = [];
        this.filteredClients = [];
        this.search = '';
        this.statusFilter = '';
        this.leadSourceFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        this.statusPickerClientId = null;
        this.sortField = 'created';
        this.sortDirection = 'desc';
        
        this.init();
    }
    
    async init() {
        try {
            // Fetch clients data (silently in background)
            await this.fetchClients();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Apply initial filters and render
            this.applyFilters();
            this.render();
            
        } catch (error) {
            console.error('Failed to initialize archived clients page:', error);
            
            // Initialize with empty data to show the interface
            this.clients = [];
            this.initializeEventListeners();
            this.applyFilters();
            this.render();
            
            // Show error notification but don't break the page
            Utils.showToast('Unable to connect to database. Please check server configuration.', 'error');
        }
    }
    
    // ========================================
    // API METHODS
    // ========================================
    
    async fetchClients() {
        try {
            const response = await window.apiClient.getRecords('clients', {
                filter: 'archived = true',
                sort: '-created',
                expand: 'company',
                perPage: 500
            });
            
            console.log('🔍 Archived Clients: API Response:', response);
            console.log('🔍 Archived Clients: Response items:', response.items);
            console.log('🔍 Archived Clients: Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.clients = response.items;
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.clients = response.list;
            } else if (Array.isArray(response)) {
                // Direct array response
                this.clients = response;
            } else {
                // Fallback
                this.clients = [];
            }
            
            console.log('🔍 Archived Clients: Final clients array:', this.clients);
            console.log('🔍 Archived Clients: Number of clients:', this.clients.length);
        } catch (error) {
            console.error('Failed to fetch archived clients:', error);
            throw error;
        }
    }
    
    async unarchiveClient(clientId) {
        try {
            await window.apiClient.updateRecord('clients', clientId, {
                archived: false
            });
            
            // Remove from local data
            this.clients = this.clients.filter(c => c.id !== clientId);
            
            this.applyFilters();
            this.render();
            
            Utils.showToast('Client unarchived successfully', 'success');
        } catch (error) {
            console.error('Failed to unarchive client:', error);
            Utils.showToast('Failed to unarchive client', 'error');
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
            
            Utils.showToast('Status updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update client status:', error);
            Utils.showToast('Failed to update status', 'error');
        }
    }
    
    toggleStatusPicker(clientId) {
        if (this.statusPickerClientId === clientId) {
            this.statusPickerClientId = null;
        } else {
            this.statusPickerClientId = clientId;
        }
        this.render();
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
    // STATUS PICKER METHODS
    // ========================================
    
    toggleStatusPicker(clientId) {
        if (this.statusPickerClientId === clientId) {
            this.statusPickerClientId = null;
        } else {
            this.statusPickerClientId = clientId;
        }
        this.render(); // Re-render to show/hide the inline status picker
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
        if (!source) return '-';
        const labels = {
            'website': 'Website',
            'facebook': 'Facebook',
            'google_ads': 'Google Ads',
            'referral': 'Referral',
            'word_of_mouth': 'Word of Mouth',
            'cold_call': 'Cold Call',
            'other': 'Other'
        };
        return labels[source] || source || '-';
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
                ? 'No archived clients match your search criteria.'
                : 'No clients have been archived yet.';
        } else {
            container.style.display = 'block';
            emptyState.style.display = 'none';
            
            listBody.innerHTML = this.filteredClients.map(client => `
                <div class="client-item-group">
                    <div class="client-list-row client-grid" onclick="window.archivedClientsPage.openCustomerPage('${client.id}')">
                        <div class="client-col-name">
                            <div class="fs-0-9">${client.name || ''}</div>
                        </div>
                        <div class="client-col-status">
                            <span class="status-badge ${this.getStatusClass(client.status)}" 
                                  onclick="event.stopPropagation(); window.archivedClientsPage.toggleStatusPicker('${client.id}')">${this.getStatusLabel(client.status)}</span>
                        </div>
                        <div class="client-col-source">
                            <div class="fs-0-9 text-gray">${this.getLeadSourceLabel(client.lead_source) || '-'}</div>
                        </div>
                        <div class="client-col-address">
                            <div class="fs-0-9 text-gray">${client.address || '-'}</div>
                        </div>
                        <div class="client-col-email">
                            <div class="fs-0-9 text-gray">${this.formatDate(client.updated || client.created)}</div>
                        </div>
                        <div class="client-col-actions">
                            <button class="btn-icon-small" onclick="event.stopPropagation(); window.archivedClientsPage.unarchiveClient('${client.id}')" title="Unarchive client">
                                <i class="fas fa-undo"></i>
                            </button>
                        </div>
                    </div>
                    ${this.statusPickerClientId === client.id ? this.renderStatusPickerForClient(client) : ''}
                </div>
            `).join('');
        }
    }
    
    renderStatusPickerForClient(client) {
        const statusOptions = [
            { value: 'new_lead', label: 'New Lead' },
            { value: 'inspection_requested', label: 'Inspection Requested' },
            { value: 'inspection_booked', label: 'Inspection Booked' },
            { value: 'quote_sent', label: 'Quote Sent' },
            { value: 'quote_accepted', label: 'Quote Accepted' },
            { value: 'job_completed', label: 'Job Completed' },
            { value: 'no_reply', label: 'No Reply' },
            { value: 'not_interested', label: 'Not Interested' }
        ];
        
        return `
            <div class="client-status-picker">
                <div class="status-picker-container">
                    <div class="status-picker-grid">
                        ${statusOptions.map(option => `
                            <span class="status-badge ${this.getStatusClass(option.value)} ${client.status === option.value ? 'active' : ''}" 
                                  onclick="window.archivedClientsPage.updateClientStatus('${client.id}', '${option.value}')">${option.label}</span>
                        `).join('')}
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
                       onclick="window.archivedClientsPage.removeFilter('status')"></i>
                </span>
            `);
        }
        
        if (this.leadSourceFilter) {
            badges.push(`
                <span class="status-badge" style="background: var(--dark-purple); color: white; font-size: 0.7rem;">
                    <i class="fas fa-bullhorn" style="margin-right: 4px;"></i>
                    ${this.getLeadSourceLabel(this.leadSourceFilter)}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.archivedClientsPage.removeFilter('leadSource')"></i>
                </span>
            `);
        }
        
        if (this.dateFromFilter || this.dateToFilter) {
            badges.push(`
                <span class="status-badge" style="background: var(--text-gray); color: white; font-size: 0.7rem;">
                    <i class="fas fa-calendar" style="margin-right: 4px;"></i>
                    ${this.formatDateRange(this.dateFromFilter, this.dateToFilter)}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.archivedClientsPage.removeFilter('date')"></i>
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
            const totalText = `Showing ${this.filteredClients.length} of ${this.clients.length} archived clients`;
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
        
        // Click outside to close status picker
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.client-status-picker') && !e.target.closest('.status-badge')) {
                if (this.statusPickerClientId) {
                    this.statusPickerClientId = null;
                    this.render();
                }
            }
        });
    }
}

// Create global instance and initialize on DOM load
window.archivedClientsPage = new ArchivedClientsPage(); 