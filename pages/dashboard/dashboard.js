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
        
        // Currency cache
        this.currencyCache = null;
        this.currencyCachePromise = null;
        
        this.companies = []; // Add companies array for company name resolution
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
                this.fetchRecentActivity()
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
            let quotes;
            try {
                quotes = await window.apiClient.getRecords('quotes', {
                perPage: 500,
                sort: '-created',
                expand: 'client'
            });
                console.log('✅ Quotes loaded successfully:', quotes.items?.length || 0);
            } catch (quotesError) {
                console.error('❌ Failed to load quotes:', quotesError);
                // Continue with empty quotes to prevent complete failure
                quotes = { items: [] };
                this.showErrorMessage('Failed to load quotes data. Dashboard will show limited information.');
            }
            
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
            
            // Show user-friendly error message
            this.showErrorMessage('Failed to load dashboard data. Please try refreshing the page.');
            
            // Set default values to prevent crashes
            this.updatePipelineDisplay({
                Leads: { count: 0, trend: 0, topSource: 'N/A' },
                inspections: { count: 0, pending: 0, conversion: 0 },
                quotes: { count: 0, pending: 0, conversion: 0 },
                signed: { count: 0, revenue: 0, conversion: 0 }
            });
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
            
            // Check for company URL parameter
            const urlParams = new URLSearchParams(window.location.search);
            const selectedCompanyId = urlParams.get('company');
            
            if (selectedCompanyId) {
                console.log('🏢 Dashboard: Company selected from URL:', selectedCompanyId);
            }
            
            // Check user role for proper access control
            const user = await window.apiClient.get('/api/auth/me');
            const adminRoles = ['superadmin', 'admin', 'csm'];
            const isAdmin = adminRoles.includes(user.user_type);
            
            console.log('👤 Dashboard: User role:', user.user_type, 'Is admin:', isAdmin);
            
            let response;
            if (isAdmin && selectedCompanyId) {
                // Admin users with company selection - get specific company data
                console.log('🔐 Dashboard: Using company-specific data for admin user');
                response = await this.fetchCompanySpecificActivity(selectedCompanyId);
            } else if (isAdmin) {
                // Admin users without company selection - get all data
                console.log('🔐 Dashboard: Using dashboard endpoint for admin user');
                response = await window.apiClient.get('/api/dashboard/activity');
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
                // Use the new client_name field from our dashboard endpoint
                const clientName = comment.client_name || comment.expand?.client?.name || 'Unknown Client';
                const companyName = comment.expand?.client?.expand?.company?.name || 'Unknown Company';
                
                this.recentActivity.push({
                    type: 'comment-added',
                    title: `Comment added to client "${clientName}"`,
                    company: companyName,
                    companyId: comment.expand?.client?.company,
                    user: comment.expand?.author?.name || 'Unknown User',
                    time: comment.created,
                    targetId: comment.clients || comment.client_id || comment.client,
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
            
            // Fetch data from user's companies only (exclude archived clients)
            const [clientsResp, quotesResp, commentsResp, signaturesResp] = await Promise.all([
                window.apiClient.getRecords('clients', {
                    filter: `(${companyFilter}) && archived!=true`,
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
                filter: `(${companyFilter}) && is_system_comment!=true`,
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
     * Fetch activity data for a specific company (for admin users with company selection)
     */
    async fetchCompanySpecificActivity(companyId) {
        try {
            console.log('🏢 Dashboard: Fetching activity for company:', companyId);
            
            // Build company filter for PocketBase
            const companyFilter = `company="${companyId}"`;
            
            // Fetch data for specific company only (exclude archived clients)
            const [clientsResp, quotesResp, commentsResp, signaturesResp] = await Promise.all([
                window.apiClient.getRecords('clients', {
                    filter: `${companyFilter} && archived!=true`,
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
                this.fetchCompanyComments(companyId),
                this.fetchCompanySignatures(companyId)
            ]);
            
            return {
                clients: { items: clientsResp.items || [] },
                quotes: { items: quotesResp.items || [] },
                comments: { items: commentsResp || [] },
                signatures: { items: signaturesResp || [] }
            };
            
        } catch (error) {
            console.error('❌ Dashboard: Error fetching company-specific activity:', error);
            return { clients: { items: [] }, quotes: { items: [] }, comments: { items: [] }, signatures: { items: [] } };
        }
    }
    
    /**
     * Fetch comments for a specific company
     */
    async fetchCompanyComments(companyId) {
        try {
            const comments = await window.apiClient.getRecords('client_comments', {
                filter: `client.company="${companyId}" && is_system_comment!=true`,
                sort: '-created',
                perPage: 10,
                expand: 'client,author,client.company'
            });
            
            return comments.items || [];
        } catch (error) {
            console.warn('⚠️ Dashboard: Error fetching company comments:', error);
            return [];
        }
    }
    
    /**
     * Fetch signatures for a specific company
     */
    async fetchCompanySignatures(companyId) {
        try {
            const signatures = await window.apiClient.getRecords('signatures', {
                filter: `quote.company="${companyId}"`,
                sort: '-created',
                perPage: 10,
                expand: 'quote,quote.client,quote.company'
            });
            
            return signatures.items || [];
        } catch (error) {
            console.warn('⚠️ Dashboard: Error fetching company signatures:', error);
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
                'comments': 'Comment Activities',
                'signatures': 'Signature Activities'
            };
            badges.push(`
                <span class="status-badge" data-filter="type">
                    <i class="fas fa-tag"></i>
                    ${typeLabels[this.activityFilter] || this.activityFilter}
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
    
    showErrorMessage(message) {
        // Show a temporary error message without hiding the main content
        if (this.errorMessage) {
            this.errorMessage.textContent = message;
            this.errorMessage.style.display = 'block';
            
            // Auto-hide after 5 seconds
            setTimeout(() => {
                if (this.errorMessage) {
                    this.errorMessage.style.display = 'none';
                }
            }, 5000);
        }
        
        // Also log to console for debugging
        console.error('Dashboard Error:', message);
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
document.addEventListener('DOMContentLoaded', async () => {
    try {
        console.log('🚀 Dashboard: Initializing...');
        window.dashboardPage = new DashboardPage();
        await window.dashboardPage.init();
        console.log('✅ Dashboard: Initialization complete');
    } catch (error) {
        console.error('❌ Dashboard: Initialization failed:', error);
        
        // Show user-friendly error message
        const errorDiv = document.createElement('div');
        errorDiv.style.cssText = `
            position: fixed;
            top: 20px;
            right: 20px;
            background: #f44336;
            color: white;
            padding: 15px;
            border-radius: 5px;
            z-index: 10000;
            max-width: 300px;
            box-shadow: 0 4px 6px rgba(0,0,0,0.1);
        `;
        errorDiv.innerHTML = `
            <strong>Dashboard Error</strong><br>
            Failed to load dashboard. Please refresh the page.<br>
            <small>Error: ${error.message}</small>
        `;
        
        document.body.appendChild(errorDiv);
        
        // Auto-remove after 10 seconds
        setTimeout(() => {
            if (errorDiv.parentNode) {
                errorDiv.parentNode.removeChild(errorDiv);
            }
        }, 10000);
    }
}); 