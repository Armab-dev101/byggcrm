# Handwork CRM - Settings Page Complete Specification

## 🎯 Page Overview

**Settings Page** is a comprehensive configuration management system that allows users to manage their profile, company information, regional settings, appearance preferences, and default content for quotes and proposals.

## 📱 Page Structure & Layout

### 1. Page Header
```html
<div class="content-header">
    <h2>Settings</h2>
    <p class="fs-0-9 text-gray">Manage your profile, company, and application preferences.</p>
</div>
```

### 2. Profile Settings Section
```html
<div class="card">
    <h2>Profile</h2>
    <div class="setting-row">
        <div class="setting-label">
            <label for="fullName">Full Name</label>
            <p>This name will be displayed in the application.</p>
        </div>
        <div class="setting-control">
            <input type="text" id="fullName" x-model="fullName">
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="email">Email Address</label>
            <p>Your email is used for login and notifications.</p>
        </div>
        <div class="setting-control">
            <input type="email" id="email" x-model="email" disabled>
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label>Password</label>
            <p>Manage your password for security.</p>
        </div>
        <div class="setting-control">
            <button class="secondary-btn">Change Password</button>
        </div>
    </div>
</div>
```

### 3. Company Settings Section
```html
<div class="card">
    <h2>Company</h2>
    <div class="setting-row">
        <div class="setting-label">
            <label for="companyName">Company Name</label>
            <p>Your company's legal name.</p>
        </div>
        <div class="setting-control">
            <input type="text" id="companyName" x-model="companyName" placeholder="Your Company Inc.">
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="orgNumber">Organization Number</label>
            <p>Used for official documents and invoices.</p>
        </div>
        <div class="setting-control">
            <input type="text" id="orgNumber" x-model="orgNumber" placeholder="987 654 321">
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="companyAddress">Address</label>
            <p>The primary address of your business.</p>
        </div>
        <div class="setting-control">
            <textarea id="companyAddress" x-model="companyAddress" placeholder="123 Main St, 1234 City"></textarea>
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="website">Website</label>
            <p>Your company's website URL.</p>
        </div>
        <div class="setting-control">
            <input type="url" id="website" x-model="website" placeholder="https://www.example.com">
        </div>
    </div>
</div>
```

### 4. Regional & Financial Settings Section
```html
<div class="card">
    <h2>Regional & Financial</h2>
    <div class="setting-row">
        <div class="setting-label">
            <label for="language">Language</label>
            <p>The display language of the application.</p>
        </div>
        <div class="setting-control">
            <select id="language" x-model="language">
                <option value="en">English</option>
                <option value="no">Norsk</option>
            </select>
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="currency">Currency</label>
            <p>The default currency for quotes and reports.</p>
        </div>
        <div class="setting-control">
            <select id="currency" x-model="currency">
                <template x-for="currency in availableCurrencies" :key="currency">
                    <option :value="currency" x-text="currency"></option>
                </template>
            </select>
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="defaultVat">Default VAT (%)</label>
            <p>The default sales tax rate for new items.</p>
        </div>
        <div class="setting-control">
            <input type="number" id="defaultVat" x-model="defaultVat">
        </div>
    </div>
    <div class="setting-row">
        <div class="setting-label">
            <label for="standardExpiryDays">Standard Quote Expiry (Days)</label>
            <p>The default number of days for new quotes to expire.</p>
        </div>
        <div class="setting-control">
            <select id="standardExpiryDays" x-model="standardExpiryDays">
                <option value="7">7 days</option>
                <option value="30">1 month</option>
                <option value="60">2 months</option>
                <option value="90">3 months</option>
            </select>
        </div>
    </div>
</div>
```

### 5. Appearance Settings Section
```html
<div class="card">
    <h2>Appearance</h2>
    <div class="setting-row">
        <div class="setting-label">
            <label for="theme">Theme</label>
            <p>Choose between light, dark, or system default mode for the application.</p>
        </div>
        <div class="setting-control">
            <select id="theme" x-model="theme" @change="changeTheme($event.target.value)">
                <option value="dark">Dark Mode</option>
                <option value="light">Light Mode</option>
                <option value="system_default">System Default</option>
            </select>
        </div>
    </div>
</div>
```

### 6. Default Content Settings Section
```html
<div class="card">
    <h2>Default Content</h2>
    
    <!-- Default Project Description -->
    <div class="setting-row-full">
        <label for="defaultProjectDescription">Default Project Description</label>
        <p class="setting-info">This content will be loaded when creating new quotes. Use rich text formatting.</p>
        <div class="rich-editor-container">
            <div class="rich-editor-toolbar">
                <button type="button" @click="formatText('bold')" class="toolbar-btn" title="Bold">
                    <i class="fas fa-bold"></i>
                </button>
                <button type="button" @click="formatText('italic')" class="toolbar-btn" title="Italic">
                    <i class="fas fa-italic"></i>
                </button>
                <button type="button" @click="formatText('underline')" class="toolbar-btn" title="Underline">
                    <i class="fas fa-underline"></i>
                </button>
                <div class="toolbar-separator"></div>
                <button type="button" @click="formatText('insertUnorderedList')" class="toolbar-btn" title="Bullet List">
                    <i class="fas fa-list-ul"></i>
                </button>
                <button type="button" @click="formatText('insertOrderedList')" class="toolbar-btn" title="Numbered List">
                    <i class="fas fa-list-ol"></i>
                </button>
            </div>
            <div class="rich-editor-content" 
                 contenteditable="true" 
                 x-ref="projectDescriptionEditor"
                 @input="defaultProjectDescription = $event.target.innerHTML"
                 x-html="defaultProjectDescription">
            </div>
        </div>
    </div>
    
    <!-- Default Terms & Conditions -->
    <div class="setting-row-full">
        <label for="defaultTermsConditions">Default Terms & Conditions</label>
        <p class="setting-info">This content will be loaded when creating new quotes. Use rich text formatting.</p>
        <div class="rich-editor-container">
            <div class="rich-editor-toolbar">
                <!-- Same toolbar as above -->
            </div>
            <div class="rich-editor-content" 
                 contenteditable="true" 
                 x-ref="termsConditionsEditor"
                 @input="defaultTermsConditions = $event.target.innerHTML"
                 x-html="defaultTermsConditions">
            </div>
        </div>
    </div>
</div>
```

## 🎨 Design System

### Settings Card Styling
```css
.card {
    background: var(--table-bg);
    border-radius: var(--border-radius);
    border: 1px solid var(--border-dark);
    padding: 24px;
    margin-bottom: 24px;
}

.card h2 {
    color: var(--text-white);
    font-size: 1.25rem;
    font-weight: 600;
    margin-bottom: 24px;
    border-bottom: 1px solid var(--border-dark);
    padding-bottom: 12px;
}
```

### Setting Row Layout
```css
.setting-row {
    display: flex;
    gap: 24px;
    margin-bottom: 24px;
    align-items: flex-start;
}

.setting-label {
    flex: 1;
    min-width: 200px;
}

.setting-label label {
    display: block;
    color: var(--text-white);
    font-weight: 500;
    margin-bottom: 4px;
}

.setting-label p {
    color: var(--text-gray);
    font-size: 0.85rem;
    margin: 0;
}

.setting-control {
    flex: 1;
    min-width: 200px;
}

.setting-row-full {
    margin-bottom: 24px;
}

.setting-row-full label {
    display: block;
    color: var(--text-white);
    font-weight: 500;
    margin-bottom: 4px;
}

.setting-info {
    color: var(--text-gray);
    font-size: 0.85rem;
    margin-bottom: 12px;
}
```

### Rich Editor Styling
```css
.rich-editor-container {
    border: 1px solid var(--border-dark);
    border-radius: var(--border-radius);
    background: var(--main-bg);
}

.rich-editor-toolbar {
    display: flex;
    gap: 4px;
    padding: 8px;
    border-bottom: 1px solid var(--border-dark);
    background: var(--section-bg);
}

.toolbar-btn {
    padding: 6px 8px;
    background: var(--table-bg);
    border: 1px solid var(--border-dark);
    border-radius: 4px;
    color: var(--text-gray);
    cursor: pointer;
    font-size: 0.8rem;
}

.toolbar-btn:hover {
    background: var(--border-dark);
    color: var(--text-white);
}

.toolbar-separator {
    width: 1px;
    background: var(--border-dark);
    margin: 0 4px;
}

.rich-editor-content {
    min-height: 120px;
    padding: 12px;
    color: var(--text-white);
    outline: none;
    line-height: 1.5;
}

.rich-editor-content:focus {
    background: var(--section-bg);
}
```

## 🔧 JavaScript Functionality

### Alpine.js Component Structure
```javascript
function settingsApp() {
    return {
        // State Variables
        isLoading: true,
        originalValues: {},
        hasUnsavedChanges: false,
        
        // Form Fields
        fullName: '',
        email: '',
        companyName: '',
        orgNumber: '',
        companyAddress: '',
        website: '',
        language: 'no',
        currency: 'NOK',
        defaultVat: 25,
        standardExpiryDays: 30,
        theme: 'dark',
        defaultProjectDescription: '',
        defaultTermsConditions: '',
        
        // Available currencies
        availableCurrencies: [],
        
        // PocketBase instance
        pb: null,
        
        // Methods
        async init() { ... },
        async loadUserSettings() { ... },
        async saveUserSettings() { ... },
        checkForChanges() { ... },
        setupChangeListeners() { ... },
        formatText(command, value = null) { ... },
        async changeTheme(theme) { ... },
        // ... more methods
    };
}
```

### Key Functions

#### 1. Settings Loading
```javascript
async loadUserSettings() {
    try {
        const user = await this.pb.collection('users').getOne(this.pb.authStore.model.id, {
            expand: 'company'
        });
        
        // Load basic settings from user
        this.fullName = user.name || '';
        this.email = user.email || '';
        this.companyName = user.company_name || '';
        
        // Load organization number from company
        this.orgNumber = '';
        if (user.expand && user.expand.company) {
            this.orgNumber = user.expand.company.organization_number || '';
        }
        
        this.companyAddress = user.company_address || '';
        this.website = user.website || '';
        this.language = user.language || 'no';
        this.currency = user.currency || 'NOK';
        this.defaultVat = user.default_vat || 25;
        
        // Get expiry time from company
        let companyExpiryTime = '1 month';
        if (user.expand && user.expand.company) {
            companyExpiryTime = user.expand.company.expiry_time || '1 month';
        }
        
        // Convert expiry time to days
        const expiryTimeToDays = {
            '7 days': '7',
            '1 month': '30',
            '2 months': '60',
            '3 months': '90'
        };
        
        this.standardExpiryDays = expiryTimeToDays[companyExpiryTime] || '30';
        this.theme = user.theme_color || 'dark';
        
        // Load default content from company
        if (user.expand && user.expand.company) {
            this.defaultProjectDescription = user.expand.company.default_quote_description || '';
            this.defaultTermsConditions = user.expand.company.default_quote_terms || '';
        }
        
        // Store original values
        this.originalValues = {
            name: this.fullName,
            email: this.email,
            company_name: this.companyName,
            company_address: this.companyAddress,
            website: this.website,
            language: this.language,
            currency: this.currency,
            default_vat: this.defaultVat,
            theme_color: this.theme,
            default_project_description: this.defaultProjectDescription,
            default_terms_conditions: this.defaultTermsConditions
        };
        
        this.hasUnsavedChanges = false;
    } catch (error) {
        console.error('Failed to load user settings:', error);
    }
}
```

#### 2. Settings Saving
```javascript
async saveUserSettings() {
    try {
        // Get current user with company info
        const user = await this.pb.collection('users').getOne(this.pb.authStore.model.id, {
            expand: 'company'
        });
        
        // Save user settings
        const userData = {
            name: this.fullName,
            email: this.email,
            company_name: this.companyName,
            company_address: this.companyAddress,
            website: this.website,
            language: this.language,
            currency: this.currency,
            default_vat: parseFloat(this.defaultVat) || 0,
            theme_color: this.theme
        };
        
        await this.pb.collection('users').update(this.pb.authStore.model.id, userData);
        
        // Save company settings
        if (user.expand && user.expand.company) {
            const companyData = {
                organization_number: this.orgNumber,
                expiry_time: this.getExpiryTimeFromDays(this.standardExpiryDays),
                default_quote_description: this.defaultProjectDescription,
                default_quote_terms: this.defaultTermsConditions
            };
            
            await this.pb.collection('companies').update(user.expand.company.id, companyData);
        }
        
        // Update original values
        this.originalValues = {
            name: this.fullName,
            email: this.email,
            company_name: this.companyName,
            company_address: this.companyAddress,
            website: this.website,
            language: this.language,
            currency: this.currency,
            default_vat: this.defaultVat,
            theme_color: this.theme,
            default_project_description: this.defaultProjectDescription,
            default_terms_conditions: this.defaultTermsConditions
        };
        
        this.hasUnsavedChanges = false;
        this.showSaveNotification('Settings saved successfully!', 'success');
    } catch (error) {
        console.error('Failed to save settings:', error);
        this.showSaveNotification('Failed to save settings. Please try again.', 'error');
    }
}
```

#### 3. Change Detection
```javascript
checkForChanges() {
    const currentValues = {
        name: this.fullName,
        email: this.email,
        company_name: this.companyName,
        company_address: this.companyAddress,
        website: this.website,
        language: this.language,
        currency: this.currency,
        default_vat: this.defaultVat,
        theme_color: this.theme,
        default_project_description: this.defaultProjectDescription,
        default_terms_conditions: this.defaultTermsConditions
    };
    
    this.hasUnsavedChanges = JSON.stringify(currentValues) !== JSON.stringify(this.originalValues);
}
```

#### 4. Rich Text Editor
```javascript
formatText(command, value = null) {
    document.execCommand(command, false, value);
    
    // Update Alpine.js data
    if (command === 'bold' || command === 'italic' || command === 'underline') {
        this.updateEditorContent();
    }
}

updateEditorContent() {
    if (this.$refs.projectDescriptionEditor) {
        this.defaultProjectDescription = this.$refs.projectDescriptionEditor.innerHTML;
    }
    if (this.$refs.termsConditionsEditor) {
        this.defaultTermsConditions = this.$refs.termsConditionsEditor.innerHTML;
    }
}
```

#### 5. Theme Management
```javascript
async changeTheme(theme) {
    try {
        // Update theme in database
        await this.pb.collection('users').update(this.pb.authStore.model.id, {
            theme_color: theme
        });
        
        // Apply theme to application
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('handwork_theme', theme);
        
        this.showSaveNotification('Theme updated successfully!', 'success');
    } catch (error) {
        console.error('Failed to update theme:', error);
        this.showSaveNotification('Failed to update theme.', 'error');
    }
}
```

## 📊 Data Structure

### User Settings Object
```javascript
{
    id: string,                    // User ID
    name: string,                  // Full name
    email: string,                 // Email address
    company_name: string,          // Company name
    company_address: string,       // Company address
    website: string,               // Company website
    language: string,              // Preferred language
    currency: string,              // Default currency
    default_vat: number,           // Default VAT rate
    theme_color: string,           // Theme preference
    company: string,               // Company reference
    created: date,                 // Creation timestamp
    updated: date                  // Last update timestamp
}
```

### Company Settings Object
```javascript
{
    id: string,                    // Company ID
    organization_number: string,   // Organization number
    expiry_time: string,           // Quote expiry time
    default_quote_description: string, // Default project description
    default_quote_terms: string,   // Default terms and conditions
    created: date,                 // Creation timestamp
    updated: date                  // Last update timestamp
}
```

### Database Schema (PocketBase)
```sql
-- Users table
CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT UNIQUE NOT NULL,
    company_name TEXT,
    company_address TEXT,
    website TEXT,
    language TEXT DEFAULT 'no',
    currency TEXT DEFAULT 'NOK',
    default_vat REAL DEFAULT 25,
    theme_color TEXT DEFAULT 'dark',
    company TEXT REFERENCES companies(id),
    created TEXT,
    updated TEXT
);

-- Companies table
CREATE TABLE companies (
    id TEXT PRIMARY KEY,
    organization_number TEXT,
    expiry_time TEXT DEFAULT '1 month',
    default_quote_description TEXT,
    default_quote_terms TEXT,
    created TEXT,
    updated TEXT
);
```

## 🎯 User Interactions

### 1. Loading Settings
1. Page loads with current user settings
2. Settings are fetched from database
3. Form fields are populated with current values
4. Original values are stored for change detection

### 2. Editing Settings
1. **Profile Settings**: Update name, email (read-only)
2. **Company Settings**: Update company information
3. **Regional Settings**: Change language, currency, VAT, expiry
4. **Appearance**: Switch between themes
5. **Default Content**: Edit rich text content for quotes

### 3. Rich Text Editing
1. **Toolbar Actions**: Bold, italic, underline, lists
2. **Content Editing**: Direct editing in contenteditable divs
3. **Auto-save**: Content updates Alpine.js state automatically

### 4. Saving Settings
1. **Auto-save Detection**: Changes are detected automatically
2. **Manual Save**: Save button appears when changes detected
3. **Validation**: Form validation before saving
4. **Feedback**: Success/error notifications

### 5. Theme Switching
1. **Theme Selection**: Choose from dark, light, or system
2. **Immediate Application**: Theme changes apply instantly
3. **Persistence**: Theme preference saved to database and localStorage

## 🎨 UI Components

### 1. Settings Cards
```html
<div class="card">
    <h2>Section Title</h2>
    <div class="setting-row">
        <div class="setting-label">
            <label for="fieldName">Field Label</label>
            <p>Field description and help text.</p>
        </div>
        <div class="setting-control">
            <input type="text" id="fieldName" x-model="fieldValue">
        </div>
    </div>
</div>
```

### 2. Rich Text Editor
```html
<div class="rich-editor-container">
    <div class="rich-editor-toolbar">
        <button type="button" @click="formatText('bold')" class="toolbar-btn" title="Bold">
            <i class="fas fa-bold"></i>
        </button>
        <!-- More toolbar buttons -->
    </div>
    <div class="rich-editor-content" 
         contenteditable="true" 
         x-ref="editorRef"
         @input="content = $event.target.innerHTML"
         x-html="content">
    </div>
</div>
```

### 3. Save Notification
```html
<div x-show="showNotification" 
     x-transition
     class="notification"
     :class="notificationType">
    <span x-text="notificationMessage"></span>
    <button @click="showNotification = false">&times;</button>
</div>
```

## 🔄 State Management

### Reactive Data Flow
1. **User Input** → Alpine.js State → Change Detection → Save Button
2. **Save Action** → PocketBase API → Database → Original Values Update
3. **Theme Change** → Database + localStorage → CSS Variables → UI Update

### Key State Variables
```javascript
// Form Data
fullName: ''                       // User's full name
email: ''                          // User's email
companyName: ''                    // Company name
orgNumber: ''                      // Organization number
companyAddress: ''                 // Company address
website: ''                        // Company website
language: 'no'                     // Language preference
currency: 'NOK'                    // Currency preference
defaultVat: 25                     // Default VAT rate
standardExpiryDays: 30            // Quote expiry days
theme: 'dark'                      // Theme preference
defaultProjectDescription: ''      // Default quote description
defaultTermsConditions: ''         // Default terms

// UI State
isLoading: true                    // Loading state
hasUnsavedChanges: false          // Change detection
originalValues: {}                 // Original values for comparison
availableCurrencies: []           // Available currency options
```

## 📱 Responsive Design

### Mobile Adaptations
```css
@media (max-width: 768px) {
    .setting-row {
        flex-direction: column;
        gap: 12px;
    }
    
    .setting-label,
    .setting-control {
        min-width: 100%;
    }
    
    .rich-editor-toolbar {
        flex-wrap: wrap;
        gap: 2px;
    }
    
    .toolbar-btn {
        padding: 8px;
        font-size: 0.9rem;
    }
    
    .rich-editor-content {
        min-height: 100px;
        padding: 8px;
    }
}
```

## 🔐 Security & Validation

### Input Validation
```javascript
async saveUserSettings() {
    // Validate required fields
    if (!this.fullName.trim()) {
        this.showSaveNotification('Full name is required.', 'error');
        return;
    }
    
    // Validate email format
    if (this.email && !this.isValidEmail(this.email)) {
        this.showSaveNotification('Please enter a valid email address.', 'error');
        return;
    }
    
    // Validate VAT rate
    if (this.defaultVat < 0 || this.defaultVat > 100) {
        this.showSaveNotification('VAT rate must be between 0 and 100.', 'error');
        return;
    }
}
```

### Data Sanitization
```javascript
// Sanitize rich text content
sanitizeHtml(html) {
    const div = document.createElement('div');
    div.innerHTML = html;
    
    // Remove potentially dangerous tags
    const dangerousTags = ['script', 'iframe', 'object', 'embed'];
    dangerousTags.forEach(tag => {
        const elements = div.getElementsByTagName(tag);
        while (elements.length > 0) {
            elements[0].parentNode.removeChild(elements[0]);
        }
    });
    
    return div.innerHTML;
}
```

## 🚀 Performance Optimizations

### 1. Debounced Change Detection
```javascript
setupChangeListeners() {
    // Debounce change detection to avoid excessive checks
    let changeTimeout;
    const debouncedCheck = () => {
        clearTimeout(changeTimeout);
        changeTimeout = setTimeout(() => {
            this.checkForChanges();
        }, 300);
    };
    
    // Add listeners to all form fields
    const inputs = document.querySelectorAll('input, select, textarea');
    inputs.forEach(input => {
        input.addEventListener('input', debouncedCheck);
        input.addEventListener('change', debouncedCheck);
    });
}
```

### 2. Efficient Loading
```javascript
async init() {
    // Load settings in parallel
    await Promise.all([
        this.loadUserSettings(),
        this.populateCurrencyOptions()
    ]);
    
    this.setupChangeListeners();
    this.initializeRichEditors();
    this.isLoading = false;
}
```

### 3. Lazy Theme Application
```javascript
async changeTheme(theme) {
    // Apply theme immediately for better UX
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('handwork_theme', theme);
    
    // Save to database in background
    try {
        await this.pb.collection('users').update(this.pb.authStore.model.id, {
            theme_color: theme
        });
    } catch (error) {
        console.error('Failed to save theme:', error);
    }
}
```

## 🎯 Error Handling

### User Feedback
```javascript
showSaveNotification(message, type = 'info') {
    this.notificationMessage = message;
    this.notificationType = type;
    this.showNotification = true;
    
    // Auto-hide after 3 seconds
    setTimeout(() => {
        this.showNotification = false;
    }, 3000);
}
```

### Graceful Degradation
```javascript
// Fallback for missing currency data
async populateCurrencyOptions() {
    try {
        this.availableCurrencies = ['NOK', 'USD', 'EUR', 'GBP', 'SEK', 'DKK'];
    } catch (error) {
        console.error('Failed to load currencies:', error);
        this.availableCurrencies = ['NOK']; // Fallback to NOK only
    }
}
```

## 📋 Implementation Checklist

### HTML Structure
- [ ] Page header with title and description
- [ ] Profile settings section
- [ ] Company settings section
- [ ] Regional & financial settings section
- [ ] Appearance settings section
- [ ] Default content settings section
- [ ] Rich text editors with toolbars
- [ ] Save notifications

### JavaScript Functionality
- [ ] Alpine.js component setup
- [ ] Settings loading from database
- [ ] Settings saving to database
- [ ] Change detection system
- [ ] Rich text editor functionality
- [ ] Theme management
- [ ] Currency options loading
- [ ] Form validation
- [ ] Error handling

### CSS Styling
- [ ] Settings card styling
- [ ] Form field layouts
- [ ] Rich text editor styling
- [ ] Toolbar button styling
- [ ] Notification styling
- [ ] Responsive design
- [ ] Theme support

### Integration
- [ ] PocketBase API integration
- [ ] Authentication handling
- [ ] User and company data management
- [ ] Theme system integration
- [ ] Currency system integration
- [ ] Rich text content management

---

This specification provides a complete blueprint for rebuilding the Handwork CRM Settings page with all its configuration management, rich text editing, and theme customization functionality. 