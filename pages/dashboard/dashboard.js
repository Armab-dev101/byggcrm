/**
 * Dashboard Page JavaScript
 */

class DashboardPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('main-content');
        this.errorMessage = document.getElementById('error-message');
        
        this.stats = {
            totalClients: 0,
            activeQuotes: 0,
            completedProjects: 0
        };
        
        this.recentActivity = [];
        this.activityFilter = 'all';
        this.revenueChart = null;
        
        // Legend state for revenue graph
        this.legendState = {
            draft: true,
            sent: true,
            accepted: true
        };
        
        // Currency cache
        this.currencyCache = null;
        this.currencyCachePromise = null;
        
        this.init();
    }
    
    async init() {
        try {
            this.showLoading();
            
            // Load user info
            await this.loadUserInfo();
            
            // Load data in parallel
            await Promise.all([
                this.fetchStats(),
                this.fetchRecentActivity(),
                this.fetchAndRenderGraph()
            ]);
            
            // Initialize UI
            this.initializeEventListeners();
            this.renderActivityList();
            
            this.showContent();
        } catch (error) {
            console.error('Dashboard initialization failed:', error);
            this.showError(error.message || 'Failed to load dashboard');
        }
    }
    
    async loadUserInfo() {
        const user = window.authManager.getUser();
        if (user) {
            document.getElementById('user-name').textContent = user.name || user.email;
        }
    }
    
    async fetchStats() {
        try {
            // Fetch clients count
            const clients = await window.apiClient.getRecords('clients', {
                filter: 'archived != true',
                perPage: 1,
                page: 1
            });
            this.stats.totalClients = clients.totalItems || 0;
            
            // Fetch quotes
            const quotes = await window.apiClient.getRecords('quotes', {
                perPage: 500
            });
            
            const quoteItems = quotes.items || [];
            this.stats.activeQuotes = quoteItems.filter(q => 
                q.status?.toLowerCase() === 'draft' || 
                q.status?.toLowerCase() === 'sent'
            ).length;
            
            this.stats.completedProjects = quoteItems.filter(q => 
                q.status?.toLowerCase() === 'accepted'
            ).length;
            
            // Update UI
            this.updateStats();
        } catch (error) {
            console.error('Failed to fetch stats:', error);
        }
    }
    
    updateStats() {
        document.getElementById('stat-clients').textContent = this.stats.totalClients;
        document.getElementById('stat-quotes').textContent = this.stats.activeQuotes;
        document.getElementById('stat-completed').textContent = this.stats.completedProjects;
    }
    
    async fetchRecentActivity() {
        try {
            // Fetch recent clients
            const clients = await window.apiClient.getRecords('clients', {
                sort: '-updated',
                perPage: 10,
                filter: 'archived != true'
            });
            
            // Fetch recent quotes
            const quotes = await window.apiClient.getRecords('quotes', {
                sort: '-updated',
                perPage: 20,
                expand: 'client'
            });
            
            // Combine and format activities
            this.recentActivity = this.formatActivities(clients.items || [], quotes.items || []);
        } catch (error) {
            console.error('Failed to fetch recent activity:', error);
        }
    }
    
    formatActivities(clients, quotes) {
        const activities = [];
        
        // Add client activities
        clients.forEach(client => {
            activities.push({
                id: `client_${client.id}`,
                type: 'client',
                icon: 'fa-user-plus',
                title: `Client: ${client.name}`,
                time: Utils.getTimeAgo(client.created),
                timestamp: client.created,
                recordId: client.id
            });
        });
        
        // Add quote activities
        quotes.forEach(quote => {
            const clientName = quote.expand?.client?.name || 'Unknown Client';
            let icon = 'fa-file-invoice';
            let title = `Quote: ${quote.title || quote.name || `#${quote.id}`}`;
            
            if (quote.status?.toLowerCase() === 'sent') {
                icon = 'fa-paper-plane';
                title = `Quote sent: ${quote.title || quote.name}`;
            } else if (quote.status?.toLowerCase() === 'accepted') {
                icon = 'fa-check-circle';
                title = `Quote accepted: ${quote.title || quote.name}`;
            }
            
            activities.push({
                id: `quote_${quote.id}`,
                type: 'quote',
                icon: icon,
                title: title,
                subtitle: clientName,
                time: Utils.getTimeAgo(quote.updated || quote.created),
                timestamp: quote.updated || quote.created,
                recordId: quote.id,
                status: quote.status
            });
        });
        
        // Sort by timestamp
        activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        return activities.slice(0, 10);
    }
    
    async fetchRevenueData() {
        try {
            const currentYear = new Date().getFullYear();
            document.getElementById('current-year').textContent = currentYear;
            
            // Fetch quotes for current year
            const quotes = await window.apiClient.getRecords('quotes', {
                filter: `created >= "${currentYear}-01-01" && created <= "${currentYear}-12-31"`,
                perPage: 500
            });
            
            // Process revenue data
            const monthlyData = this.processRevenueData(quotes.items || []);
            this.createRevenueChart(monthlyData);
        } catch (error) {
            console.error('Failed to fetch revenue data:', error);
        }
    }
    
    processRevenueData(quotes) {
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthlyRevenue = {
            draft: new Array(12).fill(0),
            sent: new Array(12).fill(0),
            accepted: new Array(12).fill(0)
        };
        
        quotes.forEach(quote => {
            const date = new Date(quote.created);
            const monthIndex = date.getMonth();
            const amount = quote.total_inc_vat || quote.total_amount || quote.total || 0;
            const status = (quote.status || 'draft').toLowerCase();
            
            if (monthlyRevenue[status]) {
                monthlyRevenue[status][monthIndex] += amount;
            } else {
                monthlyRevenue.draft[monthIndex] += amount;
            }
        });
        
        return { months, monthlyRevenue };
    }
    
    createRevenueChart({ months, monthlyRevenue }) {
        const ctx = document.getElementById('revenue-chart').getContext('2d');
        
        this.revenueChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: months,
                datasets: [
                    {
                        label: 'Accepted',
                        data: monthlyRevenue.accepted,
                        backgroundColor: '#4CAF50',
                        borderRadius: 4
                    },
                    {
                        label: 'Sent',
                        data: monthlyRevenue.sent,
                        backgroundColor: '#2196F3',
                        borderRadius: 4
                    },
                    {
                        label: 'Draft',
                        data: monthlyRevenue.draft,
                        backgroundColor: '#741C47',
                        borderRadius: 4
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                    x: {
                        stacked: true,
                        grid: {
                            display: false
                        },
                        ticks: {
                            color: '#989898'
                        }
                    },
                    y: {
                        stacked: true,
                        grid: {
                            color: '#2C2C2C'
                        },
                        ticks: {
                            color: '#989898',
                            callback: function(value) {
                                return Utils.formatCurrency(value);
                            }
                        }
                    }
                },
                plugins: {
                    legend: {
                        position: 'top',
                        labels: {
                            color: '#FFFFFF',
                            usePointStyle: true,
                            padding: 20
                        }
                    },
                    tooltip: {
                        callbacks: {
                            label: function(context) {
                                return context.dataset.label + ': ' + Utils.formatCurrency(context.parsed.y);
                            }
                        }
                    }
                }
            }
        });
    }
    
    initializeEventListeners() {
        // Activity filter buttons
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.activityFilter = e.target.dataset.filter;
                this.renderActivityList();
            });
        });
    }
    
    renderActivityList() {
        const activityList = document.getElementById('activity-list');
        const filteredActivities = this.filterActivities();
        
        if (filteredActivities.length === 0) {
            activityList.innerHTML = `
                <div class="empty-state">
                    <i class="fas fa-clock"></i>
                    <p class="fs-0-9 text-gray">No recent activity</p>
                </div>
            `;
            return;
        }
        
        activityList.innerHTML = filteredActivities.map(activity => `
            <div class="activity-item" onclick="window.dashboardPage.navigateToActivity('${activity.type}', '${activity.recordId}')">
                <div class="activity-icon ${activity.type}">
                    <i class="fas ${activity.icon}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">${activity.title}</div>
                    ${activity.subtitle ? `<div class="text-gray fs-0-8">${activity.subtitle}</div>` : ''}
                </div>
                <div class="activity-time">${activity.time}</div>
            </div>
        `).join('');
    }
    
    filterActivities() {
        if (this.activityFilter === 'all') {
            return this.recentActivity;
        }
        
        return this.recentActivity.filter(activity => {
            if (this.activityFilter === 'clients' && activity.type === 'client') return true;
            if (this.activityFilter === 'quotes' && activity.type === 'quote') return true;
            return false;
        });
    }
    
    navigateToActivity(type, recordId) {
        if (type === 'client') {
            window.location.href = `../client-detail/client-detail.html?id=${recordId}`;
        } else if (type === 'quote') {
            window.location.href = `../quote-detail/quote-detail.html?id=${recordId}`;
        }
    }
    
    // Revenue Graph Methods
    async getUserCurrency() {
        // If we already have a cached value, return it
        if (this.currencyCache) {
            return this.currencyCache;
        }
        
        // If there's already a pending request, wait for it
        if (this.currencyCachePromise) {
            try {
                this.currencyCache = await this.currencyCachePromise;
                return this.currencyCache;
            } catch (error) {
                // If the pending request failed, try again
                this.currencyCachePromise = null;
            }
        }
        
        // Make a new request and cache the promise
        this.currencyCachePromise = this.fetchUserCurrency();
        
        try {
            this.currencyCache = await this.currencyCachePromise;
            return this.currencyCache;
        } catch (error) {
            console.error('Failed to get user currency:', error);
            this.currencyCache = 'NOK'; // Fallback
            return this.currencyCache;
        } finally {
            this.currencyCachePromise = null;
        }
    }
    
    async fetchUserCurrency() {
        try {
            if (window.currencyManager) {
                return await window.currencyManager.getUserCurrency();
            }
            return 'NOK'; // Fallback
        } catch (error) {
            console.error('Currency fetch error:', error);
            return 'NOK';
        }
    }
    
    formatCurrency(value, currency = 'NOK') {
        const symbol = currency === 'NOK' ? 'kr' : currency;
        const rounded = Math.round(value);
        return `${rounded.toLocaleString('nb-NO')} ${symbol}`;
    }
    
    toggleLegend(status) {
        this.legendState[status] = !this.legendState[status];
        this.updateLegendButton(status);
        this.fetchAndRenderGraph();
    }
    
    updateLegendButton(status) {
        const button = document.getElementById(`legend-${status}`);
        if (button) {
            button.style.opacity = this.legendState[status] ? '1' : '0.6';
        }
    }
    
    async fetchAndRenderGraph() {
        try {
            const apiClient = window.apiClient;
            if (!apiClient) {
                console.error("API client not available");
                return;
            }
            
            const currentYear = new Date().getFullYear();
            
            // Fetch quotes data
            const quotes = await apiClient.request('/api/quotes', {
                method: 'GET'
            });
            
            // Filter quotes for current year
            const currentYearQuotes = quotes.filter(q => {
                const date = new Date(q.quote_date || q.created);
                return date.getFullYear() === currentYear;
            });
            
            // Sum per month and status
            const monthlyDraft = new Array(12).fill(0);
            const monthlySent = new Array(12).fill(0);
            const monthlyAccepted = new Array(12).fill(0);
            
            currentYearQuotes.forEach(q => {
                const date = new Date(q.quote_date || q.created);
                const month = date.getMonth();
                const amount = q.total_inc_vat || q.total_amount || q.total || 0;
                const status = (q.status || '').toLowerCase();
                
                if (status === 'sent') {
                    monthlySent[month] += amount;
                } else if (status === 'accepted') {
                    monthlyAccepted[month] += amount;
                } else {
                    // Everything else counts as draft
                    monthlyDraft[month] += amount;
                }
            });
            
            // Find max for scaling (sum of all for each month)
            const maxVal = Math.max(...monthlyDraft.map((v,i)=>v+monthlySent[i]+monthlyAccepted[i]), 1);
            
            // Get user currency
            const userCurrency = await this.getUserCurrency();
            
            // Render the graph
            const graph = document.getElementById('revenue-graph');
            if (!graph) return;
            
            let html = '<div class="graph-main-content" style="position: relative; width: 100%;">';
            html += '<div class="graph-y-axis" style="position: absolute; left: 0; top: 0; height: 240px; display: flex; flex-direction: column; justify-content: space-between; font-size: 0.85rem; color: var(--text-gray); font-weight: 500; z-index: 3; width: 80px;">';
            html += `<div class="graph-y-label" style="padding: 4px 0;">${this.formatCurrency(maxVal, userCurrency)}</div>`;
            html += `<div class="graph-y-label" style="padding: 4px 0;">${this.formatCurrency(maxVal*0.75, userCurrency)}</div>`;
            html += `<div class="graph-y-label" style="padding: 4px 0;">${this.formatCurrency(maxVal*0.5, userCurrency)}</div>`;
            html += `<div class="graph-y-label" style="padding: 4px 0;">${this.formatCurrency(maxVal*0.25, userCurrency)}</div>`;
            html += `<div class="graph-y-label" style="padding: 4px 0;">${this.formatCurrency(0, userCurrency)}</div>`;
            html += '</div>';
            
            html += '<div class="graph-bars-container" style="display: flex; align-items: flex-end; justify-content: center; height: 280px; gap: 20px; margin-bottom: 24px; position: relative; margin-left: 80px;">';
            
            // Add grid lines
            html += '<div class="graph-grid-lines" style="position: absolute; top: 0; left: 0; right: 0; height: 240px; pointer-events: none; z-index: 1;">';
            html += '<div class="grid-line" style="position: absolute; left: 0; right: 0; height: 1px; background: var(--border-dark); opacity: 0.4; top: 0;"></div>';
            html += '<div class="grid-line" style="position: absolute; left: 0; right: 0; height: 1px; background: var(--border-dark); opacity: 0.4; top: 25%;"></div>';
            html += '<div class="grid-line" style="position: absolute; left: 0; right: 0; height: 1px; background: var(--border-dark); opacity: 0.4; top: 50%;"></div>';
            html += '<div class="grid-line" style="position: absolute; left: 0; right: 0; height: 1px; background: var(--border-dark); opacity: 0.4; top: 75%;"></div>';
            html += '<div class="grid-line" style="position: absolute; left: 0; right: 0; height: 1px; background: var(--border-dark); opacity: 0.4; top: 100%;"></div>';
            html += '</div>';
            
            const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
            
            for (let i = 0; i < 12; i++) {
                const draftHeight = this.legendState.draft ? Math.round((monthlyDraft[i] / maxVal) * 240) : 0;
                const sentHeight = this.legendState.sent ? Math.round((monthlySent[i] / maxVal) * 240) : 0;
                const acceptedHeight = this.legendState.accepted ? Math.round((monthlyAccepted[i] / maxVal) * 240) : 0;
                
                html += '<div class="graph-bar-group" style="flex: 1; display: flex; flex-direction: column; align-items: center; max-width: 60px; position: relative; z-index: 2;">';
                html += '<div class="graph-bars" style="display: flex; flex-direction: column-reverse; height: 240px; width: 48px; position: relative;">';
                
                // Find topmost visible part (draft on top, sent in middle, accepted at bottom)
                let top = null;
                if (draftHeight > 0) top = 'draft';
                else if (sentHeight > 0) top = 'sent';
                else if (acceptedHeight > 0) top = 'accepted';
                
                // Accepted at bottom
                if (acceptedHeight > 0) {
                    const borderRadius = top === 'accepted' ? '6px 6px 0 0' : '0';
                    html += `<div class="graph-bar-segment accepted" title="Accepted: ${this.formatCurrency(monthlyAccepted[i], userCurrency)}" style="height:${acceptedHeight}px; border-radius:${borderRadius}; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; color: #fff; font-weight: 600; cursor: pointer; transition: all 0.3s ease; position: relative; text-shadow: 0 1px 2px rgba(0,0,0,0.3); background: #4CAF50; box-shadow: 0 2px 8px rgba(76,175,80,0.4);">`;
                    if (acceptedHeight > 32) html += this.formatCurrency(monthlyAccepted[i], userCurrency);
                    html += '</div>';
                }
                
                // Sent in middle
                if (sentHeight > 0) {
                    const borderRadius = top === 'sent' ? '6px 6px 0 0' : '0';
                    html += `<div class="graph-bar-segment sent" title="Sent: ${this.formatCurrency(monthlySent[i], userCurrency)}" style="height:${sentHeight}px; border-radius:${borderRadius}; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; color: #fff; font-weight: 600; cursor: pointer; transition: all 0.3s ease; position: relative; text-shadow: 0 1px 2px rgba(0,0,0,0.3); background: #2196F3; box-shadow: 0 2px 8px rgba(33,150,243,0.4);">`;
                    if (sentHeight > 32) html += this.formatCurrency(monthlySent[i], userCurrency);
                    html += '</div>';
                }
                
                // Draft on top
                if (draftHeight > 0) {
                    const borderRadius = top === 'draft' ? '6px 6px 0 0' : '0';
                    html += `<div class="graph-bar-segment draft" title="Draft: ${this.formatCurrency(monthlyDraft[i], userCurrency)}" style="height:${draftHeight}px; border-radius:${borderRadius}; display: flex; align-items: center; justify-content: center; font-size: 0.8rem; color: #fff; font-weight: 600; cursor: pointer; transition: all 0.3s ease; position: relative; text-shadow: 0 1px 2px rgba(0,0,0,0.3); background: var(--dark-purple); box-shadow: 0 2px 8px rgba(116,28,71,0.4);">`;
                    if (draftHeight > 32) html += this.formatCurrency(monthlyDraft[i], userCurrency);
                    html += '</div>';
                }
                
                html += '</div>';
                html += `<div class="graph-month-label" style="margin-top: 16px; font-size: 0.9rem; color: var(--text-gray); font-weight: 500; text-align: center;">${months[i]}</div>`;
                html += '</div>';
            }
            
            html += '</div>';
            html += '</div>';
            
            graph.innerHTML = html;
            
            // Update statistics based on active legend states
            const totalDraft = this.legendState.draft ? monthlyDraft.reduce((a, b) => a + b, 0) : 0;
            const totalSent = this.legendState.sent ? monthlySent.reduce((a, b) => a + b, 0) : 0;
            const totalAccepted = this.legendState.accepted ? monthlyAccepted.reduce((a, b) => a + b, 0) : 0;
            
            const statAccepted = document.getElementById('stat-accepted');
            const statSent = document.getElementById('stat-sent');
            const statDraft = document.getElementById('stat-draft');
            
            if (statAccepted) statAccepted.textContent = this.formatCurrency(totalAccepted, userCurrency);
            if (statSent) statSent.textContent = this.formatCurrency(totalSent, userCurrency);
            if (statDraft) statDraft.textContent = this.formatCurrency(totalDraft, userCurrency);
            
        } catch (error) {
            console.error("Failed to render graph:", error);
        }
    }
    
    showLoading() {
        this.loadingState.style.display = 'flex';
        this.errorState.style.display = 'none';
        this.mainContent.style.display = 'none';
    }
    
    showError(message) {
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'block';
        this.mainContent.style.display = 'none';
        this.errorMessage.textContent = message;
    }
    
    showContent() {
        this.loadingState.style.display = 'none';
        this.errorState.style.display = 'none';
        this.mainContent.style.display = 'block';
    }
    
    async retryDataLoad() {
        await this.init();
    }
}

// Initialize dashboard on page load
document.addEventListener('DOMContentLoaded', () => {
    window.dashboardPage = new DashboardPage();
});

// Global function for legend toggle (called from HTML onclick)
function toggleLegend(status) {
    if (window.dashboardPage) {
        window.dashboardPage.toggleLegend(status);
    }
} 