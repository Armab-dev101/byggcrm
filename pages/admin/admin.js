/**
 * Admin Dashboard Page
 * Handles admin-specific functionality with role-based access control
 */

class AdminDashboard {
    constructor() {
        this.user = null;
        this.companies = [];
        this.stats = {};
        this.activities = [];
        
        // Complete Filtering Properties - matching clients/quotes design
        this.searchFilter = '';             // Search text filter
        this.activityFilter = '';           // Type filter: empty, clients, quotes, comments
        this.timeFilter = '';               // Time filter: empty, today, week, month
        this.companyFilter = '';            // Company filter: empty or company ID
        this.userFilter = '';               // User filter: empty or user name
        this.hasActiveFilters = false;      // Track if any filters are active
        this.isCompactView = false;         // Toggle between compact/detailed view
        
        // Legacy properties for backward compatibility
        this.selectedCompany = 'all'; // 'all' or company ID
        this.selectedCompanyData = null;
        this.csms = []; // Added for CSM management
        
        this.init();
    }
    
    async init() {
        console.log('🔧 Initializing Admin Dashboard...');
        
        try {
            // Wait for API client to be ready
            if (!window.apiClient) {
                console.log('⏳ Waiting for API client to be ready...');
                await this.waitForApiClient();
            }
            
            console.log('✅ API client is ready:', window.apiClient);
            
            // Check authentication and role
            await this.checkAccess();
            
            // Parse URL for company selection
            this.parseURL();
            
            // Initialize event listeners
            this.initEventListeners();
            
            // Load dashboard data
            await this.loadDashboardData();
            
            // Show admin content
            this.showAdminContent();
            
        } catch (error) {
            console.error('❌ Admin dashboard initialization error:', error);
            this.showAccessDenied();
        }
    }
    
    async waitForApiClient() {
        return new Promise((resolve) => {
            const checkApiClient = () => {
                if (window.apiClient) {
                    resolve();
                } else {
                    setTimeout(checkApiClient, 100);
                }
            };
            checkApiClient();
        });
    }
    
    async checkAccess() {
        console.log('🔐 Checking admin access...');
        
        try {
            const response = await window.apiClient.get('/api/auth/me');
            this.user = response;
            
            console.log('👤 Current user:', this.user.email, 'Role:', this.user.user_type);
            
            // Check if user has admin access
            const adminRoles = ['superadmin', 'admin', 'csm'];
            if (!adminRoles.includes(this.user.user_type)) {
                throw new Error('Insufficient permissions for admin access');
            }
            
            console.log('✅ Admin access granted');
            
        } catch (error) {
            console.error('❌ Access check failed:', error);
            throw error;
        }
    }
    
    initEventListeners() {
        console.log('🎧 Setting up event listeners...');
        
        // Listen for company changes from menu.js company selector
        window.addEventListener('companySelectionChanged', (event) => {
            console.log('🏢 Admin: Company changed via menu selector:', event.detail);
            const companyId = event.detail.companyId || 'all';
            this.switchCompany(companyId);
        });
        
        // Browser navigation (back/forward buttons)
        window.addEventListener('popstate', (event) => {
            console.log('🔙 Browser navigation detected');
            this.parseURL();
            
            // Update dashboard for new company selection
            this.updateDashboardForCompany();
        });
        
        // Search input
        const searchInput = document.getElementById('activity-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchFilter = e.target.value.trim();
                console.log('🔍 Admin: Search filter changed to:', this.searchFilter);
                this.updateActiveFilters();
                this.filterActivities();
            });
        }
        
        // Activity filter
        const activityFilter = document.getElementById('activity-filter');
        if (activityFilter) {
            activityFilter.addEventListener('change', (e) => {
                this.activityFilter = e.target.value;
                this.updateActiveFilters();
                this.filterActivities();
            });
        }
        
        // Phase 2: Advanced Filter Event Listeners
        
        // Time period filter - filters activities by date range
        const timeFilter = document.getElementById('time-filter');
        if (timeFilter) {
            timeFilter.addEventListener('change', (e) => {
                this.timeFilter = e.target.value;
                console.log('🕒 Time filter changed to:', this.timeFilter);
                this.updateActiveFilters();
                this.filterActivities();
            });
        }
        
        // Company filter - filters activities by specific company
        const companyFilter = document.getElementById('company-filter');
        if (companyFilter) {
            companyFilter.addEventListener('change', (e) => {
                this.companyFilter = e.target.value;
                console.log('🏢 Company filter changed to:', this.companyFilter);
                this.updateActiveFilters();
                this.filterActivities();
            });
        }
        
        // User filter - filters activities by user who performed the action
        const userFilter = document.getElementById('user-filter');
        if (userFilter) {
            userFilter.addEventListener('change', (e) => {
                this.userFilter = e.target.value;
                console.log('👤 User filter changed to:', this.userFilter);
                this.updateActiveFilters();
                this.filterActivities();
            });
        }
        
        // Clear filters button
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', () => {
                this.clearAllFilters();
            });
        }
        
        // View toggle - switches between compact and detailed view
        const viewToggle = document.getElementById('view-toggle');
        if (viewToggle) {
            viewToggle.addEventListener('click', () => {
                this.toggleCompactView();
            });
        }
        
        // Refresh activity button
        const refreshActivity = document.getElementById('refresh-activity');
        if (refreshActivity) {
            refreshActivity.addEventListener('click', () => this.refreshActivity());
        }
        
        // Refresh CSMs button
        const refreshCSMsBtn = document.getElementById('refresh-csms');
        if (refreshCSMsBtn) {
            refreshCSMsBtn.addEventListener('click', () => this.loadCSMs());
        }
        
        // Add company button (superadmin only)
        const addCompanyBtn = document.getElementById('add-company-btn');
        if (addCompanyBtn && this.user?.user_type === 'superadmin') {
            addCompanyBtn.style.display = 'block';
            addCompanyBtn.addEventListener('click', () => this.showAddCompanyModal());
        }
    }
    
    async loadDashboardData() {
        console.log('📊 Loading dashboard data...');
        
        try {
            // Always load companies first (needed for company selector and validation)
            console.log('🏢 Step 1: Loading companies...');
            await this.loadCompanies();
            console.log('✅ Companies loaded:', this.companies.length);
            
            // Load CSMs for admin/superadmin users
            console.log('👥 Step 2: Loading CSMs...');
            await this.loadCSMs();
            console.log('✅ CSMs loaded:', this.csms.length);
            
            // Validate selected company exists and update selectedCompanyData
            if (this.selectedCompany !== 'all') {
                const companyExists = this.companies.find(c => c.id === this.selectedCompany);
                if (!companyExists) {
                    console.warn('⚠️ Selected company not found, switching to global view');
                    this.selectedCompany = 'all';
                    this.selectedCompanyData = null;
                    this.updateURL();
                } else {
                    // Update selectedCompanyData with the found company
                    this.selectedCompanyData = companyExists;
                    console.log('✅ Selected company data loaded:', this.selectedCompanyData.name);
                }
            } else {
                this.selectedCompanyData = null;
            }
            
            // Update UI for initial company selection
            this.updateUIForCompanySelection();
            
            // Load appropriate data based on selection
            if (this.selectedCompany === 'all') {
                console.log('🌍 Step 3: Loading global stats and activity...');
                await Promise.all([
                    this.loadGlobalStats(),
                    this.loadRecentActivity()
                ]);
            } else {
                console.log('🏢 Step 3: Loading company-specific stats and activity...');
                await Promise.all([
                    this.loadCompanySpecificStats(),
                    this.loadCompanySpecificActivity()
                ]);
            }
            
            console.log('✅ Dashboard data loaded successfully');
            
        } catch (error) {
            console.error('❌ Error loading dashboard data:', error);
            // Don't throw here, just log the error and continue
            // This prevents the entire dashboard from failing
        } finally {
            // Always try to show admin content, even if some data failed
            console.log('🔄 Attempting to show admin content...');
            try {
                this.showAdminContent();
            } catch (showError) {
                console.error('❌ Error showing admin content:', showError);
            }
        }
    }
    
    async loadGlobalStats() {
        try {
            console.log('📈 Loading global statistics...');
            
            // Use admin-specific endpoint to get ALL data
            console.log('🔍 Calling /api/admin/stats endpoint...');
            const response = await window.apiClient.get('/api/admin/stats');
            console.log('📊 Admin stats response:', response);
            
            this.stats = {
                companies: response.companies || 0,
                clients: response.clients || 0,
                quotes: response.quotes || 0,
                users: response.users || 0
            };
            
            console.log('📊 Parsed stats:', this.stats);
            this.updateStatsDisplay();
            
        } catch (error) {
            console.error('❌ Error loading global stats:', error);
            // Set fallback values
            this.stats = { companies: 0, clients: 0, quotes: 0, users: 0 };
            this.updateStatsDisplay();
        }
    }
    
    async loadCompanies() {
        try {
            console.log('🏢 Loading companies...');
            
            // Use admin-specific endpoint to get ALL companies
            console.log('🔍 Calling /api/admin/companies endpoint...');
            const response = await window.apiClient.get('/api/admin/companies');
            
            console.log('🔍 Admin: Companies API Response:', response);
            console.log('🔍 Admin: Companies Response items:', response.items);
            console.log('🔍 Admin: Companies Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.companies = response.items;
                console.log('✅ Using response.items format');
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.companies = response.list;
                console.log('✅ Using response.list format');
            } else if (Array.isArray(response)) {
                // Direct array response
                this.companies = response;
                console.log('✅ Using direct array response');
            } else {
                // Fallback
                console.warn('⚠️ Unexpected response format, using empty array');
                this.companies = [];
            }
            
            console.log('🔍 Admin: Final companies array:', this.companies);
            console.log('🔍 Admin: Number of companies:', this.companies.length);
            
            // Load additional stats for each company
            await this.loadCompanyStats();
            
            // Note: Company selector is now handled by menu.js
            // this.populateCompanySelector(); // Disabled - conflicts with menu.js dropdown
            
            this.renderCompanies();
            
        } catch (error) {
            console.error('❌ Error loading companies:', error);
            this.companies = [];
            this.renderCompanies();
        }
    }
    
    async loadCompanyStats() {
        console.log('📊 Loading company statistics...');
        
        // Load stats for each company in parallel using admin endpoint
        const statsPromises = this.companies.map(async (company) => {
            try {
                const response = await window.apiClient.get(`/api/admin/company-stats/${company.id}`);
                
                company.stats = {
                    clients: response.clients || 0,
                    quotes: response.quotes || 0
                };
                
            } catch (error) {
                console.warn(`⚠️ Failed to load stats for company ${company.name}:`, error);
                company.stats = { clients: 0, quotes: 0 };
            }
        });
        
        await Promise.all(statsPromises);
    }

    async loadCSMs() {
        // Only load CSMs if user is admin or superadmin
        if (!['admin', 'superadmin'].includes(this.user?.user_type)) {
            return;
        }
        
        try {
            console.log('👥 Loading CSMs...');
            
            const response = await window.apiClient.get('/api/admin/csms');
            
            console.log('🔍 Admin: CSMs API Response:', response);
            console.log('🔍 Admin: CSMs Response items:', response.items);
            console.log('🔍 Admin: CSMs Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.csms = response.items;
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.csms = response.list;
            } else if (Array.isArray(response)) {
                // Direct array response
                this.csms = response;
            } else {
                // Fallback
                this.csms = [];
            }
            
            console.log('🔍 Admin: Final CSMs array:', this.csms);
            console.log('🔍 Admin: Number of CSMs:', this.csms.length);
            
            this.renderCSMs();
            
        } catch (error) {
            console.error('❌ Error loading CSMs:', error);
            this.csms = [];
            this.renderCSMs();
        }
    }

    renderCSMs() {
        // Only show CSM section for admin/superadmin
        const csmSection = document.getElementById('csm-section');
        if (!['admin', 'superadmin'].includes(this.user?.user_type)) {
            if (csmSection) csmSection.style.display = 'none';
            return;
        }
        
        if (csmSection) csmSection.style.display = 'block';
        
        const emptyState = document.getElementById('empty-csms');
        const listContainer = document.getElementById('csm-list-container');
        const csmList = document.getElementById('csm-list');
        
        if (!emptyState || !listContainer || !csmList) return;
        
        if (!this.csms || this.csms.length === 0) {
            emptyState.style.display = 'block';
            listContainer.style.display = 'none';
            return;
        }
        
        emptyState.style.display = 'none';
        listContainer.style.display = 'block';
        
        const csmHtml = this.csms.map(csm => {
            const assignedCompanies = csm.company || [];
            
            return `
                <div class="csm-item" data-csm-id="${csm.id}">
                    <div class="csm-header">
                        <div class="csm-info">
                            <h4 class="csm-name">${this.escapeHtml(csm.name)}</h4>
                            <p class="csm-email text-gray">${this.escapeHtml(csm.email)}</p>
                            <span class="role-badge csm">CSM</span>
                        </div>
                        <div class="csm-stats">
                            <span class="company-count">${assignedCompanies.length} companies</span>
                        </div>
                    </div>
                    
                    <div class="company-assignments">
                        <h5>Company Access</h5>
                        <div class="company-checkboxes">
                            ${this.companies.map(company => `
                                <label class="checkbox-item">
                                    <input type="checkbox" 
                                           value="${company.id}"
                                           data-csm="${csm.id}"
                                           ${assignedCompanies.includes(company.id) ? 'checked' : ''}
                                           onchange="adminDashboard.updateCSMCompanyAccess('${csm.id}', '${company.id}', this.checked)">
                                    <span class="company-name">${this.escapeHtml(company.name)}</span>
                                    <span class="company-city text-gray">${company.city ? this.escapeHtml(company.city) : ''}</span>
                                </label>
                            `).join('')}
                        </div>
                    </div>
                    
                    <div class="csm-actions">
                        <button class="btn btn-primary btn-small" onclick="adminDashboard.saveCSMChanges('${csm.id}')">
                            <i class="fas fa-save"></i> Save Changes
                        </button>
                    </div>
                </div>
            `;
        }).join('');
        
        csmList.innerHTML = csmHtml;
    }

    updateCSMCompanyAccess(csmId, companyId, hasAccess) {
        // Find CSM
        const csm = this.csms.find(c => c.id === csmId);
        if (!csm) return;
        
        // Initialize company array if needed
        if (!csm.company) csm.company = [];
        
        if (hasAccess) {
            // Add company if not already present
            if (!csm.company.includes(companyId)) {
                csm.company.push(companyId);
            }
        } else {
            // Remove company
            csm.company = csm.company.filter(id => id !== companyId);
        }
        
        // Update display counter
        const csmItem = document.querySelector(`[data-csm-id="${csmId}"]`);
        if (csmItem) {
            const counter = csmItem.querySelector('.company-count');
            if (counter) {
                counter.textContent = `${csm.company.length} companies`;
            }
        }
    }

    async saveCSMChanges(csmId) {
        try {
            const csm = this.csms.find(c => c.id === csmId);
            if (!csm) return;
            
            // Update CSM's company assignments
            await window.apiClient.patch(`/api/admin/users/${csmId}`, {
                company: csm.company
            });
            
            Utils.showToast(`Updated ${csm.name}'s company access`, 'success');
            
            console.log('🔄 CSM COMPANY ACCESS UPDATED:', {
                csm: csm.email,
                companies: csm.company.length,
                company_ids: csm.company,
                timestamp: new Date().toISOString()
            });
            
        } catch (error) {
            console.error('Failed to save CSM changes:', error);
            Utils.showToast('Failed to save changes', 'error');
        }
    }
    
    async loadRecentActivity() {
        try {
            console.log('📱 Loading recent activity...');
            console.log('🔍 About to call /api/admin/activity endpoint...');
            
            // Use admin-specific endpoint to get ALL activity data
            const response = await window.apiClient.get('/api/admin/activity');
            
            console.log('📊 Raw API Response received:', response);
            console.log('🔍 Response type:', typeof response);
            console.log('🔍 Response keys:', Object.keys(response || {}));
            
            // Validate API response structure
            if (!response || typeof response !== 'object') {
                throw new Error('Invalid API response: Expected object but got ' + typeof response);
            }
            
            console.log('📊 API Response received:', response);
            
            // Combine and format activities
            this.activities = [];
            
            // Check if response has pre-processed activities array (new format)
            if (response.activities && Array.isArray(response.activities)) {
                console.log(`✨ Processing ${response.activities.length} pre-processed activities`);
                
                // Transform pre-processed activities to expected format
                this.activities = response.activities.map(activity => {
                    return {
                        ...activity,
                        // Extract company name (API structure uses company.name)
                        company: activity.company?.name || activity.company?.company_name || activity.company || 'Unknown Company',
                        
                        // Extract user from actor field (actual API structure)
                        user: (() => {
                            // API uses 'actor' field for user data
                            if (activity.actor && typeof activity.actor === 'object') {
                                return activity.actor.name || activity.actor.email || activity.actor.username || 'Unknown User';
                            }
                            // Fallback to other possible user fields
                            const userField = activity.author || activity.created_by || activity.user || activity.performer;
                            if (typeof userField === 'object' && userField) {
                                return userField.name || userField.email || userField.username || 'Unknown User';
                            }
                            return userField || 'System';
                        })(),
                            
                        // Ensure value is a string (often contains quote amounts)
                        value: typeof activity.value === 'object'
                            ? (activity.value?.amount ? `${activity.value.amount} ${activity.value.currency || 'NOK'}` : null)
                            : activity.value,
                            
                        // Extract timestamp (API uses 'timestamp' field)
                        time: activity.timestamp || activity.time || activity.created || new Date().toISOString(),
                        
                        // Ensure all required fields exist
                        type: activity.type || 'unknown',
                        title: activity.title || 'Activity',
                        targetId: activity.targetId || activity.target?.id || activity.target_id || 'unknown',
                        targetType: activity.targetType || activity.target?.type || activity.target_type || 'unknown',
                        companyId: activity.companyId || activity.company?.id || 'unknown'
                    };
                });
                
                console.log('🔄 Transformed activities sample:', this.activities.slice(0, 2));
                
                // User data successfully mapped from actor field
                console.log('✅ User data transformation using actor field');
                
                // Count activities with actor data
                const activitiesWithActor = response.activities.filter(a => a.actor?.name);
                console.log(`👤 Activities with actor names: ${activitiesWithActor.length}/${response.activities.length}`);
                
                // Sample transformed user names
                const userSamples = response.activities.slice(0, 5).map(a => ({
                    type: a.type,
                    actorName: a.actor?.name,
                    actorType: a.actor?.type
                })).filter(s => s.actorName);
                
                if (userSamples.length > 0) {
                    console.log('👥 Sample user names from actor field:', userSamples);
                }
            } else {
                console.log('📦 Processing individual collections (original format)');
                console.log('🔍 Available collections:', Object.keys(response));
                
                // Original format - process individual collections
                // Add new clients - with proper error handling
                const clients = response.clients?.items || [];
                console.log(`👥 Processing ${clients.length} clients`);
                clients.forEach(client => {
                this.activities.push({
                    type: 'new-client',
                    title: `New client "${client.name}" added`,
                    company: client.expand?.company?.name || 'Unknown Company',
                    companyId: client.company,
                    user: 'System', // Could be enhanced to track who added
                    time: client.created,
                    targetId: client.id,
                    targetType: 'client'
                });
            });
            
            // Add quotes - with proper error handling
            const quotes = response.quotes?.items || [];
            console.log(`📊 Processing ${quotes.length} quotes`);
            quotes.forEach(quote => {
                const activities = [];
                
                // Quote created
                activities.push({
                    type: 'new-quote',
                    title: `Quote "${quote.title || quote.quote_number}" created for "${quote.expand?.client?.name}"`,
                    company: quote.expand?.company?.name || 'Unknown Company',
                    companyId: quote.company,
                    user: quote.expand?.created_by?.name || 'Unknown User',
                    time: quote.created,
                    value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                    targetId: quote.id,
                    targetType: 'quote'
                });
                
                // Quote sent (if sent)
                if (quote.email_sent && quote.email_sent_at) {
                    activities.push({
                        type: 'quote-sent',
                        title: `Quote "${quote.title || quote.quote_number}" sent to client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.created_by?.name || 'Unknown User',
                        time: quote.email_sent_at,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                // Quote viewed (if viewed)
                if (quote.email_opened && quote.email_opened_at) {
                    activities.push({
                        type: 'quote-viewed',
                        title: `Quote "${quote.title || quote.quote_number}" viewed by client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.client?.name || 'Client',
                        time: quote.email_opened_at,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                // Quote accepted (if accepted)
                if (quote.status === 'accepted') {
                    activities.push({
                        type: 'quote-accepted',
                        title: `Quote "${quote.title || quote.quote_number}" accepted by client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.client?.name || 'Client',
                        time: quote.viewed_at || quote.updated, // Use viewed_at if available
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                // Quote rejected (if rejected)
                if (quote.status === 'rejected') {
                    activities.push({
                        type: 'quote-rejected',
                        title: `Quote "${quote.title || quote.quote_number}" rejected by client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.client?.name || 'Client',
                        time: quote.updated,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                // Quote expired (if past expiry date)
                if (quote.expiry_date && new Date(quote.expiry_date) < new Date() && quote.status === 'sent') {
                    activities.push({
                        type: 'quote-expired',
                        title: `Quote "${quote.title || quote.quote_number}" expired`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: 'System',
                        time: quote.expiry_date,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                this.activities.push(...activities);
            });
            
            // Add comments - with proper error handling
            const comments = response.comments?.items || [];
            console.log(`💬 Processing ${comments.length} comments`);
            comments.forEach(comment => {
                this.activities.push({
                    type: 'new-comment',
                    title: `Comment added to client "${comment.expand?.client?.name}"`,
                    company: comment.expand?.client?.expand?.company?.name || 'Unknown Company',
                    companyId: comment.expand?.client?.company,
                    user: comment.expand?.author?.name || 'Unknown User',
                    time: comment.created,
                    targetId: comment.clients || comment.client_id || comment.client,
                    targetType: 'client'
                });
            });
            

            
            // Sort activities by time (newest first)
            this.activities.sort((a, b) => new Date(b.time) - new Date(a.time));
            
            // Keep only latest 25 activities for better performance
            this.activities = this.activities.slice(0, 25);
            }
            
            this.renderActivity();
            
        } catch (error) {
            console.error('❌ Error loading recent activity:', error);
            console.error('❌ Error details:', {
                message: error.message,
                stack: error.stack,
                apiEndpoint: '/api/admin/activity'
            });
            
            // Set empty activities array to prevent further errors
            this.activities = [];
            
            // Show user-friendly error in activity feed
            const container = document.getElementById('activity-feed');
            if (container) {
                container.innerHTML = `
                    <div class="empty-activity">
                        <i class="fas fa-exclamation-triangle" style="color: #ef4444;"></i>
                        <h3>Error Loading Activities</h3>
                        <p>Unable to load recent activities. This might be due to:</p>
                        <ul style="text-align: left; margin: 16px 0;">
                            <li>Network connectivity issues</li>
                            <li>Server temporarily unavailable</li>
                            <li>Authentication problems</li>
                        </ul>
                        <button class="btn btn-primary" onclick="window.location.reload()">
                            <i class="fas fa-sync-alt"></i> Reload Page
                        </button>
                    </div>
                `;
            }
        }
    }
    
    updateStatsDisplay() {
        console.log('📊 Updating stats display...');
        
        document.getElementById('total-companies').textContent = this.stats.companies;
        document.getElementById('total-clients').textContent = this.stats.clients;
        document.getElementById('total-quotes').textContent = this.stats.quotes;
        document.getElementById('total-users').textContent = this.stats.users;
    }
    
    renderCompanies() {
        console.log('🏢 Rendering companies...');
        
        const companiesSection = document.querySelector('.companies-section');
        const emptyState = document.getElementById('empty-companies');
        const tableContainer = document.getElementById('companies-table-container');
        const tableBody = document.getElementById('companies-table-body');
        
        if (!emptyState || !tableContainer || !tableBody || !companiesSection) return;
        
        // Show companies section only in global view
        if (this.selectedCompany === 'all') {
            companiesSection.style.display = 'block';
        } else {
            companiesSection.style.display = 'none';
            return; // Don't render companies in company-specific view
        }
        
        if (this.companies.length === 0) {
            emptyState.style.display = 'block';
            tableContainer.style.display = 'none';
            return;
        }
        
        emptyState.style.display = 'none';
        tableContainer.style.display = 'block';
        
        tableBody.innerHTML = this.companies.map(company => `
            <div class="company-row company-grid" onclick="AdminDashboard.viewCompany('${company.id}')">
                <div class="company-name" data-label="Company">
                    <a href="#" class="company-name-text" onclick="event.stopPropagation(); AdminDashboard.viewCompany('${company.id}')">
                        ${this.escapeHtml(company.name)}
                    </a>
                </div>
                <div class="company-city" data-label="City">
                    ${company.city ? this.escapeHtml(company.city) : '-'}
                </div>
                <div class="company-stat-number" data-label="Clients">
                    ${company.stats?.clients || 0}
                </div>
                <div class="company-stat-number" data-label="Quotes">
                    ${company.stats?.quotes || 0}
                </div>
                <div class="company-created" data-label="Created">
                    ${this.formatDate(company.created, 'short')}
                </div>
                <div class="company-actions" data-label="Actions">
                    <button class="company-action-btn view" onclick="event.stopPropagation(); AdminDashboard.viewCompany('${company.id}')" title="View Company">
                        <i class="fas fa-eye"></i>
                    </button>
                    <button class="company-action-btn" onclick="event.stopPropagation(); AdminDashboard.editCompany('${company.id}')" title="Edit Company">
                        <i class="fas fa-edit"></i>
                    </button>
                </div>
            </div>
        `).join('');
    }
    
    /**
     * Phase 2: Populate filter dropdowns with data from activities
     * This extracts unique companies and users from current activities
     * and populates the respective filter dropdowns
     */
    populateFilterDropdowns() {
        // Extract unique companies from activities
        const companies = new Set();
        const users = new Set();
        
        this.activities.forEach(activity => {
            if (activity.company && activity.company !== 'Unknown Company') {
                companies.add(activity.company);
            }
            if (activity.user && activity.user !== 'Unknown User' && activity.user !== 'System') {
                users.add(activity.user);
            }
        });
        
        // Populate company filter dropdown
        const companyFilter = document.getElementById('company-filter');
        if (companyFilter) {
            // Keep the "All Companies" option and add companies
            const currentValue = companyFilter.value;
            companyFilter.innerHTML = '<option value="">All Companies</option>';
            
            Array.from(companies).sort().forEach(company => {
                const option = document.createElement('option');
                option.value = company;
                option.textContent = company;
                companyFilter.appendChild(option);
            });
            
            // Restore previous selection if still valid
            if (currentValue && Array.from(companyFilter.options).some(opt => opt.value === currentValue)) {
                companyFilter.value = currentValue;
            }
        }
        
        // Populate user filter dropdown  
        const userFilter = document.getElementById('user-filter');
        if (userFilter) {
            // Keep the "All Users" option and add users
            const currentValue = userFilter.value;
            userFilter.innerHTML = '<option value="">All Users</option>';
            
            Array.from(users).sort().forEach(user => {
                const option = document.createElement('option');
                option.value = user;
                option.textContent = user;
                userFilter.appendChild(option);
            });
            
            // Restore previous selection if still valid
            if (currentValue && Array.from(userFilter.options).some(opt => opt.value === currentValue)) {
                userFilter.value = currentValue;
            }
        }
        
        console.log(`🔍 Filter dropdowns populated: ${companies.size} companies, ${users.size} users`);
    }
    
    /**
     * Phase 2: Enhanced activity rendering with loading states
     * Shows activities in either compact or detailed view based on user preference
     */
    renderActivity() {
        console.log('📱 Rendering activity feed...');
        
        const container = document.getElementById('activity-feed');
        if (!container) return;
        
        const filteredActivities = this.getFilteredActivities();
        
        if (filteredActivities.length === 0) {
            container.innerHTML = `
                <div class="empty-activity">
                    <i class="fas fa-clock"></i>
                    <h3>No Recent Activity</h3>
                    <p>No activities found matching the selected filter.</p>
                </div>
            `;
            return;
        }
        
        // Phase 2: Enhanced activity items with better time display
        container.innerHTML = filteredActivities.map(activity => `
            <div class="activity-item" onclick="AdminDashboard.viewActivity('${activity.targetType}', '${activity.targetId}')">
                <div class="activity-icon ${activity.type}">
                    <i class="fas ${this.getActivityIcon(activity.type)}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">${this.escapeHtml(activity.title)}</div>
                    <div class="activity-details">
                        <span class="activity-company">${this.escapeHtml(activity.company)}</span>
                        <span class="activity-user">by ${this.escapeHtml(activity.user)}</span>
                        <span class="activity-time" title="${this.formatDate(activity.time, 'full')} at ${this.formatTime(activity.time)}">
                            ${this.formatTimeAgo(activity.time)}
                        </span>
                        ${activity.value ? `<span class="activity-value">${this.escapeHtml(activity.value)}</span>` : ''}
                    </div>
                </div>
            </div>
        `).join('');
        
        // Phase 2: Populate filter dropdowns after rendering
        this.populateFilterDropdowns();
    }
    
    /**
     * Phase 2: Advanced Activity Filtering
     * Filters activities based on multiple criteria:
     * - Activity type (clients, quotes, comments)
     * - Time period (today, week, month, all)
     * - Company (specific company or all)
     * - User (who performed the action)
     */
    getFilteredActivities() {
        let filtered = [...this.activities];
        
        // 1. Filter by search text
        if (this.searchFilter) {
            filtered = filtered.filter(activity => {
                const searchLower = this.searchFilter.toLowerCase();
                return (
                    activity.title?.toLowerCase().includes(searchLower) ||
                    activity.company?.toLowerCase().includes(searchLower) ||
                    activity.user?.toLowerCase().includes(searchLower) ||
                    activity.type?.toLowerCase().includes(searchLower)
                );
            });
        }
        
        // 2. Filter by activity type
        if (this.activityFilter) {
            // Use grouped activity type filtering
            const filterMap = {
                'clients': ['new-client', 'client-created'],
                'quotes': ['new-quote', 'quote-created', 'quote-sent', 'quote-viewed', 'quote-accepted', 'quote-rejected', 'quote-expired', 'quote-signed'],
                'comments': ['new-comment', 'comment-added'],
                'signatures': ['signature-created']
            };
            
            const allowedTypes = filterMap[this.activityFilter] || [];
            filtered = filtered.filter(activity => allowedTypes.includes(activity.type));
        }
        
        // 3. Filter by time period
        if (this.timeFilter) {
            const now = new Date();
            const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            
            filtered = filtered.filter(activity => {
                const activityDate = new Date(activity.time);
                
                switch (this.timeFilter) {
                    case 'today':
                        return activityDate >= today;
                    case 'week':
                        const weekAgo = new Date(today.getTime() - 7 * 24 * 60 * 60 * 1000);
                        return activityDate >= weekAgo;
                    case 'month':
                        const monthAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000);
                        return activityDate >= monthAgo;
                    default:
                        return true;
                }
            });
        }
        
        // 4. Filter by company
        if (this.companyFilter && this.companyFilter !== 'all') {
            // Support both company name and companyId filtering
            filtered = filtered.filter(activity => 
                activity.companyId === this.companyFilter || 
                activity.company === this.companyFilter
            );
        }
        
        // 5. Filter by user
        if (this.userFilter && this.userFilter !== 'all') {
            filtered = filtered.filter(activity => 
                activity.user && activity.user.toLowerCase().includes(this.userFilter.toLowerCase())
            );
        }
        
        console.log(`📊 Admin: Filtered activities: ${filtered.length}/${this.activities.length}`, {
            searchFilter: this.searchFilter,
            typeFilter: this.activityFilter,
            timeFilter: this.timeFilter,
            companyFilter: this.companyFilter,
            userFilter: this.userFilter
        });
        
        return filtered;
    }
    
    filterActivities() {
        this.renderActivity();
    }
    
    /**
     * Update active filters display and clear button visibility
     */
    updateActiveFilters() {
        this.hasActiveFilters = !!(
            this.searchFilter ||
            this.activityFilter ||
            this.timeFilter ||
            this.companyFilter ||
            this.userFilter
        );
        
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        if (clearFiltersBtn) {
            clearFiltersBtn.classList.toggle('hidden', !this.hasActiveFilters);
        }
        
        console.log('🔍 Active filters updated:', {
            hasActiveFilters: this.hasActiveFilters,
            searchFilter: this.searchFilter,
            activityFilter: this.activityFilter,
            timeFilter: this.timeFilter,
            companyFilter: this.companyFilter,
            userFilter: this.userFilter
        });
    }
    
    /**
     * Clear all active filters
     */
    clearAllFilters() {
        console.log('🧹 Clearing all filters...');
        
        this.searchFilter = '';
        this.activityFilter = '';
        this.timeFilter = '';
        this.companyFilter = '';
        this.userFilter = '';
        
        // Reset form elements
        const searchInput = document.getElementById('activity-search-input');
        if (searchInput) searchInput.value = '';
        
        const activityFilter = document.getElementById('activity-filter');
        if (activityFilter) activityFilter.value = '';
        
        const timeFilter = document.getElementById('time-filter');
        if (timeFilter) timeFilter.value = '';
        
        const companyFilter = document.getElementById('company-filter');
        if (companyFilter) companyFilter.value = '';
        
        const userFilter = document.getElementById('user-filter');
        if (userFilter) userFilter.value = '';
        
        this.updateActiveFilters();
        this.filterActivities();
    }
    
    /**
     * Phase 2: Toggle between compact and detailed view
     * Compact view shows smaller icons, less padding, and condensed information
     * Detailed view shows full-size elements with more spacing
     */
    toggleCompactView() {
        this.isCompactView = !this.isCompactView;
        
        const activityFeed = document.getElementById('activity-feed');
        const viewToggle = document.getElementById('view-toggle');
        
        if (activityFeed) {
            // Toggle compact CSS class on activity feed
            if (this.isCompactView) {
                activityFeed.classList.add('compact');
            } else {
                activityFeed.classList.remove('compact');
            }
        }
        
        if (viewToggle) {
            // Update button icon to reflect current view
            const icon = viewToggle.querySelector('i');
            if (icon) {
                if (this.isCompactView) {
                    icon.className = 'fas fa-th-large'; // Detailed view icon when in compact mode
                    viewToggle.title = 'Switch to Detailed View';
                } else {
                    icon.className = 'fas fa-list'; // Compact view icon when in detailed mode
                    viewToggle.title = 'Switch to Compact View';
                }
            }
        }
        
        console.log(`👁️ View toggled to: ${this.isCompactView ? 'compact' : 'detailed'}`);
    }
    
    /**
     * Phase 2: Enhanced refresh with loading states
     * Shows loading spinner on both button and activity feed
     */
    async refreshActivity() {
        console.log('🔄 Refreshing activity feed...');
        
        const refreshBtn = document.getElementById('refresh-activity');
        const activityFeed = document.getElementById('activity-feed');
        const originalContent = refreshBtn?.innerHTML;
        
        try {
            // Show loading state on button
            if (refreshBtn) {
                refreshBtn.disabled = true;
                refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            }
            
            // Show loading state on activity feed
            if (activityFeed) {
                activityFeed.classList.add('loading');
            }
            
            // Reload activity data
            await this.loadRecentActivity();
            
            console.log('✅ Activity feed refreshed successfully');
            
        } catch (error) {
            console.error('❌ Error refreshing activity:', error);
            
            // Show error message in activity feed
            if (activityFeed) {
                activityFeed.innerHTML = `
                    <div class="empty-activity">
                        <i class="fas fa-exclamation-triangle" style="color: #ef4444;"></i>
                        <h3>Error Loading Activities</h3>
                        <p>Failed to load recent activities. Please try again.</p>
                    </div>
                `;
            }
        } finally {
            // Restore button state
            if (refreshBtn && originalContent) {
                refreshBtn.disabled = false;
                refreshBtn.innerHTML = originalContent;
            }
            
            // Remove loading state from activity feed
            if (activityFeed) {
                activityFeed.classList.remove('loading');
            }
        }
    }
    
    /**
     * Update active filters display
     * Complete implementation matching clients/quotes design
     */
    updateActiveFilters() {
        const activeFiltersContainer = document.getElementById('active-filters');
        const clearBtn = document.getElementById('clear-filters-btn');
        
        if (!activeFiltersContainer) return;
        
        let badges = [];
        
        // Search badge
        if (this.searchFilter) {
            badges.push(`
                <span class="status-badge" data-filter="search">
                    <i class="fas fa-search"></i>
                    Search: "${this.searchFilter}"
                    <i class="fas fa-times" onclick="window.adminDashboard.clearFilter('search')"></i>
                </span>
            `);
        }
        
        // Activity type badge
        if (this.activityFilter) {
            const typeLabels = {
                'clients': 'Client Activities',
                'quotes': 'Quote Activities', 
                'comments': 'Comments'
            };
                         badges.push(`
                <span class="status-badge" data-filter="type">
                    <i class="fas fa-tag"></i>
                    ${typeLabels[this.activityFilter]}
                    <i class="fas fa-times" onclick="window.adminDashboard.clearFilter('type')"></i>
                </span>
            `);
        }
        
        // Time period badge
        if (this.timeFilter) {
            const timeLabels = {
                'today': 'Today',
                'week': 'This Week',
                'month': 'This Month'
            };
                         badges.push(`
                <span class="status-badge" data-filter="time">
                    <i class="fas fa-clock"></i>
                    ${timeLabels[this.timeFilter]}
                    <i class="fas fa-times" onclick="window.adminDashboard.clearFilter('time')"></i>
                </span>
            `);
        }
        
        // Company badge
        if (this.companyFilter) {
            // Get company name from filter options
            const companySelect = document.getElementById('company-filter');
            const selectedOption = companySelect?.querySelector(`option[value="${this.companyFilter}"]`);
            const companyName = selectedOption?.textContent || this.companyFilter;
            
                         badges.push(`
                <span class="status-badge" data-filter="company">
                    <i class="fas fa-building"></i>
                    ${companyName}
                    <i class="fas fa-times" onclick="window.adminDashboard.clearFilter('company')"></i>
                </span>
            `);
        }
        
        // User badge
        if (this.userFilter) {
            // Get user name from filter options
            const userSelect = document.getElementById('user-filter');
            const selectedOption = userSelect?.querySelector(`option[value="${this.userFilter}"]`);
            const userName = selectedOption?.textContent || this.userFilter;
            
                         badges.push(`
                <span class="status-badge" data-filter="user">
                    <i class="fas fa-user"></i>
                    ${userName}
                    <i class="fas fa-times" onclick="window.adminDashboard.clearFilter('user')"></i>
                </span>
            `);
        }
        
        activeFiltersContainer.innerHTML = badges.join('');
        
        // Update hasActiveFilters property
        this.hasActiveFilters = badges.length > 0;
        
        // Show/hide clear button
        if (clearBtn) {
            if (this.hasActiveFilters) {
                clearBtn.classList.remove('hidden');
            } else {
                clearBtn.classList.add('hidden');
            }
        }
    }
    
    /**
     * Clear specific filter
     * Complete implementation for all filter types
     */
    clearFilter(filterType) {
        if (filterType === 'search') {
            this.searchFilter = '';
            const input = document.getElementById('activity-search-input');
            if (input) input.value = '';
        } else if (filterType === 'type') {
            this.activityFilter = '';
            const select = document.getElementById('activity-filter');
            if (select) select.value = '';
        } else if (filterType === 'time') {
            this.timeFilter = '';
            const select = document.getElementById('time-filter');
            if (select) select.value = '';
        } else if (filterType === 'company') {
            this.companyFilter = '';
            const select = document.getElementById('company-filter');
            if (select) select.value = '';
        } else if (filterType === 'user') {
            this.userFilter = '';
            const select = document.getElementById('user-filter');
            if (select) select.value = '';
        }
        
        this.updateActiveFilters();
        this.filterActivities();
    }
    
    /**
     * Clear all filters
     * Complete implementation matching clients/quotes design
     */
    clearAllFilters() {
        this.searchFilter = '';
        this.activityFilter = '';
        this.timeFilter = '';
        this.companyFilter = '';
        this.userFilter = '';
        
        const searchInput = document.getElementById('activity-search-input');
        const activitySelect = document.getElementById('activity-filter');
        const timeSelect = document.getElementById('time-filter');
        const companySelect = document.getElementById('company-filter');
        const userSelect = document.getElementById('user-filter');
        
        if (searchInput) searchInput.value = '';
        if (activitySelect) activitySelect.value = '';
        if (timeSelect) timeSelect.value = '';
        if (companySelect) companySelect.value = '';
        if (userSelect) userSelect.value = '';
        
        this.updateActiveFilters();
        this.filterActivities();
    }
    
    /**
     * Get activity icon based on activity type
     * Enhanced icons with better visual representation
     */
    getActivityIcon(type) {
        const iconMap = {
            'new-client': 'fa-user-plus',           // ✅ New client created
            'client-created': 'fa-user-plus',       // ✅ Alternative for client created
            'new-quote': 'fa-file-invoice-dollar',  // 💰 New quote created  
            'quote-created': 'fa-file-invoice-dollar', // 💰 Alternative for quote created
            'quote-sent': 'fa-paper-plane',         // ✅ Quote sent to client
            'quote-viewed': 'fa-eye',               // ✅ Quote viewed by client
            'quote-accepted': 'fa-handshake',       // 🤝 Quote accepted/agreed
            'quote-rejected': 'fa-times-circle',    // ❌ Quote rejected
            'quote-expired': 'fa-hourglass-end',    // ⏳ Quote expired
            'new-comment': 'fa-comment-dots',       // 💬 New comment added
            'comment-added': 'fa-comment-dots'      // 💬 Comment added
        };
        
        return iconMap[type] || 'fa-activity';
    }
    
    showAdminContent() {
        console.log('👀 Showing admin content...');
        
        // Update user info
        if (this.user) {
            document.getElementById('user-role-badge').textContent = this.user.user_type.toUpperCase();
            document.getElementById('user-name').textContent = this.user.name || this.user.email;
        }
        
        // Hide loading, show content
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('admin-content').style.display = 'block';
    }
    
    showAccessDenied() {
        console.log('🚫 Showing access denied...');
        
        document.getElementById('loading-state').style.display = 'none';
        document.getElementById('access-denied').style.display = 'block';
    }
    
    // URL routing methods
    parseURL() {
        const path = window.location.pathname;
        const urlParams = new URLSearchParams(window.location.search);
        
        // Check for company parameter in URL
        const companyParam = urlParams.get('company');
        if (companyParam && companyParam !== 'all') {
            this.selectedCompany = companyParam;
        } else {
            this.selectedCompany = 'all';
        }
        
        console.log('🔗 Parsed URL - Selected company:', this.selectedCompany);
        
        // Update selectedCompanyData if we have companies loaded
        if (this.companies && this.companies.length > 0) {
            if (this.selectedCompany === 'all') {
                this.selectedCompanyData = null;
            } else {
                this.selectedCompanyData = this.companies.find(c => c.id === this.selectedCompany);
            }
        }
    }
    
    updateURL() {
        const baseUrl = '/admin/';
        let newUrl = baseUrl;
        
        if (this.selectedCompany !== 'all') {
            newUrl += `?company=${this.selectedCompany}`;
        }
        
        // Update URL without page reload
        window.history.pushState({ company: this.selectedCompany }, '', newUrl);
        console.log('🔗 Updated URL to:', newUrl);
    }
    
    // Company switching methods
    populateCompanySelector() {
        console.log('🔄 Company selector handled by menu.js - skipping admin.js selector');
        // This method is disabled because menu.js now handles the company selector dropdown
        // The old <select> based company selector has been replaced with a custom dropdown
        return;
    }
    
    async switchCompany(companyId) {
        console.log('🔄 Switching to company:', companyId);
        
        this.selectedCompany = companyId;
        
        if (companyId === 'all') {
            this.selectedCompanyData = null;
        } else {
            this.selectedCompanyData = this.companies.find(c => c.id === companyId);
        }
        
        // Update URL
        this.updateURL();
        
        // Update UI
        this.updateUIForCompanySelection();
        
        // Reload dashboard data for selected company
        await this.updateDashboardForCompany();
    }
    
    updateUIForCompanySelection() {
        const titleElement = document.getElementById('dashboard-title');
        const subtitleElement = document.getElementById('admin-subtitle');
        const breadcrumbNav = document.getElementById('breadcrumb-nav');
        const breadcrumbCurrent = document.getElementById('breadcrumb-current');
        const activityTitle = document.getElementById('activity-section-title');
        
        if (this.selectedCompany === 'all') {
            // Global view
            titleElement.textContent = 'Admin Dashboard';
            subtitleElement.textContent = 'System overview and company management';
            breadcrumbNav.style.display = 'none';
            if (activityTitle) {
                activityTitle.innerHTML = '<i class="fas fa-clock"></i> Recent Activity';
            }
        } else {
            // Company-specific view
            const companyName = this.selectedCompanyData?.name || 'Unknown Company';
            titleElement.textContent = 'Company Dashboard';
            subtitleElement.textContent = `Overview for ${companyName}`;
            breadcrumbCurrent.textContent = companyName;
            breadcrumbNav.style.display = 'flex';
            if (activityTitle) {
                activityTitle.innerHTML = `<i class="fas fa-clock"></i> ${companyName} Activity`;
            }
        }
    }
    
    async updateDashboardForCompany() {
        console.log('📊 Updating dashboard for selected company...');
        
        try {
            // Show loading state
            document.getElementById('loading-state').style.display = 'block';
            document.getElementById('admin-content').style.display = 'none';
            
            if (this.selectedCompany === 'all') {
                // Load global data
                await Promise.all([
                    this.loadGlobalStats(),
                    this.loadRecentActivity()
                ]);
                // Don't reload companies as they're already loaded
                this.renderCompanies();
            } else {
                // Load company-specific data
                await Promise.all([
                    this.loadCompanySpecificStats(),
                    this.loadCompanySpecificActivity()
                ]);
                                 // Companies will be hidden by renderCompanies method
                this.renderCompanies();
            }
            
            // Show admin content
            document.getElementById('loading-state').style.display = 'none';
            document.getElementById('admin-content').style.display = 'block';
            
        } catch (error) {
            console.error('❌ Error updating dashboard:', error);
            // Show error or fallback state
        }
    }
    
    async loadCompanySpecificStats() {
        try {
            console.log('📈 Loading company-specific statistics...');
            
            // For company-specific view, we load stats for just that company
            if (!this.selectedCompanyData) return;
            
            const companyStats = this.selectedCompanyData.stats || { clients: 0, quotes: 0 };
            
            this.stats = {
                companies: 1, // Only showing this company
                clients: companyStats.clients,
                quotes: companyStats.quotes,
                users: 0 // TODO: Add company-specific user count
            };
            
            this.updateStatsDisplay();
            
        } catch (error) {
            console.error('❌ Error loading company-specific stats:', error);
        }
    }
    
    async loadCompanySpecificActivity() {
        try {
            console.log('📱 Loading company-specific activity...');
            
            if (!this.selectedCompanyData) return;
            
            // Load activity data and filter for selected company
            const response = await window.apiClient.get('/api/admin/activity');
            
            this.activities = [];
            
            // Filter and add activities for selected company only (exclude archived clients)
            (response.clients.items || []).forEach(client => {
                if (client.company === this.selectedCompany && !client.archived) {
                    this.activities.push({
                        type: 'new-client',
                        title: `New client "${client.name}" added`,
                        company: client.expand?.company?.name || 'Unknown Company',
                        companyId: client.company,
                        user: 'System',
                        time: client.created,
                        targetId: client.id,
                        targetType: 'client'
                    });
                }
            });
            
            (response.quotes.items || []).forEach(quote => {
                if (quote.company === this.selectedCompany) {
                    const activities = [];
                    
                    activities.push({
                        type: 'new-quote',
                        title: `Quote "${quote.title || quote.quote_number}" created for "${quote.expand?.client?.name}"`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.created_by?.name || 'Unknown User',
                        time: quote.created,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                    
                    if (quote.email_sent && quote.email_sent_at) {
                        activities.push({
                            type: 'quote-sent',
                            title: `Quote "${quote.title || quote.quote_number}" sent to client`,
                            company: quote.expand?.company?.name || 'Unknown Company',
                            companyId: quote.company,
                            user: quote.expand?.created_by?.name || 'Unknown User',
                            time: quote.email_sent_at,
                            value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                            targetId: quote.id,
                            targetType: 'quote'
                        });
                    }
                    
                    if (quote.status === 'accepted') {
                        activities.push({
                            type: 'quote-accepted',
                            title: `Quote "${quote.title || quote.quote_number}" accepted by client`,
                            company: quote.expand?.company?.name || 'Unknown Company',
                            companyId: quote.company,
                            user: quote.expand?.client?.name || 'Client',
                            time: quote.viewed_at || quote.updated,
                            value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                            targetId: quote.id,
                            targetType: 'quote'
                        });
                    }
                    
                    this.activities.push(...activities);
                }
            });
            
            // Add comments for selected company - with proper error handling
            const companyComments = response.comments?.items || [];
            console.log(`💬 Processing ${companyComments.length} company comments`);
            companyComments.forEach(comment => {
                if (comment.expand?.client?.company === this.selectedCompany) {
                    this.activities.push({
                        type: 'new-comment',
                        title: `Comment added to client "${comment.expand?.client?.name}"`,
                        company: comment.expand?.client?.expand?.company?.name || 'Unknown Company',
                        companyId: comment.expand?.client?.company,
                        user: comment.expand?.author?.name || 'Unknown User',
                        time: comment.created,
                        targetId: comment.client,
                        targetType: 'client'
                    });
                }
            });
            
            // Sort activities by time (newest first)
            this.activities.sort((a, b) => new Date(b.time) - new Date(a.time));
            
            // Keep only latest 25 activities for better performance
            this.activities = this.activities.slice(0, 25);
            
            this.renderActivity();
            
        } catch (error) {
            console.error('❌ Error loading company-specific activity:', error);
            console.error('❌ Error details:', {
                message: error.message,
                stack: error.stack,
                apiEndpoint: '/api/admin/activity',
                selectedCompany: this.selectedCompany
            });
            
            // Set empty activities array to prevent further errors
            this.activities = [];
            
            // Show user-friendly error in activity feed
            const container = document.getElementById('activity-feed');
            if (container) {
                container.innerHTML = `
                    <div class="empty-activity">
                        <i class="fas fa-exclamation-triangle" style="color: #ef4444;"></i>
                        <h3>Error Loading Company Activities</h3>
                        <p>Unable to load activities for the selected company.</p>
                        <button class="btn btn-primary" onclick="window.location.reload()">
                            <i class="fas fa-sync-alt"></i> Reload Page
                        </button>
                    </div>
                `;
            }
        }
    }
    
    // Static methods for event handlers
    static viewCompany(companyId) {
        console.log('🏢 Viewing company:', companyId);
        // TODO: Implement company switching in Phase 2
        window.location.href = `/clients/?company=${companyId}`;
    }
    
    static editCompany(companyId) {
        console.log('✏️ Editing company:', companyId);
        // TODO: Implement company editing modal
        alert('Company editing will be implemented in the next phase.');
    }
    
    static viewActivity(targetType, targetId) {
        console.log('👀 Viewing activity:', targetType, targetId);
        
        if (targetType === 'client') {
            window.location.href = `/client-detail/${targetId}/`;
        } else if (targetType === 'quote') {
            window.location.href = `/quote-detail/${targetId}/`;
        }
    }
    
    // Utility methods
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    formatDate(dateString, format = 'full') {
        const date = new Date(dateString);
        
        if (format === 'short') {
            return date.toLocaleDateString('no-NO', { 
                day: '2-digit',
                month: '2-digit'
            });
        }
        
        return date.toLocaleDateString('no-NO', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    }
    
    /**
     * Phase 2: Format time portion of a date
     * Used in activity tooltips to show exact time
     */
    formatTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleTimeString('no-NO', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }
    
    formatTimeAgo(dateString) {
        const date = new Date(dateString);
        const now = new Date();
        const diffMs = now - date;
        const diffMins = Math.floor(diffMs / (1000 * 60));
        const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
        const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
        
        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins} min ago`;
        if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? '' : 's'} ago`;
        if (diffDays < 7) return `${diffDays} day${diffDays === 1 ? '' : 's'} ago`;
        
        return this.formatDate(dateString);
    }
}

// Initialize admin dashboard when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.adminDashboard = new AdminDashboard();
}); 