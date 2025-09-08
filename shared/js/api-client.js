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
        const maxRetries = 3;
        let lastError = null;
        const method = options.method || 'GET';
        
        for (let attempt = 1; attempt <= maxRetries; attempt++) {
            try {
                // Prepare headers
                let requestHeaders = { ...this.headers };
                
                // Add Authorization header if token is available and valid
                const storedToken = localStorage.getItem('crm_token');
                const sessionToken = sessionStorage.getItem('crm_session_token');
                const rememberLogin = localStorage.getItem('crm_remember') === 'true';
                
                let tokenToUse = null;
                
                // Priority: session token for current session, then remembered token
                if (sessionToken) {
                    tokenToUse = sessionToken;
                    console.log('🔑 API Client: Using session token');
                } else if (storedToken && rememberLogin) {
                    tokenToUse = storedToken;
                    console.log('🔑 API Client: Using remembered token');
                } else if (storedToken && !rememberLogin) {
                    // Clear stale token if remember is not enabled
                    localStorage.removeItem('crm_token');
                    console.log('🧹 API Client: Cleared stale token (remember login disabled)');
                }
                
                if (tokenToUse) {
                    requestHeaders['Authorization'] = `Bearer ${tokenToUse}`;
                }
                
                // If body is FormData, don't set Content-Type (let browser set it with boundary)
                if (options.body instanceof FormData) {
                    requestHeaders = {}; // Remove all headers for FormData
                    // But keep Authorization header for FormData requests
                    if (tokenToUse) {
                        requestHeaders['Authorization'] = `Bearer ${tokenToUse}`;
                    }
                }
                
                // Add timeout to prevent hanging requests
                const controller = new AbortController();
                const timeoutId = setTimeout(() => controller.abort(), 60000); // 60 second timeout
                
                const response = await fetch(`${this.baseUrl}${url}`, {
                    ...options,
                    headers: {
                        ...requestHeaders,
                        ...options.headers
                    },
                    credentials: 'include', // Include cookies for session
                    signal: controller.signal
                });
                
                clearTimeout(timeoutId);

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
                        // Prevent redirect loops - only redirect if not already on login page
                        if (window.location.pathname !== '/login') {
                            window.location.href = '/login';
                        }
                        return;
                    }
                }

                // Handle server errors with retry logic
                if (response.status >= 500 && attempt < maxRetries) {
                    console.log(`🔄 API Client: Server error ${response.status}, retrying attempt ${attempt}/${maxRetries}`);
                    await new Promise(resolve => setTimeout(resolve, 1000 * attempt)); // Exponential backoff
                    continue;
                }

                const data = await response.json();

                if (!response.ok) {
                    console.error(`🚨 API Client: ${response.status} ${response.statusText} for ${method} ${url}`);
                    console.error('🚨 Full error response:', data);
                    
                    const errorMessage = data.error || data.message || `Request failed: ${response.status}`;
                    
                    // Include debug info if available
                    if (data.debug) {
                        console.error('🚨 Server debug info:', data.debug);
                    }
                    
                    // Include field errors if available  
                    if (data.fieldErrors) {
                        console.error('🚨 Field errors:', data.fieldErrors);
                    }
                    
                    const error = new Error(errorMessage);
                    error.details = data.debug;
                    error.fieldErrors = data.fieldErrors;
                    error.status = response.status;
                    error.fullResponse = data;
                    throw error;
                }

                return data;
            } catch (error) {
                lastError = error;
                
                // Don't retry on client errors (4xx) or network errors
                if (error.name === 'AbortError') {
                    throw new Error('Request timeout - please try again');
                }
                
                if (attempt < maxRetries && !error.message.includes('401') && !error.message.includes('403')) {
                    console.log(`🔄 API Client: Request failed, retrying attempt ${attempt}/${maxRetries}:`, error.message);
                    await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
                    continue;
                }
                
                break;
            }
        }
        
        console.error('API request failed after all retries:', lastError);
        throw lastError;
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
        
        // Always use server endpoints - they handle NocoDB/PocketBase routing automatically
        console.log(`API: Using server collection endpoint for ${collection}`);
        return this.get(`/api/collections/${collection}`, params);
    }

    async getRecord(collection, id, params = {}) {
        console.log(`API: Getting record ${collection}/${id} with params:`, params);
        
        try {
            // Always use server endpoints - they handle NocoDB/PocketBase routing automatically
            console.log(`API: Using server collection endpoint for ${collection}/${id}`);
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
        
        // Always use server endpoints - they handle NocoDB/PocketBase routing automatically
        console.log(`API: Using server collection endpoint for creating ${collection}`);
        return this.post(`/api/collections/${collection}`, data);
    }

    async updateRecord(collection, id, data) {
        console.log(`API: Updating record ${collection}/${id} with data:`, data);
        
        try {
            // Always use server endpoints - they handle NocoDB/PocketBase routing automatically
            console.log(`API: Using server collection endpoint for updating ${collection}/${id}`);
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
        const adminRoles = ['admin', 'superadmin', 'csm', 'owner'];
        return user && adminRoles.includes(user.user_type);
    }

    // Utility methods
    getFileUrl(collection, recordId, filename) {
        return `${this.baseUrl}/api/files/${collection}/${recordId}/${filename}`;
    }
}

// Create global instance
window.apiClient = new ApiClient(); 