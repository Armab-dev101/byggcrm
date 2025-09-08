/**
 * Authentication utilities for CRM Application
 */

console.log('🔧 Auth.js script loaded');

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
        console.log('🔧 Auth.js: checkAuth() called');
        
        // Return existing promise if already checking
        if (this.checkAuthPromise) {
            console.log('🔧 Auth.js: Returning existing auth check promise');
            return this.checkAuthPromise;
        }

        this.checkAuthPromise = (async () => {
            try {
                console.log('🔧 Auth.js: Starting authentication check');
                
                // ALWAYS check with server first to avoid session conflicts
                console.log('🔧 Auth.js: Validating authentication with server...');
                const user = await window.apiClient.getCurrentUser();
                
                // Server authentication successful
                this.user = user;
                this.isAuthenticated = true;
                console.log('🔧 Auth.js: Server authentication successful for:', user.email);
                
                // Set user's theme preference from server data
                if (user && user.theme_color) {
                    localStorage.setItem('theme_color', user.theme_color);
                    
                    // Handle system default theme
                    let actualTheme = user.theme_color;
                    if (user.theme_color === 'system default') {
                        actualTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                        console.log('🎨 Auth.js: System preference detected as:', actualTheme);
                    }
                    
                    document.documentElement.setAttribute('data-theme', actualTheme);
                    console.log('🎨 Auth.js: Applied server theme:', actualTheme, 'from choice:', user.theme_color);
                }
                
                // Update localStorage with fresh data
                const storedRemember = localStorage.getItem('crm_remember') === 'true';
                if (storedRemember) {
                    localStorage.setItem('crm_user', JSON.stringify(user));
                    console.log('🔄 Updated localStorage with fresh user data');
                }
                
                return true;
            } catch (error) {
                console.error('🔧 Auth.js: Server authentication failed:', error);
                
                // Clear potentially stale localStorage data
                this.clearStoredAuth();
                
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
     * Clear stored authentication data
     */
    clearStoredAuth() {
        try {
            localStorage.removeItem('crm_user');
            localStorage.removeItem('crm_token');
            sessionStorage.clear();
            console.log('🧹 Auth.js: Cleared stored authentication data');
        } catch (error) {
            console.error('❌ Auth.js: Failed to clear stored auth data:', error);
        }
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
                // For non-remember logins, clear localStorage but keep remember preference clean
                localStorage.removeItem('crm_remember');
                localStorage.removeItem('crm_email');
                localStorage.removeItem('crm_user');
                localStorage.removeItem('crm_token');
                
                // Store token temporarily in sessionStorage for this session only
                sessionStorage.setItem('crm_session_token', response.token);
            }

            this.user = response.user;
            this.isAuthenticated = true;
            
            // Set user's theme preference from backend
            if (response.user && response.user.theme_color) {
                localStorage.setItem('theme_color', response.user.theme_color);
                
                // Handle system default theme
                let actualTheme = response.user.theme_color;
                if (response.user.theme_color === 'system default') {
                    actualTheme = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                    console.log('🎨 Auth.js: System preference detected as:', actualTheme);
                }
                
                document.documentElement.setAttribute('data-theme', actualTheme);
                console.log('🎨 Auth.js: Set user theme to:', actualTheme, 'from choice:', response.user.theme_color);
            } else {
                // Fallback to light theme if no preference set
                const currentTheme = localStorage.getItem('theme_color') || 'light';
                localStorage.setItem('theme_color', currentTheme);
                document.documentElement.setAttribute('data-theme', currentTheme);
                console.log('🎨 Auth.js: Using fallback theme:', currentTheme);
            }
            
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
            
            // Clear session data but preserve user preferences
            // Note: We keep theme_color to maintain user's visual preference across sessions
            localStorage.removeItem('crm_user');
            localStorage.removeItem('crm_token');
            sessionStorage.removeItem('crm_session_token');
            // Keep remember preference and email for better UX
            // localStorage.removeItem('crm_remember');
            // localStorage.removeItem('crm_email');
            
            console.log('🚪 Auth.js: Logout completed, remember preferences preserved');
            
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
        console.log('🔧 Auth.js: requireAuth() called');
        try {
            const isAuth = await this.checkAuth();
            console.log('🔧 Auth.js: Authentication result:', isAuth);
            if (!isAuth) {
                console.log('🔧 Auth.js: Not authenticated, redirecting to login');
                window.location.href = '/login';
                return false;
            }
            console.log('🔧 Auth.js: Authentication successful');
            return true;
        } catch (error) {
            console.error('🔧 Auth.js: Error in requireAuth:', error);
            throw error;
        }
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

    /**
     * Clear stored authentication data
     * Used when authentication fails (401 errors, session conflicts)
     * Preserves remember preference and email for better user experience
     */
    clearStoredAuth() {
        console.log('🧹 Auth.js: Clearing stored authentication data');
        localStorage.removeItem('crm_user');
        localStorage.removeItem('crm_token');
        sessionStorage.removeItem('crm_session_token');
        // Preserve remember preference and email for better UX
        // localStorage.removeItem('crm_remember');
        // localStorage.removeItem('crm_email');
        console.log('📌 Auth.js: Remember preferences preserved');
    }
}

// Create global instance
window.authManager = new AuthManager();

// Auto-check authentication on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('🔧 Auth.js: DOM Content Loaded');
    
    // Skip auth check on login/register pages
    const currentPath = window.location.pathname;
    console.log('🔧 Auth.js: Current path:', currentPath);
    
    if (currentPath === '/login' || currentPath === '/register' || currentPath.includes('/login/') || currentPath.includes('/register/')) {
        console.log('🔧 Auth.js: Skipping auth check for login/register page');
        return;
    }

    try {
        console.log('🔧 Auth.js: Checking authentication...');
        // Check authentication for other pages
        await window.authManager.requireAuth();
        console.log('🔧 Auth.js: Authentication check completed');
    } catch (error) {
        console.error('🔧 Auth.js: Authentication error:', error);
    }
}); 