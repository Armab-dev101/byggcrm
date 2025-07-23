/**
 * Quote View Page JavaScript
 * Customer-facing quote viewer with digital signature capability
 */

console.log('🔧 Quote view script loaded');

class QuoteViewPage {
    constructor() {
        console.log('🔧 QuoteViewPage constructor called');
        
        // State management
        this.quote = null;
        this.lineItems = [];
        this.attachments = [];
        this.quoteId = null;
        this.currentCurrency = 'NOK';
        this.signaturePad = null;
        this.isSigned = false;
        
        // DOM elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.contentArea = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Quote content elements
        this.jobTitleInput = document.getElementById('jobTitle');
        this.customerInput = document.getElementById('customer');
        this.issueDateInput = document.getElementById('issueDate');
        this.expiryDateInput = document.getElementById('expiryDate');
        this.expiryTimeInput = document.getElementById('expiryTime');
        this.currencyInput = document.getElementById('quoteCurrency');
        this.projectDescriptionDiv = document.getElementById('projectDescription');
        this.termsConditionsDiv = document.getElementById('termsConditions');
        
        // Signature elements
        this.signatureForm = document.getElementById('signature-form');
        this.signatureSuccess = document.getElementById('signature-success');
        this.signaturePadCanvas = document.getElementById('signature-pad');
        this.clearSignatureBtn = document.getElementById('clear-signature');
        this.signQuoteBtn = document.getElementById('sign-quote');
        this.signerNameInput = document.getElementById('signerName');
        this.signerEmailInput = document.getElementById('signerEmail');
        this.consentCheckbox = document.getElementById('consent-checkbox');
        
        this.init();
    }
    
    async init() {
        try {
            console.log('🔧 QuoteViewPage init() called');
            console.log('🔧 Current URL:', window.location.href);
            
            // Get quote ID from URL
            this.extractQuoteId();
            
            if (!this.quoteId) {
                this.showError('Quote ID not found in URL');
                return;
            }
            
            // Initialize signature pad
            this.initSignaturePad();
            
            // Initialize event listeners
            this.initEventListeners();
            
            // Fetch quote data
            await this.fetchQuote();
            
            this.hideLoading();
            
        } catch (error) {
            console.error('🔧 Error initializing quote view:', error);
            this.showError('Failed to load quote: ' + error.message);
        }
    }
    
    extractQuoteId() {
        // Extract quote ID from URL path like /quote-view/abc123/
        const pathParts = window.location.pathname.split('/').filter(part => part.length > 0);
        const quoteViewIndex = pathParts.indexOf('quote-view');
        
        if (quoteViewIndex !== -1 && pathParts[quoteViewIndex + 1]) {
            this.quoteId = pathParts[quoteViewIndex + 1];
        }
        
        console.log('🔧 Extracted quote ID:', this.quoteId);
    }
    
    initSignaturePad() {
        if (!this.signaturePadCanvas) {
            console.warn('Signature pad canvas not found');
            return;
        }
        
        // Simple signature pad implementation
        let isDrawing = false;
        let lastX = 0;
        let lastY = 0;
        
        const ctx = this.signaturePadCanvas.getContext('2d');
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        
        // Set canvas size
        this.resizeCanvas();
        
        // Mouse events
        this.signaturePadCanvas.addEventListener('mousedown', (e) => {
            isDrawing = true;
            [lastX, lastY] = this.getMousePos(e);
        });
        
        this.signaturePadCanvas.addEventListener('mousemove', (e) => {
            if (!isDrawing) return;
            const [currentX, currentY] = this.getMousePos(e);
            
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(currentX, currentY);
            ctx.stroke();
            
            [lastX, lastY] = [currentX, currentY];
        });
        
        this.signaturePadCanvas.addEventListener('mouseup', () => {
            isDrawing = false;
        });
        
        // Touch events for mobile
        this.signaturePadCanvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            isDrawing = true;
            const touch = e.touches[0];
            [lastX, lastY] = this.getTouchPos(touch);
        });
        
        this.signaturePadCanvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            if (!isDrawing) return;
            const touch = e.touches[0];
            const [currentX, currentY] = this.getTouchPos(touch);
            
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(currentX, currentY);
            ctx.stroke();
            
            [lastX, lastY] = [currentX, currentY];
        });
        
        this.signaturePadCanvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            isDrawing = false;
        });
    }
    
    resizeCanvas() {
        const canvas = this.signaturePadCanvas;
        const rect = canvas.getBoundingClientRect();
        canvas.width = rect.width;
        canvas.height = rect.height;
    }
    
    getMousePos(e) {
        const rect = this.signaturePadCanvas.getBoundingClientRect();
        return [
            e.clientX - rect.left,
            e.clientY - rect.top
        ];
    }
    
    getTouchPos(touch) {
        const rect = this.signaturePadCanvas.getBoundingClientRect();
        return [
            touch.clientX - rect.left,
            touch.clientY - rect.top
        ];
    }
    
    clearSignature() {
        const ctx = this.signaturePadCanvas.getContext('2d');
        ctx.clearRect(0, 0, this.signaturePadCanvas.width, this.signaturePadCanvas.height);
    }
    
    isSignatureEmpty() {
        const canvas = this.signaturePadCanvas;
        const ctx = canvas.getContext('2d');
        const pixelData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        
        // Check if any pixel is not transparent
        for (let i = 3; i < pixelData.data.length; i += 4) {
            if (pixelData.data[i] !== 0) return false;
        }
        return true;
    }
    
    getSignatureData() {
        return this.signaturePadCanvas.toDataURL('image/png');
    }
    
    initEventListeners() {
        // Print button
        const printBtn = document.getElementById('print-quote-btn');
        if (printBtn) {
            printBtn.addEventListener('click', () => {
                window.print();
            });
        }
        
        // Clear signature button
        if (this.clearSignatureBtn) {
            this.clearSignatureBtn.addEventListener('click', () => {
                this.clearSignature();
            });
        }
        
        // Sign quote button
        if (this.signQuoteBtn) {
            this.signQuoteBtn.addEventListener('click', () => {
                this.handleSignQuote();
            });
        }
        
        // Resize canvas on window resize
        window.addEventListener('resize', () => {
            this.resizeCanvas();
        });
    }
    
    async fetchQuote() {
        try {
            console.log('🔧 Fetching quote:', this.quoteId);
            
            // Fetch quote with expanded relations
            const response = await window.apiClient.getRecord('quotes', this.quoteId, {
                expand: 'client,company,created_by'
            });
            
            this.quote = response;
            console.log('🔧 Quote loaded:', this.quote);
            
            // Update quote status to "viewed" if it's currently "sent"
            if (this.quote.status === 'sent') {
                await this.markQuoteAsViewed();
            }
            
            // Check if quote is already signed
            await this.checkSignatureStatus();
            
            // Populate form fields
            this.populateQuoteData();
            
            // Load line items
            this.loadLineItems();
            
            // Load attachments
            this.loadAttachments();
            
        } catch (error) {
            console.error('🔧 Error fetching quote:', error);
            this.showError('Quote not found or access denied');
        }
    }
    
    async markQuoteAsViewed() {
        try {
            await window.apiClient.updateRecord('quotes', this.quoteId, {
                status: 'viewed',
                viewed_at: new Date().toISOString()
            });
            this.quote.status = 'viewed';
            this.updateStatusBadge();
        } catch (error) {
            console.warn('Could not mark quote as viewed:', error);
        }
    }
    
    async checkSignatureStatus() {
        try {
            // Check if there's already a signature for this quote
            const signatures = await window.apiClient.getRecords('signatures', {
                filter: `quote_id = "${this.quoteId}"`
            });
            
            if (signatures.items && signatures.items.length > 0) {
                this.isSigned = true;
                this.showSignatureSuccess();
            }
        } catch (error) {
            console.warn('Could not check signature status:', error);
        }
    }
    
    populateQuoteData() {
        // Basic quote details
        if (this.jobTitleInput) this.jobTitleInput.value = this.quote.title || '';
        if (this.issueDateInput) this.issueDateInput.value = this.quote.quote_date || '';
        if (this.expiryDateInput) this.expiryDateInput.value = this.quote.expiry_date || '';
        if (this.currencyInput) this.currencyInput.value = this.quote.currency || 'NOK';
        
        // Update page title and header
        document.getElementById('quote-title').textContent = this.quote.title || 'Quote';
        document.getElementById('quote-number').textContent = this.quote.quote_number || '';
        this.updateStatusBadge();
        
        // Client information
        if (this.quote.expand && this.quote.expand.client) {
            const client = this.quote.expand.client;
            if (this.customerInput) this.customerInput.value = client.name || '';
            
            // Update client info display
            const clientEmail = document.getElementById('client-email');
            const clientPhone = document.getElementById('client-phone');
            const clientAddress = document.getElementById('client-address');
            
            if (clientEmail) clientEmail.textContent = client.email || '';
            if (clientPhone) clientPhone.textContent = client.phone || '';
            if (clientAddress) clientAddress.textContent = client.address || '';
            
            // Pre-fill signer email if available
            if (this.signerEmailInput && client.email) {
                this.signerEmailInput.value = client.email;
            }
        }
        
        // Expiry time display
        if (this.expiryTimeInput) {
            // Convert days to display format
            const expiryDays = this.calculateExpiryDays();
            this.expiryTimeInput.value = this.getExpiryTimeDisplay(expiryDays);
        }
        
        // Project description
        if (this.projectDescriptionDiv && this.quote.project_description) {
            this.projectDescriptionDiv.innerHTML = this.quote.project_description;
        }
        
        // Terms and conditions
        if (this.termsConditionsDiv && this.quote.terms_conditions) {
            this.termsConditionsDiv.innerHTML = this.quote.terms_conditions;
        }
    }
    
    calculateExpiryDays() {
        if (!this.quote.quote_date || !this.quote.expiry_date) return 30;
        
        const issueDate = new Date(this.quote.quote_date);
        const expiryDate = new Date(this.quote.expiry_date);
        const diffTime = expiryDate - issueDate;
        const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
        
        return diffDays;
    }
    
    getExpiryTimeDisplay(days) {
        if (days <= 7) return '7 days';
        if (days <= 30) return '1 month';
        if (days <= 60) return '2 months';
        if (days <= 90) return '3 months';
        return `${days} days`;
    }
    
    updateStatusBadge() {
        const statusBadge = document.getElementById('quote-status');
        if (statusBadge && this.quote) {
            statusBadge.textContent = this.quote.status;
            statusBadge.className = `status-badge ${this.quote.status}`;
        }
    }
    
    loadLineItems() {
        this.lineItems = Array.isArray(this.quote.line_items) ? this.quote.line_items : [];
        this.renderLineItems();
        this.updateSummary();
    }
    
    renderLineItems() {
        const tbody = document.getElementById('line-items-body');
        if (!tbody) return;
        
        if (this.lineItems.length === 0) {
            tbody.innerHTML = '<div class="line-item-row"><div>No line items</div></div>';
            return;
        }
        
        tbody.innerHTML = this.lineItems.map((item, index) => {
            return `
                <div class="line-item-row">
                    <div class="line-items-col-name" data-label="Name">
                        <div class="line-name-display">${item.name || ''}</div>
                        ${item.description ? `<div class="line-description-display">${item.description}</div>` : ''}
                    </div>
                    <div class="line-items-col-qty" data-label="Qty">${item.quantity || 0}</div>
                    <div class="line-items-col-type" data-label="Type">${item.unit || ''}</div>
                    <div class="line-items-col-price" data-label="Price">${this.formatCurrency(item.unit_price || 0)}</div>
                    <div class="line-items-col-vat" data-label="VAT">${item.vat_rate || 0}%</div>
                    <div class="line-items-col-discount" data-label="Discount">${item.discount || 0}%</div>
                    <div class="line-items-col-total" data-label="Total">
                        <div class="line-total-display">
                            <div class="total-ex-vat">${this.formatCurrency(item.line_total_ex_vat || 0)}</div>
                            <div class="total-inc-vat">${this.formatCurrency(item.line_total_inc_vat || 0)}</div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }
    
    updateSummary() {
        const subtotalEl = document.getElementById('subtotal-amount');
        const vatEl = document.getElementById('vat-amount');
        const totalEl = document.getElementById('total-amount');
        
        if (subtotalEl) subtotalEl.textContent = this.formatCurrency(this.quote.total_ex_vat || 0);
        if (vatEl) vatEl.textContent = this.formatCurrency(this.quote.vat_amount || 0);
        if (totalEl) totalEl.textContent = this.formatCurrency(this.quote.total_inc_vat || 0);
        
        // Show summary if there are line items
        const summaryEl = document.getElementById('line-items-summary');
        if (summaryEl) {
            summaryEl.style.display = this.lineItems.length > 0 ? 'flex' : 'none';
        }
    }
    
    loadAttachments() {
        // Show attachments section if there are any
        const attachmentsCard = document.getElementById('attachments-card');
        const attachmentItems = document.getElementById('attachment-items');
        
        if (!this.quote.attachments || this.quote.attachments.length === 0) {
            if (attachmentsCard) attachmentsCard.style.display = 'none';
            return;
        }
        
        if (attachmentsCard) attachmentsCard.style.display = 'block';
        
        if (attachmentItems) {
            attachmentItems.innerHTML = this.quote.attachments.map(filename => {
                const fileUrl = window.apiClient.getFileUrl(this.quote, filename);
                const fileSize = this.getFileSizeDisplay(filename);
                const fileIcon = this.getFileIcon(filename);
                
                return `
                    <div class="attachment-item">
                        <div class="attachment-info">
                            <i class="${fileIcon}"></i>
                            <a href="${fileUrl}" target="_blank" class="attachment-name">${filename}</a>
                            <span class="file-size">${fileSize}</span>
                        </div>
                    </div>
                `;
            }).join('');
        }
    }
    
    getFileIcon(filename) {
        const ext = filename.split('.').pop().toLowerCase();
        switch (ext) {
            case 'pdf': return 'fas fa-file-pdf';
            case 'doc':
            case 'docx': return 'fas fa-file-word';
            case 'xls':
            case 'xlsx': return 'fas fa-file-excel';
            case 'jpg':
            case 'jpeg':
            case 'png':
            case 'gif': return 'fas fa-file-image';
            default: return 'fas fa-file';
        }
    }
    
    getFileSizeDisplay(filename) {
        // This is a placeholder - in a real implementation you'd get actual file size
        return 'File';
    }
    
    async handleSignQuote() {
        try {
            // Validate form
            if (!this.validateSignatureForm()) {
                return;
            }
            
            // Check if signature is empty
            if (this.isSignatureEmpty()) {
                alert('Please provide your signature');
                return;
            }
            
            // Disable button
            this.signQuoteBtn.disabled = true;
            this.signQuoteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing...';
            
            // Get signature data
            const signatureData = this.getSignatureData();
            
            // Create signature record
            const signatureRecord = {
                quote_id: this.quoteId,
                signature_data: signatureData,
                signed_at: new Date().toISOString(),
                signer_email: this.signerEmailInput.value,
                signer_name: this.signerNameInput.value
            };
            
            await window.apiClient.createRecord('signatures', signatureRecord);
            
            // Update quote status to accepted
            await window.apiClient.updateRecord('quotes', this.quoteId, {
                status: 'accepted'
            });
            
            // Update local state
            this.quote.status = 'accepted';
            this.isSigned = true;
            this.updateStatusBadge();
            
            // Show success state
            this.showSignatureSuccess();
            
        } catch (error) {
            console.error('Error signing quote:', error);
            alert('Failed to sign quote. Please try again.');
        } finally {
            // Re-enable button
            this.signQuoteBtn.disabled = false;
            this.signQuoteBtn.innerHTML = '<i class="fas fa-check-circle"></i> Sign Quote';
        }
    }
    
    validateSignatureForm() {
        const name = this.signerNameInput.value.trim();
        const email = this.signerEmailInput.value.trim();
        const consent = this.consentCheckbox.checked;
        
        if (!name) {
            alert('Please enter your full name');
            this.signerNameInput.focus();
            return false;
        }
        
        if (!email || !this.isValidEmail(email)) {
            alert('Please enter a valid email address');
            this.signerEmailInput.focus();
            return false;
        }
        
        if (!consent) {
            alert('Please agree to the terms and conditions');
            this.consentCheckbox.focus();
            return false;
        }
        
        return true;
    }
    
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }
    
    showSignatureSuccess() {
        if (this.signatureForm) this.signatureForm.style.display = 'none';
        if (this.signatureSuccess) this.signatureSuccess.style.display = 'block';
        
        // Add download button functionality
        const downloadBtn = document.getElementById('download-signed-quote');
        if (downloadBtn) {
            downloadBtn.addEventListener('click', () => {
                window.print(); // For now, use print as download
            });
        }
    }
    
    formatCurrency(amount) {
        const currency = this.quote?.currency || 'NOK';
        return `${parseFloat(amount).toFixed(2)} ${currency}`;
    }
    
    showError(message) {
        this.hideLoading();
        if (this.errorMessage) this.errorMessage.textContent = message;
        if (this.errorState) this.errorState.style.display = 'block';
        if (this.contentArea) this.contentArea.style.display = 'none';
    }
    
    hideLoading() {
        if (this.loadingState) this.loadingState.style.display = 'none';
        if (this.contentArea) this.contentArea.style.display = 'block';
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new QuoteViewPage();
}); 