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
        this.activityFilter = 'all';
        
        this.init();
    }
    
    async init() {
        console.log('🔧 Initializing Admin Dashboard...');
        
        try {
            // Check authentication and role
            await this.checkAccess();
            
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
        
        // Activity filter
        const activityFilter = document.getElementById('activity-filter');
        if (activityFilter) {
            activityFilter.addEventListener('change', (e) => {
                this.activityFilter = e.target.value;
                this.filterActivities();
            });
        }
        
        // Refresh activity button
        const refreshActivity = document.getElementById('refresh-activity');
        if (refreshActivity) {
            refreshActivity.addEventListener('click', () => this.refreshActivity());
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
            // Load data in parallel
            await Promise.all([
                this.loadGlobalStats(),
                this.loadCompanies(),
                this.loadRecentActivity()
            ]);
            
            console.log('✅ Dashboard data loaded successfully');
            
        } catch (error) {
            console.error('❌ Error loading dashboard data:', error);
            throw error;
        }
    }
    
    async loadGlobalStats() {
        try {
            console.log('📈 Loading global statistics...');
            
            // Use admin-specific endpoint to get ALL data
            const response = await window.apiClient.get('/api/admin/stats');
            
            this.stats = {
                companies: response.companies || 0,
                clients: response.clients || 0,
                quotes: response.quotes || 0,
                users: response.users || 0
            };
            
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
            const response = await window.apiClient.get('/api/admin/companies');
            this.companies = response.items || [];
            
            // Load additional stats for each company
            await this.loadCompanyStats();
            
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
    
    async loadRecentActivity() {
        try {
            console.log('📱 Loading recent activity...');
            
            // Use admin-specific endpoint to get ALL activity data
            const response = await window.apiClient.get('/api/admin/activity');
            
            // Combine and format activities
            this.activities = [];
            
            // Add new clients
            (response.clients.items || []).forEach(client => {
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
            
            // Add quotes
            (response.quotes.items || []).forEach(quote => {
                const activities = [];
                
                // Quote created
                activities.push({
                    type: 'new-quote',
                    title: `Quote ${quote.quote_number} created for "${quote.expand?.client?.name}"`,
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
                        title: `Quote ${quote.quote_number} sent to client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.created_by?.name || 'Unknown User',
                        time: quote.email_sent_at,
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                // Quote accepted (if accepted)
                if (quote.status === 'accepted') {
                    activities.push({
                        type: 'quote-accepted',
                        title: `Quote ${quote.quote_number} accepted by client`,
                        company: quote.expand?.company?.name || 'Unknown Company',
                        companyId: quote.company,
                        user: quote.expand?.client?.name || 'Client',
                        time: quote.viewed_at || quote.updated, // Use viewed_at if available
                        value: quote.total_inc_vat ? `${quote.total_inc_vat} ${quote.currency || 'NOK'}` : null,
                        targetId: quote.id,
                        targetType: 'quote'
                    });
                }
                
                this.activities.push(...activities);
            });
            
            // Add comments
            (response.comments.items || []).forEach(comment => {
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
            });
            
            // Sort activities by time (newest first)
            this.activities.sort((a, b) => new Date(b.time) - new Date(a.time));
            
            // Keep only latest 50 activities
            this.activities = this.activities.slice(0, 50);
            
            this.renderActivity();
            
        } catch (error) {
            console.error('❌ Error loading recent activity:', error);
            this.activities = [];
            this.renderActivity();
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
        
        const emptyState = document.getElementById('empty-companies');
        const tableContainer = document.getElementById('companies-table-container');
        const tableBody = document.getElementById('companies-table-body');
        
        if (!emptyState || !tableContainer || !tableBody) return;
        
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
                        ${activity.value ? `<span class="activity-value">${this.escapeHtml(activity.value)}</span>` : ''}
                    </div>
                    <div class="activity-time">${this.formatTimeAgo(activity.time)}</div>
                </div>
            </div>
        `).join('');
    }
    
    getFilteredActivities() {
        if (this.activityFilter === 'all') {
            return this.activities;
        }
        
        const filterMap = {
            'clients': ['new-client'],
            'quotes': ['new-quote', 'quote-sent', 'quote-accepted'],
            'comments': ['new-comment']
        };
        
        const allowedTypes = filterMap[this.activityFilter] || [];
        return this.activities.filter(activity => allowedTypes.includes(activity.type));
    }
    
    filterActivities() {
        this.renderActivity();
    }
    
    async refreshActivity() {
        console.log('🔄 Refreshing activity feed...');
        
        const refreshBtn = document.getElementById('refresh-activity');
        const originalContent = refreshBtn?.innerHTML;
        
        try {
            // Show loading state
            if (refreshBtn) {
                refreshBtn.disabled = true;
                refreshBtn.innerHTML = '<i class="fas fa-spinner fa-spin"></i>';
            }
            
            // Reload activity data
            await this.loadRecentActivity();
            
            console.log('✅ Activity feed refreshed successfully');
            
        } catch (error) {
            console.error('❌ Error refreshing activity:', error);
        } finally {
            // Restore button
            if (refreshBtn && originalContent) {
                refreshBtn.disabled = false;
                refreshBtn.innerHTML = originalContent;
            }
        }
    }
    
    getActivityIcon(type) {
        const iconMap = {
            'new-client': 'fa-user-plus',
            'new-quote': 'fa-file-invoice',
            'quote-sent': 'fa-paper-plane',
            'quote-accepted': 'fa-check-circle',
            'new-comment': 'fa-comment'
        };
        
        return iconMap[type] || 'fa-circle';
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