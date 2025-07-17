/**
 * Clients Page JavaScript
 */

class ClientsPage {
    constructor() {
        this.clients = [];
        this.filteredClients = [];
        this.currentPage = 1;
        this.itemsPerPage = 10;
        this.currentFilter = 'active';
        this.searchTerm = '';
        this.editingClientId = null;
        
        this.init();
    }
    
    async init() {
        this.showLoading();
        
        try {
            await this.fetchClients();
            this.initializeEventListeners();
            this.applyFilters();
            this.render();
        } catch (error) {
            console.error('Failed to initialize clients page:', error);
            Utils.showNotification('Failed to load clients', 'error');
        }
    }
    
    async fetchClients() {
        try {
            const response = await window.apiClient.getRecords('clients', {
                sort: '-created',
                perPage: 500 // Get all clients for now
            });
            
            this.clients = response.items || [];
        } catch (error) {
            console.error('Failed to fetch clients:', error);
            throw error;
        }
    }
    
    initializeEventListeners() {
        // Search input
        const searchInput = document.getElementById('search-input');
        searchInput.addEventListener('input', Utils.debounce((e) => {
            this.searchTerm = e.target.value.toLowerCase();
            this.applyFilters();
            this.render();
        }, 300));
        
        // Filter buttons
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.currentFilter = e.target.dataset.filter;
                this.currentPage = 1;
                this.applyFilters();
                this.render();
            });
        });
        
        // Form submission
        const form = document.getElementById('client-form');
        form.addEventListener('submit', (e) => this.handleFormSubmit(e));
    }
    
    applyFilters() {
        let filtered = [...this.clients];
        
        // Apply status filter
        if (this.currentFilter === 'active') {
            filtered = filtered.filter(client => !client.archived);
        } else if (this.currentFilter === 'archived') {
            filtered = filtered.filter(client => client.archived);
        }
        
        // Apply search filter
        if (this.searchTerm) {
            filtered = filtered.filter(client => {
                const searchableText = `
                    ${client.name || ''} 
                    ${client.email || ''} 
                    ${client.phone || ''} 
                    ${client.company || ''}
                `.toLowerCase();
                
                return searchableText.includes(this.searchTerm);
            });
        }
        
        this.filteredClients = filtered;
    }
    
    render() {
        const tbody = document.getElementById('clients-tbody');
        const startIndex = (this.currentPage - 1) * this.itemsPerPage;
        const endIndex = startIndex + this.itemsPerPage;
        const pageClients = this.filteredClients.slice(startIndex, endIndex);
        
        if (this.filteredClients.length === 0) {
            this.showEmptyState();
            return;
        }
        
        this.showTable();
        
        // Render clients
        tbody.innerHTML = pageClients.map(client => `
            <tr onclick="window.location.href='../client-detail/client-detail.html?id=${client.id}'">
                <td>
                    <a href="../client-detail/client-detail.html?id=${client.id}" 
                       class="client-name" 
                       onclick="event.stopPropagation()">
                        ${client.name}
                    </a>
                    ${client.archived ? '<span class="status-badge archived">Archived</span>' : ''}
                </td>
                <td class="text-gray">${client.email || '-'}</td>
                <td class="text-gray">${client.phone || '-'}</td>
                <td class="text-gray">${client.company || '-'}</td>
                <td class="text-gray">${Utils.formatDate(client.created)}</td>
                <td onclick="event.stopPropagation()">
                    <div class="action-buttons">
                        <button class="action-btn" onclick="window.clientsPage.editClient('${client.id}')">
                            <i class="fas fa-edit"></i> Edit
                        </button>
                        <button class="action-btn delete" onclick="window.clientsPage.archiveClient('${client.id}')">
                            <i class="fas fa-archive"></i> ${client.archived ? 'Unarchive' : 'Archive'}
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');
        
        // Update pagination
        this.updatePagination();
    }
    
    updatePagination() {
        const totalPages = Math.ceil(this.filteredClients.length / this.itemsPerPage);
        const pageInfo = document.getElementById('page-info');
        const prevBtn = document.getElementById('prev-page');
        const nextBtn = document.getElementById('next-page');
        const pagination = document.getElementById('pagination');
        
        if (totalPages <= 1) {
            pagination.style.display = 'none';
            return;
        }
        
        pagination.style.display = 'flex';
        pageInfo.textContent = `Page ${this.currentPage} of ${totalPages}`;
        prevBtn.disabled = this.currentPage === 1;
        nextBtn.disabled = this.currentPage === totalPages;
    }
    
    previousPage() {
        if (this.currentPage > 1) {
            this.currentPage--;
            this.render();
        }
    }
    
    nextPage() {
        const totalPages = Math.ceil(this.filteredClients.length / this.itemsPerPage);
        if (this.currentPage < totalPages) {
            this.currentPage++;
            this.render();
        }
    }
    
    showAddClientModal() {
        this.editingClientId = null;
        document.getElementById('modal-title').textContent = 'Add New Client';
        document.getElementById('submit-text').textContent = 'Add Client';
        document.getElementById('client-form').reset();
        document.getElementById('client-modal').style.display = 'flex';
    }
    
    async editClient(clientId) {
        const client = this.clients.find(c => c.id === clientId);
        if (!client) return;
        
        this.editingClientId = clientId;
        document.getElementById('modal-title').textContent = 'Edit Client';
        document.getElementById('submit-text').textContent = 'Update Client';
        
        // Populate form
        document.getElementById('client-name').value = client.name || '';
        document.getElementById('client-email').value = client.email || '';
        document.getElementById('client-phone').value = client.phone || '';
        document.getElementById('client-company').value = client.company || '';
        document.getElementById('client-address').value = client.address || '';
        document.getElementById('client-notes').value = client.notes || '';
        
        document.getElementById('client-modal').style.display = 'flex';
    }
    
    hideModal() {
        document.getElementById('client-modal').style.display = 'none';
        document.getElementById('client-form').reset();
        this.editingClientId = null;
    }
    
    async handleFormSubmit(e) {
        e.preventDefault();
        
        const formData = new FormData(e.target);
        const clientData = {
            name: formData.get('name'),
            email: formData.get('email') || '',
            phone: formData.get('phone') || '',
            company: formData.get('company') || '',
            address: formData.get('address') || '',
            notes: formData.get('notes') || ''
        };
        
        this.setFormLoading(true);
        
        try {
            if (this.editingClientId) {
                // Update existing client
                await window.apiClient.updateRecord('clients', this.editingClientId, clientData);
                Utils.showNotification('Client updated successfully', 'success');
            } else {
                // Create new client
                await window.apiClient.createRecord('clients', clientData);
                Utils.showNotification('Client added successfully', 'success');
            }
            
            this.hideModal();
            await this.fetchClients();
            this.applyFilters();
            this.render();
        } catch (error) {
            console.error('Failed to save client:', error);
            Utils.showNotification('Failed to save client', 'error');
        } finally {
            this.setFormLoading(false);
        }
    }
    
    async archiveClient(clientId) {
        const client = this.clients.find(c => c.id === clientId);
        if (!client) return;
        
        const action = client.archived ? 'unarchive' : 'archive';
        if (!confirm(`Are you sure you want to ${action} this client?`)) return;
        
        try {
            await window.apiClient.updateRecord('clients', clientId, {
                archived: !client.archived
            });
            
            Utils.showNotification(`Client ${action}d successfully`, 'success');
            await this.fetchClients();
            this.applyFilters();
            this.render();
        } catch (error) {
            console.error(`Failed to ${action} client:`, error);
            Utils.showNotification(`Failed to ${action} client`, 'error');
        }
    }
    
    setFormLoading(loading) {
        const submitBtn = document.querySelector('#client-form button[type="submit"]');
        const submitText = document.getElementById('submit-text');
        const submitLoading = document.getElementById('submit-loading');
        
        submitBtn.disabled = loading;
        submitText.style.display = loading ? 'none' : 'inline';
        submitLoading.style.display = loading ? 'inline' : 'none';
    }
    
    showLoading() {
        document.getElementById('loading-state').style.display = 'block';
        document.getElementById('clients-table-container').style.display = 'none';
        document.getElementById('empty-state').style.display = 'none';
    }
    
    showTable() {
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('clients-table-container').style.display = 'block';
        document.getElementById('empty-state').style.display = 'none';
    }
    
    showEmptyState() {
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('clients-table-container').style.display = 'none';
        document.getElementById('empty-state').style.display = 'block';
        document.getElementById('pagination').style.display = 'none';
    }
}

// Initialize clients page on load
document.addEventListener('DOMContentLoaded', () => {
    window.clientsPage = new ClientsPage();
}); 