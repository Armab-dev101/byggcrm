/**
 * Quote Preview Page - Standalone Implementation
 * Displays a read-only professional quote preview with complete data
 */

class QuotePreviewPage {
    constructor() {
        this.quoteId = null;
        this.quote = null;
        
        // Elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.previewContent = document.getElementById('preview-content');
        this.errorMessage = document.getElementById('error-message');
        
        // Signature elements
        this.signatureForm = document.getElementById('signature-form');
        this.alreadySigned = document.getElementById('already-signed');
        
        this.init();
    }
    
    async init() {
        try {
            console.log('🔧 QuotePreview: Starting initialization...');
            
            // Wait for authentication
            console.log('🔧 QuotePreview: Waiting for authentication...');
            await window.authManager.checkAuth();
            console.log('🔧 QuotePreview: Authentication ready');
            
            // Get quote ID from URL
            this.quoteId = this.getQuoteIdFromUrl();
            console.log('🔧 QuotePreview: Quote ID from URL:', this.quoteId);
            
            if (!this.quoteId) {
                throw new Error('No quote ID provided in URL. Please check the URL format: ?id=QUOTE_ID');
            }
            
            // Load quote data
            console.log('🔧 QuotePreview: Loading quote data...');
            await this.loadQuoteData();
            console.log('🔧 QuotePreview: Quote data loaded successfully');
            
            // Populate preview
            console.log('🔧 QuotePreview: Populating preview...');
            this.populatePreview();
            
            // Check signature status
            console.log('🔧 QuotePreview: Checking signature status...');
            await this.checkSignatureStatus();
            
            // Initialize event listeners
            this.initEventListeners();
            
            // Show content
            console.log('🔧 QuotePreview: Showing content');
            this.showContent();
            
        } catch (error) {
            console.error('🔧 QuotePreview: Failed to initialize:', error);
            this.showError(error.message);
        }
    }
    

    
    getQuoteIdFromUrl() {
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('id') || window.location.pathname.split('/').pop();
    }
    
    async loadQuoteData() {
        try {
            console.log('🔧 QuotePreview: Fetching quote with ID:', this.quoteId);
            
            // Check if apiClient is available
            if (!window.apiClient) {
                throw new Error('API client not available. Please check if authentication is working.');
            }
            
            // Fetch quote with expanded relations
            this.quote = await window.apiClient.getRecord('quotes', this.quoteId, {
                expand: 'client,company'
            });
            
            console.log('🔧 QuotePreview: Quote loaded successfully:', this.quote);
            

            
        } catch (error) {
            console.error('🔧 QuotePreview: Failed to load quote data:', error);
            
            // Provide more specific error messages
            if (error.status === 404) {
                throw new Error(`Quote with ID "${this.quoteId}" was not found. It may have been deleted or you don't have permission to view it.`);
            } else if (error.status === 403) {
                throw new Error('Access denied. You don\'t have permission to view this quote.');
            } else if (error.status === 401) {
                throw new Error('Authentication failed. Please log in again.');
            } else {
                throw new Error(`Failed to load quote: ${error.message || 'Unknown error occurred'}`);
            }
        }
    }
    
    populatePreview() {
        console.log('🔧 QuotePreview: Starting to populate preview with quote data:', {
            title: this.quote.title,
            project_description: this.quote.project_description ? 'Present' : 'Missing',
            terms_conditions: this.quote.terms_conditions ? 'Present' : 'Missing',
            line_items: this.quote.line_items ? 'Present' : 'Missing'
        });
        
        // Update document title and page title element
        const jobTitle = this.quote.title || this.quote.job_title || 'Quote';
        document.title = `${jobTitle} - ByggCRM`;
        
        const pageTitleElement = document.getElementById('page-title');
        if (pageTitleElement) {
            pageTitleElement.textContent = `${jobTitle} - ByggCRM`;
        }
        
        // Populate header information
        this.populateHeader();
        
        // Populate metadata
        this.populateMetadata();
        
        // Populate content sections
        this.populateJobDescription();
        this.populateLineItems();
        this.populateTerms();
        this.populateAttachments();
        
        // Update company branding
        this.updateCompanyBranding();
        
        // Update action buttons based on quote status
        this.updateActionButtons();
    }
    
    // Quote status and editing restriction methods
    isQuoteEditable() {
        const status = this.quote?.status || 'draft';
        // Only draft quotes are fully editable/sendable
        return status === 'draft';
    }
    
    canSendQuote() {
        const status = this.quote?.status || 'draft';
        // Can only send draft quotes
        return status === 'draft';
    }
    
    isQuoteLocked() {
        const status = this.quote?.status || 'draft';
        // Quote is locked if accepted or rejected (permanently locked)
        return status === 'accepted' || status === 'rejected';
    }
    
    getStatusDisplayInfo(status) {
        const statusMap = {
            'draft': { label: 'Draft', class: 'status-draft', icon: 'fas fa-edit' },
            'sent': { label: 'Sent', class: 'status-sent', icon: 'fas fa-paper-plane' },
            'viewed': { label: 'Viewed', class: 'status-viewed', icon: 'fas fa-eye' },
            'accepted': { label: 'Accepted', class: 'status-accepted', icon: 'fas fa-check-circle' },
            'rejected': { label: 'Rejected', class: 'status-rejected', icon: 'fas fa-times-circle' }
        };
        return statusMap[status] || statusMap['draft'];
    }
    
    updateActionButtons() {
        const status = this.quote?.status || 'draft';
        const canSend = this.canSendQuote();
        const isLocked = this.isQuoteLocked();
        
        // Update top header actions
        const headerActions = document.querySelector('.header-actions');
        if (headerActions) {
            headerActions.innerHTML = '';
            
            // Back button is always available
            headerActions.innerHTML += `
                <button class="btn btn-light" onclick="window.history.back()">
                    <i class="fas fa-arrow-left"></i> Back to Edit
                </button>
            `;
            
            if (canSend) {
                headerActions.innerHTML += `
                    <button class="btn btn-success" id="send-quote-btn">
                        <i class="fas fa-paper-plane"></i> Send Quote
                    </button>
                `;
            } else if (isLocked) {
                const statusInfo = this.getStatusDisplayInfo(status);
                headerActions.innerHTML += `
                    <button class="btn btn-primary" disabled>
                        <i class="${statusInfo.icon}"></i> ${statusInfo.label} (Locked)
                    </button>
                `;
            } else {
                headerActions.innerHTML += `
                    <button class="btn btn-success" disabled>
                        <i class="fas fa-check-circle"></i> Already Sent
                    </button>
                `;
            }
            
            // Print button is always available - use ID for PDF generation
            headerActions.innerHTML += `
                <button class="btn btn-primary" id="print-quote-btn-top-dynamic">
                    <i class="fas fa-download"></i> Download
                </button>
            `;
        }
        
        // Update bottom customer actions
        const customerActions = document.querySelector('.customer-actions');
        if (customerActions) {
            customerActions.innerHTML = '';
            
            // Back button
            customerActions.innerHTML += `
                <button type="button" onclick="window.history.back()" class="btn btn-light">
                    <i class="fas fa-arrow-left"></i> Back to Edit
                </button>
            `;
            
            if (canSend) {
                customerActions.innerHTML += `
                    <button type="button" class="btn btn-success" id="send-quote-btn-bottom">
                        <i class="fas fa-paper-plane"></i> Send Quote
                    </button>
                `;
            } else if (isLocked) {
                const statusInfo = this.getStatusDisplayInfo(status);
                customerActions.innerHTML += `
                    <button type="button" class="btn btn-primary" disabled>
                        <i class="${statusInfo.icon}"></i> ${statusInfo.label} (Locked)
                    </button>
                `;
            } else {
                customerActions.innerHTML += `
                    <button type="button" class="btn btn-success" disabled>
                        <i class="fas fa-check-circle"></i> Already Sent
                    </button>
                `;
            }
            
            // Print button - use ID for PDF generation
            customerActions.innerHTML += `
                <button type="button" class="btn btn-primary" id="print-quote-btn-bottom-dynamic">
                    <i class="fas fa-download"></i> Download
                </button>
            `;
        }
        
        // Show status warning if needed
        this.updateStatusWarning();
        
        // Re-attach event listeners for send buttons
        this.attachSendButtonListeners();
    }
    
    updateStatusWarning() {
        // Remove any existing warning
        const existingWarning = document.getElementById('quote-status-warning');
        if (existingWarning) {
            existingWarning.remove();
        }
        
        const status = this.quote?.status || 'draft';
        if (status !== 'draft') {
            let warningMessage = '';
            let warningClass = 'warning-info';
            
            if (status === 'sent') {
                warningMessage = '<i class="fas fa-info-circle"></i> This quote has been sent to the client and cannot be sent again.';
            } else if (status === 'viewed') {
                warningMessage = '<i class="fas fa-info-circle"></i> This quote has been viewed by the client and cannot be sent again.';
            } else if (status === 'accepted') {
                warningMessage = '<i class="fas fa-lock"></i> This quote has been accepted by the client and is permanently locked.';
                warningClass = 'warning-success';
            } else if (status === 'rejected') {
                warningMessage = '<i class="fas fa-times-circle"></i> This quote has been rejected and is permanently locked.';
                warningClass = 'warning-error';
            }
            
            if (warningMessage) {
                const warningDiv = document.createElement('div');
                warningDiv.id = 'quote-status-warning';
                warningDiv.className = `quote-warning ${warningClass} mb-24`;
                warningDiv.innerHTML = warningMessage;
                
                // Insert after the preview header
                const previewHeader = document.querySelector('.preview-header');
                if (previewHeader) {
                    previewHeader.insertAdjacentElement('afterend', warningDiv);
                }
            }
        }
    }
    
    attachSendButtonListeners() {
        // Send Quote button (top)
        const sendQuoteBtn = document.getElementById('send-quote-btn');
        if (sendQuoteBtn) {
            sendQuoteBtn.addEventListener('click', () => this.sendQuote());
        }
        
        // Send Quote button (bottom)
        const sendQuoteBtnBottom = document.getElementById('send-quote-btn-bottom');
        if (sendQuoteBtnBottom) {
            sendQuoteBtnBottom.addEventListener('click', () => this.sendQuote());
        }
        
        // PDF Download buttons (was print buttons)
        const printBtnTop = document.getElementById('print-quote-btn-top');
        if (printBtnTop) {
            printBtnTop.addEventListener('click', () => this.downloadPdf());
        }
        
        // Also attach to dynamically created top button
        const printBtnTopDynamic = document.getElementById('print-quote-btn-top-dynamic');
        if (printBtnTopDynamic) {
            printBtnTopDynamic.addEventListener('click', () => this.downloadPdf());
        }
        
        const printBtnBottom = document.getElementById('print-quote-btn-bottom');
        if (printBtnBottom) {
            printBtnBottom.addEventListener('click', () => this.downloadPdf());
        }
        
        // Also attach to dynamically created bottom button
        const printBtnBottomDynamic = document.getElementById('print-quote-btn-bottom-dynamic');
        if (printBtnBottomDynamic) {
            printBtnBottomDynamic.addEventListener('click', () => this.downloadPdf());
        }
    }
    
    initEventListeners() {
        // Event listeners are now handled dynamically in attachSendButtonListeners()
        // This ensures they respect quote status restrictions
    }
    
    async sendQuote() {
        const sendQuoteBtn = document.getElementById('send-quote-btn');
        const sendQuoteBtnBottom = document.getElementById('send-quote-btn-bottom');
        
        const originalContentTop = sendQuoteBtn ? sendQuoteBtn.innerHTML : '';
        const originalContentBottom = sendQuoteBtnBottom ? sendQuoteBtnBottom.innerHTML : '';
        
        try {
            // Check if quote can be sent based on status
            if (!this.canSendQuote()) {
                const status = this.quote?.status || 'draft';
                let message = 'This quote cannot be sent because it has already been ';
                
                if (status === 'sent') {
                    message += 'sent to the client.';
                } else if (status === 'viewed') {
                    message += 'viewed by the client.';
                } else if (status === 'accepted') {
                    message += 'accepted by the client and is now locked.';
                } else if (status === 'rejected') {
                    message += 'rejected and is now locked.';
                }
                
                alert(message);
                return;
            }
            
            // Validate quote has client email
            if (!this.quote.expand?.client?.email) {
                alert('Cannot send quote: Client email address is missing.');
                return;
            }
            
            // Show loading state on both buttons
            if (sendQuoteBtn) {
                sendQuoteBtn.disabled = true;
                sendQuoteBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';
            }
            if (sendQuoteBtnBottom) {
                sendQuoteBtnBottom.disabled = true;
                sendQuoteBtnBottom.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sending...';
            }
            
            // Call API to send quote
            const response = await window.apiClient.post(`/api/quotes/${this.quoteId}/send-email`);
            
            // Show success message
            alert('Quote sent successfully!');
            
            // Update both buttons to show sent status
            if (sendQuoteBtn) {
                sendQuoteBtn.innerHTML = '<i class="fas fa-check-circle"></i> Sent';
                sendQuoteBtn.className = 'btn btn-success';
            }
            if (sendQuoteBtnBottom) {
                sendQuoteBtnBottom.innerHTML = '<i class="fas fa-check-circle"></i> Sent';
                sendQuoteBtnBottom.className = 'btn btn-success';
            }
            
        } catch (error) {
            console.error('Failed to send quote:', error);
            
            // Show error message
            let errorMessage = 'Failed to send quote. ';
            if (error.message.includes('email')) {
                errorMessage += 'Email service unavailable.';
            } else {
                errorMessage += 'Please try again later.';
            }
            alert(errorMessage);
            
            // Restore both buttons
            if (sendQuoteBtn) {
                sendQuoteBtn.disabled = false;
                sendQuoteBtn.innerHTML = originalContentTop;
            }
            if (sendQuoteBtnBottom) {
                sendQuoteBtnBottom.disabled = false;
                sendQuoteBtnBottom.innerHTML = originalContentBottom;
            }
        }
    }
    
    populateHeader() {
        // Job title
        const jobTitle = document.getElementById('preview-job-title');
        if (jobTitle) {
            jobTitle.textContent = this.quote.title || this.quote.job_title || 'Quote';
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
                    // Prioritize company phone, fallback to user phone, then generic
                    if (companyData.company_phone) {
                        userPhoneElement.textContent = companyData.company_phone;
                    } else if (user?.phone) {
                        userPhoneElement.textContent = user.phone;
                    } else {
                        userPhoneElement.textContent = `Contact ${companyData.name || 'us'} for details`;
                    }
                }
                
                if (companyEmailElement) {
                    // Prioritize company email, fallback to user email
                    if (companyData.company_email) {
                        companyEmailElement.textContent = companyData.company_email;
                    } else if (user?.email) {
                        companyEmailElement.textContent = user.email;
                    } else {
                        companyEmailElement.textContent = 'Contact email not available';
                    }
                }
                
                // Update company logo
                const companyLogoElement = document.getElementById('preview-company-logo');
                if (companyLogoElement) {
                    if (companyData.company_logo) {
                        // Company has a logo - load and show it
                        const logoUrl = window.apiClient.getFileUrl('companies', companyData.id, companyData.company_logo);
                        
                        // Create a new image to preload and check if it loads successfully
                        const img = new Image();
                        img.onload = () => {
                            // Logo loaded successfully - show it
                            companyLogoElement.src = logoUrl;
                            companyLogoElement.style.display = 'block';
                            // Keep BV Icon as favicon, don't change to company logo
                        };
                        img.onerror = () => {
                            // Logo failed to load - hide logo element
                            console.warn('Company logo failed to load:', logoUrl);
                            companyLogoElement.style.display = 'none';
                            // Favicon is already set to BV Icon in HTML, no need to update
                        };
                        img.src = logoUrl;
                    } else {
                        // No company logo - hide logo element
                        companyLogoElement.style.display = 'none';
                        // Favicon is already set to BV Icon in HTML, no need to update
                    }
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
        const descriptionSection = document.getElementById('preview-project-section');
        
        console.log('🔧 QuotePreview: Populating job description...', {
            hasElement: !!descriptionElement,
            hasSection: !!descriptionSection,
            content: this.quote.project_description ? 'Present' : 'Missing',
            contentLength: this.quote.project_description?.length || 0
        });
        
        if (descriptionElement) {
            const content = this.quote.project_description || '';
            
            if (content && content.trim()) {
                console.log('🔧 QuotePreview: Setting job description content');
                // Clean inline styles that override CSS
                const cleanedContent = this.cleanInlineStyles(content);
                descriptionElement.innerHTML = cleanedContent;
                if (descriptionSection) descriptionSection.style.display = 'block';
            } else {
                console.log('🔧 QuotePreview: Hiding job description section (no content)');
                // Hide section if no description provided
                if (descriptionSection) descriptionSection.style.display = 'none';
            }
        } else {
            console.warn('🔧 QuotePreview: Job description element not found!');
        }
    }
    

    
    populateTerms() {
        const termsElement = document.getElementById('preview-terms-conditions');
        const termsSection = document.getElementById('preview-terms-section');
        
        console.log('🔧 QuotePreview: Populating terms & conditions...', {
            hasElement: !!termsElement,
            hasSection: !!termsSection,
            content: this.quote.terms_conditions ? 'Present' : 'Missing',
            contentLength: this.quote.terms_conditions?.length || 0
        });
        
        if (termsElement) {
            const content = this.quote.terms_conditions || '';
            
            if (content && content.trim()) {
                console.log('🔧 QuotePreview: Setting terms & conditions content');
                // Clean inline styles that override CSS
                const cleanedContent = this.cleanInlineStyles(content);
                termsElement.innerHTML = cleanedContent;
                if (termsSection) termsSection.style.display = 'block';
            } else {
                console.log('🔧 QuotePreview: Hiding terms section (no content)');
                // Hide section if no terms provided
                if (termsSection) termsSection.style.display = 'none';
            }
        } else {
            console.warn('🔧 QuotePreview: Terms & conditions element not found!');
        }
    }
    
    // Helper method to clean inline styles from HTML content
    cleanInlineStyles(htmlContent) {
        if (!htmlContent || typeof htmlContent !== 'string') {
            return htmlContent;
        }
        
        // Remove style attributes and problematic inline styles
        let cleaned = htmlContent
            // Remove style attributes
            .replace(/\s+style\s*=\s*["'][^"']*["']/gi, '')
            // Remove color styles
            .replace(/\s+color\s*:\s*[^;]*;?/gi, '')
            // Remove font-size styles
            .replace(/\s+font-size\s*:\s*[^;]*;?/gi, '')
            // Remove font-family styles that might interfere
            .replace(/\s+font-family\s*:\s*[^;]*;?/gi, '')
            // Clean up any remaining empty style attributes
            .replace(/\s+style\s*=\s*["']\s*["']/gi, '');
            
        return cleaned;
    }
    
    populateAttachments() {
        const attachmentsElement = document.getElementById('preview-attachments-list');
        const attachmentsSection = document.getElementById('preview-attachments-section');
        
        console.log('🔧 QuotePreview: Populating attachments...', {
            hasElement: !!attachmentsElement,
            hasSection: !!attachmentsSection,
            attachments: this.quote.attachments || 'None',
            attachmentsCount: this.quote.attachments?.length || 0
        });
        
        if (attachmentsElement) {
            const attachments = this.quote.attachments || [];
            
            if (attachments.length > 0) {
                console.log('🔧 QuotePreview: Rendering', attachments.length, 'attachments');
                
                // Clear container
                attachmentsElement.innerHTML = '';
                
                // Create attachment items
                attachments.forEach(filename => {
                    const fileUrl = window.apiClient.getFileUrl('quotes', this.quote.id, filename);
                    const fileSize = this.getFileSizeDisplay(''); // We don't have size info from PocketBase
                    const fileIcon = this.getFileIcon(filename);
                    
                    const attachmentItem = document.createElement('a');
                    attachmentItem.className = 'attachment-preview-item';
                    attachmentItem.href = fileUrl;
                    attachmentItem.target = '_blank';
                    attachmentItem.rel = 'noopener noreferrer';
                    
                    attachmentItem.innerHTML = `
                        <div class="attachment-preview-icon">
                            <i class="${fileIcon}"></i>
                        </div>
                        <div class="attachment-preview-details">
                            <div class="attachment-preview-name">${filename}</div>
                            <div class="attachment-preview-size">${fileSize}</div>
                        </div>
                        <div class="attachment-preview-download">
                            <i class="fas fa-download"></i>
                        </div>
                    `;
                    
                    attachmentsElement.appendChild(attachmentItem);
                });
                
                // Show attachments section
                if (attachmentsSection) attachmentsSection.style.display = 'block';
                
            } else {
                console.log('🔧 QuotePreview: Hiding attachments section (no attachments)');
                // Hide section if no attachments
                if (attachmentsSection) attachmentsSection.style.display = 'none';
            }
        } else {
            console.warn('🔧 QuotePreview: Attachments element not found!');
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
    
    populateLineItems() {
        const lineItemsContainer = document.getElementById('line-items-body');
        const lineItemsSection = document.getElementById('preview-line-items-section');
        const summarySection = document.getElementById('line-items-summary');
        
        if (!lineItemsContainer) return;
        
        console.log('🔧 QuotePreview: Populating line items...');
        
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
                console.log('🔧 QuotePreview: Line items loaded:', lineItems.length, 'items');
            } catch (parseError) {
                console.error('🔧 QuotePreview: Failed to parse line items:', parseError);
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
    }

    formatCurrency(amount) {
        return new Intl.NumberFormat('no-NO', {
            style: 'currency',
            currency: 'NOK',
            minimumFractionDigits: 2
        }).format(amount || 0);
    }
    

    
    async updateCompanyBranding() {
        // Additional branding updates if needed
        // This can be extended for theme colors, fonts, etc.
    }
    
    async checkSignatureStatus() {
        try {
            // Check if there's already a signature for this quote using public endpoint
            console.log('🔧 QuotePreview: Checking signature status for quote:', this.quoteId);
            
            const response = await fetch(`/api/public/quotes/${this.quoteId}/signatures`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });
            
            if (!response.ok) {
                console.warn('🔧 QuotePreview: Signature check failed, continuing without signature status');
                return false;
            }
            
            const signatures = await response.json();
            
            if (signatures && signatures.items && signatures.items.length > 0) {
                const signature = signatures.items[0];
                console.log('🔧 QuotePreview: Quote is already signed:', signature);
                this.showAlreadySigned(signature);
                return true;
            }
            
            console.log('🔧 QuotePreview: Quote is not yet signed');
            return false;
        } catch (error) {
            // Signature check is not critical for preview - continue without it
            console.warn('🔧 QuotePreview: Signature collection not available or signature check failed:', error.message);
            console.log('🔧 QuotePreview: Continuing without signature status check - quote will display normally');
            return false;
        }
    }
    
    showAlreadySigned(signature) {
        console.log('🔧 QuotePreview: Showing already signed state');
        
        // Hide signature form and show already signed state
        if (this.signatureForm) {
            this.signatureForm.style.display = 'none';
        }
        
        if (this.alreadySigned) {
            this.alreadySigned.style.display = 'block';
        }
        
        // Populate signature information
        const signedByName = document.getElementById('signed-by-name');
        const signedByEmail = document.getElementById('signed-by-email');
        const signedDate = document.getElementById('signed-date');
        
        if (signedByName) signedByName.textContent = signature.signer_name || 'Unknown';
        if (signedByEmail) signedByEmail.textContent = signature.signer_email || 'Not provided';
        if (signedDate) signedDate.textContent = this.formatDate(signature.signed_at);
        
        // Load signature image if available
        const signatureImg = document.getElementById('signed-signature-image');
        if (signatureImg && signature.signature_data) {
            console.log('🔧 QuotePreview: Loading signature image');
            signatureImg.src = signature.signature_data;
            signatureImg.style.display = 'block';
            signatureImg.onload = () => {
                console.log('✅ QuotePreview: Signature image loaded successfully');
            };
            signatureImg.onerror = () => {
                console.warn('⚠️ QuotePreview: Failed to load signature image');
                signatureImg.style.display = 'none';
            };
        }
    }
    
    formatDate(dateString) {
        if (!dateString) return 'Unknown date';
        
        try {
            const date = new Date(dateString);
            return date.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            });
        } catch (error) {
            console.warn('Failed to format date:', dateString);
            return dateString;
        }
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
    
    async downloadPdf() {
        try {
            console.log('📄 Downloading PDF for quote:', this.quoteId);
            
            if (!this.quoteId) {
                this.showError('No quote ID available for PDF download');
                return;
            }
            
            // Show loading state on buttons
            const printBtnTop = document.getElementById('print-quote-btn-top');
            const printBtnBottom = document.getElementById('print-quote-btn-bottom');
            const printBtnTopDynamic = document.getElementById('print-quote-btn-top-dynamic');
            const printBtnBottomDynamic = document.getElementById('print-quote-btn-bottom-dynamic');
            
            [printBtnTop, printBtnBottom, printBtnTopDynamic, printBtnBottomDynamic].forEach(btn => {
                if (btn) {
                    btn.disabled = true;
                    btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating PDF...';
                }
            });
            
            // Make authenticated request to public PDF endpoint
            // Use direct fetch with credentials since we need binary response
            const response = await fetch(`/api/public/quotes/${this.quoteId}/pdf`, {
                method: 'GET',
                headers: {
                    'Accept': 'application/pdf'
                },
                credentials: 'include' // Include authentication cookies
            });
            
            if (!response.ok) {
                console.error('📄 PDF generation failed:', {
                    status: response.status,
                    statusText: response.statusText,
                    url: response.url
                });
                
                // Try to get error message, but handle both JSON and text responses
                let errorMessage = `Failed to generate PDF (${response.status})`;
                try {
                    const errorData = await response.json();
                    errorMessage = errorData.error || errorMessage;
                    console.error('📄 PDF error details:', errorData);
                } catch {
                    try {
                        const errorText = await response.text();
                        errorMessage = errorText || errorMessage;
                        console.error('📄 PDF error text:', errorText);
                    } catch (e) {
                        console.error('📄 Could not read error response:', e);
                    }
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
            const printBtnTop = document.getElementById('print-quote-btn-top');
            const printBtnBottom = document.getElementById('print-quote-btn-bottom');
            const printBtnTopDynamic = document.getElementById('print-quote-btn-top-dynamic');
            const printBtnBottomDynamic = document.getElementById('print-quote-btn-bottom-dynamic');
            
            [printBtnTop, printBtnBottom, printBtnTopDynamic, printBtnBottomDynamic].forEach(btn => {
                if (btn) {
                    btn.disabled = false;
                    btn.innerHTML = '<i class="fas fa-download"></i> Download';
                }
            });
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.quotePreviewPage = new QuotePreviewPage();
}); 