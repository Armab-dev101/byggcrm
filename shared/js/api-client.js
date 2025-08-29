/**
 * API Client for CRM Application
 * Handles all API requests through the backend proxy
 */

class ApiClient {
    constructor() {
        this.baseUrl = window.location.origin;
        this.headers = {
            'Content-Type': 'application/json'
        };
    }

    /**
     * Make API request
     * @param {string} url - The endpoint URL
     * @param {object} options - Request options
     * @returns {Promise} Response data
     */
    async request(url, options = {}) {
        try {
            // Prepare headers
            let requestHeaders = { ...this.headers };
            
            // If body is FormData, don't set Content-Type (let browser set it with boundary)
            if (options.body instanceof FormData) {
                requestHeaders = {}; // Remove all headers for FormData
            }
            
            const response = await fetch(`${this.baseUrl}${url}`, {
                ...options,
                headers: {
                    ...requestHeaders,
                    ...options.headers
                },
                credentials: 'include' // Include cookies for session
            });

            // Handle unauthorized responses
            if (response.status === 401) {
                console.log('🚑 API Client: 401 Unauthorized response for:', url);
                
                // Don't redirect on auth endpoints
                if (!url.includes('/api/auth/')) {
                    console.log('🧹 API Client: Clearing stored auth data due to 401 error');
                    
                    // Clear potentially stale authentication data
                    if (window.authManager) {
                        window.authManager.clearStoredAuth();
                    } else {
                        // Fallback if authManager not available
                        localStorage.removeItem('crm_user');
                        localStorage.removeItem('crm_token');
                    }
                    
                    // Reset auth state
                    if (window.authManager) {
                        window.authManager.user = null;
                        window.authManager.isAuthenticated = false;
                    }
                    
                    console.log('📍 API Client: Redirecting to login page');
                    // Redirect to login if not authenticated
                    window.location.href = '/login';
                    return;
                }
            }

            const data = await response.json();

            if (!response.ok) {
                throw new Error(data.error || `Request failed: ${response.status}`);
            }

            return data;
        } catch (error) {
            console.error('API request failed:', error);
            throw error;
        }
    }

    /**
     * GET request
     */
    async get(url, params = {}) {
        const queryString = new URLSearchParams(params).toString();
        const fullUrl = queryString ? `${url}?${queryString}` : url;
        return this.request(fullUrl, { method: 'GET' });
    }

    /**
     * POST request
     */
    async post(url, data = {}) {
        return this.request(url, {
            method: 'POST',
            body: data instanceof FormData ? data : JSON.stringify(data)
        });
    }

    /**
     * PATCH request
     */
    async patch(url, data = {}) {
        console.log('🔧 API Client PATCH called with URL:', url);
        console.log('🔧 Data type:', data instanceof FormData ? 'FormData' : typeof data);
        
        if (data instanceof FormData) {
            console.log('🔧 FormData entries in API client:');
            for (let [key, value] of data.entries()) {
                console.log(`🔧 API FormData ${key}:`, value instanceof File ? `File: ${value.name} (${value.size} bytes)` : value);
            }
        }
        
        return this.request(url, {
            method: 'PATCH',
            body: data instanceof FormData ? data : JSON.stringify(data)
        });
    }

    /**
     * DELETE request
     */
    async delete(url) {
        return this.request(url, { method: 'DELETE' });
    }

    // Authentication methods
    async login(email, password) {
        return this.post('/api/auth/login', { email, password });
    }

    async register(userData) {
        return this.post('/api/auth/register', userData);
    }

    async logout() {
        return this.post('/api/auth/logout');
    }

    async getCurrentUser() {
        return this.get('/api/auth/me');
    }

    // Collection methods
    async getRecords(collection, params = {}) {
        console.log(`API: Getting records from ${collection} with params:`, params);
        
        // Check if NocoDB is available, otherwise fallback to PocketBase
        if (window.nocodbClient && window.nocodbClient.apiKey) {
            console.log(`API: Using NocoDB for getting ${collection} records`);
            try {
                const result = await window.nocodbClient.getRecords(collection, params);
                console.log(`API: Successfully got ${collection} records from NocoDB:`, result);
                return result;
            } catch (nocodbError) {
                console.error(`API: NocoDB getRecords failed for ${collection}, falling back to PocketBase:`, nocodbError);
                // Fall back to PocketBase
            }
        }
        
        // For admin users accessing companies, use admin endpoint  
        if (collection === 'companies' && this.isAdminUser()) {
            console.log(`API: Using admin endpoint for companies list`);
            return this.get(`/api/admin/companies`, params);
        }
        
        // For admin users accessing clients or quotes with company filter, try admin token
        if ((collection === 'clients' || collection === 'quotes') && this.isAdminUser() && params.filter && params.filter.includes('company=')) {
            console.log(`API: Admin user accessing ${collection} with company filter, using admin-level access`);
            
            // Extract company ID from filter
            const companyMatch = params.filter.match(/company="([^"]+)"/);
            if (companyMatch) {
                const companyId = companyMatch[1];
                
                if (collection === 'clients') {
                    return this.getCompanyClients(companyId, {
                        ...params,
                        filter: params.filter.replace(/&&?\s*company="[^"]+"/, '').replace(/company="[^"]+"(\s*&&)?/, '').trim() || undefined
                    });
                } else if (collection === 'quotes') {
                    return this.getCompanyQuotes(companyId, {
                        ...params,
                        filter: params.filter.replace(/&&?\s*company="[^"]+"/, '').replace(/company="[^"]+"(\s*&&)?/, '').trim() || undefined
                    });
                }
            }
        }
        
        return this.get(`/api/collections/${collection}`, params);
    }

    async getRecord(collection, id, params = {}) {
        console.log(`API: Getting record ${collection}/${id} with params:`, params);
        try {
            // For admin users accessing companies or clients, use admin endpoint
            if (collection === 'companies' && this.isAdminUser()) {
                console.log(`API: Using admin endpoint for company ${id}`);
                const result = await this.get(`/api/admin/companies/${id}`, params);
                console.log(`API: Successfully got admin company ${id}:`, result);
                return result;
            }
            
            if (collection === 'clients' && this.isAdminUser()) {
                console.log(`API: Using admin endpoint for client ${id}`);
                const result = await this.get(`/api/admin/clients/${id}`, params);
                console.log(`API: Successfully got admin client ${id}:`, result);
                return result;
            }
            
            if (collection === 'quotes' && this.isAdminUser()) {
                console.log(`API: Using admin endpoint for quote ${id}`);
                const result = await this.get(`/api/admin/quotes/${id}`, params);
                console.log(`API: Successfully got admin quote ${id}:`, result);
                return result;
            }
            
            const result = await this.get(`/api/collections/${collection}/${id}`, params);
            console.log(`API: Successfully got record ${collection}/${id}:`, result);
            return result;
        } catch (error) {
            console.error(`API: Failed to get record ${collection}/${id}:`, error);
            throw error;
        }
    }

    async createRecord(collection, data) {
        console.log(`API: Creating record in ${collection} with data:`, data);
        
        // Check if NocoDB is available, otherwise fallback to PocketBase
        if (window.nocodbClient && window.nocodbClient.apiKey) {
            console.log(`API: Using NocoDB for creating ${collection}`);
            try {
                const result = await window.nocodbClient.createRecord(collection, data);
                console.log(`API: Successfully created ${collection} in NocoDB:`, result);
                return result;
            } catch (nocodbError) {
                console.error(`API: NocoDB create failed for ${collection}, falling back to PocketBase:`, nocodbError);
                // Fall back to PocketBase
            }
        }
        
        console.log(`API: Using PocketBase for creating ${collection}`);
        return this.post(`/api/collections/${collection}`, data);
    }

    async updateRecord(collection, id, data) {
        console.log(`API: Updating record ${collection}/${id} with data:`, data);
        
        // Check if NocoDB is available, otherwise fallback to PocketBase
        if (window.nocodbClient && window.nocodbClient.apiKey) {
            console.log(`API: Using NocoDB for updating ${collection}/${id}`);
            try {
                const result = await window.nocodbClient.updateRecord(collection, id, data);
                console.log(`API: Successfully updated ${collection}/${id} in NocoDB:`, result);
                return result;
            } catch (nocodbError) {
                console.error(`API: NocoDB update failed for ${collection}/${id}, falling back to PocketBase:`, nocodbError);
                // Fall back to PocketBase
            }
        }
        
        try {
            // For admin users updating clients, use admin endpoint
            if (collection === 'clients' && this.isAdminUser()) {
                console.log(`API: Using admin endpoint for updating client ${id}`);
                const result = await this.patch(`/api/admin/clients/${id}`, data);
                console.log(`API: Successfully updated admin client ${id}:`, result);
                return result;
            }
            
            const result = await this.patch(`/api/collections/${collection}/${id}`, data);
            console.log(`API: Successfully updated record ${collection}/${id}:`, result);
            return result;
        } catch (error) {
            console.error(`API: Failed to update record ${collection}/${id}:`, error);
            throw error;
        }
    }

    async deleteRecord(collection, id) {
        return this.delete(`/api/collections/${collection}/${id}`);
    }

    // Admin methods for company data access
    async getCompanyClients(companyId, params = {}) {
        if (!this.isAdminUser()) {
            throw new Error('Admin access required for company clients');
        }
        return this.get(`/api/admin/companies/${companyId}/clients`, params);
    }

    async getCompanyQuotes(companyId, params = {}) {
        if (!this.isAdminUser()) {
            throw new Error('Admin access required for company quotes');
        }
        return this.get(`/api/admin/companies/${companyId}/quotes`, params);
    }

    // Check if current user is admin
    isAdminUser() {
        const user = window.authManager?.getUser();
        const adminRoles = ['admin', 'superadmin', 'csm'];
        return user && adminRoles.includes(user.user_type);
    }

    // Utility methods
    getFileUrl(collection, recordId, filename) {
        return `${this.baseUrl}/api/files/${collection}/${recordId}/${filename}`;
    }
}

// Create global instance
window.apiClient = new ApiClient(); 