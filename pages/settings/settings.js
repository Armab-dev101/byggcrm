/**
 * Settings Page JavaScript
 */

class SettingsPage {
    constructor() {
        this.init();
    }
    
    init() {
        // Load user data
        this.loadUserData();
        
        // Initialize event listeners
        this.initializeEventListeners();
        
        console.log('Settings page initialized');
    }
    
    loadUserData() {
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