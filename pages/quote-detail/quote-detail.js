/**
 * Quote Detail Page JavaScript
 * Handles quote creation, editing, line items, client selection, and file attachments
 */

console.log('🔧 Quote detail script loaded');

class QuoteDetailPage {
    constructor() {
        console.log('🔧 QuoteDetailPage constructor called');

        // State management
        this.quote = null;
        this.lineItems = [];
        this.attachments = [];
        this.clients = [];
        this.products = [];
        this.quoteId = null;
        this.isPreviewMode = false;
        this.currentCurrency = 'NOK';
        this.selectedClient = null;
        this.isProductSelectorOpen = false;
        this.editingLineItemIndex = null;
        this.editableLineItem = null;
        this.isAutoSaving = false; // Flag to distinguish auto-saves from manual saves
        this.quoteJustCreated = false; // Flag to prevent fetchQuote after creation

        // Available currencies
        this.availableCurrencies = ['NOK', 'USD', 'EUR'];

        // VAT rate (can be made configurable later)
        this.defaultVatRate = 25;

        // Auto-save settings
        this.autoSaveTimeout = null;
        this.autoSaveDelay = 1000; // 1 second delay
        this.hasUnsavedChanges = false;

        // DOM elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.contentArea = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Debug DOM element availability
        console.log('🔧 DOM Elements Check:', {
            loadingState: !!this.loadingState,
            errorState: !!this.errorState,
            contentArea: !!this.contentArea,
            errorMessage: !!this.errorMessage
        });


        // Form elements
        this.jobTitleInput = document.getElementById('jobTitle');
        this.issueDateInput = document.getElementById('issueDate');
        this.expiryDateInput = document.getElementById('expiryDate');
        this.currencySelect = document.getElementById('quoteCurrency');
        this.customerSelect = document.getElementById('customer');
        this.customerSearchInput = document.getElementById('customer-search');
        this.customerDropdown = document.getElementById('customer-dropdown');
        this.customerOptions = document.getElementById('customer-options');
        this.dropdownIcon = document.querySelector('.search-dropdown-icon');
        this.projectDescriptionEditor = document.getElementById('projectDescription');
        this.termsConditionsEditor = document.getElementById('termsConditions');

        // Rich editors
        this.activeEditor = null;

        this.init();

        // Global click handler to close edit panel
        document.addEventListener('click', (e) => {
            // Check if click is outside edit panel and not on a line item
            if (this.currentEditPanel &&
                !e.target.closest('.line-item-edit-panel') &&
                !e.target.closest('.line-item-row') &&
                !e.target.closest('.btn-icon')) {
                this.saveEditPanel(this.currentEditIndex);
            }
        });
    }

    async init() {
        // Add this right after the try block in init() method:
        try {
            // Add debugging information for troubleshooting
            console.log('🔧 Quote Detail Page Initialization Debug:');
            console.log('- Current URL:', window.location.href);
            console.log('- Auth Manager Available:', !!window.authManager);
            console.log('- API Client Available:', !!window.apiClient);
            console.log('- Quote ID from URL:', this.quoteId);
            console.log('🔧 QuoteDetailPage init() called');
            console.log('🔧 Current URL:', window.location.href);
            console.log(' Pathname:', window.location.pathname);

            // Wait for authentication to complete
            await window.authManager.checkAuth();
            console.log('🔧 Authentication complete, proceeding with data fetch');

            // ... rest of the existing code
            // Get quote ID and client ID from URL - check both clean URLs and query parameters
            const urlParams = new URLSearchParams(window.location.search);
            const idFromQuery = urlParams.get('id');
            const clientFromQuery = urlParams.get('client');

            if (idFromQuery) {
                // URL uses query parameter: ?id=xxx
                this.quoteId = idFromQuery;
            } else {
                // Try clean URLs: /quote-detail/xxx/
                const pathParts = window.location.pathname.split('/').filter(part => part.length > 0);
                const quoteDetailIndex = pathParts.indexOf('quote-detail');

                if (quoteDetailIndex !== -1 && pathParts[quoteDetailIndex + 1]) {
                    this.quoteId = pathParts[quoteDetailIndex + 1];
                } else {
                    // If the last part is empty or 'quote-detail', it's a new quote
                    this.quoteId = null;
                }
            }

            // Store client ID for preloading
            this.preloadClientId = clientFromQuery;

            console.log('🔍 Quote ID extracted from URL:', this.quoteId);
            console.log('🔍 Client ID for preloading:', this.preloadClientId);
            console.log('🔍 Current URL:', window.location.href);
            console.log('🔍 URL pathname:', window.location.pathname);
            console.log('🔍 URL search:', window.location.search);
            
            // Better validation for quote ID
            if (!this.quoteId) {
                console.warn('⚠️ No Quote ID found in URL - this will create a new quote');
                console.log('📝 Expected URL format: /quote-detail/123 or /quote-detail/?id=123');
            } else {
                console.log('✅ Quote ID found, will load existing quote:', this.quoteId);
            }

            // Initialize event listeners
            this.initEventListeners();

            // Initialize rich editors
            this.initRichEditors();

            // Initialize preview functionality
            this.initPreviewFunctionality();

            // Fetch data (this ensures authentication is complete)
            // Use try-catch for individual data fetching to prevent page load failure
            try {
                await this.fetchClients();
                console.log('✅ Clients fetched successfully');
            } catch (error) {
                console.warn('⚠️ Failed to fetch clients, continuing with empty list:', error.message);
                this.clients = [];
            }
            
            try {
                await this.fetchProducts();
                console.log('✅ Products fetched successfully');
            } catch (error) {
                console.warn('⚠️ Failed to fetch products, continuing with empty list:', error.message);
                this.products = [];
            }

            // Set default dates AFTER authentication is complete
            await this.setDefaultDates();

            if (this.quoteId) {
                await this.fetchQuote();
            } else {
                // New quote - generate quote number
                await this.generateQuoteNumber();
            }

            // Initialize status refresh listeners for existing quotes
            if (this.quoteId) {
                this.initStatusRefreshListeners();
            }

            this.hideLoading();

        } catch (error) {
            console.error('🔧 Error initializing quote page:', error);
            console.error('🔧 Error stack:', error.stack);
            
            // Show specific error messages for different failure scenarios
            let errorMessage = 'Failed to load quote page: ' + error.message;
            if (error.message.includes('Authentication') || error.message.includes('401')) {
                errorMessage = 'Authentication required. Please log in to create quotes.';
            } else if (error.message.includes('company') || error.message.includes('NocoDB')) {
                errorMessage = 'Database connection issue. You might need to set up your company profile first.';
            }
            
            this.showError(errorMessage);
        }
    }

    async setDefaultDates() {
        const today = new Date();
        let expiryDays = 30; // Default fallback

        console.log('🔧 setDefaultDates: Starting to set default dates...');

        // Wait a bit if user is not authenticated yet (should not happen after moving this call)
        let currentUser = window.authManager.getUser();
        if (!currentUser) {
            console.log('🔧 setDefaultDates: User not authenticated yet, waiting...');
            await new Promise(resolve => setTimeout(resolve, 100));
            currentUser = window.authManager.getUser();
        }

        try {
            // Get current user with company expansion to load expiry time setting
            console.log('🔧 setDefaultDates: Current user:', currentUser);

            if (currentUser && currentUser.company && currentUser.company.length > 0) {
                console.log('🔧 setDefaultDates: User has company, fetching expanded data...');

                const userResponse = await window.apiClient.getRecord('users', currentUser.id, {
                    expand: 'company'
                });

                console.log('🔧 setDefaultDates: User response with expanded company:', userResponse);

                if (userResponse.expand && userResponse.expand.company && userResponse.expand.company[0]) {
                    const company = userResponse.expand.company[0];
                    console.log('🔧 setDefaultDates: Company data found:', company);

                    const expiryTime = company.expiry_time || '1 month';
                    console.log('🔧 setDefaultDates: Company expiry_time value:', expiryTime);

                    // Convert expiry time to days
                    const expiryTimeToDays = {
                        '7 days': 7,
                        '1 month': 30,
                        '2 months': 60,
                        '3 months': 90
                    };

                    expiryDays = expiryTimeToDays[expiryTime] || 30;

                    // Set the expiry time dropdown to match company setting
                    const expiryTimeSelect = document.getElementById('expiryTime');
                    if (expiryTimeSelect) {
                        expiryTimeSelect.value = expiryDays.toString();
                        console.log('🔧 setDefaultDates: Set expiry time dropdown to:', expiryDays);
                    } else {
                        console.warn('🔧 setDefaultDates: expiryTime dropdown element not found');
                    }

                    console.log('🔧 Loaded company expiry time:', expiryTime, '(', expiryDays, 'days)');
                } else {
                    console.warn('🔧 setDefaultDates: No company data found in expanded response');
                }
            } else {
                console.warn('🔧 setDefaultDates: User has no company or company array is empty');
            }
        } catch (error) {
            console.error('Failed to load company expiry time, using default:', error);
        }

        const expiryDate = new Date(today);
        expiryDate.setDate(today.getDate() + expiryDays);

        const todayString = today.toISOString().split('T')[0];
        const expiryString = expiryDate.toISOString().split('T')[0];

        console.log('🔧 setDefaultDates: Setting issue date to:', todayString);
        console.log('🔧 setDefaultDates: Setting expiry date to:', expiryString);
        console.log('🔧 setDefaultDates: Using expiry days:', expiryDays);

        this.issueDateInput.value = todayString;
        this.expiryDateInput.value = expiryString;

        console.log('🔧 setDefaultDates: Final input values:', {
            issueDate: this.issueDateInput.value,
            expiryDate: this.expiryDateInput.value
        });
    }

    initEventListeners() {
        // Action buttons are now handled dynamically in attachActionButtonListeners()

        // Client selection
        this.customerSelect?.addEventListener('change', () => this.onClientChange());
        this.setupSearchableClientDropdown();
        document.getElementById('new-client-btn')?.addEventListener('click', () => this.showCreateClientModal());

        // Line items
        document.getElementById('add-custom-line-btn')?.addEventListener('click', () => this.addLineItem());
        document.getElementById('add-from-products-btn')?.addEventListener('click', () => this.toggleProductSelector());
        document.getElementById('add-first-item-btn')?.addEventListener('click', () => this.addLineItem());
        document.getElementById('close-product-selector')?.addEventListener('click', () => this.toggleProductSelector());

        // Product search
        document.getElementById('product-search')?.addEventListener('input', (e) => this.filterProducts(e.target.value));

        // Load default content buttons
        document.getElementById('load-default-description-btn')?.addEventListener('click', () => this.loadDefaultDescription());
        document.getElementById('load-default-terms-btn')?.addEventListener('click', () => this.loadDefaultTerms());

        // File upload
        document.getElementById('file-upload-area')?.addEventListener('click', () => document.getElementById('file-input').click());
        document.getElementById('file-input')?.addEventListener('change', (e) => this.handleFileSelect(e));

        // Drag and drop for file upload
        const uploadArea = document.getElementById('file-upload-area');
        if (uploadArea) {
            uploadArea.addEventListener('dragover', (e) => this.handleDragOver(e));
            uploadArea.addEventListener('dragleave', (e) => this.handleDragLeave(e));
            uploadArea.addEventListener('drop', (e) => this.handleFileDrop(e));
        }

        // Currency change
        this.currencySelect?.addEventListener('change', () => this.onCurrencyChange());

        // Expiry time change
        document.getElementById('expiryTime')?.addEventListener('change', () => this.onExpiryTimeChange());

        // Form inputs for auto-save
        this.jobTitleInput?.addEventListener('input', () => this.updateQuoteTitle());

        // Create client modal
        document.getElementById('close-client-modal')?.addEventListener('click', () => this.hideCreateClientModal());
        document.getElementById('cancel-client-btn')?.addEventListener('click', () => this.hideCreateClientModal());
        document.getElementById('create-client-form')?.addEventListener('submit', (e) => this.createClient(e));

        // Edit client button
        document.getElementById('edit-client-btn')?.addEventListener('click', () => this.editSelectedClient());

        // Auto-save event listeners for all form inputs
        this.initAutoSaveListeners();

        // Product selector
        document.getElementById('add-from-products-btn')?.addEventListener('click', () => this.toggleProductSelector());
        document.getElementById('close-product-selector')?.addEventListener('click', () => this.toggleProductSelector());
        

    }

    initAutoSaveListeners() {
        // Main quote fields
        this.jobTitleInput?.addEventListener('input', () => this.triggerAutoSave());
        this.issueDateInput?.addEventListener('change', () => this.triggerAutoSave());
        this.expiryDateInput?.addEventListener('change', () => this.triggerAutoSave());
        this.currencySelect?.addEventListener('change', () => this.triggerAutoSave());
        this.customerSelect?.addEventListener('change', () => this.triggerAutoSave());

        // Rich editors - these will be handled in their own update methods
        // Project description and terms & conditions auto-save handled in updateEditorContent

        // Currency and expiry time changes
        this.currencySelect?.addEventListener('change', () => this.triggerAutoSave());
        document.getElementById('expiryTime')?.addEventListener('change', () => this.triggerAutoSave());
    }

    triggerAutoSave() {
        this.hasUnsavedChanges = true;

        // Clear existing timeout
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }

        // Set new timeout for auto-save
        this.autoSaveTimeout = setTimeout(() => {
            this.autoSave();
        }, this.autoSaveDelay);
    }

    // Silent auto-save for inline editing - no success popup
    triggerSilentAutoSave() {
        this.hasUnsavedChanges = true;

        // Clear existing timeout
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }

        // Set new timeout for auto-save
        this.autoSaveTimeout = setTimeout(() => {
            this.silentAutoSave();
        }, this.autoSaveDelay);
    }
        async autoSave() {
        if (!this.hasUnsavedChanges) return;

        // Don't auto-save if quote is not editable
        if (!this.isQuoteEditable()) {
            console.log('⏸️ Auto-save skipped - quote is not editable');
            return;
        }

        // Don't auto-save if we don't have enough data to create a valid quote
        const hasJobTitle = this.jobTitleInput?.value?.trim();
        const hasClient = this.customerSelect?.value;
        
        if (!hasJobTitle || !hasClient) {
            console.log('⏸️ Auto-save skipped - missing required fields (job title or client)');
            return;
        }

        // Additional validation to prevent auto-save with incomplete data
        const quoteData = this.gatherQuoteData();
        const requiredFields = ['title', 'client', 'quote_date', 'expiry_date', 'currency'];
        const missingFields = requiredFields.filter(field => !quoteData[field] || quoteData[field] === '');
        
        if (missingFields.length > 0) {
            console.log('⏸️ Auto-save skipped - missing required fields:', missingFields);
            return;
        }

        try {
            this.isAutoSaving = true; // Flag to indicate auto-save mode
            await this.saveQuote(false, true); // Save as draft, silent mode
            this.hasUnsavedChanges = false;
            console.log('✅ Auto-saved successfully');
        } catch (error) {
            console.error('❌ Auto-save failed:', error);
            // Don't show error messages for auto-save failures to avoid annoying users
        } finally {
            this.isAutoSaving = false; // Reset flag
        }
    }
    
    async silentAutoSave() {
        if (!this.hasUnsavedChanges) return;

        // Don't auto-save if quote is not editable
        if (!this.isQuoteEditable()) {
            console.log('⏸️ Silent auto-save skipped - quote is not editable');
            return;
        }

        // Don't auto-save if we don't have enough data to create a valid quote
        const hasJobTitle = this.jobTitleInput?.value?.trim();
        if (!hasJobTitle) {
            console.log('⏸️ Silent auto-save skipped - no job title yet');
            return;
        }

        try {
            this.isAutoSaving = true; // Flag to indicate auto-save mode
            await this.saveQuote(false, true); // Save as draft, silent mode
            this.hasUnsavedChanges = false;
            console.log('✅ Silent auto-saved successfully');
        } catch (error) {
            console.error('❌ Silent auto-save failed:', error);
        } finally {
            this.isAutoSaving = false; // Reset flag
        }
    }

    initRichEditors() {
        console.log('🔧 Initializing rich editors...');

        // Initialize rich text editors
        this.initEditor('projectDescription');
        this.initEditor('termsConditions');

        // Initialize toolbar buttons with proper event delegation
        document.querySelectorAll('.toolbar-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();

                const command = btn.getAttribute('data-command');
                console.log('🔧 Toolbar button clicked:', command);

                // Add visual feedback
                btn.classList.add('active');
                setTimeout(() => btn.classList.remove('active'), 200);

                this.executeCommand(command);
            });
        });

        console.log('🔧 Rich editors initialized successfully');
    }

    initEditor(editorId) {
        const editor = document.getElementById(editorId);
        if (!editor) {
            console.warn(`Editor with ID ${editorId} not found`);
            return;
        }

        console.log(`🔧 Initializing editor: ${editorId}`);

        // Set active editor on focus
        editor.addEventListener('focus', () => {
            console.log(`🔧 Editor focused: ${editorId}`);
            this.activeEditor = editor;

            // Add visual indicator for active editor
            document.querySelectorAll('.rich-editor').forEach(e => e.classList.remove('editor-active'));
            editor.classList.add('editor-active');
        });

        // Handle content changes with auto-save
        editor.addEventListener('input', () => {
            this.updateEditorContent(editorId, editor.innerHTML);
            // Auto-save after content changes
            this.triggerSilentAutoSave();
        });

        // Handle paste events to clean up pasted content
        editor.addEventListener('paste', (e) => {
            e.preventDefault();

            // Get plain text from clipboard
            const paste = (e.clipboardData || window.clipboardData).getData('text');

            // Insert as plain text
            const selection = window.getSelection();
            if (selection.getRangeAt && selection.rangeCount) {
                const range = selection.getRangeAt(0);
                range.deleteContents();

                // Create text node to preserve line breaks
                const textNode = document.createTextNode(paste);
                range.insertNode(textNode);

                // Move cursor to end of inserted text
                range.setStartAfter(textNode);
                range.collapse(true);
                selection.removeAllRanges();
                selection.addRange(range);

                // Trigger input event
                this.updateEditorContent(editorId, editor.innerHTML);
            }
        });

        // Prevent default behavior for Enter key to maintain formatting
        editor.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();

                // Insert a line break
                const selection = window.getSelection();
                if (selection.getRangeAt && selection.rangeCount) {
                    const range = selection.getRangeAt(0);
                    const br = document.createElement('br');
                    range.insertNode(br);

                    // Move cursor after the break
                    range.setStartAfter(br);
                    range.collapse(true);
                    selection.removeAllRanges();
                    selection.addRange(range);

                    this.updateEditorContent(editorId, editor.innerHTML);
                }
            }
        });

        console.log(`✅ Editor ${editorId} initialized successfully`);
    }

    executeCommand(command) {
        if (!this.activeEditor) {
            console.warn('No active editor found');
            return;
        }

        this.activeEditor.focus();

        try {
            // Modern implementation using Selection API
            const selection = window.getSelection();

            if (command === 'bold') {
                this.toggleBold();
            } else if (command === 'italic') {
                this.toggleItalic();
            } else if (command === 'underline') {
                this.toggleUnderline();
            } else if (command === 'heading') {
                this.toggleHeading();
            } else if (command === 'insertUnorderedList') {
                this.toggleList('ul');
            } else if (command === 'insertOrderedList') {
                this.toggleList('ol');
            }

            // Update content
            this.updateEditorContent(this.activeEditor.id, this.activeEditor.innerHTML);

        } catch (error) {
            console.error('Error executing command:', command, error);
            // Fallback to deprecated execCommand for older browsers
            try {
                if (command === 'heading') {
                    document.execCommand('formatBlock', false, 'h3');
                } else {
                    document.execCommand(command, false, null);
                }
                this.updateEditorContent(this.activeEditor.id, this.activeEditor.innerHTML);
            } catch (fallbackError) {
                console.error('Fallback execCommand also failed:', fallbackError);
            }
        }
    }

    toggleBold() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const selectedText = range.toString();

        if (selectedText) {
            const bold = document.createElement('strong');
            bold.textContent = selectedText;
            range.deleteContents();
            range.insertNode(bold);

            // Clear selection
            selection.removeAllRanges();

            // Place cursor after the bold element
            const newRange = document.createRange();
            newRange.setStartAfter(bold);
            newRange.collapse(true);
            selection.addRange(newRange);
        }
    }

    toggleItalic() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const selectedText = range.toString();

        if (selectedText) {
            const italic = document.createElement('em');
            italic.textContent = selectedText;
            range.deleteContents();
            range.insertNode(italic);

            // Clear selection and place cursor after
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.setStartAfter(italic);
            newRange.collapse(true);
            selection.addRange(newRange);
        }
    }

    toggleUnderline() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const selectedText = range.toString();

        if (selectedText) {
            const underline = document.createElement('u');
            underline.textContent = selectedText;
            range.deleteContents();
            range.insertNode(underline);

            // Clear selection and place cursor after
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.setStartAfter(underline);
            newRange.collapse(true);
            selection.addRange(newRange);
        }
    }

    toggleHeading() {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const selectedText = range.toString();

        if (selectedText) {
            const heading = document.createElement('h3');
            heading.textContent = selectedText;
            range.deleteContents();
            range.insertNode(heading);

            // Clear selection and place cursor after
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.setStartAfter(heading);
            newRange.collapse(true);
            selection.addRange(newRange);
        } else {
            // If no selection, create empty heading at cursor position
            const heading = document.createElement('h3');
            heading.innerHTML = 'Heading';
            range.insertNode(heading);

            // Select the heading text for easy editing
            const newRange = document.createRange();
            newRange.selectNodeContents(heading);
            selection.removeAllRanges();
            selection.addRange(newRange);
        }
    }

    toggleList(listType) {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;

        const range = selection.getRangeAt(0);
        const selectedText = range.toString();

        if (selectedText) {
            const list = document.createElement(listType);
            const listItem = document.createElement('li');
            listItem.textContent = selectedText;
            list.appendChild(listItem);

            range.deleteContents();
            range.insertNode(list);

            // Clear selection and place cursor after
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.setStartAfter(list);
            newRange.collapse(true);
            selection.addRange(newRange);
        } else {
            // If no selection, create empty list at cursor position
            const list = document.createElement(listType);
            const listItem = document.createElement('li');
            listItem.innerHTML = 'List item';
            list.appendChild(listItem);

            range.insertNode(list);

            // Select the list item text for easy editing
            const newRange = document.createRange();
            newRange.selectNodeContents(listItem);
            selection.removeAllRanges();
            selection.addRange(newRange);
        }
    }

    updateEditorContent(editorId, content) {
        if (editorId === 'projectDescription') {
            this.projectDescription = content;
        } else if (editorId === 'termsConditions') {
            this.termsConditions = content;
        }

        // Trigger auto-save when editor content changes
        this.triggerAutoSave();
    }

    async fetchClients(page = 1, perPage = 50) {
        try {
            // If this is the first load, pre-load specific client if needed
            if (page === 1) {
                let clientToPreload = null;

                // Case 1: Existing quote - fetch quote's client
                if (this.quoteId) {
                    try {
                        console.log('🔧 fetchClients: Fetching quote first to get client ID...');
                        const quote = await window.apiClient.getRecord('quotes', this.quoteId, {
                            expand: 'client'
                        });

                        if (quote.client) {
                            clientToPreload = quote.client;
                            console.log('🔧 fetchClients: Will pre-load quote client:', clientToPreload);
                        }
                    } catch (error) {
                        console.warn('🔧 fetchClients: Could not get quote client ID:', error);
                    }
                }
                // Case 2: New quote with preload client (from client-detail page)
                else if (this.preloadClientId) {
                    clientToPreload = this.preloadClientId;
                    console.log('🔧 fetchClients: Will pre-load client from URL:', clientToPreload);
                }

                // Fetch the specific client if we have one to preload
                if (clientToPreload) {
                    try {
                        const specificClient = await window.apiClient.getRecord('clients', clientToPreload);
                        this.clients = [specificClient];
                        console.log('🔧 fetchClients: Client pre-loaded:', specificClient.name);
                    } catch (error) {
                        console.warn('🔧 fetchClients: Could not pre-load specific client:', error);
                        this.clients = [];
                    }
                } else {
                    this.clients = [];
                }
            }

            // Replace this section in fetchClients method:
            // OLD CODE:
            // const response = await fetch('/api/collections/clients?filter=archived%20!=%20true&page=' + page + '&perPage=' + perPage, {
            //     method: 'GET',
            //     headers: { 'Content-Type': 'application/json' },
            //     credentials: 'include'
            // });
            // const data = await response.json();

            // NEW CODE:
            const data = await window.apiClient.getRecords('clients', {
                filter: 'archived != true',
                page: page,
                perPage: perPage
            });

            console.log('🔧 Direct fetch result:', {
                totalItems: data.totalItems,
                itemsLength: data.items?.length || 0,
                sampleItem: data.items?.[0]
            });
            // Debug: Check the structure of the first client
            if (data.items && data.items.length > 0) {
                console.log('🔍 First client structure:', {
                    id: data.items[0].id,
                    name: data.items[0].name,
                    company_id: data.items[0].company_id,
                    allKeys: Object.keys(data.items[0])
                });
            }

            if (page === 1) {
                // First load - merge with pre-loaded client if any
                const newClients = data.items || [];

                // If we have a pre-loaded client, merge without duplicates
                if (this.clients.length > 0) {
                    const preloadedClient = this.clients[0];
                    // Remove the pre-loaded client from the new list if it exists
                    const filteredNewClients = newClients.filter(client => client.id !== preloadedClient.id);
                    // Combine: pre-loaded client first, then alphabetical list
                    this.clients = [preloadedClient, ...filteredNewClients];
                } else {
                    this.clients = newClients;
                }

                this.clientsPagination = {
                    page: page,
                    perPage: perPage,
                    totalItems: data.totalItems || 0,
                    totalPages: data.totalPages || 1,
                    hasMore: page < (data.totalPages || 1)
                };
                this.populateClientSelect();
            } else {
                // Subsequent loads - append to array
                const newClients = data.items || [];
                this.clients.push(...newClients);
                this.clientsPagination.page = page;
                this.clientsPagination.hasMore = page < (data.totalPages || 1);

                // Update dropdown if it's open
                if (this.customerDropdown && this.customerDropdown.style.display !== 'none') {
                    this.renderClientOptions(this.clients);
                }
            }

            console.log(`🔧 Fetched page ${page}: ${data.items?.length || 0} clients (Total: ${this.clients.length}/${data.totalItems || 0})`);

        } catch (error) {
            console.error('Error fetching clients:', error);
        }
    }

    async fetchProducts() {
        try {
            console.log('🔍 fetchProducts: Starting to fetch products...');

            // Use the API client which handles both PocketBase and NocoDB
            const response = await window.apiClient.getRecords('products', {
                sort: 'name',
                perPage: 500
            });

            console.log('🔍 Products API response:', response);

            // Handle both PocketBase and NocoDB response formats
            if (response && response.items) {
                this.products = response.items;
                console.log('🔍 fetchProducts: Using response.items, count:', this.products.length);
            } else if (response && response.list) {
                this.products = response.list;
                console.log('🔍 fetchProducts: Using response.list, count:', this.products.length);
            } else if (Array.isArray(response)) {
                this.products = response;
                console.log('🔍 fetchProducts: Using response as array, count:', this.products.length);
            } else {
                console.error('🔍 fetchProducts: Unexpected response format:', response);
                this.products = [];
            }

            console.log('🔍 Products: Final products array:', this.products);
            console.log('🔍 Products: Number of products:', this.products.length);

            if (this.products.length > 0) {
                console.log('🔍 Products: Sample product data:', this.products[0]);
            }

            this.renderProducts();

        } catch (error) {
            console.error('Error fetching products:', error);
            this.products = [];
            this.renderProducts();
        }
    }

    async fetchQuote() {
        try {
            console.log('🔧 Fetching quote with ID:', this.quoteId);

            // Skip fetch if quote was just created via auto-save
            if (this.quoteJustCreated) {
                console.log('🔧 Skipping fetchQuote - quote was just created via auto-save');
                this.quoteJustCreated = false; // Reset flag
                return;
            }

            let quote;

            console.log('🔧 Fetching quote using API client...');

            // Use centralized API client which handles NocoDB/PocketBase fallback
            quote = await window.apiClient.getRecord('quotes', this.quoteId, {
                expand: 'client'
            });

            console.log('🔧 Quote fetched successfully:', quote);

            this.quote = quote;
            this.populateQuoteForm(quote);
            this.updatePageTitle();

            // Update editing controls based on quote status
            this.updateEditingControls();

        } catch (error) {
            console.error('🔧 Error fetching quote:', error);
            console.error('🔧 Error details:', {
                message: error.message,
                status: error.status,
                response: error.response,
                stack: error.stack
            });

            let errorMessage = 'Failed to load quote';

            // Better error handling
            if (error.message.includes('NocoDB not accessible')) {
                errorMessage = 'NocoDB not configured. Please set up NocoDB credentials in .env file.';
            } else if (error.status === 404 || (error.message && error.message.includes('404'))) {
                errorMessage = 'Quote not found - it may have been deleted or you don\'t have permission to view it.';
            } else if (error.status === 403) {
                errorMessage = 'You don\'t have permission to view this quote.';
            } else if (error.status === 401) {
                errorMessage = 'Authentication required. Please log in again.';
            } else if (error.message) {
                errorMessage = error.message;
            }

            console.log('🔧 Showing error:', errorMessage);
            this.showError(errorMessage);
        }
    }

    async generateQuoteNumber() {
        try {
            // Get the latest quote number
            const response = await window.apiClient.getRecords('quotes', {
                sort: '-created',
                perPage: 1
            });

            let nextNumber = 1;
            if (response.items && response.items.length > 0) {
                const lastQuote = response.items[0];
                const lastNumber = parseInt(lastQuote.quote_number?.replace(/\D/g, '')) || 0;
                nextNumber = lastNumber + 1;
            }

            const quoteNumber = `Q${String(nextNumber).padStart(4, '0')}`;
            document.getElementById('quote-number').textContent = quoteNumber;
            this.quoteNumber = quoteNumber;

        } catch (error) {
            console.error('Error generating quote number:', error);
            document.getElementById('quote-number').textContent = 'Draft';
        }
    }

    setupSearchableClientDropdown() {
        if (!this.customerSearchInput || !this.customerDropdown) return;

        // Debounce timer for search
        this.clientSearchTimeout = null;

        // Initialize pagination state
        this.clientsPagination = null;
        this.isSearching = false;

        // Search input event listeners
        this.customerSearchInput.addEventListener('input', (e) => {
            // Clear previous timeout
            if (this.clientSearchTimeout) {
                clearTimeout(this.clientSearchTimeout);
            }

            // Set new timeout for debounced search
            this.clientSearchTimeout = setTimeout(() => {
                this.filterClientOptions(e.target.value);
            }, 300); // 300ms delay
        });

        this.customerSearchInput.addEventListener('focus', () => {
            this.showClientDropdown();
        });

        this.customerSearchInput.addEventListener('keydown', (e) => {
            this.handleDropdownKeydown(e);
        });

        // Click outside to close dropdown
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.searchable-select-wrapper')) {
                this.hideClientDropdown();
            }
        });

        // Scroll detection for lazy loading
        if (this.customerOptions) {
            this.customerOptions.addEventListener('scroll', () => {
                this.handleClientDropdownScroll();
            });
        }

        // Dropdown icon click
        if (this.dropdownIcon) {
            this.dropdownIcon.addEventListener('click', () => {
                if (this.customerDropdown.style.display === 'none') {
                    this.showClientDropdown();
                    this.customerSearchInput.focus();
                } else {
                    this.hideClientDropdown();
                }
            });
        }
    }

    populateClientSelect() {
        if (!this.customerOptions) return;

        // Initialize the searchable dropdown with all clients
        this.renderClientOptions(this.clients);

        // Preload client if specified in URL
        if (this.preloadClientId) {
            console.log('Preloading client:', this.preloadClientId);
            this.selectClientById(this.preloadClientId);
        }
    }

    renderClientOptions(clients, append = false) {
        if (!this.customerOptions) return;

        if (clients.length === 0 && !append) {
            this.customerOptions.innerHTML = '<div class="client-no-results">No clients found. Try a different search term or create a new client.</div>';
            return;
        }

        console.log('🔍 Rendering client options with data:', clients.map(c => ({ id: c.id, name: c.name, company_id: c.company_id })));

        const clientsHtml = clients.map(client => `
            <div class="client-option" data-client-id="${client.id}">
                <div class="client-option-name">${Utils.escapeHtml(client.name || '')}</div>
                <div class="client-option-details">
                    ${client.email || ''} ${client.phone ? '• ' + client.phone : ''}
                </div>
            </div>
        `).join('');

        if (append) {
            // Remove any existing load more button
            const existingLoadMore = this.customerOptions.querySelector('.load-more-clients');
            if (existingLoadMore) {
                existingLoadMore.remove();
            }

            this.customerOptions.insertAdjacentHTML('beforeend', clientsHtml);
        } else {
            this.customerOptions.innerHTML = clientsHtml;
        }

        // Add load more button if there are more clients to load
        if (this.clientsPagination && this.clientsPagination.hasMore && !this.isSearching) {
            const loadMoreHtml = `
                <div class="load-more-clients">
                    <button type="button" class="btn-load-more-clients">
                        <i class="fas fa-chevron-down"></i>
                        Load more clients (${this.clients.length}/${this.clientsPagination.totalItems})
                    </button>
                </div>
            `;
            this.customerOptions.insertAdjacentHTML('beforeend', loadMoreHtml);

            // Add click listener for load more button
            const loadMoreBtn = this.customerOptions.querySelector('.btn-load-more-clients');
            if (loadMoreBtn) {
                loadMoreBtn.addEventListener('click', () => {
                    this.loadMoreClients();
                });
            }
        }

        // Add click listeners to client options (excluding load more button)
        this.customerOptions.querySelectorAll('.client-option').forEach(option => {
            option.addEventListener('click', (e) => {
                e.preventDefault();
                e.stopPropagation();

                const clientId = option.dataset.clientId;
                console.log('🔍 Client option clicked:', {
                    clientId: clientId,
                    clientName: option.querySelector('.client-option-name')?.textContent,
                    availableClients: this.clients.map(c => ({ id: c.id, name: c.name }))
                });

                // Call the selection method
                this.selectClientById(clientId);
            });
        });
    }

    async filterClientOptions(searchTerm) {
        if (!searchTerm.trim()) {
            this.isSearching = false;
            this.renderClientOptions(this.clients);
            this.showClientDropdown();
            return;
        }

        this.isSearching = true;

        // First filter local clients
        const filtered = this.clients.filter(client => {
            const name = (client.name || '').toLowerCase();
            const email = (client.email || '').toLowerCase();
            const phone = (client.phone || '').toLowerCase();
            const search = searchTerm.toLowerCase();

            return name.includes(search) || email.includes(search) || phone.includes(search);
        });

        // If local search returns few results, try server search
        if (filtered.length < 5 && searchTerm.length >= 2) {
            try {
                console.log('🔍 Performing server-side client search for:', searchTerm);

                // Show loading state in dropdown
                this.showClientSearchLoading();

                // Create filter for server search (name, email, or phone contains search term)
                const serverFilter = `(name ~ "${searchTerm}" || email ~ "${searchTerm}" || phone ~ "${searchTerm}") && status != "archived"`;

                const response = await window.apiClient.getRecords('clients', {
                    sort: 'name',
                    filter: serverFilter,
                    perPage: 50
                });

                const serverResults = response.items || [];
                console.log('🔍 Server search found', serverResults.length, 'additional clients');

                // Merge server results with local filtered results, avoiding duplicates
                const allResults = [...filtered];
                serverResults.forEach(serverClient => {
                    if (!allResults.find(client => client.id === serverClient.id)) {
                        allResults.push(serverClient);
                        // Also add to main clients array for future local searches
                        if (!this.clients.find(client => client.id === serverClient.id)) {
                            this.clients.push(serverClient);
                        }
                    }
                });

                this.renderClientOptions(allResults);
                this.showClientDropdown();
                return;

            } catch (error) {
                console.error('Server-side client search failed:', error);
                // Fall back to local results only
                this.renderClientOptions(filtered);
                this.showClientDropdown();
            } finally {
                this.isSearching = false;
            }
        } else {
            this.renderClientOptions(filtered);
            this.showClientDropdown();
            this.isSearching = false;
        }
    }

    async loadMoreClients() {
        if (!this.clientsPagination || !this.clientsPagination.hasMore) return;

        const nextPage = this.clientsPagination.page + 1;

        // Show loading state in load more button
        const loadMoreBtn = this.customerOptions.querySelector('.btn-load-more-clients');
        if (loadMoreBtn) {
            loadMoreBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Loading...';
            loadMoreBtn.disabled = true;
        }

        try {
            await this.fetchClients(nextPage, this.clientsPagination.perPage);

            // Re-render to include new clients and update load more button
            this.renderClientOptions(this.clients);

        } catch (error) {
            console.error('Error loading more clients:', error);
            if (loadMoreBtn) {
                loadMoreBtn.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Error loading clients';
            }
        }
    }

    handleClientDropdownScroll() {
        if (!this.customerOptions || this.isSearching) return;

        const scrollTop = this.customerOptions.scrollTop;
        const scrollHeight = this.customerOptions.scrollHeight;
        const clientHeight = this.customerOptions.clientHeight;

        // If user scrolled to within 50px of bottom, load more
        if (scrollTop + clientHeight >= scrollHeight - 50) {
            if (this.clientsPagination && this.clientsPagination.hasMore && !this.isLoadingMore) {
                this.isLoadingMore = true;
                this.loadMoreClients().finally(() => {
                    this.isLoadingMore = false;
                });
            }
        }
    }

    showClientSearchLoading() {
        if (!this.customerOptions) return;

        this.isSearching = true;
        this.customerOptions.innerHTML = `
            <div class="client-option loading">
                <i class="fas fa-spinner fa-spin"></i>
                <span>Searching...</span>
            </div>
        `;
        this.showClientDropdown();
    }

    selectClientById(clientId) {
        console.log('🔍 selectClientById called with:', clientId);
        console.log('🔍 Available clients:', this.clients.map(c => ({ id: c.id, name: c.name })));

        // Convert clientId to number to match the client.id type
        const numericClientId = parseInt(clientId, 10);
        console.log('🔍 Converted clientId to number:', numericClientId);

        // Try different comparison methods to find the client
        const client = this.clients.find(c => c.id === numericClientId) ||
            this.clients.find(c => c.id == numericClientId) ||
            this.clients.find(c => String(c.id) === String(numericClientId));

        if (!client) {
            console.warn('❌ Client not found in list:', numericClientId, 'Available clients:', this.clients.map(c => c.id));
            return;
        }

        console.log('✅ Selecting client:', client.name, 'ID:', numericClientId);

        // Update hidden input with the actual client ID
        this.customerSelect.value = client.id;

        // Update search input display with client name
        if (this.customerSearchInput) {
            this.customerSearchInput.value = client.name;
            // Clear any search term to show the selected client
            this.customerSearchInput.placeholder = 'Search or select a client...';
        }

        // Update the dropdown to show selected state
        this.updateClientDropdownSelection(client.id);

        // Hide dropdown
        this.hideClientDropdown();

        // Trigger change event on the hidden select
        const changeEvent = new Event('change', { bubbles: true });
        this.customerSelect.dispatchEvent(changeEvent);

        // Also trigger change event on the search input for any listeners
        if (this.customerSearchInput) {
            const inputChangeEvent = new Event('change', { bubbles: true });
            this.customerSearchInput.dispatchEvent(inputChangeEvent);
        }

        console.log('✅ Client selection complete:', {
            clientId: client.id,
            clientName: client.name,
            selectValue: this.customerSelect.value,
            inputValue: this.customerSearchInput?.value
        });
    }

    // Add this new method to update dropdown selection state
    updateClientDropdownSelection(selectedClientId) {
        if (!this.customerOptions) return;

        // Remove any existing selected state
        this.customerOptions.querySelectorAll('.client-option').forEach(option => {
            option.classList.remove('selected');
        });

        // Add selected state to the chosen client
        const selectedOption = this.customerOptions.querySelector(`[data-client-id="${selectedClientId}"]`);
        if (selectedOption) {
            selectedOption.classList.add('selected');
        }
    }

    showClientDropdown() {
        if (!this.customerDropdown) return;

        this.customerDropdown.style.display = 'block';
        if (this.dropdownIcon) {
            this.dropdownIcon.classList.add('open');
        }
    }

    hideClientDropdown() {
        if (!this.customerDropdown) return;

        this.customerDropdown.style.display = 'none';
        if (this.dropdownIcon) {
            this.dropdownIcon.classList.remove('open');
        }
    }

    handleDropdownKeydown(e) {
        const options = this.customerOptions.querySelectorAll('.client-option');
        if (options.length === 0) return;

        let currentHighlighted = this.customerOptions.querySelector('.client-option.highlighted');

        switch (e.key) {
            case 'ArrowDown':
                e.preventDefault();
                if (!currentHighlighted) {
                    options[0].classList.add('highlighted');
                } else {
                    currentHighlighted.classList.remove('highlighted');
                    const nextIndex = Math.min(Array.from(options).indexOf(currentHighlighted) + 1, options.length - 1);
                    options[nextIndex].classList.add('highlighted');
                }
                break;

            case 'ArrowUp':
                e.preventDefault();
                if (!currentHighlighted) {
                    options[options.length - 1].classList.add('highlighted');
                } else {
                    currentHighlighted.classList.remove('highlighted');
                    const prevIndex = Math.max(Array.from(options).indexOf(currentHighlighted) - 1, 0);
                    options[prevIndex].classList.add('highlighted');
                }
                break;

            case 'Enter':
                e.preventDefault();
                if (currentHighlighted) {
                    const clientId = currentHighlighted.dataset.clientId;
                    this.selectClientById(clientId);
                }
                break;

            case 'Escape':
                e.preventDefault();
                this.hideClientDropdown();
                break;
        }
    }

    populateQuoteForm(quote) {
        console.log('Populating quote form with data:', quote);

        // Basic quote details
        if (this.jobTitleInput) this.jobTitleInput.value = quote.title || '';

        // Format dates for HTML date inputs (YYYY-MM-DD)
        if (this.issueDateInput && quote.quote_date) {
            console.log('🔧 populateQuoteForm: Setting issue date from quote data:', quote.quote_date);
            this.issueDateInput.value = quote.quote_date.split(' ')[0]; // Remove time part if present
        }
        if (this.expiryDateInput && quote.expiry_date) {
            console.log('🔧 populateQuoteForm: Setting expiry date from quote data:', quote.expiry_date);
            this.expiryDateInput.value = quote.expiry_date.split(' ')[0]; // Remove time part if present
            console.log('🔧 populateQuoteForm: Overriding default expiry date with existing quote data');
        } else {
            console.log('🔧 populateQuoteForm: No expiry_date in quote data, keeping default values');
        }

        if (this.currencySelect) this.currencySelect.value = quote.currency || 'NOK';

        // Note: expiry_time is not stored in quotes collection, 
        // it's only used for calculation and comes from company settings

        // Quote number and status
        document.getElementById('quote-number').textContent = quote.quote_number || 'Draft';
        document.getElementById('quote-status').textContent = quote.status || 'draft';
        document.getElementById('quote-status').className = `status-badge ${quote.status || 'draft'}`;

        // Client selection
        if (quote.client) {
            this.selectClientById(quote.client);
        } else if (quote.expand?.client) {
            // Handle expanded client data
            this.selectClientById(quote.expand.client.id);
        }

        // Project description and terms
        if (quote.project_description) {
            this.projectDescriptionEditor.innerHTML = quote.project_description;
            this.projectDescription = quote.project_description;
        }

        if (quote.terms_conditions) {
            this.termsConditionsEditor.innerHTML = quote.terms_conditions;
            this.termsConditions = quote.terms_conditions;
        }

        // Line items
        if (quote.line_items) {
            try {
                // Try to parse line_items as JSON string first
                if (typeof quote.line_items === 'string') {
                    this.lineItems = JSON.parse(quote.line_items);
                } else {
                    this.lineItems = quote.line_items;
                }
                this.renderLineItems();
            } catch (error) {
                console.error('Error parsing line items:', error);
                this.lineItems = [];
            }
        } else if (quote.expand?.lineItems) {
            this.lineItems = quote.expand.lineItems;
            this.renderLineItems();
        }

        // Attachments (handle both PocketBase and NocoDB formats)
        if (quote.attachments) {
            let attachmentFiles = [];

            if (typeof quote.attachments === 'string' && quote.attachments.trim()) {
                // NocoDB format: comma-separated string
                attachmentFiles = quote.attachments.split(',').map(f => f.trim()).filter(f => f);
            } else if (Array.isArray(quote.attachments)) {
                // PocketBase format: array
                attachmentFiles = quote.attachments;
            }

            if (attachmentFiles.length > 0) {
                // Convert to attachment objects
                this.attachments = attachmentFiles.map((filename, index) => ({
                    id: `existing_${index}`,
                    name: filename,
                    url: window.apiClient.getFileUrl('quotes', quote.id, filename),
                    isExisting: true
                }));
                this.renderAttachments();
            }
        }

        this.currentCurrency = quote.currency || 'NOK';
        this.updateSummary();

        // Update editing controls based on quote status
        this.updateEditingControls();
    }

    onClientChange() {
        const clientId = this.customerSelect.value;
        const clientInfo = document.getElementById('selected-client-info');

        console.log('🔍 onClientChange called with clientId:', clientId);
        console.log('🔍 Available clients:', this.clients.map(c => ({ id: c.id, name: c.name })));

        if (clientId) {
            // Try to find client by ID (handle both string and numeric IDs)
            let client = this.clients.find(c => c.id === clientId);

            // If not found, try converting to number
            if (!client) {
                const numericClientId = parseInt(clientId, 10);
                client = this.clients.find(c => c.id === numericClientId);
                console.log('🔍 Trying numeric clientId:', numericClientId, 'Found:', !!client);
            }

            // If still not found, try string comparison
            if (!client) {
                client = this.clients.find(c => String(c.id) === String(clientId));
                console.log('🔍 Trying string comparison, Found:', !!client);
            }

            this.selectedClient = client;

            if (client && clientInfo) {
                console.log('🔍 Client found:', client.name);
                // Show client info
                clientInfo.style.display = 'block';

                // Update client info display
                this.updateClientInfoDisplay(client);
            } else {
                console.warn('🔍 Client not found for ID:', clientId);
                this.selectedClient = null;
                if (clientInfo) clientInfo.style.display = 'none';
            }
        } else {
            console.log('🔍 No client selected');
            this.selectedClient = null;
            if (clientInfo) clientInfo.style.display = 'none';
        }

        // Trigger auto-save when client changes
        this.triggerAutoSave();
    }

    updateClientInfoDisplay(client) {
        const emailItem = document.getElementById('client-email-item');
        const phoneItem = document.getElementById('client-phone-item');
        const addressItem = document.getElementById('client-address-item');

        // Email
        if (client.email && emailItem) {
            emailItem.style.display = 'flex';
            document.getElementById('client-email').textContent = client.email;
        } else if (emailItem) {
            emailItem.style.display = 'none';
        }

        // Phone
        if (client.phone && phoneItem) {
            phoneItem.style.display = 'flex';
            document.getElementById('client-phone').textContent = client.phone;
        } else if (phoneItem) {
            phoneItem.style.display = 'none';
        }

        // Address
        if (client.address && addressItem) {
            addressItem.style.display = 'flex';
            document.getElementById('client-address').textContent = client.address;
        } else if (addressItem) {
            addressItem.style.display = 'none';
        }
    }

    addLineItem(productData = null) {
        const newItem = {
            id: Date.now().toString(),
            name: productData?.name || '',
            description: productData?.description || '',
            quantity: 1,
            unit: productData?.unit || 'hours',
            costPrice: productData?.cost_price || 0,
            markupType: productData?.markup_type || 'percent',
            markupValue: productData?.markup_value || productData?.markup_percentage || 25,
            unitPrice: productData ? this.calculateSellingPrice(productData) : 0,
            discount: 0,
            vatRate: productData?.vat_rate || this.defaultVatRate
        };

        this.lineItems.push(newItem);
        this.renderLineItems();
        this.updateSummary();

        // Save to backend silently (no popup)
        this.triggerSilentAutoSave();
    }

    removeLineItem(index) {
        this.lineItems.splice(index, 1);
        this.renderLineItems();
        this.updateSummary();

        // Save to backend silently (no popup)
        this.triggerSilentAutoSave();
    }

    moveLineItemUp(index) {
        if (index <= 0) return; // Can't move first item up

        // Swap with previous item
        [this.lineItems[index - 1], this.lineItems[index]] = [this.lineItems[index], this.lineItems[index - 1]];

        this.renderLineItems();
        this.updateSummary();

        // Save to backend silently (no popup)
        this.triggerSilentAutoSave();
    }

    moveLineItemDown(index) {
        if (index >= this.lineItems.length - 1) return; // Can't move last item down

        // Swap with next item
        [this.lineItems[index], this.lineItems[index + 1]] = [this.lineItems[index + 1], this.lineItems[index]];

        this.renderLineItems();
        this.updateSummary();

        // Save to backend silently (no popup)
        this.triggerSilentAutoSave();
    }

    moveLineItem(fromIndex, toIndex) {
        if (toIndex >= 0 && toIndex < this.lineItems.length) {
            const item = this.lineItems.splice(fromIndex, 1)[0];
            this.lineItems.splice(toIndex, 0, item);
            this.renderLineItems();
        }
    }

    renderLineItems() {
        const container = document.getElementById('line-items-body');
        const emptyState = document.getElementById('line-items-empty');
        const summary = document.getElementById('line-items-summary');

        if (!container) return;

        if (this.lineItems.length === 0) {
            container.innerHTML = '';
            if (emptyState) emptyState.style.display = 'block';
            if (summary) summary.style.display = 'none';
            return;
        }

        if (emptyState) emptyState.style.display = 'none';
        if (summary) summary.style.display = 'flex';

        // Clear container
        container.innerHTML = '';

        // Render each line item using template
        this.lineItems.forEach((item, index) => {
            const lineItemElement = this.createLineItemElement(item, index);
            container.appendChild(lineItemElement);
        });
    }

    createLineItemElement(item, index) {
        // Create line item row dynamically like products page
        const container = document.createElement('div');

        // Calculate values
        const subtotal = this.calculateSubtotal(item);
        const lineTotal = this.calculateLineTotal(item);

        container.innerHTML = this.renderLineItemRow(item, index, subtotal, lineTotal);

        return container.firstElementChild;
    }

    renderLineItemRow(item, index, subtotal, lineTotal) {
        const isEditing = this.editingLineItemIndex === index;

        return `
            <div class="line-item-row ${isEditing ? 'editing' : ''}" data-line-id="${item.id}" data-index="${index}">
                <div class="line-items-grid" onclick="window.quoteDetailPage.toggleLineItemEdit(${index})">
                    <div class="line-items-col-name" data-label="Name">
                        <div class="line-name-display">${this.escapeHtml(item.name || 'Unnamed item')}</div>
                        ${item.description ? `<div class="line-description-display">${this.escapeHtml(item.description)}</div>` : ''}
                    </div>
                    <div class="line-items-col-qty" data-label="QTY">
                        <span class="line-qty-display">${item.quantity || 1} ${this.getUnitLabel(item.unit || 'hours')}</span>
                    </div>
                    <div class="line-items-col-price" data-label="Price">
                        <span class="line-price-display">${this.formatCurrency(item.unitPrice || 0)}</span>
                    </div>
                    <div class="line-items-col-vat" data-label="VAT">
                        <span class="line-vat-display">${this.formatCurrency(this.calculateVAT(item))}</span>
                    </div>
                    <div class="line-items-col-discount" data-label="Discount">
                        <span class="line-discount-display">${item.discount || 0}%</span>
                    </div>
                    <div class="line-items-col-total" data-label="Total">
                        <div class="line-total-display">
                            <div class="total-inc-vat">${this.formatCurrency(lineTotal)}</div>
                        </div>
                    </div>
                    <div class="line-items-col-actions" data-label="Actions">
                        <button type="button" class="btn-action btn-move-up" title="Move up" ${index === 0 ? 'disabled' : ''} onclick="event.stopPropagation(); window.quoteDetailPage.moveLineItemUp(${index});">
                            <i class="fas fa-chevron-up"></i>
                        </button>
                        <button type="button" class="btn-action btn-move-down" title="Move down" ${index === this.lineItems.length - 1 ? 'disabled' : ''} onclick="event.stopPropagation(); window.quoteDetailPage.moveLineItemDown(${index});">
                            <i class="fas fa-chevron-down"></i>
                        </button>
                        <button type="button" class="btn-action btn-delete" title="Delete line item" onclick="event.stopPropagation(); window.quoteDetailPage.removeLineItem(${index});">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </div>
                ${isEditing ? this.renderLineItemInlineEditForm(item, index) : ''}
            </div>
        `;
    }

    renderLineItemInlineEditForm(item, index) {
        return `
            <div class="inline-edit-form">
                <!-- First row: Name and Description -->
                <div class="inline-edit-name-row">
                    <div class="form-field">
                        <label>Name</label>
                        <input type="text" 
                               value="${this.escapeHtml(item.name || '')}" 
                               onchange="window.quoteDetailPage.updateEditableLineItem('name', this.value)"
                               class="input"
                               placeholder="Item name">
                    </div>
                    <div class="form-field">
                        <label>Description</label>
                        <input type="text" 
                               value="${this.escapeHtml(item.description || '')}" 
                               onchange="window.quoteDetailPage.updateEditableLineItem('description', this.value)"
                               class="input"
                               placeholder="Item description">
                    </div>
                </div>
                
                <!-- Second row: Other fields -->
                <div class="inline-edit-grid">
                    <div class="form-field">
                        <label>Quantity</label>
                        <input type="number" 
                               value="${item.quantity || 1}" 
                               onchange="window.quoteDetailPage.updateEditableLineItem('quantity', this.value)"
                               class="input"
                               step="0.01"
                               min="0.01"
                               placeholder="1">
                    </div>
                    <div class="form-field">
                        <label>Unit Type</label>
                        <select onchange="window.quoteDetailPage.updateEditableLineItem('unit', this.value)" class="input">
                            <option value="hours" ${item.unit === 'hours' ? 'selected' : ''}>Hours</option>
                            <option value="pieces" ${item.unit === 'pieces' ? 'selected' : ''}>Pieces</option>
                            <option value="m2" ${item.unit === 'm2' ? 'selected' : ''}>m²</option>
                            <option value="meters" ${item.unit === 'meters' ? 'selected' : ''}>Meters</option>
                            <option value="kg" ${item.unit === 'kg' ? 'selected' : ''}>kg</option>
                            <option value="liters" ${item.unit === 'liters' ? 'selected' : ''}>Liters</option>
                            <option value="days" ${item.unit === 'days' ? 'selected' : ''}>Days</option>
                            <option value="each" ${item.unit === 'each' ? 'selected' : ''}>Each</option>
                        </select>
                    </div>
                    <div class="form-field">
                        <label>Cost</label>
                        <div class="input-with-suffix">
                            <input type="number" 
                                   value="${item.costPrice || 0}" 
                                   onchange="window.quoteDetailPage.updateEditableLineItem('costPrice', this.value)"
                                   class="input"
                                   step="0.01"
                                   min="0"
                                   placeholder="0">
                            <span>${this.currentCurrency}</span>
                        </div>
                    </div>
                    <div class="form-field">
                        <label>Markup</label>
                        <div class="markup-container">
                            <input type="number" 
                                   value="${item.markupValue || 0}" 
                                   onchange="window.quoteDetailPage.updateEditableLineItem('markupValue', this.value)"
                                   class="input"
                                   step="0.01"
                                   placeholder="25">
                            <div class="markup-toggle">
                                <button type="button" 
                                        onclick="window.quoteDetailPage.updateEditableLineItem('markupType', 'percent')"
                                        class="markup-btn ${item.markupType === 'percent' || !item.markupType ? 'active' : ''}">%</button>
                                <button type="button" 
                                        onclick="window.quoteDetailPage.updateEditableLineItem('markupType', 'fixed')"
                                        class="markup-btn ${item.markupType === 'fixed' ? 'active' : ''}">${this.currentCurrency}</button>
                            </div>
                        </div>
                    </div>
                    <div class="form-field">
                        <label>Discount</label>
                        <div class="input-with-suffix">
                            <input type="number" 
                                   value="${item.discount || 0}" 
                                   onchange="window.quoteDetailPage.updateEditableLineItem('discount', this.value)"
                                   class="input"
                                   min="0"
                                   max="100"
                                   step="0.01"
                                   placeholder="0">
                            <span>%</span>
                        </div>
                    </div>
                    <div class="form-field">
                        <label>VAT</label>
                        <div class="input-with-suffix">
                            <input type="number" 
                                   value="${item.vatRate || 25}" 
                                   onchange="window.quoteDetailPage.updateEditableLineItem('vatRate', this.value)"
                                   class="input"
                                   min="0"
                                   max="100"
                                   step="0.1"
                                   placeholder="25">
                            <span>%</span>
                        </div>
                    </div>
                </div>
                
                <!-- Actions -->
                <div class="inline-edit-actions">
                    <!-- Auto-save active - no buttons needed -->
                </div>
            </div>
        `;
    }

    // ========================================
    // INLINE EDITING METHODS FOR LINE ITEMS
    // ========================================

    toggleLineItemEdit(index) {
        if (this.editingLineItemIndex === index) {
            this.editingLineItemIndex = null;
            this.editableLineItem = null;
        } else {
            this.editingLineItemIndex = index;

            // Copy line item data for editing
            const lineItem = this.lineItems[index];
            if (lineItem) {
                this.editableLineItem = { ...lineItem };
            }
        }
        this.renderLineItems();
    }

    cancelLineItemEdit() {
        this.editingLineItemIndex = null;
        this.editableLineItem = null;
        this.renderLineItems();
    }

    saveLineItemEdit() {
        if (this.editingLineItemIndex === null || !this.editableLineItem) return;

        // Calculate unit price from cost + markup
        this.editableLineItem.unitPrice = this.calculateUnitPrice(this.editableLineItem);

        // Update the line item in the array
        this.lineItems[this.editingLineItemIndex] = { ...this.editableLineItem };

        // Close editing mode
        this.editingLineItemIndex = null;
        this.editableLineItem = null;

        // Re-render
        this.renderLineItems();
        this.updateSummary();
    }

    updateEditableLineItem(field, value) {
        if (!this.editableLineItem) return;

        // Validation
        if (field === 'name' && (!value || value.trim() === '')) {
            // Name is required - don't save if empty
            console.warn('Name is required');
            return;
        }

        if (['costPrice', 'unitPrice', 'markupValue', 'vatRate', 'discount'].includes(field)) {
            const numValue = parseFloat(value);
            if (isNaN(numValue) || numValue < 0) {
                // Invalid number - don't save
                console.warn(`Invalid number for ${field}: ${value}`);
                return;
            }
            value = numValue;
        }

        // Apply the validated value
        this.editableLineItem[field] = value;

        // Special handling for markup type changes - update toggle buttons visually
        if (field === 'markupType') {
            this.updateMarkupToggleButtons(value);
        }

        // If it's a price-related field, recalculate unit price
        if (['costPrice', 'markupValue', 'markupType'].includes(field)) {
            this.editableLineItem.unitPrice = this.calculateUnitPrice(this.editableLineItem);
        }

        // Auto-save the line item changes
        this.autoSaveLineItem();

        // DO NOT re-render while user is still editing - this destroys their input!
        // Only update the summary to reflect new totals
        this.updateSummary();
    }

    updateMarkupToggleButtons(markupType) {
        // Find the markup toggle buttons in the current inline edit form
        const markupButtons = document.querySelectorAll('.markup-btn');
        markupButtons.forEach(btn => {
            btn.classList.remove('active');
            if ((markupType === 'percent' && btn.textContent.includes('%')) ||
                (markupType === 'fixed' && !btn.textContent.includes('%'))) {
                btn.classList.add('active');
            }
        });
    }

    autoSaveLineItem() {
        if (this.editingLineItemIndex === null || !this.editableLineItem) return;

        // Calculate unit price from cost + markup
        this.editableLineItem.unitPrice = this.calculateUnitPrice(this.editableLineItem);

        // Update the line item in the array
        this.lineItems[this.editingLineItemIndex] = { ...this.editableLineItem };

        // Update the visible table values in real-time
        this.updateTableValuesRealTime(this.editingLineItemIndex, this.editableLineItem);

        // Update summary
        this.updateSummary();

        // Trigger silent auto-save (no popup)
        this.triggerSilentAutoSave();
    }

    updateTableValuesRealTime(index, item) {
        // Find the table row for this line item
        const row = document.querySelector(`[data-index="${index}"]`);
        if (!row) return;

        try {
            // Update visible values in the main table
            const nameDisplay = row.querySelector('.line-name-display');
            const descDisplay = row.querySelector('.line-description-display');
            const qtyDisplay = row.querySelector('.line-qty-display');
            const typeDisplay = row.querySelector('.line-type-display');
            const priceDisplay = row.querySelector('.line-price-display');
            const vatDisplay = row.querySelector('.line-vat-display');
            const discountDisplay = row.querySelector('.line-discount-display');

            if (nameDisplay) nameDisplay.textContent = item.name || 'Unnamed item';
            if (descDisplay) {
                if (item.description) {
                    descDisplay.textContent = item.description;
                    descDisplay.style.display = 'block';
                } else {
                    descDisplay.style.display = 'none';
                }
            }
            if (qtyDisplay) qtyDisplay.textContent = item.quantity || 1;
            if (typeDisplay) typeDisplay.textContent = this.getUnitLabel(item.unit || 'hours');
            if (priceDisplay) priceDisplay.textContent = this.formatCurrency(item.unitPrice || 0);
            if (vatDisplay) vatDisplay.textContent = `${item.vatRate || 25}%`;
            if (discountDisplay) discountDisplay.textContent = `${item.discount || 0}%`;

            // Update totals
            const subtotal = this.calculateSubtotal(item);
            const lineTotal = this.calculateLineTotal(item);

            const totalExVat = row.querySelector('.total-ex-vat');
            const totalIncVat = row.querySelector('.total-inc-vat');

            if (totalExVat) totalExVat.textContent = this.formatCurrency(subtotal);
            if (totalIncVat) totalIncVat.textContent = this.formatCurrency(lineTotal);

        } catch (error) {
            console.warn('Could not update table values in real-time:', error);
        }
    }

    calculateUnitPrice(item) {
        const cost = parseFloat(item.costPrice) || 0;
        const markup = parseFloat(item.markupValue) || 0;

        if (item.markupType === 'fixed') {
            return cost + markup;
        }
        // Percentage markup
        return cost * (1 + markup / 100);
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }

    getUnitLabel(unit) {
        const unitLabels = {
            'hours': 'Hours',
            'pieces': 'Pieces',
            'm2': 'Square Meters',
            'meters': 'Meters',
            'kg': 'Kilograms',
            'liters': 'Liters',
            'days': 'Days',
            'each': 'Each',
            'stk': 'Pieces',
            'timer': 'Hours'
        };
        return unitLabels[unit] || unit;
    }

    updateLineItemFromInput(row, index) {
        if (!this.lineItems[index]) return;

        const qtyInput = row.querySelector('.line-qty-input');
        const unitSelect = row.querySelector('.line-unit-input');
        const discountInput = row.querySelector('.line-discount-input');

        // Update line item data (name and description only updated from edit panel)
        this.lineItems[index].quantity = parseFloat(qtyInput.value) || 1;
        this.lineItems[index].unit = unitSelect.value;
        this.lineItems[index].discount = parseFloat(discountInput.value) || 0;

        // Recalculate totals and update display
        const item = this.lineItems[index];
        const subtotal = this.calculateSubtotal(item);
        const lineTotal = this.calculateLineTotal(item);

        row.querySelector('.total-ex-vat').textContent = this.formatCurrency(subtotal);
        row.querySelector('.total-inc-vat').textContent = this.formatCurrency(lineTotal);

        // Update quote summary
        this.updateSummary();
    }

    openEditPanel(index) {
        // Close any existing edit panel
        this.closeEditPanel();

        const item = this.lineItems[index];
        const container = document.getElementById('line-item-edit-panels');

        // Create edit panel from template
        const template = document.getElementById('line-item-edit-template');
        const panelElement = template.content.cloneNode(true);
        const panel = panelElement.querySelector('.line-item-edit-panel');

        // Set data attributes
        panel.setAttribute('data-line-id', item.id);
        panel.setAttribute('data-index', index);

        // Populate form fields
        panel.querySelector('.edit-name').value = item.name || '';
        panel.querySelector('.edit-description').value = item.description || '';
        panel.querySelector('.edit-quantity').value = item.quantity || 1;
        panel.querySelector('.edit-unit-type').value = item.unit || 'hours';
        panel.querySelector('.edit-cost-price').value = item.costPrice || 0;
        panel.querySelector('.edit-markup-type').value = item.markupType || 'percent';
        panel.querySelector('.edit-markup-value').value = item.markupValue || 25;
        panel.querySelector('.edit-vat-rate').value = item.vatRate || 25;

        // Update currency symbols
        panel.querySelector('.currency-symbol').textContent = this.currentCurrency;

        // Update markup unit based on type
        this.updateMarkupUnit(panel, item.markupType);

        // Add event listeners
        this.addEditPanelListeners(panel, index);

        // Show panel with animation
        container.appendChild(panelElement);
        panel.style.display = 'block';

        // Store reference
        this.currentEditPanel = panel;
        this.currentEditIndex = index;
    }

    addEditPanelListeners(panel, index) {
        // Escape key to close and save
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                this.saveEditPanel(index);
                document.removeEventListener('keydown', handleKeyDown);
            }
        };
        document.addEventListener('keydown', handleKeyDown);

        // Markup type change
        panel.querySelector('.edit-markup-type').addEventListener('change', (e) => {
            this.updateMarkupUnit(panel, e.target.value);
            this.updateLiveLineItem(panel, index);
        });

        // Unit type change
        panel.querySelector('.edit-unit-type').addEventListener('change', () => {
            this.updateLiveLineItem(panel, index);
        });

        // Real-time updates to line item
        const calcFields = ['.edit-cost-price', '.edit-markup-value', '.edit-quantity', '.edit-vat-rate', '.edit-name', '.edit-description', '.edit-unit-type'];
        calcFields.forEach(selector => {
            const field = panel.querySelector(selector);
            if (field) {
                field.addEventListener('input', () => {
                    this.updateLiveLineItem(panel, index);
                });
            }
        });
    }

    updateMarkupUnit(panel, markupType) {
        const markupUnit = panel.querySelector('.markup-unit');
        if (markupUnit) {
            markupUnit.textContent = markupType === 'percent' ? '%' : this.currentCurrency;
        }
    }

    updateLiveLineItem(panel, index) {
        const costPrice = parseFloat(panel.querySelector('.edit-cost-price').value) || 0;
        const markupType = panel.querySelector('.edit-markup-type').value;
        const markupValue = parseFloat(panel.querySelector('.edit-markup-value').value) || 0;
        const quantity = parseFloat(panel.querySelector('.edit-quantity').value) || 0;
        const vatRate = parseFloat(panel.querySelector('.edit-vat-rate').value) || 0;
        const name = panel.querySelector('.edit-name').value;
        const description = panel.querySelector('.edit-description').value;
        const unit = panel.querySelector('.edit-unit-type').value;

        // Calculate unit price
        let unitPrice;
        if (markupType === 'percent') {
            unitPrice = costPrice * (1 + markupValue / 100);
        } else {
            unitPrice = costPrice + markupValue;
        }

        // Calculate line totals
        const lineTotalExVat = unitPrice * quantity;
        const vatAmount = lineTotalExVat * (vatRate / 100);
        const lineTotalIncVat = lineTotalExVat + vatAmount;

        // Update the actual line item data
        this.lineItems[index] = {
            ...this.lineItems[index],
            name,
            description,
            quantity,
            unit,
            costPrice,
            markupType,
            markupValue,
            unitPrice,
            vatRate
        };

        // Update the visible line item row
        const lineRow = document.querySelector(`[data-index="${index}"]`);
        if (lineRow) {
            lineRow.querySelector('.line-name-display').textContent = name || 'Unnamed item';
            lineRow.querySelector('.line-description-display').textContent = description || '';
            lineRow.querySelector('.line-qty-input').value = quantity;
            lineRow.querySelector('.line-unit-input').value = unit;
            lineRow.querySelector('.line-price-display').textContent = this.formatCurrency(unitPrice);

            const subtotal = unitPrice * quantity * (1 - (this.lineItems[index].discount || 0) / 100);
            const lineTotal = subtotal + (subtotal * (vatRate / 100));
            lineRow.querySelector('.total-ex-vat').textContent = this.formatCurrency(subtotal);
            lineRow.querySelector('.total-inc-vat').textContent = this.formatCurrency(lineTotal);
        }

        // Update quote summary
        this.updateSummary();

        // Trigger auto-save
        this.triggerAutoSave();
    }

    saveEditPanel(index) {
        const panel = this.currentEditPanel;
        if (!panel) return;

        // Extract values from form
        const updatedItem = {
            ...this.lineItems[index],
            name: panel.querySelector('.edit-name').value,
            description: panel.querySelector('.edit-description').value,
            quantity: parseFloat(panel.querySelector('.edit-quantity').value) || 1,
            unit: panel.querySelector('.edit-unit-type').value,
            costPrice: parseFloat(panel.querySelector('.edit-cost-price').value) || 0,
            markupType: panel.querySelector('.edit-markup-type').value,
            markupValue: parseFloat(panel.querySelector('.edit-markup-value').value) || 0,
            vatRate: parseFloat(panel.querySelector('.edit-vat-rate').value) || 25
        };

        // Calculate unit price based on markup
        if (updatedItem.markupType === 'percent') {
            updatedItem.unitPrice = updatedItem.costPrice * (1 + updatedItem.markupValue / 100);
        } else {
            updatedItem.unitPrice = updatedItem.costPrice + updatedItem.markupValue;
        }

        // Update the line item
        this.lineItems[index] = updatedItem;

        // Close panel and refresh display
        this.closeEditPanel();
        this.renderLineItems();
        this.updateSummary();
    }

    closeEditPanel() {
        if (this.currentEditPanel) {
            this.currentEditPanel.remove();
            this.currentEditPanel = null;
            this.currentEditIndex = null;
        }
    }

    updateLineItem(index, field, value) {
        if (this.lineItems[index]) {
            this.lineItems[index][field] = value;
            this.updateSummary();

            // Re-render to update totals
            this.renderLineItems();
        }
    }

    calculateLineTotal(item) {
        const subtotal = this.calculateSubtotal(item);
        const vat = this.calculateVAT(item);
        return subtotal + vat;
    }

    calculateSubtotal(item) {
        const baseAmount = item.quantity * item.unitPrice;
        const discountAmount = baseAmount * (item.discount / 100);
        return baseAmount - discountAmount;
    }

    calculateVAT(item) {
        const subtotal = this.calculateSubtotal(item);
        return subtotal * (item.vatRate / 100);
    }

    calculateProfit(item) {
        const costPrice = parseFloat(item.costPrice) || 0;
        const markupValue = parseFloat(item.markupValue) || 0;
        const quantity = parseFloat(item.quantity) || 1;

        let profitPerUnit;
        if (item.markupType === 'percent') {
            // For percentage markup: profit = cost * (markup% / 100)
            profitPerUnit = costPrice * (markupValue / 100);
        } else {
            // For fixed markup: profit = markup value
            profitPerUnit = markupValue;
        }

        return profitPerUnit * quantity;
    }

    calculateSellingPrice(product) {
        if (!product.cost_price) return product.selling_price || 0;

        const costPrice = parseFloat(product.cost_price);
        const markupType = product.markup_type || 'percent';
        const markupValue = parseFloat(product.markup_value) || parseFloat(product.markup_percentage) || 25;

        if (markupType === 'percent') {
            return costPrice * (1 + markupValue / 100);
        } else {
            return costPrice + markupValue;
        }
    }

    toggleProductSelector() {
        const selector = document.getElementById('product-selector');
        const button = document.getElementById('add-from-products-btn');

        if (selector) {
            this.isProductSelectorOpen = !this.isProductSelectorOpen;
            selector.style.display = this.isProductSelectorOpen ? 'block' : 'none';

            // Update button text
            if (button) {
                const icon = button.querySelector('i');
                const text = this.isProductSelectorOpen ? 'Hide Products' : 'Add from Products';
                button.innerHTML = `${icon.outerHTML} ${text}`;
            }

            if (this.isProductSelectorOpen) {
                this.renderProducts();
            }
        }
    }

    renderProducts() {
        const container = document.getElementById('product-list');
        if (!container) return;

        const filteredProducts = this.getFilteredProducts();

        if (filteredProducts.length === 0) {
            container.innerHTML = `
                <div class="product-selector-empty">
                    <i class="fas fa-search"></i>
                    <p>No products found</p>
                </div>
            `;
            return;
        }

        container.innerHTML = filteredProducts.map(product => `
            <div class="product-selector-item" onclick="window.quoteDetailPage.selectProduct('${product.id}')">
                <div class="product-item-info">
                    <div class="product-item-name">${product.name}</div>
                    ${product.description ? `<div class="product-item-description">${product.description}</div>` : ''}
                </div>
                <div class="product-item-price">${this.formatCurrency(this.calculateSellingPrice(product))}</div>
                <div class="product-item-action">
                    <i class="fas fa-plus"></i>
                </div>
            </div>
        `).join('');
    }

    getFilteredProducts() {
        const searchTerm = document.getElementById('product-search')?.value?.toLowerCase() || '';

        if (!searchTerm) return this.products;

        return this.products.filter(product =>
            product.name.toLowerCase().includes(searchTerm) ||
            (product.description && product.description.toLowerCase().includes(searchTerm))
        );
    }

    filterProducts(searchTerm) {
        this.renderProducts();
    }

    selectProduct(productId) {
        const product = this.products.find(p => p.id === productId);
        if (product) {
            this.addLineItem(product);
            // Don't close the selector, keep it open for multiple selections
        }
    }

    updateSummary() {
        const profitTotal = this.lineItems.reduce((sum, item) => sum + this.calculateProfit(item), 0);
        const subtotal = this.lineItems.reduce((sum, item) => sum + this.calculateSubtotal(item), 0);
        const vatTotal = this.lineItems.reduce((sum, item) => sum + this.calculateVAT(item), 0);
        const total = subtotal + vatTotal;

        // Update line items summary
        const profitEl = document.getElementById('profit-amount');
        const subtotalEl = document.getElementById('subtotal-amount');
        const vatEl = document.getElementById('vat-amount');
        const totalEl = document.getElementById('total-amount');

        if (profitEl) profitEl.textContent = this.formatCurrency(profitTotal);
        if (subtotalEl) subtotalEl.textContent = this.formatCurrency(subtotal);
        if (vatEl) vatEl.textContent = this.formatCurrency(vatTotal);
        if (totalEl) totalEl.textContent = this.formatCurrency(total);

        // Update quote summary card
        const summarySubtotal = document.getElementById('summary-subtotal');
        const summaryVat = document.getElementById('summary-vat');
        const summaryTotal = document.getElementById('summary-total');

        if (summarySubtotal) summarySubtotal.textContent = this.formatCurrency(subtotal);
        if (summaryVat) summaryVat.textContent = this.formatCurrency(vatTotal);
        if (summaryTotal) summaryTotal.textContent = this.formatCurrency(total);
    }

    formatCurrency(amount) {
        const formattedAmount = new Intl.NumberFormat('nb-NO', {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2
        }).format(amount || 0);

        // Return Norwegian format: "31,25 kr" instead of "NOK 31,25"
        if (this.currentCurrency === 'NOK') {
            return `${formattedAmount} kr`;
        } else {
            // For other currencies, use standard format
            return new Intl.NumberFormat('nb-NO', {
                style: 'currency',
                currency: this.currentCurrency,
                minimumFractionDigits: 2
            }).format(amount || 0);
        }
    }

    onCurrencyChange() {
        this.currentCurrency = this.currencySelect.value;
        this.renderLineItems();
        this.updateSummary();

        // Trigger auto-save when currency changes
        this.triggerAutoSave();
    }

    onExpiryTimeChange() {
        const expiryTimeSelect = document.getElementById('expiryTime');
        const expiryDateInput = document.getElementById('expiryDate');

        if (!expiryTimeSelect || !expiryDateInput) return;

        const days = parseInt(expiryTimeSelect.value);
        const issueDate = new Date(this.issueDateInput.value || new Date());
        const expiryDate = new Date(issueDate);
        expiryDate.setDate(issueDate.getDate() + days);

        expiryDateInput.value = expiryDate.toISOString().split('T')[0];

        // Trigger auto-save when expiry time changes
        this.triggerAutoSave();
    }

    updateQuoteTitle() {
        const title = this.jobTitleInput?.value || 'New Quote';
        document.getElementById('quote-title').textContent = title;
        this.updatePageTitle();

        // Auto-save is triggered by the input event listener, no need to call here
    }

    // File handling
    handleFileSelect(event) {
        const files = Array.from(event.target.files);
        this.processFiles(files);
    }

    handleDragOver(event) {
        event.preventDefault();
        event.currentTarget.classList.add('drag-over');
    }

    handleDragLeave(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');
    }

    handleFileDrop(event) {
        event.preventDefault();
        event.currentTarget.classList.remove('drag-over');

        const files = Array.from(event.dataTransfer.files);
        this.processFiles(files);
    }

    processFiles(files) {
        console.log('🔧 processFiles called with:', files);
        console.log('🔧 Current attachments count:', this.attachments.length);

        // Check if adding these files would exceed max limit of 10 files
        const currentCount = this.attachments.length;
        const newCount = currentCount + files.length;

        if (newCount > 10) {
            alert(`Cannot add ${files.length} files. Maximum of 10 files allowed. Currently have ${currentCount} files.`);
            return;
        }

        let validFiles = [];

        files.forEach(file => {
            console.log('🔧 Processing file:', file.name, file.size, 'bytes');

            if (file.size > 52428800) { // 50MB limit (52428800 bytes)
                alert(`File ${file.name} is too large. Maximum size is 50MB.`);
                return;
            }

            const attachment = {
                id: Date.now().toString() + Math.random() + Math.random(), // More unique ID
                file: file,
                name: file.name,
                size: file.size,
                type: file.type,
                isExisting: false
            };

            console.log('🔧 Adding attachment:', attachment);
            this.attachments.push(attachment);
            validFiles.push(attachment);
        });

        console.log('🔧 Updated attachments array:', this.attachments);
        console.log('🔧 Valid files to upload:', validFiles.length);

        this.renderAttachments();

        // Batch upload all valid files together instead of triggering auto-save
        if (validFiles.length > 0) {
            this.uploadFilesImmediately(validFiles);
        }

        // Clear file input
        const fileInput = document.getElementById('file-input');
        if (fileInput) fileInput.value = '';
    }

    renderAttachments() {
        const container = document.getElementById('attachment-items');
        const attachmentsList = document.getElementById('attachments-list');

        if (!container || !attachmentsList) return;

        if (this.attachments.length === 0) {
            attachmentsList.style.display = 'none';
            return;
        }

        attachmentsList.style.display = 'block';

        container.innerHTML = this.attachments.map((attachment, index) => {
            const isExisting = attachment.isExisting;
            const fileSize = attachment.size ? this.formatFileSize(attachment.size) : '';
            const fileSizeDisplay = fileSize ? `(${fileSize})` : '';

            return `
                <div class="attachment-item">
                    <div class="attachment-info">
                        <i class="fas fa-file"></i>
                        <div>
                            ${isExisting ?
                    `<a href="${attachment.url}" target="_blank" class="attachment-name">${attachment.name}</a>` :
                    `<span class="attachment-name">${attachment.name}</span>`
                }
                            <span class="file-size">${fileSizeDisplay}</span>
                        </div>
                    </div>
                    <button type="button" class="btn-delete-attachment" onclick="window.quoteDetailPage.removeAttachment(${index})" title="Remove file">
                        <i class="fas fa-trash"></i>
                    </button>
                </div>
            `;
        }).join('');
    }

    removeAttachment(index) {
        this.attachments.splice(index, 1);
        this.renderAttachments();
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    // Default content loading
    async loadDefaultDescription() {
        try {
            // Load default description from company settings
            const user = await window.apiClient.get('/api/auth/me');
            const company = await window.apiClient.getRecord('companies', user.company);

            let defaultDescription = company.default_quote_description;

            // Fallback to hardcoded default if no company default is set
            if (!defaultDescription) {
                defaultDescription = `
                    <h3>Project Overview</h3>
                    <p>We are pleased to provide this quote for your project. This comprehensive proposal outlines the scope of work, materials, and timeline for completion.</p>
                    
                    <h3>Scope of Work</h3>
                    <ul>
                        <li>Initial consultation and site assessment</li>
                        <li>Material procurement and delivery</li>
                        <li>Professional installation services</li>
                        <li>Quality assurance and final inspection</li>
                        <li>Cleanup and project completion</li>
                    </ul>
                    
                    <h3>Timeline</h3>
                    <p>The estimated completion time for this project is [X] working days from the start date, weather and site conditions permitting.</p>
                `;
            }

            this.projectDescriptionEditor.innerHTML = defaultDescription;
            this.projectDescription = defaultDescription;

            console.log('✅ Default description loaded from company settings');

        } catch (error) {
            console.error('Error loading default description:', error);
        }
    }

    async loadDefaultTerms() {
        try {
            // Load default terms from company settings
            const user = await window.apiClient.get('/api/auth/me');
            const company = await window.apiClient.getRecord('companies', user.company);

            let defaultTerms = company.default_quote_terms;

            // Fallback to hardcoded default if no company default is set
            if (!defaultTerms) {
                defaultTerms = `
                    <h3>Payment Terms</h3>
                    <ul>
                        <li>50% deposit required upon acceptance of quote</li>
                        <li>Remaining 50% due upon project completion</li>
                        <li>Payment terms: Net 30 days</li>
                    </ul>
                    
                    <h3>General Terms</h3>
                    <ul>
                        <li>This quote is valid for 30 days from the date issued</li>
                        <li>All work will be completed in accordance with local building codes</li>
                        <li>Any changes to the scope of work may result in additional charges</li>
                        <li>Client is responsible for obtaining necessary permits</li>
                    </ul>
                    
                    <h3>Warranty</h3>
                    <p>We provide a 12-month warranty on all workmanship from the date of completion.</p>
                `;
            }

            this.termsConditionsEditor.innerHTML = defaultTerms;
            this.termsConditions = defaultTerms;

            console.log('✅ Default terms loaded from company settings');

        } catch (error) {
            console.error('Error loading default terms:', error);
        }
    }



    // Quote operations
    async saveQuote(sendToClient = false, silent = false) {
        try {
            console.log('🔧 saveQuote() started - Current attachments state:', this.attachments.map(att => ({
                name: att.name,
                isExisting: att.isExisting,
                hasFile: !!att.file,
                hasUrl: !!att.url
            })));

            // Check if editing is allowed (only draft quotes can be modified)
            const currentStatus = this.quote?.status || 'draft';
            if (currentStatus !== 'draft' && !silent) {
                let message = 'This quote cannot be edited because it has been ';

                if (currentStatus === 'sent') {
                    message += 'sent to the client. Use "Set to Draft" to make changes.';
                } else if (currentStatus === 'viewed') {
                    message += 'viewed by the client. Use "Set to Draft" to make changes.';
                } else if (currentStatus === 'accepted') {
                    message += 'accepted by the client and is now locked.';
                } else if (currentStatus === 'rejected') {
                    message += 'rejected and is now locked.';
                }

                this.showError(message);
                return;
            }

            const quoteData = this.gatherQuoteData();
            
            // Validate required fields
            if (!quoteData.title || quoteData.title.trim() === '') {
                this.showError('Quote title is required');
                return;
            }
            
            console.log('🔧 Quote data gathered for save:', {
                title: quoteData.title,
                hasLineItems: quoteData.line_items && quoteData.line_items.length > 0,
                status: quoteData.status,
                currency: quoteData.currency
            });

            // Only update status if quote is editable (draft only)
            // Preserve existing status for all non-draft quotes
            const isDraft = currentStatus === 'draft';

            console.log('🔍 Status check in saveQuote:', {
                currentStatus: currentStatus,
                isDraft: isDraft,
                sendToClient: sendToClient,
                quoteId: this.quoteId
            });

            if (isDraft) {
                // Only change status for draft quotes
                quoteData.status = sendToClient ? 'sent' : 'draft';
                console.log('📝 Setting draft quote status to:', quoteData.status);
            } else {
                // Preserve existing status for all non-draft quotes (sent, viewed, accepted, rejected)
                quoteData.status = currentStatus;
                console.log('🔒 Preserving existing quote status:', currentStatus);
            }

            let savedQuote;

            console.log('🔧 Using API client for quote save...');
            console.log('🔧 Save decision - this.quoteId:', this.quoteId, 'Type:', typeof this.quoteId);
            console.log('🔧 Quote ID validation:', {
                quoteId: this.quoteId,
                isNull: this.quoteId === null,
                isUndefined: this.quoteId === undefined,
                isEmpty: this.quoteId === '',
                isZero: this.quoteId === 0,
                truthyCheck: !!this.quoteId
            });

            if (this.quoteId && this.quoteId !== '' && this.quoteId !== 'undefined') {
                // Update existing quote
                console.log('🔧 Updating existing quote with data:', quoteData);
                savedQuote = await window.apiClient.updateRecord('quotes', this.quoteId, quoteData);
                console.log('🔧 Quote updated, returned data:', savedQuote);
            } else {
                // Create new quote
                console.log('🔧 Creating new quote with data:', quoteData);
                savedQuote = await window.apiClient.createRecord('quotes', quoteData);
                console.log('🔧 Quote created, returned data:', savedQuote);

                // Handle both PocketBase and NocoDB ID formats
                const newQuoteId = savedQuote.id || savedQuote.Id;
                this.quoteId = newQuoteId;
                this.quote = savedQuote;
                this.quoteJustCreated = true; // Flag to prevent fetchQuote after creation

                // Only update URL for manual saves, not auto-saves
                if (!this.isAutoSaving) {
                    // Update URL to use proper ID-based routing
                    const newUrl = `/quote-detail/${newQuoteId}/`;
                    window.history.replaceState({ quoteId: newQuoteId }, '', newUrl);
                    console.log('🔧 Updated URL to:', newUrl);
                }

                // Show delete button
                const deleteBtn = document.getElementById('delete-quote-btn');
                if (deleteBtn) deleteBtn.style.display = 'block';
            }

            // Update local quote object with returned data
            this.quote = savedQuote;

            // Line items are now saved as part of the quote data in NocoDB
            // No need for separate line items saving

            // Upload new attachments (only if we have new files and a quote ID)
            const newAttachments = this.attachments.filter(att => !att.isExisting);
            console.log('🔧 All attachments:', this.attachments);
            console.log('🔧 New attachments to upload:', newAttachments);
            console.log('🔧 Quote ID for upload:', this.quoteId);

            if (newAttachments.length > 0 && this.quoteId) {
                console.log('🔧 Calling uploadNewAttachments...');
                try {
                    await this.uploadNewAttachments(newAttachments);
                    console.log('✅ Attachments uploaded successfully');
                } catch (attachmentError) {
                    console.error('❌ Failed to upload attachments:', attachmentError);
                    // Don't fail the entire save operation, but log the error
                    if (!silent) {
                        this.showError('Quote saved but failed to upload some attachments: ' + attachmentError.message);
                        return; // Exit early to prevent success message
                    }
                }
            } else {
                console.log('🔧 Skipping attachment upload - no new files or no quote ID');
            }

            // Update UI
            this.updatePageTitle();

            // Update editing controls and action buttons to ensure event listeners are maintained
            this.updateEditingControls();

            // Show success message only if not in silent mode
            if (!silent) {
                const message = sendToClient ? 'Quote saved and sent successfully!' : 'Quote saved as draft!';
                this.showSuccessMessage(message);
            }

            if (sendToClient) {
                // Here you would typically send the quote via email
                console.log('Sending quote to client...');
            }

        } catch (error) {
            console.error('Error saving quote:', error);
            let errorMessage = 'Failed to save quote';

            if (error.message) {
                errorMessage += ': ' + error.message;
            }

            // Try to extract more specific error information
            if (error.response) {
                try {
                    const errorData = await error.response.json();
                    if (errorData.error) {
                        errorMessage += ' - ' + errorData.error;
                    }
                } catch (e) {
                    // Ignore JSON parsing errors
                }
            }

            // Only show error messages for manual saves, not auto-saves
            if (!this.isAutoSaving) {
                this.showError(errorMessage);
            } else {
                console.log('🔧 Auto-save error (not shown to user):', errorMessage);
            }
        }
    }

    async setToDraft() {
        try {
            if (!this.canSetToDraft()) {
                const status = this.quote?.status || 'draft';
                if (status === 'accepted') {
                    this.showError('Cannot set to draft: This quote has been accepted by the client and is permanently locked.');
                } else if (status === 'rejected') {
                    this.showError('Cannot set to draft: This quote has been rejected and is permanently locked.');
                } else {
                    this.showError('This quote is already in draft status.');
                }
                return;
            }

            // Update quote status to draft
            const updatedQuote = await window.apiClient.updateRecord('quotes', this.quoteId, {
                status: 'draft'
            });

            this.quote = updatedQuote;

            // Update UI to reflect the status change
            this.updateQuoteStatusDisplay();
            this.updateEditingControls();

            this.showSuccessMessage('Quote set to draft. You can now make changes.');

        } catch (error) {
            console.error('Error setting quote to draft:', error);
            this.showError('Failed to set quote to draft: ' + error.message);
        }
    }

    navigateToPreview() {
        // Navigate to quote preview page
        const quoteId = this.quoteId || this.quote?.id || this.quote?.Id;
        console.log('🔍 navigateToPreview - quoteId:', quoteId, 'this.quoteId:', this.quoteId, 'this.quote?.id:', this.quote?.id);
        
        if (!quoteId) {
            this.showError('Unable to preview: Quote ID not found. Please save the quote first.');
            return;
        }
        
        window.location.href = `/quote-preview/?id=${quoteId}`;
    }

    gatherQuoteData() {
        const expiryTimeSelect = document.getElementById('expiryTime');
        const currentUser = window.authManager?.getUser();

        // Only validate client selection for final saves, not auto-saves
        const clientId = this.customerSelect?.value;
        if (!clientId && !this.isAutoSaving) {
            throw new Error('Please select a client before saving the quote.');
        }

        const quoteData = {
            quote_number: this.quoteNumber || document.getElementById('quote-number')?.textContent || 'DRAFT-' + Date.now(),
            title: this.jobTitleInput?.value || 'Untitled Quote',
            client: clientId || null, // Allow null for auto-saves
            quote_date: this.issueDateInput?.value || new Date().toISOString().split('T')[0],
            expiry_date: this.expiryDateInput?.value || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // Default to 30 days from now
            currency: this.currencySelect?.value || 'NOK',
            project_description: this.projectDescription || '',
            terms_conditions: this.termsConditions || '',
            line_items: JSON.stringify(this.lineItems), // Store as JSON string
            total_ex_vat: this.lineItems.reduce((sum, item) => sum + this.calculateSubtotal(item), 0),
            total_inc_vat: this.lineItems.reduce((sum, item) => sum + this.calculateLineTotal(item), 0),
            vat_amount: this.lineItems.reduce((sum, item) => sum + this.calculateVAT(item), 0),
            status: 'draft',
            // Add all required fields with proper defaults
            email_sent: false,
            email_opened: false,
            archived: false,
            attachments: '',
            tracking_token: '',
            last_tracking_token: '',
            user_agent: ''
        };

        const existingAttachments = this.attachments
            .filter(att => att.isExisting)
            .map(att => att.name);

        if (existingAttachments.length > 0) {
            quoteData.attachments = existingAttachments.join(',');
            console.log('🔧 Including existing attachments in save:', existingAttachments);
        }

        // Always ensure required fields are present
        if (currentUser) {
            // Handle different company field structures
            if (currentUser.company) {
                if (Array.isArray(currentUser.company) && currentUser.company.length > 0) {
                    quoteData.company = currentUser.company[0];
                } else if (typeof currentUser.company === 'string') {
                    quoteData.company = currentUser.company;
                } else if (currentUser.company.id) {
                    quoteData.company = currentUser.company.id;
                }
            } else if (currentUser.company_id) {
                quoteData.company = currentUser.company_id;
            } else {
                // User doesn't have a company assigned - this is an error condition
                console.error('🚨 No company assigned to user - cannot create quote');
                throw new Error('User company not found. Please add your company information in Settings before creating quotes.');
            }

            if (currentUser.id) {
                quoteData.created_by = currentUser.id;
            } else {
                console.log('🔧 No user ID found, using default user ID');
                quoteData.created_by = 'k4hc1qeu2yy258m'; // Default user ID
            }
        } else {
            console.error('🚨 No authenticated user - cannot create quote');
            throw new Error('User not authenticated. Please log in to create quotes.');
        }

        // Final validation - ensure required fields are always present
        if (!quoteData.company) {
            throw new Error('Company information is required to create quotes. Please add your company in Settings.');
        }

        if (!quoteData.created_by) {
            console.warn('⚠️ Created_by field missing, using default');
            quoteData.created_by = 'k4hc1qeu2yy258m';
        }

        if (!quoteData.client && !this.isAutoSaving) {
            console.warn('⚠️ Client field missing for non-auto-save');
        }

        // Ensure all numeric fields are properly formatted
        ['total_ex_vat', 'total_inc_vat', 'vat_amount'].forEach(field => {
            if (quoteData[field] !== undefined) {
                quoteData[field] = parseFloat(quoteData[field]) || 0;
            }
        });

        // Remove any undefined or null values and replace with appropriate defaults
        Object.keys(quoteData).forEach(key => {
            if (quoteData[key] === undefined || quoteData[key] === null) {
                if (typeof quoteData[key] === 'boolean') {
                    quoteData[key] = false;
                } else if (typeof quoteData[key] === 'number') {
                    quoteData[key] = 0;
                } else {
                    quoteData[key] = '';
                }
            }
        });

        console.log('Quote data being saved:', quoteData);
        return quoteData;
    }

    async saveLineItems() {
        // Line items are stored as JSON in the quotes collection
        // No need for separate API calls since they're included in the quote data
        console.log('Line items are stored as JSON in quote data');
    }

    async uploadFilesImmediately(validFiles) {
        console.log('🔧 uploadFilesImmediately called with:', validFiles.length, 'files');

        // If no quote exists yet, create it first
        if (!this.quoteId) {
            console.log('🔧 No quote ID - creating quote first...');
            try {
                await this.saveQuote(false, true); // Save as draft, silent
                console.log('🔧 Quote created with ID:', this.quoteId);
            } catch (error) {
                console.error('❌ Failed to create quote before uploading files:', error);
                alert('Failed to create quote. Please save the quote first before uploading files.');
                return;
            }
        }

        // Upload the files
        try {
            await this.uploadNewAttachments(validFiles);
            console.log('✅ All files uploaded successfully');
        } catch (error) {
            console.error('❌ Failed to upload files:', error);
            alert('Failed to upload some files: ' + error.message);
        }
    }

    async uploadNewAttachments(newAttachments) {
        console.log('🔧 uploadNewAttachments called with:', newAttachments);
        console.log('🔧 Quote ID:', this.quoteId);

        if (!newAttachments || newAttachments.length === 0 || !this.quoteId) {
            console.log('🔧 No new attachments to upload or no quote ID - exiting');
            return;
        }

        try {
            console.log('🔧 Uploading', newAttachments.length, 'new attachments...');
            console.log('🔧 New attachments detail:', newAttachments.map(att => ({
                name: att.name,
                size: att.size,
                hasFile: !!att.file
            })));

            // Create minimal FormData with only the files - no other quote data
            const formData = new FormData();

            // Only add new attachment files (File objects) - nothing else
            newAttachments.forEach((attachment, index) => {
                if (attachment.file) {
                    console.log(`🔧 Adding file ${index}: ${attachment.file.name} (${attachment.file.size} bytes)`);
                    formData.append('attachments', attachment.file);
                } else {
                    console.warn(`🔧 No file object for attachment ${index}:`, attachment);
                }
            });

            // Log FormData contents (should only contain files)
            console.log('🔧 Minimal FormData entries (files only):');
            for (let [key, value] of formData.entries()) {
                console.log(`🔧 FormData ${key}:`, value instanceof File ? `File: ${value.name} (${value.size} bytes)` : value);
            }

            console.log('🔧 About to call specialized file upload endpoint');
            // Use specialized upload endpoint instead of regular updateRecord
            const response = await fetch(`/api/collections/quotes/${this.quoteId}/upload`, {
                method: 'PATCH',
                body: formData
            });

            if (!response.ok) {
                const error = await response.text();
                throw new Error(`Upload failed: ${response.status} - ${error}`);
            }

            const result = await response.json();

            console.log('🔧 File upload response:', result);
            console.log('🔧 Response attachments array:', result.attachments);

            // Check if attachments were actually saved
            if (result.attachments && result.attachments.length > 0) {
                console.log('✅ SUCCESS: Files were saved to PocketBase!', result.attachments);

                // Update local attachments to mark new ones as existing
                newAttachments.forEach(attachment => {
                    attachment.isExisting = true;
                    attachment.url = window.apiClient.getFileUrl('quotes', this.quoteId, attachment.name);
                    console.log(`✅ Marked attachment as existing: ${attachment.name}, URL: ${attachment.url}`);
                });

                this.renderAttachments(); // Re-render to show proper download links
            } else {
                console.error('❌ FAILED: Files were not saved to PocketBase. Response attachments still empty.');
                throw new Error('Files were uploaded but not saved in database');
            }

        } catch (error) {
            console.error('❌ Error uploading new attachments:', error);
            throw error;
        }
    }

    // Legacy method - keeping for compatibility
    async uploadAttachments() {
        const newAttachments = this.attachments.filter(att => !att.isExisting);
        return this.uploadNewAttachments(newAttachments);
    }

    async deleteQuote() {
        if (!this.quoteId) return;

        if (!confirm('Are you sure you want to archive this quote? You can restore it from the archive later.')) {
            return;
        }

        try {
            await window.apiClient.updateRecord('quotes', this.quoteId, {
                archived: true
            });

            // Redirect to quotes list
            window.location.href = '/quotes/';

        } catch (error) {
            console.error('Error archiving quote:', error);
            this.showError('Failed to archive quote');
        }
    }

    cancelQuote() {
        if (confirm('Are you sure you want to cancel? Any unsaved changes will be lost.')) {
            window.location.href = '/quotes/';
        }
    }



    // Client creation modal
    showCreateClientModal() {
        const modal = document.getElementById('create-client-modal');
        if (modal) modal.style.display = 'flex';
    }

    hideCreateClientModal() {
        const modal = document.getElementById('create-client-modal');
        if (modal) modal.style.display = 'none';

        // Reset form
        const form = document.getElementById('create-client-form');
        if (form) form.reset();
    }

    async createClient(event) {
        event.preventDefault();

        try {
            // Get current user's company
            const user = window.authManager.getUser();
            let companyId = user?.company?.[0];

            // Handle different company ID formats
            if (companyId) {
                // If it's a string (NocoDB company_id), we need to find the numeric ID
                if (typeof companyId === 'string' && companyId.length > 10) {
                    // This is likely a NocoDB company_id, we need to use the numeric ID
                    // For now, use company ID 3 as default (Byggvekst.no AS)
                    companyId = "3";
                    console.log('🔧 Using default company ID 3 for NocoDB company_id:', user?.company?.[0]);
                }
            }

            if (!companyId) {
                this.showError('User company not found');
                return;
            }

            const clientData = {
                name: document.getElementById('new-client-name').value.trim(),
                status: document.getElementById('new-client-status').value || 'new_lead',
                phone: document.getElementById('new-client-phone').value.trim(),
                email: document.getElementById('new-client-email').value.trim(),
                lead_source: document.getElementById('new-client-lead-source').value || 'other',
                address: document.getElementById('new-client-address').value.trim(),
                company_id: companyId
            };

            // Validate required fields
            if (!clientData.name || !clientData.email) {
                this.showError('Name and email are required');
                return;
            }

            // Debug logging
            console.log('Creating client with data:', clientData);

            // Use specific client creation endpoint for better lead_source handling
            const newClient = await fetch('/api/clients/create', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(clientData)
            });

            if (!newClient.ok) {
                const errorText = await newClient.text();
                throw new Error(`Failed to create client: ${newClient.status} - ${errorText}`);
            }

            const responseData = await newClient.json();
            console.log('New client created:', responseData);

            // Extract client data from response (API returns {client: {...}, company: {...}})
            const newClientData = responseData.client || responseData;
            console.log('Extracted client data:', newClientData);

            // Add to clients list
            this.clients.push(newClientData);
            console.log('Client added to list. Total clients:', this.clients.length);
            this.populateClientSelect();

            // Select the new client (with small delay to ensure dropdown is updated)
            setTimeout(() => {
                console.log('Attempting to select client with ID:', newClientData.id);
                this.selectClientById(newClientData.id);
            }, 100);

            // Hide modal
            this.hideCreateClientModal();

            this.showSuccessMessage('Client created successfully!');

        } catch (error) {
            console.error('Error creating client:', error);
            this.showError('Failed to create client');
        }
    }

    // Utility methods
    updatePageTitle() {
        const title = this.jobTitleInput.value || 'New Quote';
        document.title = `${title} - ByggCRM`;
        document.getElementById('quote-title').textContent = title;
    }

    // Quote status and editing restriction methods
    isQuoteEditable() {
        const status = this.quote?.status || 'draft';
        console.log('🔍 isQuoteEditable check:', {
            status: status,
            isDraft: status === 'draft',
            quote: !!this.quote
        });
        // Only draft quotes are fully editable
        return status === 'draft';
    }

    canSetToDraft() {
        const status = this.quote?.status || 'draft';
        // Can set to draft if sent or viewed, but not if accepted or rejected
        return status === 'sent' || status === 'viewed';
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

    updateQuoteStatusDisplay() {
        const status = this.quote?.status || 'draft';
        const statusInfo = this.getStatusDisplayInfo(status);

        const statusElement = document.getElementById('quote-status');
        if (statusElement) {
            statusElement.textContent = statusInfo.label;
            statusElement.className = `status-badge ${statusInfo.class}`;
        }
    }

    updateEditingControls() {
        const canEdit = this.isQuoteEditable();
        const canSetToDraft = this.canSetToDraft();
        const isLocked = this.isQuoteLocked();

        // Update form controls
        this.toggleFormControls(canEdit);

        // Update action buttons
        this.updateActionButtons(canEdit, canSetToDraft, isLocked);

        // Show/hide editing warnings
        this.updateEditingWarnings(canEdit, isLocked);
    }

    toggleFormControls(enabled) {
        // Form inputs
        const formInputs = [
            this.jobTitleInput,
            this.issueDateInput,
            this.expiryDateInput,
            this.currencySelect,
            this.customerSelect,
            this.customerSearchInput, // Add client search input
            this.projectDescriptionEditor,
            this.termsConditionsEditor,
            document.getElementById('expiryTime')
        ];

        formInputs.forEach(input => {
            if (input) {
                input.disabled = !enabled;
                if (!enabled) {
                    input.style.pointerEvents = 'none';
                } else {
                    input.style.pointerEvents = '';
                }
            }
        });

        // Specific action buttons that should be disabled
        const actionButtons = [
            'add-custom-line-btn',
            'add-from-products-btn',
            'load-default-description-btn',
            'load-default-terms-btn',
            'new-client-btn',
            'edit-client-btn',
            'add-first-item-btn'
        ];

        actionButtons.forEach(buttonId => {
            const button = document.getElementById(buttonId);
            if (button) {
                button.disabled = !enabled;
                if (!enabled) {
                    button.style.pointerEvents = 'none';
                } else {
                    button.style.pointerEvents = '';
                }
            }
        });

        // Generic line item controls (existing approach for dynamically created elements)
        const lineItemControls = document.querySelectorAll(
            '.btn-action, .line-items-grid, .product-selector'
        );
        lineItemControls.forEach(control => {
            if (control) {
                if (!enabled) {
                    control.style.pointerEvents = 'none';
                } else {
                    control.style.pointerEvents = '';
                }
            }
        });

        // Rich editor toolbars
        const editorToolbars = document.querySelectorAll('.rich-editor-toolbar .toolbar-btn');
        editorToolbars.forEach(btn => {
            if (btn) {
                btn.disabled = !enabled;
                if (!enabled) {
                    btn.style.pointerEvents = 'none';
                } else {
                    btn.style.pointerEvents = '';
                }
            }
        });

        // File upload controls
        const fileControls = document.querySelectorAll('.file-upload-area, .btn-delete-attachment');
        fileControls.forEach(control => {
            if (control) {
                if (!enabled) {
                    control.style.pointerEvents = 'none';
                } else {
                    control.style.pointerEvents = '';
                }
            }
        });

        // Product selector search
        const productSearch = document.getElementById('product-search');
        if (productSearch) {
            productSearch.disabled = !enabled;
            if (!enabled) {
                productSearch.style.pointerEvents = 'none';
            } else {
                productSearch.style.pointerEvents = '';
            }
        }

        // Client search and dropdown controls
        if (this.customerDropdown) {
            if (!enabled) {
                this.customerDropdown.style.pointerEvents = 'none';
                // Force close dropdown when disabled
                this.customerDropdown.style.display = 'none';
            } else {
                this.customerDropdown.style.pointerEvents = '';
            }
        }

        // Dropdown icon
        if (this.dropdownIcon) {
            if (!enabled) {
                this.dropdownIcon.style.pointerEvents = 'none';
            } else {
                this.dropdownIcon.style.pointerEvents = '';
            }
        }

        // Additional client-related controls
        const clientSelectContainer = document.querySelector('.client-select-container');
        if (clientSelectContainer) {
            if (!enabled) {
                clientSelectContainer.style.pointerEvents = 'none';
            } else {
                clientSelectContainer.style.pointerEvents = '';
            }
        }

        console.log('🔒 Client controls toggled:', { enabled, hasDropdown: !!this.customerDropdown });
    }

    updateActionButtons(canEdit, canSetToDraft, isLocked) {
        const editModeActions = document.getElementById('edit-mode-actions');

        if (!editModeActions) return;

        // Only update the top action buttons - leave bottom actions unchanged
        editModeActions.innerHTML = '';

        if (canEdit) {
            // Show normal editing buttons for draft quotes
            editModeActions.innerHTML = `
                <button class="btn btn-success" id="preview-btn">
                    <i class="fas fa-eye"></i> Preview & Send
                </button>
                <button class="btn btn-danger" id="delete-quote-btn">
                    <i class="fas fa-archive"></i> Archive Quote
                </button>
            `;
        } else if (canSetToDraft) {
            // Show "Set to Draft" button for sent/viewed quotes
            editModeActions.innerHTML = `
                <button class="btn btn-warning" id="set-to-draft-btn">
                    <i class="fas fa-edit"></i> Set to Draft
                </button>
                <button class="btn btn-primary" id="view-quote-btn">
                    <i class="fas fa-eye"></i> View Quote
                </button>
            `;
        } else if (isLocked) {
            // Show locked status for accepted/rejected quotes
            const status = this.quote?.status || 'draft';
            const statusInfo = this.getStatusDisplayInfo(status);
            const buttonClass = status === 'accepted' ? 'btn btn-success' : 'btn btn-light';
            editModeActions.innerHTML = `
                <button class="${buttonClass}" disabled>
                    <i class="${statusInfo.icon}"></i> ${statusInfo.label} (Locked)
                </button>
                <button class="btn btn-light" id="view-details-btn">
                    <i class="fas fa-eye"></i> View Details
                </button>
            `;
        }

        // Update bottom action buttons visibility/state based on lock status
        this.updateBottomActionButtons(canEdit, canSetToDraft, isLocked);

        // Re-attach event listeners to new buttons
        this.attachActionButtonListeners();
    }

    updateBottomActionButtons(canEdit, canSetToDraft, isLocked) {
        console.log('🔧 updateBottomActionButtons called:', { canEdit, canSetToDraft, isLocked });

        // Get the bottom-actions that's NOT in the menu (avoid theme toggle)
        const allBottomActions = document.querySelectorAll('.bottom-actions');
        console.log('🔍 Found .bottom-actions elements:', allBottomActions.length, allBottomActions);

        // Find the one that contains action buttons (not theme toggle)
        let bottomActions = null;
        for (const element of allBottomActions) {
            if (!element.querySelector('.theme-toggle-btn')) {
                bottomActions = element;
                break;
            }
        }

        if (!bottomActions) {
            console.error('❌ Quote .bottom-actions element not found!');
            return;
        }
        console.log('✅ Found correct bottom-actions element:', bottomActions);
        console.log('🔍 Current innerHTML before change:', bottomActions.innerHTML);

        if (canEdit) {
            // Show normal editing buttons for draft quotes
            console.log('📝 Setting bottom buttons for DRAFT quote');
            bottomActions.innerHTML = `
                <button class="btn btn-success" id="preview-btn-2">
                    <i class="fas fa-eye"></i> Preview & Send
                </button>
                <button class="btn btn-danger" id="delete-quote-btn-footer">
                    <i class="fas fa-archive"></i> Archive Quote
                </button>
            `;
        } else if (canSetToDraft) {
            // Show "Set to Draft" and "View Quote" buttons for sent/viewed quotes
            console.log('📧 Setting bottom buttons for SENT/VIEWED quote');
            bottomActions.innerHTML = `
                <button class="btn btn-warning" id="set-to-draft-btn-footer">
                    <i class="fas fa-edit"></i> Set to Draft
                </button>
                <button class="btn btn-primary" id="view-quote-btn-footer">
                    <i class="fas fa-eye"></i> View Quote
                </button>
            `;
            console.log('🔍 Bottom actions HTML after setting:', bottomActions.innerHTML);
            console.log('🔍 Bottom actions children count:', bottomActions.children.length);

            // Check if HTML gets overwritten later
            setTimeout(() => {
                console.log('⏰ Bottom actions HTML after 2 seconds:', bottomActions.innerHTML);
                console.log('⏰ Bottom actions children after 2 seconds:', bottomActions.children.length);
            }, 2000);
        } else if (isLocked) {
            // Show locked status for accepted/rejected quotes
            console.log('🔒 Setting bottom buttons for LOCKED quote');
            const status = this.quote?.status || 'draft';
            const statusInfo = this.getStatusDisplayInfo(status);
            const buttonClass = status === 'accepted' ? 'btn btn-success' : 'btn btn-light';
            bottomActions.innerHTML = `
                <button class="${buttonClass}" disabled>
                    <i class="${statusInfo.icon}"></i> ${statusInfo.label} (Locked)
                </button>
                <button class="btn btn-primary" id="view-quote-btn-footer">
                    <i class="fas fa-eye"></i> View Quote
                </button>
            `;
        } else {
            console.log('❓ No condition matched for bottom buttons:', { canEdit, canSetToDraft, isLocked });
        }
    }

    attachActionButtonListeners() {
        // Preview & Send buttons (both top and bottom)
        const previewBtn = document.getElementById('preview-btn');
        const previewBtn2 = document.getElementById('preview-btn-2');
        if (previewBtn) {
            previewBtn.addEventListener('click', () => this.togglePreviewMode());
        }
        if (previewBtn2) {
            previewBtn2.addEventListener('click', () => this.togglePreviewMode());
        }

        // Delete/Archive buttons (both top and bottom)
        const deleteBtn = document.getElementById('delete-quote-btn');
        const deleteBtnFooter = document.getElementById('delete-quote-btn-footer');
        if (deleteBtn) {
            deleteBtn.addEventListener('click', () => this.deleteQuote());
        }
        if (deleteBtnFooter) {
            deleteBtnFooter.addEventListener('click', () => this.deleteQuote());
        }

        // Set to Draft buttons (both top and bottom)
        const setToDraftBtn = document.getElementById('set-to-draft-btn');
        const setToDraftBtnFooter = document.getElementById('set-to-draft-btn-footer');
        if (setToDraftBtn) {
            setToDraftBtn.addEventListener('click', () => this.setToDraft());
        }
        if (setToDraftBtnFooter) {
            setToDraftBtnFooter.addEventListener('click', () => this.setToDraft());
        }

        // View Quote buttons (navigate to preview page)
        const viewQuoteBtn = document.getElementById('view-quote-btn');
        const viewQuoteBtnFooter = document.getElementById('view-quote-btn-footer');
        if (viewQuoteBtn) {
            viewQuoteBtn.addEventListener('click', () => this.navigateToPreview());
        }
        if (viewQuoteBtnFooter) {
            viewQuoteBtnFooter.addEventListener('click', () => this.navigateToPreview());
        }

        // View Details buttons (for locked quotes, both top and bottom)
        const viewDetailsBtn = document.getElementById('view-details-btn');
        const viewDetailsBtn2 = document.getElementById('view-details-btn-2');
        if (viewDetailsBtn) {
            viewDetailsBtn.addEventListener('click', () => this.togglePreviewMode());
        }
        if (viewDetailsBtn2) {
            viewDetailsBtn2.addEventListener('click', () => this.togglePreviewMode());
        }
    }

    updateEditingWarnings(canEdit, isLocked) {
        // Remove any existing warning
        const existingWarning = document.getElementById('editing-warning');
        if (existingWarning) {
            existingWarning.remove();
        }

        if (!canEdit) {
            const status = this.quote?.status || 'draft';
            let warningMessage = '';
            let warningClass = 'warning-info';

            if (status === 'sent') {
                warningMessage = '<i class="fas fa-info-circle"></i> This quote has been sent to the client and cannot be edited. Use "Set to Draft" to make changes.';
            } else if (status === 'viewed') {
                warningMessage = '<i class="fas fa-info-circle"></i> This quote has been viewed by the client and cannot be edited. Use "Set to Draft" to make changes.';
            } else if (status === 'accepted') {
                warningMessage = '<i class="fas fa-lock"></i> This quote has been accepted by the client and is permanently locked.';
                warningClass = 'warning-success';
            } else if (status === 'rejected') {
                warningMessage = '<i class="fas fa-times-circle"></i> This quote has been rejected and is permanently locked.';
                warningClass = 'warning-error';
            }

            if (warningMessage) {
                const warningDiv = document.createElement('div');
                warningDiv.id = 'editing-warning';
                warningDiv.className = `quote-warning ${warningClass} mb-24`;
                warningDiv.innerHTML = warningMessage;

                // Insert after the back navigation
                const backNavigation = document.querySelector('.mb-24');
                if (backNavigation) {
                    backNavigation.insertAdjacentElement('afterend', warningDiv);
                }
            }
        }
    }

    initStatusRefreshListeners() {
        // Listen for page visibility changes (when user returns from another tab/page)
        document.addEventListener('visibilitychange', () => {
            if (!document.hidden && this.quoteId) {
                console.log('🔄 Page became visible, checking quote status...');
                this.refreshQuoteStatus();
            }
        });

        // Listen for window focus (when user returns to this window)
        window.addEventListener('focus', () => {
            if (this.quoteId) {
                console.log('🔄 Window gained focus, checking quote status...');
                // Small delay to ensure any concurrent operations are complete
                setTimeout(() => this.refreshQuoteStatus(), 500);
            }
        });
    }

    async refreshQuoteStatus() {
        try {
            console.log('🔄 Refreshing quote status...');

            // Get current status
            const currentStatus = this.quote?.status || 'draft';

            // Fetch fresh quote data (minimal - just need status)
            const freshQuote = await window.apiClient.getRecord('quotes', this.quoteId);
            const newStatus = freshQuote?.status || 'draft';

            console.log('🔄 Status check:', { currentStatus, newStatus });

            // If status has changed, update everything
            if (currentStatus !== newStatus) {
                console.log('✅ Status changed from', currentStatus, 'to', newStatus, '- updating UI');

                // Update quote object
                this.quote = { ...this.quote, ...freshQuote };

                // Update status display
                this.updateQuoteStatusDisplay();

                // Update all editing controls
                this.updateEditingControls();

                // Show a subtle notification
                this.showStatusChangeNotification(currentStatus, newStatus);
            } else {
                console.log('ℹ️ Status unchanged, no update needed');
            }

        } catch (error) {
            console.error('❌ Error refreshing quote status:', error);
            // Don't show error to user for background refresh
        }
    }

    showStatusChangeNotification(oldStatus, newStatus) {
        const message = `Quote status updated from ${oldStatus} to ${newStatus}`;
        Utils.showToast(message, 'info', 3000);
    }

    showLoading() {
        console.log('🔧 showLoading() called');
        if (this.loadingState) this.loadingState.style.display = 'block';
        if (this.errorState) this.errorState.style.display = 'none';
        if (this.contentArea) this.contentArea.style.display = 'none';
    }

    hideLoading() {
        console.log('🔧 hideLoading() called');
        if (this.loadingState) this.loadingState.style.display = 'none';
        if (this.contentArea) this.contentArea.style.display = 'block';
    }

    showError(message) {
        if (this.errorMessage) this.errorMessage.textContent = message;
        if (this.errorState) this.errorState.style.display = 'block';
        if (this.loadingState) this.loadingState.style.display = 'none';
        if (this.contentArea) this.contentArea.style.display = 'none';
    }

    showSuccessMessage(message) {
        // Use toast notification system
        Utils.showToast(message, 'success', 3000);
        console.log('✅ Success:', message); // Also log to console
    }

    // Inline editing methods
    editLineItemName(index) {
        const row = document.querySelectorAll('.line-items-table-row')[index];
        const nameCell = row.querySelector('.line-col-name');
        const nameElement = nameCell.querySelector('.line-item-name-editable');
        const descriptionElement = nameCell.querySelector('.line-item-description');

        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'line-item-name-input';
        input.value = this.lineItems[index].name || '';
        input.placeholder = 'Enter item name';

        const saveEdit = () => {
            const newValue = input.value.trim();
            this.lineItems[index].name = newValue;
            this.renderLineItems();
        };

        input.addEventListener('blur', saveEdit);
        input.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') {
                saveEdit();
            } else if (e.key === 'Escape') {
                this.renderLineItems();
            }
        });

        nameElement.style.display = 'none';
        if (descriptionElement) descriptionElement.style.display = 'none';
        nameCell.insertBefore(input, nameElement);
        input.focus();
    }

    editLineItemDescription(index) {
        const row = document.querySelectorAll('.line-items-table-row')[index];
        const nameCell = row.querySelector('.line-col-name');
        const nameElement = nameCell.querySelector('.line-item-name-editable');
        const descriptionElement = nameCell.querySelector('.line-item-description');

        const textarea = document.createElement('textarea');
        textarea.className = 'line-item-description-input';
        textarea.value = this.lineItems[index].description || '';
        textarea.placeholder = 'Enter description';

        const saveEdit = () => {
            const newValue = textarea.value.trim();
            this.lineItems[index].description = newValue;
            this.renderLineItems();
        };

        textarea.addEventListener('blur', saveEdit);
        textarea.addEventListener('keydown', (e) => {
            if (e.key === 'Enter' && e.ctrlKey) {
                saveEdit();
            } else if (e.key === 'Escape') {
                this.renderLineItems();
            }
        });

        nameElement.style.display = 'none';
        descriptionElement.style.display = 'none';
        nameCell.insertBefore(textarea, descriptionElement);
        textarea.focus();
    }

    editLineItemSettings(index) {
        // Close any existing inline editor
        this.closeInlineEditor();

        const row = document.querySelectorAll('.line-items-table-row')[index];
        const item = this.lineItems[index];

        // Create inline editor HTML
        const inlineEditor = document.createElement('div');
        inlineEditor.className = 'line-item-inline-editor';
        inlineEditor.innerHTML = `
            <div class="inline-editor-content">
                <div class="inline-editor-grid">
                    <div class="inline-field">
                        <label>Item Name</label>
                        <input type="text" class="inline-input" id="inline-name-${index}" value="${item.name || ''}" placeholder="Enter item name">
                    </div>
                    <div class="inline-field">
                        <label>Description</label>
                        <textarea class="inline-textarea" id="inline-description-${index}" placeholder="Enter description...">${item.description || ''}</textarea>
                    </div>
                    <div class="inline-field">
                        <label>Quantity</label>
                        <input type="number" class="inline-input" id="inline-quantity-${index}" value="${item.quantity || 1}" min="1" step="1">
                    </div>
                    <div class="inline-field">
                        <label>Unit</label>
                        <select class="inline-select" id="inline-unit-${index}">
                            <option value="stk" ${item.unit === 'stk' ? 'selected' : ''}>stk</option>
                            <option value="timer" ${item.unit === 'timer' ? 'selected' : ''}>timer</option>
                            <option value="m2" ${item.unit === 'm2' ? 'selected' : ''}>m²</option>
                            <option value="kg" ${item.unit === 'kg' ? 'selected' : ''}>kg</option>
                        </select>
                    </div>
                    <div class="inline-field">
                        <label>Unit Price</label>
                        <input type="number" class="inline-input" id="inline-price-${index}" value="${item.unitPrice || 0}" min="0" step="0.01">
                    </div>
                    <div class="inline-field">
                        <label>Discount (%)</label>
                        <input type="number" class="inline-input" id="inline-discount-${index}" value="${item.discount || 0}" min="0" max="100" step="0.01">
                    </div>
                </div>
                <div class="inline-editor-actions">
                    <!-- Auto-save active - no buttons needed -->
                </div>
            </div>
        `;

        // Insert after the current row
        row.parentNode.insertBefore(inlineEditor, row.nextSibling);

        // Store reference to current editor
        this.currentInlineEditor = inlineEditor;
        this.currentEditingIndex = index;

        // Focus on first input
        setTimeout(() => {
            const firstInput = inlineEditor.querySelector('input');
            if (firstInput) firstInput.focus();
        }, 100);

        // Add auto-save event listeners to all inputs
        const inputs = inlineEditor.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
            input.addEventListener('input', () => {
                // Auto-save inline changes
                this.autoSaveInlineEdit(index);
            });
            input.addEventListener('change', () => {
                // Auto-save inline changes
                this.autoSaveInlineEdit(index);
            });
        });
    }

    autoSaveInlineEdit(index) {
        try {
            // Update line item with current form data
            this.lineItems[index].name = document.getElementById(`inline-name-${index}`)?.value || '';
            this.lineItems[index].description = document.getElementById(`inline-description-${index}`)?.value || '';
            this.lineItems[index].quantity = parseFloat(document.getElementById(`inline-quantity-${index}`)?.value) || 1;
            this.lineItems[index].unit = document.getElementById(`inline-unit-${index}`)?.value || '';
            this.lineItems[index].unitPrice = parseFloat(document.getElementById(`inline-price-${index}`)?.value) || 0;
            this.lineItems[index].discount = parseFloat(document.getElementById(`inline-discount-${index}`)?.value) || 0;

            // Update summary
            this.updateSummary();

            // Trigger silent auto-save (no popup)
            this.triggerSilentAutoSave();

        } catch (error) {
            console.error('Error in auto-save inline edit:', error);
        }
    }

    saveInlineEdit(index) {
        try {
            // Update line item with form data
            this.lineItems[index].name = document.getElementById(`inline-name-${index}`).value;
            this.lineItems[index].description = document.getElementById(`inline-description-${index}`).value;
            this.lineItems[index].quantity = parseFloat(document.getElementById(`inline-quantity-${index}`).value) || 1;
            this.lineItems[index].unit = document.getElementById(`inline-unit-${index}`).value;
            this.lineItems[index].unitPrice = parseFloat(document.getElementById(`inline-price-${index}`).value) || 0;
            this.lineItems[index].discount = parseFloat(document.getElementById(`inline-discount-${index}`).value) || 0;

            // Close editor
            this.closeInlineEditor();

            // Re-render and update summary
            this.renderLineItems();
            this.updateSummary();

            // Trigger silent auto-save (no popup)
            this.triggerSilentAutoSave();
        } catch (error) {
            console.error('Error saving inline edit:', error);
            this.showError('Failed to save line item');
        }
    }

    cancelInlineEdit() {
        this.closeInlineEditor();
    }

    closeInlineEditor() {
        if (this.currentInlineEditor) {
            this.currentInlineEditor.remove();
            this.currentInlineEditor = null;
            this.currentEditingIndex = null;
        }
    }

    // Edit selected client
    editSelectedClient() {
        if (!this.selectedClient) {
            this.showError('No client selected');
            return;
        }

        // Populate the create client modal with existing data
        document.getElementById('new-client-name').value = this.selectedClient.name || '';
        document.getElementById('new-client-status').value = this.selectedClient.status || 'new_lead';
        document.getElementById('new-client-phone').value = this.selectedClient.phone || '';
        document.getElementById('new-client-email').value = this.selectedClient.email || '';
        document.getElementById('new-client-lead-source').value = this.selectedClient.lead_source || '';
        document.getElementById('new-client-address').value = this.selectedClient.address || '';

        // Change modal title and button
        document.querySelector('.modal-title').innerHTML = '<i class="fas fa-user-edit"></i> Edit Client';
        const submitBtn = document.querySelector('#create-client-form button[type="submit"]');
        submitBtn.innerHTML = '<i class="fas fa-save"></i> Update Client';

        // Show modal
        this.showCreateClientModal();

        // Update form submission to handle edit
        const form = document.getElementById('create-client-form');
        const originalSubmitHandler = form.onsubmit;

        form.onsubmit = async (e) => {
            e.preventDefault();
            await this.updateClient(e);

            // Restore original handler
            form.onsubmit = originalSubmitHandler;
        };
    }

    async updateClient(event) {
        try {
            const clientData = {
                name: document.getElementById('new-client-name').value,
                status: document.getElementById('new-client-status').value,
                phone: document.getElementById('new-client-phone').value,
                email: document.getElementById('new-client-email').value,
                lead_source: document.getElementById('new-client-lead-source').value,
                address: document.getElementById('new-client-address').value
            };

            const updatedClient = await window.apiClient.updateRecord('clients', this.selectedClient.id, clientData);

            // Update in clients list
            const clientIndex = this.clients.findIndex(c => c.id === this.selectedClient.id);
            if (clientIndex !== -1) {
                this.clients[clientIndex] = updatedClient;
            }

            // Update selected client
            this.selectedClient = updatedClient;

            // Update display
            this.updateClientInfoDisplay(updatedClient);

            // Hide modal
            this.hideCreateClientModal();

            // Reset modal title and button
            document.querySelector('.modal-title').innerHTML = '<i class="fas fa-user-plus"></i> Add New Client';
            const submitBtn = document.querySelector('#create-client-form button[type="submit"]');
            submitBtn.innerHTML = '<i class="fas fa-save"></i> Save Client';

            this.showSuccessMessage('Client updated successfully!');

        } catch (error) {
            console.error('Error updating client:', error);
            this.showError('Failed to update client');
        }
    }

    // ========================================
    // PREVIEW FUNCTIONALITY
    // ========================================

    initPreviewFunctionality() {
        console.log('🔧 Initializing preview functionality');

        // Preview mode toggle buttons are now handled dynamically in attachActionButtonListeners()

        // Back to edit button
        const backToEditBtn = document.getElementById('back-to-edit-btn');
        if (backToEditBtn) {
            backToEditBtn.addEventListener('click', () => this.togglePreviewMode());
        }

        // PDF download button (was print button) - will be implemented later
        const printBtn = document.getElementById('print-quote-btn');
        if (printBtn) {
            printBtn.addEventListener('click', () => this.downloadPdf());
        }


    }

    validatePreviewData() {
        const errors = [];
        
        // Check required fields
        if (!this.jobTitleInput?.value?.trim()) {
            errors.push('Job title is required');
        }
        
        if (!this.issueDateInput?.value) {
            errors.push('Issue date is required');
        }
        
        if (!this.expiryDateInput?.value) {
            errors.push('Expiry date is required');
        }
        
        if (!this.selectedClient) {
            errors.push('Client selection is required');
        }
        
        if (!this.projectDescriptionEditor?.innerHTML?.trim()) {
            errors.push('Project description is required');
        }
        
        if (this.lineItems.length === 0) {
            errors.push('At least one line item is required');
        }
        
        console.log('🔍 Validation errors:', errors);
        return errors;
    }

    async togglePreviewMode() {
        try {
            // Validate required fields before showing preview
            const validationErrors = this.validatePreviewData();
            if (validationErrors.length > 0) {
                this.showError('Please fix the following issues before previewing:\n' + validationErrors.join('\n'));
                return;
            }

            // Check if quote can be saved (only draft quotes should be auto-saved before preview)
            const currentStatus = this.quote?.status || 'draft';
            const canEdit = (currentStatus === 'draft'); // Only draft quotes can be auto-saved

            console.log('🔍 Preview save check:', {
                canEdit: canEdit,
                currentStatus: currentStatus,
                quoteExists: !!this.quote,
                isDraft: currentStatus === 'draft'
            });

            if (canEdit) {
                console.log('🔧 Saving draft quote before preview...');
                await this.saveQuote(false, true); // Save as draft, silent mode
            } else {
                console.log('🔒 Skipping save before preview - quote status:', currentStatus);
            }

            // Navigate to standalone preview page
            const quoteId = this.quoteId || this.quote?.id || this.quote?.Id;
            console.log('🔍 Preview navigation - quoteId:', quoteId, 'isEditing:', this.isEditing);
            
            if (quoteId) {
                // Use the correct preview URL format
                const previewUrl = `/quote-preview?id=${encodeURIComponent(quoteId)}`;
                console.log('🔍 Navigating to preview URL:', previewUrl);
                window.location.href = previewUrl;
            } else {
                this.showError('Unable to preview: Quote ID not found. Please save the quote first.');
            }
        } catch (error) {
            console.error('❌ Error in togglePreviewMode:', error);
            this.showError('Failed to preview quote: ' + error.message);
        }
    }

    updatePreviewJobInfo() {
        const jobTitleElement = document.getElementById('preview-job-title');
        const quoteNumberElement = document.getElementById('preview-quote-number');
        const issueDateElement = document.getElementById('preview-issue-date');
        const expiryDateElement = document.getElementById('preview-expiry-date');

        if (jobTitleElement) {
            jobTitleElement.textContent = this.jobTitleInput?.value || 'Job title';
        }

        if (quoteNumberElement) {
            const quoteNumber = document.getElementById('quote-number')?.textContent || 'Quote number';
            quoteNumberElement.textContent = quoteNumber;
        }

        if (issueDateElement) {
            const issueDate = this.issueDateInput?.value;
            issueDateElement.textContent = issueDate ? this.formatDate(issueDate) : 'Issue Date';
        }

        if (expiryDateElement) {
            const expiryDate = this.expiryDateInput?.value;
            expiryDateElement.textContent = expiryDate ? this.formatDate(expiryDate) : 'Expiry date';
        }
    }

    updatePreviewClient() {
        const clientNameElement = document.getElementById('preview-client-name');
        const clientAddressElement = document.getElementById('preview-client-address');

        const selectedClient = this.getSelectedClient();

        if (clientNameElement) {
            clientNameElement.textContent = selectedClient?.name ? `To: ${selectedClient.name}` : "To: Client's name";
        }

        if (clientAddressElement) {
            clientAddressElement.textContent = selectedClient?.address || "Client's address";
        }
    }

    updatePreviewDescription() {
        const descriptionElement = document.getElementById('preview-project-description');
        const descriptionSection = document.getElementById('preview-project-section');

        if (descriptionElement) {
            const description = this.projectDescriptionEditor?.innerHTML || '';

            if (description.trim()) {
                descriptionElement.innerHTML = description;
            } else {
                descriptionElement.textContent = 'Job description lorem ipsum job description lorem ipsum job description lorem ipsum job description lorem ipsum job description lorem ipsum';
            }
        }
    }

    updatePreviewLineItems() {
        const lineItemsContainer = document.getElementById('preview-line-items');

        if (!lineItemsContainer) return;

        lineItemsContainer.innerHTML = '';

        this.lineItems.forEach((item) => {
            const row = document.createElement('tr');

            const subtotal = this.calculateSubtotal(item);
            const vatRate = parseFloat(item.vatRate) || this.defaultVatRate;
            const unitPriceWithVat = this.calculateLineTotal(item);

            // Create item name with description
            let itemContent = `<div class="preview-item-name">${item.name || 'Item'}</div>`;
            if (item.description) {
                itemContent += `<div class="preview-item-description">${item.description}</div>`;
            }

            row.innerHTML = `
                <td class="col-item">${itemContent}</td>
                <td class="col-qty">${item.quantity || 0} ${this.getUnitLabel(item.unit || 'pcs')}</td>
                <td class="col-amount">${this.formatCurrency(subtotal)}</td>
                <td class="col-vat">${this.formatCurrency(this.calculateVAT(item))}</td>
                <td class="col-price-inc">${this.formatCurrency(unitPriceWithVat)}</td>
            `;

            lineItemsContainer.appendChild(row);
        });
    }

    updatePreviewTotals() {
        const subtotalElement = document.getElementById('preview-subtotal');
        const vatElement = document.getElementById('preview-vat');
        const totalElement = document.getElementById('preview-total');

        const { subtotal, vatTotal, total } = this.calculateTotals();

        if (subtotalElement) {
            subtotalElement.textContent = this.formatCurrency(subtotal);
        }

        if (vatElement) {
            vatElement.textContent = this.formatCurrency(vatTotal);
        }

        if (totalElement) {
            totalElement.textContent = this.formatCurrency(total);
        }
    }

    updatePreviewTerms() {
        const termsElement = document.getElementById('preview-terms-conditions');

        if (termsElement) {
            const terms = this.termsConditionsEditor?.innerHTML || '';

            if (terms.trim()) {
                termsElement.innerHTML = terms;
            } else {
                termsElement.textContent = 'Terms lorem ipsum terms lorem ipsum terms lorem ipsum terms lorem ipsum terms lorem ipsum terms lorem ipsum terms lorem ipsum';
            }
        }
    }

    updatePreviewAttachments() {
        const attachmentsList = document.getElementById('preview-attachments-list');
        const attachmentsSection = document.getElementById('preview-attachments-section');

        if (!attachmentsList || !attachmentsSection) return;

        if (this.attachments.length > 0) {
            attachmentsList.innerHTML = '';

            this.attachments.forEach((file) => {
                const item = document.createElement('div');
                item.className = 'attachment-item-preview';

                const fileName = file.name || file.file?.name || 'Unknown file';
                const fileSize = file.size || file.file?.size || 0;

                item.innerHTML = `
                    <i class="fas fa-paperclip"></i>
                    <span>${fileName}</span>
                    <span class="file-size-preview">${this.formatFileSize(fileSize)}</span>
                `;

                attachmentsList.appendChild(item);
            });

            attachmentsSection.style.display = 'block';
        } else {
            attachmentsSection.style.display = 'none';
        }
    }

    async updatePreviewCompany() {
        try {
            // Get current user and company data
            const user = window.authManager?.getUser();
            let companyData = null;

            if (user && user.company && user.company.length > 0) {
                // Fetch company data from the first company the user belongs to
                const companyId = user.company[0];
                companyData = await window.apiClient.getRecord('companies', companyId);
            }

            // Update company information elements
            const companyNameElement = document.getElementById('preview-company-name');
            const companyAddressElement = document.getElementById('preview-company-address');
            const userPhoneElement = document.getElementById('preview-user-phone');
            const companyEmailElement = document.getElementById('preview-company-email');

            if (companyData) {
                // Use actual company data
                if (companyNameElement) companyNameElement.textContent = companyData.name || 'Company Name';

                if (companyAddressElement) {
                    let address = companyData.address || '';
                    if (companyData.postal_code || companyData.city) {
                        const location = [companyData.postal_code, companyData.city].filter(x => x).join(' ');
                        address = address ? `${address}, ${location}` : location;
                    }
                    companyAddressElement.textContent = address || 'Company address';
                }

                if (userPhoneElement) {
                    // Prioritize company phone, fallback to user phone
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

                // Update company logo if available
                const companyLogoElement = document.getElementById('preview-company-logo');
                if (companyLogoElement && companyData.company_logo) {
                    const logoUrl = window.apiClient.getFileUrl('companies', companyData.id, companyData.company_logo);
                    companyLogoElement.src = logoUrl;

                    // Update favicon to company logo
                    this.updateFavicon(logoUrl);
                } else if (companyLogoElement) {
                    // Use default logo
                    companyLogoElement.src = '/assets/images/BV Icon.svg';
                    this.updateFavicon('/assets/images/BV Icon.svg');
                }
            } else {
                // Use fallback values
                if (companyNameElement) companyNameElement.textContent = 'Company Name';
                if (companyAddressElement) companyAddressElement.textContent = 'Company address';
                if (userPhoneElement) userPhoneElement.textContent = user?.phone || 'Contact us for details';
                if (companyEmailElement) companyEmailElement.textContent = user?.email || 'Contact email not available';
            }
        } catch (error) {
            console.error('Error fetching company data:', error);
            // Use fallback values on error
            const companyNameElement = document.getElementById('preview-company-name');
            const companyAddressElement = document.getElementById('preview-company-address');
            const userPhoneElement = document.getElementById('preview-user-phone');
            const companyEmailElement = document.getElementById('preview-company-email');
            const companyOrgElement = document.getElementById('preview-company-org');

            if (companyNameElement) companyNameElement.textContent = 'Your Company';
            if (companyAddressElement) companyAddressElement.textContent = 'Company Address';
            if (userPhoneElement) userPhoneElement.textContent = user?.phone || 'Contact us for details';
            if (companyEmailElement) {
                const user = window.authManager?.getUser();
                companyEmailElement.textContent = user?.email || 'Contact email not available';
            }
            if (companyOrgElement) companyOrgElement.textContent = 'Org. No: Not set';
        }
    }

    calculateTotals() {
        let subtotal = 0;
        let vatTotal = 0;

        this.lineItems.forEach((item) => {
            const lineSubtotal = this.calculateSubtotal(item);
            subtotal += lineSubtotal;

            const vat = this.calculateVAT(item);
            vatTotal += vat;
        });

        const total = subtotal + vatTotal;

        return { subtotal, vatTotal, total };
    }

    formatDate(dateString) {
        if (!dateString) return '';

        const date = new Date(dateString);
        return date.toLocaleDateString('nb-NO', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit'
        });
    }

    formatCurrency(value, currency = null) {
        const currencyCode = currency || this.currentCurrency || 'NOK';

        try {
            return new Intl.NumberFormat('nb-NO', {
                style: 'currency',
                currency: currencyCode
            }).format(value || 0);
        } catch (error) {
            // Fallback formatting
            return `${(value || 0).toFixed(2)} ${currencyCode}`;
        }
    }

    formatFileSize(bytes) {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    getSelectedClient() {
        if (!this.customerSelect?.value) return null;
        return this.clients.find(client => client.id === this.customerSelect.value);
    }



    async downloadPdf() {
        try {
            console.log('📄 Downloading PDF for quote:', this.quoteId);

            if (!this.quoteId) {
                this.showError('No quote ID available for PDF download');
                return;
            }

            // Show loading state on button
            const downloadBtn = document.getElementById('print-quote-btn');
            if (downloadBtn) {
                downloadBtn.disabled = true;
                downloadBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Generating PDF...';
            }

            // Make request to PDF endpoint
            const response = await fetch(`/api/quotes/${this.quoteId}/pdf`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json'
                }
            });

            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to generate PDF');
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
            // Reset button state
            const downloadBtn = document.getElementById('print-quote-btn');
            if (downloadBtn) {
                downloadBtn.disabled = false;
                downloadBtn.innerHTML = '<i class="fas fa-file-pdf"></i> Download PDF';
            }
        }
    }



    updateFavicon(logoUrl) {
        try {
            // Find existing favicon link element
            let favicon = document.querySelector('link[rel="icon"]');

            if (!favicon) {
                // Create favicon element if it doesn't exist
                favicon = document.createElement('link');
                favicon.rel = 'icon';
                favicon.type = 'image/svg+xml';
                document.head.appendChild(favicon);
            }

            // Update favicon href
            favicon.href = logoUrl;

            console.log('🔧 Updated favicon to:', logoUrl);
        } catch (error) {
            console.error('Error updating favicon:', error);
        }
    }

    restoreDefaultFavicon() {
        try {
            // Restore default favicon when leaving preview mode
            let favicon = document.querySelector('link[rel="icon"]');
            if (favicon) {
                favicon.href = '/assets/images/BV Icon.svg';
            }
        } catch (error) {
            console.error('Error restoring favicon:', error);
        }
    }
}

// Initialize the page when DOM is loaded
console.log('🔧 DOM Content Loaded - Initializing QuoteDetailPage');

document.addEventListener('DOMContentLoaded', async () => {
    console.log('🔧 DOM Content Loaded event fired');
    try {
        // Wait for authentication to be ready (similar to quotes page)
        if (window.authManager) {
            console.log('🔧 Waiting for authentication...');
            await window.authManager.checkAuth();
            console.log('🔧 Authentication ready');
        } else {
            console.log('🔧 No auth manager found, proceeding without auth check');
        }
        
        window.quoteDetailPage = new QuoteDetailPage();
        console.log('🔧 QuoteDetailPage initialized successfully');
        
        // Call init method with timeout fallback
        const initPromise = window.quoteDetailPage.init();
        const timeoutPromise = new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Initialization timeout after 10 seconds')), 10000)
        );
        
        await Promise.race([initPromise, timeoutPromise]);
        console.log('🔧 QuoteDetailPage init completed');
    } catch (error) {
        console.error('🔧 Error initializing QuoteDetailPage:', error);
        
        // Show user-friendly error message
        const loadingState = document.getElementById('loading-state');
        if (loadingState) {
            loadingState.innerHTML = `
                <div class="loading-spinner">
                    <i class="fas fa-exclamation-triangle" style="font-size: 2rem; color: #f59e0b; margin-bottom: 16px;"></i>
                    <p>Failed to load quote page</p>
                    <p style="font-size: 0.9rem; color: #666;">${error.message}</p>
                    <button onclick="window.location.reload()" style="margin-top: 16px; padding: 8px 16px; background: #A64D79; color: white; border: none; border-radius: 4px; cursor: pointer;">
                        Try Again
                    </button>
                </div>
            `;
        }
    }
});

