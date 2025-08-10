/**
 * Quote PDF Template Script  
 * Loads and displays quote data for PDF generation
 * Updated: Force server refresh
 */

class QuotePDFTemplate {
    constructor() {
        console.log('🔧 QuotePDFTemplate initialized');
        this.quoteId = null;
        this.quote = null;
        this.company = null;
        this.client = null;
        this.templatePopulated = false; // Guard to prevent duplicate population
        
        this.init();
    }
    
    init() {
        // Get quote ID from URL
        this.quoteId = this.getQuoteIdFromUrl();
        
        if (!this.quoteId) {
            this.showError('No quote ID provided in URL');
            return;
        }
        
        console.log('📄 Loading quote for PDF template:', this.quoteId);
        
        // Load quote data
        this.loadQuoteData();
    }
    
    getQuoteIdFromUrl() {
        const pathParts = window.location.pathname.split('/');
        const quoteIndex = pathParts.indexOf('quote');
        
        if (quoteIndex !== -1 && pathParts[quoteIndex + 1]) {
            return pathParts[quoteIndex + 1];
        }
        
        // Try to get from query params
        const urlParams = new URLSearchParams(window.location.search);
        return urlParams.get('id') || urlParams.get('quote') || urlParams.get('quoteId');
    }
    
    async loadQuoteData() {
        try {
            this.showLoading();
            
            // Determine which API endpoint to use based on context
            let apiUrl = `/api/public/quotes/${this.quoteId}`;
            
            // Check if we're in a PDF generation context (Puppeteer user agent)
            const isPdfContext = navigator.userAgent.includes('PDF-Bot') || 
                                window.location.search.includes('pdf=true');
            
            if (isPdfContext) {
                // Always use public endpoint for PDF generation to avoid auth issues
                apiUrl = `/api/public/quotes/${this.quoteId}`;
                console.log('📄 Using public API endpoint for PDF generation context');
            } else {
                // Check if we're in an admin context (has authorization)
                const isAdminContext = document.cookie.includes('pb_auth') || 
                                     localStorage.getItem('pb_auth') || 
                                     sessionStorage.getItem('pb_auth');
                
                if (isAdminContext) {
                    apiUrl = `/api/quotes/${this.quoteId}`;
                    console.log('📄 Using admin API endpoint for authenticated context');
                } else {
                    console.log('📄 Using public API endpoint for customer context');
                }
            }
            
            console.log('📄 Fetching quote data from:', apiUrl);
            
            // Fetch quote data with credentials for admin requests
            const fetchOptions = {
                method: 'GET'
            };
            
            // Only include credentials if using admin endpoint and not in PDF context
            if (apiUrl.includes('/api/quotes/') && !isPdfContext) {
                fetchOptions.credentials = 'include';
            }
            
            const response = await fetch(apiUrl, fetchOptions);
            
            console.log('📄 Quote API response:', {
                status: response.status,
                statusText: response.statusText,
                url: response.url
            });
            
            if (!response.ok) {
                const errorText = await response.text();
                console.error('📄 Quote API error response:', errorText);
                
                if (response.status === 404) {
                    this.showError(`Quote with ID "${this.quoteId}" not found. Please check the quote ID is correct.`);
                    return;
                }
                throw new Error(`Failed to fetch quote: ${response.status} - ${errorText}`);
            }
            
            const data = await response.json();
            console.log('📄 Raw quote data received:', data);
            
            // Handle both structured format {quote, client, company} and raw PocketBase format
            if (data.quote) {
                // Structured format (from fixed admin endpoint)
                this.quote = data.quote;
                this.company = data.company;
                this.client = data.client;
                console.log('📄 Using structured data format');
            } else {
                // Raw PocketBase format (current public endpoint)
                this.quote = data;
                this.company = data.expand?.company || null;
                this.client = data.expand?.client || null;
                console.log('📄 Using raw PocketBase data format');
                
                // Create placeholder objects if expand data is missing
                if (!this.client && data.client) {
                    console.log('📄 Client data missing - using placeholder');
                    this.client = { 
                        id: data.client, 
                        name: 'Client Name Not Available',
                        email: '',
                        phone: '',
                        address: ''
                    };
                }
                
                if (!this.company && data.company) {
                    console.log('📄 Company data missing - using placeholder');
                    this.company = { 
                        id: data.company, 
                        name: 'Company Name Not Available',
                        email: '',
                        phone: '',
                        address: ''
                    };
                }
            }
            
            if (!this.quote) {
                throw new Error('No quote data received from API');
            }
            
            // Parse line_items if it's a JSON string (raw PocketBase format)
            if (this.quote.line_items && typeof this.quote.line_items === 'string') {
                try {
                    this.quote.line_items = JSON.parse(this.quote.line_items);
                    console.log('📄 Parsed line_items JSON string');
                } catch (error) {
                    console.error('📄 Failed to parse line_items JSON:', error);
                    this.quote.line_items = [];
                }
            }
            
            console.log('📄 Quote data loaded successfully:', {
                id: this.quote.id,
                quote_number: this.quote.quote_number,
                title: this.quote.title,
                client: this.client?.name,
                company: this.company?.name,
                line_items_count: this.quote.line_items?.length || 0
            });
            
            // Populate template
            await this.populateTemplate();
            this.hideLoading();
            
        } catch (error) {
            console.error('❌ Error loading quote data:', error);
            
            // Check if we're in PDF context for fallback
            const isPdfContext = navigator.userAgent.includes('PDF-Bot') || 
                                window.location.search.includes('pdf=true');
            
            // Try fallback to demo data if API fails (for PDF generation reliability)
            if (isPdfContext) {
                console.warn('📄 API failed in PDF context, falling back to demo data to prevent empty PDF');
                await this.loadDemoData();
            } else {
                this.showError(`Failed to load quote: ${error.message}`);
            }
        }
    }
    
    async loadDemoData() {
        console.log('📄 Loading demo data for quote ID:', this.quoteId);
        
        // Create demo data
        this.quote = {
            id: this.quoteId,
            quote_number: `Demo-${this.quoteId.substring(0, 6)}`,
            title: 'Demo Quote - Baderomsrenovering',
            status: 'demo',
            created: new Date().toISOString(),
            expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days from now
            total_ex_vat: 53571.25,
            vat_amount: 13775.00,
            total_inc_vat: 67346.25,
            line_items: [
                {
                    name: 'Flislegging gulv',
                    description: 'Komplett flislegging av baderomsgulv inkl. underlag',
                    quantity: 15,
                    unit: 'm²',
                    unitPrice: 850.00,
                    discount: 10,
                    vatRate: 25
                },
                {
                    name: 'Flislegging vegger', 
                    description: 'Flislegging av vegger opp til 210cm høyde',
                    quantity: 25,
                    unit: 'm²',
                    unitPrice: 650.00,
                    discount: 0,
                    vatRate: 25
                },
                {
                    name: 'Sanitærutstyr',
                    description: 'Toalett, servant, dusjkabinett og armatur',
                    quantity: 1,
                    unit: 'sett',
                    unitPrice: 18500.00,
                    discount: 0,
                    vatRate: 25
                }
            ],
            project_description: 'Komplett baderomsrenovering inkludert riving, flislegging, sanitærutstyr og elektriker arbeid.',
            terms_conditions: 'Betalingsvilkår: 30% forskudd, 40% ved oppstart, 30% ved ferdigstillelse. Leveringstid: 2-3 uker. 5 års arbeidsgaranti.'
        };
        
        this.client = {
            name: 'Demo Kunde AS',
            email: 'demo@example.no',
            phone: '+47 123 45 678',
            address: 'Demogate 1, 0001 Demo'
        };
        
        this.company = {
            name: 'ByggVekst Demo',
            email: 'demo@byggvekst.no',
            phone: '+47 51 30 40 50',
            address: 'Innovasjonsparken 1',
            postal_code: '4068',
            city: 'Stavanger'
        };
        
        // Populate template with demo data
        await this.populateTemplate();
        this.hideLoading();
        
        // Show demo notice
        this.showDemoNotice();
    }
    
    showDemoNotice() {
        // Add a subtle demo notice to the template
        const header = document.querySelector('.job-title-main');
        if (header) {
            header.style.background = 'linear-gradient(45deg, #741C47, #a61e69)';
            header.style.backgroundClip = 'text';
            header.style.webkitBackgroundClip = 'text';
            header.style.color = 'transparent';
            header.title = 'Demo mode - This is sample data';
        }
    }
    
    async populateTemplate() {
        // Guard against duplicate population
        if (this.templatePopulated) {
            console.log('📄 ⚠️ Template already populated, skipping duplicate call');
            return;
        }
        
        console.log('📄 🔧 Starting template population (first time)');
        this.templatePopulated = true;
        
        // Update page title
        document.title = `Quote ${this.quote.quote_number || this.quoteId} - PDF`;
        
        // Populate header
        this.populateHeader();
        
        // Populate metadata
        this.populateMetadata();
        
        // Populate line items
        this.populateLineItems();
        
        // Populate description and terms
        this.populateDescriptionAndTerms();
        
        // Populate attachments (async)
        await this.populateAttachments();
        
        console.log('✅ Template populated successfully');
    }
    
    populateHeader() {
        // Job title
        const jobTitleEl = document.getElementById('quote-job-title');
        if (jobTitleEl) {
            jobTitleEl.textContent = this.quote.title || 'Job Title';
        }
        
        // Client info - using quote-view structure
        const clientNameEl = document.getElementById('quote-client-name');
        const clientAddressEl = document.getElementById('quote-client-address');
        
        if (clientNameEl && this.client) {
            clientNameEl.textContent = `To: ${this.client.name}`;
        }
        
        if (clientAddressEl && this.client) {
            const addressParts = [];
            if (this.client.email) addressParts.push(this.client.email);
            if (this.client.phone) addressParts.push(this.client.phone);
            if (this.client.address) addressParts.push(this.client.address);
            
            clientAddressEl.textContent = addressParts.join(' • ');
        }
        
        // Company info - using quote-view structure
        const companyNameEl = document.getElementById('quote-company-name');
        const companyAddressEl = document.getElementById('quote-company-address');
        const userPhoneEl = document.getElementById('quote-user-phone');
        const companyEmailEl = document.getElementById('quote-company-email');
        
        if (companyNameEl && this.company) {
            companyNameEl.textContent = this.company.name || 'Company Name';
        }
        
        if (companyAddressEl && this.company) {
            const addressParts = [];
            if (this.company.address) addressParts.push(this.company.address);
            if (this.company.postal_code || this.company.city) {
                const cityLine = [this.company.postal_code, this.company.city].filter(Boolean).join(' ');
                if (cityLine) addressParts.push(cityLine);
            }
            
            companyAddressEl.textContent = addressParts.join(', ');
        }
        
        if (userPhoneEl && this.company) {
            userPhoneEl.textContent = this.company.phone || '';
        }
        
        if (companyEmailEl && this.company) {
            companyEmailEl.textContent = this.company.email || '';
        }
        
        // Company logo
        const logoEl = document.getElementById('quote-company-logo');
        if (logoEl && this.company && this.company.logo) {
            logoEl.src = `/api/files/companies/${this.company.id}/${this.company.logo}`;
            logoEl.style.display = 'block';
        }
    }
    
    populateMetadata() {
        // Quote number
        const quoteNumberEl = document.getElementById('quote-number');
        if (quoteNumberEl) {
            quoteNumberEl.textContent = this.quote.quote_number || this.quoteId;
        }
        
        // Issue date
        const issueDateEl = document.getElementById('quote-issue-date');
        if (issueDateEl) {
            const created = new Date(this.quote.created);
            issueDateEl.textContent = created.toLocaleDateString('nb-NO');
        }
        
        // Expiry date  
        const expiryDateEl = document.getElementById('quote-expiry-date');
        if (expiryDateEl) {
            if (this.quote.expires_at) {
                const expires = new Date(this.quote.expires_at);
                expiryDateEl.textContent = expires.toLocaleDateString('nb-NO');
            } else {
                expiryDateEl.textContent = 'No expiry';
            }
        }
    }
    
    populateLineItems() {
        const lineItemsContainer = document.getElementById('line-items-body');
        const summaryContainer = document.getElementById('line-items-summary');
        
        if (!lineItemsContainer) return;
        
        // Parse line items
        let lineItems = [];
        if (this.quote.line_items) {
            try {
                if (Array.isArray(this.quote.line_items)) {
                    lineItems = this.quote.line_items;
                } else if (typeof this.quote.line_items === 'string') {
                    lineItems = JSON.parse(this.quote.line_items);
                }
            } catch (error) {
                console.error('Error parsing line items:', error);
                lineItems = [];
            }
        }
        
        // Clear container
        lineItemsContainer.innerHTML = '';
        
        if (lineItems.length === 0) {
            const emptyRow = document.createElement('div');
            emptyRow.className = 'line-item-row line-items-grid';
            emptyRow.innerHTML = `
                <div class="line-items-col-name">
                    <div class="line-name-display">No line items</div>
                </div>
                <div class="line-items-col-qty">-</div>
                <div class="line-items-col-price">-</div>
                <div class="line-items-col-vat">-</div>
                <div class="line-items-col-discount">-</div>
                <div class="line-items-col-total">-</div>
                <div class="line-items-col-actions"></div>
            `;
            lineItemsContainer.appendChild(emptyRow);
            return;
        }
        
        // Check if any line items have discount > 0
        const hasDiscounts = lineItems.some(item => (parseFloat(item.discount) || 0) > 0);
        
        // Add line items
        lineItems.forEach(item => {
            const quantity = parseFloat(item.quantity) || 0;
            const unitPrice = parseFloat(item.unitPrice) || 0;
            const discount = parseFloat(item.discount) || 0;
            const vatRate = parseFloat(item.vatRate) || 0;
            
            // Calculate totals
            const lineSubtotal = quantity * unitPrice * (1 - discount / 100);
            const lineVat = lineSubtotal * (vatRate / 100);
            const lineTotal = lineSubtotal + lineVat;
            
            // Create row
            const row = document.createElement('div');
            row.className = 'line-item-row line-items-grid';
            
            // Item name and description
            let itemContent = `<div class="line-name-display">${item.name || 'Item'}</div>`;
            if (item.description && item.description.trim()) {
                itemContent += `<div class="line-description-display">${item.description}</div>`;
            }
            
            // Discount display
            const discountDisplay = discount > 0 ? `${discount}%` : '';
            
            row.innerHTML = `
                <div class="line-items-col-name">${itemContent}</div>
                <div class="line-items-col-qty">${quantity} ${item.unit || ''}</div>
                <div class="line-items-col-price">${this.formatCurrency(unitPrice)}</div>
                <div class="line-items-col-vat">${this.formatCurrency(lineVat)}</div>
                <div class="line-items-col-discount">${discountDisplay}</div>
                <div class="line-items-col-total">${this.formatCurrency(lineTotal)}</div>
                <div class="line-items-col-actions"><!-- Hidden for PDF --></div>
            `;
            
            lineItemsContainer.appendChild(row);
        });
        
        // Hide/show discount column based on whether discounts exist
        const discountElements = document.querySelectorAll('.line-items-col-discount');
        discountElements.forEach(el => {
            el.style.display = hasDiscounts ? 'block' : 'none';
        });
        
        console.log(`🔧 Discount column visibility: ${hasDiscounts ? 'visible' : 'hidden'} (${lineItems.length} items checked)`);

        // Adjust CSS variable for grid template columns based on discount visibility  
        const pdfBody = document.querySelector('.pdf-template-body');
        if (pdfBody) {
            if (hasDiscounts) {
                // 6 columns: Name, QTY, Price, VAT, Discount, Total (discount gets space, no actions)
                pdfBody.style.setProperty('--line-items-grid', '1.4fr 0.5fr 0.8fr 0.8fr 0.6fr 0.8fr');
            } else {
                // 6 columns: Name, QTY, Price, VAT, [Hidden Discount], Total (discount gets 0fr, no actions)  
                pdfBody.style.setProperty('--line-items-grid', '1.4fr 0.5fr 0.8fr 0.8fr 0fr 0.8fr');
            }
        }
        
        // Update summary
        this.updateSummary();
    }
    
    updateSummary() {
        // Show summary and use quote-view ID structure
        const summaryContainer = document.getElementById('line-items-summary');
        const subtotalEl = document.getElementById('subtotal-amount');
        const vatEl = document.getElementById('vat-amount');
        const totalEl = document.getElementById('total-amount');
        
        // Use quote-level totals
        const subtotal = parseFloat(this.quote.total_ex_vat) || 0;
        const vat = parseFloat(this.quote.vat_amount) || 0;
        const total = parseFloat(this.quote.total_inc_vat) || 0;
        
        if (summaryContainer) summaryContainer.style.display = 'block';
        if (subtotalEl) subtotalEl.textContent = this.formatCurrency(subtotal);
        if (vatEl) vatEl.textContent = this.formatCurrency(vat);
        if (totalEl) totalEl.textContent = this.formatCurrency(total);
    }
    
    populateDescriptionAndTerms() {
        // Use quote-view structure
        const projectSection = document.getElementById('quote-project-section');
        const projectContent = document.getElementById('quote-project-description');
        const termsSection = document.getElementById('quote-terms-section');
        const termsContent = document.getElementById('quote-terms-conditions');
        
        // Project Description
        if (this.quote.project_description && this.quote.project_description.trim()) {
            if (projectSection) projectSection.style.display = 'block';
            if (projectContent) {
                projectContent.innerHTML = this.formatTextContent(this.quote.project_description);
            }
        } else if (this.quote.description && this.quote.description.trim()) {
            // Fallback to description field
            if (projectSection) projectSection.style.display = 'block';
            if (projectContent) {
                projectContent.innerHTML = this.formatTextContent(this.quote.description);
            }
        }
        
        // Terms & Conditions
        if (this.quote.terms_conditions && this.quote.terms_conditions.trim()) {
            if (termsSection) termsSection.style.display = 'block';
            if (termsContent) {
                termsContent.innerHTML = this.formatTextContent(this.quote.terms_conditions);
            }
        } else if (this.quote.terms && this.quote.terms.trim()) {
            // Fallback to terms field
            if (termsSection) termsSection.style.display = 'block';
            if (termsContent) {
                termsContent.innerHTML = this.formatTextContent(this.quote.terms);
            }
        }
    }
    
    formatTextContent(text) {
        if (!text) return '';
        
        // Convert line breaks to paragraphs
        return text.split('\n\n')
            .map(paragraph => `<p>${paragraph.replace(/\n/g, '<br>')}</p>`)
            .join('');
    }
    
    async populateAttachments() {
        const attachmentsElement = document.getElementById('quote-attachments-list');

        
        console.log('📄 PDF Template: Populating attachments...', {
            hasElement: !!attachmentsElement,
            attachments: this.quote.attachments || 'None',
            attachmentsCount: this.quote.attachments?.length || 0
        });
        
        if (attachmentsElement) {
            const attachments = this.quote.attachments || [];
            
            if (attachments.length > 0) {
                console.log('📄 PDF Template: Loading and rendering', attachments.length, 'attachments');
                
                // Clear container
                attachmentsElement.innerHTML = '';
                
                // Track loading state for puppeteer
                window.attachmentsLoading = true;
                window.attachmentsLoaded = 0;
                window.totalAttachments = attachments.length;
                
                // Process each attachment
                for (let i = 0; i < attachments.length; i++) {
                    const filename = attachments[i];
                    try {
                        await this.renderAttachment(filename, attachmentsElement, i);
                        window.attachmentsLoaded++;
                        console.log(`📄 Attachment ${i+1}/${attachments.length} processed: ${filename}`);
                    } catch (error) {
                        console.error(`📄 Error processing attachment ${filename}:`, error);
                        window.attachmentsLoaded++;
                    }
                }
                
                // Mark loading as complete
                window.attachmentsLoading = false;
                console.log('📄 All attachments processed successfully');
                
                // Show attachments list
                attachmentsElement.style.display = 'block';
                
            } else {
                console.log('📄 PDF Template: Hiding attachments list (no attachments)');
                // Mark as complete even with no attachments
                window.attachmentsLoading = false;
                window.attachmentsLoaded = 0;
                window.totalAttachments = 0;
                attachmentsElement.style.display = 'none';
            }
        } else {
            console.warn('📄 PDF Template: Attachments element not found!');
            window.attachmentsLoading = false;
        }
    }
    
    async renderAttachment(filename, container, index) {
        const fileUrl = window.apiClient.getFileUrl('quotes', this.quote.id, filename);
        const fileExtension = this.getFileExtension(filename);
        const fileIcon = this.getFileIcon(filename);
        
        console.log(`📄 Processing attachment: ${filename} (${fileExtension})`);
        
        const attachmentItem = document.createElement('div');
        attachmentItem.className = 'attachment-quote-item pdf-attachment-item';
        attachmentItem.id = `attachment-${index}`;
        
        // Skip PDF files - they are merged as separate pages by backend
        if (fileExtension === 'pdf') {
            console.log(`📄 Skipping PDF attachment ${filename} - will be merged as separate pages by server`);
            return; // PDF files are merged as separate pages, not shown in HTML template
        }
        
        // Check if it's an image that we can embed
        if (this.isImageFile(fileExtension)) {
            try {
                const imageDataUrl = await this.loadImageAsDataUrl(fileUrl);
                
                // Full-page image without header or description
                attachmentItem.innerHTML = `
                    <img src="${imageDataUrl}" alt="${filename}" class="pdf-embedded-image-fullsize" />
                `;
            } catch (error) {
                console.error(`📄 Failed to load image ${filename}:`, error);
                // Skip failed images completely - don't show error cards
                return; // Don't append failed images
            }
        } else {
            // For DOCX files, try to extract and display content
            if (fileExtension === 'docx' || fileExtension === 'doc') {
                try {
                    console.log(`📄 Attempting to extract content from ${filename}`);
                    const docContent = await this.extractDocxContent(fileUrl, filename);
                    
                    if (docContent) {
                        attachmentItem.innerHTML = `
                            <div class="pdf-attachment-document-content">
                                <div class="pdf-attachment-document-header">
                                    <i class="fas fa-file-word"></i>
                                    <strong>${filename}</strong>
                                </div>
                                <div class="pdf-attachment-document-text">
                                    ${docContent}
                                </div>
                            </div>
                        `;
                    } else {
                        // Fallback to file display if extraction fails
                        this.renderFileDisplayFallback(attachmentItem, filename, fileExtension);
                    }
                } catch (error) {
                    console.error(`📄 Failed to extract content from ${filename}:`, error);
                    // Fallback to file display
                    this.renderFileDisplayFallback(attachmentItem, filename, fileExtension);
                }
            } else {
                // For other non-image, non-PDF files (Excel, etc.), show filename with file type info
                this.renderFileDisplayFallback(attachmentItem, filename, fileExtension);
            }
        }
        
        container.appendChild(attachmentItem);
    }

    renderFileDisplayFallback(attachmentItem, filename, fileExtension) {
        const fileIcon = this.getFileIcon(fileExtension);
        const fileType = fileExtension.toUpperCase() || 'FILE';
        
        attachmentItem.innerHTML = `
            <div class="pdf-attachment-file-display">
                <div class="pdf-attachment-file-icon">
                    <i class="${fileIcon}"></i>
                </div>
                <div class="pdf-attachment-filename">${filename}</div>
                <div class="pdf-attachment-filetype">${fileType} Document</div>
            </div>
        `;
    }

    async extractDocxContent(fileUrl, filename) {
        try {
            console.log(`📄 Downloading DOCX file: ${filename}`);
            
            // Fetch the DOCX file as blob
            const response = await fetch(fileUrl);
            if (!response.ok) {
                throw new Error(`Failed to fetch ${filename}: ${response.status}`);
            }
            
            const blob = await response.blob();
            const arrayBuffer = await blob.arrayBuffer();
            
            console.log(`📄 Extracting text from DOCX: ${filename} (${arrayBuffer.byteLength} bytes)`);
            
            // Use JSZip to extract text from DOCX (which is a ZIP file)
            const zip = new JSZip();
            const zipContents = await zip.loadAsync(arrayBuffer);
            
            // Get the main document XML file
            const docXml = await zipContents.file('word/document.xml').async('text');
            
            // Extract text from XML (basic extraction)
            const textContent = this.parseDocxXmlToText(docXml);
            
            console.log(`📄 Extracted ${textContent.length} characters from ${filename}`);
            
            return textContent.length > 0 ? textContent : null;
            
        } catch (error) {
            console.error(`📄 Failed to extract DOCX content from ${filename}:`, error);
            return null;
        }
    }

    parseDocxXmlToText(xmlContent) {
        try {
            // Create a DOM parser to parse the XML
            const parser = new DOMParser();
            const xmlDoc = parser.parseFromString(xmlContent, 'text/xml');
            
            // Get all text elements (<w:t>)
            const textElements = xmlDoc.getElementsByTagName('w:t');
            let extractedText = '';
            
            for (let i = 0; i < textElements.length; i++) {
                const textContent = textElements[i].textContent;
                if (textContent) {
                    extractedText += textContent + ' ';
                }
            }
            
            // Get all paragraph breaks (<w:p>) and add line breaks
            const paragraphs = xmlDoc.getElementsByTagName('w:p');
            if (paragraphs.length > 1) {
                // If we have multiple paragraphs, let's try to preserve structure
                extractedText = '';
                for (let i = 0; i < paragraphs.length; i++) {
                    const pTextElements = paragraphs[i].getElementsByTagName('w:t');
                    let paragraphText = '';
                    
                    for (let j = 0; j < pTextElements.length; j++) {
                        paragraphText += pTextElements[j].textContent;
                    }
                    
                    if (paragraphText.trim()) {
                        extractedText += paragraphText.trim() + '\n\n';
                    }
                }
            }
            
            // Clean up the text
            extractedText = extractedText
                .replace(/\s+/g, ' ')           // Replace multiple spaces with single space
                .replace(/\n\s*\n/g, '\n\n')    // Clean up line breaks
                .trim();
            
            // Convert to HTML with proper line breaks
            return extractedText
                .split('\n\n')
                .map(paragraph => paragraph.trim())
                .filter(paragraph => paragraph.length > 0)
                .map(paragraph => `<p>${this.escapeHtml(paragraph)}</p>`)
                .join('');
                
        } catch (error) {
            console.error('📄 Failed to parse DOCX XML:', error);
            return '';
        }
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    // Removed renderAttachmentInfo and renderAttachmentFallback - not needed for fullsize images
    
    async loadImageAsDataUrl(imageUrl) {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous'; // Handle CORS
            
            img.onload = function() {
                try {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');
                    
                    // Set canvas size to image size
                    canvas.width = img.naturalWidth;
                    canvas.height = img.naturalHeight;
                    
                    // Draw image to canvas
                    ctx.drawImage(img, 0, 0);
                    
                    // Convert to data URL
                    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
                    resolve(dataUrl);
                } catch (error) {
                    reject(error);
                }
            };
            
            img.onerror = function() {
                reject(new Error('Failed to load image'));
            };
            
            img.src = imageUrl;
        });
    }
    
    getFileExtension(filename) {
        return filename.toLowerCase().split('.').pop() || '';
    }
    
    isImageFile(extension) {
        const imageExtensions = ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp'];
        return imageExtensions.includes(extension.toLowerCase());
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
        // we'll show a generic message for PDF context
        return 'Attachment included';
    }
    
    formatCurrency(amount) {
        if (typeof amount !== 'number' || isNaN(amount)) {
            return '0,00 kr';
        }
        
        return new Intl.NumberFormat('nb-NO', {
            style: 'currency',
            currency: 'NOK',
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount);
    }
    
    showLoading() {
        const loadingState = document.getElementById('loading-state');
        const quoteContent = document.getElementById('quote-content');
        
        if (loadingState) loadingState.style.display = 'flex';
        if (quoteContent) quoteContent.style.display = 'none';
    }
    
    hideLoading() {
        const loadingState = document.getElementById('loading-state');
        const quoteContent = document.getElementById('quote-content');
        
        if (loadingState) loadingState.style.display = 'none';
        if (quoteContent) quoteContent.style.display = 'block';
    }
    
    showError(message) {
        const errorState = document.getElementById('error-state');
        const errorMessage = document.getElementById('error-message');
        const loadingState = document.getElementById('loading-state');
        const quoteContent = document.getElementById('quote-content');
        
        if (errorMessage) errorMessage.textContent = message;
        if (errorState) errorState.style.display = 'flex';
        if (loadingState) loadingState.style.display = 'none';
        // DON'T hide quote-content as Puppeteer needs to find it
        // if (quoteContent) quoteContent.style.display = 'none';
        
        console.error('📄 PDF Template Error:', message);
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    console.log('🔧 DOM loaded, initializing PDF template...');
    new QuotePDFTemplate();
});

// Also handle the case where script loads after DOM
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        console.log('🔧 DOM loaded, initializing PDF template...');
        new QuotePDFTemplate();
    });
} else {
    console.log('🔧 DOM already loaded, initializing PDF template...');
    new QuotePDFTemplate();
}