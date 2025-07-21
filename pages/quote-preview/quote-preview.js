/**
 * Quote Preview Page - Standalone Implementation
 * Displays a read-only professional quote preview with complete data
 */

class QuotePreviewPage {
    constructor() {
        this.quoteId = null;
        this.quote = null;
        this.lineItems = [];
        this.defaultVatRate = 25;
        
        // Elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.previewContent = document.getElementById('preview-content');
        this.errorMessage = document.getElementById('error-message');
        
        this.init();
    }
    
    async init() {
        try {
            // Wait for authentication
            await this.waitForAuthentication();
            
            // Get quote ID from URL
            this.quoteId = this.getQuoteIdFromUrl();
            if (!this.quoteId) {
                throw new Error('No quote ID provided in URL');
            }
            
            // Load quote data
            await this.loadQuoteData();
            
            // Populate preview
            this.populatePreview();
            
            // Show content
            this.showContent();
            
        } catch (error) {
            console.error('Failed to initialize quote preview:', error);
            this.showError(error.message);
        }
    }
    
    async waitForAuthentication() {
        return new Promise((resolve) => {
            const checkAuth = () => {
                if (window.authManager && window.authManager.isAuthenticated()) {
                    resolve();
                } else {
                    setTimeout(checkAuth, 100);
                }
            };
            checkAuth();
        });
    }
    
    getQuoteIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('id') || window.location.pathname.split('/').pop();
    }
    
    async loadQuoteData() {
        try {
            // Fetch quote with expanded relations
            this.quote = await window.apiClient.getRecord('quotes', this.quoteId, {
                expand: 'client,company'
            });
            
            console.log('Quote loaded:', this.quote);
            
            // Parse line items
            this.lineItems = this.quote.line_items ? JSON.parse(this.quote.line_items) : [];
            
        } catch (error) {
            console.error('Failed to load quote data:', error);
            throw new Error('Quote not found or access denied');
        }
    }
    
    populatePreview() {
        // Update document title
        document.title = `Quote Preview - ${this.quote.job_title || 'Quote'} - ByggCRM`;
        
        // Populate header information
        this.populateHeader();
        
        // Populate metadata
        this.populateMetadata();
        
        // Populate content sections
        this.populateJobDescription();
        this.populateLineItems();
        this.populateTerms();
        
        // Update company branding
        this.updateCompanyBranding();
    }
    
    populateHeader() {
        // Job title
        const jobTitle = document.getElementById('preview-job-title');
        if (jobTitle) {
            jobTitle.textContent = this.quote.job_title || 'Quote';
        }
        
        // Client information
        this.populateClientInfo();
        
        // Company information
        this.populateCompanyInfo();
    }
    
    populateClientInfo() {
        const clientNameElement = document.getElementById('preview-client-name');
        const clientAddressElement = document.getElementById('preview-client-address');
        
        const client = this.quote.expand?.client;
        
        if (clientNameElement) {
            clientNameElement.textContent = client?.name ? `To: ${client.name}` : "To: Client's name";
        }
        
        if (clientAddressElement) {
            clientAddressElement.textContent = client?.address || "Client's address";
        }
    }
    
    async populateCompanyInfo() {
        try {
            const user = window.authManager.getUser();
            let companyData = null;
            
            if (user && user.company && user.company.length > 0) {
                const companyId = user.company[0];
                companyData = await window.apiClient.getRecord('companies', companyId);
            }
            
            // Update company information
            const companyNameElement = document.getElementById('preview-company-name');
            const companyAddressElement = document.getElementById('preview-company-address');
            const userPhoneElement = document.getElementById('preview-user-phone');
            const companyEmailElement = document.getElementById('preview-company-email');
            
            if (companyData) {
                if (companyNameElement) {
                    companyNameElement.textContent = companyData.name || 'Company Name';
                }
                
                if (companyAddressElement) {
                    let address = companyData.address || '';
                    if (companyData.postal_code || companyData.city) {
                        const location = [companyData.postal_code, companyData.city].filter(x => x).join(' ');
                        address = address ? `${address}, ${location}` : location;
                    }
                    companyAddressElement.textContent = address || 'Company address';
                }
                
                if (userPhoneElement) {
                    userPhoneElement.textContent = user?.phone || 'Phone number';
                }
                
                if (companyEmailElement) {
                    companyEmailElement.textContent = user?.email || 'Email address';
                }
                
                // Update company logo
                const companyLogoElement = document.getElementById('preview-company-logo');
                if (companyLogoElement && companyData.company_logo) {
                    const logoUrl = window.apiClient.getFileUrl('companies', companyData.id, companyData.company_logo);
                    companyLogoElement.src = logoUrl;
                    this.updateFavicon(logoUrl);
                } else {
                    this.updateFavicon('/assets/images/BV Icon.svg');
                }
            }
        } catch (error) {
            console.error('Failed to load company info:', error);
        }
    }
    
    populateMetadata() {
        const issueDateElement = document.getElementById('preview-issue-date');
        const expiryDateElement = document.getElementById('preview-expiry-date');
        const quoteNumberElement = document.getElementById('preview-quote-number');
        
        if (issueDateElement) {
            const issueDate = this.quote.created ? new Date(this.quote.created).toLocaleDateString('no-NO') : 'Not set';
            issueDateElement.textContent = issueDate;
        }
        
        if (expiryDateElement) {
            const expiryDate = this.quote.expiry_date ? new Date(this.quote.expiry_date).toLocaleDateString('no-NO') : 'Not set';
            expiryDateElement.textContent = expiryDate;
        }
        
        if (quoteNumberElement) {
            quoteNumberElement.textContent = this.quote.quote_number || 'Not assigned';
        }
    }
    
    populateJobDescription() {
        const descriptionElement = document.getElementById('preview-project-description');
        if (descriptionElement) {
            descriptionElement.innerHTML = this.quote.project_description || 'No job description provided.';
        }
    }
    
    populateLineItems() {
        const lineItemsContainer = document.getElementById('preview-line-items');
        if (!lineItemsContainer) return;
        
        lineItemsContainer.innerHTML = '';
        
        if (this.lineItems.length === 0) {
            const emptyRow = document.createElement('tr');
            emptyRow.innerHTML = `
                <td colspan="6" style="text-align: center; padding: 24px; color: #6b7280; font-style: italic;">
                    No line items added yet
                </td>
            `;
            lineItemsContainer.appendChild(emptyRow);
            this.updateTotals(0, 0, 0);
            return;
        }
        
        let totalSubtotal = 0;
        let totalVat = 0;
        
        this.lineItems.forEach((item) => {
            const row = document.createElement('tr');
            
            const subtotal = this.calculateSubtotal(item);
            const vatRate = parseFloat(item.vatRate) || this.defaultVatRate;
            const unitPriceWithVat = this.calculateLineTotal(item);
            const vatAmount = unitPriceWithVat - subtotal;
            
            totalSubtotal += subtotal;
            totalVat += vatAmount;
            
            // Create item name with description
            let itemContent = `<div class="item-name">${item.name || 'Item'}</div>`;
            if (item.description) {
                itemContent += `<div class="item-description">${item.description}</div>`;
            }
            
            row.innerHTML = `
                <td class="col-item">${itemContent}</td>
                <td class="col-qty">${item.quantity || 0}</td>
                <td class="col-type">${item.unit || 'pcs'}</td>
                <td class="col-amount">${this.formatCurrency(subtotal)}</td>
                <td class="col-vat">${vatRate}%</td>
                <td class="col-price-inc">${this.formatCurrency(unitPriceWithVat)}</td>
            `;
            
            lineItemsContainer.appendChild(row);
        });
        
        // Update totals
        this.updateTotals(totalSubtotal, totalVat, totalSubtotal + totalVat);
    }
    
    populateTerms() {
        const termsElement = document.getElementById('preview-terms-conditions');
        if (termsElement) {
            termsElement.innerHTML = this.quote.terms_conditions || 'No terms and conditions specified.';
        }
    }
    
    updateTotals(subtotal, vat, total) {
        const subtotalElement = document.getElementById('preview-subtotal');
        const vatElement = document.getElementById('preview-vat');
        const totalElement = document.getElementById('preview-total');
        
        if (subtotalElement) {
            subtotalElement.textContent = this.formatCurrency(subtotal);
        }
        
        if (vatElement) {
            vatElement.textContent = this.formatCurrency(vat);
        }
        
        if (totalElement) {
            totalElement.textContent = this.formatCurrency(total);
        }
    }
    
    calculateSubtotal(item) {
        const quantity = parseFloat(item.quantity) || 0;
        const unitPrice = parseFloat(item.unitPrice) || 0;
        return quantity * unitPrice;
    }
    
    calculateLineTotal(item) {
        const subtotal = this.calculateSubtotal(item);
        const vatRate = parseFloat(item.vatRate) || this.defaultVatRate;
        return subtotal * (1 + vatRate / 100);
    }
    
    formatCurrency(amount) {
        return new Intl.NumberFormat('no-NO', {
            style: 'currency',
            currency: 'NOK',
            minimumFractionDigits: 2
        }).format(amount || 0);
    }
    
    updateFavicon(logoUrl) {
        try {
            const favicon = document.querySelector('link[rel="icon"]');
            if (favicon) {
                favicon.href = logoUrl;
            }
        } catch (error) {
            console.error('Failed to update favicon:', error);
        }
    }
    
    async updateCompanyBranding() {
        // Additional branding updates if needed
        // This can be extended for theme colors, fonts, etc.
    }
    
    showContent() {
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'none';
        this.previewContent.style.display = 'block';
    }
    
    showError(message) {
        this.loadingState.style.display = 'none';
        this.previewContent.style.display = 'none';
        this.errorMessage.textContent = message;
        this.errorState.style.display = 'block';
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.quotePreviewPage = new QuotePreviewPage();
}); 