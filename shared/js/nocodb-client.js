/**
 * NocoDB Client for ByggCRM
 * Handles API calls to NocoDB with proper error handling and data transformation
 */

class NocoDBClient {
    constructor(url, apiKey, projectId) {
        this.baseUrl = url;
        this.apiKey = apiKey;
        this.projectId = projectId;
        this.headers = {
            'Content-Type': 'application/json',
            'xc-auth': apiKey
        };
    }

    async request(endpoint, options = {}) {
        const url = `${this.baseUrl}/api/v1/db/data/v1/${this.projectId}${endpoint}`;
        
        const config = {
            headers: this.headers,
            ...options
        };

        try {
            const response = await fetch(url, config);
            
            if (!response.ok) {
                const errorText = await response.text();
                throw new Error(`NocoDB API error (${response.status}): ${errorText}`);
            }
            
            return await response.json();
        } catch (error) {
            console.error('NocoDB request failed:', error);
            throw error;
        }
    }

    async getRecords(table, params = {}) {
        let endpoint = `/${table}`;
        
        // Handle filters
        if (params.filter) {
            endpoint += `?where=${encodeURIComponent(params.filter)}`;
        }
        
        // Handle pagination
        if (params.page) {
            const separator = endpoint.includes('?') ? '&' : '?';
            endpoint += `${separator}offset=${(params.page - 1) * (params.perPage || 50)}`;
        }
        
        if (params.perPage) {
            const separator = endpoint.includes('?') ? '&' : '?';
            endpoint += `${separator}limit=${params.perPage}`;
        }
        
        const result = await this.request(endpoint);
        
        // Transform NocoDB response to match expected format
        return {
            items: result.list || result,
            totalItems: result.pageInfo?.totalRows || (result.list ? result.list.length : 0),
            totalPages: result.pageInfo?.totalPages || 1,
            page: result.pageInfo?.page || 1
        };
    }

    async getRecord(table, id) {
        const result = await this.request(`/${table}/${id}`);
        return result;
    }

    async createRecord(table, data) {
        const result = await this.request(`/${table}`, {
            method: 'POST',
            body: JSON.stringify(data)
        });
        return result;
    }

    async updateRecord(table, id, data) {
        const result = await this.request(`/${table}/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        });
        return result;
    }

    async deleteRecord(table, id) {
        const result = await this.request(`/${table}/${id}`, {
            method: 'DELETE'
        });
        return result;
    }
}

// Initialize NocoDB client when config is available
async function initializeNocoDBClient() {
    try {
        const response = await fetch('/api/config');
        const config = await response.json();
        
        // DISABLED: Frontend NocoDB client to force all requests through server endpoints
        // The server-side NocoDB integration is working correctly
        console.log('🔧 Frontend NocoDB client disabled - using server endpoints only');
        window.nocodbClient = null;
        
        // Original code (commented out):
        // if (config.nocodb?.url && config.nocodb?.apiKey && config.nocodb?.projectId) {
        //     window.nocodbClient = new NocoDBClient(
        //         config.nocodb.url,
        //         config.nocodb.apiKey,
        //         config.nocodb.projectId
        //     );
        //     console.log('✅ NocoDB client initialized successfully');
        // } else {
        //     console.log('⚠️ NocoDB not configured - using PocketBase only');
        // }
    } catch (error) {
        console.error('❌ Failed to initialize NocoDB client:', error);
    }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeNocoDBClient);
} else {
    initializeNocoDBClient();
}
