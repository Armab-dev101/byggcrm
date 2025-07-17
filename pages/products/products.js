/**
 * Products Page JavaScript
 */

class ProductsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('main-content');
        this.errorMessage = document.getElementById('error-message');
        
        // Data properties
        this.products = [];
        this.isLoading = true;
        
        this.init();
    }
    
    async init() {
        try {
            this.showLoading();
            
            // Simulate brief loading to show consistent behavior
            await new Promise(resolve => setTimeout(resolve, 300));
            
            // Initialize event listeners
            this.initializeEventListeners();
            
            // Show content
            this.showContent();
        } catch (error) {
            console.error('Products page initialization failed:', error);
            this.showError(error.message || 'Failed to load products page');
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
        // Add any future event listeners here
        console.log('Products page initialized - ready for future development');
    }
}

// Initialize products page on DOM load
document.addEventListener('DOMContentLoaded', () => {
    window.productsPage = new ProductsPage();
}); 