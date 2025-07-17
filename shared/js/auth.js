/**
 * Authentication utilities for CRM Application
 */

class AuthManager {
    constructor() {
        this.user = null;
        this.isAuthenticated = false;
        this.checkAuthPromise = null;
    }

    /**
     * Check if user is authenticated
     * @returns {Promise<boolean>}
     */
    async checkAuth() {
        // Return existing promise if already checking
        if (this.checkAuthPromise) {
            return this.checkAuthPromise;
        }

        this.checkAuthPromise = (async () => {
            try {
                // First check if we have user data in localStorage
                const storedUser = localStorage.getItem('crm_user');
                const storedToken = localStorage.getItem('crm_token');
                
                if (storedUser && storedToken) {
                    // Use stored data if available
                    this.user = JSON.parse(storedUser);
                    this.isAuthenticated = true;
                    console.log('🔄 Using stored authentication data');
                    return true;
                }
                
                // Otherwise check with server
                const user = await window.apiClient.getCurrentUser();
                this.user = user;
                this.isAuthenticated = true;
                return true;
            } catch (error) {
                this.user = null;
                this.isAuthenticated = false;
                return false;
            } finally {
                this.checkAuthPromise = null;
            }
        })();

        return this.checkAuthPromise;
    }

    /**
     * Login user
     * @param {string} email
     * @param {string} password
     * @param {boolean} remember
     * @returns {Promise<object>}
     */
    async login(email, password, remember = false) {
        try {
            const response = await window.apiClient.login(email, password);
            
            if (remember) {
                // Store credentials in local storage (encrypted in production)
                localStorage.setItem('crm_remember', 'true');
                localStorage.setItem('crm_email', email);
                
                // Store all user data and token from PocketBase
                localStorage.setItem('crm_user', JSON.stringify(response.user));
                localStorage.setItem('crm_token', response.token);
            } else {
                localStorage.removeItem('crm_remember');
                localStorage.removeItem('crm_email');
                localStorage.removeItem('crm_user');
                localStorage.removeItem('crm_token');
            }

            this.user = response.user;
            this.isAuthenticated = true;
            
            return response;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Register new user
     * @param {object} userData
     * @returns {Promise<object>}
     */
    async register(userData) {
        try {
            const response = await window.apiClient.register(userData);
            return response;
        } catch (error) {
            throw error;
        }
    }

    /**
     * Logout user
     */
    async logout() {
        try {
            await window.apiClient.logout();
            this.user = null;
            this.isAuthenticated = false;
            
            // Clear all stored data
            localStorage.removeItem('theme_color');
            localStorage.removeItem('crm_user');
            localStorage.removeItem('crm_token');
            localStorage.removeItem('crm_remember');
            localStorage.removeItem('crm_email');
            sessionStorage.clear();
            
            // Redirect to login
            window.location.href = '/login';
        } catch (error) {
            console.error('Logout failed:', error);
            // Force redirect even if logout fails
            window.location.href = '/login';
        }
    }

    /**
     * Get current user
     * @returns {object|null}
     */
    getUser() {
        return this.user;
    }

    /**
     * Require authentication for page
     * Redirects to login if not authenticated
     */
    async requireAuth() {
        const isAuth = await this.checkAuth();
        if (!isAuth) {
            window.location.href = '/login';
            return false;
        }
        return true;
    }

    /**
     * Get user preference
     * @param {string} key
     * @param {*} defaultValue
     * @returns {*}
     */
    getUserPreference(key, defaultValue = null) {
        if (!this.user) return defaultValue;
        return this.user[key] || defaultValue;
    }

    /**
     * Update user preferences
     * @param {object} preferences
     * @returns {Promise<object>}
     */
    async updatePreferences(preferences) {
        if (!this.user) throw new Error('User not authenticated');
        
        try {
            const updated = await window.apiClient.updateRecord('users', this.user.id, preferences);
            this.user = { ...this.user, ...preferences };
            return updated;
        } catch (error) {
            throw error;
        }
    }
}

// Create global instance
window.authManager = new AuthManager();

// Auto-check authentication on page load
document.addEventListener('DOMContentLoaded', async () => {
    // Skip auth check on login/register pages
    const currentPath = window.location.pathname;
    if (currentPath === '/login' || currentPath === '/register' || currentPath.includes('/login/') || currentPath.includes('/register/')) {
        return;
    }

    // Check authentication for other pages
    await window.authManager.requireAuth();
}); 