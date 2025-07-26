/**
 * Dashboard Page JavaScript
 */

class DashboardPage {
    constructor() {
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.mainContent = document.getElementById('main-content');
        this.errorMessage = document.getElementById('error-message');
        
        this.pipelineStats = {
            leads: { count: 0, conversion: 0, trend: 0, topSource: '' },
            inspections: { count: 0, conversion: 0, avgDays: 0, pending: 0 },
            quotes: { count: 0, conversion: 0, totalValue: 0, pending: 0 },
            signed: { count: 0, overall: 0, revenue: 0, avgDeal: 0 }
        };
        
        this.dateRange = {
            from: null,
            to: null,
            period: '30d'
        };
        
        this.recentActivity = [];
        this.searchFilter = '';
        this.activityFilter = '';
        this.timeFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        this.hasActiveFilters = false;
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
            // Load user info
            await this.loadUserInfo();
            
            // Initialize date range
            this.initializeDateRange();
            
            // Load data in parallel (silently in background)
            await Promise.all([
                this.fetchPipelineStats(),
                this.fetchRecentActivity(),
                this.fetchAndRenderGraph()
            ]);
            
            // Initialize UI
            this.initializeEventListeners();
            this.initializePipelineEventListeners();
            this.renderActivityList();
            this.updatePipelineDisplay();
            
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
    
    async fetchPipelineStats() {
        try {
            const { from, to } = this.getDateRangeForPeriod(this.dateRange.period);
            
            // Fetch clients data
            const clients = await window.apiClient.getRecords('clients', {
                filter: 'archived != true',
                perPage: 500,
                sort: '-created'
            });
            
            // Fetch quotes data (will filter archived in JavaScript)
            const quotes = await window.apiClient.getRecords('quotes', {
                perPage: 500,
                sort: '-created',
                expand: 'client'
            });
            
            const clientItems = clients.items || [];
            const allQuotes = quotes.items || [];
            
            // Debug: Log all archived values to understand the data
            console.log(`🔍 All quotes archived values:`, allQuotes.map(q => ({
                id: q.id,
                title: q.title,
                archived: q.archived,
                archivedType: typeof q.archived,
                status: q.status
            })));
            
            // Filter out archived quotes - be very explicit about what we consider "not archived"
            const quoteItems = allQuotes.filter(q => {
                const isArchived = q.archived === true || 
                                 q.archived === 'true' || 
                                 q.archived === 1 || 
                                 q.archived === '1';
                return !isArchived;
            });
            
            console.log(`📊 Pipeline data loaded: ${clientItems.length} clients, ${allQuotes.length} total quotes, ${quoteItems.length} active quotes`);
            console.log(`📊 Archived quotes filtered out: ${allQuotes.length - quoteItems.length}`);
            
            // Calculate pipeline statistics
            this.calculatePipelineMetrics(clientItems, quoteItems, from, to);
            
        } catch (error) {
            console.error('Failed to fetch pipeline stats:', error);
        }
    }
    
    calculatePipelineMetrics(clients, quotes, fromDate, toDate) {
        // Filter data by date range and exclude archived items
        const periodClients = clients.filter(c => {
            const createdDate = new Date(c.created);
            return createdDate >= fromDate && 
                   createdDate <= toDate && 
                   c.archived !== true;
        });
        
        const periodQuotes = quotes.filter(q => {
            const createdDate = new Date(q.created);
            const isInDateRange = createdDate >= fromDate && createdDate <= toDate;
            
            // Be very explicit about what we consider "archived"
            const isArchived = q.archived === true || 
                             q.archived === 'true' || 
                             q.archived === 1 || 
                             q.archived === '1';
            const isNotArchived = !isArchived;
            
            return isInDateRange && isNotArchived;
        });
        
        // LEADS calculations
        const leadsCount = periodClients.length;
        const leadSources = this.groupByLeadSource(periodClients);
        const topSource = this.getTopLeadSource(leadSources);
        const previousPeriodLeads = this.getPreviousPeriodCount(clients, fromDate, toDate);
        const leadsTrend = this.calculateTrend(leadsCount, previousPeriodLeads);
        
        // INSPECTIONS calculations  
        const inspectionsBookedCount = periodClients.filter(c => c.status === 'inspection_booked').length;
        const inspectionsRequestedCount = periodClients.filter(c => c.status === 'inspection_requested').length;
        const totalInspectionsCount = inspectionsBookedCount + inspectionsRequestedCount; // For conversion calculation
        
        const inspectionsConversion = leadsCount > 0 ? Math.round((totalInspectionsCount / leadsCount) * 100) : 0;
        const inspectionsPending = inspectionsRequestedCount; // Requested = pending booking
        const avgInspectionDays = this.calculateAvgInspectionDays(periodClients);
        
        // QUOTES calculations - count sent + accepted quotes (both represent "sent" quotes)
        const allQuotesCount = periodQuotes.length; // For inspections → quotes conversion
        const sentQuotesCount = periodQuotes.filter(q => q.status === 'sent').length; // Only currently sent
        const signedCount = periodQuotes.filter(q => q.status === 'accepted').length; // Signed quotes
        const totalSentQuotes = sentQuotesCount + signedCount; // All quotes that have been sent (sent + accepted)
        const draftQuotes = periodQuotes.filter(q => q.status === 'draft').length; // Drafts awaiting to be sent
        
        const inspectionsToQuotesConversion = totalInspectionsCount > 0 ? Math.round((allQuotesCount / totalInspectionsCount) * 100) : 0;
        const pendingQuotesValue = this.calculateTotalValue(periodQuotes.filter(q => q.status === 'sent'));
        
        // SIGNED calculations
        const quotesToSignedConversion = totalSentQuotes > 0 ? Math.round((signedCount / totalSentQuotes) * 100) : 0;
        const overallConversion = leadsCount > 0 ? Math.round((signedCount / leadsCount) * 100) : 0;
        const signedRevenue = this.calculateTotalValue(periodQuotes.filter(q => q.status === 'accepted'));
        const avgDealSize = signedCount > 0 ? Math.round(signedRevenue / signedCount) : 0;
        
        console.log(`📋 QUOTES in period (should be all non-archived):`, periodQuotes.map(q => ({
            id: q.id,
            title: q.title,
            status: q.status,
            archived: q.archived,
            archivedType: typeof q.archived,
            created: q.created
        })));
        
        console.log(`🏠 INSPECTIONS calculation:`, {
            totalClients: leadsCount,
            inspectionsRequested: inspectionsRequestedCount,
            inspectionsBooked: inspectionsBookedCount,
            totalInspections: totalInspectionsCount,
            conversions: {
                leadsToInspections: inspectionsConversion + '%',
                inspectionsToQuotes: inspectionsToQuotesConversion + '%'
            }
        });
        
        console.log(`📋 QUOTES calculation:`, {
            totalQuotesInPeriod: periodQuotes.length,
            draftQuotes: draftQuotes,
            sentQuotesCount: sentQuotesCount,
            signedCount: signedCount,
            totalSentQuotes: totalSentQuotes,
            quotesWithArchivedTrue: periodQuotes.filter(q => q.archived === true).length,
            quotesWithArchivedFalse: periodQuotes.filter(q => q.archived === false).length,
            quotesWithoutArchived: periodQuotes.filter(q => q.archived === undefined || q.archived === null).length,
            statusBreakdown: {
                draft: draftQuotes,
                sent: sentQuotesCount,
                accepted: signedCount,
                rejected: periodQuotes.filter(q => q.status === 'rejected').length
            },
            conversions: {
                inspectionsToAllQuotes: inspectionsToQuotesConversion + '%',
                sentQuotesToSigned: quotesToSignedConversion + '%'
            }
        });
        
        // Update stats object
        this.pipelineStats = {
            leads: { 
                count: leadsCount, 
                conversion: inspectionsConversion, 
                trend: leadsTrend, 
                topSource: topSource 
            },
            inspections: { 
                count: inspectionsBookedCount, // Only actually booked inspections
                conversion: inspectionsToQuotesConversion, 
                avgDays: avgInspectionDays, 
                pending: inspectionsPending // Requested inspections awaiting booking
            },
            quotes: { 
                count: totalSentQuotes, // All quotes that have been sent (sent + accepted)
                conversion: quotesToSignedConversion, 
                totalValue: pendingQuotesValue, 
                pending: draftQuotes // Drafts awaiting to be sent
            },
            signed: { 
                count: signedCount, 
                overall: overallConversion, 
                revenue: signedRevenue, 
                avgDeal: avgDealSize 
            }
        };
        
        console.log('✅ Pipeline stats calculated and set:', this.pipelineStats);
    }
    
    groupByLeadSource(clients) {
        const sources = {};
        clients.forEach(client => {
            const source = client.lead_source || 'unknown';
            sources[source] = (sources[source] || 0) + 1;
        });
        return sources;
    }
    
    getTopLeadSource(sources) {
        const entries = Object.entries(sources);
        if (entries.length === 0) return '--';
        
        const [topSource, count] = entries.reduce((max, [source, count]) => 
            count > max[1] ? [source, count] : max
        );
        
        const sourceLabels = {
            'website': 'Website',
            'facebook': 'Facebook', 
            'google_ads': 'Google Ads',
            'referral': 'Referral',
            'word_of_mouth': 'Word of Mouth',
            'cold_call': 'Cold Call',
            'other': 'Other'
        };
        
        return `${sourceLabels[topSource] || topSource} (${count})`;
    }
    
    getPreviousPeriodCount(clients, fromDate, toDate) {
        const periodLength = toDate.getTime() - fromDate.getTime();
        const previousFrom = new Date(fromDate.getTime() - periodLength);
        const previousTo = new Date(toDate.getTime() - periodLength);
        
        return clients.filter(c => {
            const createdDate = new Date(c.created);
            return createdDate >= previousFrom && 
                   createdDate < previousTo && 
                   c.archived !== true;
        }).length;
    }
    
    calculateTrend(current, previous) {
        if (previous === 0) return current > 0 ? 100 : 0;
        return Math.round(((current - previous) / previous) * 100);
    }
    
    calculateAvgInspectionDays(clients) {
        const inspectionClients = clients.filter(c => 
            ['inspection_requested', 'inspection_booked'].includes(c.status) &&
            c.archived !== true
        );
        
        if (inspectionClients.length === 0) return 0;
        
        const totalDays = inspectionClients.reduce((sum, client) => {
            const created = new Date(client.created);
            const updated = new Date(client.updated);
            const days = Math.ceil((updated - created) / (1000 * 60 * 60 * 24));
            return sum + days;
        }, 0);
        
        return Math.round(totalDays / inspectionClients.length * 10) / 10; // One decimal
    }
    
    calculateTotalValue(quotes) {
        return quotes.reduce((sum, quote) => sum + (quote.total_inc_vat || 0), 0);
    }
    
    initializeDateRange() {
        const now = new Date();
        const thirtyDaysAgo = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
        
        this.dateRange.from = thirtyDaysAgo;
        this.dateRange.to = now;
        this.dateRange.period = '30d';
    }
    
    getDateRangeForPeriod(period) {
        const now = new Date();
        let from;
        
        switch (period) {
            case '7d':
                from = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));
                break;
            case '3m':
                from = new Date(now.getTime() - (90 * 24 * 60 * 60 * 1000));
                break;
            case 'custom':
                return { from: this.dateRange.from, to: this.dateRange.to };
            default: // 30d
                from = new Date(now.getTime() - (30 * 24 * 60 * 60 * 1000));
        }
        
        return { from, to: now };
    }
    
    initializePipelineEventListeners() {
        // Date range selector
        const dateRangeQuick = document.getElementById('date-range-quick');
        if (dateRangeQuick) {
            dateRangeQuick.addEventListener('change', (e) => {
                this.dateRange.period = e.target.value;
                if (e.target.value === 'custom') {
                    document.getElementById('custom-date-inputs').style.display = 'flex';
                } else {
                    document.getElementById('custom-date-inputs').style.display = 'none';
                    this.refreshPipelineData();
                }
            });
        }
        
        // Custom date range
        const applyDateRange = document.getElementById('apply-date-range');
        if (applyDateRange) {
            applyDateRange.addEventListener('click', () => {
                const fromInput = document.getElementById('date-from');
                const toInput = document.getElementById('date-to');
                
                if (fromInput.value && toInput.value) {
                    this.dateRange.from = new Date(fromInput.value);
                    this.dateRange.to = new Date(toInput.value);
                    this.refreshPipelineData();
                }
            });
        }
    }
    
    async refreshPipelineData() {
        try {
            await this.fetchPipelineStats();
            this.updatePipelineDisplay();
        } catch (error) {
            console.error('Error refreshing pipeline data:', error);
        }
    }
    
    updatePipelineDisplay() {
        const stats = this.pipelineStats;
        
        console.log('🎯 updatePipelineDisplay called with stats:', stats);
        
        if (!stats) {
            console.error('❌ No pipeline stats available for display');
            return;
        }
        
        // Update LEADS
        document.getElementById('leads-count').textContent = stats.leads.count;
        document.getElementById('leads-conversion').textContent = `${stats.leads.conversion}%`;
        document.getElementById('leads-top-source').textContent = `Top: ${stats.leads.topSource}`;
        
        const leadsTrendEl = document.getElementById('leads-trend');
        leadsTrendEl.textContent = this.formatTrend(stats.leads.trend);
        leadsTrendEl.className = `metric-value trend-value ${this.getTrendClass(stats.leads.trend)}`;
        
        // Update INSPECTIONS
        document.getElementById('inspections-count').textContent = stats.inspections.count;
        document.getElementById('inspections-conversion').textContent = `${stats.inspections.conversion}%`;
        document.getElementById('inspections-avg-days').textContent = `${stats.inspections.avgDays} avg days`;
        document.getElementById('inspections-pending').textContent = `${stats.inspections.pending} pending`;
        
        // Update QUOTES
        document.getElementById('quotes-count').textContent = stats.quotes.count;
        document.getElementById('quotes-conversion').textContent = `${stats.quotes.conversion}%`;
        document.getElementById('quotes-total-value').textContent = this.formatCurrency(stats.quotes.totalValue);
        document.getElementById('quotes-pending').textContent = `${stats.quotes.pending} awaiting`;
        
        // Update SIGNED
        document.getElementById('signed-count').textContent = stats.signed.count;
        document.getElementById('signed-overall').textContent = `${stats.signed.overall}% overall`;
        document.getElementById('signed-revenue').textContent = this.formatCurrency(stats.signed.revenue);
        document.getElementById('signed-avg-deal').textContent = this.formatCurrency(stats.signed.avgDeal);
    }
    
    formatTrend(trend) {
        if (trend === 0) return '±0';
        const prefix = trend > 0 ? '+' : '';
        return `${prefix}${trend}`;
    }
    
    getTrendClass(trend) {
        if (trend > 0) return 'positive';
        if (trend < 0) return 'negative';
        return 'neutral';
    }
    
    formatCurrency(amount) {
        if (amount === 0) return '0 NOK';
        if (amount >= 1000000) {
            return `${(amount / 1000000).toFixed(1)}M NOK`;
        } else if (amount >= 1000) {
            return `${Math.round(amount / 1000)}K NOK`;
        }
        return `${Math.round(amount)} NOK`;
    }
    
    /**
     * Fetch recent activity with proper access control
     * Admin users get full access, owner users get company-filtered data
     */
    async fetchRecentActivity() {
        try {
            console.log('📱 Dashboard: Loading recent activity...');
            
            // Check user role for proper access control
            const user = await window.apiClient.get('/api/auth/me');
            const adminRoles = ['superadmin', 'admin', 'csm'];
            const isAdmin = adminRoles.includes(user.user_type);
            
            console.log('👤 Dashboard: User role:', user.user_type, 'Is admin:', isAdmin);
            
            let response;
            if (isAdmin) {
                // Admin users can use admin endpoint
                console.log('🔐 Dashboard: Using admin endpoint for admin user');
                response = await window.apiClient.get('/api/admin/activity');
            } else {
                // Owner users get company-filtered data using regular endpoints
                console.log('🏢 Dashboard: Using company-filtered endpoints for owner user');
                response = await this.fetchOwnerActivity(user);
            }
            
            // Validate API response structure
            if (!response || typeof response !== 'object') {
                throw new Error('Invalid API response: Expected object but got ' + typeof response);
            }
            
            console.log('📊 Dashboard: API Response received:', response);
            
            // Process raw collections into activities (same logic as admin)
            this.recentActivity = [];
            
            // Add client activities
            const clients = response.clients?.items || [];
            console.log(`👥 Dashboard: Processing ${clients.length} clients`);
            clients.forEach(client => {
                this.recentActivity.push({
                    type: 'new-client',
                    title: `New client "${client.name}" added`,
                    company: client.expand?.company?.name || 'Unknown Company',
                    companyId: client.company,
                    user: 'System',
                    time: client.created,
                    targetId: client.id,
                    targetType: 'client'
                });
            });
            
            // Add quote activities  
            const quotes = response.quotes?.items || [];
            console.log(`💰 Dashboard: Processing ${quotes.length} quotes`);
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
                        time: quote.viewed_at || quote.updated,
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
                
                this.recentActivity.push(...activities);
            });
            
            // Add comment activities
            const comments = response.comments?.items || [];
            console.log(`💬 Dashboard: Processing ${comments.length} comments`);
            comments.forEach(comment => {
                this.recentActivity.push({
                    type: 'comment-added',
                    title: `Comment added to client "${comment.expand?.client?.name}"`,
                    company: comment.expand?.client?.expand?.company?.name || 'Unknown Company',
                    companyId: comment.expand?.client?.company,
                    user: comment.expand?.author?.name || 'Unknown User',
                    time: comment.created,
                    targetId: comment.client,
                    targetType: 'client'
                });
            });
            

            
            // Sort by time (newest first) and limit to 15 for dashboard
            this.recentActivity.sort((a, b) => new Date(b.time) - new Date(a.time));
            this.recentActivity = this.recentActivity.slice(0, 15);
            
            console.log(`📊 Dashboard: Processed ${this.recentActivity.length} total activities`);
            
        } catch (error) {
            console.error('❌ Dashboard: Failed to fetch recent activity:', error);
            
            // Set empty array to prevent errors
            this.recentActivity = [];
            
            // Could show error state here if needed
            console.error('❌ Dashboard: Error details:', {
                message: error.message,
                stack: error.stack
            });
        }
    }
    
    /**
     * Fetch activity data for owner users (company-filtered)
     * Only shows data from companies the user belongs to
     */
    async fetchOwnerActivity(user) {
        try {
            // Get user's company IDs
            const userCompanies = user.company || [];
            if (userCompanies.length === 0) {
                console.warn('⚠️ Dashboard: Owner user has no companies assigned');
                return { clients: { items: [] }, quotes: { items: [] }, comments: { items: [] }, signatures: { items: [] } };
            }
            
            console.log('🏢 Dashboard: Fetching data for companies:', userCompanies);
            
            // Build company filter for PocketBase
            const companyFilter = userCompanies.map(companyId => `company="${companyId}"`).join('||');
            
            // Fetch data from user's companies only
            const [clientsResp, quotesResp, commentsResp, signaturesResp] = await Promise.all([
                window.apiClient.getRecords('clients', {
                    filter: companyFilter,
                    sort: '-created',
                    perPage: 10,
                    expand: 'company'
                }),
                window.apiClient.getRecords('quotes', {
                    filter: companyFilter,
                    sort: '-created', 
                    perPage: 15,
                    expand: 'client,company,created_by'
                }),
                // Comments need special filter since they're linked via client
                this.fetchOwnerComments(userCompanies),
                this.fetchOwnerSignatures(userCompanies)
            ]);
            
            return {
                clients: { items: clientsResp.items || [] },
                quotes: { items: quotesResp.items || [] },
                comments: { items: commentsResp || [] },
                signatures: { items: signaturesResp || [] }
            };
            
        } catch (error) {
            console.error('❌ Dashboard: Error fetching owner activity:', error);
            return { clients: { items: [] }, quotes: { items: [] }, comments: { items: [] }, signatures: { items: [] } };
        }
    }
    
    /**
     * Fetch comments for owner user's companies
     * Comments are linked via client -> company, so we need special handling
     */
    async fetchOwnerComments(userCompanies) {
        try {
            const companyFilter = userCompanies.map(companyId => `client.company="${companyId}"`).join('||');
            
            const comments = await window.apiClient.getRecords('client_comments', {
                filter: companyFilter,
                sort: '-created',
                perPage: 10,
                expand: 'client,author,client.company'
            });
            
            return comments.items || [];
        } catch (error) {
            console.warn('⚠️ Dashboard: Error fetching owner comments:', error);
            return [];
        }
    }
    
    /**
     * Fetch signatures for owner user's companies  
     * Signatures are linked via quote -> company, so we need to fetch quotes first
     */
    async fetchOwnerSignatures(userCompanies) {
        try {
            // First get quotes from user's companies
            const companyFilter = userCompanies.map(companyId => `company="${companyId}"`).join('||');
            const quotes = await window.apiClient.getRecords('quotes', {
                filter: companyFilter,
                sort: '-created',
                perPage: 50, // More quotes to find signatures
                fields: 'id' // Only need IDs
            });
            
            if (!quotes.items || quotes.items.length === 0) {
                return [];
            }
            
            // Then get signatures for those quotes
            const quoteIds = quotes.items.map(quote => quote.id);
            const quoteFilter = quoteIds.map(quoteId => `quote_id="${quoteId}"`).join('||');
            
            const signatures = await window.apiClient.getRecords('signatures', {
                filter: quoteFilter,
                sort: '-created',
                perPage: 10
            });
            
            return signatures.items || [];
        } catch (error) {
            console.warn('⚠️ Dashboard: Error fetching owner signatures:', error);
            return [];
        }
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
    
    /**
     * Format time display for activities
     * Shows relative time with absolute time in tooltip
     */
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
        
        return date.toLocaleDateString('no-NO', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
    }
    
    /**
     * Format time portion of a date for tooltips
     */
    formatTime(dateString) {
        const date = new Date(dateString);
        return date.toLocaleTimeString('no-NO', {
            hour: '2-digit',
            minute: '2-digit'
        });
    }
    
    /**
     * Format full date for tooltips
     */
    formatDate(dateString) {
        const date = new Date(dateString);
        return date.toLocaleDateString('no-NO', {
            year: 'numeric',
            month: 'long',
            day: 'numeric'
        });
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
    
    /**
     * Initialize event listeners for activity filtering
     * Complete filter system matching clients/quotes design
     */
    initializeEventListeners() {
        // Search input
        const searchInput = document.getElementById('activity-search-input');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.searchFilter = e.target.value.trim();
                console.log('🔍 Dashboard: Search filter changed to:', this.searchFilter);
                this.updateActiveFilters();
                this.renderActivityList();
            });
        }
        
        // Activity type filter dropdown
        const activityTypeFilter = document.getElementById('activity-type-filter');
        if (activityTypeFilter) {
            activityTypeFilter.addEventListener('change', (e) => {
                this.activityFilter = e.target.value;
                console.log('🔍 Dashboard: Activity filter changed to:', this.activityFilter);
                this.updateActiveFilters();
                this.renderActivityList();
            });
        }
        
        // Time period filter dropdown  
        const timePeriodFilter = document.getElementById('time-period-filter');
        if (timePeriodFilter) {
            timePeriodFilter.addEventListener('change', (e) => {
                this.timeFilter = e.target.value;
                console.log('🕒 Dashboard: Time filter changed to:', this.timeFilter);
                this.updateActiveFilters();
                this.renderActivityList();
            });
        }
        
        // Date from filter
        const dateFromFilter = document.getElementById('date-from-filter');
        if (dateFromFilter) {
            dateFromFilter.addEventListener('change', (e) => {
                this.dateFromFilter = e.target.value;
                console.log('📅 Dashboard: Date from filter changed to:', this.dateFromFilter);
                this.updateActiveFilters();
                this.renderActivityList();
            });
        }
        
        // Date to filter
        const dateToFilter = document.getElementById('date-to-filter');
        if (dateToFilter) {
            dateToFilter.addEventListener('change', (e) => {
                this.dateToFilter = e.target.value;
                console.log('📅 Dashboard: Date to filter changed to:', this.dateToFilter);
                this.updateActiveFilters();
                this.renderActivityList();
            });
        }
        
        // Clear filters button
        const clearFiltersBtn = document.getElementById('clear-filters-btn');
        if (clearFiltersBtn) {
            clearFiltersBtn.addEventListener('click', () => {
                this.clearAllFilters();
            });
        }
        
        // Legacy filter buttons (fallback)
        document.querySelectorAll('.filter-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                this.activityFilter = e.target.dataset.filter;
                this.renderActivityList();
            });
        });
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
                    <i class="fas fa-times" onclick="window.dashboardPage.clearFilter('search')"></i>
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
                    <i class="fas fa-times" onclick="window.dashboardPage.clearFilter('type')"></i>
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
                    <i class="fas fa-times" onclick="window.dashboardPage.clearFilter('time')"></i>
                </span>
            `);
        }
        
        // Date range badge
        if (this.dateFromFilter || this.dateToFilter) {
            let dateText = 'Date Range';
            if (this.dateFromFilter && this.dateToFilter) {
                dateText = `${this.dateFromFilter} to ${this.dateToFilter}`;
            } else if (this.dateFromFilter) {
                dateText = `From ${this.dateFromFilter}`;
            } else if (this.dateToFilter) {
                dateText = `Until ${this.dateToFilter}`;
            }
            
            badges.push(`
                <span class="status-badge" data-filter="date">
                    <i class="fas fa-calendar"></i>
                    ${dateText}
                    <i class="fas fa-times" onclick="window.dashboardPage.clearFilter('date')"></i>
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
            const select = document.getElementById('activity-type-filter');
            if (select) select.value = '';
        } else if (filterType === 'time') {
            this.timeFilter = '';
            const select = document.getElementById('time-period-filter');
            if (select) select.value = '';
        } else if (filterType === 'date') {
            this.dateFromFilter = '';
            this.dateToFilter = '';
            const fromInput = document.getElementById('date-from-filter');
            const toInput = document.getElementById('date-to-filter');
            if (fromInput) fromInput.value = '';
            if (toInput) toInput.value = '';
        }
        
        this.updateActiveFilters();
        this.renderActivityList();
    }
    
    /**
     * Clear all filters
     * Complete implementation matching clients/quotes design
     */
    clearAllFilters() {
        this.searchFilter = '';
        this.activityFilter = '';
        this.timeFilter = '';
        this.dateFromFilter = '';
        this.dateToFilter = '';
        
        const searchInput = document.getElementById('activity-search-input');
        const typeSelect = document.getElementById('activity-type-filter');
        const timeSelect = document.getElementById('time-period-filter');
        const fromInput = document.getElementById('date-from-filter');
        const toInput = document.getElementById('date-to-filter');
        
        if (searchInput) searchInput.value = '';
        if (typeSelect) typeSelect.value = '';
        if (timeSelect) timeSelect.value = '';
        if (fromInput) fromInput.value = '';
        if (toInput) toInput.value = '';
        
        this.updateActiveFilters();
        this.renderActivityList();
    }
    
    /**
     * Render activity list with enhanced styling matching admin dashboard
     */
    renderActivityList() {
        const activityList = document.getElementById('activity-list');
        const filteredActivities = this.filterActivities();
        
        if (filteredActivities.length === 0) {
            activityList.innerHTML = `
                <div class="empty-activity">
                    <i class="fas fa-clock"></i>
                    <h3>No Recent Activity</h3>
                    <p>No activities found matching the selected filters.</p>
                </div>
            `;
            return;
        }
        
        // Enhanced activity rendering with same structure as admin
        activityList.innerHTML = filteredActivities.map(activity => `
            <div class="activity-item" onclick="window.dashboardPage.navigateToActivity('${activity.targetType}', '${activity.targetId}')">
                <div class="activity-icon ${activity.type}">
                    <i class="fas ${this.getActivityIcon(activity.type)}"></i>
                </div>
                <div class="activity-content">
                    <div class="activity-title">${this.escapeHtml(activity.title)}</div>
                    <div class="activity-details">
                        <span class="activity-company">${this.escapeHtml(activity.company)}</span>
                        <span class="activity-user">by ${this.escapeHtml(activity.user)}</span>
                        <span class="activity-time" title="${this.formatDate(activity.time)} at ${this.formatTime(activity.time)}">
                            ${this.formatTimeAgo(activity.time)}
                        </span>
                        ${activity.value ? `<span class="activity-value">${this.escapeHtml(activity.value)}</span>` : ''}
                    </div>
                </div>
            </div>
        `).join('');
    }
    
    /**
     * Escape HTML to prevent XSS
     */
    escapeHtml(text) {
        if (!text) return '';
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
    
    /**
     * Complete activity filtering implementation
     * Matching clients/quotes design with search and date filters
     */
    filterActivities() {
        let filtered = [...this.recentActivity];
        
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
            const filterMap = {
                'clients': ['new-client', 'client-created'],
                'quotes': ['new-quote', 'quote-created', 'quote-sent', 'quote-viewed', 'quote-accepted', 'quote-signed', 'quote-rejected', 'quote-expired', 'signature-created'],
                'comments': ['new-comment', 'comment-added']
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
        
        // 4. Filter by date range
        if (this.dateFromFilter || this.dateToFilter) {
            filtered = filtered.filter(activity => {
                const activityDate = new Date(activity.time);
                const activityDateOnly = new Date(activityDate.getFullYear(), activityDate.getMonth(), activityDate.getDate());
                
                if (this.dateFromFilter) {
                    const fromDate = new Date(this.dateFromFilter);
                    if (activityDateOnly < fromDate) return false;
                }
                
                if (this.dateToFilter) {
                    const toDate = new Date(this.dateToFilter);
                    if (activityDateOnly > toDate) return false;
                }
                
                return true;
            });
        }
        
        console.log(`📊 Dashboard: Filtered activities: ${filtered.length}/${this.recentActivity.length}`, {
            searchFilter: this.searchFilter,
            typeFilter: this.activityFilter,
            timeFilter: this.timeFilter,
            dateFromFilter: this.dateFromFilter,
            dateToFilter: this.dateToFilter
        });
        
        return filtered;
    }
    
    /**
     * Navigate to activity target (client or quote)
     * Handles both old and new activity data structures
     */
    navigateToActivity(targetType, targetId) {
        console.log('🔗 Dashboard: Navigating to activity:', targetType, targetId);
        
        if (targetType === 'client') {
            window.location.href = `/client-detail/${targetId}/`;
        } else if (targetType === 'quote') {
            window.location.href = `/quote-detail/${targetId}/`;
        } else {
            console.warn('⚠️ Dashboard: Unknown target type:', targetType);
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
            const quotes = await apiClient.getRecords('quotes', {});
            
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