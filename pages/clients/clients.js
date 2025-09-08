/**
 * Clients Page JavaScript - Advanced Implementation
 * Converted from Alpine.js to vanilla JavaScript class
 */

class ClientsPage {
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
        this.companyFilter = '';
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
        
        // Don't auto-init, wait for DOM and auth to be ready
    }
    
    async init() {
        try {
            console.log('🔍 Clients init: Starting initialization...');
            console.log('🔍 Clients init: window.apiClient exists:', !!window.apiClient);
            console.log('🔍 Clients init: window.authManager exists:', !!window.authManager);
            
            // Test API client
            if (window.apiClient) {
                console.log('🔍 Clients init: Testing API client...');
                try {
                    const testResponse = await window.apiClient.get('/api/auth/me');
                    console.log('🔍 Clients init: API client test successful:', testResponse);
                } catch (error) {
                    console.error('🔍 Clients init: API client test failed:', error);
                }
            } else {
                console.error('🔍 Clients init: window.apiClient is not available!');
            }
            
            // Initialize filters
            this.initializeFilters();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Fetch initial data
            await this.fetchClients();
            await this.fetchCompanies();
            this.populateCompanyFilter();
            
            // Apply initial filters and render
            this.applyFilters();
            this.render();
            
            // Force a re-render to ensure display
            setTimeout(() => {
                console.log('🔄 Force re-rendering clients...');
                this.render();
                
                // Add debug info to page
                const debugInfo = document.createElement('div');
                debugInfo.style.cssText = 'position: fixed; top: 10px; right: 10px; background: #333; color: white; padding: 10px; border-radius: 5px; z-index: 9999; font-size: 12px;';
                debugInfo.innerHTML = `
                    <strong>Debug Info:</strong><br>
                    Total Clients: ${this.clients.length}<br>
                    Filtered Clients: ${this.filteredClients.length}<br>
                    Has Filters: ${this.hasActiveFilters}<br>
                    Search: "${this.search || 'none'}"
                `;
                document.body.appendChild(debugInfo);
            }, 100);
            
        } catch (error) {
            console.error('Failed to initialize clients page:', error);
            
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
    
    async fetchClientsForced() {
        try {
            console.log('🔍 fetchClientsForced: Force refreshing clients with cache-busting...');
            
            // Try multiple endpoints to ensure we get the data
            const timestamp = Date.now();
            const endpoints = [
                `/api/collections/clients?_t=${timestamp}`,
                `/api/collections/clients?filter=archived%20!=%20true&_t=${timestamp}`,
                `/api/admin/clients?_t=${timestamp}`
            ];

            for (const endpoint of endpoints) {
                try {
                    console.log('🔍 Trying endpoint:', endpoint);
                    const response = await fetch(endpoint, {
                        method: 'GET',
                        headers: { 
                            'Content-Type': 'application/json',
                            'Cache-Control': 'no-cache, no-store, must-revalidate',
                            'Pragma': 'no-cache'
                        },
                        credentials: 'include'
                    });

                    if (response.ok) {
                        const data = await response.json();
                        console.log('🔍 Force fetch successful with', endpoint, '- got', data.items?.length || 0, 'clients');
                        this.clients = data.items || [];
                        return; // Success - exit early
                    } else {
                        console.log('🔍 Endpoint failed:', endpoint, 'Status:', response.status);
                    }
                } catch (endpointError) {
                    console.error('🔍 Endpoint error:', endpoint, endpointError);
                }
            }

            // If all endpoints failed, fall back to regular fetch
            console.log('🔍 All force fetch attempts failed, falling back to regular fetch');
            await this.fetchClients();
        } catch (error) {
            console.error('🔍 Force fetch error, falling back to regular fetch:', error);
            await this.fetchClients();
        }
    }

    async fetchClients() {
        try {
            console.log('🔍 fetchClients: Starting to fetch clients...');

            // Check admin stats to see if there are clients in the system
            console.log('🔍 Checking admin stats for client count...');
            const adminResponse = await fetch('/api/admin/stats', {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
            });

            if (adminResponse.ok) {
                const adminData = await adminResponse.json();
                console.log('🔍 Admin stats show:', adminData.clients, 'total clients in system');

                if (adminData.clients > 0) {
                    console.log('🔍 There are clients in the system, trying different fetch methods...');

                    // Try fetching companies to get company IDs
                    const companiesResponse = await fetch('/api/admin/companies', {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include'
                    });

                    if (companiesResponse.ok) {
                        const companiesData = await companiesResponse.json();
                        console.log('🔍 Available companies:', companiesData.items);

                        // Try fetching clients with different approaches
                        if (companiesData.items && companiesData.items.length > 0) {
                            const firstCompany = companiesData.items[0];
                            console.log('🔍 Using first company for client fetch:', firstCompany.name);

                            // Use company-specific client fetch
                            const companyClientsResponse = await fetch(`/api/collections/clients?filter=archived%20!=%20true&company=${firstCompany.id}`, {
                                method: 'GET',
                                headers: { 'Content-Type': 'application/json' },
                                credentials: 'include'
                            });

                            if (companyClientsResponse.ok) {
                                const companyClientsData = await companyClientsResponse.json();
                                console.log('🔍 Company-specific clients result:', companyClientsData);

                                if (companyClientsData && companyClientsData.items && companyClientsData.items.length > 0) {
                                    console.log('🔍 Found clients for company, using them');
                                    this.clients = companyClientsData.items;
                                    return;
                                }
                            }
                        }
                    }
                } else {
                    console.log('🔍 No clients found in admin stats - system has no clients yet');
                }
            }

            // Try regular collection endpoint first (should work with updated server filtering)
            console.log('🔍 Using regular collection endpoint for clients...');
            const response = await fetch('/api/collections/clients?filter=archived%20!=%20true', {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
            });

            // If regular endpoint fails or returns no clients, try alternative approaches
            if (!response.ok || (response.ok && (await response.clone().json()).items?.length === 0)) {
                console.log('🔍 Regular endpoint failed or returned no clients, trying alternatives...');

                // Try without archived filter
                const altResponse = await fetch('/api/collections/clients', {
                    method: 'GET',
                    headers: { 'Content-Type': 'application/json' },
                    credentials: 'include'
                });

                if (altResponse.ok) {
                    const altData = await altResponse.json();
                    if (altData.items && altData.items.length > 0) {
                        console.log('🔍 Found clients without archived filter');
                        this.clients = altData.items;
                        return;
                    }
                }

                // If still no clients, continue with the original response handling
                if (!response.ok) {
                    console.log('🔍 All client fetch attempts failed');
                    return; // Exit early, error will be handled below
                }
            }
            const data = await response.json();

            // If no clients found, try admin endpoint to check if there are any clients at all
            if (!data.items || data.items.length === 0) {
                console.log('🔍 No clients found in regular endpoint, checking admin endpoint...');
                try {
                    const adminResponse = await fetch('/api/admin/stats', {
                        method: 'GET',
                        headers: { 'Content-Type': 'application/json' },
                        credentials: 'include'
                    });

                    if (adminResponse.ok) {
                        const adminData = await adminResponse.json();
                        console.log('🔍 Admin stats show:', adminData.clients, 'total clients in system');

                        if (adminData.clients > 0) {
                            console.log('🔍 There are clients in the system but not visible to user - likely company isolation issue');

                            // Try to get companies and then fetch clients for the first company
                            const companiesResponse = await fetch('/api/admin/companies', {
                                method: 'GET',
                                headers: { 'Content-Type': 'application/json' },
                                credentials: 'include'
                            });

                            if (companiesResponse.ok) {
                                const companiesData = await companiesResponse.json();
                                console.log('🔍 Available companies:', companiesData.items);

                                if (companiesData.items && companiesData.items.length > 0) {
                                    const firstCompany = companiesData.items[0];
                                    console.log('🔍 Trying to fetch clients for company:', firstCompany.name);

                                    // Try company-specific client fetch without authentication filter
                                    const companyClientsResponse = await fetch(`/api/collections/clients?filter=company%3D${firstCompany.id}`, {
                                        method: 'GET',
                                        headers: { 'Content-Type': 'application/json' },
                                        credentials: 'include'
                                    });

                                    if (companyClientsResponse.ok) {
                                        const companyClientsData = await companyClientsResponse.json();
                                        console.log('🔍 Company-specific clients result:', companyClientsData);

                                        if (companyClientsData && companyClientsData.items && companyClientsData.items.length > 0) {
                                            console.log('🔍 Found clients for company, using them');
                                            this.clients = companyClientsData.items;
                                            return;
                                        }
                                    }
                                }
                            }
                        }
                    }
                } catch (adminError) {
                    console.log('🔍 Admin endpoint check failed:', adminError.message);
                }
            }

            console.log('🔍 Direct fetch result:', {
                status: response.status,
                totalItems: data.totalItems,
                itemsLength: data.items?.length || 0,
                sampleItem: data.items?.[0]
            });

            // Use the data from direct fetch
            if (data && data.items) {
                this.clients = data.items;
                console.log('🔍 fetchClients: Using direct fetch data, count:', this.clients.length);
            } else {
                console.error('🔍 fetchClients: No items in direct fetch response:', data);
                this.clients = [];
            }
            
            console.log('🔍 Clients: Final clients array:', this.clients);
            console.log('🔍 Clients: Number of clients:', this.clients.length);
            console.log('🔍 Clients: Sample client data:', this.clients[0]);

            // Show debug info in page
            const debugDiv = document.createElement('div');
            debugDiv.style.cssText = 'position: fixed; top: 100px; right: 10px; background: #f0f0f0; color: #000; padding: 10px; border-radius: 5px; z-index: 9999; font-size: 12px; max-width: 300px; max-height: 400px; overflow-y: auto;';
            debugDiv.innerHTML = `
                <strong>Client Debug:</strong><br>
                Total Clients: ${this.clients.length}<br>
                Response Status: ${response.status}<br>
                Has Items: ${!!data.items}<br>
                Items Length: ${data.items?.length || 0}<br>
                Total Items: ${data.totalItems || 'N/A'}<br>
                <br>
                <strong>Client Data:</strong><br>
                ${this.clients.length > 0 ? this.clients.slice(0, 3).map(c => `- ${c.name || 'Unnamed'} (${c.id})`).join('<br>') : 'No clients found'}<br>
                <br>
                <strong>Troubleshooting:</strong><br>
                Check browser console for detailed logs
            `;
            document.body.appendChild(debugDiv);
            
        } catch (error) {
            console.error('Failed to fetch clients:', error);
            this.clients = [];

            // Show error in debug div
            const errorDiv = document.createElement('div');
            errorDiv.style.cssText = 'position: fixed; top: 200px; right: 10px; background: #ffcccc; color: #000; padding: 10px; border-radius: 5px; z-index: 9999; font-size: 12px; max-width: 300px;';
            errorDiv.innerHTML = `
                <strong>❌ Client Fetch Error:</strong><br>
                ${error.message}<br>
                <br>
                <strong>Possible Issues:</strong><br>
                - No companies assigned to user<br>
                - Company isolation blocking data<br>
                - NocoDB connection issues<br>
                - Check browser console for details
            `;
            document.body.appendChild(errorDiv);
        }
    }

    async fetchCompanies() {
        try {
            console.log('🔍 fetchCompanies: Starting to fetch companies...');
            
            // Use the collections endpoint which routes to NocoDB for companies
            const response = await fetch('/api/collections/companies?limit=100', {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include'
            });
            
            if (!response.ok) {
                throw new Error(`Failed to fetch companies: ${response.status}`);
            }
            
            const data = await response.json();
            console.log('🔍 fetchCompanies: Response data:', data);
            
            if (data && data.items) {
                this.companies = data.items;
                console.log('🔍 fetchCompanies: Companies loaded:', this.companies.length);
            } else if (data && data.list) {
                this.companies = data.list;
                console.log('🔍 fetchCompanies: Companies loaded from list:', this.companies.length);
            } else if (Array.isArray(data)) {
                this.companies = data;
                console.log('🔍 fetchCompanies: Companies loaded from array:', this.companies.length);
            } else {
                console.warn('🔍 fetchCompanies: Unexpected companies data format:', data);
                this.companies = [];
            }
            
            console.log('🔍 fetchCompanies: Final companies array:', this.companies);
            
        } catch (error) {
            console.error('Failed to fetch companies:', error);
            this.companies = [];
        }
    }
    
    populateCompanyFilter() {
        const companyFilter = document.getElementById('company-filter');
        if (!companyFilter) return;
        
        // Clear existing options except the first one
        companyFilter.innerHTML = '<option value="">All Companies</option>';
        
        if (this.companies && this.companies.length > 0) {
            this.companies.forEach(company => {
                const option = document.createElement('option');
                option.value = company.id;
                option.textContent = company.name || company.title || `Company ${company.id}`;
                companyFilter.appendChild(option);
            });
        }
    }
    
    async saveNewClient() {
        try {
            // Validate required fields
            if (!this.newClient.name || !this.newClient.email) {
                Utils.showToast('Name and email are required', 'error');
                return;
            }
            
            // Get current user's company
            const user = window.authManager.getUser();
            let companyId = user?.company?.[0];
            
            console.log('🔧 Client creation - user company data:', {
                user_email: user?.email,
                user_type: user?.user_type,
                company_array: user?.company,
                first_company: companyId,
                company_type: typeof companyId
            });
            
            // Handle different company ID formats and missing company assignment
            if (!companyId) {
                // User has no company assigned - offer manual selection
                Utils.showToast('No company assigned. Please contact admin to assign a company.', 'error');
                


                // For testing: show available companies for selection
                this.showAvailableCompanies();
                return;
            }
            
            // If it's a PocketBase string ID, we need to map it to the correct NocoDB numeric ID
            if (typeof companyId === 'string' && companyId.length > 10) {
                console.warn('🔧 User has PocketBase company ID, need to map to NocoDB ID:', companyId);
                
                // Try to get available companies and let user select
                try {
                    const companiesResponse = await fetch('/api/auth/available-companies', {
                        credentials: 'include'
                    });
                    
                    if (companiesResponse.ok) {
                        const companiesData = await companiesResponse.json();
                        console.log('🏢 Available companies for selection:', companiesData.companies);
                        
                        // For now, use the first company as a fallback
                        // TODO: Implement proper company selection UI
                        if (companiesData.companies.length > 0) {
                            companyId = companiesData.companies[0].id.toString();
                            console.log('🔧 Using first available company as fallback:', companyId);
                            
                            Utils.showToast(`Using company: ${companiesData.companies[0].name}`, 'info');
                        } else {
                            Utils.showToast('No companies available', 'error');
                            return;
                        }
                    } else {
                        Utils.showToast('Failed to fetch companies', 'error');
                        return;
                    }
                } catch (error) {
                    console.error('Error fetching companies:', error);
                    Utils.showToast('Error fetching companies', 'error');
                    return;
                }
            }
            
            // Use dedicated backend endpoint (same as quote-detail) for consistent validation/mapping
            const payload = {
                name: this.newClient.name.trim(),
                email: this.newClient.email.trim(),
                phone: (this.newClient.phone || '').trim(),
                address: (this.newClient.address || '').trim(),
                lead_source: this.newClient.lead_source || 'website',
                company_id: companyId
            };
            
            console.log('Saving client with payload:', payload);
            
            const resp = await fetch('/api/clients/create', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify(payload)
            });
            
            if (!resp.ok) {
                const errText = await resp.text();
                throw new Error(errText || 'Failed to create client');
            }
            
            await resp.json();
            
            // Reset form and refresh data
            this.resetNewClientForm();
            this.cancelAdd();
            
            // Force refresh the client list without page reload
            console.log('🔄 Refreshing client list after creation...');
            await this.fetchClientsForced();
            console.log('✅ Client list refreshed, clients count:', this.clients.length);
            
            this.applyFilters();
            console.log('✅ Filters applied, filtered clients count:', this.filteredClients.length);
            
            this.render();
            console.log('✅ Render completed');
            
            Utils.showToast('Client added successfully', 'success');
            
        } catch (error) {
            console.error('Failed to save client:', error);
            
            // Check if it's a company selection error from server
            if (error.message.includes('Multiple companies found')) {
                try {
                    const errorData = JSON.parse(error.message);
                    if (errorData.available_companies) {
                        console.log('🏢 Server provided available companies:', errorData.available_companies);
                        
                        // Show company selection options
                        let message = 'Multiple companies available. Using first one automatically.\n';
                        errorData.available_companies.forEach((company, index) => {
                            message += `${index + 1}. ${company.name} (ID: ${company.id})\n`;
                        });
                        
                        Utils.showToast(message, 'info');
                        
                        // Automatically use the first company and retry
                        const firstCompany = errorData.available_companies[0];
                        if (firstCompany) {
                            console.log('🔧 Auto-selecting first company:', firstCompany.name);
                            
                            // Retry with the first company
                            const retryPayload = {
                                name: this.newClient.name.trim(),
                                email: this.newClient.email.trim(),
                                phone: (this.newClient.phone || '').trim(),
                                address: (this.newClient.address || '').trim(),
                                lead_source: this.newClient.lead_source || 'website',
                                company_id: firstCompany.id.toString()
                            };
                            
                            console.log('🔄 Retrying client creation with company:', retryPayload);
                            
                            try {
                                const retryResponse = await fetch('/api/clients/create', {
                                    method: 'POST',
                                    headers: { 'Content-Type': 'application/json' },
                                    credentials: 'include',
                                    body: JSON.stringify(retryPayload)
                                });
                                
                                if (retryResponse.ok) {
                                    console.log('✅ Client creation succeeded on retry');
                                    
                                    // Reset form and refresh data (same as successful creation)
                                    this.resetNewClientForm();
                                    this.cancelAdd();
                                    
                                    // Force refresh the client list without page reload
                                    console.log('🔄 Refreshing client list after retry creation...');
                                    await this.fetchClientsForced();
                                    console.log('✅ Client list refreshed, clients count:', this.clients.length);
                                    
                                    this.applyFilters();
                                    console.log('✅ Filters applied, filtered clients count:', this.filteredClients.length);
                                    
                                    this.render();
                                    console.log('✅ Render completed after retry');
                                    
                                    Utils.showToast(`Client created successfully for company: ${firstCompany.name}`, 'success');
                                    
                                    return; // Exit successfully
                                } else {
                                    const retryError = await retryResponse.text();
                                    console.error('❌ Retry failed:', retryError);
                                    Utils.showToast('Failed to create client even with company selection', 'error');
                                }
                            } catch (retryError) {
                                console.error('❌ Retry request failed:', retryError);
                                Utils.showToast('Network error during retry', 'error');
                            }
                        }
                    }
                } catch (parseError) {
                    console.error('Error parsing company selection error:', parseError);
                }
            }
            
            Utils.showToast('Failed to add client', 'error');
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
        
        // Company filter
        if (this.companyFilter) {
            filtered = filtered.filter(client => client.company == this.companyFilter);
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
            
            // Handle status fields with custom order
            if (this.sortField === 'status') {
                const statusOrder = [
                    'new_lead',
                    'inspection_requested',
                    'inspection_booked', 
                    'quote_sent',
                    'quote_accepted',
                    'job_completed',
                    'no_reply',
                    'not_interested'
                ];
                
                const aIndex = statusOrder.indexOf(aVal);
                const bIndex = statusOrder.indexOf(bVal);
                
                // If status not found in order, put it at the end
                const aOrder = aIndex === -1 ? statusOrder.length : aIndex;
                const bOrder = bIndex === -1 ? statusOrder.length : bIndex;
                
                let result = aOrder - bOrder;
                return this.sortDirection === 'desc' ? -result : result;
            }
            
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
        console.log('🔍 ApplyFilters: Original clients count:', this.clients.length);
        console.log('🔍 ApplyFilters: Filtered clients count:', this.filteredClients.length);
        console.log('🔍 ApplyFilters: Search term:', this.search);
        console.log('🔍 ApplyFilters: Status filter:', this.statusFilter);
        console.log('🔍 ApplyFilters: Lead source filter:', this.leadSourceFilter);
    }
    
    clearFilters() {
        this.search = '';
        this.statusFilter = '';
        this.leadSourceFilter = '';
        this.companyFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        
        // Reset form inputs
        document.getElementById('search-input').value = '';
        document.getElementById('status-filter').value = '';
        document.getElementById('lead-source-filter').value = '';
        document.getElementById('company-filter').value = '';
        document.getElementById('date-from-filter').value = '';
        document.getElementById('date-to-filter').value = '';
        
        this.applyFilters();
        this.render();
    }
    
    get hasActiveFilters() {
        return !!(this.search || this.statusFilter || this.leadSourceFilter || 
                 this.companyFilter || this.dateFromFilter || this.dateToFilter);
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
    
    getCompanyName(companyId) {
        if (!companyId) return '-';
        
        // If we have companies data, try to find the company name
        if (this.companies && this.companies.length > 0) {
            const company = this.companies.find(c => c.id == companyId);
            if (company) {
                return company.name || company.title || 'Unknown Company';
            }
        }
        
        // Fallback to just showing the ID if no company name found
        return typeof companyId === 'string' && companyId.length > 10 ? 'Company ID' : companyId;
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
        console.log('🎨 Rendering dashboard with', this.clients.length, 'total clients and', this.filteredClients.length, 'filtered clients');
        this.renderClientsList();
        this.renderActiveFilters();
        this.renderResultsSummary();
        this.updateSortIcons();
        console.log('🎨 Render completed');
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
                            <div class="fs-0-9 text-gray">${this.getLeadSourceLabel(client.lead_source)}</div>
                        </div>
                        <div class="client-col-company">
                            <div class="fs-0-9 text-gray">${this.getCompanyName(client.company) || '-'}</div>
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
                                  onclick="window.clientsPage.updateClientStatus('${client.id}', '${option.value}')">${option.label}</span>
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
        
        if (this.companyFilter) {
            const companyName = this.getCompanyName(this.companyFilter);
            badges.push(`
                <span class="status-badge" style="background: var(--green); color: white; font-size: 0.7rem;">
                    <i class="fas fa-building" style="margin-right: 4px;"></i>
                    ${companyName}
                    <i class="fas fa-times" style="margin-left: 4px; cursor: pointer;" 
                       onclick="window.clientsPage.removeFilter('company')"></i>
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
        ['name', 'status', 'lead_source', 'company', 'address', 'created'].forEach(field => {
            const iconId = field === 'lead_source' ? 'sort-source' : field === 'company' ? 'sort-company' : `sort-${field}`;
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
            case 'company':
                this.companyFilter = '';
                document.getElementById('company-filter').value = '';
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
    
    initializeFilters() {
        // Initialize filter properties
        this.search = '';
        this.statusFilter = '';
        this.leadSourceFilter = '';
        this.companyFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        // Note: hasActiveFilters is a computed getter, don't set it directly
    }
    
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
        
        document.getElementById('company-filter').addEventListener('change', (e) => {
            this.companyFilter = e.target.value;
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
        
        // Archive button
        document.getElementById('archive-clients-btn').addEventListener('click', () => {
            window.location.href = '/pages/archived-clients/archived-clients.html';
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
                if (this.statusPickerClientId) {
                    this.statusPickerClientId = null;
                    this.render();
                }
            }
        });

        // Import clients functionality
        this.initializeImportListeners();
    }

    // ========================================
    // IMPORT CLIENTS FUNCTIONALITY
    // ========================================

    initializeImportListeners() {
        // Import button
        document.getElementById('import-clients-btn').addEventListener('click', () => {
            this.openImportModal();
        });

        // Modal controls
        document.getElementById('close-import-modal').addEventListener('click', () => {
            this.closeImportModal();
        });

        document.getElementById('import-cancel-btn').addEventListener('click', () => {
            this.closeImportModal();
        });

        document.getElementById('import-next-btn').addEventListener('click', () => {
            this.nextImportStep();
        });

        document.getElementById('import-back-btn').addEventListener('click', () => {
            this.prevImportStep();
        });

        document.getElementById('import-start-btn').addEventListener('click', () => {
            this.startImport();
        });

        document.getElementById('close-import-success').addEventListener('click', () => {
            this.closeImportModal();
        });

        // File upload areas
        this.setupFileUpload('clients-upload-area', 'clients-file-input', 'clients');
        this.setupFileUpload('comments-upload-area', 'comments-file-input', 'comments');

        // Tab switching
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                this.switchTab(e.target.dataset.tab);
            });
        });

        // Initialize import state
        this.importState = {
            step: 1,
            clientsFile: null,
            commentsFile: null,
            clientsData: [],
            commentsData: [],
            linkedData: [],
            validationErrors: [],
            unlinkedComments: [],
            importResults: {
                clientsSuccess: 0,
                commentsSuccess: 0,
                errors: 0
            }
        };
    }

    openImportModal() {
        document.getElementById('import-clients-modal').style.display = 'flex';
        this.resetImportState();
        this.showImportStep(1);
    }

    closeImportModal() {
        document.getElementById('import-clients-modal').style.display = 'none';
        this.resetImportState();
    }

    resetImportState() {
        this.importState = {
            step: 1,
            clientsFile: null,
            commentsFile: null,
            clientsData: [],
            commentsData: [],
            linkedData: [],
            validationErrors: [],
            unlinkedComments: [],
            importResults: {
                clientsSuccess: 0,
                commentsSuccess: 0,
                errors: 0
            }
        };

        // Reset file inputs
        document.getElementById('clients-file-input').value = '';
        document.getElementById('comments-file-input').value = '';
        
        // Hide file info
        document.getElementById('clients-file-info').style.display = 'none';
        document.getElementById('comments-file-info').style.display = 'none';

        // Reset buttons
        document.getElementById('import-next-btn').disabled = true;
        document.getElementById('import-next-btn').style.display = 'inline-block';
        document.getElementById('import-start-btn').style.display = 'none';
        document.getElementById('import-back-btn').style.display = 'none';
    }

    setupFileUpload(areaId, inputId, type) {
        const area = document.getElementById(areaId);
        const input = document.getElementById(inputId);

        // Click to upload
        area.addEventListener('click', () => {
            input.click();
        });

        // File input change
        input.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                this.handleFileUpload(file, type);
            }
        });

        // Drag and drop
        area.addEventListener('dragover', (e) => {
            e.preventDefault();
            area.classList.add('dragover');
        });

        area.addEventListener('dragleave', () => {
            area.classList.remove('dragover');
        });

        area.addEventListener('drop', (e) => {
            e.preventDefault();
            area.classList.remove('dragover');
            
            const file = e.dataTransfer.files[0];
            if (file && file.name.endsWith('.csv')) {
                this.handleFileUpload(file, type);
            } else {
                alert('Please upload a CSV file.');
            }
        });
    }

    async handleFileUpload(file, type) {
        try {
            const content = await this.readFileContent(file);
            const data = this.parseCSV(content);

            console.log(`📄 Parsed ${type} CSV:`, {
                filename: file.name,
                rows: data.length,
                headers: data.length > 0 ? Object.keys(data[0]) : [],
                firstRow: data[0] || {},
                sample: type === 'comments' ? data.slice(0, 3) : data.slice(0, 2)
            });

            if (type === 'clients') {
                this.importState.clientsFile = file;
                this.importState.clientsData = data;
                this.showFileInfo('clients-file-info', file, data.length, 'success');
            } else {
                this.importState.commentsFile = file;
                this.importState.commentsData = data;
                this.showFileInfo('comments-file-info', file, data.length, 'success');
            }

            // Enable next button if clients file is uploaded
            if (this.importState.clientsFile) {
                document.getElementById('import-next-btn').disabled = false;
            }

        } catch (error) {
            console.error('File upload error:', error);
            this.showFileInfo(`${type}-file-info`, file, 0, 'error', error.message);
        }
    }

    readFileContent(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => resolve(e.target.result);
            reader.onerror = (e) => reject(new Error('Failed to read file'));
            reader.readAsText(file);
        });
    }

    parseCSV(content) {
        // Handle multi-line CSV with quoted content
        const separator = content.includes(';') ? ';' : ',';
        const lines = this.parseCSVContent(content, separator);
        
        if (lines.length < 2) {
            throw new Error('CSV must have at least header and one data row');
        }

        const headers = lines[0];
        const data = [];

        for (let i = 1; i < lines.length; i++) {
            const columns = lines[i];
            
            // Skip empty rows
            if (!columns || columns.every(col => !col.trim())) {
                continue;
            }
            
            // Create row
            const row = {};
            headers.forEach((header, index) => {
                row[header.trim()] = columns[index]?.trim() || '';
            });
            
            // Only add row if it has meaningful data
            const hasClientData = row['name'] || row['Name'] || row['email'] || row['epost'] || row['client_name'];
            const hasCommentData = row['client'] || row['author'] || row['comment'];
            
            if (hasClientData || hasCommentData) {
                data.push(row);
            }
        }

        console.log(`📊 Parsed CSV: ${data.length} rows, Headers:`, headers);
        console.log(`📊 First few rows:`, data.slice(0, 3));
        return data;
    }

    parseCSVContent(content, separator) {
        const lines = [];
        const rows = content.split('\n');
        let currentRow = [];
        let currentCell = '';
        let inQuotes = false;
        
        for (let i = 0; i < rows.length; i++) {
            const line = rows[i];
            
            for (let j = 0; j < line.length; j++) {
                const char = line[j];
                
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === separator && !inQuotes) {
                    currentRow.push(this.cleanCSVCell(currentCell));
                    currentCell = '';
                } else {
                    currentCell += char;
                }
            }
            
            // If we're not in quotes, end the row
            if (!inQuotes) {
                currentRow.push(this.cleanCSVCell(currentCell));
                if (currentRow.some(cell => cell.trim())) {
                    lines.push(currentRow);
                }
                currentRow = [];
                currentCell = '';
            } else {
                // Continue on next line (multi-line cell)
                currentCell += '\n';
            }
        }
        
        // Add final row if exists
        if (currentRow.length > 0 && currentRow.some(cell => cell.trim())) {
            lines.push(currentRow);
        }
        
        return lines;
    }

    cleanCSVCell(cell) {
        if (!cell) return '';
        
        // Remove leading/trailing whitespace
        let cleaned = cell.trim();
        
        // Remove surrounding quotes if they exist
        if (cleaned.startsWith('"') && cleaned.endsWith('"')) {
            cleaned = cleaned.slice(1, -1);
        }
        
        // Handle escaped quotes inside content
        cleaned = cleaned.replace(/""/g, '"');
        
        return cleaned;
    }

    showFileInfo(infoId, file, rowCount, status, error = null) {
        const infoDiv = document.getElementById(infoId);
        infoDiv.className = `file-info ${status}`;
        infoDiv.style.display = 'block';

        if (status === 'success') {
            infoDiv.innerHTML = `
                <i class="fas fa-check-circle" style="color: #22c55e;"></i>
                <strong>${file.name}</strong> - ${rowCount} rows loaded successfully
            `;
        } else {
            infoDiv.innerHTML = `
                <i class="fas fa-exclamation-triangle" style="color: #ef4444;"></i>
                <strong>${file.name}</strong> - Error: ${error}
            `;
        }
    }

    showImportStep(step) {
        // Hide all steps
        for (let i = 1; i <= 4; i++) {
            document.getElementById(`import-step-${i}`).style.display = 'none';
        }

        // Show current step
        document.getElementById(`import-step-${step}`).style.display = 'block';
        this.importState.step = step;

        // Update buttons
        const nextBtn = document.getElementById('import-next-btn');
        const startBtn = document.getElementById('import-start-btn');
        const backBtn = document.getElementById('import-back-btn');

        backBtn.style.display = step > 1 && step < 4 ? 'inline-block' : 'none';

        if (step === 2) {
            nextBtn.style.display = 'none';
            startBtn.style.display = 'inline-block';
            this.showPreview();
        } else if (step >= 3) {
            nextBtn.style.display = 'none';
            startBtn.style.display = 'none';
        } else {
            nextBtn.style.display = 'inline-block';
            startBtn.style.display = 'none';
        }
    }

    nextImportStep() {
        if (this.importState.step < 4) {
            this.showImportStep(this.importState.step + 1);
        }
    }

    prevImportStep() {
        if (this.importState.step > 1) {
            this.showImportStep(this.importState.step - 1);
        }
    }

    showPreview() {
        console.log('📊 Starting preview generation...');
        console.log('   📄 Raw clients data:', this.importState.clientsData.length, 'rows');
        console.log('   💬 Raw comments data:', this.importState.commentsData.length, 'rows');
        
        // Process and link data
        this.processImportData();

        console.log('   🔗 Processed data:', this.importState.linkedData.length, 'clients');
        console.log('   💬 Total comments linked:', this.importState.linkedData.reduce((sum, client) => sum + client.comments.length, 0));

        // Update stats
        document.getElementById('preview-clients-count').textContent = this.importState.clientsData.length;
        document.getElementById('preview-comments-count').textContent = this.importState.commentsData.length;
        document.getElementById('preview-errors-count').textContent = this.importState.validationErrors.length;
        document.getElementById('preview-unlinked-count').textContent = this.importState.unlinkedComments.length;

        // Show clients preview
        this.renderClientsPreview();
        this.renderCommentsPreview();
        this.renderErrorsPreview();
        this.renderUnlinkedCommentsPreview();

        // Set default tab
        this.switchTab('clients');
    }

    processImportData() {
        // Reset validation errors
        this.importState.validationErrors = [];

        // Status mapping - PocketBase gyldige verdier
        const statusMapping = {
            'Ny Interessent': 'new_lead',
            'new_lead': 'new_lead',
            'Ikke svar': 'no_reply', 
            'no_reply': 'no_reply',
            'Bedt om bilder/dokumentasjon/tilstand': 'inspection_requested',
            'Sender info på mail': 'new_lead',
            'Sendt sms til kunde': 'new_lead',
            'Befaring Forespurt': 'inspection_requested',
            'Befaring forespurt': 'inspection_requested',
            'inspection_requested': 'inspection_requested',
            'Befaring booket': 'inspection_booked',
            'Befaring Booket': 'inspection_booked',
            'inspection_booked': 'inspection_booked',
            'Tilbud sendt': 'quote_sent',
            'quote_sent': 'quote_sent',
            'Tilbud akseptert': 'quote_accepted',
            'quote_accepted': 'quote_accepted',
            'Jobb fullført': 'job_completed',
            'job_completed': 'job_completed',
            'Ikke interessert': 'not_interested',
            'Ikke interessant': 'not_interested',  // Variant i CSV
            'not_interested': 'not_interested'
        };

        // Process clients data - kun PocketBase gyldige felter
        this.importState.linkedData = this.importState.clientsData.map((row, index) => {
            const client = {
                // PocketBase felter - mapping til faktiske CSV kolonner
                name: (row['name'] || row['Name'] || '').trim(),
                email: (row['email'] || row['epost'] || row['Epost'] || '').trim(),
                phone: (row['phone'] || row['telefon'] || row['Telefon'] || '').trim(),
                address: (row['address'] || row['adresse'] || row['Adresse'] || '').trim(),
                status: statusMapping[row['status'] || row['Status']] || 'new_lead',
                lead_source: this.mapLeadSource(row['lead_source']),
                archived: false,
                
                // Parse created date from CSV
                csvCreated: this.parseDate(row['Dato for lead'] || row['created'] || row['created_at']),
                
                // Hjelpefelt for import (lagres ikke i PocketBase)  
                mondayId: row['Item ID (auto generated)'] || row['Item ID'] || row['monday_id'] || '',
                originalStatus: row['status'] || row['Status'] || '',
                comments: []
            };

            console.log(`👤 Processing client ${index + 1}: "${client.name}" (from row: "${row['name'] || row['Name']}")`);
            console.log(`   📧 Email: ${client.email}, 📞 Phone: ${client.phone}`);
            console.log(`   📊 Status: ${client.status} (original: ${client.originalStatus})`);

            // Validation
            const errors = this.validateClient(client, index + 1);
            if (errors.length > 0) {
                this.importState.validationErrors.push({
                    client: client.name || `Row ${index + 1}`,
                    errors: errors
                });
            }

            // Link comments - bruk client_name for matching
            if (this.importState.commentsData.length > 0) {
                console.log(`🔍 Looking for comments for client: "${client.name}"`);
                
                const matchingComments = this.importState.commentsData.filter(comment => {
                    const commentClientName = comment['client'] || comment['name'] || comment['client_name'] || comment['Client name'] || comment['Item name'] || '';
                    
                    // First try exact match (case-insensitive)
                    const exactMatch = client.name.toLowerCase().trim() === commentClientName.toLowerCase().trim();
                    
                    if (exactMatch) {
                        console.log(`🔗 ✅ EXACT match found for "${client.name}" = "${commentClientName}"`);
                        return true;
                    }
                    
                    // Fallback to fuzzy matching
                    const fuzzyMatch = this.isNameMatch(client.name, commentClientName);
                    
                    if (fuzzyMatch) {
                        console.log(`🔗 🔍 FUZZY match found for "${client.name}" ≈ "${commentClientName}"`);
                        return true;
                    }
                    
                    return false;
                });

                client.comments = matchingComments.map(comment => ({
                    author: comment['author'] || comment['author_name'] || comment['user'] || comment['User'] || 'Unknown',
                    content: comment['comment'] || comment['comment_text'] || comment['update content'] || comment['Update content'] || comment['comments'] || '',
                    createdAt: this.parseDate(comment['created_at'] || comment['created at'] || comment['Created at']) || new Date().toISOString()
                }));

                if (client.comments.length > 0) {
                    console.log(`💬 ✅ Successfully linked ${client.comments.length} comments to ${client.name}`);
                } else {
                    console.log(`💬 ❌ No comments found for ${client.name}`);
                }
            }

            return client;
        });

        // Track unlinked comments using a much simpler approach
        this.importState.unlinkedComments = [];
        if (this.importState.commentsData.length > 0) {
            // Track which CSV comment indices have been used
            const usedCommentIndices = new Set();
            
            // Mark all comments that were successfully linked
            this.importState.linkedData.forEach(client => {
                if (client.comments && client.comments.length > 0) {
                    client.comments.forEach(linkedComment => {
                        // Find the original CSV comment that matches this linked comment
                        this.importState.commentsData.forEach((csvComment, csvIndex) => {
                            const csvAuthor = csvComment['author'] || csvComment['author_name'] || csvComment['user'] || csvComment['User'] || 'Unknown';
                            const csvContent = csvComment['comment'] || csvComment['comment_text'] || csvComment['update content'] || csvComment['Update content'] || csvComment['comments'] || '';
                            
                            // Check if this CSV comment matches the linked comment
                            if (linkedComment.author === csvAuthor && linkedComment.content === csvContent) {
                                usedCommentIndices.add(csvIndex);
                            }
                        });
                    });
                }
            });

            // Find unlinked comments (those not in usedCommentIndices)
            this.importState.commentsData.forEach((comment, index) => {
                if (!usedCommentIndices.has(index)) {
                    this.importState.unlinkedComments.push({
                        index: index + 1,
                        clientName: comment['client'] || comment['name'] || comment['client_name'] || comment['Client name'] || comment['Item name'] || '',
                        author: comment['author'] || comment['author_name'] || comment['user'] || comment['User'] || 'Unknown',
                        content: comment['comment'] || comment['comment_text'] || comment['update content'] || comment['Update content'] || comment['comments'] || '',
                        createdAt: comment['created_at'] || comment['created at'] || comment['Created at'] || '',
                        raw: comment
                    });
                }
            });
            
            console.log(`🔍 Tracking debug: Found ${usedCommentIndices.size} used comment indices out of ${this.importState.commentsData.length} total`);
        }

        const totalLinkedComments = this.importState.linkedData.reduce((sum, client) => sum + client.comments.length, 0);
        const totalComments = this.importState.commentsData.length;
        const unlinkedComments = this.importState.unlinkedComments.length;
        
        console.log(`📊 Comment linking summary:`);
        console.log(`   👥 Total clients processed: ${this.importState.linkedData.length}`);
        console.log(`   💬 Total comments in CSV: ${totalComments}`);
        console.log(`   🔗 Linked comments: ${totalLinkedComments}`);
        console.log(`   ❌ Unlinked comments: ${unlinkedComments}`);
        console.log(`   🧮 Math check: ${totalLinkedComments} + ${unlinkedComments} = ${totalLinkedComments + unlinkedComments} (should equal ${totalComments})`);
        
        if (totalLinkedComments + unlinkedComments === totalComments) {
            console.log(`✅ Perfect! All comments accounted for.`);
        } else {
            console.warn(`⚠️ Comment count mismatch! Some comments may be duplicated or missing.`);
        }
    }

    validateClient(client, rowNumber) {
        const errors = [];

        // Validate name
        if (!client.name || client.name.trim().length < 2) {
            errors.push('Name is required and must be at least 2 characters');
        }

        // Validate email 
        if (!client.email || client.email.trim().length === 0) {
            errors.push('Email is required');
        } else if (!this.isValidEmail(client.email.trim())) {
            errors.push('Invalid email format');
        }

        // Validate phone (optional but must be valid if provided)
        if (client.phone && client.phone.trim().length > 0 && !this.isValidPhone(client.phone.trim())) {
            errors.push('Invalid phone format');
        }

        // Validate lead_source - PocketBase gyldige verdier
        const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
        if (client.lead_source && !validLeadSources.includes(client.lead_source)) {
            errors.push(`Invalid lead_source. Must be one of: ${validLeadSources.join(', ')}`);
        }

        // Validate status - PocketBase gyldige verdier  
        const validStatuses = ['new_lead', 'inspection_requested', 'inspection_booked', 'quote_sent', 'quote_accepted', 'job_completed', 'no_reply', 'not_interested'];
        if (client.status && !validStatuses.includes(client.status)) {
            errors.push(`Invalid status. Must be one of: ${validStatuses.join(', ')}`);
        }

        return errors;
    }

    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    isNameMatch(clientName, commentClientName) {
        if (!clientName || !commentClientName) {
            console.log(`   ⚠️ Name match failed: missing names - client: "${clientName}", comment: "${commentClientName}"`);
            return false;
        }
        
        // Normalize names - remove extra spaces, convert to lowercase
        const normalize = (name) => name.toLowerCase().trim().replace(/\s+/g, ' ');
        
        const client = normalize(clientName);
        const comment = normalize(commentClientName);
        
        console.log(`   🔍 Name match details: "${client}" vs "${comment}"`);
        
        // 1. Exact match
        if (client === comment) {
            console.log(`   ✅ Exact match found!`);
            return true;
        }
        
        // 2. Check if names contain each other (for cases like "John Doe" vs "John")
        if (client.includes(comment) || comment.includes(client)) return true;
        
        // 3. Check word-by-word match for multi-word names
        const clientWords = client.split(' ').filter(w => w.length > 1);
        const commentWords = comment.split(' ').filter(w => w.length > 1);
        
        if (clientWords.length > 0 && commentWords.length > 0) {
            // Check if at least 2 words match, or if both have only 1 word
            const matchingWords = clientWords.filter(word => 
                commentWords.some(cWord => word === cWord || word.includes(cWord) || cWord.includes(word))
            );
            
            if (matchingWords.length >= Math.min(2, clientWords.length, commentWords.length)) {
                console.log(`   ✅ Word-by-word match found! Matching words: ${matchingWords.join(', ')}`);
                return true;
            }
        }
        
        console.log(`   ❌ No match found`);
        return false;
    }

    isValidPhone(phone) {
        const phoneRegex = /^(\+47)?[0-9]{8}$/;
        const cleanPhone = phone.replace(/\s/g, '');
        return phoneRegex.test(cleanPhone);
    }

    parseDate(dateStr) {
        if (!dateStr) return null;
        
        try {
            // Handle different date formats
            let date;
            
            // Check if it's in format like "10/April/2025  06:49:51 PM"
            if (dateStr.includes('/') && dateStr.includes(' ')) {
                date = new Date(dateStr);
            } 
            // Check if it's in YYYY-MM-DD format 
            else if (dateStr.match(/^\d{4}-\d{2}-\d{2}$/)) {
                date = new Date(dateStr + 'T00:00:00.000Z');
            }
            // Try general parsing
            else {
                date = new Date(dateStr);
            }
            
            // Validate the date
            if (isNaN(date.getTime())) {
                console.warn('📅 Invalid date format:', dateStr);
                return null;
            }
            
            return date.toISOString();
        } catch (error) {
            console.warn('📅 Date parsing error:', dateStr, error);
            return null;
        }
    }

    mapLeadSource(source) {
        if (!source) return 'other';
        
        const sourceMapping = {
            'facbook': 'facebook',  // Fix common typo in CSV
            'facebook': 'facebook',
            'google': 'google_ads',
            'google_ads': 'google_ads', 
            'website': 'website',
            'referral': 'referral',
            'word_of_mouth': 'word_of_mouth',
            'cold_call': 'cold_call',
            'other': 'other'
        };
        
        const lowerSource = source.toLowerCase().trim();
        return sourceMapping[lowerSource] || 'other';
    }

    renderClientsPreview() {
        const header = document.getElementById('clients-preview-header');
        const body = document.getElementById('clients-preview-body');

        header.innerHTML = `
            <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
                <th>Lead Source</th>
                <th>Created Date</th>
                <th>Comments</th>
            </tr>
        `;

        body.innerHTML = this.importState.linkedData.slice(0, 10).map(client => `
            <tr>
                <td>${client.name}</td>
                <td>${client.email}</td>
                <td>${client.phone || '-'}</td>
                <td>${client.status}</td>
                <td>${client.lead_source}</td>
                <td>${client.csvCreated ? new Date(client.csvCreated).toLocaleDateString('no-NO') : 'Auto'}</td>
                <td>${client.comments.length}</td>
            </tr>
        `).join('');

        if (this.importState.linkedData.length > 10) {
            body.innerHTML += `<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">... and ${this.importState.linkedData.length - 10} more</td></tr>`;
        }
    }

    renderCommentsPreview() {
        const header = document.getElementById('comments-preview-header');
        const body = document.getElementById('comments-preview-body');

        const allComments = this.importState.linkedData.flatMap(client => 
            client.comments.map(comment => ({
                ...comment,
                clientName: client.name
            }))
        );

        header.innerHTML = `
            <tr>
                <th>Client</th>
                <th>Author</th>
                <th>Comment</th>
                <th>Date</th>
            </tr>
        `;

        body.innerHTML = allComments.slice(0, 10).map(comment => `
            <tr>
                <td>${comment.clientName}</td>
                <td>${comment.author}</td>
                <td>${comment.content.substring(0, 50)}${comment.content.length > 50 ? '...' : ''}</td>
                <td>${new Date(comment.createdAt).toLocaleDateString()}</td>
            </tr>
        `).join('');

        if (allComments.length > 10) {
            body.innerHTML += `<tr><td colspan="4" style="text-align: center; color: var(--text-secondary);">... and ${allComments.length - 10} more</td></tr>`;
        }
    }

    renderErrorsPreview() {
        const errorsList = document.getElementById('errors-list');

        if (this.importState.validationErrors.length === 0) {
            errorsList.innerHTML = `
                <div style="text-align: center; color: var(--text-secondary); padding: 32px;">
                    <i class="fas fa-check-circle" style="font-size: 2rem; color: #22c55e; margin-bottom: 16px;"></i>
                    <p>No validation errors found!</p>
                </div>
            `;
        } else {
            errorsList.innerHTML = `
                <div class="errors-list">
                    ${this.importState.validationErrors.map(error => `
                        <div class="error-item">
                            <div class="error-client">${error.client}</div>
                            <div class="error-message">${error.errors.join(', ')}</div>
                        </div>
                    `).join('')}
                </div>
            `;
        }
    }

    renderUnlinkedCommentsPreview() {
        const header = document.getElementById('unlinked-preview-header');
        const body = document.getElementById('unlinked-preview-body');

        // Set up table header
        header.innerHTML = `
            <tr>
                <th>Row #</th>
                <th>Intended Client</th>
                <th>Author</th>
                <th>Comment</th>
                <th>Created At</th>
            </tr>
        `;

        if (this.importState.unlinkedComments.length === 0) {
            body.innerHTML = `
                <tr>
                    <td colspan="5" style="text-align: center; color: var(--text-secondary); padding: 32px;">
                        <i class="fas fa-check-circle" style="font-size: 2rem; color: #22c55e; margin-bottom: 16px; display: block;"></i>
                        All comments successfully linked to clients!
                    </td>
                </tr>
            `;
        } else {
            body.innerHTML = this.importState.unlinkedComments.map(comment => `
                <tr>
                    <td class="fs-0-9">${comment.index}</td>
                    <td class="fs-0-9 fw-medium">${comment.clientName || '<span style="color: var(--text-gray);">No client name</span>'}</td>
                    <td class="fs-0-9">${comment.author}</td>
                    <td class="fs-0-9" style="max-width: 300px; overflow: hidden; text-overflow: ellipsis;" title="${comment.content}">${comment.content.length > 100 ? comment.content.substring(0, 100) + '...' : comment.content}</td>
                    <td class="fs-0-9 text-gray">${comment.createdAt || '-'}</td>
                </tr>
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
        this.showImportStep(3);
        
        const progressFill = document.getElementById('import-progress-fill');
        const progressText = document.getElementById('import-progress-text');
        const importLog = document.getElementById('import-log');

        try {
            progressText.textContent = 'Starting import...';
            progressFill.style.width = '10%';
            this.addLogEntry('Starting client import process...', 'info');

            // Get user's company
            const companies = await window.apiClient.getRecords('companies');
            const company = companies.items[0]; // Use first company

            if (!company) {
                throw new Error('No company found. Please create a company first.');
            }

            this.addLogEntry(`Importing to company: ${company.name}`, 'info');
            progressFill.style.width = '20%';

            // Import clients
            let importedClients = 0;
            let importedComments = 0;
            let errors = 0;

            for (let i = 0; i < this.importState.linkedData.length; i++) {
                const client = this.importState.linkedData[i];
                
                try {
                    progressText.textContent = `Importing client ${i + 1}/${this.importState.linkedData.length}...`;
                    progressFill.style.width = `${20 + (60 * i / this.importState.linkedData.length)}%`;

                    // Create client using generic endpoint that supports all PocketBase fields
                    const clientData = {
                        name: client.name,
                        email: client.email,
                        phone: client.phone || '',
                        address: client.address || '',
                        status: client.status || 'new_lead',
                        lead_source: client.lead_source || 'other',
                        company: company.id,
                        archived: false
                    };

                    // Add created date if available from CSV
                    if (client.csvCreated) {
                        clientData.created = client.csvCreated;
                    }

                    console.log(`👤 Creating client ${i + 1}:`, {
                        original: client,
                        toSend: clientData,
                        originalStatus: client.originalStatus,
                        mappedStatus: client.status
                    });

                    // Use generic collections endpoint that supports status and created date
                    const response = await fetch('/api/collections/clients', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify(clientData)
                    });

                    if (!response.ok) {
                        const errorData = await response.text();
                        throw new Error(`Failed to create client: ${response.statusText} - ${errorData}`);
                    }

                    const createdClient = await response.json();
                    importedClients++;
                    this.addLogEntry(`✓ Imported client: ${client.name}`, 'success');

                    // Import comments for this client
                    for (const comment of client.comments) {
                        try {
                            const currentUser = window.auth.getUser();
                            console.log(`💬 Current user for comment creation:`, currentUser);
                            
                            if (!currentUser || !currentUser.id) {
                                throw new Error('No authenticated user found for comment creation');
                            }
                            
                            // Format comment with original author info since PocketBase requires current user as author
                            let formattedComment = comment.content;
                            if (comment.author && comment.createdAt) {
                                const dateStr = new Date(comment.createdAt).toLocaleDateString('no-NO');
                                formattedComment = `[Imported from ${comment.author} on ${dateStr}]\n\n${comment.content}`;
                            } else if (comment.author) {
                                formattedComment = `[Imported from ${comment.author}]\n\n${comment.content}`;
                            }

                            const commentData = {
                                client: createdClient.id,
                                comment: formattedComment,
                                author: currentUser.id  // Current logged in user (required by PocketBase)
                            };

                            console.log(`💬 Creating comment for ${client.name}:`, commentData);
                            console.log(`💬 Comment validation - client: ${commentData.client}, author: ${commentData.author}, comment length: ${commentData.comment.length}`);

                            const createdComment = await window.apiClient.createRecord('client_comments', commentData);
                            console.log(`💬 ✅ Comment created successfully:`, createdComment);
                            importedComments++;
                        } catch (commentError) {
                            console.error(`💬 ❌ Comment creation failed for ${client.name}:`, commentError);
                            this.addLogEntry(`⚠ Failed to import comment for ${client.name}: ${commentError.message}`, 'error');
                            errors++;
                        }
                    }

                } catch (clientError) {
                    this.addLogEntry(`✗ Failed to import client: ${client.name} - ${clientError.message}`, 'error');
                    errors++;
                }
            }

            progressFill.style.width = '100%';
            progressText.textContent = 'Import completed!';

            // Update results
            this.importState.importResults = {
                clientsSuccess: importedClients,
                commentsSuccess: importedComments,
                errors: errors
            };

            this.addLogEntry(`Import completed: ${importedClients} clients, ${importedComments} comments, ${errors} errors`, 'info');
            
            // Show results step
            setTimeout(() => {
                this.showImportResults();
            }, 1000);

        } catch (error) {
            this.addLogEntry(`Import failed: ${error.message}`, 'error');
            progressText.textContent = 'Import failed!';
        }
    }

    addLogEntry(message, type = 'info') {
        const importLog = document.getElementById('import-log');
        const entry = document.createElement('div');
        entry.className = `log-entry ${type}`;
        entry.textContent = `${new Date().toLocaleTimeString()}: ${message}`;
        importLog.appendChild(entry);
        importLog.scrollTop = importLog.scrollHeight;
    }

    showImportResults() {
        this.showImportStep(4);

        // Update result stats
        document.getElementById('results-clients-success').textContent = this.importState.importResults.clientsSuccess;
        document.getElementById('results-comments-success').textContent = this.importState.importResults.commentsSuccess;
        document.getElementById('results-errors').textContent = this.importState.importResults.errors;
    }
    
    async showAvailableCompanies() {
        try {
            const response = await fetch('/api/auth/available-companies', {
                credentials: 'include'
            });
            
            if (response.ok) {
                const data = await response.json();
                console.log('🏢 Available companies:', data.companies);
                
                let message = 'Available companies:\n';
                data.companies.forEach(company => {
                    message += `- ${company.name} (ID: ${company.id})\n`;
                });
                message += '\nPlease ask admin to assign you to a company or use the assign-company API.';
                
                Utils.showToast(message, 'info');
            } else {
                console.error('Failed to fetch available companies');
            }
        } catch (error) {
            console.error('Error fetching companies:', error);
        }
    }
}

// Create global instance and initialize on DOM load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🔍 DOM Content Loaded, waiting for authentication...');
    
    // Wait for authentication to be ready
    if (window.authManager) {
        await window.authManager.checkAuth();
        console.log('🔍 Authentication ready, initializing clients page...');
    } else {
        console.log('🔍 No auth manager, initializing clients page...');
    }
    
    window.clientsPage = new ClientsPage();
    await window.clientsPage.init();
});