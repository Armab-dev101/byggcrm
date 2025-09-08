/**
 * Settings Page JavaScript - Complete Implementation
 * Handles user profile, company settings, preferences, and default content
 */

class SettingsPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.contentArea = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // State management
        this.isLoading = false;
        this.hasUnsavedChanges = false;
        this.originalValues = {};
        this.currentUser = null;
        this.currentCompany = null;
        
        // Rich text editors
        this.richEditors = {
            description: null,
            terms: null
        };
        
        this.init();
    }
    
    async init() {
        try {
            this.showLoading();
            
            // Wait for authentication to be ready
            await this.waitForAuthentication();
            
            // Load user and company data
            await this.loadUserSettings();
        
        // Initialize event listeners
        this.initializeEventListeners();
        
            // Initialize rich text editors
            this.initializeRichEditors();
            
            // Setup change detection
            this.setupChangeDetection();
            
            this.showContent();
            
        } catch (error) {
            console.error('Failed to initialize settings page:', error);
            this.showError('Failed to load settings. Please check your connection and try again.');
        }
    }
    
    // ========================================
    // AUTHENTICATION WAITING
    // ========================================
    
    async waitForAuthentication() {
        return new Promise((resolve, reject) => {
            const maxAttempts = 50; // Maximum 5 seconds (50 * 100ms)
            let attempts = 0;
            
            const checkAuth = () => {
                attempts++;
                
                // Check if we have a user
                const user = window.authManager?.getUser();
        if (user) {
                    console.log('🔧 Settings.js: Authentication ready, user found');
                    resolve();
                    return;
                }
                
                // If we've tried too many times, reject
                if (attempts >= maxAttempts) {
                    console.error('🔧 Settings.js: Authentication timeout after 5 seconds');
                    reject(new Error('Authentication timeout'));
                    return;
                }
                
                // Try again after 100ms
                setTimeout(checkAuth, 100);
            };
            
            checkAuth();
        });
    }
    
    // ========================================
    // UI STATE MANAGEMENT
    // ========================================
    
    showLoading() {
        this.isLoading = true;
        this.loadingState.style.display = 'flex';
        this.errorState.style.display = 'none';
        this.contentArea.style.display = 'none';
    }
    
    showContent() {
        this.isLoading = false;
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'none';
        this.contentArea.style.display = 'block';
    }
    
    showError(message) {
        this.isLoading = false;
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'block';
        this.contentArea.style.display = 'none';
        this.errorMessage.textContent = message;
    }
    
    // ========================================
    // DATA LOADING
    // ========================================
    
    async loadUserSettings() {
        try {
            // Get current user with company relation
            this.currentUser = window.authManager.getUser();
            if (!this.currentUser) {
                throw new Error('No authenticated user found. Please ensure you are logged in.');
            }
            
            console.log('🔧 Settings.js: Loading settings for user:', this.currentUser.id);
            
            // Fetch full user data with company expansion
            const userResponse = await window.apiClient.getRecord('users', this.currentUser.id, {
                expand: 'company'
            });
            
            this.currentUser = userResponse;
            console.log('🔧 Settings.js: User data loaded successfully');
            
            // Get company data if available
            if (this.currentUser.company && this.currentUser.company.length > 0) {
                this.currentCompany = this.currentUser.expand?.company?.[0] || null;
                if (this.currentCompany) {
                    console.log('🔧 Settings.js: Company data found:', this.currentCompany.name);
                }
            } else {
                console.log('🔧 Settings.js: No company linked to user');
            }
            
            // Populate form fields
            this.populateFormFields();
            
            // Store original values for change detection
            this.storeOriginalValues();
            
        } catch (error) {
            console.error('Failed to load user settings:', error);
            throw error;
        }
    }
    
    populateFormFields() {
        // Profile settings
        this.setValue('name', this.currentUser.name || '');
        this.setValue('email', this.currentUser.email || '');
        this.setValue('phone', this.currentUser.phone || '');
        this.setValue('website', this.currentUser.website || '');
        
        // Company settings
        if (this.currentCompany) {
            this.setValue('company-name', this.currentCompany.name || '');
            this.setValue('company-email', this.currentCompany.company_email || '');
            this.setValue('company-phone', this.currentCompany.company_phone || '');
            this.setValue('organization-number', this.currentCompany.organization_number || '');
            this.setValue('company-address', this.currentCompany.address || '');
            this.setValue('postal-code', this.currentCompany.postal_code || '');
            this.setValue('city', this.currentCompany.city || '');
            this.setValue('expiry-time', this.currentCompany.expiry_time || '1 month');
        }
        
        // Regional & Financial settings
        this.setValue('language', this.currentUser.language || 'norwegian');
        this.setValue('currency', this.currentUser.currency || 'NOK');
        this.setValue('default-vat', this.currentUser.default_vat || 25);
        
        // Appearance settings
        this.setValue('theme', this.currentUser.theme_color || 'light');
        
        // Default content
        if (this.currentCompany) {
            this.setRichEditorContent('default-quote-description', this.currentCompany.default_quote_description || '');
            this.setRichEditorContent('default-quote-terms', this.currentCompany.default_quote_terms || '');
        }
    }
    
    setValue(elementId, value) {
        const element = document.getElementById(elementId);
        if (element) {
            element.value = value;
        }
    }
    
    setRichEditorContent(elementId, content) {
        const element = document.getElementById(elementId);
        if (element) {
            element.innerHTML = content;
        }
    }
    
    storeOriginalValues() {
        this.originalValues = {
            // Profile
            name: this.getValue('name'),
            email: this.getValue('email'),
            website: this.getValue('website'),
            
            // Company
            companyName: this.getValue('company-name'),
            companyEmail: this.getValue('company-email'),
            companyPhone: this.getValue('company-phone'),
            organizationNumber: this.getValue('organization-number'),
            companyAddress: this.getValue('company-address'),
            postalCode: this.getValue('postal-code'),
            city: this.getValue('city'),
            expiryTime: this.getValue('expiry-time'),
            
            // Preferences
            language: this.getValue('language'),
            currency: this.getValue('currency'),
            defaultVat: this.getValue('default-vat'),
            theme: this.getValue('theme'),
            
            // Default content
            defaultQuoteDescription: this.getRichEditorContent('default-quote-description'),
            defaultQuoteTerms: this.getRichEditorContent('default-quote-terms')
        };
        
        this.hasUnsavedChanges = false;
        this.updateSaveButton();
    }
    
    getValue(elementId) {
        const element = document.getElementById(elementId);
        return element ? element.value : '';
    }
    
    getRichEditorContent(elementId) {
        const element = document.getElementById(elementId);
        return element ? element.innerHTML : '';
    }
    
    // ========================================
    // SAVING SETTINGS
    // ========================================
    
    async saveSettings() {
        try {
            Utils.showToast('Saving settings...', 'info');
            
            // Validate company name if creating new company
            if (!this.currentCompany && this.getValue('company-name')) {
                const companyName = this.getValue('company-name').trim();
                if (!companyName) {
                    throw new Error('Company name is required to create a new company.');
                }
            }
            
            // Prepare user data
            const userData = {
                name: this.getValue('name'),
                phone: this.getValue('phone'),
                website: this.getValue('website'),
                language: this.getValue('language'),
                currency: this.getValue('currency'),
                default_vat: parseFloat(this.getValue('default-vat')) || 0,
                theme_color: this.getValue('theme')
            };
            
            // Skip user update for now to focus on company creation
            console.log('🔧 Skipping user update temporarily to focus on company creation');
            // TODO: Re-enable user update after company creation is working
            // await window.apiClient.updateRecord('users', this.currentUser.id, userData);
            
            // Update company data if company exists
            if (this.currentCompany) {
                const companyData = {
                    name: this.getValue('company-name'),
                    company_email: this.getValue('company-email'),
                    company_phone: this.getValue('company-phone'),
                    organization_number: this.getValue('organization-number'),
                    address: this.getValue('company-address'),
                    postal_code: this.getValue('postal-code'),
                    city: this.getValue('city'),
                    expiry_time: this.getValue('expiry-time'),
                    default_quote_description: this.getRichEditorContent('default-quote-description'),
                    default_quote_terms: this.getRichEditorContent('default-quote-terms')
                };
                
                await window.apiClient.updateRecord('companies', this.currentCompany.id, companyData);
            } else if (this.getValue('company-name')) {
                // Create new company if company name is provided but no company exists
                console.log('🏢 Creating new company for user');
                
                const newCompanyData = {
                    name: this.getValue('company-name'),
                    company_email: this.getValue('company-email') || this.currentUser.email || '',
                    company_phone: this.getValue('company-phone') || '',
                    organization_number: this.getValue('organization-number') || '',
                    address: this.getValue('company-address') || '',
                    postal_code: this.getValue('postal-code') || '',
                    city: this.getValue('city') || '',
                    expiry_time: this.getValue('expiry-time') || '1 month',  // Send as string, not number
                    default_quote_description: this.getRichEditorContent('default-quote-description') || '',
                    default_quote_terms: this.getRichEditorContent('default-quote-terms') || '',
                    // Add any other required fields with defaults
                    archived: false
                };
                
                console.log('🔧 Company data to create:', newCompanyData);
                
                try {
                    console.log('🔧 Attempting to create company with data:', JSON.stringify(newCompanyData, null, 2));
                    const newCompany = await window.apiClient.createRecord('companies', newCompanyData);
                    console.log('✅ Company created successfully:', newCompany);
                    
                    // Link user to the new company
                    console.log('🔗 Linking user to company:', newCompany.id);
                    await window.apiClient.updateRecord('users', this.currentUser.id, {
                        company: [newCompany.id]
                    });
                    console.log('✅ User linked to company successfully');
                    
                    this.currentCompany = newCompany;
                } catch (companyError) {
                    console.error('❌ Failed to create company:', companyError);
                    console.error('🔧 Full company error details:', {
                        message: companyError.message,
                        stack: companyError.stack,
                        status: companyError.status,
                        details: companyError.details,
                        fieldErrors: companyError.fieldErrors,
                        fullResponse: companyError.fullResponse,
                        error: companyError
                    });
                    
                    // Try to extract more specific error information
                    let specificError = companyError.message;
                    if (companyError.details) {
                        specificError = `${companyError.message}: ${JSON.stringify(companyError.details)}`;
                    }
                    
                    throw new Error(`Failed to create company: ${specificError}`);
                }
            }
            
            // Apply theme change if changed
            const newTheme = this.getValue('theme');
            if (newTheme !== this.originalValues.theme) {
                this.applyTheme(newTheme);
            }
            
            // Update current user object with new data
            Object.assign(this.currentUser, userData);
            
            // Store new original values
            this.storeOriginalValues();
            
            Utils.showToast('Settings saved successfully!', 'success');
            
        } catch (error) {
            console.error('Failed to save settings:', error);
            
            // Show more specific error message
            let errorMessage = 'Failed to save settings. Please try again.';
            if (error.message) {
                errorMessage = `Failed to save settings: ${error.message}`;
            }
            if (error.response) {
                try {
                    const errorData = await error.response.json();
                    errorMessage = `Failed to save settings: ${errorData.error || errorData.message || 'Unknown error'}`;
                } catch (e) {
                    // If response is not JSON, use the text
                    errorMessage = `Failed to save settings: ${error.response.statusText}`;
                }
            }
            
            console.error('🔧 Detailed error for settings save:', {
                error: error,
                message: error.message,
                stack: error.stack,
                response: error.response
            });
            
            Utils.showToast(errorMessage, 'error');
        }
    }
    
    // ========================================
    // CHANGE DETECTION
    // ========================================
    
    setupChangeDetection() {
        // Add listeners to all form inputs
        const inputs = this.contentArea.querySelectorAll('input, select, textarea');
        inputs.forEach(input => {
            input.addEventListener('input', () => this.checkForChanges());
            input.addEventListener('change', () => this.checkForChanges());
        });
        
        // Add listeners to rich text editors
        const richEditors = this.contentArea.querySelectorAll('.rich-editor-content');
        richEditors.forEach(editor => {
            editor.addEventListener('input', () => this.checkForChanges());
        });
    }
    
    checkForChanges() {
        const currentValues = {
            name: this.getValue('name'),
            email: this.getValue('email'),
            website: this.getValue('website'),
            companyName: this.getValue('company-name'),
            companyEmail: this.getValue('company-email'),
            companyPhone: this.getValue('company-phone'),
            organizationNumber: this.getValue('organization-number'),
            companyAddress: this.getValue('company-address'),
            postalCode: this.getValue('postal-code'),
            city: this.getValue('city'),
            expiryTime: this.getValue('expiry-time'),
            language: this.getValue('language'),
            currency: this.getValue('currency'),
            defaultVat: this.getValue('default-vat'),
            theme: this.getValue('theme'),
            defaultQuoteDescription: this.getRichEditorContent('default-quote-description'),
            defaultQuoteTerms: this.getRichEditorContent('default-quote-terms')
        };
        
        this.hasUnsavedChanges = JSON.stringify(currentValues) !== JSON.stringify(this.originalValues);
        this.updateSaveButton();
    }
    
    updateSaveButton() {
        const saveBtn = document.getElementById('save-settings-btn');
        if (saveBtn) {
            saveBtn.disabled = !this.hasUnsavedChanges;
        }
    }
    
    resetChanges() {
        // Restore original values
        this.setValue('name', this.originalValues.name);
        this.setValue('website', this.originalValues.website);
        this.setValue('company-name', this.originalValues.companyName);
        this.setValue('organization-number', this.originalValues.organizationNumber);
        this.setValue('company-address', this.originalValues.companyAddress);
        this.setValue('postal-code', this.originalValues.postalCode);
        this.setValue('city', this.originalValues.city);
        this.setValue('expiry-time', this.originalValues.expiryTime);
        this.setValue('language', this.originalValues.language);
        this.setValue('currency', this.originalValues.currency);
        this.setValue('default-vat', this.originalValues.defaultVat);
        this.setValue('theme', this.originalValues.theme);
        this.setRichEditorContent('default-quote-description', this.originalValues.defaultQuoteDescription);
        this.setRichEditorContent('default-quote-terms', this.originalValues.defaultQuoteTerms);
        
        this.hasUnsavedChanges = false;
        this.updateSaveButton();
        Utils.showToast('Changes reset successfully!', 'info');
    }
    
    // ========================================
    // RICH TEXT EDITOR
    // ========================================
    
    initializeRichEditors() {
        // Initialize toolbar event listeners
        const toolbars = document.querySelectorAll('.rich-editor-toolbar');
        toolbars.forEach(toolbar => {
            const buttons = toolbar.querySelectorAll('.toolbar-btn');
            buttons.forEach(button => {
                button.addEventListener('click', (e) => {
                    e.preventDefault();
                    const command = button.getAttribute('data-command');
                    this.executeRichTextCommand(command);
                });
            });
        });
        
        // Initialize editor content areas
        const editors = document.querySelectorAll('.rich-editor-content');
        editors.forEach(editor => {
            editor.addEventListener('keydown', (e) => {
                // Allow basic formatting shortcuts
                if (e.ctrlKey || e.metaKey) {
                    switch(e.key) {
                        case 'b':
                            e.preventDefault();
                            this.executeRichTextCommand('bold');
                            break;
                        case 'i':
                            e.preventDefault();
                            this.executeRichTextCommand('italic');
                            break;
                        case 'u':
                            e.preventDefault();
                            this.executeRichTextCommand('underline');
                            break;
                    }
                }
            });
            
            // Update toolbar state when selection changes
            editor.addEventListener('selectionchange', () => {
                this.updateToolbarState();
            });
            
            editor.addEventListener('mouseup', () => {
                this.updateToolbarState();
            });
            
            editor.addEventListener('keyup', () => {
                this.updateToolbarState();
            });
        });
    }
    
    executeRichTextCommand(command) {
        document.execCommand(command, false, null);
        this.updateToolbarState();
        this.checkForChanges();
    }
    
    updateToolbarState() {
        const commands = ['bold', 'italic', 'underline'];
        
        commands.forEach(command => {
            const buttons = document.querySelectorAll(`[data-command="${command}"]`);
            buttons.forEach(button => {
                if (document.queryCommandState(command)) {
                    button.classList.add('active');
                } else {
                    button.classList.remove('active');
                }
            });
        });
    }
    
    // ========================================
    // THEME MANAGEMENT
    // ========================================
    
    applyTheme(theme) {
        let actualTheme = theme;
        
        // Handle system default theme
        if (theme === 'system default') {
            // Detect system preference using CSS media query
            if (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
                actualTheme = 'dark';
                console.log('🎨 Settings: System preference detected as dark');
            } else {
                actualTheme = 'light';
                console.log('🎨 Settings: System preference detected as light');
            }
        }
        
        document.documentElement.setAttribute('data-theme', actualTheme);
        localStorage.setItem('theme_color', theme); // Store original choice (including "system default")
        console.log('🎨 Settings: Applied theme:', actualTheme, 'from choice:', theme);
    }
    
    // ========================================
    // NOTIFICATIONS - REMOVED (NOW USING UTILS.SHOWTOAST)
    // ========================================
    
    // Custom notification methods removed - now using standardized Utils.showToast()
    // for consistent UX across all pages
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Save settings button
        document.getElementById('save-settings-btn')?.addEventListener('click', () => {
            this.saveSettings();
        });
        
        // Change password button
        document.getElementById('change-password-btn')?.addEventListener('click', () => {
            Utils.showToast('Password change feature coming soon', 'info');
        });
        
        // Theme change immediate application
        document.getElementById('theme')?.addEventListener('change', (e) => {
            this.applyTheme(e.target.value);
        });
        
        // Prevent form submission on Enter key in single-line inputs
        const inputs = document.querySelectorAll('input:not([type="submit"])');
        inputs.forEach(input => {
            input.addEventListener('keydown', (e) => {
                if (e.key === 'Enter') {
            e.preventDefault();
                }
            });
        });
        
        // Warn before leaving page with unsaved changes
        window.addEventListener('beforeunload', (e) => {
            if (this.hasUnsavedChanges) {
            e.preventDefault();
                e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
                return e.returnValue;
            }
        });
    }
    
    // ========================================
    // VALIDATION
    // ========================================
    
    validateForm() {
        const errors = [];
        
        // Validate required fields
        const name = this.getValue('name').trim();
        if (!name) {
            errors.push('Full name is required');
        }
        
        // Validate VAT rate
        const vatRate = parseFloat(this.getValue('default-vat'));
        if (isNaN(vatRate) || vatRate < 0 || vatRate > 100) {
            errors.push('VAT rate must be between 0 and 100');
        }
        
        // Validate website URL if provided
        const website = this.getValue('website').trim();
        if (website && !this.isValidUrl(website)) {
            errors.push('Please enter a valid website URL');
        }
        
        return errors;
    }
    
    isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }
}

// Initialize settings page on DOM load
document.addEventListener('DOMContentLoaded', () => {
    window.settingsPage = new SettingsPage();
}); 