/**
 * Settings Page JavaScript
 */

class SettingsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('main-content');
        this.errorMessage = document.getElementById('error-message');
        
        this.init();
    }
    
    async init() {
        try {
            this.showLoading();
            
            // Load user data
            await this.loadUserData();
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Show content
            this.showContent();
        } catch (error) {
            console.error('Settings page initialization failed:', error);
            this.showError(error.message || 'Failed to load settings page');
        }
    }
    
    async loadUserData() {
        const user = window.authManager.getUser();
        if (user) {
            // Populate forms
            document.getElementById('name').value = user.name || '';
            document.getElementById('email').value = user.email || '';
            document.getElementById('company_name').value = user.company_name || '';
            document.getElementById('company_address').value = user.company_address || '';
            document.getElementById('language').value = user.language || 'no';
            document.getElementById('currency').value = user.currency || 'NOK';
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
    
    async retryDataLoad() {
        await this.init();
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Form submissions
        document.getElementById('profile-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            Utils.showNotification('Profile update feature coming soon', 'info');
        });
        
        document.getElementById('company-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            Utils.showNotification('Company update feature coming soon', 'info');
        });
        
        document.getElementById('preferences-form').addEventListener('submit', async (e) => {
            e.preventDefault();
            Utils.showNotification('Preferences update feature coming soon', 'info');
        });
    }
}

// Initialize settings page on DOM load
document.addEventListener('DOMContentLoaded', () => {
    window.settingsPage = new SettingsPage();
}); 