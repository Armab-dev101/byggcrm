/**
 * Menu component for CRM Application
 */

class MenuComponent {
    constructor() {
        this.menuItems = [
            { icon: 'fa-tachometer-alt', text: 'Dashboard', href: '/dashboard' },
            { icon: 'fa-users', text: 'Clients', href: '/clients' },
            { icon: 'fa-file-invoice', text: 'Quotes', href: '/quotes' },
            { icon: 'fa-box', text: 'Products', href: '/products' },
            { icon: 'fa-cog', text: 'Settings', href: '/settings' }
        ];
        
        // Company selector state
        this.selectedCompany = null;
        this.companies = [];
        this.companiesLoaded = false;
        this.dropdownOpen = false;
    }

    /**
     * Get menu items including admin dashboard for admin users
     */
    getMenuItems(user) {
        const baseItems = [...this.menuItems];
        
        // Add admin dashboard for admin users
        if (user && ['superadmin', 'admin', 'csm'].includes(user.user_type)) {
            // Insert admin dashboard after regular dashboard
            baseItems.splice(1, 0, { 
                icon: 'fa-shield-alt', 
                text: 'Admin Dashboard', 
                href: '/admin',
                adminOnly: true 
            });
        }
        
        return baseItems;
    }

    /**
     * Get current page path
     */
    getCurrentPath() {
        return window.location.pathname;
    }

    // ========================================
    // COMPANY SELECTOR METHODS
    // ========================================

    /**
     * Check if current user is admin/csm/owner
     */
    isAdminUser() {
        const user = window.authManager?.getUser();
        const adminRoles = ['admin', 'superadmin', 'csm', 'owner'];
        const isAdmin = user && adminRoles.includes(user.user_type);
        console.log('🔍 Menu: isAdminUser check:', {
            user: user,
            userType: user?.user_type,
            adminRoles: adminRoles,
            isAdmin: isAdmin
        });
        return isAdmin;
    }

    /**
     * Load companies for admin users
     */
    async loadCompanies() {
        if (!this.isAdminUser() || this.companiesLoaded) {
            console.log('🏢 Skipping companies load - not admin or already loaded');
            return;
        }

        try {
            console.log('🏢 Loading companies for admin user...');
            
            // Try regular collections endpoint first, fallback to admin if needed
            let response;
            try {
                response = await window.apiClient.get('/api/collections/companies');
                console.log('🏢 Using regular companies endpoint');
            } catch (error) {
                console.log('🔄 Regular endpoint failed, trying admin endpoint');
                response = await window.apiClient.get('/api/admin/companies');
                console.log('🏢 Using admin companies endpoint');
            }
            console.log('🏢 Companies API response:', response);
            
            // Handle both PocketBase and NocoDB response formats
            if (response && response.items) {
                this.companies = response.items;
                console.log('🏢 Using response.items format');
            } else if (response && response.list) {
                this.companies = response.list;
                console.log('🏢 Using response.list format');
            } else if (Array.isArray(response)) {
                this.companies = response;
                console.log('🏢 Using direct array format');
            } else {
                this.companies = [];
                console.log('🏢 No companies found in response');
            }
            
            this.companiesLoaded = true;
            console.log('🏢 Loaded', this.companies.length, 'companies');
            
            // Load saved company selection
            this.loadSelectedCompany();
            
        } catch (error) {
            console.error('Failed to load companies:', error);
            this.companies = [];
        }
    }

    /**
     * Get selected company from localStorage
     */
    loadSelectedCompany() {
        const savedCompanyId = localStorage.getItem('admin_selected_company');
        if (savedCompanyId && savedCompanyId !== 'null') {
            const company = this.companies.find(c => c.id === savedCompanyId);
            if (company) {
                this.selectedCompany = company;
                console.log('🏢 Restored selected company:', company.name);
                
                // Update menu links and UI when company is restored
                this.updateCompanySelectorUI();
                this.updateMenuLinks();
            }
        }
    }

    /**
     * Set selected company
     */
    setSelectedCompany(company) {
        this.selectedCompany = company;
        
        if (company) {
            localStorage.setItem('admin_selected_company', company.id);
            console.log('🏢 Selected company:', company.name);
        } else {
            localStorage.removeItem('admin_selected_company');
            console.log('🏢 Cleared company selection');
        }
        
        // Update UI and re-render menu with new company-aware URLs
        this.updateCompanySelectorUI();
        this.updateMenuLinks();
        
        // Dispatch custom event for other components (like admin.js)
        const companyChangeEvent = new CustomEvent('companySelectionChanged', {
            detail: {
                companyId: company ? company.id : null,
                company: company
            }
        });
        window.dispatchEvent(companyChangeEvent);
        console.log('📢 Dispatched company selection event');
        
        // Navigate to current page with company filter
        this.navigateWithCompany();
    }

    /**
     * Get selected company
     */
    getSelectedCompany() {
        return this.selectedCompany;
    }

    /**
     * Update company selector UI
     */
    updateCompanySelectorUI() {
        const selectedNameEl = document.getElementById('selected-company-name');
        const companyBtnEl = document.getElementById('company-btn');
        
        if (selectedNameEl) {
            if (this.selectedCompany) {
                selectedNameEl.textContent = this.selectedCompany.name;
                companyBtnEl?.classList.add('company-selected');
            } else {
                selectedNameEl.textContent = 'Alle Selskap';
                companyBtnEl?.classList.remove('company-selected');
            }
        }
    }

    /**
     * Update menu links with company-aware URLs
     */
    updateMenuLinks() {
        const user = window.authManager.getUser();
        const menuItems = this.getMenuItems(user);
        const menuContainer = document.querySelector('.sidebar-menu');
        
        if (menuContainer) {
            // Re-render menu items with updated URLs
            const menuLinksHTML = menuItems.map(item => `
                <a href="${this.getCompanyAwareUrl(item.href)}" class="${this.isActive(item.href) ? 'active' : ''}" ${item.adminOnly ? 'title="Admin Only"' : ''}>
                    <i class="fas ${item.icon}"></i>
                    <span>${item.text}</span>
                </a>
            `).join('');
            
            // Keep logout link
            const logoutHTML = `
                <a href="#" onclick="MenuComponent.logout(); return false;" class="logout-link">
                    <i class="fas fa-sign-out-alt"></i>
                    <span>Log Out</span>
                </a>
            `;
            
            menuContainer.innerHTML = menuLinksHTML + logoutHTML;
            console.log('🔗 Updated menu links with company context');
        }
    }

    /**
     * Navigate to current page with company context
     */
    navigateWithCompany() {
        const currentPath = window.location.pathname;
        const newUrl = this.getCompanyAwareUrl(currentPath);
        
        // Only navigate if URL actually changes
        if (newUrl !== window.location.pathname + window.location.search) {
            window.location.href = newUrl;
        }
    }

    /**
     * Get URL with company parameter if company is selected
     */
    getCompanyAwareUrl(basePath) {
        if (!this.selectedCompany) {
            return basePath;
        }
        
        // For pages that support company filtering
        const companyAwarePages = ['/clients', '/quotes', '/dashboard', '/admin'];
        const currentPage = basePath.split('/').filter(p => p).pop() || 'dashboard';
        
        if (companyAwarePages.some(page => basePath.includes(page))) {
            const separator = basePath.includes('?') ? '&' : '?';
            return `${basePath}${separator}company=${this.selectedCompany.id}`;
        }
        
        return basePath;
    }

    /**
     * Check if menu item is active
     */
    isActive(href) {
        const currentPath = this.getCurrentPath();
        // Extract page name from href (e.g., '/dashboard' -> 'dashboard')
        const targetPage = href.split('/').filter(part => part).pop();
        
        // Check if current path contains the target page
        // Supports both /pages/dashboard/ and /dashboard formats
        return currentPath.includes(`/pages/${targetPage}/`) || 
               currentPath.includes(`/${targetPage}`) ||
               (currentPath === '/' && targetPage === 'dashboard'); // Handle root redirect to dashboard
    }

    /**
     * Render menu HTML
     */
    async render() {
        const user = window.authManager.getUser();
        const currentPath = this.getCurrentPath();
        const menuItems = this.getMenuItems(user);
        const showCompanySelector = this.isAdminUser();

        const companySelectorHTML = showCompanySelector ? `
            <div class="company-selector" id="company-selector">
                <div class="company-dropdown">
                    <button class="company-btn" id="company-btn" type="button">
                        <i class="fas fa-building"></i>
                        <span id="selected-company-name">Alle Selskap</span>
                        <i class="fas fa-chevron-down dropdown-arrow"></i>
                    </button>
                    <div class="company-dropdown-menu" id="company-dropdown-menu">
                        <div class="company-search-container">
                            <i class="fas fa-search"></i>
                            <input type="text" placeholder="Søk selskap..." id="company-search" autocomplete="off">
                        </div>
                        <div class="company-options" id="company-options">
                            <div class="company-option company-option-all" data-company-id="">
                                <span>Alle Selskap</span>
                            </div>
                            <!-- Companies will be populated by JS -->
                        </div>
                    </div>
                </div>
            </div>
        ` : '';

        const menuHTML = `
            <div class="sidebar">
                <div>
                    <div class="sidebar-title">
                        <img src="/assets/images/2.png" alt="ByggCRM" class="sidebar-logo" />
                    </div>
                    
                    ${companySelectorHTML}
                    
                    <nav class="sidebar-menu">
                        ${menuItems.map(item => `
                            <a href="${this.getCompanyAwareUrl(item.href)}" class="${this.isActive(item.href) ? 'active' : ''}" ${item.adminOnly ? 'title="Admin Only"' : ''}>
                                <i class="fas ${item.icon}"></i>
                                <span>${item.text}</span>
                            </a>
                        `).join('')}
                        
                        <a href="#" onclick="MenuComponent.logout(); return false;" class="logout-link">
                            <i class="fas fa-sign-out-alt"></i>
                            <span>Log Out</span>
                        </a>
                    </nav>
                </div>
                
                <div class="bottom-actions">
                    <button class="theme-toggle-btn" onclick="MenuComponent.toggleTheme()" title="Toggle theme">
                        <i class="fas fa-moon" id="theme-icon"></i>
                    </button>
                </div>
            </div>
        `;

        return menuHTML;
    }

    /**
     * Initialize menu
     */
    async init() {
        const menuContainer = document.getElementById('menu-container');
        if (!menuContainer) {
            console.error('Menu container not found');
            return;
        }

        menuContainer.innerHTML = await this.render();
        this.updateThemeIcon();
        
        // Initialize company selector for admin users
        if (this.isAdminUser()) {
            console.log('🏢 Initializing company selector for admin user...');
            await this.loadCompanies();
            this.initializeCompanySelector();
            this.updateCompanySelectorUI();
            console.log('✅ Company selector initialized');
        } else {
            console.log('🏢 User is not admin, skipping company selector');
        }
    }

    /**
     * Initialize company selector event listeners
     */
    initializeCompanySelector() {
        const companyBtn = document.getElementById('company-btn');
        const companyDropdown = document.getElementById('company-dropdown-menu');
        const companySearch = document.getElementById('company-search');
        const companyOptions = document.getElementById('company-options');

        if (!companyBtn || !companyDropdown) return;

        // Ensure dropdown starts closed
        this.dropdownOpen = false;
        companyDropdown.classList.remove('dropdown-open');
        companyBtn.classList.remove('dropdown-open');
        console.log('🔒 Company dropdown initialized as closed');

        // Toggle dropdown
        companyBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleCompanyDropdown();
        });

        // Close dropdown when clicking outside
        document.addEventListener('click', (e) => {
            if (!e.target.closest('.company-selector')) {
                this.closeCompanyDropdown();
            }
        });

        // Search functionality
        if (companySearch) {
            companySearch.addEventListener('input', (e) => {
                this.filterCompanies(e.target.value);
            });
        }

        // Populate company options
        this.populateCompanyOptions();

        // Company option click handlers
        if (companyOptions) {
            companyOptions.addEventListener('click', (e) => {
                const option = e.target.closest('.company-option');
                if (option) {
                    const companyId = option.dataset.companyId;
                    this.handleCompanySelection(companyId);
                }
            });
        }
    }

    /**
     * Toggle company dropdown
     */
    toggleCompanyDropdown() {
        const dropdown = document.getElementById('company-dropdown-menu');
        const btn = document.getElementById('company-btn');
        
        if (dropdown && btn) {
            this.dropdownOpen = !this.dropdownOpen;
            
            // Use CSS classes instead of inline styles for better compatibility
            dropdown.classList.toggle('dropdown-open', this.dropdownOpen);
            btn.classList.toggle('dropdown-open', this.dropdownOpen);
            
            // Focus search when opening
            if (this.dropdownOpen) {
                const search = document.getElementById('company-search');
                if (search) {
                    setTimeout(() => search.focus(), 100);
                }
            }
        }
    }

    /**
     * Close company dropdown
     */
    closeCompanyDropdown() {
        const dropdown = document.getElementById('company-dropdown-menu');
        const btn = document.getElementById('company-btn');
        
        if (dropdown && btn) {
            this.dropdownOpen = false;
            dropdown.classList.remove('dropdown-open');
            btn.classList.remove('dropdown-open');
        }
    }

    /**
     * Populate company options in dropdown
     */
    populateCompanyOptions() {
        const optionsContainer = document.getElementById('company-options');
        if (!optionsContainer) {
            console.warn('Company options container not found');
            return;
        }

        // Clear existing options (except "Alle Selskap")
        const allOption = optionsContainer.querySelector('.company-option-all');
        optionsContainer.innerHTML = '';
        if (allOption) {
            optionsContainer.appendChild(allOption);
        }

        console.log(`🏢 Populating ${this.companies.length} companies in dropdown`);

        // Add company options
        this.companies.forEach(company => {
            const option = document.createElement('div');
            option.className = 'company-option';
            option.dataset.companyId = company.id;
            option.innerHTML = `
                <span>${company.name}</span>
            `;
            optionsContainer.appendChild(option);
        });

        console.log(`✅ Added ${this.companies.length} company options to dropdown`);
    }

    /**
     * Filter companies based on search term
     */
    filterCompanies(searchTerm) {
        const options = document.querySelectorAll('.company-option:not(.company-option-all)');
        const allOption = document.querySelector('.company-option-all');
        
        searchTerm = searchTerm.toLowerCase();
        
        // Show/hide "Alle Selskap" option
        if (allOption) {
            allOption.style.display = 
                'alle selskap'.includes(searchTerm) || searchTerm === '' ? 'flex' : 'none';
        }
        
        // Filter company options
        options.forEach(option => {
            const companyName = option.textContent.toLowerCase();
            option.style.display = companyName.includes(searchTerm) ? 'flex' : 'none';
        });
    }

    /**
     * Handle company selection
     */
    handleCompanySelection(companyId) {
        if (companyId === '' || !companyId) {
            // "Alle Selskap" selected
            this.setSelectedCompany(null);
        } else {
            const company = this.companies.find(c => c.id === companyId);
            if (company) {
                this.setSelectedCompany(company);
            }
        }
        
        this.closeCompanyDropdown();
    }

    /**
     * Update theme icon
     */
    updateThemeIcon() {
        const icon = document.getElementById('theme-icon');
        if (icon) {
            const theme = Utils.theme.get();
            icon.className = theme === 'dark' ? 'fas fa-sun' : 'fas fa-moon';
        }
    }

    /**
     * Static method to toggle theme
     */
    static toggleTheme() {
        Utils.theme.toggle();
        window.menuComponent.updateThemeIcon();
    }

    /**
     * Static method to logout
     */
    static async logout() {
        if (confirm('Are you sure you want to logout?')) {
            await window.authManager.logout();
        }
    }
}

// Create global instance and initialize on DOM load
window.menuComponent = new MenuComponent();

document.addEventListener('DOMContentLoaded', async () => {
    // Skip menu on login/register pages
    const currentPath = window.location.pathname;
    if (currentPath === '/login' || currentPath === '/register' || currentPath.includes('/login/') || currentPath.includes('/register/')) {
        return;
    }

    // Wait for authentication before initializing menu (for admin features)
    console.log('🏢 Menu: Waiting for authentication...');
    await window.authManager.checkAuth();
    console.log('🏢 Menu: Authentication complete, initializing menu...');
    
    await window.menuComponent.init();
}); 