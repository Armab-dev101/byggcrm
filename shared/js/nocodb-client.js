/**
 * NocoDB Client Utility
 * Handles API calls to NocoDB for data storage
 * Used in hybrid setup where auth/users are in PocketBase but data is in NocoDB
 */

class NocoDBClient {
    constructor() {
        this.baseUrl = window.location.origin;
        this.apiKey = null; // Will be set from server config
        this.projectId = null; // Will be set from server config
    }

    /**
     * Initialize the NocoDB client with configuration
     */
    async init() {
        try {
            // Get configuration from server
            const response = await fetch('/api/config');
            const config = await response.json();
            
            this.apiKey = config.nocodb_api_key;
            this.projectId = config.nocodb_project_id;
            
            console.log('🔧 NocoDB client initialized:', {
                hasApiKey: !!this.apiKey,
                hasProjectId: !!this.projectId
            });
        } catch (error) {
            console.error('❌ Failed to initialize NocoDB client:', error);
        }
    }

    /**
     * Make a request to NocoDB API
     */
    async request(endpoint, options = {}) {
        if (!this.apiKey || !this.projectId) {
            throw new Error('NocoDB client not initialized');
        }

        const url = `${this.baseUrl}/api/nocodb${endpoint}`;
        
        const defaultOptions = {
            headers: {
                'Content-Type': 'application/json',
                'xc-auth': this.apiKey
            }
        };

        const finalOptions = {
            ...defaultOptions,
            ...options,
            headers: {
                ...defaultOptions.headers,
                ...options.headers
            }
        };

        console.log(`🔧 NocoDB request: ${options.method || 'GET'} ${endpoint}`);
        
        const response = await fetch(url, finalOptions);
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            throw new Error(`NocoDB request failed: ${response.status} - ${errorText}`);
        }

        return response.json();
    }

    /**
     * Get records from a NocoDB table
     */
    async getRecords(table, params = {}) {
        const queryParams = new URLSearchParams();
        
        // Add standard NocoDB parameters
        if (params.where) {
            queryParams.append('where', JSON.stringify(params.where));
        }
        if (params.sort) {
            queryParams.append('sort', params.sort);
        }
        if (params.limit) {
            queryParams.append('limit', params.limit);
        }
        if (params.offset) {
            queryParams.append('offset', params.offset);
        }
        if (params.fields) {
            queryParams.append('fields', params.fields);
        }

        const endpoint = `/${this.projectId}/${table}${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
        return this.request(endpoint);
    }

    /**
     * Get a single record by ID
     */
    async getRecord(table, id, params = {}) {
        const queryParams = new URLSearchParams();
        
        if (params.fields) {
            queryParams.append('fields', params.fields);
        }

        const endpoint = `/${this.projectId}/${table}/${id}${queryParams.toString() ? '?' + queryParams.toString() : ''}`;
        return this.request(endpoint);
    }

    /**
     * Create a new record
     */
    async createRecord(table, data) {
        const endpoint = `/${this.projectId}/${table}`;
        return this.request(endpoint, {
            method: 'POST',
            body: JSON.stringify(data)
        });
    }

    /**
     * Update an existing record
     */
    async updateRecord(table, id, data) {
        const endpoint = `/${this.projectId}/${table}/${id}`;
        return this.request(endpoint, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
    }

    /**
     * Delete a record
     */
    async deleteRecord(table, id) {
        const endpoint = `/${this.projectId}/${table}/${id}`;
        return this.request(endpoint, {
            method: 'DELETE'
        });
    }

    /**
     * Get file URL for attachments
     */
    getFileUrl(table, recordId, filename) {
        return `${this.baseUrl}/api/nocodb/${this.projectId}/${table}/${recordId}/attachments/${filename}`;
    }
}

// Create global instance
window.nocodbClient = new NocoDBClient();

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.nocodbClient.init();
});
