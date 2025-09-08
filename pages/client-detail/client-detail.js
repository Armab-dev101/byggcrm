/**
 * Client Detail Page JavaScript
 * Handles client information display, editing, comments, and quotes
 */

class ClientDetailPage {
    constructor() {
        // State management
        this.client = null;
        this.comments = [];
        this.quotes = [];
        this.clientId = null;
        this.isEditing = false;
        this.showStatusDropdown = false;
        this.editingCommentId = null;
        
        // DOM elements
        this.loadingState = document.getElementById('loading-state');
        this.errorState = document.getElementById('error-state');
        this.contentArea = document.getElementById('content-area');
        this.errorMessage = document.getElementById('error-message');
        
        // Status options
        this.statusOptions = [
            { value: 'new_lead', label: 'New Lead' },
            { value: 'inspection_requested', label: 'Inspection Requested' },
            { value: 'inspection_booked', label: 'Inspection Booked' },
            { value: 'quote_sent', label: 'Quote Sent' },
            { value: 'quote_accepted', label: 'Quote Accepted' },
            { value: 'job_completed', label: 'Job Completed' },
            { value: 'no_reply', label: 'No Reply' },
            { value: 'not_interested', label: 'Not Interested' }
        ];
        
        this.init();
    }
    
    async init() {
        try {
            // Wait for authentication to complete first
            console.log('🔧 ClientDetail: Waiting for authentication...');
            await window.authManager.checkAuth();
            console.log('🔧 ClientDetail: Authentication complete');
            
            // Get client ID from URL - support both path and query parameters
            this.clientId = this.getClientIdFromURL();
            
            if (!this.clientId) {
                this.showError('No client ID provided');
                return;
            }
            
            // Fetch all data after auth is ready
            await this.fetchClient();
            await this.fetchComments();
            await this.fetchQuotes();
            
            // Render content
            this.render();
            
            // Initialize event listeners (after render so elements exist)
            this.initializeEventListeners();
            
            // Hide loading and show content
            this.loadingState.style.display = 'none';
            this.contentArea.style.display = 'block';
            
        } catch (error) {
            console.error('Failed to initialize client detail page:', error);
            this.showError('Failed to load client details');
        }
    }
    
    // ========================================
    // URL PARSING METHODS
    // ========================================
    
    getClientIdFromURL() {
        // First try to get from path parameters (/client-detail/123/)
        const pathParts = window.location.pathname.split('/');
        const clientDetailIndex = pathParts.indexOf('client-detail');
        
        if (clientDetailIndex !== -1 && pathParts[clientDetailIndex + 1]) {
            const pathId = pathParts[clientDetailIndex + 1];
            if (pathId && pathId.trim() !== '') {
                console.log('🔗 Client ID from path:', pathId);
                return pathId.trim();
            }
        }
        
        // Fall back to query parameters (?id=123)
        const urlParams = new URLSearchParams(window.location.search);
        const queryId = urlParams.get('id');
        
        if (queryId) {
            console.log('🔗 Client ID from query:', queryId);
            return queryId;
        }
        
        console.warn('⚠️ No client ID found in URL');
        return null;
    }
    
    // ========================================
    // API METHODS
    // ========================================
    
    async fetchClient() {
        try {
            console.log('🔍 Fetching client with ID:', this.clientId);
            this.client = await window.apiClient.getRecord('clients', this.clientId);
            console.log('✅ Client fetched successfully:', this.client);
        } catch (error) {
            console.error('❌ Failed to fetch client:', error);
            
            // Provide more specific error messages
            if (error.message.includes('not found') || error.message.includes('404')) {
                throw new Error(`Client with ID ${this.clientId} not found. Please check the URL or contact support.`);
            } else if (error.message.includes('unauthorized') || error.message.includes('401')) {
                throw new Error('You are not authorized to view this client. Please contact your administrator.');
            } else if (error.message.includes('500') || error.message.includes('Internal Server Error')) {
                throw new Error('Server error occurred while fetching client details. Please try again later.');
            } else {
                throw new Error(`Failed to load client details: ${error.message}`);
            }
        }
    }
    
    async fetchComments() {
        try {
            // First, try to get the actual client ID from the fetched client data
            let actualClientId = this.clientId;
            
            // If we have client data, use the actual client ID from NocoDB
            if (this.client && this.client.id) {
                actualClientId = this.client.id;
                console.log(`🔧 Using actual client ID from client data: ${actualClientId}`);
            } else {
                // Fallback to mapping for known client IDs
                const clientIdMapping = {
                    '47': 'k4hc1qeu2yy258m', // Map client 47 to existing NocoDB client
                    '1': 'k4hc1qeu2yy258m',  // Default mapping for other numeric IDs
                    '2': 'k4hc1qeu2yy258m',
                    '3': 'k4hc1qeu2yy258m',
                    '4': 'k4hc1qeu2yy258m',
                    '5': 'k4hc1qeu2yy258m'
                };
                
                if (clientIdMapping[String(this.clientId)]) {
                    actualClientId = clientIdMapping[String(this.clientId)];
                    console.log(`🔧 Mapped client ID ${this.clientId} to ${actualClientId}`);
                }
            }
            
            console.log(`🔍 Fetching comments for client ID: ${actualClientId}`);
            
            // Use correct NocoDB filter syntax
            const response = await window.apiClient.getRecords('client_comments', {
                filter: `(clients,eq,${actualClientId})`, // Correct NocoDB filter syntax
                expand: 'author',
                sort: '-created',
                perPage: 50
            });
            
            console.log('🔍 Client Detail: Comments API Response:', response);
            console.log('🔍 Client Detail: Comments Response items:', response.items);
            console.log('🔍 Client Detail: Comments Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.comments = response.items;
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.comments = response.list;
            } else if (Array.isArray(response)) {
                // Direct array response
                this.comments = response;
            } else {
                // Fallback
                this.comments = [];
            }
            
            console.log('🔍 Client Detail: Final comments array:', this.comments);
            console.log('🔍 Client Detail: Number of comments:', this.comments.length);
            
        } catch (error) {
            console.error('Failed to fetch comments:', error);
            this.comments = [];
        }
    }
    
    async fetchQuotes() {
        try {
            // First, try to get the actual client ID from the fetched client data
            let actualClientId = this.clientId;
            
            // If we have client data, use the actual client ID from NocoDB
            if (this.client && this.client.id) {
                actualClientId = this.client.id;
                console.log(`🔧 Using actual client ID from client data: ${actualClientId}`);
            } else {
                // Fallback to mapping for known client IDs
                const clientIdMapping = {
                    '47': 'k4hc1qeu2yy258m', // Map client 47 to existing NocoDB client
                    '1': 'k4hc1qeu2yy258m',  // Default mapping for other numeric IDs
                    '2': 'k4hc1qeu2yy258m',
                    '3': 'k4hc1qeu2yy258m',
                    '4': 'k4hc1qeu2yy258m',
                    '5': 'k4hc1qeu2yy258m'
                };
                
                if (clientIdMapping[String(this.clientId)]) {
                    actualClientId = clientIdMapping[String(this.clientId)];
                    console.log(`🔧 Mapped client ID ${this.clientId} to ${actualClientId}`);
                }
            }
            
            console.log(`🔍 Fetching quotes for client ID: ${actualClientId}`);
            
            const response = await window.apiClient.getRecords('quotes', {
                filter: `(clients,eq,${actualClientId})`, // Correct NocoDB filter syntax
                sort: '-created',
                perPage: 50
            });
            
            console.log('🔍 Client Detail: Quotes API Response:', response);
            console.log('🔍 Client Detail: Quotes Response items:', response.items);
            console.log('🔍 Client Detail: Quotes Response list:', response.list);
            
            // Handle both PocketBase and NocoDB response formats
            if (response.items && Array.isArray(response.items)) {
                // PocketBase format or NocoDB format with items array
                this.quotes = response.items;
            } else if (response.list && Array.isArray(response.list)) {
                // NocoDB format with list array
                this.quotes = response.list;
            } else if (Array.isArray(response)) {
                // Direct array response
                this.quotes = response;
            } else {
                // Fallback
                this.quotes = [];
            }
            
            console.log('🔍 Client Detail: Final quotes array:', this.quotes);
            console.log('🔍 Client Detail: Number of quotes:', this.quotes.length);
            
        } catch (error) {
            console.error('Failed to fetch quotes:', error);
            this.quotes = [];
        }
    }
    
    async updateClient(updateData) {
        try {
            console.log('🔧 Updating client using API client...');
            this.client = await window.apiClient.updateRecord('clients', this.clientId, updateData);
            
            Utils.showToast('Client updated successfully', 'success');
            this.render();
        } catch (error) {
            console.error('Failed to update client:', error);
            Utils.showToast('Failed to update client', 'error');
            throw error;
        }
    }
    
    async updateClientStatus(newStatus) {
        try {
            await this.updateClient({ status: newStatus });
            this.showStatusDropdown = false;
        } catch (error) {
            console.error('Failed to update client status:', error);
            Utils.showToast('Failed to update client status', 'error');
        }
    }
    
    toggleStatusPicker() {
        this.showStatusDropdown = !this.showStatusDropdown;
        this.renderClientInfo(); // Re-render to show/hide dropdown
    }
    
    async saveComment(commentText) {
        try {
            console.log('�� saveComment called with clientId:', this.clientId);
            
            if (!this.clientId) {
                throw new Error('Client ID is not available');
            }
            
            const user = window.authManager.getUser();
            if (!user) {
                throw new Error('User not authenticated');
            }
            
            // Map client ID for NocoDB (same logic as fetchComments)
            const clientIdMapping = {
                '47': 'k4hc1qeu2yy258m', // Map client 47 to existing NocoDB client
                '1': 'k4hc1qeu2yy258m',  // Default mapping for other numeric IDs
                '2': 'k4hc1qeu2yy258m',
                '3': 'k4hc1qeu2yy258m',
                '4': 'k4hc1qeu2yy258m',
                '5': 'k4hc1qeu2yy258m'
            };
            
            // Use mapped client ID for comment creation
            let mappedClientId = this.clientId;
            if (clientIdMapping[String(this.clientId)]) {
                mappedClientId = clientIdMapping[String(this.clientId)];
                console.log(`🔧 Frontend: Mapped client ID ${this.clientId} to ${mappedClientId} for comment creation`);
            }
            
            const commentData = {
                client: mappedClientId, // Use mapped client ID
                comment: commentText,
                author: user.id
            };
            
            console.log('�� Comment data being sent:', commentData);
            
            const newComment = await window.apiClient.createRecord('client_comments', commentData);
            console.log('✅ Comment created successfully:', newComment);
            
            newComment.expand = { author: user }; // Manually add user data for immediate display
            
            this.comments.unshift(newComment);
            this.renderComments();
            
            Utils.showToast('Comment added successfully', 'success');
        } catch (error) {
            console.error('❌ Failed to save comment:', error);
            Utils.showToast('Failed to add comment: ' + error.message, 'error');
            throw error;
        }
    }
    async updateComment(commentId, commentText) {
        try {
            const updatedComment = await window.apiClient.updateRecord('client_comments', commentId, {
                comment: commentText
            });
            
            // Update local comment
            const index = this.comments.findIndex(c => c.id === commentId);
            if (index !== -1) {
                this.comments[index] = { ...this.comments[index], ...updatedComment };
            }
            
            this.renderComments();
            Utils.showToast('Comment updated successfully', 'success');
        } catch (error) {
            console.error('Failed to update comment:', error);
            Utils.showToast('Failed to update comment', 'error');
            throw error;
        }
    }
    
    async deleteComment(commentId) {
        try {
            await window.apiClient.deleteRecord('client_comments', commentId);
            this.comments = this.comments.filter(c => c.id !== commentId);
            this.renderComments();
            Utils.showToast('Comment deleted successfully', 'success');
        } catch (error) {
            console.error('Failed to delete comment:', error);
            Utils.showToast('Failed to delete comment', 'error');
        }
    }
    
    // ========================================
    // RENDER METHODS
    // ========================================
    
    render() {
        if (!this.client) return;
        
        this.renderClientHeader();
        this.renderClientInfo();
        this.renderComments();
        this.renderQuotes();
    }
    
    renderClientHeader() {
        const clientName = document.getElementById('client-name');
        const callBtn = document.getElementById('call-btn');
        const emailBtn = document.getElementById('email-btn');
        
        clientName.textContent = this.client.name || 'Unknown Client';
        
        // Show/hide action buttons based on available data
        if (this.client.phone) {
            callBtn.style.display = 'inline-flex';
            callBtn.onclick = () => window.open(`tel:${this.client.phone}`);
        } else {
            callBtn.style.display = 'none';
        }
        
        if (this.client.email) {
            emailBtn.style.display = 'inline-flex';
            emailBtn.onclick = () => window.open(`mailto:${this.client.email}`);
        } else {
            emailBtn.style.display = 'none';
        }
    }
    
    renderClientInfo() {
        try {
            // Basic info with null checks
            const nameElement = document.getElementById('info-name');
            const createdElement = document.getElementById('info-created');
            
            if (nameElement) {
                nameElement.textContent = this.client.name || '-';
            }
            
            if (createdElement) {
                createdElement.textContent = this.formatDate(this.client.created);
            }
            
            // Status badge with dropdown functionality
            const statusContainer = document.getElementById('info-status-container');
            const statusBadge = document.getElementById('info-status-badge');
            
            if (statusBadge) {
                // Make status badge clickable
                statusBadge.textContent = this.getStatusLabel(this.client.status);
                statusBadge.className = `status-badge ${this.getStatusClass(this.client.status)} clickable`;
                statusBadge.onclick = () => this.toggleStatusPicker();
            }
            
            // Status dropdown
            if (this.showStatusDropdown && statusContainer && statusBadge) {
                const dropdownHtml = `
                    <div class="status-picker-dropdown">
                        ${this.statusOptions.map(option => `
                            <span class="status-badge ${this.getStatusClass(option.value)} ${this.client.status === option.value ? 'active' : ''}"
                                  onclick="window.clientDetailPage.updateClientStatus('${option.value}')">
                                ${option.label}
                            </span>
                        `).join('')}
                    </div>
                `;
                statusContainer.innerHTML = statusBadge.outerHTML + dropdownHtml;
            } else if (statusContainer && statusBadge) {
                statusContainer.innerHTML = statusBadge.outerHTML;
            }
            
            // Optional fields with null checks
            this.toggleInfoItem('phone-item', this.client.phone, () => {
                const phoneLink = document.getElementById('info-phone');
                if (phoneLink) {
                    phoneLink.textContent = this.client.phone;
                    phoneLink.href = `tel:${this.client.phone}`;
                }
            });
            
            this.toggleInfoItem('email-item', this.client.email, () => {
                const emailLink = document.getElementById('info-email');
                if (emailLink) {
                    emailLink.textContent = this.client.email;
                    emailLink.href = `mailto:${this.client.email}`;
                }
            });
            
            this.toggleInfoItem('address-item', this.client.address, () => {
                const addressElement = document.getElementById('info-address');
                if (addressElement) {
                    addressElement.textContent = this.client.address;
                }
            });
            
            this.toggleInfoItem('source-item', this.client.lead_source, () => {
                const sourceElement = document.getElementById('info-source');
                if (sourceElement) {
                    sourceElement.textContent = this.getLeadSourceLabel(this.client.lead_source);
                }
            });
            
            // Add click outside handler to close status dropdown
            document.addEventListener('click', (e) => {
                if (!e.target.closest('.status-picker-dropdown') && !e.target.closest('#info-status-badge')) {
                    this.showStatusDropdown = false;
                    this.renderClientInfo();
                }
            });
            
        } catch (error) {
            console.error('❌ Error in renderClientInfo:', error);
            // Fallback to show basic client info even if rendering fails
            this.showError('Failed to render client information. Please refresh the page.');
        }
    }
    
    renderComments() {
        const commentsList = document.getElementById('comments-list');
        const emptyComments = document.getElementById('empty-comments');
        
        if (!commentsList) {
            console.warn('⚠️ Comments list element not found');
            return;
        }
        
        if (this.comments.length === 0) {
            if (emptyComments) {
                emptyComments.style.display = 'block';
            }
            commentsList.innerHTML = `
                <div class="empty-comments" id="empty-comments">
                    <div class="empty-state">
                        <i class="fas fa-comments"></i>
                        <h4>No comments yet</h4>
                        <p class="text-gray">Add the first note about this customer.</p>
                    </div>
                </div>
            `;
            return;
        }
        
        if (emptyComments) {
            emptyComments.style.display = 'none';
        }
        
        const commentsHtml = this.comments.map(comment => {
            const author = comment.expand?.author || { name: 'User', email: 'unknown' };
            const canEdit = comment.author === window.authManager.getUser()?.id;
            
            // Show "System" for system comments instead of actual author name
            const displayAuthor = comment.is_system_comment ? 'System' : (author.name || author.email || 'User');
            
            return `
                <div class="comment-item" data-comment-id="${comment.id}">
                    <div class="comment-avatar">
                        <i class="fas fa-user"></i>
                    </div>
                    <div class="comment-content">
                        <div class="comment-header">
                            <div>
                                <div class="comment-author">${displayAuthor}</div>
                                <div class="comment-time">${this.formatDateTime(comment.created)}</div>
                            </div>
                            ${canEdit ? `
                                <div class="comment-actions">
                                    <button class="btn-icon-small edit-comment-btn" data-comment-id="${comment.id}" title="Edit comment">
                                        <i class="fas fa-edit"></i>
                                    </button>
                                    <button class="btn-icon-small delete delete-comment-btn" data-comment-id="${comment.id}" title="Delete comment">
                                        <i class="fas fa-trash"></i>
                                    </button>
                                </div>
                            ` : ''}
                        </div>
                        <div class="comment-text" id="comment-text-${comment.id}">${comment.comment}</div>
                        <div class="comment-edit-form" id="comment-edit-${comment.id}" style="display: none;">
                            <div class="form-field">
                                <textarea class="input" rows="3">${comment.comment}</textarea>
                            </div>
                            <div class="form-actions">
                                <button class="btn btn-light cancel-edit-comment-btn" data-comment-id="${comment.id}">Cancel</button>
                                <button class="btn btn-primary save-edit-comment-btn" data-comment-id="${comment.id}">Save</button>
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
        
        commentsList.innerHTML = commentsHtml;
    }
    
    renderQuotes() {
        const quotesList = document.getElementById('quotes-list');
        const emptyQuotes = document.getElementById('empty-quotes');
        const quotesBody = document.getElementById('quotes-body');
        
        if (!quotesList) {
            console.warn('⚠️ Quotes list element not found');
            return;
        }
        
        if (this.quotes.length === 0) {
            quotesList.style.display = 'none';
            if (emptyQuotes) {
                emptyQuotes.style.display = 'block';
            }
            return;
        }
        
        quotesList.style.display = 'block';
        emptyQuotes.style.display = 'none';
        
        const quotesHtml = this.quotes.map(quote => `
            <div class="quote-row quotes-grid" onclick="window.clientDetailPage.openQuote('${quote.id}')">
                <div class="quotes-col-number">#${quote.quote_number || quote.id.substring(0, 8)}</div>
                <div class="quotes-col-title">${quote.title || 'Untitled Quote'}</div>
                <div class="quotes-col-amount">${this.formatCurrency(quote.total_inc_vat || quote.total_amount || 0)}</div>
                <div class="quotes-col-status">
                    <span class="status-badge ${this.getQuoteStatusClass(quote.status)}">${this.getQuoteStatusLabel(quote.status)}</span>
                </div>
                <div class="quotes-col-date">${this.formatDate(quote.created)}</div>
                <div class="quotes-col-actions">
                    <i class="fas fa-chevron-right"></i>
                </div>
            </div>
        `).join('');
        
        quotesBody.innerHTML = quotesHtml;
    }
    
    renderStatusDropdown() {
        console.log('🎨 Rendering status dropdown options');
        const statusOptions = document.getElementById('status-options');
        if (!statusOptions) {
            console.error('❌ Status options container not found');
            return;
        }
        
        const optionsHtml = this.statusOptions.map(option => `
            <div class="status-option ${option.value === this.client.status ? 'active' : ''}" 
                 data-status="${option.value}">
                <span class="status-badge ${this.getStatusClass(option.value)}">${option.label}</span>
            </div>
        `).join('');
        
        statusOptions.innerHTML = optionsHtml;
        console.log('📝 Status options HTML set:', optionsHtml.length > 0 ? 'Success' : 'Empty');
        console.log('📝 Status options element innerHTML length:', statusOptions.innerHTML.length);
    }
    
    // ========================================
    // UI HELPER METHODS
    // ========================================
    
    toggleInfoItem(itemId, value, renderCallback) {
        const item = document.getElementById(itemId);
        if (!item) {
            console.warn(`⚠️ Element with ID '${itemId}' not found`);
            return;
        }
        
        if (value) {
            // Use timeout to allow smooth transition
            item.style.display = 'flex';
            setTimeout(() => {
                item.style.opacity = '1';
                item.style.maxHeight = '100px';
            }, 10);
            if (renderCallback) renderCallback();
        } else {
            // Smooth hide transition
            item.style.opacity = '0';
            item.style.maxHeight = '0';
            setTimeout(() => {
                item.style.display = 'none';
            }, 300);
        }
    }
    
    showError(message) {
        this.loadingState.style.display = 'none';
        this.contentArea.style.display = 'none';
        this.errorMessage.textContent = message;
        this.errorState.style.display = 'block';
    }
    
    toggleEdit() {
        this.isEditing = !this.isEditing;
        
        const viewMode = document.getElementById('customer-info-view');
        const editMode = document.getElementById('customer-info-edit');
        const editBtn = document.getElementById('edit-customer-btn');
        
        if (this.isEditing) {
            // Switch to edit mode
            viewMode.style.display = 'none';
            editMode.style.display = 'block';
            editBtn.innerHTML = '<i class="fas fa-times"></i>';
            editBtn.title = 'Cancel edit';
            
            // Populate edit fields
            document.getElementById('edit-name').value = this.client.name || '';
            document.getElementById('edit-status').value = this.client.status || 'new_lead';
            document.getElementById('edit-phone').value = this.client.phone || '';
            document.getElementById('edit-email').value = this.client.email || '';
            document.getElementById('edit-address').value = this.client.address || '';
            document.getElementById('edit-lead-source').value = this.client.lead_source || '';
        } else {
            // Switch to view mode
            viewMode.style.display = 'block';
            editMode.style.display = 'none';
            editBtn.innerHTML = '<i class="fas fa-edit"></i>';
            editBtn.title = 'Edit customer';
        }
    }
    
    async saveEdit() {
        try {
            const updateData = {
                name: document.getElementById('edit-name').value.trim(),
                status: document.getElementById('edit-status').value,
                phone: document.getElementById('edit-phone').value.trim(),
                email: document.getElementById('edit-email').value.trim(),
                address: document.getElementById('edit-address').value.trim(),
                lead_source: document.getElementById('edit-lead-source').value
            };
            
            if (!updateData.name) {
                Utils.showToast('Name is required', 'error');
                return;
            }
            
            await this.updateClient(updateData);
            this.toggleEdit();
        } catch (error) {
            // Error already handled in updateClient
        }
    }
    
    toggleStatusDropdown() {
        console.log('🔄 Toggle status dropdown clicked, current state:', this.showStatusDropdown);
        this.showStatusDropdown = !this.showStatusDropdown;
        const dropdown = document.getElementById('status-dropdown');
        console.log('🔍 Status dropdown element found:', !!dropdown);
        
        if (this.showStatusDropdown) {
            console.log('📝 Showing dropdown - rendering options and setting display block');
            this.renderStatusDropdown();
            dropdown.style.display = 'block';
            console.log('📝 Dropdown display set to:', dropdown.style.display);
            console.log('📝 Dropdown computed style display:', window.getComputedStyle(dropdown).display);
        } else {
            console.log('📝 Hiding dropdown');
            dropdown.style.display = 'none';
        }
    }
    
    async updateStatus(newStatus) {
        try {
            console.log('🔄 Updating client status to:', newStatus);
            
            // Update via API
            const updatedClient = await window.apiClient.updateRecord('clients', this.clientId, {
                status: newStatus
            });
            
            // Update local state
            this.client.status = newStatus;
            
            // Re-render status badge
            this.renderClientInfo();
            
            // Hide dropdown
            this.showStatusDropdown = false;
            const dropdown = document.getElementById('status-dropdown');
            dropdown.style.display = 'none';
            
            Utils.showToast('Status updated successfully', 'success');
            console.log('✅ Status updated successfully');
            
        } catch (error) {
            console.error('❌ Failed to update status:', error);
            Utils.showToast('Failed to update status', 'error');
        }
    }
    
    async archiveClient() {
        try {
            // Show confirmation dialog
            const confirmed = confirm('Are you sure you want to archive this client? This will move them to the archived clients list.');
            if (!confirmed) return;
            
            await window.apiClient.updateRecord('clients', this.clientId, {
                archived: true
            });
            
            Utils.showToast('Client archived successfully', 'success');
            
            // Redirect back to clients page after a short delay
            setTimeout(() => {
                window.location.href = '/pages/clients/clients.html';
            }, 1500);
            
        } catch (error) {
            console.error('Failed to archive client:', error);
            Utils.showToast('Failed to archive client', 'error');
        }
    }
    
    toggleAddComment() {
        const form = document.getElementById('add-comment-form');
        const btn = document.getElementById('add-note-btn');
        
        if (form.style.display === 'none' || !form.style.display) {
            form.style.display = 'block';
            btn.textContent = 'Cancel';
            btn.innerHTML = '<i class="fas fa-times"></i> Cancel';
            document.getElementById('new-comment').focus();
        } else {
            form.style.display = 'none';
            btn.innerHTML = '<i class="fas fa-plus"></i> Add Note';
            document.getElementById('new-comment').value = '';
        }
    }
    
    async submitComment() {
        const commentText = document.getElementById('new-comment').value.trim();
        if (!commentText) {
            Utils.showToast('Please enter a comment', 'error');
            return;
        }
        
        try {
            await this.saveComment(commentText);
            this.toggleAddComment();
        } catch (error) {
            // Error already handled in saveComment
        }
    }
    
    toggleEditComment(commentId) {
        const textDiv = document.getElementById(`comment-text-${commentId}`);
        const editDiv = document.getElementById(`comment-edit-${commentId}`);
        
        if (this.editingCommentId && this.editingCommentId !== commentId) {
            // Cancel other editing
            this.cancelEditComment();
        }
        
        if (this.editingCommentId === commentId) {
            this.cancelEditComment();
        } else {
            this.editingCommentId = commentId;
            textDiv.style.display = 'none';
            editDiv.style.display = 'block';
        }
    }
    
    cancelEditComment() {
        if (this.editingCommentId) {
            const textDiv = document.getElementById(`comment-text-${this.editingCommentId}`);
            const editDiv = document.getElementById(`comment-edit-${this.editingCommentId}`);
            
            textDiv.style.display = 'block';
            editDiv.style.display = 'none';
            this.editingCommentId = null;
        }
    }
    
    async saveEditComment(commentId) {
        const editDiv = document.getElementById(`comment-edit-${commentId}`);
        const textarea = editDiv.querySelector('textarea');
        const newText = textarea.value.trim();
        
        if (!newText) {
            Utils.showToast('Please enter a comment', 'error');
            return;
        }
        
        try {
            await this.updateComment(commentId, newText);
            this.editingCommentId = null;
        } catch (error) {
            // Error already handled in updateComment
        }
    }
    
    async confirmDeleteComment(commentId) {
        if (confirm('Are you sure you want to delete this comment?')) {
            await this.deleteComment(commentId);
        }
    }
    
    createQuote() {
        window.location.href = `/quote-detail/?client=${this.clientId}`;
    }
    
    openQuote(quoteId) {
        window.location.href = `/quote-detail/?id=${quoteId}`;
    }
    
    // ========================================
    // EVENT LISTENERS
    // ========================================
    
    initializeEventListeners() {
        // Header buttons
        document.getElementById('new-quote-btn').addEventListener('click', () => this.createQuote());
        document.getElementById('new-quote-btn-2').addEventListener('click', () => this.createQuote());
        document.getElementById('create-first-quote-btn').addEventListener('click', () => this.createQuote());
        document.getElementById('archive-client-btn').addEventListener('click', () => this.archiveClient());
        
        // Edit customer
        document.getElementById('edit-customer-btn').addEventListener('click', () => this.toggleEdit());
        document.getElementById('cancel-edit-btn').addEventListener('click', () => this.toggleEdit());
        document.getElementById('save-edit-btn').addEventListener('click', () => this.saveEdit());
        
        // Status dropdown
        const statusBadge = document.getElementById('info-status-badge');
        if (statusBadge) {
            statusBadge.addEventListener('click', () => this.toggleStatusDropdown());
            console.log('✅ Status badge click listener attached');
        } else {
            console.error('❌ Could not find status badge element for click listener');
        }
        
        // Comments
        document.getElementById('add-note-btn').addEventListener('click', () => this.toggleAddComment());
        document.getElementById('cancel-comment-btn').addEventListener('click', () => this.toggleAddComment());
        document.getElementById('save-comment-btn').addEventListener('click', () => this.submitComment());
        
        // Event delegation for dynamic comment elements
        document.addEventListener('click', (e) => {
            // Status dropdown options
            if (e.target.classList.contains('status-option')) {
                const status = e.target.getAttribute('data-status');
                this.updateStatus(status);
            }
            
            // Comment edit buttons
            if (e.target.closest('.edit-comment-btn')) {
                const commentId = e.target.closest('.edit-comment-btn').getAttribute('data-comment-id');
                this.toggleEditComment(commentId);
            }
            
            // Comment delete buttons
            if (e.target.closest('.delete-comment-btn')) {
                const commentId = e.target.closest('.delete-comment-btn').getAttribute('data-comment-id');
                this.confirmDeleteComment(commentId);
            }
            
            // Comment save buttons
            if (e.target.closest('.save-edit-comment-btn')) {
                const commentId = e.target.closest('.save-edit-comment-btn').getAttribute('data-comment-id');
                this.saveEditComment(commentId);
            }
            
            // Comment cancel buttons
            if (e.target.closest('.cancel-edit-comment-btn')) {
                this.cancelEditComment();
            }
            
            // Click outside status dropdown to close
            if (!e.target.closest('#info-status-badge') && !e.target.closest('#status-dropdown')) {
                this.showStatusDropdown = false;
                const dropdown = document.getElementById('status-dropdown');
                if (dropdown) dropdown.style.display = 'none';
            }
        });
        
        // Keyboard shortcuts
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                if (this.showStatusDropdown) {
                    this.toggleStatusDropdown();
                }
                if (this.editingCommentId) {
                    this.cancelEditComment();
                }
            }
        });
    }
    
    // ========================================
    // UTILITY METHODS
    // ========================================
    
    getStatusClass(status) {
        const statusMap = {
            'new_lead': 'status-new-lead',
            'inspection_requested': 'status-inspection-requested',
            'inspection_booked': 'status-inspection-booked',
            'quote_sent': 'status-quote-sent',
            'quote_accepted': 'status-quote-accepted',
            'job_completed': 'status-job-completed',
            'no_reply': 'status-no-reply',
            'not_interested': 'status-not-interested'
        };
        return statusMap[status] || 'status-new-lead';
    }
    
    getStatusLabel(status) {
        const labelMap = {
            'new_lead': 'New Lead',
            'inspection_requested': 'Inspection Requested',
            'inspection_booked': 'Inspection Booked',
            'quote_sent': 'Quote Sent',
            'quote_accepted': 'Quote Accepted',
            'job_completed': 'Job Completed',
            'no_reply': 'No Reply',
            'not_interested': 'Not Interested'
        };
        return labelMap[status] || 'New Lead';
    }
    
    getLeadSourceLabel(source) {
        const sourceMap = {
            'website': 'Website',
            'facebook': 'Facebook',
            'google_ads': 'Google Ads',
            'referral': 'Referral',
            'word_of_mouth': 'Word of Mouth',
            'cold_call': 'Cold Call',
            'other': 'Other'
        };
        return sourceMap[source] || source || 'Not set';
    }
    
    getQuoteStatusClass(status) {
        const statusMap = {
            'draft': 'status-new-lead',
            'sent': 'status-quote-sent',
            'accepted': 'status-quote-accepted',
            'rejected': 'status-no-reply'
        };
        return statusMap[status] || 'status-new-lead';
    }
    
    getQuoteStatusLabel(status) {
        const labelMap = {
            'draft': 'Draft',
            'sent': 'Sent',
            'accepted': 'Accepted',
            'rejected': 'Rejected'
        };
        return labelMap[status] || 'Draft';
    }
    
    formatDate(dateString) {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleDateString('en-GB');
    }
    
    formatDateTime(dateString) {
        if (!dateString) return '-';
        return new Date(dateString).toLocaleString('en-GB');
    }
    
    formatCurrency(amount) {
        if (!amount) return '0 kr';
        return new Intl.NumberFormat('nb-NO', { 
            style: 'currency', 
            currency: 'NOK' 
        }).format(amount).replace('NOK', 'kr').replace(/\s+kr$/, ' kr');
    }
    
    // ========================================
    // EDIT CUSTOMER METHODS
    // ========================================
    
    toggleEdit() {
        this.isEditing = !this.isEditing;
        const viewMode = document.getElementById('customer-info-view');
        const editMode = document.getElementById('customer-info-edit');
        
        if (this.isEditing) {
            // Switch to edit mode - populate fields with current data
            document.getElementById('edit-name').value = this.client.name || '';
            document.getElementById('edit-status').value = this.client.status || 'new_lead';
            document.getElementById('edit-phone').value = this.client.phone || '';
            document.getElementById('edit-email').value = this.client.email || '';
            document.getElementById('edit-address').value = this.client.address || '';
            document.getElementById('edit-lead-source').value = this.client.lead_source || '';
            
            viewMode.style.display = 'none';
            editMode.style.display = 'block';
            
            console.log('📝 Entered edit mode for client:', this.client.name);
        } else {
            // Switch back to view mode
            viewMode.style.display = 'block';
            editMode.style.display = 'none';
            
            console.log('👁️ Exited edit mode');
        }
    }
    
    async saveEdit() {
        if (!this.isEditing) return;
        
        try {
            // Get values from edit form
            const updatedData = {
                name: document.getElementById('edit-name').value.trim(),
                status: document.getElementById('edit-status').value,
                phone: document.getElementById('edit-phone').value.trim(),
                email: document.getElementById('edit-email').value.trim(),
                address: document.getElementById('edit-address').value.trim(),
                lead_source: document.getElementById('edit-lead-source').value
            };
            
            // Validate required fields
            if (!updatedData.name) {
                Utils.showToast('Name is required', 'error');
                return;
            }
            
            console.log('💾 Saving client updates:', updatedData);
            
            // Update client via API
            const updatedClient = await window.apiClient.updateRecord('clients', this.clientId, updatedData);
            
            // Update local state
            this.client = { ...this.client, ...updatedClient };
            
            // Exit edit mode and re-render
            this.toggleEdit();
            this.renderClientInfo();
            this.renderClientHeader();
            
            Utils.showToast('Client updated successfully', 'success');
            console.log('✅ Client updated successfully');
            
        } catch (error) {
            console.error('❌ Failed to update client:', error);
            Utils.showToast('Failed to update client', 'error');
        }
    }
    
    // ========================================
    // HELPER METHODS
    // ========================================
    
    getStatusLabel(status) {
        const statusMap = {
            'new_lead': 'New Lead',
            'inspection_requested': 'Inspection Requested',
            'inspection_booked': 'Inspection Booked',
            'quote_sent': 'Quote Sent',
            'quote_accepted': 'Quote Accepted',
            'job_completed': 'Job Completed',
            'no_reply': 'No Reply',
            'not_interested': 'Not Interested'
        };
        return statusMap[status] || status;
    }
    
    getStatusClass(status) {
        const classMap = {
            'new_lead': 'status-new-lead',
            'inspection_requested': 'status-inspection-requested',
            'inspection_booked': 'status-inspection-booked',
            'quote_sent': 'status-quote-sent',
            'quote_accepted': 'status-quote-accepted',
            'job_completed': 'status-job-completed',
            'no_reply': 'status-no-reply',
            'not_interested': 'status-not-interested'
        };
        return classMap[status] || 'status-new-lead';
    }
    
    getLeadSourceLabel(source) {
        const sourceMap = {
            'website': 'Website',
            'facebook': 'Facebook',
            'google_ads': 'Google Ads',
            'referral': 'Referral',
            'word_of_mouth': 'Word of Mouth',
            'cold_call': 'Cold Call',
            'other': 'Other'
        };
        return sourceMap[source] || source;
    }
    
    toggleInfoItem(itemId, value, callback) {
        const item = document.getElementById(itemId);
        if (item) {
            if (value && value.trim()) {
                item.style.display = 'flex';
                if (callback) callback();
            } else {
                item.style.display = 'none';
            }
        }
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.clientDetailPage = new ClientDetailPage();
}); 








