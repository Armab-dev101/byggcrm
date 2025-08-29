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
        this.quoteId = null;
        this.signaturePad = null;
        this.isDrawing = false;
        this.signature = null;
        
        // DOM elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.withdrawnState = document.getElementById('withdrawn-state');
        this.expiredState = document.getElementById('expired-state');
        this.quoteContent = document.getElementById('quote-content');
        this.errorMessage = document.getElementById('error-message');
        
        // Signature elements
        this.signatureForm = document.getElementById('signature-form');
        this.signatureSuccess = document.getElementById('signature-success');
        this.alreadySigned = document.getElementById('already-signed');
        this.signaturePadCanvas = document.getElementById('signature-pad');
        this.clearSignatureBtn = document.getElementById('clear-signature');
        this.signQuoteBtn = document.getElementById('sign-quote');
        this.signerNameInput = document.getElementById('signer-name');
        this.signerEmailInput = document.getElementById('signer-email');
        this.consentCheckbox = document.getElementById('consent-checkbox');
        
        // GDPR consent overlay elements
        this.gdprConsentOverlay = document.getElementById('gdpr-consent-overlay');
        this.acceptGdprConsentBtn = document.getElementById('accept-gdpr-consent');
        this.declineGdprConsentBtn = document.getElementById('decline-gdpr-consent');
        
        this.init();
    }
    
    async init() {
        try {
            console.log('🔧 QuoteViewPage init() called');
            console.log('🔧 Current URL:', window.location.href);
            
            // Get quote ID from URL
            this.extractQuoteId();
            
            // Check if this is PDF generation mode
            this.isPdfMode = new URLSearchParams(window.location.search).get('pdf') === 'true';
            console.log('📄 PDF mode:', this.isPdfMode);
            
            if (!this.quoteId) {
                this.showError('Invalid quote URL. Please check the link and try again.');
                return;
            }
            
            // Skip GDPR consent in PDF mode
            if (this.isPdfMode) {
                console.log('📄 PDF mode: Skipping GDPR consent overlay');
                this.hideGdprConsentOverlay();
            }
            
            // Initialize signature pad
            this.initSignaturePad();
            
            // Initialize event listeners (including GDPR consent)
            this.initEventListeners();
            
            // Always load quote content first (visible through transparent overlay)
            console.log('🔧 Loading quote content for preview...');
            await this.loadQuoteForPreview();
            
            // Check if quote is already signed first
            const isAlreadySigned = await this.checkSignatureStatus();
            
            // Check if GDPR consent was previously given OR if quote is already signed
            const hasGdprConsent = this.checkGdprConsent();
            
            if (hasGdprConsent || isAlreadySigned) {
                if (isAlreadySigned) {
                    console.log('🛡️ Quote is signed - no GDPR consent needed');
                } else {
                    console.log('🛡️ GDPR consent already given, quote fully accessible');
                }
                // Content already loaded above, just enable interaction
                this.enableFullQuoteAccess();
            } else {
                console.log('🛡️ GDPR consent required, showing overlay over content');
                this.showGdprConsentOverlay();
            }
            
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
        
        const canvas = this.signaturePadCanvas;
        const ctx = canvas.getContext('2d');
        
        // Set canvas size and styling
        this.resizeCanvas();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        
        // Mouse events
        canvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        canvas.addEventListener('mousemove', (e) => this.draw(e));
        canvas.addEventListener('mouseup', () => this.stopDrawing());
        canvas.addEventListener('mouseout', () => this.stopDrawing());
        
        // Touch events for mobile
        canvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousedown', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            canvas.dispatchEvent(mouseEvent);
        });
        
        canvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousemove', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            canvas.dispatchEvent(mouseEvent);
        });
        
        canvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            const mouseEvent = new MouseEvent('mouseup', {});
            canvas.dispatchEvent(mouseEvent);
        });
    }
    
    resizeCanvas() {
        const canvas = this.signaturePadCanvas;
        
        // Wait for CSS to be applied before getting the size
        setTimeout(() => {
            // Save current signature data before resize (but avoid triggering isSignatureEmpty during resize)
            let currentSignature = null;
            try {
                const isEmpty = this.isSignatureEmpty();
                if (!isEmpty) {
                    currentSignature = canvas.toDataURL();
                }
            } catch (error) {
                console.warn('Error saving signature before resize:', error);
            }
            
            // Get the actual container dimensions
            const container = canvas.parentElement;
            const containerRect = container.getBoundingClientRect();
            const computedStyle = window.getComputedStyle(canvas);
            const dpr = window.devicePixelRatio || 1;
            
            // Calculate available width (container minus padding)
            const containerPadding = 32; // 16px padding on each side from wrapper
            const availableWidth = containerRect.width - containerPadding;
            const cssHeight = parseInt(computedStyle.height);
            
            // Only resize if dimensions actually changed
            const currentWidth = parseInt(canvas.style.width);
            const currentHeight = parseInt(canvas.style.height);
            
            if (currentWidth === availableWidth && currentHeight === cssHeight) {
                return; // No need to resize
            }
            
            // Set canvas dimensions to use full available width
            canvas.width = availableWidth * dpr;
            canvas.height = cssHeight * dpr;
            
            const ctx = canvas.getContext('2d');
            ctx.scale(dpr, dpr);
            
            // Set display size to match container
            canvas.style.width = availableWidth + 'px';
            canvas.style.height = cssHeight + 'px';
            
            // Reapply drawing styles after resize
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            
            // Restore signature if it existed
            if (currentSignature) {
                const img = new Image();
                img.onload = () => {
                    ctx.drawImage(img, 0, 0, availableWidth, cssHeight);
                };
                img.src = currentSignature;
            }
        }, 100);
    }
    
    startDrawing(e) {
        this.isDrawing = true;
        const rect = this.signaturePadCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const ctx = this.signaturePadCanvas.getContext('2d');
        ctx.beginPath();
        ctx.moveTo(x, y);
    }
    
    draw(e) {
        if (!this.isDrawing) return;
        
        const rect = this.signaturePadCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        const ctx = this.signaturePadCanvas.getContext('2d');
        ctx.lineTo(x, y);
        ctx.stroke();
    }
    
    stopDrawing() {
        this.isDrawing = false;
        const ctx = this.signaturePadCanvas.getContext('2d');
        ctx.beginPath();
    }
    
    clearSignature() {
        const canvas = this.signaturePadCanvas;
        const ctx = canvas.getContext('2d');
        
        // Clear the entire canvas using its internal dimensions
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Reapply drawing styles
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
    }
    
    isSignatureEmpty() {
        const canvas = this.signaturePadCanvas;
        const ctx = canvas.getContext('2d');
        
        try {
            // Use the actual canvas internal dimensions
            const canvasWidth = canvas.width;
            const canvasHeight = canvas.height;
            
            if (canvasWidth === 0 || canvasHeight === 0) {
                return true; // Canvas not properly initialized
            }
            
            const pixelData = ctx.getImageData(0, 0, canvasWidth, canvasHeight);
            
            // Check if any pixel is not transparent
            for (let i = 3; i < pixelData.data.length; i += 4) {
                if (pixelData.data[i] !== 0) return false;
            }
            return true;
        } catch (error) {
            console.warn('Error checking if signature is empty:', error);
            return true; // Assume empty on error
        }
    }
    
    getSignatureData() {
        // Create a temporary canvas with white background for JPEG conversion
        const canvas = this.signaturePadCanvas;
        const tempCanvas = document.createElement('canvas');
        const tempCtx = tempCanvas.getContext('2d');
        
        // Set same dimensions as original canvas
        tempCanvas.width = canvas.width;
        tempCanvas.height = canvas.height;
        
        // Fill with white background (JPEG doesn't support transparency)
        tempCtx.fillStyle = '#ffffff';
        tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
        
        // Draw the original signature on top of white background
        tempCtx.drawImage(canvas, 0, 0);
        
        // Convert to JPEG with compression to reduce file size for PocketBase text field limits
        return tempCanvas.toDataURL('image/jpeg', 0.8);
    }
    
    initEventListeners() {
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
        
        // GDPR consent overlay handlers
        if (this.acceptGdprConsentBtn) {
            this.acceptGdprConsentBtn.addEventListener('click', () => {
                this.handleGdprAccept();
            });
        }
        
        if (this.declineGdprConsentBtn) {
            this.declineGdprConsentBtn.addEventListener('click', () => {
                this.handleGdprDecline();
            });
        }
        
        // PDF download buttons
        const pdfButtons = document.querySelectorAll('[data-pdf-download]');
        pdfButtons.forEach(button => {
            button.addEventListener('click', () => {
                this.downloadPdf();
            });
        });
        
        console.log(`📄 Attached PDF download listeners to ${pdfButtons.length} buttons`);
        
        // Resize canvas on window resize with debouncing
        let resizeTimeout;
        window.addEventListener('resize', () => {
            if (this.signaturePadCanvas) {
                clearTimeout(resizeTimeout);
                resizeTimeout = setTimeout(() => {
                    this.resizeCanvas();
                }, 250); // Debounce resize events
            }
        });
    }
    
    async fetchQuote() {
        try {
            console.log('🔧 Fetching quote:', this.quoteId);
            
            // Use public endpoint for quote viewing (no auth required)
            // This endpoint now uses NocoDB for data and PocketBase for users
            const response = await fetch(`/api/public/quotes/${this.quoteId}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                const errorData = await response.json().catch(() => ({}));
                if (response.status === 500 && errorData.error?.includes('NocoDB not configured')) {
                    throw new Error('Database not configured. Please contact support.');
                }
                throw new Error(`Failed to fetch quote: ${response.status} - ${errorData.error || 'Unknown error'}`);
            }
            
            const data = await response.json();
            this.quote = data.quote; // Extract quote from the response
            console.log('🔧 Quote loaded from NocoDB:', this.quote);
            
            // Check if quote is in draft status (withdrawn for editing)
            if (this.quote.status === 'draft') {
                console.log('🔧 Quote is in draft status - showing withdrawn message');
                this.showWithdrawn();
                return;
            }
            
            // Check if quote has expired
            if (this.isQuoteExpired(this.quote)) {
                console.log('🔧 Quote has expired - showing expired message');
                this.showExpired();
                return;
            }
            
            // Update company email in GDPR overlay if it's still visible
            this.setCompanyEmailInGdpr();
            
            // Note: checkSignatureStatus() is now called earlier in init()
            // Note: We skip marking quote as "viewed" for public access
            // since it requires authentication
            
            // Populate quote data
            this.populateQuoteData();
            
            // Show content
            this.hideLoading();
            
        } catch (error) {
            console.error('🔧 Error fetching quote:', error);
            this.showError('Quote not found or access denied. Please check the link and try again.');
        }
    }
    
    async markQuoteAsViewed() {
        try {
            await window.apiClient.updateRecord('quotes', this.quoteId, {
                status: 'viewed',
                viewed_at: new Date().toISOString()
            });
            this.quote.status = 'viewed';
        } catch (error) {
            console.warn('Could not mark quote as viewed:', error);
        }
    }
    
    async checkSignatureStatus() {
        try {
            // Check if there's already a signature for this quote using public endpoint
            console.log('🔧 Checking signature status for quote:', this.quoteId);
            
            const response = await fetch(`/api/public/quotes/${this.quoteId}/signatures`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                console.warn('🔧 Signature check failed, continuing without signature status');
                return false;
            }
            
            const signatures = await response.json();
            
            if (signatures && signatures.items && signatures.items.length > 0) {
                const signature = signatures.items[0];
                console.log('🔧 Quote is already signed:', signature);
                this.showAlreadySigned(signature);
                return true;
            }
            
            console.log('🔧 Quote is not yet signed');
            return false;
        } catch (error) {
            // Signature check is not critical for public view - continue without it
            console.warn('Signature collection not available or signature check failed:', error.message);
            console.log('Continuing without signature status check - quote will display normally');
            return false;
        }
    }
    
    populateQuoteData() {
        // Update page title with quote title and company name
        const quoteTitle = this.quote.title || 'Quote';
        const companyName = this.quote.expand?.company?.name || 'Company';
        document.title = `${quoteTitle} - ${companyName}`;
        document.getElementById('page-title').textContent = `${quoteTitle} - ${companyName}`;
        
        // Quote header info
        document.getElementById('quote-job-title').textContent = this.quote.title || 'Quote';
        document.getElementById('quote-number').textContent = this.quote.quote_number || '';
        document.getElementById('quote-issue-date').textContent = this.formatDate(this.quote.quote_date);
        document.getElementById('quote-expiry-date').textContent = this.formatDate(this.quote.expiry_date);
        
        // Client information
        if (this.quote.expand && this.quote.expand.client) {
            const client = this.quote.expand.client;
            document.getElementById('quote-client-name').textContent = `To: ${client.name || ''}`;
            document.getElementById('quote-client-address').textContent = client.address || '';
            
            // Pre-fill signer email if available
            if (this.signerEmailInput && client.email) {
                this.signerEmailInput.value = client.email;
            }
        }
        
        // Company information
        if (this.quote.expand && this.quote.expand.company) {
            const company = this.quote.expand.company;
            document.getElementById('quote-company-name').textContent = company.name || '';
            document.getElementById('quote-company-address').textContent = company.address || '';
            
            // Company logo
            const logoImg = document.getElementById('quote-company-logo');
            if (company.company_logo) {
                // Use NocoDB file URL if available, otherwise fallback to PocketBase
                let logoUrl;
                if (window.nocodbClient && window.nocodbClient.apiKey) {
                    logoUrl = window.nocodbClient.getFileUrl('companies', company.id, company.company_logo);
                } else {
                    logoUrl = window.apiClient.getFileUrl('companies', company.id, company.company_logo);
                }
                
                // Handle logo loading errors gracefully
                logoImg.onload = () => {
                    logoImg.style.display = 'block';
                };
                logoImg.onerror = () => {
                    console.warn('Company logo failed to load:', logoUrl);
                    logoImg.style.display = 'none';
                };
                logoImg.src = logoUrl;
            } else {
                logoImg.style.display = 'none';
            }
        }
        
        // Company contact information
        const phoneElement = document.getElementById('quote-user-phone');
        const emailElement = document.getElementById('quote-company-email');
        
        if (this.quote.expand && this.quote.expand.company) {
            const company = this.quote.expand.company;
            
            // Update phone - prioritize company phone, fallback to user phone, then generic message
            if (company.company_phone) {
                phoneElement.textContent = company.company_phone;
            } else if (this.quote.expand.created_by?.phone) {
                phoneElement.textContent = this.quote.expand.created_by.phone;
            } else {
                const companyName = company.name || 'our company';
                phoneElement.textContent = `Contact ${companyName} for details`;
            }
            
            // Update email - prioritize company email, fallback to user email
            if (emailElement) {
                if (company.company_email) {
                    emailElement.textContent = company.company_email;
                } else if (this.quote.expand.created_by?.email) {
                    emailElement.textContent = this.quote.expand.created_by.email;
                } else {
                    emailElement.textContent = 'Contact email not available';
                }
            }
        }
        
        // Project description
        const projectDesc = document.getElementById('quote-project-description');
        if (this.quote.project_description) {
            projectDesc.innerHTML = this.quote.project_description;
        } else {
            projectDesc.textContent = 'No project description provided.';
        }
        
        // Terms and conditions
        const termsDiv = document.getElementById('quote-terms-conditions');
        if (this.quote.terms_conditions) {
            termsDiv.innerHTML = this.quote.terms_conditions;
        } else {
            termsDiv.textContent = 'Standard terms and conditions apply.';
                }
        
        // Line items
        this.populateLineItems();
        
        // Attachments
        this.populateAttachments();
        
      }
    
    populateLineItems() {
        const lineItemsContainer = document.getElementById('line-items-body');
        const lineItemsSection = document.getElementById('quote-line-items-section');
        const summarySection = document.getElementById('line-items-summary');
        
        if (!lineItemsContainer) return;
        
        console.log('🔧 QuoteView: Populating line items...');
        
        // Parse line items
        let lineItems = [];
        if (this.quote.line_items) {
            try {
                // Check if line_items is already an array or needs parsing
                if (Array.isArray(this.quote.line_items)) {
                    lineItems = this.quote.line_items;
                } else if (typeof this.quote.line_items === 'string') {
                    lineItems = JSON.parse(this.quote.line_items);
                }
                console.log('🔧 QuoteView: Line items loaded:', lineItems.length, 'items');
            } catch (parseError) {
                console.error('🔧 QuoteView: Failed to parse line items:', parseError);
                lineItems = [];
            }
        }
        
        // Clear container
        lineItemsContainer.innerHTML = '';
        
        if (lineItems.length === 0) {
            // Hide line items section if no items
            if (lineItemsSection) lineItemsSection.style.display = 'none';
            if (summarySection) summarySection.style.display = 'none';
            return;
        }
        
                          // Check if any line items have discount > 0
        const hasDiscounts = lineItems.some(item => (parseFloat(item.discount) || 0) > 0);
        
        // Show line items section
        if (lineItemsSection) lineItemsSection.style.display = 'block';
        
        lineItems.forEach((item) => {
            const row = document.createElement('div');
            row.className = 'line-item-row line-items-grid';
            
            // Use correct camelCase field names from PocketBase
            const quantity = parseFloat(item.quantity) || 0;
            const unitPrice = parseFloat(item.unitPrice) || 0;
            const discount = parseFloat(item.discount) || 0;
            const vatRate = parseFloat(item.vatRate) || 0;
            
            // Calculate line totals (since they're not pre-calculated in line items)
            const lineSubtotal = quantity * unitPrice * (1 - discount / 100);
            const lineVat = lineSubtotal * (vatRate / 100);
            const lineTotal = lineSubtotal + lineVat;
          
          // Create item name with description
          let itemContent = `<div class="line-name-display">${item.name || 'Item'}</div>`;
          if (item.description) {
              itemContent += `<div class="line-description-display">${item.description}</div>`;
          }
          
          // Create discount display (only show if not 0%)
          const discountDisplay = discount > 0 ? `${discount}%` : '';
          
                        row.innerHTML = `
                <div class="line-items-col-name">${itemContent}</div>
                <div class="line-items-col-qty">${quantity} ${item.unit || ''}</div>
                <div class="line-items-col-price">${this.formatCurrency(unitPrice)}</div>
                <div class="line-items-col-vat">${this.formatCurrency(lineVat)}</div>
                <div class="line-items-col-discount">${discountDisplay}</div>
                <div class="line-items-col-total">${this.formatCurrency(lineTotal)}</div>
                <div class="line-items-col-actions"><!-- Empty actions column --></div>
            `;
          
                        lineItemsContainer.appendChild(row);
        });
        
        // Hide/show discount column based on whether discounts exist
        const discountElements = document.querySelectorAll('.line-items-col-discount');
        discountElements.forEach(el => {
            el.style.display = hasDiscounts ? 'block' : 'none';
        });

        // Adjust grid template columns based on discount visibility
        const gridElements = document.querySelectorAll('.line-items-grid, .line-items-table-header');
        gridElements.forEach(el => {
            if (hasDiscounts) {
                // 7 columns: Name, QTY, Price, VAT, Discount, Total, Actions
                el.style.gridTemplateColumns = '1.4fr 0.5fr 0.8fr 0.8fr 0.6fr 0.8fr 0';
            } else {
                // 6 columns: Name, QTY, Price, VAT, Total, Actions (no Discount)  
                el.style.gridTemplateColumns = '1.4fr 0.5fr 0.8fr 0.8fr 0.8fr 0';
            }
        });
          
          // Update totals using quote-level totals from database
          const quoteSubtotal = parseFloat(this.quote.total_ex_vat) || 0;
          const quoteVat = parseFloat(this.quote.vat_amount) || 0;
          const quoteTotal = parseFloat(this.quote.total_inc_vat) || 0;
          this.updateTotals(quoteSubtotal, quoteVat, quoteTotal);
    }
    
    updateTotals(subtotal, vat, total) {
        const summarySection = document.getElementById('line-items-summary');
        const subtotalElement = document.getElementById('subtotal-amount');
        const vatElement = document.getElementById('vat-amount');
        const totalElement = document.getElementById('total-amount');
        
        // Show summary section
        if (summarySection) {
            summarySection.style.display = 'flex';
        }
        
        if (subtotalElement) {
            subtotalElement.textContent = this.formatCurrency(subtotal);
        }
        
        if (vatElement) {
            vatElement.textContent = this.formatCurrency(vat);
        }
        
        if (totalElement) {
            totalElement.textContent = this.formatCurrency(total);
        }
        
        // PDF mode optimizations
        if (this.isPdfMode) {
            this.optimizeForPdf();
        }
    }
    
    optimizeForPdf() {
        console.log('📄 Optimizing quote view for PDF generation');
        
        // Hide elements not needed in PDF
        const elementsToHide = [
            '.gdpr-consent-overlay',
            '.customer-actions',
            '.signature-section',
            '#error-state',
            '#loading-state',
            '#withdrawn-state',
            '#expired-state'
        ];
        
        elementsToHide.forEach(selector => {
            const elements = document.querySelectorAll(selector);
            elements.forEach(element => {
                if (element) {
                    element.style.display = 'none';
                }
            });
        });
        
        // Add PDF-specific styling to body
        document.body.classList.add('pdf-mode');
        
        // Ensure quote content is visible
        if (this.quoteContent) {
            this.quoteContent.style.display = 'block';
        }
        
        console.log('📄 PDF optimization complete');
    }

    populateAttachments() {
        const attachmentsElement = document.getElementById('quote-attachments-list');
        const attachmentsSection = document.getElementById('quote-attachments-section');
        
        console.log('🔧 QuoteView: Populating attachments...', {
            hasElement: !!attachmentsElement,
            hasSection: !!attachmentsSection,
            attachments: this.quote.attachments || 'None',
            attachmentsCount: this.quote.attachments?.length || 0
        });
        
        if (attachmentsElement) {
            const attachments = this.quote.attachments || [];
            
            if (attachments.length > 0) {
                console.log('🔧 QuoteView: Rendering', attachments.length, 'attachments');
                
                // Clear container
                attachmentsElement.innerHTML = '';
                
                // Create attachment items
                attachments.forEach(filename => {
                    // Use NocoDB file URL if available, otherwise fallback to PocketBase
                    let fileUrl;
                    if (window.nocodbClient && window.nocodbClient.apiKey) {
                        fileUrl = window.nocodbClient.getFileUrl('quotes', this.quote.id, filename);
                    } else {
                        fileUrl = window.apiClient.getFileUrl('quotes', this.quote.id, filename);
                    }
                    const fileSize = this.getFileSizeDisplay(''); // We don't have size info from PocketBase
                    const fileIcon = this.getFileIcon(filename);
                    
                    const attachmentItem = document.createElement('a');
                    attachmentItem.className = 'attachment-quote-item';
                    attachmentItem.href = fileUrl;
                    attachmentItem.target = '_blank';
                    attachmentItem.rel = 'noopener noreferrer';
                    
                    attachmentItem.innerHTML = `
                        <div class="attachment-quote-icon">
                            <i class="${fileIcon}"></i>
                        </div>
                        <div class="attachment-quote-details">
                            <div class="attachment-quote-name">${filename}</div>
                            <div class="attachment-quote-size">${fileSize}</div>
                        </div>
                        <div class="attachment-quote-download">
                            <i class="fas fa-download"></i>
                        </div>
                    `;
                    
                    attachmentsElement.appendChild(attachmentItem);
                });
                
                // Show attachments section
                if (attachmentsSection) attachmentsSection.style.display = 'block';
                
            } else {
                console.log('🔧 QuoteView: Hiding attachments section (no attachments)');
                // Hide section if no attachments
                if (attachmentsSection) attachmentsSection.style.display = 'none';
            }
        } else {
            console.warn('🔧 QuoteView: Attachments element not found!');
        }
    }
    
    getFileIcon(filename) {
        if (!filename) return 'fas fa-file';
        
        const extension = filename.toLowerCase().split('.').pop();
        
        switch (extension) {
            case 'pdf':
                return 'fas fa-file-pdf';
            case 'doc':
            case 'docx':
                return 'fas fa-file-word';
            case 'xls':
            case 'xlsx':
                return 'fas fa-file-excel';
            case 'ppt':
            case 'pptx':
                return 'fas fa-file-powerpoint';
            case 'jpg':
            case 'jpeg':
            case 'png':
            case 'gif':
            case 'bmp':
            case 'svg':
                return 'fas fa-file-image';
            case 'zip':
            case 'rar':
            case '7z':
                return 'fas fa-file-archive';
            case 'txt':
                return 'fas fa-file-alt';
            default:
                return 'fas fa-file';
        }
    }
    
    getFileSizeDisplay(size) {
        // Since PocketBase doesn't provide file size in the filename list,
        // we'll just show "Download" as placeholder
        return 'Click to download';
    }

    async handleSignQuote() {
        try {
            // Validate form
            if (!this.validateSignatureForm()) {
                return;
            }
            
            // Check if signature is empty
            if (this.isSignatureEmpty()) {
                alert('Please provide your signature before submitting.');
                return;
            }
            
            // Disable button and show loading
            this.signQuoteBtn.disabled = true;
            this.signQuoteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Signing...';
            
            // Get signature data
            const signatureData = this.getSignatureData();
            
            // Samle juridisk audit trail data
            console.log('🔍 Collecting legal audit trail data...');
            
            // Generer document hash for integritet
            const documentHash = await this.generateDocumentHash();
            
            // Samle browser fingerprint
            const browserFingerprint = this.collectBrowserFingerprint();
            
            // Samle timezone og locale informasjon
            const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
            const locale = navigator.language || 'unknown';
            const screenResolution = `${screen.width}x${screen.height}`;
            
            console.log('🔒 Legal audit data collected:', {
                document_hash_length: documentHash.length,
                browser_fingerprint_keys: Object.keys(browserFingerprint).length,
                timezone,
                locale,
                screen_resolution: screenResolution
            });
            
            // Create signature record med full juridisk audit trail
            const signatureRecord = {
                quote_id: this.quoteId,
                signature_data: signatureData,
                signed_at: new Date().toISOString(),
                signer_email: this.signerEmailInput.value.trim(),
                signer_name: this.signerNameInput.value.trim(),
                // Juridiske audit trail felter
                document_hash: documentHash,
                browser_fingerprint: browserFingerprint,
                timezone: timezone,
                screen_resolution: screenResolution,
                locale: locale
            };
            
            // Use public signature endpoint (no auth required)
            const signatureResponse = await fetch('/api/public/signatures', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(signatureRecord)
            });
            
            if (!signatureResponse.ok) {
                const errorData = await signatureResponse.json().catch(() => ({}));
                throw new Error(errorData.error || 'Failed to create signature');
            }
            
            const result = await signatureResponse.json();
            console.log('✅ Signature created successfully with legal audit trail:', {
                signature_id: result.id,
                quote_id: result.quote_id,
                signer_name: result.signer_name,
                ip_address: result.ip_address,
                timezone: result.timezone,
                document_hash_verified: !!result.document_hash,
                browser_fingerprint_collected: !!result.browser_fingerprint,
                signed_at: result.signed_at
            });
            
            // Update local state
            this.quote.status = 'accepted';
            
            // Show already signed state with the new signature data
            const newSignatureData = {
                signer_name: this.signerNameInput.value.trim(),
                signer_email: this.signerEmailInput.value.trim(),
                signed_at: new Date().toISOString(),
                signature_data: this.getSignatureData()
            };
            
            this.showAlreadySigned(newSignatureData);
            
        } catch (error) {
            console.error('Error signing quote:', error);
            alert('Failed to sign quote. Please try again or contact support.');
        } finally {
            // Re-enable button
            this.signQuoteBtn.disabled = false;
            this.signQuoteBtn.innerHTML = '<i class="fas fa-signature"></i> Sign & Accept';
        }
    }
    
    /**
     * Samler browser fingerprinting data for juridisk audit trail
     */
    collectBrowserFingerprint() {
        try {
            return {
                user_agent: navigator.userAgent || 'unknown',
                platform: navigator.platform || 'unknown',
                language: navigator.language || 'unknown',
                languages: navigator.languages ? navigator.languages.join(',') : 'unknown',
                screen_resolution: `${screen.width}x${screen.height}`,
                available_screen: `${screen.availWidth}x${screen.availHeight}`,
                color_depth: screen.colorDepth || 'unknown',
                pixel_ratio: window.devicePixelRatio || 1,
                timezone_offset: new Date().getTimezoneOffset(),
                local_storage: !!window.localStorage,
                session_storage: !!window.sessionStorage,
                cookies_enabled: navigator.cookieEnabled || false,
                do_not_track: navigator.doNotTrack || 'unspecified',
                hardware_concurrency: navigator.hardwareConcurrency || 'unknown',
                max_touch_points: navigator.maxTouchPoints || 0,
                viewport: `${window.innerWidth}x${window.innerHeight}`,
                collected_at: new Date().toISOString()
            };
        } catch (error) {
            console.warn('Failed to collect browser fingerprint:', error);
            return {
                error: 'Failed to collect fingerprint',
                collected_at: new Date().toISOString()
            };
        }
    }

    /**
     * Genererer SHA-256 hash av quote innhold for document integrity
     */
    async generateDocumentHash() {
        try {
            // Samle kritisk innhold som definerer dokumentets integritet
            const contentToHash = {
                quote_id: this.quote.id,
                quote_number: this.quote.quote_number,
                title: this.quote.title,
                client_name: this.quote.expand?.client?.name || '',
                company_name: this.quote.expand?.company?.name || '',
                quote_date: this.quote.quote_date,
                expiry_date: this.quote.expiry_date,
                total_ex_vat: this.quote.total_ex_vat,
                total_inc_vat: this.quote.total_inc_vat,
                vat_amount: this.quote.vat_amount,
                currency: this.quote.currency,
                line_items: this.quote.line_items,
                project_description: this.quote.project_description,
                terms_conditions: this.quote.terms_conditions,
                hash_created_at: new Date().toISOString()
            };
            
            // Konverter til normalisert JSON string
            const jsonString = JSON.stringify(contentToHash, null, 0);
            
            // Generer SHA-256 hash
            const encoder = new TextEncoder();
            const data = encoder.encode(jsonString);
            const hashBuffer = await crypto.subtle.digest('SHA-256', data);
            const hashArray = Array.from(new Uint8Array(hashBuffer));
            const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
            
            console.log('🔒 Document hash generated:', {
                content_length: jsonString.length,
                hash: hashHex.substring(0, 16) + '...',
                full_hash_length: hashHex.length
            });
            
            return hashHex;
            
        } catch (error) {
            console.error('Failed to generate document hash:', error);
            return 'hash_generation_failed_' + Date.now();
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
            alert('Please agree to the terms and conditions before signing');
            this.consentCheckbox.focus();
            return false;
        }
        
        // GDPR consent is now handled at page load, so no need to check here
        
        return true;
    }
    
    /**
     * Check if GDPR consent was previously given
     */
    checkGdprConsent() {
        try {
            const consent = localStorage.getItem('byggcrm_gdpr_consent');
            const consentTimestamp = localStorage.getItem('byggcrm_gdpr_consent_timestamp');
            
            if (!consent || !consentTimestamp) {
                return false;
            }
            
            // Check if consent is older than 30 days (optional refresh period)
            const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
            if (parseInt(consentTimestamp) < thirtyDaysAgo) {
                console.log('🛡️ GDPR consent expired (>30 days), requesting new consent');
                return false;
            }
            
            return consent === 'accepted';
        } catch (error) {
            console.warn('Error checking GDPR consent:', error);
            return false;
        }
    }
    
    /**
     * Show GDPR consent overlay
     */
    showGdprConsentOverlay() {
        if (this.gdprConsentOverlay) {
            this.gdprConsentOverlay.style.display = 'flex';
            // Prevent body scrolling when overlay is open
            document.body.classList.add('gdpr-overlay-open');
            console.log('🛡️ GDPR consent overlay shown');
        }
    }
    
    /**
     * Hide GDPR consent overlay
     */
    hideGdprConsentOverlay() {
        if (this.gdprConsentOverlay) {
            this.gdprConsentOverlay.style.display = 'none';
            // Restore body scrolling
            document.body.classList.remove('gdpr-overlay-open');
            console.log('🛡️ GDPR consent overlay hidden');
        }
    }
    
    /**
     * Handle GDPR consent acceptance
     */
    async handleGdprAccept() {
        try {
            // Store consent in localStorage
            localStorage.setItem('byggcrm_gdpr_consent', 'accepted');
            localStorage.setItem('byggcrm_gdpr_consent_timestamp', Date.now().toString());
            
            console.log('🛡️ GDPR consent accepted and stored');
            
            // Hide overlay and proceed with quote loading
            this.hideGdprConsentOverlay();
            await this.proceedAfterGdprConsent();
            
        } catch (error) {
            console.error('Error handling GDPR accept:', error);
            alert('Error saving consent. Please try again.');
        }
    }
    
    /**
     * Handle GDPR consent decline
     */
    handleGdprDecline() {
        console.log('🛡️ GDPR consent declined - redirecting away');
        
        // Show decline message and redirect
        alert('To view this quote, consent to data collection is required for legal signature verification. You will be redirected away from this page.');
        
        // Redirect to a generic page or close window
        window.location.href = 'about:blank';
    }
    
    /**
     * Set company email in GDPR overlay
     */
    setCompanyEmailInGdpr() {
        const companyEmailElement = document.getElementById('company-email');
        
        console.log('🛡️ setCompanyEmailInGdpr called:', {
            hasElement: !!companyEmailElement,
            hasQuote: !!this.quote,
            hasExpand: !!this.quote?.expand,
            companyEmail: this.quote?.expand?.company?.company_email,
            userEmail: this.quote?.expand?.created_by?.email
        });
        
        if (companyEmailElement) {
            let email = 'support@byggvekst.no'; // fallback
            
            if (this.quote?.expand?.company?.company_email) {
                email = this.quote.expand.company.company_email;
            } else if (this.quote?.expand?.created_by?.email) {
                email = this.quote.expand.created_by.email;
            }
            
            companyEmailElement.textContent = email;
            console.log('🛡️ Company email set in GDPR overlay:', email);
        } else {
            console.warn('🛡️ Company email element not found or quote data not available');
        }
    }

    /**
     * Load quote content for preview (visible through transparent overlay)
     */
    async loadQuoteForPreview() {
        try {
            // Show loading state
            if (this.loadingState) {
                this.loadingState.style.display = 'block';
            }
            
            // Fetch quote data (no auth required for public access)
            await this.fetchQuote();
            
            // Note: We don't handle tracking here yet (only after GDPR consent)
            
        } catch (error) {
            console.error('Error loading quote for preview:', error);
            this.showError('Failed to load quote: ' + error.message);
        }
    }

    /**
     * Enable full quote access after GDPR consent
     */
    async enableFullQuoteAccess() {
        try {
            // Hide GDPR consent overlay if it's showing
            this.hideGdprConsentOverlay();
            
            // Check for tracking parameter and log if present (now that we have consent)
            await this.handleTracking();
            
            console.log('🛡️ Full quote access enabled with tracking');
            
        } catch (error) {
            console.warn('Error enabling full quote access:', error);
            // Non-critical error, quote should still work
        }
    }

    /**
     * Proceed with quote loading after GDPR consent is given
     */
    async proceedAfterGdprConsent() {
        try {
            // Enable tracking and full access
            await this.enableFullQuoteAccess();
            
        } catch (error) {
            console.error('Error proceeding after GDPR consent:', error);
            // Quote content already loaded, so this is non-critical
        }
    }
    
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }
    
    showSignatureSuccess() {
        this.signatureForm.style.display = 'none';
        this.signatureSuccess.style.display = 'block';
        
        // Scroll to success message
        this.signatureSuccess.scrollIntoView({ behavior: 'smooth' });
    }
    
    showAlreadySigned(signature) {
        this.signatureForm.style.display = 'none';
        this.alreadySigned.style.display = 'block';
        
        // Populate signature info
        document.getElementById('signed-by-name').textContent = signature.signer_name || 'Unknown';
        document.getElementById('signed-by-email').textContent = signature.signer_email || 'Not provided';
        document.getElementById('signed-date').textContent = this.formatDate(signature.signed_at);
        
        // Display the actual signature image
        const signatureImg = document.getElementById('signed-signature-image');
        if (signature.signature_data) {
            console.log('🔧 Loading signature image, data length:', signature.signature_data.length);
            console.log('🔧 Signature data preview:', signature.signature_data.substring(0, 50) + '...');
            
            signatureImg.onload = () => {
                console.log('✅ Signature image loaded successfully');
                signatureImg.style.display = 'block';
            };
            signatureImg.onerror = (error) => {
                console.error('❌ Failed to load signature image:', error);
                signatureImg.style.display = 'none';
            };
            
            signatureImg.src = signature.signature_data;
        } else {
            console.warn('⚠️ No signature data found');
            signatureImg.style.display = 'none';
        }
        
        // Scroll to already signed section smoothly
        setTimeout(() => {
            this.alreadySigned.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
    }
    
    formatCurrency(amount) {
        const currency = this.quote?.currency || 'NOK';
        return new Intl.NumberFormat('no-NO', {
            style: 'currency',
            currency: currency,
            minimumFractionDigits: 2
        }).format(amount || 0);
    }
    
    formatDate(dateString) {
        if (!dateString) return '';
        
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('no-NO', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
            });
        } catch (error) {
            return dateString;
        }
    }
    
    showError(message) {
        this.hideLoading();
        if (this.errorMessage) this.errorMessage.textContent = message;
        if (this.errorState) this.errorState.style.display = 'block';
        if (this.withdrawnState) this.withdrawnState.style.display = 'none';
        if (this.expiredState) this.expiredState.style.display = 'none';
        if (this.quoteContent) this.quoteContent.style.display = 'none';
    }
    
    showWithdrawn() {
        console.log('🔧 Showing withdrawn state for draft quote');
        this.hideLoading();
        
        // Update contact email in withdrawn message
        this.setWithdrawnContactEmail();
        
        // Show withdrawn state, hide others
        if (this.withdrawnState) this.withdrawnState.style.display = 'block';
        if (this.errorState) this.errorState.style.display = 'none';
        if (this.quoteContent) this.quoteContent.style.display = 'none';
        
        // Hide GDPR overlay if showing
        this.hideGdprConsentOverlay();
    }
    
    setWithdrawnContactEmail() {
        const contactEmailElement = document.getElementById('withdrawn-contact-email');
        
        if (contactEmailElement) {
            let email = 'support@byggvekst.no'; // fallback
            
            if (this.quote?.expand?.company?.company_email) {
                email = this.quote.expand.company.company_email;
            } else if (this.quote?.expand?.created_by?.email) {
                email = this.quote.expand.created_by.email;
            }
            
            contactEmailElement.textContent = email;
            console.log('🔧 Contact email set in withdrawn message:', email);
        }
    }
    
    /**
     * Check if a quote has expired based on its expiry_date
     * @param {Object} quote - The quote object with expiry_date
     * @returns {boolean} - True if quote has expired
     */
    isQuoteExpired(quote) {
        if (!quote || !quote.expiry_date) {
            return false; // No expiry date means it doesn't expire
        }
        
        const now = new Date();
        const expiryDate = new Date(quote.expiry_date);
        
        // Set time to end of day for expiry date (23:59:59)
        expiryDate.setHours(23, 59, 59, 999);
        
        const isExpired = now > expiryDate;
        console.log('🔧 Quote expiry check:', {
            now: now.toISOString(),
            expiryDate: expiryDate.toISOString(),
            isExpired: isExpired
        });
        
        return isExpired;
    }
    
    showExpired() {
        console.log('🔧 Showing expired state for expired quote');
        this.hideLoading();
        
        // Update contact email and expiry date in expired message
        this.setExpiredContactEmail();
        this.setExpiredDate();
        
        // Show expired state, hide others
        if (this.expiredState) this.expiredState.style.display = 'block';
        if (this.errorState) this.errorState.style.display = 'none';
        if (this.withdrawnState) this.withdrawnState.style.display = 'none';
        if (this.quoteContent) this.quoteContent.style.display = 'none';
        
        // Hide GDPR overlay if showing
        this.hideGdprConsentOverlay();
    }
    
    setExpiredContactEmail() {
        const contactEmailElement = document.getElementById('expired-contact-email');
        const emailBtnElement = document.getElementById('expired-email-btn');
        
        if (contactEmailElement) {
            let email = 'support@byggvekst.no'; // fallback
            
            if (this.quote?.expand?.company?.company_email) {
                email = this.quote.expand.company.company_email;
            } else if (this.quote?.expand?.created_by?.email) {
                email = this.quote.expand.created_by.email;
            }
            
            contactEmailElement.textContent = email;
            
            // Update email button href
            if (emailBtnElement) {
                const subject = `Request for Updated Quote - ${this.quote.quote_number || 'Quote'}`;
                const body = `Hello,\n\nI would like to request an updated quote for the project: ${this.quote.title || 'Project'}\n\nThe original quote (${this.quote.quote_number || 'Quote'}) has expired and I would like to proceed with current pricing.\n\nThank you.`;
                emailBtnElement.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
            }
            
            console.log('🔧 Contact email set in expired message:', email);
        }
    }
    
    setExpiredDate() {
        const expiredDateElement = document.getElementById('expired-date');
        
        if (expiredDateElement && this.quote?.expiry_date) {
            const expiryDate = new Date(this.quote.expiry_date);
            const formattedDate = expiryDate.toLocaleDateString('en-GB', {
                day: '2-digit',
                month: 'long',
                year: 'numeric'
            });
            expiredDateElement.textContent = formattedDate;
            console.log('🔧 Expiry date set in expired message:', formattedDate);
        }
    }
    
    hideLoading() {
        if (this.loadingState) this.loadingState.style.display = 'none';
        if (this.withdrawnState) this.withdrawnState.style.display = 'none';
        if (this.expiredState) this.expiredState.style.display = 'none';
        if (this.quoteContent) this.quoteContent.style.display = 'block';
        
        // Resize canvas after content is shown to ensure proper dimensions
        setTimeout(() => {
            if (this.signaturePadCanvas) {
                this.resizeCanvas();
            }
        }, 200);
    }

    async handleTracking() {
        const urlParams = new URLSearchParams(window.location.search);
        const trackingToken = urlParams.get('t');

        if (trackingToken) {
            console.log('🔧 Tracking token found in URL:', trackingToken);
            try {
                // Log the tracking event via public API (no auth required)
                const response = await fetch(`/api/public/quotes/${this.quoteId}/track-open`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        tracking_token: trackingToken,
                        user_agent: navigator.userAgent,
                        opened_at: new Date().toISOString()
                    })
                });
                
                if (response.ok) {
                    console.log('🔧 Tracking event logged: quote_opened');
                } else {
                    console.warn('🔧 Tracking response not ok:', response.status);
                }
            } catch (error) {
                console.warn('🔧 Failed to log tracking event:', error);
            }
        }
    }

    /**
     * Download PDF of the quote using the template-based PDF generator
     */
    async downloadPdf() {
        try {
            console.log('📄 Starting PDF download for quote:', this.quoteId);
            
            // Get print buttons to show loading state
            const printButtons = document.querySelectorAll('[data-pdf-download]');
            
            printButtons.forEach(btn => {
                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating PDF...';
                }
            });
            
            // Make request to PDF endpoint
            const response = await fetch(`/api/public/quotes/${this.quoteId}/pdf`, {
                method: 'GET',
                headers: {
                    'Accept': 'application/pdf'
                }
            });
            
            if (!response.ok) {
                // Try to get error message, but handle both JSON and text responses
                let errorMessage = 'Failed to generate PDF';
                try {
                    const errorData = await response.json();
                    errorMessage = errorData.error || errorMessage;
                } catch {
                    errorMessage = await response.text() || errorMessage;
                }
                throw new Error(errorMessage);
            }
            
            // Verify response is actually a PDF
            const contentType = response.headers.get('Content-Type');
            if (!contentType || !contentType.includes('application/pdf')) {
                throw new Error('Server did not return a valid PDF file');
            }
            
            // Get PDF blob
            const blob = await response.blob();
            
            // Extract filename from Content-Disposition header
            const contentDisposition = response.headers.get('Content-Disposition');
            let filename = `quote-${this.quote?.quote_number || this.quoteId}.pdf`; // fallback
            
            if (contentDisposition) {
                const filenameMatch = contentDisposition.match(/filename="(.+)"/);
                if (filenameMatch && filenameMatch[1]) {
                    filename = filenameMatch[1];
                }
            }
            
            // Create download link
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = filename; // Use backend filename but force download
            document.body.appendChild(a);
            a.click();
            
            // Cleanup
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            
            console.log('✅ PDF downloaded successfully');
            
        } catch (error) {
            console.error('❌ Error downloading PDF:', error);
            this.showError('Failed to download PDF: ' + error.message);
        } finally {
            // Reset button states
            const printButtons = document.querySelectorAll('[data-pdf-download]');
            
            printButtons.forEach(btn => {
                if (btn) {
                    btn.disabled = false;
                    // Restore original button content based on context
                    const icon = '<i class="fas fa-download"></i>';
                    if (btn.textContent.includes('Signed')) {
                        btn.innerHTML = `${icon} Download Signed Quote`;
                    } else {
                        btn.innerHTML = `${icon} Download`;
                    }
                }
            });
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new QuoteViewPage();
}); 