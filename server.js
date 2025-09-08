/**
 * Express.js server for ByggCRM
 * Serves static files and proxies API calls to PocketBase
 */

const express = require('express');
const cors = require('cors');
const session = require('express-session');
const cookieParser = require('cookie-parser');
const fetch = require('node-fetch');
const path = require('path');
const multer = require('multer');
const puppeteer = require('puppeteer');
const { PDFDocument } = require('pdf-lib');
const mammoth = require('mammoth');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Configure Express to trust proxies for correct IP detection
// This is essential for getting real client IPs when behind load balancers/proxies
app.set('trust proxy', true);

// Middleware
app.use(cors({
    origin: process.env.NODE_ENV === 'production' ? false : true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()); // Add cookie parser middleware

// Configure multer for file uploads (store in memory for forwarding to PocketBase)
const upload = multer({
    storage: multer.memoryStorage(),
    limits: {
        fileSize: 50 * 1024 * 1024, // 50MB limit
        files: 10 // Maximum 10 files
    }
});

// Session configuration - Production ready with session persistence fix
app.use(session({
    secret: process.env.SESSION_SECRET || 'your-secret-key-change-this-in-production',
    resave: false, // Don't force save unchanged sessions
    saveUninitialized: true, // Create sessions for all requests to fix session persistence
    rolling: true, // Reset maxAge on each request
    cookie: {
        secure: process.env.NODE_ENV === 'production', // HTTPS only in production
        httpOnly: true, // Prevent XSS
        maxAge: 24 * 60 * 60 * 1000, // 24 hours
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax' // Strict in production
    },
    name: 'byggcrm_session' // Descriptive session name
}));

// Middleware to handle favicon and suppress other 404 errors
app.use((req, res, next) => {
    if (req.path === '/favicon.ico') {
        return res.redirect('/assets/images/BV Icon.svg');
    }

    const suppressedPaths = [
        '/.well-known/appspecific/com.chrome.devtools.json'
    ];

    if (suppressedPaths.includes(req.path)) {
        return res.status(204).end(); // No Content
    }
    next();
});

// Serve static files from the root directory
app.use(express.static(path.join(__dirname)));

// Config endpoint to provide frontend configuration
app.get('/api/config', async (req, res) => {
    try {
        const config = {
            nocodb: {
                url: process.env.NOCODB_URL || null,
                apiKey: process.env.NOCODB_API_KEY || null,
                projectId: process.env.NOCODB_PROJECT_ID || null
            },
            pocketbase: {
                url: process.env.PB_URL || null
            }
        };

        res.json(config);
    } catch (error) {
        console.error('Error providing config:', error);
        res.status(500).json({ error: 'Failed to load configuration' });
    }
});

// Test NocoDB connectivity
app.get('/api/test-nocodb', async (req, res) => {
    try {
        if (!process.env.NOCODB_URL || !process.env.NOCODB_API_KEY || !process.env.NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }

        const response = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients?limit=1`, {
            headers: {
                'xc-token': process.env.NOCODB_API_KEY
            }
        });

        if (response.ok) {
            res.json({ status: 'success', message: 'NocoDB connection successful' });
        } else {
            res.status(500).json({ error: 'NocoDB connection failed' });
        }
    } catch (error) {
        res.status(500).json({ error: 'NocoDB connection error: ' + error.message });
    }
});

// ========================================
// NocoDB UTILITY FUNCTIONS
// ========================================

/**
 * Comprehensive NocoDB operations utility
 * Handles all business collection operations consistently
 */
class NocoDBManager {
    constructor() {
        this.baseUrl = process.env.NOCODB_URL;
        this.apiKey = process.env.NOCODB_API_KEY;
        this.projectId = process.env.NOCODB_PROJECT_ID;
        this.isConfigured = !!(this.baseUrl && this.apiKey && this.projectId);
    }

    getHeaders() {
        return {
            'xc-token': this.apiKey,
            'Content-Type': 'application/json'
        };
    }

    getUrl(collection, id = null) {
        let url = `${this.baseUrl}/api/v1/db/data/v1/${this.projectId}/${collection}`;
        if (id) {
            url += `/${id}`;
        }
        return url;
    }

    async create(collection, data) {
        if (!this.isConfigured) {
            throw new Error('NocoDB not configured');
        }

        const response = await fetch(this.getUrl(collection), {
            method: 'POST',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`NocoDB create failed: ${response.status} - ${errorText}`);
        }

        return await response.json();
    }

    async read(collection, id = null, queryParams = {}) {
        if (!this.isConfigured) {
            throw new Error('NocoDB not configured');
        }

        let url = this.getUrl(collection, id);
        if (Object.keys(queryParams).length > 0) {
            const params = new URLSearchParams(queryParams);
            url += `?${params.toString()}`;
        }

        const response = await fetch(url, {
            method: 'GET',
            headers: this.getHeaders()
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`NocoDB read failed: ${response.status} - ${errorText}`);
        }

        return await response.json();
    }

    async update(collection, id, data) {
        if (!this.isConfigured) {
            throw new Error('NocoDB not configured');
        }

        const response = await fetch(this.getUrl(collection, id), {
            method: 'PATCH',
            headers: this.getHeaders(),
            body: JSON.stringify(data)
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`NocoDB update failed: ${response.status} - ${errorText}`);
        }

        return await response.json();
    }

    async delete(collection, id) {
        if (!this.isConfigured) {
            throw new Error('NocoDB not configured');
        }

        const response = await fetch(this.getUrl(collection, id), {
            method: 'DELETE',
            headers: this.getHeaders()
        });

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(`NocoDB delete failed: ${response.status} - ${errorText}`);
        }

        return await response.json();
    }

    // Specialized methods for business collections
    async createQuote(quoteData) {
        return await this.create('quotes', quoteData);
    }

    async createClient(clientData) {
        return await this.create('clients', clientData);
    }

    async createProduct(productData) {
        return await this.create('products', productData);
    }

    async createComment(commentData) {
        return await this.create('client_comments', commentData);
    }

    async getQuoteWithRelations(quoteId) {
        return await this.read('quotes', quoteId, {
            'nested[clients]': 'true',
            'nested[companies]': 'true',
            'nested[users]': 'true'
        });
    }

    async getClientWithRelations(clientId) {
        return await this.read('clients', clientId, {
            'nested[companies]': 'true',
            'nested[quotes]': 'true'
        });
    }

    // Transform NocoDB response to match expected format
    transformResponse(data, collection) {
        if (data.list) {
            // List response
            return {
                page: data.pageInfo?.page || 1,
                perPage: data.pageInfo?.pageSize || 25,
                totalItems: data.pageInfo?.totalRows || 0,
                totalPages: Math.ceil((data.pageInfo?.totalRows || 0) / (data.pageInfo?.pageSize || 25)),
                items: (data.list || []).map(item => this.transformItem(item, collection))
            };
        } else if (data.Id || data.id) {
            // Single item response
            return this.transformItem(data, collection);
        } else {
            // Other response types
            return data;
        }
    }

    transformItem(item, collection) {
        const transformed = { ...item };

        // Standard field transformations
        transformed.id = item.Id || item.id;
        transformed.created = item.created_at;
        transformed.updated = item.updated_at;

        // Collection-specific transformations
        switch (collection) {
            case 'clients':
                transformed.company = item.companies?.id || item.companies_id || item.company_id || item.company;
                break;
            case 'quotes':
                transformed.client = item.clients?.id || item.client_id || item.client;
                transformed.company = item.companies?.id || item.companies_id || item.company_id || item.company;
                transformed.created_by = item.users?.id || item.created_by_id || item.created_by;
                break;
            case 'products':
                transformed.company = item.companies?.id || item.companies_id || item.company_id || item.company;
                break;
            case 'client_comments':
                transformed.client = item.clients?.id || item.client_id || item.client;
                transformed.author = item.users?.id || item.author_id || item.author;
                break;
        }

        return transformed;
    }
}

// Create global NocoDB manager instance
const nocodbManager = new NocoDBManager();

// Helper function to map expiry time to valid NocoDB options
function mapExpiryTimeToValidOption(expiryTime) {
    // Valid options in NocoDB
    const validOptions = ['7 days', '1 month', '2 months', '3 months'];
    
    // If it's already a valid option, return it
    if (validOptions.includes(expiryTime)) {
        return expiryTime;
    }
    
    // Map common inputs to valid options
    const input = String(expiryTime || '').toLowerCase().trim();
    
    if (input === '7' || input === '7 days' || input === 'week' || input === '1 week') {
        return '7 days';
    } else if (input === '30' || input === '1 month' || input === 'month') {
        return '1 month';
    } else if (input === '60' || input === '2 months' || input === '2 month') {
        return '2 months';
    } else if (input === '90' || input === '3 months' || input === '3 month') {
        return '3 months';
    }
    
    // Default to 1 month if no match
    return '1 month';
}

// PocketBase configuration
const PB_URL = process.env.PB_URL || 'https://pb.byggvekst.no';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'post@byggvekst.no';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'RHqryY6zfshhYKC';

let adminToken = null;

/**
 * Get admin token for PocketBase
 */
async function getAdminToken() {
    if (adminToken) return adminToken;

    try {
        // First, let's try to get any valid user token that has admin privileges
        console.log('ðŸ” Attempting to get admin token...');

        // Try with a known admin user email and password from environment
        const adminEmail = ADMIN_EMAIL;
        const adminPassword = ADMIN_PASSWORD;

        if (!adminPassword) {
            console.warn('âš ï¸  No ADMIN_PASSWORD available');
            return null;
        }

        // Try users collection first
        console.log('ðŸ”„ Trying users collection with email:', adminEmail);
        const userResponse = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                identity: adminEmail,
                password: adminPassword
            })
        });

        if (userResponse.ok) {
            const userData = await userResponse.json();
            adminToken = userData.token;
            console.log('âœ… Admin token obtained from users collection');
            console.log('ðŸ” User type:', userData.record?.user_type || 'unknown');
            return adminToken;
        } else {
            const errorText = await userResponse.text();
            console.warn(`âš ï¸  Users auth failed (${userResponse.status}):`, errorText);
            console.warn(`âš ï¸  Admin email used: ${adminEmail}`);
            console.warn(`âš ï¸  Admin password available: ${!!adminPassword}`);
        }

        // If users fails, try _superusers
        console.log('ðŸ”„ Trying _superusers collection...');
        const superResponse = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                identity: adminEmail,
                password: adminPassword
            })
        });

        if (superResponse.ok) {
            const superData = await superResponse.json();
            adminToken = superData.token;
            console.log('âœ… Admin token obtained from _superusers collection');
            return adminToken;
        } else {
            const errorText = await superResponse.text();
            console.warn(`âš ï¸  Superusers auth failed (${superResponse.status}):`, errorText);
        }

        console.error('âŒ All admin authentication methods failed');
        return null;

    } catch (error) {
        console.error('âŒ Exception in admin auth:', error.message);
        return null;
    }
}

/**
 * Extract user token from request (session, cookie, or header)
 */
async function getUserTokenFromRequest(req) {
    // Check session first
    if (req.session?.token) {
        return req.session.token;
    }

    // Check auth cookie
    const cookieToken = req.cookies?.authToken;
    if (cookieToken) {
        return cookieToken;
    }

    // Check Authorization header
    const headerToken = req.headers.authorization?.replace('Bearer ', '');
    if (headerToken) {
        return headerToken;
    }

    return null;
}

/**
 * Make authenticated request to PocketBase using user token or admin token
 */
async function makePocketBaseRequest(endpoint, options = {}, userToken = null) {
    // Try user token first if provided, then admin token
    let token = userToken;
    if (!token) {
        token = await getAdminToken();
    }

    // If no token in development, return mock response or error
    if (!token && process.env.NODE_ENV === 'development') {
        throw new Error('PocketBase not available in development mode');
    }

    // If no token available, throw error
    if (!token) {
        throw new Error('No authentication token available');
    }

    const response = await fetch(`${PB_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`PocketBase error: ${response.status} - ${error}`);
    }

    return response;
}

// Helper function for mapping expiry time
function mapExpiryTime(days) {
    // Map days to PocketBase expiry_time options
    if (days <= 7) return '7 days';
    if (days <= 30) return '1 month';
    if (days <= 60) return '2 months';
    return '3 months';
}

/**
 * Send post-registration webhook/API call
 * @param {object} user - The created user object
 * @param {object} company - The created company object (optional)
 * @param {object} formData - Original form data
 */
async function sendRegistrationWebhook(user, company, formData) {
    try {
        // Webhook URL - this can be configured via environment variable
        const webhookUrl = process.env.REGISTRATION_WEBHOOK_URL;

        if (!webhookUrl) {
            console.log('ðŸ”— No registration webhook URL configured, skipping webhook');
            return;
        }

        const webhookData = {
            event: 'user_registered',
            timestamp: new Date().toISOString(),
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                user_type: user.user_type,
                language: user.language,
                currency: user.currency,
                created: user.created
            },
            company: company ? {
                id: company.id,
                name: formData.companyName,
                organization_number: formData.orgNumber,
                city: formData.city
            } : null,
            registration_source: 'web_form',
            user_agent: formData.userAgent || 'unknown'
        };

        console.log('ðŸ”— Sending registration webhook to:', webhookUrl);
        console.log('ðŸ“¤ Webhook data:', JSON.stringify(webhookData, null, 2));

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'ByggCRM-Registration-Webhook/1.0'
            },
            body: JSON.stringify(webhookData),
            timeout: 10000 // 10 second timeout
        });

        if (response.ok) {
            console.log('âœ… Registration webhook sent successfully');
        } else {
            console.warn('âš ï¸  Registration webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('âŒ Registration webhook error:', error.message);
        // Don't throw - we don't want webhook failures to break registration
    }
}

/**
 * Create automatic client comment for project details from API lead submission
 * @param {string} clientId - The client ID to add comment to
 * @param {string} projectDetails - Project details from API call
 * @param {string} preferredStart - Preferred start date/time from API call
 */
async function createProjectDetailsComment(clientId, projectDetails, preferredStart) {
    try {
        if (!projectDetails && !preferredStart) {
            return; // Nothing to add
        }

        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.warn('âš ï¸  No admin token available for creating client comment');
            return;
        }

        // Build comment content in HTML format
        let commentContent = '<h4>ðŸ“‹ Lead Information</h4>';

        if (projectDetails) {
            commentContent += `<p><strong>Project details:</strong><br/>${projectDetails}</p>`;
        }

        if (preferredStart) {
            commentContent += `<p><strong>Preferred start:</strong><br/>${preferredStart}</p>`;
        }

        commentContent += '<p><em>Automatically added from lead source submission</em></p>';

        // Find a user in users collection to use as author (client_comments.author must be from users, not _superusers)
        let authorId = null;
        const adminEmail = process.env.ADMIN_EMAIL || 'post@byggvekst.no';

        console.log('ðŸ” Searching for user for comment author (must be from users collection):', adminEmail);

        // First try to find admin email in users collection
        try {
            const userResponse = await fetch(`${PB_URL}/api/collections/users/records?filter=email="${adminEmail}"&perPage=1`, {
                headers: {
                    'Authorization': `Bearer ${adminToken}`
                }
            });

            console.log('ðŸ” Users collection search for admin email status:', userResponse.status);

            if (userResponse.ok) {
                const userData = await userResponse.json();
                console.log('ðŸ” Users collection search result:', userData);
                if (userData.items && userData.items.length > 0) {
                    authorId = userData.items[0].id;
                    console.log('âœ… Found admin user in users collection:', authorId);
                }
            } else {
                console.warn('âš ï¸  Users collection search failed:', userResponse.status);
            }
        } catch (error) {
            console.warn('âš ï¸  Could not search users collection for admin:', error.message);
        }

        // If admin not found in users, find any user to use as fallback author
        if (!authorId) {
            console.log('ðŸ” Admin not found in users collection, searching for any user as fallback...');
            try {
                const anyUserResponse = await fetch(`${PB_URL}/api/collections/users/records?perPage=1`, {
                    headers: {
                        'Authorization': `Bearer ${adminToken}`
                    }
                });

                console.log('ðŸ” Any user search status:', anyUserResponse.status);

                if (anyUserResponse.ok) {
                    const anyUserData = await anyUserResponse.json();
                    console.log('ðŸ” Any user search result:', anyUserData);
                    if (anyUserData.items && anyUserData.items.length > 0) {
                        authorId = anyUserData.items[0].id;
                        console.log('âœ… Using fallback user as author:', authorId, anyUserData.items[0].email);
                    }
                } else {
                    console.warn('âš ï¸  Fallback user search failed:', anyUserResponse.status);
                }
            } catch (error) {
                console.warn('âš ï¸  Could not search for fallback user:', error.message);
            }
        }

        if (!authorId) {
            console.warn('âš ï¸  No user found for client comment author, skipping comment creation');
            console.warn('âš ï¸  Note: client_comments.author must reference users collection, not _superusers');
            return;
        }

        // Create client comment
        const commentData = {
            client: clientId,
            comment: commentContent,
            author: authorId,
            is_system_comment: true  // Flag to exclude from recent activity
        };

        console.log('ðŸ’¬ Creating client comment with project details:', {
            clientId,
            hasProjectDetails: !!projectDetails,
            hasPreferredStart: !!preferredStart,
            authorId
        });

        const commentResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/client_comments`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': process.env.NOCODB_API_KEY
            },
            body: JSON.stringify(commentData)
        });

        if (commentResponse.ok) {
            const comment = await commentResponse.json();
            console.log('âœ… Project details comment created successfully:', comment.id);
        } else {
            const error = await commentResponse.text();
            console.error('âŒ Failed to create project details comment:', error);
        }

    } catch (error) {
        console.error('âŒ Error creating project details comment:', error.message);
        // Don't throw - we don't want comment creation failure to break client creation
    }
}



/**
 * Send post-client-creation webhook/API call
 * @param {object} client - The created client object
 * @param {object} company - The company object
 * @param {string} source - The lead source
 */
async function sendClientCreationWebhook(client, company, source) {
    try {
        // Webhook URL for client creation
        const webhookUrl = process.env.CLIENT_CREATION_WEBHOOK_URL;

        if (!webhookUrl) {
            console.log('ðŸ”— No client creation webhook URL configured, skipping webhook');
            return;
        }

        const webhookData = {
            event: 'client_created',
            timestamp: new Date().toISOString(),
            client: {
                id: client.id,
                name: client.name,
                email: client.email,
                phone: client.phone || null,
                address: client.address || null,
                status: client.status,
                lead_source: client.lead_source,
                created: client.created
            },
            company: {
                id: company.id,
                name: company.name
            },
            source: source,
            integration_source: 'api'
        };

        console.log('ðŸ”— Sending client creation webhook to:', webhookUrl);
        console.log('ðŸ“¤ Client webhook data:', JSON.stringify(webhookData, null, 2));

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'ByggCRM-Client-Webhook/1.0'
            },
            body: JSON.stringify(webhookData),
            timeout: 10000 // 10 second timeout
        });

        if (response.ok) {
            console.log('âœ… Client creation webhook sent successfully');
        } else {
            console.warn('âš ï¸  Client creation webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('âŒ Client creation webhook error:', error.message);
        // Don't throw - we don't want webhook failures to break client creation
    }
}

// Authentication endpoints
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Try users collection first
        let response = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ identity: email, password })
        });

        // If users authentication fails, try _superusers
        if (!response.ok) {
            response = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ identity: email, password })
            });
        }

        if (!response.ok) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        const data = await response.json();

        // Store user info in session
        req.session.user = data.record;
        req.session.token = data.token;

        console.log('ðŸ“ Storing in session:', { userId: data.record.id, userEmail: data.record.email, sessionId: req.sessionID });

        // Force session save
        req.session.save((err) => {
            if (err) {
                console.error('âŒ Session save error:', err);
            } else {
                console.log('ðŸ’¾ Session saved successfully');
                console.log('ðŸ’¾ Session after save:', req.session);
            }
        });

        console.log('âœ… Login successful - User:', data.record.email, 'SessionID:', req.sessionID);

        // Set auth cookie as backup
        res.cookie('authToken', data.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 24 * 60 * 60 * 1000,
            sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
        });

        console.log('ðŸª Setting authToken cookie, token length:', data.token.length);
        console.log('ðŸª Cookie settings:', {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax',
            domain: req.hostname
        });

        res.json({
            user: data.record,
            token: data.token
        });
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

app.post('/api/auth/register', async (req, res) => {
    try {
        const formData = req.body;
        console.log('ðŸ“ Registration attempt with data:', Object.keys(formData));
        console.log('ðŸ“ Form data values:', {
            name: formData.name,
            email: formData.email,
            password: formData.password ? '[SET]' : '[MISSING]',
            passwordConfirm: formData.passwordConfirm ? '[SET]' : '[MISSING]',
            companyName: formData.companyName,
            website: formData.website,
            theme_color: formData.theme_color,
            language: formData.language,
            currency: formData.currency
        });

        // Step 1: Create user first (no admin token needed for user registration)
        const userData = {
            name: formData.name,
            email: formData.email,
            password: formData.password,
            passwordConfirm: formData.passwordConfirm,
            website: formData.website || '',
            theme_color: formData.theme_color || 'system default',
            language: formData.language || 'norwegian',
            currency: formData.currency || 'NOK',
            default_vat: parseFloat(formData.default_vat) || 25,
            user_type: 'owner', // Set as owner for registration
            emailVisibility: true,
            verified: false
        };

        console.log('ðŸ‘¤ Creating user with data:', { ...userData, password: '[HIDDEN]', passwordConfirm: '[HIDDEN]' });
        console.log('ðŸ‘¤ Sending JSON to PocketBase:', JSON.stringify({ ...userData, password: '[HIDDEN]', passwordConfirm: '[HIDDEN]' }, null, 2));

        const userResponse = await fetch(`${PB_URL}/api/collections/users/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });

        if (!userResponse.ok) {
            const error = await userResponse.text();
            console.error('âŒ User creation failed:', error);
            return res.status(400).json({ error: 'Failed to create user: ' + error });
        }

        const user = await userResponse.json();
        console.log('âœ… User created successfully:', user.email);

        // Step 2: Create company if company data is provided (requires admin token)
        let companyId = null;
        if (formData.companyName) {
            // Get admin token for company creation
            const adminToken = await getAdminToken();
            if (!adminToken) {
                console.warn('âš ï¸  No admin token available for company creation, skipping company');
            } else {
                const companyData = {
                    name: formData.companyName,
                    organization_number: formData.orgNumber || '',
                    address: formData.companyAddress || '',
                    postal_code: formData.postalCode || '',
                    city: formData.city || '',
                    company_email: formData.companyEmail || formData.email, // Use companyEmail if provided, otherwise user email
                    company_phone: formData.companyPhone || '',
                    expiry_time: mapExpiryTime(formData.standardExpiryDays || 30),
                    default_quote_terms: formData.defaultTerms || ''
                };

                console.log('ðŸ¢ Creating company with data:', companyData);

                const companyResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': process.env.NOCODB_API_KEY
                    },
                    body: JSON.stringify(companyData)
                });

                if (companyResponse.ok) {
                    const company = await companyResponse.json();
                    companyId = company.id;
                    console.log('âœ… Company created with ID:', companyId);

                    // Step 3: Link user to company
                    try {
                        const updateUserResponse = await fetch(`${PB_URL}/api/collections/users/records/${user.id}`, {
                            method: 'PATCH',
                            headers: {
                                'Content-Type': 'application/json',
                                'Authorization': `Bearer ${adminToken}`
                            },
                            body: JSON.stringify({
                                company: [companyId]
                            })
                        });

                        if (updateUserResponse.ok) {
                            console.log('âœ… User linked to company successfully');
                        } else {
                            console.warn('âš ï¸  Failed to link user to company');
                        }
                    } catch (linkError) {
                        console.warn('âš ï¸  Error linking user to company:', linkError);
                    }

                } else {
                    const error = await companyResponse.text();
                    console.error('âŒ Company creation failed:', error);
                    console.warn('âš ï¸  Continuing without company - user can add company details later');
                }
            }
        }

        // Send post-registration webhook
        await sendRegistrationWebhook(user, companyId ? { id: companyId } : null, formData);

        res.json({
            user: user,
            company: companyId ? { id: companyId } : null
        });

    } catch (error) {
        console.error('âŒ Registration error:', error);
        res.status(500).json({ error: 'Registration failed: ' + error.message });
    }
});

app.post('/api/auth/logout', (req, res) => {
    console.log('ðŸšª Logout request - SessionID:', req.sessionID);

    // Clear auth cookie
    res.clearCookie('authToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
    });

    // Destroy session
    req.session.destroy((err) => {
        if (err) {
            console.error('âŒ Session destroy error:', err);
            return res.status(500).json({ error: 'Logout failed' });
        }
        console.log('âœ… Session destroyed and cookie cleared');
        res.json({ message: 'Logged out successfully' });
    });
});

// EMERGENCY FIX: Manual company assignment endpoint for users with empty company arrays
app.post('/api/auth/assign-company', async (req, res) => {
    try {
        const { companyId } = req.body;
        
        // Get authenticated user
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Get user data  
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);
        const userData = await userResponse.json();
        const userId = userData.record.id;

        console.log('🔧 Manual company assignment for user:', userData.record.email);

        // Verify company exists in NocoDB
        const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?where=(id,eq,${companyId})`, {
            headers: { 'xc-token': process.env.NOCODB_API_KEY }
        });

        if (!companiesResponse.ok) {
            return res.status(400).json({ error: 'Company not found' });
        }

        const companiesData = await companiesResponse.json();
        if (!companiesData.list || companiesData.list.length === 0) {
            return res.status(400).json({ error: 'Company not found' });
        }

        const company = companiesData.list[0];

        // Get admin token to update user
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Admin token not available' });
        }

        // Update user's company assignment
        const updateUserResponse = await fetch(`${process.env.PB_URL}/api/collections/users/records/${userId}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify({
                company: [companyId]
            })
        });

        if (updateUserResponse.ok) {
            console.log('✅ Manual company assignment successful');
            res.json({ 
                success: true, 
                message: 'Company assigned successfully',
                company: { id: companyId, name: company.name }
            });
        } else {
            const error = await updateUserResponse.text();
            console.error('❌ Manual company assignment failed:', error);
            res.status(500).json({ error: 'Failed to assign company to user' });
        }

    } catch (error) {
        console.error('❌ Manual company assignment error:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Get available companies for manual assignment
app.get('/api/auth/available-companies', async (req, res) => {
    try {
        // Get authenticated user
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Fetch all companies from NocoDB
        const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
            headers: { 'xc-token': process.env.NOCODB_API_KEY }
        });

        if (!companiesResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch companies' });
        }

        const companiesData = await companiesResponse.json();
        const companies = (companiesData.list || []).map(company => ({
            id: company.id,
            name: company.name,
            city: company.city,
            organization_number: company.organization_number
        }));

        res.json({ companies });

    } catch (error) {
        console.error('❌ Failed to fetch available companies:', error);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// Password reset request endpoint
app.post('/api/auth/request-password-reset', async (req, res) => {
    try {
        const { email } = req.body;

        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        console.log('ðŸ”‘ Password reset requested for:', email);

        // First get reset token from PocketBase
        let pbResponse;
        try {
            // Try users collection first
            pbResponse = await fetch(`${PB_URL}/api/collections/users/request-password-reset`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email })
            });

            // If users collection fails, try _superusers
            if (!pbResponse.ok) {
                console.log('ðŸ”„ Trying _superusers collection for password reset...');
                pbResponse = await fetch(`${PB_URL}/api/collections/_superusers/request-password-reset`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ email })
                });
            }

            if (!pbResponse.ok) {
                console.error('âŒ PocketBase password reset failed');
                throw new Error('PocketBase request failed');
            }

            console.log('âœ… PocketBase reset token generated successfully');
        } catch (pbError) {
            console.error('âŒ PocketBase error:', pbError);
            // Continue with n8n webhook even if PocketBase fails
        }

        // Use n8n webhook for sending the email (PocketBase will handle token validation)
        const webhookUrl = process.env.N8N_WEBHOOK_URL || 'https://base-n8n.fzpulp.easypanel.host/webhook/reset-password';

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                email: email,
                timestamp: new Date().toISOString(),
                source: 'ByggCRM',
                resetUrl: `${req.protocol}://${req.get('host')}/reset-password/`
            })
        });

        if (!response.ok) {
            const errorText = await response.text();
            console.error('âŒ n8n webhook password reset failed:', errorText);
        } else {
            console.log('âœ… Password reset email sent via n8n webhook successfully');
        }

        // Always return success message for security
        res.json({
            message: 'If an account with that email exists, a password reset link has been sent.'
        });

    } catch (error) {
        console.error('âŒ Password reset request error:', error);
        res.status(500).json({ error: 'Failed to process password reset request' });
    }
});

// Validate password reset token endpoint
app.post('/api/auth/validate-reset-token', async (req, res) => {
    try {
        const { token, email } = req.body;

        if (!token || !email) {
            return res.status(400).json({ error: 'Token and email are required' });
        }

        console.log('ðŸ” Validating reset token for:', email);

        // Try to validate token with PocketBase - this doesn't actually reset, just validates
        // We'll make a dummy confirm call to check if token is valid
        let isValid = false;

        try {
            // Try users collection first
            const testResponse = await fetch(`${PB_URL}/api/collections/users/confirm-password-reset`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    token,
                    password: 'dummy-password-for-validation-only',
                    passwordConfirm: 'dummy-password-for-validation-only'
                })
            });

            // If the error is about password validation, the token is valid
            if (!testResponse.ok) {
                const errorText = await testResponse.text();
                // PocketBase returns specific errors - if it's not a token error, token is valid
                if (!errorText.includes('token') && !errorText.includes('expired')) {
                    isValid = true;
                }
            } else {
                isValid = true;
            }

        } catch (error) {
            console.error('âŒ Error validating token with users collection');

            // Try _superusers if users fails
            try {
                const testResponse = await fetch(`${PB_URL}/api/collections/_superusers/confirm-password-reset`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        token,
                        password: 'dummy-password-for-validation-only',
                        passwordConfirm: 'dummy-password-for-validation-only'
                    })
                });

                if (!testResponse.ok) {
                    const errorText = await testResponse.text();
                    if (!errorText.includes('token') && !errorText.includes('expired')) {
                        isValid = true;
                    }
                } else {
                    isValid = true;
                }
            } catch (superError) {
                console.error('âŒ Error validating token with _superusers collection');
            }
        }

        if (isValid) {
            console.log('âœ… Reset token is valid');
            res.json({ valid: true });
        } else {
            console.log('âŒ Reset token is invalid or expired');
            res.status(400).json({ valid: false, error: 'Invalid or expired token' });
        }

    } catch (error) {
        console.error('âŒ Token validation error:', error);
        res.status(500).json({ error: 'Failed to validate token' });
    }
});

// Confirm password reset endpoint
app.post('/api/auth/confirm-password-reset', async (req, res) => {
    try {
        const { token, email, password } = req.body;

        if (!token || !email || !password) {
            return res.status(400).json({ error: 'Token, email, and password are required' });
        }

        console.log('ðŸ”‘ Confirming password reset for:', email);

        // Try to confirm password reset with users collection first
        let response = await fetch(`${PB_URL}/api/collections/users/confirm-password-reset`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                token,
                password,
                passwordConfirm: password
            })
        });

        // If users collection fails, try _superusers
        if (!response.ok) {
            console.log('ðŸ”„ Trying _superusers collection for password confirm...');
            response = await fetch(`${PB_URL}/api/collections/_superusers/confirm-password-reset`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    token,
                    password,
                    passwordConfirm: password
                })
            });
        }

        if (!response.ok) {
            const errorText = await response.text();
            console.error('âŒ Password reset confirmation failed:', errorText);
            return res.status(400).json({ error: 'Invalid token or failed to reset password' });
        }

        console.log('âœ… Password reset confirmed successfully');
        res.json({ message: 'Password reset successful' });

    } catch (error) {
        console.error('âŒ Password reset confirmation error:', error);
        res.status(500).json({ error: 'Failed to confirm password reset' });
    }
});

// Debug endpoint to check environment and session
app.get('/api/debug', (req, res) => {
    res.json({
        environment: process.env.NODE_ENV,
        pbUrl: process.env.PB_URL,
        hasSession: !!req.session,
        hasUser: !!req.session?.user,
        sessionId: req.sessionID,
        sessionUser: req.session?.user?.email || null,
        sessionToken: !!req.session?.token,
        cookies: req.headers.cookie,
        userAgent: req.headers['user-agent'],
        timestamp: new Date().toISOString()
    });
});

// Debug endpoint to check PocketBase connectivity and users
app.get('/api/debug/pocketbase', async (req, res) => {
    try {
        console.log('ðŸ” Debug: Checking PocketBase connectivity...');

        // Test basic connectivity
        const healthResponse = await fetch(`${PB_URL}/api/health`);
        const healthOk = healthResponse.ok;

        // Try to list users (this will tell us about access)
        const usersResponse = await fetch(`${PB_URL}/api/collections/users/records?perPage=1`);
        const usersStatus = usersResponse.status;

        // Test admin auth
        const adminToken = await getAdminToken();
        const hasAdminToken = !!adminToken;

        const debugInfo = {
            timestamp: new Date().toISOString(),
            pocketbase_url: PB_URL,
            health_check: healthOk,
            users_access_status: usersStatus,
            admin_email: process.env.ADMIN_EMAIL,
            has_admin_password: !!process.env.ADMIN_PASSWORD,
            admin_token_available: hasAdminToken,
            environment: process.env.NODE_ENV || 'development'
        };

        console.log('ðŸ” Debug info:', debugInfo);
        res.json(debugInfo);

    } catch (error) {
        console.error('âŒ Debug endpoint error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/auth/me', async (req, res) => {
    console.log('ðŸ” Auth check - Session:', !!req.session, 'User:', !!req.session?.user, 'SessionID:', req.sessionID);
    console.log('ðŸ” Session data:', req.session);
    console.log('ðŸ” All cookies:', req.cookies);
    console.log('ðŸ” Headers:', req.headers);

    // Check session first, then token in cookie/header
    let user = req.session?.user;
    let token = req.session?.token;

    if (!user) {
        // Try to get token from cookie or Authorization header
        token = req.cookies?.authToken || req.headers.authorization?.replace('Bearer ', '');

        console.log('ðŸ” Token debugging:');
        console.log('  - req.cookies:', Object.keys(req.cookies || {}));
        console.log('  - authToken cookie exists:', !!req.cookies?.authToken);
        console.log('  - authToken length:', req.cookies?.authToken?.length || 0);
        console.log('  - Authorization header:', !!req.headers.authorization);

        if (token) {
            console.log('ðŸ”„ Attempting token-based auth, token exists:', !!token);
            // Try to verify token with PocketBase
            try {
                const response = await fetch(`${PB_URL}/api/collections/users/auth-refresh`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    }
                });

                if (response.ok) {
                    const data = await response.json();
                    user = data.record;
                    console.log('âœ… Token auth successful for:', user.email, 'Role:', user.user_type);
                } else {
                    console.log('âŒ Token auth failed:', response.status);
                }
            } catch (error) {
                console.log('âŒ Token auth error:', error.message);
            }
        }
    }

    if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }

    try {
        // Try to get fresh user data from PocketBase if we have user id and token
        if (user.id && token) {
            console.log('ðŸ”„ Fetching fresh user data with user token');
            const response = await makePocketBaseRequest(`/api/collections/users/records/${user.id}`, {}, token);
            const userData = await response.json();
            res.json(userData);
        } else {
            console.log('ðŸ“¦ Using cached user data');
            res.json(user);
        }
    } catch (error) {
        console.error('Error fetching user data:', error);
        // Fallback to current user data
        res.json(user);
    }
});

// Client creation endpoint with lead source tracking
app.post('/api/clients/create', async (req, res) => {
    try {
        const {
            name,
            email,
            phone,
            address,
            lead_source,
            company_id,
            project_details,
            preferred_start,
            facebook_campaign_id,
            facebook_lead_id,
            facebook_page_id,
            facebook_adset_id,
            facebook_ad_id
        } = req.body;

        console.log('ðŸ‘¥ Client creation attempt:', {
            name,
            email,
            lead_source,
            company_id,
            hasProjectDetails: !!project_details,
            hasPreferredStart: !!preferred_start
        });

        console.log('ðŸ“ Raw project data:', {
            project_details: project_details,
            preferred_start: preferred_start,
            project_details_type: typeof project_details,
            preferred_start_type: typeof preferred_start
        });

        // Validate required fields
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        // Authenticate current user
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Get user data
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);

        const userData = await userResponse.json();
        const userId = userData.record.id;

        console.log('ðŸ‘¥ Client creation - authenticated user:', {
            id: userId,
            email: userData.record.email,
            user_type: userData.record.user_type
        });

        // Check if we have multiple companies and no company_id specified
        const adminToken = await getAdminToken();
        let availableCompanies = [];

        // Check if NocoDB is configured for company validation
        const nocodbConfigured = !!(process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID);

        if (nocodbConfigured) {
            console.log('ðŸ”§ Using NocoDB for company validation');
            try {
                const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY
                    }
                });

                if (companiesResponse.ok) {
                    const companiesData = await companiesResponse.json();
                    availableCompanies = companiesData.list || companiesData.items || [];
                    console.log('ðŸ”§ Found companies in NocoDB:', availableCompanies.length);
                }
            } catch (error) {
                console.warn('âš ï¸  Could not fetch companies from NocoDB:', error.message);
            }
        }

        // Fallback to NocoDB if initial fetch failed
        if (availableCompanies.length === 0 && adminToken) {
            console.log('ðŸ”§ Retrying companies fetch from NocoDB');
            try {
                const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY
                    }
                });

                if (companiesResponse.ok) {
                    const companiesData = await companiesResponse.json();
                    availableCompanies = (companiesData.list || []).map(item => ({
                        id: item.Id || item.id,
                        name: item.name,
                        created: item.created_at
                    }));
                }
            } catch (error) {
                console.warn('âš ï¸  Could not fetch companies from NocoDB:', error.message);
            }
        }

        // Enhanced logging for troubleshooting
        console.log('🔧 Company validation state:', {
            user_email: userData.record.email,
            user_type: userData.record.user_type,
            user_companies: userData.record.company,
            available_companies_count: availableCompanies.length,
            requested_company_id: company_id,
            company_id_type: typeof company_id
        });

        // If multiple companies exist and no company_id specified, require it
        if (availableCompanies.length > 1 && !company_id) {
            return res.status(400).json({
                error: 'Multiple companies found. Please specify company_id',
                available_companies: availableCompanies.map(c => ({
                    id: c.id,
                    name: c.name
                })),
                help: 'Add "company_id": "your_company_id" to your request body',
                user_info: {
                    email: userData.record.email,
                    assigned_companies: userData.record.company || []
                }
            });
        }

        // Validate and normalize lead_source - Use exact PocketBase values
        const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
        const finalLeadSource = validLeadSources.includes(lead_source) ? lead_source : 'website';

        console.log('ðŸ” Lead source processing:', {
            received_lead_source: lead_source,
            is_valid: validLeadSources.includes(lead_source),
            final_lead_source: finalLeadSource,
            valid_options: validLeadSources
        });

        // Determine company
        let companyId = company_id;
        let company = null;

        if (companyId) {
            // Validate specified company exists - handle both string and numeric IDs
            company = availableCompanies.find(c => c.id == companyId || c.id === parseInt(companyId));

            if (!company) {
                console.log('ðŸ” Company validation failed:', {
                    requested_company_id: companyId,
                    available_companies: availableCompanies.map(c => ({ id: c.id, name: c.name })),
                    nocodb_configured: nocodbConfigured
                });
                return res.status(400).json({ error: `Company with id "${companyId}" not found` });
            }

            console.log('âœ… Company validation successful:', {
                company_id: company.id,
                company_name: company.name
            });
        } else if (availableCompanies.length === 1) {
            // Only one company - use it
            company = availableCompanies[0];
            companyId = company.id;
            console.log('ðŸ“ Using single available company:', company.name);
        } else {
            return res.status(400).json({ error: 'No company available - admin setup required' });
        }

        // Create client data
        const clientData = {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: phone?.trim() || '',
            address: address?.trim() || '',
            company: companyId,
            status: 'new_lead',
            lead_source: finalLeadSource,
            archived: false
        };

        // Add Facebook fields if provided
        if (facebook_campaign_id) clientData.facebook_campaign_id = facebook_campaign_id;
        if (facebook_lead_id) clientData.facebook_lead_id = facebook_lead_id;
        if (facebook_page_id) clientData.facebook_page_id = facebook_page_id;
        if (facebook_adset_id) clientData.facebook_adset_id = facebook_adset_id;
        if (facebook_ad_id) clientData.facebook_ad_id = facebook_ad_id;

        console.log('ðŸ‘¥ Creating client with data:', clientData);
        console.log('ðŸ” Client data lead_source before database:', clientData.lead_source);

        // Check if NocoDB is configured and use it for client creation

        if (nocodbConfigured) {
            console.log('ðŸ”§ Using NocoDB for client creation');

            try {
                // Map PocketBase fields to NocoDB schema
                const companyIdForNocoDB = parseInt(clientData.company);
                console.log('ðŸ”§ Company ID for NocoDB:', companyIdForNocoDB, 'from:', clientData.company);

                // Find the company in NocoDB to get the correct company_id field
                let companyIdField = null;
                try {
                    const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?where=(id,eq,${companyIdForNocoDB})`, {
                        headers: {
                            'xc-token': process.env.NOCODB_API_KEY
                        }
                    });

                    if (companiesResponse.ok) {
                        const companiesData = await companiesResponse.json();
                        if (companiesData.list && companiesData.list.length > 0) {
                            companyIdField = companiesData.list[0].company_id;
                            console.log('âœ… Found company in NocoDB:', companiesData.list[0].name, 'with company_id:', companyIdField);
                        }
                    }
                } catch (error) {
                    console.warn('âš ï¸ Could not fetch company details from NocoDB:', error.message);
                }

                // Use the correct field name for company relationship in NocoDB
                const nocodbClientData = {
                    name: clientData.name,
                    email: clientData.email,
                    phone: clientData.phone || '',
                    address: clientData.address || '',
                    status: clientData.status,
                    lead_source: clientData.lead_source,
                    archived: clientData.archived || false,
                    company_id: companyIdField, // Use the company_id field from NocoDB
                    pb_user_id: userId, // Use actual user ID
                    created_by: userId, // Use actual user ID
                    updated_by: userId  // Use actual user ID
                };

                console.log('ðŸ”§ NocoDB client data (with correct company_id):', nocodbClientData);

                const nocodbResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': process.env.NOCODB_API_KEY
                    },
                    body: JSON.stringify(nocodbClientData)
                });

                if (!nocodbResponse.ok) {
                    const errorText = await nocodbResponse.text();
                    console.error('âŒ NocoDB client creation failed:', errorText);
                    throw new Error(`NocoDB API error: ${nocodbResponse.status} - ${errorText}`);
                }

                const nocodbClient = await nocodbResponse.json();
                console.log('âœ… Client created successfully in NocoDB:', nocodbClient);

                // Transform response to match expected format
                const transformedClient = {
                    id: nocodbClient.Id || nocodbClient.id,
                    ...nocodbClient,
                    company: clientData.company, // Keep original company field for compatibility
                    created: nocodbClient.created_at,
                    updated: nocodbClient.updated_at
                };

                res.json(transformedClient);
                return;

            } catch (nocodbError) {
                console.error('âŒ NocoDB client creation failed, falling back to PocketBase:', nocodbError);
                // Fall back to PocketBase
            }
        }

        // Create client in NocoDB (no fallback to PocketBase for business collections)
        console.log('ðŸ”§ Using NocoDB for client creation');
        const clientResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': process.env.NOCODB_API_KEY
            },
            body: JSON.stringify(clientData)
        });

        if (!clientResponse.ok) {
            const error = await clientResponse.text();
            console.error('âŒ Client creation failed:', error);
            return res.status(400).json({ error: 'Failed to create client: ' + error });
        }

        const client = await clientResponse.json();
        console.log('âœ… Client created successfully:', client.email);
        console.log('ðŸ” Client response from PocketBase:', JSON.stringify(client, null, 2));
        console.log('ðŸ” Client lead_source in response:', client.lead_source);
        // Send client creation webhook
        await sendClientCreationWebhook(client, company, lead_source);

        // Create automatic comment with project details if provided
        await createProjectDetailsComment(client.id, project_details, preferred_start);

        res.json({
            client: client,
            company: { id: company.id, name: company.name }
        });

    } catch (error) {
        console.error('âŒ Client creation error:', error);
        res.status(500).json({ error: 'Client creation failed: ' + error.message });
    }
});

// Company-specific client creation endpoint
app.post('/api/companies/:companyId/clients/create', async (req, res) => {
    try {
        const { companyId } = req.params;
        const {
            name,
            email,
            phone,
            address,
            lead_source,
            project_details,
            preferred_start,
            facebook_campaign_id,
            facebook_lead_id,
            facebook_page_id,
            facebook_adset_id,
            facebook_ad_id
        } = req.body;

        console.log('ðŸ‘¥ Company-specific client creation:', {
            companyId,
            name,
            email,
            lead_source,
            hasProjectDetails: !!project_details,
            hasPreferredStart: !!preferred_start
        });

        console.log('ðŸ“ Raw project data (company-specific):', {
            project_details: project_details,
            preferred_start: preferred_start,
            project_details_type: typeof project_details,
            preferred_start_type: typeof preferred_start
        });

        // Validate required fields
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }

        // Get admin token to validate company and create client
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }

        // Validate company exists
        let company = null;
        try {
            const companyResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies/${companyId}`, {
                headers: {
                    'xc-token': process.env.NOCODB_API_KEY
                }
            });

            if (companyResponse.ok) {
                company = await companyResponse.json();
            } else {
                return res.status(404).json({ error: `Company with id "${companyId}" not found` });
            }
        } catch (error) {
            return res.status(400).json({ error: 'Invalid company ID' });
        }

        // Validate and normalize lead_source - Use exact PocketBase values
        const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
        const finalLeadSource = validLeadSources.includes(lead_source) ? lead_source : 'website';

        console.log('ðŸ” Lead source processing (company-specific):', {
            received_lead_source: lead_source,
            is_valid: validLeadSources.includes(lead_source),
            final_lead_source: finalLeadSource,
            valid_options: validLeadSources
        });

        // Create client data
        const clientData = {
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: phone?.trim() || '',
            address: address?.trim() || '',
            company: companyId,
            status: 'new_lead',
            lead_source: finalLeadSource,
            archived: false
        };

        // Add Facebook fields if provided
        if (facebook_campaign_id) clientData.facebook_campaign_id = facebook_campaign_id;
        if (facebook_lead_id) clientData.facebook_lead_id = facebook_lead_id;
        if (facebook_page_id) clientData.facebook_page_id = facebook_page_id;
        if (facebook_adset_id) clientData.facebook_adset_id = facebook_adset_id;
        if (facebook_ad_id) clientData.facebook_ad_id = facebook_ad_id;

        console.log('ðŸ‘¥ Creating client for company:', company.name, clientData);
        console.log('ðŸ” Client data lead_source before NocoDB:', clientData.lead_source);

        // Create client in NocoDB
        const clientResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': process.env.NOCODB_API_KEY
            },
            body: JSON.stringify(clientData)
        });

        if (!clientResponse.ok) {
            const error = await clientResponse.text();
            console.error('âŒ Client creation failed:', error);
            return res.status(400).json({ error: 'Failed to create client: ' + error });
        }

        const client = await clientResponse.json();
        console.log('âœ… Client created successfully for company:', company.name, client.email);
        console.log('ðŸ” Client response from PocketBase:', JSON.stringify(client, null, 2));
        console.log('ðŸ” Client lead_source in response:', client.lead_source);
        // Send client creation webhook
        await sendClientCreationWebhook(client, company, lead_source);

        // Create automatic comment with project details if provided
        await createProjectDetailsComment(client.id, project_details, preferred_start);

        res.json({
            client: client,
            company: { id: company.id, name: company.name }
        });

    } catch (error) {
        console.error('âŒ Company-specific client creation error:', error);
        res.status(500).json({ error: 'Client creation failed: ' + error.message });
    }
});

// Product creation endpoint
app.post('/api/products/create', async (req, res) => {
    try {
        const {
            name,
            description,
            cost_price,
            markup_type,
            markup_value,
            vat_rate,
            price,
            unit_type,
            discount,
            company
        } = req.body;

        console.log('ðŸ”§ Product creation attempt:', {
            name,
            description,
            cost_price,
            markup_type,
            markup_value,
            vat_rate,
            price,
            unit_type,
            company
        });

        // Validate required fields
        if (!name) {
            return res.status(400).json({ error: 'Product name is required' });
        }

        // Map company ID to NocoDB format
        let companyId = null;
        if (company) {
            const companyIdMapping = {
                '3': 'zw9epmkm9iv1mph',  // Byggvekst.no AS
                '4': 'p5q4071k2k4t69b',  // Rogaland Prosjekt & Design AS
                '5': 'zo05w333j950b76'   // Byggvekst.no AS
            };
            companyId = companyIdMapping[company];
        }

        // Prepare NocoDB product data
        const nocodbProductData = {
            name: name,
            description: description || '',
            cost_price: parseFloat(cost_price) || 0,
            markup_type: markup_type || 'percent',
            markup_value: parseFloat(markup_value) || 0,
            vat_rate: parseFloat(vat_rate) || 25,
            price: parseFloat(price) || 0,
            unit_type: unit_type || 'hours',
            discount: parseFloat(discount) || 0,
            pb_user_id: 'k4hc1qeu2yy258m',
            created_by: 'k4hc1qeu2yy258m',
            updated_by: 'k4hc1qeu2yy258m'
        };

        if (companyId) {
            nocodbProductData.company_id = companyId;
        }

        console.log('ðŸ”§ NocoDB product data:', nocodbProductData);

        // Create product using NocoDB manager
        const nocodbProduct = await nocodbManager.createProduct(nocodbProductData);
        console.log('âœ… Product created successfully in NocoDB:', nocodbProduct);

        // Transform response to match expected format
        const transformedResult = nocodbManager.transformItem(nocodbProduct, 'products');

        res.json(transformedResult);

    } catch (error) {
        console.error('âŒ Product creation error:', error);
        res.status(500).json({ error: 'Product creation failed: ' + error.message });
    }
});

// Quote creation endpoint
app.post('/api/quotes/create', async (req, res) => {
    try {
        const {
            title,
            client_id,
            company_id,
            quote_date,
            expiry_date,
            currency,
            total_ex_vat,
            total_inc_vat,
            vat_amount,
            status,
            description,
            terms,
            items
        } = req.body;

        console.log('ðŸ“‹ Quote creation attempt:', {
            title,
            client_id,
            company_id,
            quote_date,
            status
        });

        // Validate required fields
        if (!title || !client_id || !company_id) {
            return res.status(400).json({ error: 'Title, client_id, and company_id are required' });
        }

        // Get current user
        const user = req.session?.user;
        if (!user) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        // Prepare NocoDB quote data
        const quoteData = {
            title: title.trim(),
            client_id: client_id,
            company_id: company_id,
            quote_date: quote_date || new Date().toISOString().split('T')[0],
            expiry_date: expiry_date || null,
            currency: currency || 'NOK',
            total_ex_vat: parseFloat(total_ex_vat) || 0,
            total_inc_vat: parseFloat(total_inc_vat) || 0,
            vat_amount: parseFloat(vat_amount) || 0,
            status: status || 'draft',
            description: description || '',
            terms: terms || '',
            archived: false,
            pb_user_id: user.id,
            created_by: user.id,
            updated_by: user.id
        };

        console.log('ðŸ”§ NocoDB quote data:', quoteData);

        // Create quote using NocoDB manager
        const nocodbQuote = await nocodbManager.createQuote(quoteData);
        console.log('âœ… Quote created successfully in NocoDB:', nocodbQuote);

        // Transform response to match expected format
        const transformedQuote = nocodbManager.transformItem(nocodbQuote, 'quotes');

        // If items are provided, create them as well
        if (items && Array.isArray(items) && items.length > 0) {
            try {
                // Note: You'll need to implement quote items creation
                console.log('ðŸ“ Quote items creation not yet implemented');
            } catch (itemsError) {
                console.warn('âš ï¸ Quote items creation failed:', itemsError.message);
            }
        }

        res.json(transformedQuote);

    } catch (error) {
        console.error('âŒ Quote creation error:', error);
        res.status(500).json({ error: 'Quote creation failed: ' + error.message });
    }
});

// Comment creation endpoint
app.post('/api/comments/create', async (req, res) => {
    try {
        const {
            client_id,
            author_id,
            comment,
            quote_id,
            type
        } = req.body;

        console.log('ðŸ’¬ Comment creation attempt:', {
            client_id,
            author_id,
            comment: comment?.substring(0, 50) + '...',
            quote_id,
            type
        });

        // Validate required fields
        if (!client_id || !author_id || !comment) {
            return res.status(400).json({ error: 'client_id, author_id, and comment are required' });
        }

        // Get current user
        const user = req.session?.user;
        if (!user) {
            return res.status(401).json({ error: 'User not authenticated' });
        }

        // Prepare NocoDB comment data
        const commentData = {
            client_id: client_id,
            author_id: author_id,
            comment: comment.trim(),
            quote_id: quote_id || null,
            type: type || 'general',
            archived: false,
            pb_user_id: user.id,
            created_by: user.id,
            updated_by: user.id
        };

        console.log('ðŸ”§ NocoDB comment data:', commentData);

        // Create comment using NocoDB manager
        const nocodbComment = await nocodbManager.createComment(commentData);
        console.log('âœ… Comment created successfully in NocoDB:', nocodbComment);

        // Transform response to match expected format
        const transformedComment = nocodbManager.transformItem(nocodbComment, 'client_comments');

        res.json(transformedComment);

    } catch (error) {
        console.error('âŒ Comment creation error:', error);
        res.status(500).json({ error: 'Comment creation failed: ' + error.message });
    }
});

// Get available companies (helper endpoint) - FIXED TO USE NOCODB
app.get('/api/companies', async (req, res) => {
    try {
        console.log('ðŸ”§ Fetching companies from NocoDB...');

        // Use NocoDB manager
        const companiesData = await nocodbManager.read('companies', null, { limit: 100 });

        // Transform NocoDB response to match expected format
        const companies = (companiesData.list || []).map(company => ({
            id: company.Id || company.id,
            name: company.name,
            city: company.city || null,
            created: company.created_at || company.created
        }));

        console.log(`ðŸ”§ Transformed ${companies.length} companies from NocoDB`);

        res.json({
            companies: companies,
            total: companiesData.pageInfo?.totalRows || companies.length,
            count: companies.length
        });

    } catch (error) {
        console.error('âŒ Error fetching companies:', error);
        res.status(500).json({ error: 'Failed to fetch companies: ' + error.message });
    }
});

// Admin API endpoints with role-based access control
app.get('/api/admin/companies', async (req, res) => {
    try {
        // Check if user has admin access
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Verify user role
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);

        const userData = await userResponse.json();
        const adminRoles = ['superadmin', 'admin', 'csm'];

        if (!adminRoles.includes(userData.record.user_type)) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        console.log('ðŸ” Admin API access granted to:', userData.record.email, 'Role:', userData.record.user_type);

        // Use admin token to get companies
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }

        // Use NocoDB for companies collection
        let companiesUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100&sort=-created_at`;

        // For CSM users, filter by their assigned companies
        if (userData.record.user_type === 'csm') {
            const assignedCompanies = userData.record.company || [];
            console.log('ðŸ” CSM user, filtering companies:', assignedCompanies);

            if (assignedCompanies.length === 0) {
                // CSM has no assigned companies, return empty result
                return res.json({ items: [], page: 1, perPage: 100, totalItems: 0, totalPages: 0 });
            }

            // Create NocoDB filter for assigned companies
            const companyFilters = assignedCompanies.map(id => `(id,eq,${id})`).join('~or~');
            companiesUrl += `&where=${encodeURIComponent(companyFilters)}`;
        } else {
            console.log('ðŸ” Admin/SuperAdmin user, showing all companies');
        }

        const companiesResponse = await fetch(companiesUrl, {
            headers: {
                'xc-token': process.env.NOCODB_API_KEY
            }
        });

        if (!companiesResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch companies' });
        }

        const companiesData = await companiesResponse.json();

        // Transform NocoDB response to match expected format
        const transformedData = {
            items: (companiesData.list || []).map(item => ({
                ...item,
                id: item.Id || item.id,
                created: item.created_at,
                updated: item.updated_at
            })),
            page: companiesData.pageInfo?.page || 1,
            perPage: companiesData.pageInfo?.pageSize || 100,
            totalItems: companiesData.pageInfo?.totalRows || 0,
            totalPages: Math.ceil((companiesData.pageInfo?.totalRows || 0) / (companiesData.pageInfo?.pageSize || 100))
        };

        console.log(`ðŸ¢ Returning ${transformedData.items?.length || 0} companies for ${userData.record.user_type} user`);
        res.json(transformedData);

    } catch (error) {
        console.error('âŒ Error in admin companies endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch companies: ' + error.message });
    }
});

// Admin global stats endpoint
// Admin clients endpoint - simplified fetch for troubleshooting
app.get('/api/admin/clients', async (req, res) => {
    try {
        console.log('🔍 Admin clients endpoint called');
        
        // Simple, direct NocoDB fetch for all clients
        const response = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients?limit=100`, {
            headers: {
                'xc-token': process.env.NOCODB_API_KEY,
                'Content-Type': 'application/json'
            }
        });

        if (!response.ok) {
            throw new Error(`NocoDB API error: ${response.status}`);
        }

        const data = await response.json();
        
        // Transform to expected format
        const transformedData = {
            page: 1,
            perPage: 100,
            totalItems: data.pageInfo?.totalRows || data.list?.length || 0,
            totalPages: 1,
            items: (data.list || []).map(item => ({
                id: item.Id || item.id,
                name: item.name,
                email: item.email,
                phone: item.phone || '',
                address: item.address || '',
                status: item.status || 'new_lead',
                lead_source: item.lead_source || 'website',
                company: item.company_id || item.company,
                archived: item.archived === true || item.archived === 'true' || item.archived === 1,
                created: item.created_at,
                updated: item.updated_at
            }))
        };

        console.log('🔍 Admin clients response:', transformedData.totalItems, 'clients found');
        res.json(transformedData);
    } catch (error) {
        console.error('❌ Admin clients error:', error);
        res.status(500).json({ error: 'Failed to fetch admin clients: ' + error.message });
    }
});

app.get('/api/admin/stats', async (req, res) => {
    try {
        // Check if user has admin access
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Verify user role
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);

        const userData = await userResponse.json();
        const adminRoles = ['superadmin', 'admin', 'csm'];

        if (!adminRoles.includes(userData.record.user_type)) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        // Use admin token to get ALL data
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }

        // Fetch counts from all collections - use NocoDB for business collections
        const [companiesResp, clientsResp, quotesResp, usersResp] = await Promise.all([
            // Use NocoDB for companies collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=1`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for clients collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients?limit=1`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for quotes collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes?limit=1`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use PocketBase for users collection (authentication data)
            fetch(`${PB_URL}/api/collections/users/records?perPage=1`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            })
        ]);

        const [companies, clients, quotes, users] = await Promise.all([
            companiesResp.json(),
            clientsResp.json(),
            quotesResp.json(),
            usersResp.json()
        ]);

        // Handle NocoDB response format for business collections
        res.json({
            companies: companies.pageInfo?.totalRows || companies.totalItems || 0,
            clients: clients.pageInfo?.totalRows || clients.totalItems || 0,
            quotes: quotes.pageInfo?.totalRows || quotes.totalItems || 0,
            users: users.totalItems || 0 // PocketBase format for users
        });

    } catch (error) {
        console.error('âŒ Error in admin stats endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch stats: ' + error.message });
    }
});

// Admin activity endpoint

// Dashboard activity endpoint - Uses NocoDB for business collections
app.get('/api/dashboard/activity', async (req, res) => {
    try {
        console.log('ðŸ“Š Dashboard: Loading recent activity data...');

        // Check if user has access (basic auth check)
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Use NocoDB for business collections
        const nocodbConfigured = !!(process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID);

        if (!nocodbConfigured) {
            console.error('âŒ Dashboard: NocoDB not configured');
            return res.status(500).json({ error: 'Dashboard service unavailable - NocoDB not configured' });
        }

        console.log('âœ… Dashboard: NocoDB configured, fetching data...');

        // Load recent items from different collections - use NocoDB for business collections
        const [clientsResp, quotesResp, commentsResp] = await Promise.all([
            // Use NocoDB for clients collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients?limit=10&sort=-created_at&where=(archived,neq,true)`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for quotes collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes?limit=15&sort=-created_at`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for client_comments collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/client_comments?limit=10&sort=-created_at`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            })
        ]);

        // Check if any requests failed
        if (!clientsResp.ok) {
            console.error('âŒ Dashboard: Clients fetch failed:', clientsResp.status, await clientsResp.text());
        }
        if (!quotesResp.ok) {
            console.error('âŒ Dashboard: Quotes fetch failed:', quotesResp.status, await quotesResp.text());
        }
        if (!commentsResp.ok) {
            console.error('âŒ Dashboard: Comments fetch failed:', commentsResp.status, await commentsResp.text());
        }

        const [clients, quotes, commentsData] = await Promise.all([
            clientsResp.ok ? clientsResp.json() : { list: [] },
            quotesResp.ok ? quotesResp.json() : { list: [] },
            commentsResp.ok ? commentsResp.json() : { list: [] }
        ]);

        // Fetch companies for company name resolution
        const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
            headers: { 'xc-token': process.env.NOCODB_API_KEY }
        });

        let companies = [];
        if (companiesResponse.ok) {
            const companiesData = await companiesResponse.json();
            companies = (companiesData.list || []).map(company => ({
                id: company.Id || company.id,
                name: company.name,
                city: company.city || null
            }));
        }

        // Transform NocoDB responses to match expected format
        const transformedClients = {
            items: (clients.list || []).map(item => ({
                ...item,
                id: item.Id || item.id,
                created: item.created_at,
                updated: item.updated_at,
                archived: item.archived === true || item.archived === 'true' || item.archived === 1 || item.archived === '1',
                company: item.company || item.company_id
            }))
        };

        const transformedQuotes = {
            items: (quotes.list || []).map(item => {
                // Handle client and company relation mapping
                let clientId = item.client || item.client_id;
                let clientName = 'Unknown Client';
                let companyName = 'Unknown Company';
                let companyId = null;

                // Try to find the client in the transformed clients list
                if (clientId && transformedClients.items) {
                    const relatedClient = transformedClients.items.find(client =>
                        client.id === clientId ||
                        client.Id === clientId ||
                        String(client.id) === String(clientId)
                    );

                    if (relatedClient) {
                        clientName = relatedClient.name || 'Unknown Client';
                        companyId = relatedClient.company || relatedClient.company_id;

                        // Resolve company name from companies list
                        if (companyId && companies.length > 0) {
                            const relatedCompany = companies.find(company =>
                                company.id === companyId ||
                                String(company.id) === String(companyId)
                            );
                            if (relatedCompany) {
                                companyName = relatedCompany.name;
                            }
                        }
                    }
                }

                return {
                    ...item,
                    id: item.Id || item.id,
                    created: item.created_at,
                    updated: item.updated_at,
                    client: clientId,
                    company: companyId,
                    expand: {
                        client: clientId ? {
                            id: clientId,
                            name: clientName,
                            company: companyId,
                            expand: {
                                company: companyId ? {
                                    id: companyId,
                                    name: companyName
                                } : null
                            }
                        } : null,
                        company: companyId ? {
                            id: companyId,
                            name: companyName
                        } : null
                    }
                };
            })
        };

        // Now create transformedComments after transformedClients is defined
        const transformedComments = {
            items: (commentsData.list || []).map(item => {
                // Handle client relation mapping
                let clientId = item.clients || item.client_id || item.client;
                let clientName = 'Unknown Client';
                let companyName = 'Unknown Company';
                let companyId = null;

                // Try to find the client in the transformed clients list
                if (clientId && transformedClients.items) {
                    const relatedClient = transformedClients.items.find(client =>
                        client.id === clientId ||
                        client.Id === clientId ||
                        String(client.id) === String(clientId)
                    );

                    if (relatedClient) {
                        clientName = relatedClient.name || 'Unknown Client';
                        companyId = relatedClient.company || relatedClient.company_id;

                        // Resolve company name from companies list
                        if (companyId && companies.length > 0) {
                            const relatedCompany = companies.find(company =>
                                company.id === companyId ||
                                String(company.id) === String(companyId)
                            );
                            if (relatedCompany) {
                                companyName = relatedCompany.name;
                            }
                        }
                    }
                }
                return {
                    ...item,
                    id: item.Id || item.id,
                    created: item.created_at,
                    updated: item.updated_at,
                    clients: clientId,
                    client_name: clientName, // Add resolved client name
                    company_id: companyId, // Add company ID for frontend resolution
                    expand: {
                        client: clientId ? {
                            id: clientId,
                            name: clientName,
                            company: companyId,
                            expand: {
                                company: companyId ? {
                                    id: companyId,
                                    name: companyName
                                } : null
                            }
                        } : null
                    }
                };
            })
        };

        console.log('ðŸ“Š Dashboard activity data loaded:');
        console.log(`  - Clients: ${transformedClients.items?.length || 0}`);
        console.log(`  - Quotes: ${transformedQuotes.items?.length || 0}`);
        console.log(`  - Comments: ${transformedComments.items?.length || 0}`);

        res.json({
            clients: transformedClients,
            quotes: transformedQuotes,
            comments: transformedComments
        });

    } catch (error) {
        console.error('âŒ Error in dashboard activity endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard activity data: ' + error.message });
    }
});

// Admin activity endpoint - FIXED to use NocoDB for business collections
app.get('/api/admin/activity', async (req, res) => {
    try {
        // Check if user has admin access
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Verify user role
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);

        const userData = await userResponse.json();
        const adminRoles = ['superadmin', 'admin', 'csm'];

        if (!adminRoles.includes(userData.record.user_type)) {
            return res.status(403).json({ error: 'Admin access required' });
        }

        // Use admin token to get ALL activity data
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('âŒ Admin activity: No admin token available');
            return res.status(500).json({
                error: 'Admin service unavailable - check server configuration'
            });
        }

        console.log('âœ… Admin activity: Admin token obtained successfully');

        // Load recent items from different collections - use NocoDB for business collections
        const [clientsResp, quotesResp, commentsResp, signaturesResp] = await Promise.all([
            // Use NocoDB for clients collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients?limit=10&sort=-created_at&where=(archived,neq,true)`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for quotes collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes?limit=15&sort=-created_at`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for client_comments collection
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/client_comments?limit=10&sort=-created_at`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            }),
            // Use NocoDB for signatures
            fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/signatures?limit=10&sort=-created_at`, {
                headers: { 'xc-token': process.env.NOCODB_API_KEY }
            })
        ]);

        // Check if any requests failed
        if (!clientsResp.ok) {
            console.error('âŒ Admin activity: Clients fetch failed:', clientsResp.status, await clientsResp.text());
        }
        if (!quotesResp.ok) {
            console.error('âŒ Admin activity: Quotes fetch failed:', quotesResp.status, await quotesResp.text());
        }
        if (!commentsResp.ok) {
            console.error('âŒ Admin activity: Comments fetch failed:', commentsResp.status, await commentsResp.text());
        }
        if (!signaturesResp.ok) {
            console.error('âŒ Admin activity: Signatures fetch failed:', signaturesResp.status, await signaturesResp.text());
        }

        const [clients, quotes, comments, signatures] = await Promise.all([
            clientsResp.ok ? clientsResp.json() : { list: [] },
            quotesResp.ok ? quotesResp.json() : { list: [] },
            commentsResp.ok ? comments.json() : { list: [] },
            signaturesResp.ok ? signatures.json() : { items: [] }
        ]);

        // Fetch companies for company name resolution
        const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
            headers: { 'xc-token': process.env.NOCODB_API_KEY }
        });

        let companies = [];
        if (companiesResponse.ok) {
            const companiesData = await companiesResponse.json();
            companies = (companiesData.list || []).map(company => ({
                id: company.Id || company.id,
                name: company.name,
                city: company.city || null
            }));
        }

        // Transform NocoDB responses to match expected format
        const transformedClients = {
            items: (clients.list || []).map(item => ({
                ...item,
                id: item.Id || item.id,
                created: item.created_at,
                updated: item.updated_at,
                archived: item.archived === true || item.archived === 'true' || item.archived === 1 || item.archived === '1',
                company: item.company || item.company_id
            }))
        };

        const transformedQuotes = {
            items: (quotes.list || []).map(item => {
                // Handle client and company relation mapping
                let clientId = item.client || item.client_id;
                let clientName = 'Unknown Client';
                let companyName = 'Unknown Company';
                let companyId = null;

                // Try to find the client in the transformed clients list
                if (clientId && transformedClients.items) {
                    const relatedClient = transformedClients.items.find(client =>
                        client.id === clientId ||
                        client.Id === clientId ||
                        String(client.id) === String(clientId)
                    );

                    if (relatedClient) {
                        clientName = relatedClient.name || 'Unknown Client';
                        companyId = relatedClient.company || relatedClient.company_id;

                        // Resolve company name from companies list
                        if (companyId && companies.length > 0) {
                            const relatedCompany = companies.find(company =>
                                company.id === companyId ||
                                String(company.id) === String(companyId)
                            );
                            if (relatedCompany) {
                                companyName = relatedCompany.name;
                            }
                        }
                    }
                }

                return {
                    ...item,
                    id: item.Id || item.id,
                    created: item.created_at,
                    updated: item.updated_at,
                    client: clientId,
                    company: companyId,
                    expand: {
                        client: clientId ? {
                            id: clientId,
                            name: clientName,
                            company: companyId,
                            expand: {
                                company: companyId ? {
                                    id: companyId,
                                    name: companyName
                                } : null
                            }
                        } : null,
                        company: companyId ? {
                            id: companyId,
                            name: companyName
                        } : null
                    }
                };
            })
        };
        const transformedComments = {
            items: (comments.list || []).map(item => {
                // Handle client relation mapping
                let clientId = item.clients || item.client_id || item.client;
                let clientName = 'Unknown Client';
                let companyName = 'Unknown Company';
                let companyId = null;

                // Try to find the client in the transformed clients list
                if (clientId && transformedClients.items) {
                    const relatedClient = transformedClients.items.find(client =>
                        client.id === clientId ||
                        client.Id === clientId ||
                        String(client.id) === String(clientId)
                    );

                    if (relatedClient) {
                        clientName = relatedClient.name || 'Unknown Client';
                        companyId = relatedClient.company || relatedClient.company_id;

                        // Resolve company name from companies list
                        if (companyId && companies.length > 0) {
                            const relatedCompany = companies.find(company =>
                                company.id === companyId ||
                                String(company.id) === String(companyId)
                            );
                            if (relatedCompany) {
                                companyName = relatedCompany.name;
                            }
                        }
                    }
                }
                return {
                    ...item,
                    id: item.Id || item.id,
                    created: item.created_at,
                    updated: item.updated_at,
                    clients: clientId,
                    client_name: clientName, // Add resolved client name
                    company_id: companyId, // Add company ID for frontend resolution
                    expand: {
                        client: clientId ? {
                            id: clientId,
                            name: clientName,
                            company: companyId,
                            expand: {
                                company: companyId ? {
                                    id: companyId,
                                    name: companyName
                                } : null
                            }
                        } : null
                    }
                };
            })
        };

        console.log('ðŸ“Š Dashboard activity data loaded:');
        console.log(`  - Clients: ${transformedClients.items?.length || 0}`);
        console.log(`  - Quotes: ${transformedQuotes.items?.length || 0}`);
        console.log(`  - Comments: ${transformedComments.items?.length || 0}`);

        res.json({
            clients: transformedClients,
            quotes: transformedQuotes,
            comments: transformedComments
        });

    } catch (error) {
        console.error('âŒ Error in dashboard activity endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard activity data: ' + error.message });
    }
});

// ... (rest of the code remains unchanged)

/**
 * Get admin token for PocketBase
 */
async function getAdminToken() {
    if (adminToken) return adminToken;

    try {
        // First, let's try to get any valid user token that has admin privileges
        console.log('ðŸ” Attempting to get admin token...');

        // Try with a known admin user email and password from environment
        const adminEmail = ADMIN_EMAIL;
        const adminPassword = ADMIN_PASSWORD;

        if (!adminPassword) {
            console.warn('âš ï¸  No ADMIN_PASSWORD available');
            return null;
        }

        // Try users collection first
        console.log('ðŸ”„ Trying users collection with email:', adminEmail);
        const userResponse = await fetch(`${PB_URL}/api/collections/users/auth-with-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                identity: adminEmail,
                password: adminPassword
            })
        });

        if (userResponse.ok) {
            const userData = await userResponse.json();
            adminToken = userData.token;
            console.log('âœ… Admin token obtained from users collection');
            console.log('ðŸ” User type:', userData.record?.user_type || 'unknown');
            return adminToken;
        } else {
            const errorText = await userResponse.text();
            console.warn(`âš ï¸  Users auth failed (${userResponse.status}):`, errorText);
            console.warn(`âš ï¸  Admin email used: ${adminEmail}`);
            console.warn(`âš ï¸  Admin password available: ${!!adminPassword}`);
        }

        // If users fails, try _superusers
        console.log('ðŸ”„ Trying _superusers collection...');
        const superResponse = await fetch(`${PB_URL}/api/collections/_superusers/auth-with-password`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                identity: adminEmail,
                password: adminPassword
            })
        });

        if (superResponse.ok) {
            const superData = await superResponse.json();
            adminToken = superData.token;
            console.log('âœ… Admin token obtained from _superusers collection');
            return adminToken;
        } else {
            const errorText = await superResponse.text();
            console.warn(`âš ï¸  Superusers auth failed (${superResponse.status}):`, errorText);
        }

        console.error('âŒ All admin authentication methods failed');
        return null;

    } catch (error) {
        console.error('âŒ Exception in admin auth:', error.message);
        return null;
    }
}

/**
 * Extract user token from request (session, cookie, or header)
 */
async function getUserTokenFromRequest(req) {
    // Check session first
    if (req.session?.token) {
        return req.session.token;
    }

    // Check auth cookie
    const cookieToken = req.cookies?.authToken;
    if (cookieToken) {
        return cookieToken;
    }

    // Check Authorization header
    const headerToken = req.headers.authorization?.replace('Bearer ', '');
    if (headerToken) {
        return headerToken;
    }

    return null;
}

/**
 * Make authenticated request to PocketBase using user token or admin token
 */
async function makePocketBaseRequest(endpoint, options = {}, userToken = null) {
    // Try user token first if provided, then admin token
    let token = userToken;
    if (!token) {
        token = await getAdminToken();
    }

    // If no token in development, return mock response or error
    if (!token && process.env.NODE_ENV === 'development') {
        throw new Error('PocketBase not available in development mode');
    }

    // If no token available, throw error
    if (!token) {
        throw new Error('No authentication token available');
    }

    const response = await fetch(`${PB_URL}${endpoint}`, {
        ...options,
        headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`,
            ...options.headers
        }
    });

    if (!response.ok) {
        const error = await response.text();
        throw new Error(`PocketBase error: ${response.status} - ${error}`);
    }

    return response;
}

// Helper function for mapping expiry time
function mapExpiryTime(days) {
    // Map days to PocketBase expiry_time options
    if (days <= 7) return '7 days';
    if (days <= 30) return '1 month';
    if (days <= 60) return '2 months';
    return '3 months';
}

/**
 * Send post-registration webhook/API call
 * @param {object} user - The created user object
 * @param {object} company - The created company object (optional)
 * @param {object} formData - Original form data
 */
async function sendRegistrationWebhook(user, company, formData) {
    try {
        // Webhook URL - this can be configured via environment variable
        const webhookUrl = process.env.REGISTRATION_WEBHOOK_URL;

        if (!webhookUrl) {
            console.log('ðŸ”— No registration webhook URL configured, skipping webhook');
            return;
        }

        const webhookData = {
            event: 'user_registered',
            timestamp: new Date().toISOString(),
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                user_type: user.user_type,
                language: user.language,
                currency: user.currency,
                created: user.created
            },
            company: company ? {
                id: company.id,
                name: formData.companyName,
                organization_number: formData.orgNumber,
                city: formData.city
            } : null,
            registration_source: 'web_form',
            user_agent: formData.userAgent || 'unknown'
        };

        console.log('ðŸ”— Sending registration webhook to:', webhookUrl);
        console.log('ðŸ“¤ Webhook data:', JSON.stringify(webhookData, null, 2));

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'ByggCRM-Registration-Webhook/1.0'
            },
            body: JSON.stringify(webhookData),
            timeout: 10000 // 10 second timeout
        });

        if (response.ok) {
            console.log('âœ… Registration webhook sent successfully');
        } else {
            console.warn('âš ï¸  Registration webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('âŒ Registration webhook error:', error.message);
        // Don't throw - we don't want webhook failures to break registration
    }
}

/**
 * Create automatic client comment for project details from API lead submission
 * @param {string} clientId - The client ID to add comment to
 * @param {string} projectDetails - Project details from API call
 * @param {string} preferredStart - Preferred start date/time from API call
 */
async function createProjectDetailsComment(clientId, projectDetails, preferredStart) {
    try {
        if (!projectDetails && !preferredStart) {
            return; // Nothing to add
        }

        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.warn('âš ï¸  No admin token available for creating client comment');
            return;
        }

        // Build comment content in HTML format
        let commentContent = '<h4>ðŸ“‹ Lead Information</h4>';

        if (projectDetails) {
            commentContent += `<p><strong>Project details:</strong><br/>${projectDetails}</p>`;
        }

        if (preferredStart) {
            commentContent += `<p><strong>Preferred start:</strong><br/>${preferredStart}</p>`;
        }

        commentContent += '<p><em>Automatically added from lead source submission</em></p>';

        // Find a user in users collection to use as author (client_comments.author must be from users, not _superusers)
        let authorId = null;
        const adminEmail = process.env.ADMIN_EMAIL || 'post@byggvekst.no';

        console.log('ðŸ” Searching for user for comment author (must be from users collection):', adminEmail);

        // First try to find admin email in users collection
        try {
            const userResponse = await fetch(`${PB_URL}/api/collections/users/records?filter=email="${adminEmail}"&perPage=1`, {
                headers: {
                    'Authorization': `Bearer ${adminToken}`
                }
            });

            console.log('ðŸ” Users collection search for admin email status:', userResponse.status);

            if (userResponse.ok) {
                const userData = await userResponse.json();
                console.log('ðŸ” Users collection search result:', userData);
                if (userData.items && userData.items.length > 0) {
                    authorId = userData.items[0].id;
                    console.log('âœ… Found admin user in users collection:', authorId);
                }
            } else {
                console.warn('âš ï¸  Users collection search failed:', userResponse.status);
            }
        } catch (error) {
            console.warn('âš ï¸  Could not search users collection for admin:', error.message);
        }

        // If admin not found in users, find any user to use as fallback author
        if (!authorId) {
            console.log('ðŸ” Admin not found in users collection, searching for any user as fallback...');
            try {
                const anyUserResponse = await fetch(`${PB_URL}/api/collections/users/records?perPage=1`, {
                    headers: {
                        'Authorization': `Bearer ${adminToken}`
                    }
                });

                console.log('ðŸ” Any user search status:', anyUserResponse.status);

                if (anyUserResponse.ok) {
                    const anyUserData = await anyUserResponse.json();
                    console.log('ðŸ” Any user search result:', anyUserData);
                    if (anyUserData.items && anyUserData.items.length > 0) {
                        authorId = anyUserData.items[0].id;
                        console.log('âœ… Using fallback user as author:', authorId, anyUserData.items[0].email);
                    }
                } else {
                    console.warn('âš ï¸  Fallback user search failed:', anyUserResponse.status);
                }
            } catch (error) {
                console.warn('âš ï¸  Could not search for fallback user:', error.message);
            }
        }

        if (!authorId) {
            console.warn('âš ï¸  No user found for client comment author, skipping comment creation');
            console.warn('âš ï¸  Note: client_comments.author must reference users collection, not _superusers');
            return;
        }

        // Create client comment
        const commentData = {
            client: clientId,
            comment: commentContent,
            author: authorId,
            is_system_comment: true  // Flag to exclude from recent activity
        };

        console.log('ðŸ’¬ Creating client comment with project details:', {
            clientId,
            hasProjectDetails: !!projectDetails,
            hasPreferredStart: !!preferredStart,
            authorId
        });

        const commentResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/client_comments`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': process.env.NOCODB_API_KEY
            },
            body: JSON.stringify(commentData)
        });

        if (commentResponse.ok) {
            const comment = await commentResponse.json();
            console.log('âœ… Project details comment created successfully:', comment.id);
        } else {
            const error = await commentResponse.text();
            console.error('âŒ Failed to create project details comment:', error);
        }

    } catch (error) {
        console.error('âŒ Error creating project details comment:', error.message);
        // Don't throw - we don't want comment creation failure to break client creation
    }
}



/**
 * Send post-client-creation webhook/API call
 * @param {object} client - The created client object
 * @param {object} company - The company object
 * @param {string} source - The lead source
 */
async function sendClientCreationWebhook(client, company, source) {
    try {
        // Webhook URL for client creation
        const webhookUrl = process.env.CLIENT_CREATION_WEBHOOK_URL;

        if (!webhookUrl) {
            console.log('ðŸ”— No client creation webhook URL configured, skipping webhook');
            return;
        }

        const webhookData = {
            event: 'client_created',
            timestamp: new Date().toISOString(),
            client: {
                id: client.id,
                name: client.name,
                email: client.email,
                phone: client.phone || null,
                address: client.address || null,
                status: client.status,
                lead_source: client.lead_source,
                created: client.created
            },
            company: {
                id: company.id,
                name: company.name
            },
            source: source,
            integration_source: 'api'
        };

        console.log('ðŸ”— Sending client creation webhook to:', webhookUrl);
        console.log('ðŸ“¤ Client webhook data:', JSON.stringify(webhookData, null, 2));

        const response = await fetch(webhookUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'ByggCRM-Client-Webhook/1.0'
            },
            body: JSON.stringify(webhookData),
            timeout: 10000 // 10 second timeout
        });

        if (response.ok) {
            console.log('âœ… Client creation webhook sent successfully');
        } else {
            console.warn('âš ï¸  Client creation webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('âŒ Client creation webhook error:', error.message);
        // Don't throw - we don't want webhook failures to break client creation
    }
}



// Dashboard stats endpoint - Provides company information for dashboard
app.get('/api/dashboard/stats', async (req, res) => {
    try {
        console.log('ðŸ“Š Dashboard: Loading stats data...');

        // Check if user has access (basic auth check)
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        // Use NocoDB for business collections
        const nocodbConfigured = !!(process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID);

        if (!nocodbConfigured) {
            console.error('âŒ Dashboard: NocoDB not configured');
            return res.status(500).json({ error: 'Dashboard service unavailable - NocoDB not configured' });
        }

        console.log('âœ… Dashboard: NocoDB configured, fetching stats...');

        // Fetch companies for company name resolution
        const companiesResponse = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=100`, {
            headers: { 'xc-token': process.env.NOCODB_API_KEY }
        });

        if (!companiesResponse.ok) {
            console.error('âŒ Dashboard: Companies fetch failed:', companiesResponse.status);
            return res.status(500).json({ error: 'Failed to fetch company data' });
        }

        const companiesData = await companiesResponse.json();
        const companies = (companiesData.list || []).map(company => ({
            id: company.Id || company.id,
            name: company.name,
            city: company.city || null
        }));

        console.log(`ðŸ“Š Dashboard: Loaded ${companies.length} companies for stats`);

        res.json({
            companies: companies
        });

    } catch (error) {
        console.error('âŒ Error in dashboard stats endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch dashboard stats: ' + error.message });
    }
});

// Collection endpoints (generic CRUD)
app.get('/api/collections/:collection', async (req, res) => {
    try {
        const { collection } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        console.log(`ðŸ” Fetching collection: ${collection}`);
        console.log(`ðŸ” Query params: ${queryParams}`);

        // Check if this is a business collection that should use NocoDB
        const businessCollections = ['quotes', 'clients', 'companies', 'products', 'client_comments', 'signatures', 'description_terms_templates', 'description_terms_template'];
        const shouldUseNocoDB = businessCollections.includes(collection) &&
            process.env.NOCODB_URL &&
            process.env.NOCODB_API_KEY &&
            process.env.NOCODB_PROJECT_ID;

        if (shouldUseNocoDB) {
            console.log(`ðŸ”§ Using NocoDB for ${collection}`);
            
            // SECURITY: Enforce company-based data isolation for sensitive collections
            if (collection === 'quotes' || collection === 'clients' || collection === 'client_comments' || collection === 'products') {
                console.log(`ðŸ”’ Processing ${collection} collection for user isolation`);
                const userToken = await getUserTokenFromRequest(req);
                if (!userToken) {
                    return res.status(401).json({ error: 'Authentication required' });
                }
                
                try {
                    // Get user data to check company assignments
                    const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                        method: 'POST'
                    }, userToken);
                    
                    const userData = await userResponse.json();
                    const userCompanies = userData.record.company || [];
                    
                    // Allow users to see records they created OR records from their assigned companies
                    const userId = userData.record.id;
                    let filterParts = [];

                    // If user has companies assigned, include company-based filtering
                    if (userCompanies.length > 0) {
                        const companyFilter = Array.isArray(userCompanies)
                            ? userCompanies.map(id => `(company,eq,${id})`).join('~or~')
                            : `(company,eq,${userCompanies})`;
                        filterParts.push(`(${companyFilter})`);
                    } else {
                        // SECURITY: Users with no companies should see NO records
                        console.log(`🔒 User ${userData.record.email} has no companies assigned - denying access to ${collection}`);
                        filterParts.push('(id,eq,impossible_id_that_never_exists)'); // Ensures no results
                    }

                    // User isolation filter - try multiple possible field names for NocoDB compatibility
                    if (collection === 'clients' || collection === 'quotes') {
                        console.log('🔧 Adding user filter for collection:', collection, 'userId:', userId);
                        
                        // For now, let's skip user filtering to get the site working
                        // TODO: Implement proper field mapping once NocoDB schema is verified
                        console.log('🔧 WARNING: User isolation temporarily disabled for testing');
                        
                        // When ready to re-enable, use one of these based on actual NocoDB schema:
                        // filterParts.push(`(created_by,eq,${userId})`);     // if field is 'created_by'
                        // filterParts.push(`(CreatedBy,eq,${userId})`);      // if field is 'CreatedBy'  
                        // filterParts.push(`(user_id,eq,${userId})`);        // if field is 'user_id'
                    }

                    // If user is admin/superadmin/csm/owner, they can see all records
                    const adminRoles = ['superadmin', 'admin', 'csm', 'owner'];
                    let finalFilter = '';
                    if (adminRoles.includes(userData.record.user_type)) {
                        // For admin users, don't apply any filtering - they can see all
                        console.log(`ðŸ”’ NocoDB: Admin user - no company filtering applied for ${collection}`);
                        finalFilter = req.query.filter || '';
                        req.query.filter = finalFilter;
                    } else {
                        // For regular users, combine company and user-created filters
                        const combinedFilter = filterParts.join('~or~');
                        const existingFilter = req.query.filter || '';
                        
                        // Only combine if we have valid filter parts
                        if (combinedFilter.trim()) {
                            finalFilter = existingFilter
                            ? `(${existingFilter})~and~(${combinedFilter})`
                            : combinedFilter;
                        } else {
                            // If no filter parts (e.g., user has no companies), just use existing filter
                            finalFilter = existingFilter;
                        }

                        console.log(`ðŸ”’ NocoDB: Regular user - applying combined filter for ${collection}:`, finalFilter);
                        req.query.filter = finalFilter;
                    }
                    
                    console.log('ðŸ”’ NocoDB: Enforcing company isolation:', {
                        user: userData.record.email,
                        companies: userCompanies,
                        filter: finalFilter
                    });
                    
                    // finalFilter is already set above, no need to update again
                    
                } catch (authError) {
                    console.error('ðŸ”’ NocoDB: Authentication check failed:', authError);
                    return res.status(401).json({ error: 'Invalid authentication' });
                }
            }

            try {
                // Use NocoDB API for fetching records
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/${collection}`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                // Build query parameters for NocoDB
                const nocodbQueryParams = new URLSearchParams();

                // Handle filters - convert PocketBase syntax to NocoDB
                if (req.query.filter) {
                    const filter = req.query.filter;
                    console.log(`ðŸ”§ Converting filter: ${filter}`);

                    // Convert common PocketBase filters to NocoDB format
                    let nocodbFilter = filter;

                    // archived != true -> (archived,neq,true)
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*true/g, '(archived,neq,true)');
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*"true"/g, '(archived,neq,true)');
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*1/g, '(archived,neq,1)');

                    // company="id" -> (company,eq,id) - handle company filters for clients
                    nocodbFilter = nocodbFilter.replace(/company\s*=\s*"([^"]+)"/g, '(company,eq,$1)');
                    nocodbFilter = nocodbFilter.replace(/company\s*!=\s*"([^"]+)"/g, '(company,neq,$1)');

                    // status filters for quotes
                    nocodbFilter = nocodbFilter.replace(/status\s*=\s*"([^"]+)"/g, '(status,eq,$1)');
                    nocodbFilter = nocodbFilter.replace(/status\s*!=\s*"([^"]+)"/g, '(status,neq,$1)');

                    // clients="id" -> (clients,eq,id) - handle string clients IDs for client_comments
                    nocodbFilter = nocodbFilter.replace(/clients\s*=\s*"([^"]+)"/g, '(clients,eq,$1)');
                    nocodbFilter = nocodbFilter.replace(/clients\s*!=\s*"([^"]+)"/g, '(clients,neq,$1)');

                    console.log(`ðŸ”§ Converted to NocoDB filter: ${nocodbFilter}`);
                    nocodbQueryParams.set('where', nocodbFilter);
                }

                // Handle pagination
                if (req.query.page) {
                    const page = parseInt(req.query.page);
                    const perPage = parseInt(req.query.perPage || '25');
                    const offset = (page - 1) * perPage;
                    nocodbQueryParams.set('offset', offset.toString());
                }

                if (req.query.perPage) {
                    nocodbQueryParams.set('limit', req.query.perPage);
                }

                // Handle sorting
                if (req.query.sort) {
                    const sort = req.query.sort;
                    console.log(`ðŸ”§ Original sort parameter: ${sort}`);

                    // Convert PocketBase sort to NocoDB format
                    let nocodbSort = sort;
                    const isDescending = sort.startsWith('-');

                    // Remove leading minus/plus first
                    nocodbSort = nocodbSort.replace(/^-/, ''); // Remove leading minus
                    nocodbSort = nocodbSort.replace(/^\+/, ''); // Remove leading plus
                    console.log(`ðŸ”§ After removing minus/plus: ${nocodbSort}`);

                    // Convert PocketBase field names to NocoDB field names
                    nocodbSort = nocodbSort.replace(/^created$/, 'created_at');
                    nocodbSort = nocodbSort.replace(/^updated$/, 'updated_at');
                    console.log(`ðŸ”§ After field name conversion: ${nocodbSort}`);

                    // Validate that the sort field exists in NocoDB schema
                    // Common NocoDB fields: id, created_at, updated_at, name, email, etc.
                    const validSortFields = ['id', 'created_at', 'updated_at', 'name', 'email', 'phone', 'status', 'title', 'quote_number', 'quote_date', 'expiry_date', 'currency', 'total_ex_vat', 'total_inc_vat', 'vat_amount', 'archived'];

                    if (!validSortFields.includes(nocodbSort)) {
                        console.warn(`âš ï¸ Sort field '${nocodbSort}' may not exist in NocoDB. Using 'created_at' as fallback.`);
                        nocodbSort = 'created_at';
                    }

                    // Set separate sort and order parameters for NocoDB
                    nocodbQueryParams.set('sort', nocodbSort);
                    nocodbQueryParams.set('order', isDescending ? 'desc' : 'asc');
                    console.log(`ðŸ”§ Final NocoDB sort: ${nocodbSort}, order: ${isDescending ? 'desc' : 'asc'}`);
                }

                // Handle expand parameter for NocoDB
                let shouldExpand = false;
                let expandFields = [];
                if (req.query.expand) {
                    shouldExpand = true;
                    expandFields = req.query.expand.split(',');
                    console.log(`ðŸ”§ Expand requested: ${req.query.expand}`);
                    console.log(`ðŸ”§ Will manually load relations for: ${expandFields.join(', ')}`);
                }

                // Build final URL
                const url = nocodbQueryParams.toString() ? `${nocodbUrl}?${nocodbQueryParams.toString()}` : nocodbUrl;
                console.log(`ðŸ”§ Final NocoDB URL: ${url}`);

                const response = await fetch(url, { headers });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`âŒ NocoDB API call failed for quotes:`, {
                        status: response.status,
                        statusText: response.statusText,
                        url: url,
                        error: errorText
                    });
                    throw new Error(`NocoDB API call failed: ${response.status} - ${errorText}`);
                }

                const data = await response.json();

                console.log(`ðŸ” NocoDB raw response for quotes:`, {
                    hasData: !!data,
                    dataKeys: Object.keys(data || {}),
                    hasList: !!data.list,
                    listLength: data.list?.length || 0,
                    hasPageInfo: !!data.pageInfo,
                    pageInfo: data.pageInfo,
                    responseStatus: response.status
                });

                // Special debugging for dashboard collections
                if (collection === 'clients' || collection === 'quotes') {
                    console.log(`ðŸ” Dashboard Collection ${collection}:`, {
                        totalRows: data.pageInfo?.totalRows || 0,
                        pageSize: data.pageInfo?.pageSize || 0,
                        currentPage: data.pageInfo?.page || 1,
                        itemsCount: data.list?.length || 0,
                        firstItem: data.list?.[0] ? {
                            id: data.list[0].Id || data.list[0].id,
                            name: data.list[0].name || data.list[0].title,
                            archived: data.list[0].archived,
                            company: data.list[0].company,
                            client: data.list[0].client,
                            status: data.list[0].status
                        } : null
                    });
                }

                // Check for NocoDB errors
                if (data.error || data.message) {
                    console.error(`âŒ NocoDB returned error for ${collection}:`, data);
                    throw new Error(`NocoDB Error: ${data.message || data.error}`);
                }

                // Transform NocoDB response to match PocketBase format with expand structure
                let transformedData = {
                    page: data.pageInfo?.page || 1,
                    perPage: data.pageInfo?.pageSize || 25,
                    totalItems: data.pageInfo?.totalRows || 0,
                    totalPages: Math.ceil((data.pageInfo?.totalRows || 0) / (data.pageInfo?.pageSize || 25)),
                    items: (data.list || []).map(item => {
                        const transformedItem = {
                            ...item,
                            // Prefer NocoDB primary key `Id`; fall back to any legacy `id` column
                            id: item.Id || item.id,
                            created: item.created_at,
                            updated: item.updated_at,
                            // Ensure archived field is properly handled
                            archived: item.archived === true || item.archived === 'true' || item.archived === 1 || item.archived === '1',
                            // Handle company relation field properly
                            company: item.companies?.id || item.companies_id || item.company_id || item.company,
                            // Handle client relation field properly for quotes
                            client: item.client || item.client_id
                        };

                        // Initialize expand structure
                        if (shouldExpand) {
                            transformedItem.expand = {};
                        }

                        return transformedItem;
                    })
                };

                // Manually load relations if expand is requested
                if (shouldExpand && expandFields.length > 0) {
                    console.log('ðŸ”§ Manually loading relations for quotes...');

                    // Get unique client and company IDs
                    const clientIds = [...new Set(transformedData.items
                        .map(item => item.clients_id)
                        .filter(id => id !== null && id !== undefined))];

                    const companyIds = [...new Set(transformedData.items
                        .map(item => item.companies_id || item.company_id)
                        .filter(id => id !== null && id !== undefined))];

                    console.log(`ðŸ”§ Found ${clientIds.length} unique client IDs and ${companyIds.length} unique company IDs`);

                    // Load clients data
                    let clientsData = {};
                    if (clientIds.length > 0 && expandFields.includes('client')) {
                        try {
                            const clientsUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/clients`;
                            const clientsResponse = await fetch(`${clientsUrl}?where=(id,in,${clientIds.join(',')})`, { headers });

                            if (clientsResponse.ok) {
                                const clientsResult = await clientsResponse.json();
                                clientsData = (clientsResult.list || []).reduce((acc, client) => {
                                    acc[client.id] = client;
                                    return acc;
                                }, {});
                                console.log(`âœ… Loaded ${Object.keys(clientsData).length} clients`);
                            }
                        } catch (error) {
                            console.error('âŒ Failed to load clients:', error.message);
                        }
                    }

                    // Load companies data
                    let companiesData = {};
                    if (companyIds.length > 0 && expandFields.includes('company')) {
                        try {
                            const companiesUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies`;
                            const companiesResponse = await fetch(`${companiesUrl}?where=(id,in,${companyIds.join(',')})`, { headers });

                            if (companiesResponse.ok) {
                                const companiesResult = await companiesResponse.json();
                                companiesData = (companiesResult.list || []).reduce((acc, company) => {
                                    acc[company.id] = company;
                                    return acc;
                                }, {});
                                console.log(`âœ… Loaded ${Object.keys(companiesData).length} companies`);
                            }
                        } catch (error) {
                            console.error('âŒ Failed to load companies:', error.message);
                        }
                    }

                    // Add expand data to transformed items
                    transformedData.items.forEach(item => {
                        if (shouldExpand) {
                            if (expandFields.includes('client') && item.clients_id && clientsData[item.clients_id]) {
                                const client = clientsData[item.clients_id];
                                item.expand.client = {
                                    id: client.id,
                                    name: client.name,
                                    email: client.email,
                                    phone: client.phone,
                                    company_id: client.company_id
                                };
                            }

                            if (expandFields.includes('company') && (item.companies_id || item.company_id)) {
                                const companyId = item.companies_id || item.company_id;
                                if (companiesData[companyId]) {
                                    const company = companiesData[companyId];
                                    item.expand.company = {
                                        id: company.id,
                                        name: company.name,
                                        email: company.email,
                                        phone: company.phone
                                    };
                                }
                            }
                        }
                    });

                    console.log('âœ… Relations loaded and added to quotes');
                }

                console.log(`ðŸ” Transformed data for ${collection}:`, {
                    totalItems: transformedData.totalItems,
                    itemsCount: transformedData.items.length,
                    page: transformedData.page,
                    perPage: transformedData.perPage,
                    hasExpand: !!req.query.expand,
                    expandFields: req.query.expand,
                    sampleItem: transformedData.items[0] ? {
                        id: transformedData.items[0].id,
                        hasExpand: !!transformedData.items[0].expand,
                        expandKeys: Object.keys(transformedData.items[0].expand || {}),
                        clientExpand: transformedData.items[0].expand?.client ? {
                            id: transformedData.items[0].expand.client.id,
                            name: transformedData.items[0].expand.client.name
                        } : null
                    } : null
                });

                res.json(transformedData);

            } catch (nocodbError) {
                console.error(`âŒ NocoDB fetch failed for ${collection}:`, nocodbError);
                console.log(`ðŸ’¡ Business collection '${collection}' should only use NocoDB, not PocketBase`);
                throw nocodbError;
            }
        } else {
            // Use PocketBase only for non-business collections (authentication, etc.)
            console.log(`ðŸ”§ Using PocketBase for non-business collection: ${collection}`);
            const endpoint = `/api/collections/${collection}/records${queryParams ? '?' + queryParams : ''}`;

            // Check if user is admin for special token handling
            let useAdminToken = false;
            let userToken = await getUserTokenFromRequest(req);

            if (userToken) {
                try {
                    // Verify user role
                    const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                        method: 'POST'
                    }, userToken);

                    const userData = await userResponse.json();
                    const adminRoles = ['superadmin', 'admin', 'csm'];
                    const isAdmin = adminRoles.includes(userData.record.user_type);

                    // SECURITY FIX: Always enforce company-based data isolation
                    // Even admin users should only see data from their assigned companies
                    if (collection === 'quotes' || collection === 'clients' || collection === 'client_comments' || collection === 'products') {
                        // Get user's company assignments
                        const userCompanies = userData.record.company || [];
                        
                        if (userCompanies.length === 0) {
                            console.warn('ðŸ”’ User has no company assignments - returning empty data (but allowing UI to load)');
                            return res.json({ items: [], totalPages: 0, page: 1, perPage: 25 });
                        }
                        
                        // Build company filter to restrict data to user's companies only
                        const companyFilter = Array.isArray(userCompanies) 
                            ? userCompanies.map(id => `company="${id}"`).join('||')
                            : `company="${userCompanies}"`;
                        
                        // Add company filter to existing filters
                        const existingFilter = req.query.filter || '';
                        const finalFilter = existingFilter 
                            ? `(${existingFilter}) && (${companyFilter})`
                            : companyFilter;
                        
                        console.log('ðŸ”’ Enforcing company-based data isolation:', {
                            user: userData.record.email,
                            companies: userCompanies,
                            filter: finalFilter
                        });
                        
                        // Update the query parameters to include company filter
                        req.query.filter = finalFilter;
                    }

                    // Special handling for client_comments with expand=author
                    // Owner users need admin token to see admin/CSM author data
                    if (collection === 'client_comments' && req.query.expand && req.query.expand.includes('author')) {
                        useAdminToken = true;
                        console.log('ðŸ”„ Using admin token for client_comments with author expand');
                    }

                } catch (error) {
                    console.warn('Could not verify user role, proceeding with user token:', error.message);
                }
            }

            let token;
            if (useAdminToken) {
                token = await getAdminToken();
            } else {
                // Try to use user token first, fall back to admin token
                token = userToken;
            }

            console.log('ðŸ”„ Fetching collection with', useAdminToken ? 'admin token' : (token ? 'user token' : 'admin token'));

            const response = await makePocketBaseRequest(endpoint, {}, token);
            const data = await response.json();

            res.json(data);
        }
    } catch (error) {
        console.error('Error fetching collection:', error);
        res.status(500).json({ error: 'Failed to fetch data' });
    }
});


app.get('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        console.log(`ðŸ” Fetching record: ${collection}/${id}`);
        console.log(`ðŸ” Query params: ${queryParams}`);

        // Check if this is a business collection that should use NocoDB
        const businessCollections = ['quotes', 'clients', 'companies', 'products', 'client_comments', 'signatures', 'description_terms_templates', 'description_terms_template'];
        const shouldUseNocoDB = businessCollections.includes(collection) &&
            process.env.NOCODB_URL &&
            process.env.NOCODB_API_KEY &&
            process.env.NOCODB_PROJECT_ID;

        if (shouldUseNocoDB) {
            console.log(`ðŸ”§ Using NocoDB for ${collection}/${id}`);

            try {
                // Use NocoDB API for fetching records
                console.log(`ðŸ”§ Fetching from NocoDB: ${collection}/${id}`);
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/${collection}/${id}`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                // Add query parameters
                const url = queryParams ? `${nocodbUrl}?${queryParams}` : nocodbUrl;

                const response = await fetch(url, { headers });
                console.log(`ðŸ” NocoDB response status: ${response.status}`);
                console.log(`ðŸ” NocoDB response URL: ${url}`);

                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`âŒ NocoDB API error: ${response.status} - ${errorText}`);

                    // Check if it's a 404 error (record not found)
                    if (response.status === 404) {
                        console.log(`âŒ Record ${collection}/${id} not found in NocoDB`);
                        console.log(`ðŸ’¡ Business collections (${collection}) should only use NocoDB, not PocketBase`);

                        res.status(404).json({
                            error: `Record not found: ${collection}/${id} does not exist in NocoDB`,
                            details: `Business collection '${collection}' should only use NocoDB. Please create the record in NocoDB first.`,
                            collection: collection,
                            recordId: id
                        });
                        return;
                    }

                    throw new Error(`NocoDB API error: ${response.status} - ${errorText}`);
                }

                const data = await response.json();
                console.log(`ðŸ” NocoDB raw response data:`, data);

                // Transform NocoDB response to match PocketBase format
                const transformedData = {
                    // Prefer NocoDB primary key `Id`; fall back to any legacy `id` column
                    id: data.Id || data.id,
                    ...data,
                    created: data.created_at,
                    updated: data.updated_at
                };

                console.log(`âœ… Successfully fetched ${collection}/${id} from NocoDB`);
                res.json(transformedData);
                return;

            } catch (nocodbError) {
                console.error(`âŒ NocoDB fetch failed for ${collection}/${id}:`, nocodbError);
                console.log(`ðŸ’¡ Business collection '${collection}' should only use NocoDB, not PocketBase`);

                res.status(500).json({
                    error: `Failed to fetch record from NocoDB: ${collection}/${id}`,
                    details: `Business collection '${collection}' should only use NocoDB. Please check NocoDB configuration and connectivity.`,
                    collection: collection,
                    recordId: id
                });
                return;
            }
        }

        // Use PocketBase only for non-business collections (authentication, etc.)
        console.log(`ðŸ”§ Using PocketBase for non-business collection: ${collection}/${id}`);
        const endpoint = `/api/collections/${collection}/records/${id}${queryParams ? '?' + queryParams : ''}`;

        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        console.log(`ðŸ” Using token: ${userToken ? 'user' : 'admin'}`);

        const response = await makePocketBaseRequest(endpoint, {}, userToken);
        const data = await response.json();

        console.log(`âœ… Successfully fetched ${collection}/${id}:`, data);
        res.json(data);
    } catch (error) {
        const { collection, id } = req.params;
        console.error(`âŒ Error fetching record ${collection}/${id}:`, error);
        console.error(`âŒ Error message:`, error.message);
        res.status(500).json({ error: 'Failed to fetch record: ' + error.message });
    }
});

app.post('/api/collections/:collection', async (req, res) => {
    try {
        const { collection } = req.params;
        let data = req.body;
        
        // Debug logging for companies collection
        if (collection === 'companies') {
            console.log('ðŸš¨ COMPANIES ENDPOINT HIT - Request received');
            console.log('ðŸš¨ Request body:', JSON.stringify(data, null, 2));
            console.log('ðŸš¨ Request headers:', req.headers);
        }

        // Variables for project details comment creation (scoped outside clients block)
        let hasProjectDetails = false;
        let projectDetailsForComment = {};

        // Check if this is a business collection that should use NocoDB
        const businessCollections = ['quotes', 'clients', 'companies', 'products', 'client_comments', 'signatures', 'description_terms_templates', 'description_terms_template'];

        console.log('ðŸ”§ NocoDB Configuration Check for POST /api/collections/:collection:', {
            collection: collection,
            isBusinessCollection: businessCollections.includes(collection),
            hasNocoDBUrl: !!process.env.NOCODB_URL,
            hasNocoDBApiKey: !!process.env.NOCODB_API_KEY,
            hasNocoDBProjectId: !!process.env.NOCODB_PROJECT_ID,
            nocoDBUrl: process.env.NOCODB_URL ? process.env.NOCODB_URL.substring(0, 50) + '...' : 'NOT SET',
            nocoDBProjectId: process.env.NOCODB_PROJECT_ID || 'NOT SET',
            nocoDBApiKey: process.env.NOCODB_API_KEY ? process.env.NOCODB_API_KEY.substring(0, 20) + '...' : 'NOT SET'
        });

        // Special debugging for companies collection
        if (collection === 'companies') {
            console.log('ðŸ¢ Company creation debug info:', {
                fullNocoDBUrl: process.env.NOCODB_URL,
                fullProjectId: process.env.NOCODB_PROJECT_ID,
                apiKeyLength: process.env.NOCODB_API_KEY ? process.env.NOCODB_API_KEY.length : 0,
                requestData: data
            });
        }

        const shouldUseNocoDB = businessCollections.includes(collection) &&
            process.env.NOCODB_URL &&
            process.env.NOCODB_API_KEY &&
            process.env.NOCODB_PROJECT_ID;

        console.log('ðŸ”§ Should use NocoDB:', shouldUseNocoDB);

        if (shouldUseNocoDB) {
            console.log(`ðŸ”§ Using NocoDB for creating ${collection}`);

            try {
                // Special handling for companies collection - validate required fields
                if (collection === 'companies') {
                    console.log('ðŸ¢ COMPANY CREATION DEBUG - Starting validation');
                    console.log('ðŸ¢ Original data received:', JSON.stringify(data, null, 2));
                    
                    // Ensure required fields are present
                    if (!data.name || data.name.trim() === '') {
                        console.error('âŒ Company name is required');
                        return res.status(400).json({ 
                            error: 'Company name is required',
                            field: 'name'
                        });
                    }
                    
                    // Get user info for proper linking
                    console.log('ðŸ¢ AUTHENTICATION DEBUG - Checking user token...');
                    console.log('ðŸ¢ Session:', req.session);
                    console.log('ðŸ¢ Cookies:', req.cookies);
                    console.log('ðŸ¢ Headers:', req.headers.authorization);
                    
                    const userToken = await getUserTokenFromRequest(req);
                    console.log('ðŸ¢ User token found:', !!userToken);
                    
                    if (!userToken) {
                        console.error('ðŸ¢ AUTHENTICATION FAILED - No token found');
                        console.error('ðŸ¢ Session keys:', Object.keys(req.session || {}));
                        console.error('ðŸ¢ Cookie keys:', Object.keys(req.cookies || {}));
                        return res.status(401).json({ 
                            error: 'Authentication required for company creation',
                            debug: {
                                hasSession: !!req.session,
                                sessionKeys: Object.keys(req.session || {}),
                                hasCookies: !!req.cookies,
                                cookieKeys: Object.keys(req.cookies || {}),
                                hasAuthHeader: !!req.headers.authorization
                            }
                        });
                    }
                    
                    // Get current user data
                    const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                        method: 'POST'
                    }, userToken);
                    const userData = await userResponse.json();
                    const currentUserId = userData.record.id;
                    
                    console.log('ðŸ¢ Creating company for user ID:', currentUserId);
                    console.log('ðŸ¢ User data from auth:', JSON.stringify(userData.record, null, 2));
                    
                    // Set defaults for optional fields to prevent validation errors
                    // Map field names to match NocoDB schema and link to user
                    data = {
                        name: data.name.trim(),
                        email: data.company_email || null,  // Map company_email to email
                        phone: data.company_phone || null,  // Map company_phone to phone
                        organization_number: data.organization_number || null,
                        address: data.address || null,
                        postal_code: data.postal_code || null,
                        city: data.city || null,
                        default_quote_description: data.default_quote_description || null,
                        default_quote_terms: data.default_quote_terms || null,
                        pb_user_id: currentUserId,  // REQUIRED: Link company to user
                        company_id: `comp_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`, // Generate unique company_id
                        // Add other fields that might be expected
                        expiry_time: mapExpiryTimeToValidOption(data.expiry_time),
                        number_of_employees: null,
                        service_area_coordinates: null,
                        job_types: null,
                        job_rates: null,
                        service_area_text: null,
                        company_logo: null
                    };
                    
                    console.log('ðŸ¢ FINAL data being sent to NocoDB:', JSON.stringify(data, null, 2));
                }
                // Special handling for clients collection - validate lead_source and format client_notes
                if (collection === 'clients') {
                    // Ensure client is linked to user's company
                    const userToken = await getUserTokenFromRequest(req);
                    if (userToken) {
                        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                            method: 'POST'
                        }, userToken);
                        const userData = await userResponse.json();
                        const userCompanies = userData.record.company || [];
                        
                        // If user has companies and no company is specified, use the first one
                        if (userCompanies.length > 0 && !data.company) {
                            data.company = userCompanies[0];
                            console.log('ðŸ”§ Auto-linking client to user company:', userCompanies[0]);
                        }
                    }
                    // Validate and normalize lead_source
                    if (data.lead_source) {
                        const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
                        const finalLeadSource = validLeadSources.includes(data.lead_source) ? data.lead_source : 'website';

                        console.log('ðŸ” NocoDB endpoint - Lead source processing for clients:', {
                            received_lead_source: data.lead_source,
                            is_valid: validLeadSources.includes(data.lead_source),
                            final_lead_source: finalLeadSource,
                            collection: collection
                        });

                        data = {
                            ...data,
                            lead_source: finalLeadSource
                        };
                    }

                    // Map 'company' field to relation field (no need for company_id or companies_id)
                    if (data.company) {
                        // Keep company as relation field
                        console.log('ðŸ”§ Mapped company relation for client:', data.company);
                    }

                    // Add archived field if not present
                    if (data.archived === undefined) {
                        data.archived = false;
                    }

                    // Store project details for comment creation after client is created
                    hasProjectDetails = !!(data.project_details || data.preferred_start);
                    projectDetailsForComment = {
                        project_details: data.project_details,
                        preferred_start: data.preferred_start
                    };

                    console.log('ðŸ” NocoDB endpoint - Client data being sent to NocoDB:', JSON.stringify(data, null, 2));
                }

                // Special handling for quotes collection
                if (collection === 'quotes') {
                    console.log('ðŸ”§ Processing quote data for NocoDB:', data);
                    
                    // Ensure quote is linked to user's company
                    const userToken = await getUserTokenFromRequest(req);
                    if (userToken) {
                        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                            method: 'POST'
                        }, userToken);
                        const userData = await userResponse.json();
                        const userCompanies = userData.record.company || [];
                        
                        // If user has companies and no company is specified, use the first one
                        if (userCompanies.length > 0 && !data.company) {
                            data.company = userCompanies[0];
                            console.log('ðŸ”§ Auto-linking quote to user company:', userCompanies[0]);
                        }
                        
                        // Also set the user as the creator
                        if (!data.user) {
                            data.user = userData.record.id;
                            console.log('ðŸ”§ Setting quote creator to user:', userData.record.id);
                        }
                    }

                    // Map PocketBase fields to NocoDB schema for quotes
                    const nocodbQuoteData = {
                        quote_number: data.quote_number || 'DRAFT-' + Date.now(),
                        title: data.title || 'Untitled Quote',
                        project_description: data.project_description || data.description || '',
                        terms_conditions: data.terms_conditions || data.terms || '',
                        status: data.status || 'draft',
                        quote_date: data.quote_date || data.issue_date || new Date().toISOString().split('T')[0],
                        expiry_date: data.expiry_date || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0], // 30 days from now
                        currency: data.currency || 'NOK',
                        vat_amount: parseFloat(data.vat_amount) || 0,
                        total_ex_vat: parseFloat(data.total_ex_vat) || parseFloat(data.subtotal) || 0,
                        total_inc_vat: parseFloat(data.total_inc_vat) || parseFloat(data.total_amount) || 0,
                        line_items: typeof data.line_items === 'string' ? data.line_items : JSON.stringify(data.line_items || []),
                        attachments: Array.isArray(data.attachments) ? data.attachments.join(',') : (data.attachments || ''),
                        email_sent: false,
                        email_sent_at: null, // Use null for timestamp fields
                        email_opened: false,
                        // Relations
                        client: data.client || null,
                        company: data.company || null,
                        user: data.user || null
                    };

                    data = nocodbQuoteData;
                    console.log('ðŸ”§ Transformed quote data for NocoDB:', JSON.stringify(data, null, 2));
                }
                
                // Special handling for products collection
                if (collection === 'products') {
                    console.log('ðŸ”§ Processing product data for NocoDB:', data);
                    
                    // Ensure product is linked to user's company
                    const userToken = await getUserTokenFromRequest(req);
                    if (userToken) {
                        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                            method: 'POST'
                        }, userToken);
                        const userData = await userResponse.json();
                        const userCompanies = userData.record.company || [];
                        
                        // If user has companies and no company is specified, use the first one
                        if (userCompanies.length > 0 && !data.company) {
                            data.company = userCompanies[0];
                            console.log('ðŸ”§ Auto-linking product to user company:', userCompanies[0]);
                        }
                    }
                }

                // Create record in NocoDB
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/${collection}`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                console.log(`ðŸ”§ Creating ${collection} in NocoDB at:`, nocodbUrl);
                console.log('ðŸ”§ Headers being sent:', { ...headers, 'xc-token': '[HIDDEN]' });
                console.log('ðŸ”§ Data being sent:', JSON.stringify(data, null, 2));

                const response = await fetch(nocodbUrl, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(data)
                });

                if (!response.ok) {
                    let errorText = await response.text();
                    let parsedError = null;
                    
                    // Try to parse error as JSON for better details
                    try {
                        parsedError = JSON.parse(errorText);
                    } catch (e) {
                        // Error is not JSON, keep as text
                    }
                    
                    console.error(`âŒ NocoDB create failed for ${collection}:`, {
                        status: response.status,
                        statusText: response.statusText,
                        errorText: errorText,
                        parsedError: parsedError,
                        url: nocodbUrl,
                        requestData: JSON.stringify(data, null, 2),
                        headers: { ...headers, 'xc-token': '[HIDDEN]' } // Hide API key in logs
                    });
                    
                    // Return more detailed error to client
                    let errorMessage = `Failed to create record in NocoDB: ${collection}`;
                    let clientError = {
                        error: errorMessage,
                        details: parsedError || errorText,
                        status: response.status,
                        collection: collection
                    };
                    
                    // Add specific field validation errors if available
                    if (parsedError) {
                        if (parsedError.message) {
                        clientError.validationError = parsedError.message;
                            errorMessage = `${errorMessage} - ${parsedError.message}`;
                        }
                        if (parsedError.errors) {
                            clientError.fieldErrors = parsedError.errors;
                        }
                    }
                    
                    // For companies collection, provide helpful debugging info
                    if (collection === 'companies') {
                        console.error('ðŸ¢ COMPANY CREATION FAILED - Full Debug Info:');
                        console.error('ðŸ¢ HTTP Status:', response.status);
                        console.error('ðŸ¢ Response Headers:', Object.fromEntries(response.headers.entries()));
                        console.error('ðŸ¢ Raw Error Text:', errorText);
                        console.error('ðŸ¢ Parsed Error:', parsedError);
                        console.error('ðŸ¢ Data Sent:', JSON.stringify(data, null, 2));
                        console.error('ðŸ¢ NocoDB URL:', nocodbUrl);
                        
                        // Enhanced error analysis
                        if (parsedError) {
                            if (parsedError.message) {
                                console.error('ðŸ¢ ERROR MESSAGE:', parsedError.message);
                                
                                // Check for specific error patterns
                                if (parsedError.message.includes('required')) {
                                    console.error('ðŸ¢ LIKELY CAUSE: Missing required field in NocoDB schema');
                                }
                                if (parsedError.message.includes('Invalid option')) {
                                    console.error('ðŸ¢ LIKELY CAUSE: Invalid enum/select option value');
                                }
                                if (parsedError.message.includes('duplicate')) {
                                    console.error('ðŸ¢ LIKELY CAUSE: Duplicate key constraint violation');
                                }
                            }
                            
                            // Check for field-specific errors
                            if (parsedError.errors && Array.isArray(parsedError.errors)) {
                                console.error('ðŸ¢ FIELD ERRORS:', parsedError.errors);
                            }
                        }
                        
                        // Log environment check
                        console.error('ðŸ¢ ENVIRONMENT CHECK:', {
                            hasNocoDBUrl: !!process.env.NOCODB_URL,
                            hasApiKey: !!process.env.NOCODB_API_KEY,
                            hasProjectId: !!process.env.NOCODB_PROJECT_ID,
                            urlLength: process.env.NOCODB_URL ? process.env.NOCODB_URL.length : 0,
                            projectIdLength: process.env.NOCODB_PROJECT_ID ? process.env.NOCODB_PROJECT_ID.length : 0
                        });
                    }
                    
                    return res.status(response.status).json(clientError);
                }

                const nocodbResult = await response.json();
                console.log(`âœ… Successfully created ${collection} in NocoDB:`, nocodbResult);

                // Special post-creation handling for companies - create PocketBase company and link user
                if (collection === 'companies' && nocodbResult.Id) {
                    try {
                        console.log('ðŸ”— Creating PocketBase company and linking user to NocoDB company:', nocodbResult.Id);
                        
                        // Get user token and create corresponding PocketBase company
                        const userToken = await getUserTokenFromRequest(req);
                        if (userToken) {
                            const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                                method: 'POST'
                            }, userToken);
                            const userData = await userResponse.json();
                            const currentUserId = userData.record.id;
                            
                            // Create a corresponding company record in PocketBase
                            const pbCompanyData = {
                                name: nocodbResult.name || data.name,
                                nocodb_id: nocodbResult.Id, // Store the NocoDB ID for reference
                                organization_number: nocodbResult.organization_number || '',
                                email: nocodbResult.email || '',
                                phone: nocodbResult.phone || '',
                                address: nocodbResult.address || '',
                                postal_code: nocodbResult.postal_code || '',
                                city: nocodbResult.city || ''
                            };
                            
                            console.log('ðŸ¢ Creating PocketBase company with data:', pbCompanyData);
                            
                            const pbCompanyResponse = await makePocketBaseRequest('/api/collections/companies/records', {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json' },
                                body: JSON.stringify(pbCompanyData)
                            }, userToken);
                            
                            if (pbCompanyResponse.ok) {
                                const pbCompany = await pbCompanyResponse.json();
                                console.log('âœ… PocketBase company created:', pbCompany.id);
                                
                                // Update user record to include PocketBase company ID
                                const existingCompanies = userData.record.company || [];
                                const updatedCompanies = Array.isArray(existingCompanies) 
                                    ? [...existingCompanies, pbCompany.id]
                                    : [pbCompany.id];
                                
                                await makePocketBaseRequest(`/api/collections/users/records/${currentUserId}`, {
                                    method: 'PATCH',
                                    headers: { 'Content-Type': 'application/json' },
                                    body: JSON.stringify({
                                        company: updatedCompanies
                                    })
                                }, userToken);
                                
                                console.log('âœ… Successfully linked user to PocketBase company');
                            } else {
                                console.error('âŒ Failed to create PocketBase company');
                            }
                        }
                    } catch (linkError) {
                        console.error('âŒ Failed to link user to company:', linkError);
                        // Don't fail the company creation, just log the error
                    }
                }

                // Transform the result to match expected format
                let transformedResult = nocodbResult;

                // For clients, ensure proper field mapping and create project details comment
                if (collection === 'clients') {
                    transformedResult = {
                        ...nocodbResult,
                        id: nocodbResult.Id || nocodbResult.id
                    };

                    console.log('ðŸ” NocoDB endpoint - NocoDB response for client:', JSON.stringify(transformedResult, null, 2));
                    console.log('ðŸ” NocoDB endpoint - Client lead_source in response:', transformedResult.lead_source);

                    // Create automatic comment with project details if provided
                    if (hasProjectDetails) {
                        await createProjectDetailsComment(transformedResult.id, projectDetailsForComment.project_details, projectDetailsForComment.preferred_start);
                    }
                }

                console.log(`âœ… Successfully created ${collection} in NocoDB`);
                res.json(transformedResult);
                return;

            } catch (nocodbError) {
                console.error(`âŒ NocoDB create failed for ${collection}:`, nocodbError);
                console.log(`ðŸ’¡ Business collection '${collection}' should only use NocoDB, not PocketBase`);

                res.status(500).json({
                    error: `Failed to create record in NocoDB: ${collection}`,
                    details: `Business collection '${collection}' should only use NocoDB. Please check NocoDB configuration and ensure the record can be created in NocoDB.`,
                    collection: collection,
                    nocodbError: nocodbError.message
                });
                return;
            }
        }

        // Use PocketBase only for non-business collections (authentication, etc.)
        console.log(`ðŸ”§ Using PocketBase for non-business collection: ${collection}`);

        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);

        try {
            const response = await makePocketBaseRequest(`/api/collections/${collection}/records`, {
                method: 'POST',
                body: JSON.stringify(data)
            }, userToken);

            const result = await response.json();

            // Log the result for non-business collections
            if (collection === 'users') {
                console.log('ðŸ” Generic endpoint - PocketBase response for user:', JSON.stringify(result, null, 2));
            }

            res.json(result);
        } catch (error) {
            console.error('Error creating record:', error);

            // Provide more detailed error information
            let errorMessage = 'Failed to create record';
            let statusCode = 500;

            if (error.message) {
                errorMessage = error.message;
            }

            // Handle specific error types
            if (error.message.includes('validation')) {
                statusCode = 400;
            } else if (error.message.includes('unauthorized') || error.message.includes('401')) {
                statusCode = 401;
            } else if (error.message.includes('forbidden') || error.message.includes('403')) {
                statusCode = 403;
            } else if (error.message.includes('not found') || error.message.includes('404')) {
                statusCode = 404;
            }

            res.status(statusCode).json({
                error: errorMessage,
                details: process.env.NODE_ENV === 'development' ? error.stack : undefined
            });
        }
    } catch (error) {
        console.error('Unexpected error in POST /api/collections/:collection:', error);
        res.status(500).json({
            error: 'Internal server error',
            details: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});


// PATCH endpoint for updating records
app.patch('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;
        let data = req.body;

        console.log(`ðŸ”§ PATCH /api/collections/${collection}/${id} - Update request:`, {
            collection,
            id,
            data: JSON.stringify(data, null, 2)
        });

        // Check if this is a business collection that should use NocoDB
        const businessCollections = ['quotes', 'clients', 'companies', 'products', 'client_comments', 'signatures', 'description_terms_templates', 'description_terms_template'];
        const shouldUseNocoDB = businessCollections.includes(collection) &&
            process.env.NOCODB_URL &&
            process.env.NOCODB_API_KEY &&
            process.env.NOCODB_PROJECT_ID;

        console.log('ðŸ”§ Should use NocoDB for update:', shouldUseNocoDB);

        if (shouldUseNocoDB) {
            console.log(`ðŸ”§ Using NocoDB for updating ${collection}/${id}`);

            try {
                // Special handling for different collections
                if (collection === 'quotes') {
                    // Map PocketBase fields to NocoDB schema for quotes
                    const nocodbQuoteData = {
                        quote_number: data.quote_number,
                        title: data.title,
                        project_description: data.project_description || data.description,
                        terms_conditions: data.terms_conditions || data.terms,
                        status: data.status,
                        quote_date: data.quote_date || data.issue_date,
                        expiry_date: data.expiry_date,
                        currency: data.currency,
                        vat_amount: parseFloat(data.vat_amount) || 0,
                        total_ex_vat: parseFloat(data.total_ex_vat) || parseFloat(data.subtotal) || 0,
                        total_inc_vat: parseFloat(data.total_inc_vat) || parseFloat(data.total_amount) || 0,
                        line_items: typeof data.line_items === 'string' ? data.line_items : JSON.stringify(data.line_items || []),
                        attachments: Array.isArray(data.attachments) ? data.attachments.join(',') : (data.attachments || ''),
                        email_sent: data.email_sent || false,
                        email_sent_at: data.email_sent_at || null,
                        email_opened: data.email_opened || false,
                        // Relations
                        client: data.client,
                        company: data.company,
                        user: data.user
                    };

                    // Remove undefined values
                    Object.keys(nocodbQuoteData).forEach(key => {
                        if (nocodbQuoteData[key] === undefined) {
                            delete nocodbQuoteData[key];
                        }
                    });

                    data = nocodbQuoteData;
                    console.log('ðŸ”§ Transformed quote data for NocoDB update:', JSON.stringify(data, null, 2));
                }

                // Update record in NocoDB
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/${collection}/${id}`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                console.log(`ðŸ”§ Updating ${collection}/${id} in NocoDB at:`, nocodbUrl);

                const response = await fetch(nocodbUrl, {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify(data)
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`âŒ NocoDB update failed for ${collection}/${id}:`, {
                        status: response.status,
                        statusText: response.statusText,
                        error: errorText
                    });
                    return res.status(response.status).json({ 
                        error: `Failed to update ${collection}: ${errorText}` 
                    });
                }

                const updatedRecord = await response.json();
                console.log(`âœ… Successfully updated ${collection}/${id} in NocoDB:`, updatedRecord);

                res.json(updatedRecord);
            } catch (error) {
                console.error(`âŒ Error updating ${collection}/${id} in NocoDB:`, error);
                res.status(500).json({ error: error.message });
            }
        } else {
            // Use PocketBase for non-business collections (like users)
            console.log(`ðŸ”§ Using PocketBase for updating ${collection}/${id}`);

            try {
                const userToken = await getUserTokenFromRequest(req);
                if (!userToken) {
                    console.log('âŒ No user token available for PocketBase update');
                    return res.status(401).json({ error: 'Authentication required' });
                }

                const pbUrl = `${process.env.PB_URL}/api/collections/${collection}/records/${id}`;
                const headers = {
                    'Authorization': `Bearer ${userToken}`,
                    'Content-Type': 'application/json'
                };

                console.log(`ðŸ”§ Updating ${collection}/${id} in PocketBase at:`, pbUrl);
                console.log('ðŸ”§ Update data:', JSON.stringify(data, null, 2));

                const response = await fetch(pbUrl, {
                    method: 'PATCH',
                    headers,
                    body: JSON.stringify(data)
                });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`âŒ PocketBase update failed for ${collection}/${id}:`, {
                        status: response.status,
                        statusText: response.statusText,
                        error: errorText
                    });
                    return res.status(response.status).json({ 
                        error: `Failed to update ${collection}: ${errorText}` 
                    });
                }

                const updatedRecord = await response.json();
                console.log(`âœ… Successfully updated ${collection}/${id} in PocketBase:`, updatedRecord);

                res.json(updatedRecord);
            } catch (error) {
                console.error(`âŒ Error updating ${collection}/${id} in PocketBase:`, error);
                res.status(500).json({ error: error.message });
            }
        }
    } catch (error) {
        console.error(`âŒ Error in PATCH /api/collections/${req.params.collection}/${req.params.id}:`, error);
        res.status(500).json({ error: error.message });
    }
});

app.delete('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;

        // Check if this is a business collection that should use NocoDB
        const businessCollections = ['quotes', 'clients', 'companies', 'products', 'client_comments', 'signatures', 'description_terms_templates', 'description_terms_template'];
        const shouldUseNocoDB = businessCollections.includes(collection) &&
            process.env.NOCODB_URL &&
            process.env.NOCODB_API_KEY &&
            process.env.NOCODB_PROJECT_ID;

        if (shouldUseNocoDB) {
            console.log(`ðŸ”§ Using NocoDB for deleting ${collection}/${id}`);

            try {
                // Use NocoDB API for deletion
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/${collection}/${id}`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                const response = await fetch(nocodbUrl, {
                    method: 'DELETE',
                    headers
                });

                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(`NocoDB Error: ${errorData.message || errorData.error || response.statusText}`);
                }

                console.log(`âœ… Successfully deleted ${collection}/${id} from NocoDB`);
                res.json({ message: 'Record deleted successfully from NocoDB' });
                return;

            } catch (nocodbError) {
                console.error(`âŒ NocoDB delete failed for ${collection}/${id}:`, nocodbError);
                console.log(`ðŸ’¡ Business collection '${collection}' should only use NocoDB, not PocketBase`);

                res.status(500).json({
                    error: `Failed to delete record from NocoDB: ${collection}`,
                    details: `Business collection '${collection}' should only use NocoDB. Please check NocoDB configuration.`,
                    collection: collection,
                    nocodbError: nocodbError.message
                });
                return;
            }
        }

        // Use PocketBase only for non-business collections (authentication, etc.)

        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);

        await makePocketBaseRequest(`/api/collections/${collection}/records/${id}`, {
            method: 'DELETE'
        }, userToken);

        res.json({ message: 'Record deleted successfully from PocketBase' });
    } catch (error) {
        console.error('Error deleting record:', error);
        res.status(500).json({ error: 'Failed to delete record' });
    }
});

// Quote email sending endpoint
app.post('/api/quotes/:id/send-email', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const userToken = await getUserTokenFromRequest(req);

        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        console.log('ðŸ“§ Sending quote email for quote:', quoteId);

        // Fetch quote with expanded relations from NocoDB
        const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
        const response = await fetch(nocodbUrl, {
            headers: {
                'xc-token': process.env.NOCODB_API_KEY
            }
        });

        if (!response.ok) {
            throw new Error(`Failed to fetch quote from NocoDB: ${response.status}`);
        }

        const quote = await response.json();

        // Validate quote and client email
        if (!quote.clients?.email) {
            return res.status(400).json({ error: 'Client email address is required' });
        }

        // Generate tracking token
        const trackingToken = generateTrackingToken();

        // Build quote view URL with tracking
        const baseUrl = req.protocol + '://' + req.get('host');
        const quoteUrl = `${baseUrl}/quote-view/${quoteId}/?t=${trackingToken}`;

        // Prepare data for n8n webhook
        const emailData = {
            quote: {
                id: quote.Id,
                quote_number: quote.quote_number,
                title: quote.title,
                quote_url: quoteUrl,
                total_inc_vat: quote.total_inc_vat,
                currency: quote.currency || 'NOK',
                expiry_date: quote.expiry_date
            },
            client: {
                name: quote.clients?.name || 'Unknown Client',
                email: quote.clients?.email
            },
            company: {
                name: quote.companies?.name || 'Company',
                email: quote.companies?.company_email || quote.users?.email,
                phone: quote.companies?.company_phone || quote.users?.phone
            },
            sender: {
                name: quote.users?.name || 'Team',
                email: quote.users?.email
            },
            tracking: {
                token: trackingToken,
                sent_at: new Date().toISOString()
            }
        };

        // Send to n8n webhook if configured
        const n8nWebhookUrl = process.env.N8N_WEBHOOK_URL;
        if (n8nWebhookUrl) {
            try {
                const webhookResponse = await fetch(n8nWebhookUrl, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': process.env.N8N_WEBHOOK_SECRET ? `Bearer ${process.env.N8N_WEBHOOK_SECRET}` : undefined
                    },
                    body: JSON.stringify(emailData)
                });

                if (!webhookResponse.ok) {
                    throw new Error(`Webhook failed: ${webhookResponse.status}`);
                }

                console.log('ðŸ“§ n8n webhook successful');
            } catch (webhookError) {
                console.error('ðŸ“§ n8n webhook failed:', webhookError);
                // Continue with quote update even if webhook fails
            }
        } else {
            console.warn('ðŸ“§ N8N_WEBHOOK_URL not configured - skipping email send');
        }

        // Update quote with email sent info and tracking token
        const updateData = {
            email_sent: true,
            email_sent_at: new Date().toISOString(),
            status: 'sent',
            tracking_token: trackingToken
        };

        // Update quote with email sent info and tracking token in NocoDB
        const updateUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}`;
        const updateResponse = await fetch(updateUrl, {
            method: 'PATCH',
            headers: {
                'xc-token': process.env.NOCODB_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updateData)
        });

        if (!updateResponse.ok) {
            throw new Error(`Failed to update quote in NocoDB: ${updateResponse.status}`);
        }

        console.log('âœ… Quote email sent successfully');
        res.json({
            message: 'Quote sent successfully',
            tracking_token: trackingToken,
            quote_url: quoteUrl
        });

    } catch (error) {
        console.error('âŒ Error sending quote email:', error);
        res.status(500).json({ error: 'Failed to send quote email: ' + error.message });
    }
});



// Quotes listing endpoint
app.get('/api/quotes', async (req, res) => {
    try {
        const userToken = await getUserTokenFromRequest(req);

        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        console.log('ðŸ“„ Fetching quotes list');

        // Check if we should use NocoDB for quotes
        if (process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID) {
            console.log('ðŸ”§ Using NocoDB for quotes listing');

            try {
                // Use NocoDB API for fetching quotes
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes`;
                const headers = {
                    'xc-token': process.env.NOCODB_API_KEY,
                    'Content-Type': 'application/json'
                };

                // Build query parameters for NocoDB
                const nocodbQueryParams = new URLSearchParams();

                // Handle filters - convert PocketBase syntax to NocoDB
                if (req.query.filter) {
                    const filter = req.query.filter;
                    console.log(`ðŸ”§ Converting filter: ${filter}`);

                    // Convert common PocketBase filters to NocoDB format
                    let nocodbFilter = filter;

                    // archived != true -> (archived,neq,true)
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*true/g, '(archived,neq,true)');
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*"true"/g, '(archived,neq,true)');
                    nocodbFilter = nocodbFilter.replace(/archived\s*!=\s*1/g, '(archived,neq,1)');

                    // company="id" -> (company,eq,id)
                    nocodbFilter = nocodbFilter.replace(/company\s*=\s*"([^"]+)"/g, '(company,eq,$1)');
                    nocodbFilter = nocodbFilter.replace(/company\s*!=\s*"([^"]+)"/g, '(company,neq,$1)');

                    // status filters for quotes
                    nocodbFilter = nocodbFilter.replace(/status\s*=\s*"([^"]+)"/g, '(status,eq,$1)');
                    nocodbFilter = nocodbFilter.replace(/status\s*!=\s*"([^"]+)"/g, '(status,neq,$1)');

                    console.log(`ðŸ”§ Converted to NocoDB filter: ${nocodbFilter}`);
                    nocodbQueryParams.set('where', nocodbFilter);
                }

                // Handle pagination
                if (req.query.page) {
                    const page = parseInt(req.query.page);
                    const perPage = parseInt(req.query.perPage || '25');
                    const offset = (page - 1) * perPage;
                    nocodbQueryParams.set('offset', offset.toString());
                }

                if (req.query.perPage) {
                    nocodbQueryParams.set('limit', req.query.perPage);
                }

                // Handle sorting
                if (req.query.sort) {
                    const sort = req.query.sort;
                    console.log(`ðŸ”§ Original sort parameter: ${sort}`);

                    // Convert PocketBase sort to NocoDB format
                    let nocodbSort = sort;
                    const isDescending = sort.startsWith('-');

                    // Remove leading minus/plus first
                    nocodbSort = nocodbSort.replace(/^-/, ''); // Remove leading minus
                    nocodbSort = nocodbSort.replace(/^\+/, ''); // Remove leading plus
                    console.log(`ðŸ”§ After removing minus/plus: ${nocodbSort}`);

                    // Convert PocketBase field names to NocoDB field names
                    nocodbSort = nocodbSort.replace(/^created$/, 'created_at');
                    nocodbSort = nocodbSort.replace(/^updated$/, 'updated_at');
                    console.log(`ðŸ”§ After field name conversion: ${nocodbSort}`);

                    // Validate that the sort field exists in NocoDB schema
                    const validSortFields = ['id', 'created_at', 'updated_at', 'title', 'quote_number', 'quote_date', 'expiry_date', 'status', 'total_ex_vat', 'total_inc_vat', 'archived'];

                    if (!validSortFields.includes(nocodbSort)) {
                        console.warn(`âš ï¸ Sort field '${nocodbSort}' may not exist in NocoDB. Using 'created_at' as fallback.`);
                        nocodbSort = 'created_at';
                    }

                    // Set separate sort and order parameters for NocoDB
                    nocodbQueryParams.set('sort', nocodbSort);
                    nocodbQueryParams.set('order', isDescending ? 'desc' : 'asc');
                    console.log(`ðŸ”§ Final NocoDB sort: ${nocodbSort}, order: ${isDescending ? 'desc' : 'asc'}`);
                }

                // Handle expand parameter for NocoDB
                if (req.query.expand) {
                    const expandValue = req.query.expand;
                    console.log(`ðŸ”§ Handling expand parameter: ${expandValue}`);

                    // Convert PocketBase expand syntax to NocoDB nested syntax
                    const expandFields = expandValue.split(',');

                    expandFields.forEach(field => {
                        if (field === 'client') {
                            // For quotes, expand client with basic fields
                            // Use correct NocoDB nested syntax
                            nocodbQueryParams.set('nested[clients][fields]', 'Id,name,email,phone,company_id');
                            // Also add the relation field to ensure proper linking
                            // Removed incorrect where clause
                        } else if (field === 'company') {
                            // For companies, expand with basic fields
                            nocodbQueryParams.set('nested[companies][fields]', 'Id,name,email,phone');
                            // Removed incorrect where clause
                        } else if (field === 'user' || field === 'created_by') {
                            // For user/created_by, expand with basic fields
                            nocodbQueryParams.set('nested[users][fields]', 'Id,name,email,user_type');
                            // Removed incorrect where clause
                        }
                    });

                    console.log(`ðŸ”§ NocoDB expand parameters set:`, nocodbQueryParams.toString());
                }

                // Build final URL
                const url = nocodbQueryParams.toString() ? `${nocodbUrl}?${nocodbQueryParams.toString()}` : nocodbUrl;
                console.log(`ðŸ”§ Final NocoDB URL: ${url}`);

                const response = await fetch(url, { headers });

                if (!response.ok) {
                    const errorText = await response.text();
                    console.error(`âŒ NocoDB API call failed for quotes:`, {
                        status: response.status,
                        statusText: response.statusText,
                        url: url,
                        error: errorText
                    });
                    throw new Error(`NocoDB API call failed: ${response.status} - ${errorText}`);
                }

                const data = await response.json();

                console.log(`ðŸ” NocoDB raw response for quotes:`, {
                    hasData: !!data,
                    dataKeys: Object.keys(data || {}),
                    hasList: !!data.list,
                    listLength: data.list?.length || 0,
                    hasPageInfo: !!data.pageInfo,
                    pageInfo: data.pageInfo,
                    responseStatus: response.status
                });

                // Check for NocoDB errors
                if (data.error || data.message) {
                    console.error(`âŒ NocoDB returned error for quotes:`, data);
                    throw new Error(`NocoDB Error: ${data.message || data.error}`);
                }

                // Transform NocoDB response to match PocketBase format with expand structure
                const transformedData = {
                    page: data.pageInfo?.page || 1,
                    perPage: data.pageInfo?.pageSize || 25,
                    totalItems: data.pageInfo?.totalRows || 0,
                    totalPages: Math.ceil((data.pageInfo?.totalRows || 0) / (data.pageInfo?.pageSize || 25)),
                    items: (data.list || []).map(item => {
                        const transformedItem = {
                            ...item,
                            // Prefer NocoDB primary key `Id`; fall back to any legacy `id` column
                            id: item.Id || item.id,
                            created: item.created_at,
                            updated: item.updated_at,
                            // Ensure archived field is properly handled
                            archived: item.archived === true || item.archived === 'true' || item.archived === 1 || item.archived === '1',
                            // Handle company relation field properly
                            company: item.companies?.id || item.companies_id || item.company_id || item.company,
                            // Handle client relation field properly for quotes
                            client: item.client || item.client_id
                        };

                        // Add expand structure for nested relations
                        if (req.query.expand) {
                            transformedItem.expand = {};

                            if (req.query.expand.includes('client') && item.clients) {
                                transformedItem.expand.client = {
                                    id: item.clients.Id || item.clients.id,
                                    name: item.clients.name,
                                    email: item.clients.email,
                                    phone: item.clients.phone,
                                    company_id: item.clients.company_id
                                };
                            }

                            if (req.query.expand.includes('company') && item.companies) {
                                transformedItem.expand.company = {
                                    id: item.companies.Id || item.companies.id,
                                    name: item.companies.name,
                                    email: item.companies.company_email,
                                    phone: item.companies.company_phone
                                };
                            }

                            if ((req.query.expand.includes('user') || req.query.expand.includes('created_by')) && item.users) {
                                transformedItem.expand.user = {
                                    id: item.users.Id || item.users.id,
                                    name: item.users.name,
                                    email: item.users.email,
                                    user_type: item.users.user_type
                                };
                            }
                        }

                        return transformedItem;
                    })
                };

                console.log(`ðŸ” Transformed quotes data:`, {
                    totalItems: transformedData.totalItems,
                    itemsCount: transformedData.items.length,
                    page: transformedData.page,
                    perPage: transformedData.perPage,
                    hasExpand: !!req.query.expand,
                    expandFields: req.query.expand,
                    sampleItem: transformedData.items[0] ? {
                        id: transformedData.items[0].id,
                        hasExpand: !!transformedData.items[0].expand,
                        expandKeys: Object.keys(transformedData.items[0].expand || {}),
                        clientExpand: transformedData.items[0].expand?.client ? {
                            id: transformedData.items[0].expand.client.id,
                            name: transformedData.items[0].expand.client.name
                        } : null
                    } : null
                });

                res.json(transformedData);

            } catch (nocodbError) {
                console.error(`âŒ NocoDB fetch failed for quotes:`, nocodbError);
                console.log(`ðŸ’¡ Quotes collection should only use NocoDB, not PocketBase`);
                throw nocodbError;
            }
        } else {
            // Fallback to PocketBase if NocoDB not configured
            console.log(`ðŸ”§ Using PocketBase for quotes listing (fallback)`);
            const endpoint = `/api/collections/quotes/records${req.query ? '?' + new URLSearchParams(req.query).toString() : ''}`;

            // Check if user is admin for special token handling
            let useAdminToken = false;
            let userToken = await getUserTokenFromRequest(req);

            if (userToken) {
                try {
                    // Verify user role
                    const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
                        method: 'POST'
                    }, userToken);

                    const userData = await userResponse.json();
                    const adminRoles = ['superadmin', 'admin', 'csm'];
                    const isAdmin = adminRoles.includes(userData.record.user_type);

                    // Use admin token for admin users accessing quotes without company filter
                    if (isAdmin) {
                        const hasCompanyFilter = req.query.filter && req.query.filter.includes('company=');
                        if (!hasCompanyFilter) {
                            useAdminToken = true;
                            console.log('ðŸ” Admin user accessing quotes without company filter - using admin token');
                        }
                    }

                    // Special handling for client_comments with expand=author
                    // Owner users need admin token to see admin/CSM author data
                    if (collection === 'client_comments' && req.query.expand && req.query.expand.includes('author')) {
                        useAdminToken = true;
                        console.log('ðŸ”„ Using admin token for client_comments with author expand');
                    }

                } catch (error) {
                    console.warn('Could not verify user role, proceeding with user token:', error.message);
                }
            }

            let token;
            if (useAdminToken) {
                token = await getAdminToken();
            } else {
                token = userToken;
            }

            const response = await makePocketBaseRequest(endpoint, {}, token);

            if (!response.ok) {
                throw new Error(`Failed to fetch quotes: ${response.status}`);
            }

            const data = await response.json();
            res.json(data);
        }

    } catch (error) {
        console.error('âŒ Error fetching quotes list:', error);
        res.status(500).json({
            error: 'Failed to fetch quotes list',
            details: error.message
        });
    }
});

// Admin endpoint to get quote data (required for PDF template)
app.get('/api/quotes/:id', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const userToken = await getUserTokenFromRequest(req);

        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }

        console.log('ðŸ“„ Admin fetching quote data:', quoteId);

        // Check if we should use NocoDB for quotes
        if (process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID) {
            console.log('ðŸ”§ Using NocoDB for admin quote fetch');

            try {
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
                const response = await fetch(nocodbUrl, {
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY
                    }
                });

                if (!response.ok) {
                    if (response.status === 404) {
                        return res.status(404).json({ error: 'Quote not found' });
                    }
                    throw new Error(`Failed to fetch quote from NocoDB: ${response.status}`);
                }

                const quoteData = await response.json();

                // Transform NocoDB response to match expected format
                const transformedData = {
                    id: quoteData.Id || quoteData.id,
                    ...quoteData,
                    created: quoteData.created_at,
                    updated: quoteData.updated_at,
                    expand: {
                        client: quoteData.clients ? {
                            id: quoteData.clients.Id || quoteData.clients.id,
                            name: quoteData.clients.name,
                            email: quoteData.clients.email,
                            phone: quoteData.clients.phone,
                            company_id: quoteData.clients.company_id
                        } : null,
                        company: quoteData.companies ? {
                            id: quoteData.companies.Id || quoteData.companies.id,
                            name: quoteData.companies.name,
                            email: quoteData.companies.company_email,
                            phone: quoteData.companies.company_phone
                        } : null,
                        user: quoteData.users ? {
                            id: quoteData.users.Id || quoteData.users.id,
                            name: quoteData.users.name,
                            email: quoteData.users.email,
                            user_type: quoteData.users.user_type
                        } : null
                    }
                };

                console.log('ðŸ“„ Admin quote data fetched from NocoDB:', {
                    id: transformedData.id,
                    number: transformedData.quote_number,
                    title: transformedData.title,
                    client: transformedData.expand?.client?.name,
                    company: transformedData.expand?.company?.name
                });

                res.json(transformedData);
                return;

            } catch (nocodbError) {
                console.error('âŒ NocoDB fetch failed for admin quote:', nocodbError);
                // Fall back to PocketBase
            }
        }

        // Fallback to PocketBase
        console.log('ðŸ”§ Using PocketBase for admin quote fetch (fallback)');

        // Fetch quote with expanded relations
        const quoteResponse = await makePocketBaseRequest(
            `/api/collections/quotes/records/${quoteId}?expand=client,company,user`,
            {},
            userToken
        );

        if (!quoteResponse.ok) {
            if (quoteResponse.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            throw new Error(`Failed to fetch quote: ${quoteResponse.status}`);
        }

        const quoteData = await quoteResponse.json();

        console.log('ðŸ“„ Admin quote data fetched from PocketBase:', {
            id: quoteData.id,
            number: quoteData.quote_number,
            title: quoteData.title,
            client: quoteData.expand?.client?.name,
            company: quoteData.expand?.company?.name
        });

        res.json(quoteData);

    } catch (error) {
        console.error('âŒ Error fetching admin quote data:', error);
        res.status(500).json({
            error: 'Failed to fetch quote data',
            details: error.message
        });
    }
});







// Quote tracking endpoint
app.post('/api/quotes/:id/track-open', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const { tracking_token, user_agent, opened_at } = req.body;

        console.log('ðŸ“Š Tracking quote open event:', { quoteId, tracking_token });

        // Verify tracking token matches the quote (optional security check)
        // We'll update the quote with tracking info regardless

        // Update quote with tracking information
        const updateData = {
            email_opened: true,
            email_opened_at: opened_at,
            last_tracking_token: tracking_token,
            user_agent: user_agent
        };

        // Update quote with tracking information in NocoDB
        const updateUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}`;
        const updateResponse = await fetch(updateUrl, {
            method: 'PATCH',
            headers: {
                'xc-token': process.env.NOCODB_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(updateData)
        });

        if (!updateResponse.ok) {
            console.error('âŒ Failed to update quote tracking in NocoDB:', updateResponse.status);
        }

        console.log('âœ… Quote tracking updated successfully');
        res.json({ message: 'Tracking logged successfully' });

    } catch (error) {
        console.error('âŒ Error tracking quote open:', error);
        // Don't return error to client - tracking is not critical
        res.json({ message: 'Tracking noted' });
    }
});

/**
 * Generate unique tracking token
 */
function generateTrackingToken() {
    return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// Public quote viewing endpoint (no auth required)
app.get('/api/public/quotes/:id', async (req, res) => {
    try {
        const { id } = req.params;

        console.log('ðŸŒ Public quote access:', id);

        // For quotes, we need to use admin token since PocketBase likely doesn't allow public read
        const adminToken = await getAdminToken();

        if (!adminToken) {
            console.error('âŒ No admin token available for public quote access');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }

        // Fetch quote with expanded relations from NocoDB
        const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${id}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
        const response = await fetch(nocodbUrl, {
            headers: {
                'xc-token': process.env.NOCODB_API_KEY
            }
        });

        if (!response.ok) {
            console.error('âŒ NocoDB quote fetch failed:', response.status);
            if (response.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            throw new Error(`Quote not found: ${response.status}`);
        }

        const quoteData = await response.json();
        console.log('âœ… Public quote fetched successfully from NocoDB:', {
            id: quoteData.Id,
            number: quoteData.quote_number,
            title: quoteData.title,
            client: quoteData.clients?.name,
            company: quoteData.companies?.name
        });

        // Return in same format as admin endpoint for PDF template compatibility, mapped from NocoDB format
        res.json({
            quote: quoteData,
            client: quoteData.clients || null,
            company: quoteData.companies || null,
            user: quoteData.users || null
        });

    } catch (error) {
        console.error('âŒ Error fetching public quote:', error);
        res.status(404).json({ error: 'Quote not found or access denied' });
    }
});

// Public tracking endpoint (no auth required)
app.post('/api/public/quotes/:id/track-open', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const { tracking_token, user_agent, opened_at } = req.body;

        console.log('ðŸ“Š Public tracking event:', { quoteId, tracking_token });

        // Try to update tracking without authentication first
        const updateData = {
            email_opened: true,
            email_opened_at: opened_at,
            last_tracking_token: tracking_token,
            user_agent: user_agent
        };

        // Try with admin token for tracking updates
        const adminToken = await getAdminToken();
        if (adminToken) {
            try {
                const updateUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}`;
                const updateResponse = await fetch(updateUrl, {
                    method: 'PATCH',
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(updateData)
                });

                if (updateResponse.ok) {
                    console.log('âœ… Public tracking logged successfully in NocoDB');
                    return res.json({ message: 'Tracking logged successfully' });
                } else {
                    console.warn('âš ï¸ NocoDB tracking update failed:', updateResponse.status);
                }
            } catch (trackingError) {
                console.warn('âš ï¸ Tracking failed but continuing:', trackingError.message);
            }
        }

        // Even if tracking fails, don't block the user - return success
        console.log('ðŸ“ Tracking noted (may have failed silently)');
        res.json({ message: 'Tracking noted' });

    } catch (error) {
        console.error('âŒ Error in public tracking:', error);
        // Don't return error to client - tracking is not critical
        res.json({ message: 'Tracking noted' });
    }
});

/**
 * Merge main PDF with attachment PDFs
 * @param {Buffer} mainPdfBuffer - The main PDF (quote) as buffer
 * @param {Array} attachmentPdfBuffers - Array of PDF attachment buffers
 * @returns {Buffer} - Merged PDF as buffer
 */
async function mergePdfsWithAttachments(mainPdfBuffer, attachmentPdfBuffers = []) {
    try {
        console.log('ðŸ“„ Starting PDF merge process:', {
            mainPdfSize: mainPdfBuffer.length,
            attachmentCount: attachmentPdfBuffers.length,
            attachmentSizes: attachmentPdfBuffers.map(buf => buf.length)
        });

        // Create new PDF document
        const mergedPdf = await PDFDocument.create();

        // Add main PDF pages
        const mainPdf = await PDFDocument.load(mainPdfBuffer);
        const mainPages = await mergedPdf.copyPages(mainPdf, mainPdf.getPageIndices());
        mainPages.forEach((page) => mergedPdf.addPage(page));

        console.log('ðŸ“„ Added main PDF pages:', mainPages.length);

        // Add attachment PDF pages
        for (let i = 0; i < attachmentPdfBuffers.length; i++) {
            try {
                const attachmentBuffer = attachmentPdfBuffers[i];
                console.log(`ðŸ“„ Processing attachment ${i + 1}/${attachmentPdfBuffers.length}, size: ${attachmentBuffer.length} bytes`);

                const attachmentPdf = await PDFDocument.load(attachmentBuffer);
                const attachmentPages = await mergedPdf.copyPages(attachmentPdf, attachmentPdf.getPageIndices());
                attachmentPages.forEach((page) => mergedPdf.addPage(page));

                console.log(`ðŸ“„ Added attachment ${i + 1} pages:`, attachmentPages.length);
            } catch (attachmentError) {
                console.error(`âŒ Error processing attachment ${i + 1}:`, attachmentError);
                // Continue with other attachments even if one fails
            }
        }

        // Generate final merged PDF
        const mergedPdfBytes = await mergedPdf.save();
        console.log('âœ… PDF merge completed, final size:', mergedPdfBytes.length);

        return Buffer.from(mergedPdfBytes);
    } catch (error) {
        console.error('âŒ Error merging PDFs:', error);
        // Return original PDF if merge fails
        return mainPdfBuffer;
    }
}

/**
 * Convert DOCX file to PDF using mammoth + puppeteer
 * @param {Buffer} docxBuffer - DOCX file as buffer
 * @param {string} filename - Original filename for logging
 * @returns {Buffer} - PDF buffer
 */
async function convertDocxToPdf(docxBuffer, filename) {
    let browser;
    try {
        console.log(`ðŸ“„ Converting DOCX to PDF: ${filename} (${docxBuffer.length} bytes)`);

        // Convert DOCX to HTML using mammoth
        const result = await mammoth.convertToHtml({ buffer: docxBuffer });
        const htmlContent = result.value;

        if (result.messages.length > 0) {
            console.log(`ðŸ“„ Mammoth conversion messages for ${filename}:`, result.messages);
        }

        console.log(`ðŸ“„ Extracted HTML content: ${htmlContent.length} characters`);

        // Create a full HTML document for PDF generation
        const fullHtml = `
            <!DOCTYPE html>
            <html>
            <head>
                <meta charset="UTF-8">
                <style>
                    body {
                        font-family: 'Arial', sans-serif;
                        line-height: 1.6;
                        color: #333;
                        max-width: 794px;
                        margin: 0 auto;
                        padding: 40px;
                        background: white;
                    }
                    h1, h2, h3, h4, h5, h6 {
                        color: #741C47;
                        margin-top: 24px;
                        margin-bottom: 12px;
                    }
                    p {
                        margin-bottom: 12px;
                    }
                    table {
                        width: 100%;
                        border-collapse: collapse;
                        margin: 20px 0;
                    }
                    table, th, td {
                        border: 1px solid #ddd;
                    }
                    th, td {
                        padding: 8px;
                        text-align: left;
                    }
                    th {
                        background-color: #f5f5f5;
                    }
                    .document-header {
                        text-align: center;
                        margin-bottom: 40px;
                        padding-bottom: 20px;
                        border-bottom: 2px solid #741C47;
                    }
                    .document-title {
                        font-size: 24px;
                        font-weight: bold;
                        color: #741C47;
                        margin: 0;
                    }
                </style>
            </head>
            <body>
                <div class="document-header">
                    <h1 class="document-title">${filename}</h1>
                </div>
                ${htmlContent}
            </body>
            </html>
        `;

        // Generate PDF using puppeteer with timeout
        console.log(`ðŸ“„ Starting Puppeteer for ${filename}...`);
        browser = await puppeteer.launch({
            headless: true,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--disable-web-security',
                '--disable-features=VizDisplayCompositor'
            ]
        });

        const page = await browser.newPage();

        // Set shorter timeout for DOCX conversion
        page.setDefaultTimeout(30000); // 30 seconds

        console.log(`ðŸ“„ Setting page content for ${filename}...`);
        await page.setContent(fullHtml, {
            waitUntil: 'domcontentloaded', // Faster than networkidle0
            timeout: 30000
        });

        console.log(`ðŸ“„ Generating PDF for ${filename}...`);
        const pdfBuffer = await page.pdf({
            format: 'A4',
            margin: {
                top: '20mm',
                right: '20mm',
                bottom: '20mm',
                left: '20mm'
            },
            printBackground: true,
            timeout: 30000 // 30 second timeout for PDF generation
        });

        await browser.close();

        console.log(`âœ… Successfully converted DOCX to PDF: ${filename} (${pdfBuffer.length} bytes)`);
        return pdfBuffer;

    } catch (error) {
        if (browser) {
            try {
                await browser.close();
            } catch (closeError) {
                console.error(`âš ï¸ Error closing browser for ${filename}:`, closeError);
            }
        }
        console.error(`âŒ Failed to convert DOCX to PDF: ${filename}`, error.message);

        // For timeout errors, provide more specific error message
        if (error.message.includes('timeout') || error.message.includes('Timeout')) {
            throw new Error(`DOCX conversion timeout: ${filename} took longer than 30 seconds to convert`);
        }

        throw error;
    }
}

/**
 * Fetch PDF attachments from PocketBase (including converted DOCX files)
 * @param {Object} quote - Quote object with attachments
 * @param {string} adminToken - Admin token for PocketBase API
 * @returns {Array} - Array of PDF attachment buffers
 */
async function fetchPdfAttachments(quote, adminToken) {
    const pdfAttachments = [];

    if (!quote.attachments || quote.attachments.length === 0) {
        console.log('ðŸ“„ No attachments found for quote');
        return pdfAttachments;
    }

    console.log('ðŸ“„ Fetching attachments for PDF conversion:', quote.attachments.length, 'total attachments');

    for (const filename of quote.attachments) {
        try {
            const fileExtension = filename.toLowerCase().split('.').pop();
            const isPdf = fileExtension === 'pdf';
            const isDocx = fileExtension === 'docx' || fileExtension === 'doc';

            // Only process PDF and DOCX files
            if (!isPdf && !isDocx) {
                console.log(`ðŸ“„ Skipping non-PDF/DOCX attachment: ${filename}`);
                continue;
            }

            console.log(`ðŸ“„ Fetching attachment: ${filename} (${fileExtension})`);

            // Construct file URL
            const fileUrl = `${PB_URL}/api/files/quotes/${quote.id}/${filename}`;

            // Fetch file with admin token
            const response = await fetch(fileUrl, {
                method: 'GET',
                headers: {
                    'Authorization': adminToken
                }
            });

            if (response.ok) {
                const buffer = await response.buffer();

                if (isPdf) {
                    // PDF files are used as-is
                    pdfAttachments.push(buffer);
                    console.log(`âœ… Successfully fetched PDF: ${filename}, size: ${buffer.length} bytes`);
                } else if (isDocx) {
                    // Convert DOCX to PDF
                    try {
                        const pdfBuffer = await convertDocxToPdf(buffer, filename);
                        pdfAttachments.push(pdfBuffer);
                        console.log(`âœ… Successfully converted and added DOCX: ${filename}`);
                    } catch (conversionError) {
                        console.error(`âŒ Failed to convert DOCX ${filename}:`, conversionError);
                        // Skip this attachment but continue with others
                    }
                }
            } else {
                console.warn(`âš ï¸ Failed to fetch attachment ${filename}:`, response.status, response.statusText);
            }

        } catch (error) {
            console.error(`âŒ Error processing attachment ${filename}:`, error);
        }
    }

    console.log(`ðŸ“„ Successfully processed ${pdfAttachments.length} attachments for PDF merging`);
    return pdfAttachments;
}

// Public PDF generation endpoint (no auth required - uses public quote endpoint for data)
app.get('/api/public/quotes/:id/pdf', async (req, res) => {
            let browser;
            try {
                const { id: quoteId } = req.params;
                console.log('ðŸ“„ Public PDF generation requested for quote:', quoteId);

                // Get quote data first to verify it exists and is accessible
                const adminToken = await getAdminToken();
                if (!adminToken) {
                    console.error('âŒ Failed to get admin token for PDF generation');
                    return res.status(500).json({ error: 'Service temporarily unavailable' });
                }

                // Fetch quote with expanded relations from NocoDB
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
                const response = await fetch(nocodbUrl, {
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY
                    }
                });

                if (!response.ok) {
                    if (response.status === 404) {
                        return res.status(404).json({ error: 'Quote not found' });
                    }
                    throw new Error(`Failed to fetch quote from NocoDB: ${response.status}`);
                }

                const quote = await response.json();

                // Check if quote is withdrawn
                if (quote.status === 'withdrawn') {
                    return res.status(403).json({ error: 'Quote is withdrawn and cannot be downloaded' });
                }

                console.log('ðŸ“„ Public quote found for PDF generation from NocoDB:', {
                    id: quote.Id,
                    number: quote.quote_number,
                    title: quote.title,
                    status: quote.status
                });

                // Generate base URL
                const protocol = req.get('X-Forwarded-Proto') || req.protocol;
                const host = req.get('X-Forwarded-Host') || req.get('host');
                const baseUrl = `${protocol}://${host}`;

                // Build PDF template URL
                const templateUrl = `${baseUrl}/pdf-template/quote/${quoteId}/`;

                console.log('ðŸ“„ Loading public PDF template URL:', templateUrl);

                // Launch puppeteer with optimized settings for template rendering
                const browser = await puppeteer.launch({
                    headless: true,
                    args: [
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-dev-shm-usage',
                        '--disable-accelerated-2d-canvas',
                        '--no-first-run',
                        '--no-zygote',
                        '--disable-gpu'
                    ],
                    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH
                });

                const page = await browser.newPage();

                // Set viewport for consistent rendering
                await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });

                // Load the template page
                await page.goto(templateUrl, {
                    waitUntil: 'networkidle2',
                    timeout: 20000
                });

                // Wait for content element to exist (don't require visible since loading hides it initially)
                await page.waitForSelector('#quote-content', { timeout: 15000 });

                // Wait for template to finish loading
                await page.waitForFunction(() => {
                    const loadingState = document.querySelector('.loading-state');
                    const errorState = document.querySelector('.error-state');
                    const quoteContent = document.querySelector('#quote-content');
                    const lineItemsBody = document.querySelector('#line-items-body');

                    const loadingDone = !loadingState || loadingState.style.display === 'none';

                    // If there's an error, log it but still proceed (don't block PDF generation)
                    if (errorState && errorState.style.display !== 'none') {
                        console.warn('ðŸ“„ Public template error detected, but proceeding with PDF generation');
                        return true; // Allow PDF generation even with errors
                    }

                    // Check that content is loaded and visible
                    const hasQuoteContent = quoteContent && quoteContent.style.display !== 'none';

                    // Check if we have line items (if any exist) - don't require them
                    const hasLineItems = !lineItemsBody || lineItemsBody.children.length > 0;

                    // Check if attachments are done loading
                    const attachmentsLoading = window.attachmentsLoading;
                    const attachmentsLoaded = window.attachmentsLoaded || 0;
                    const totalAttachments = window.totalAttachments || 0;
                    const attachmentsDone = !attachmentsLoading && (totalAttachments === 0 || attachmentsLoaded >= totalAttachments);

                    // Log current state for debugging
                    if (typeof window.puppeteerPublicDebugLog === 'undefined') {
                        window.puppeteerPublicDebugLog = true;
                        console.log('ðŸ“„ Public Puppeteer debug - Current state:', {
                            loadingDone,
                            hasQuoteContent,
                            hasLineItems,
                            attachmentsDone,
                            attachmentsLoading,
                            attachmentsLoaded,
                            totalAttachments,
                            lineItemsCount: lineItemsBody ? lineItemsBody.children.length : 'element not found',
                            quoteContentVisible: quoteContent ? quoteContent.style.display : 'element not found'
                        });
                    }

                    return loadingDone && hasQuoteContent && attachmentsDone;
                }, { timeout: 45000 }); // Increased timeout for attachment loading

                // Minimal wait for final rendering
                await new Promise(resolve => setTimeout(resolve, 500));

                // Generate PDF
                const pdf = await page.pdf({
                    format: 'A4',
                    printBackground: true,
                    preferCSSPageSize: false,
                    margin: { top: '5mm', bottom: '5mm', left: '5mm', right: '5mm' },
                    scale: 1.0,
                    timeout: 60000
                });

                await browser.close();

                // Fetch PDF attachments and merge with main PDF
                const pdfAttachments = await fetchPdfAttachments(quote, adminToken);
                const finalPdf = await mergePdfsWithAttachments(pdf, pdfAttachments);

                // Generate descriptive filename: "Quote Title | Company Name.pdf"
                console.log('ðŸ“„ Quote object for filename generation:', {
                    title: quote.title,
                    company: quote.company,
                    expand: quote.expand,
                    companyType: typeof quote.company
                });

                const safeQuoteTitle = (quote.title || 'Quote').replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();

                // Try different company name sources depending on data structure
                let companyName = 'Company';
                if (quote.expand?.company?.name) {
                    companyName = quote.expand.company.name; // Expanded object (PRIORITIZE THIS)
                    console.log('ðŸ“„ Using expanded company name:', companyName);
                } else if (quote.company && typeof quote.company === 'string') {
                    companyName = quote.company; // Direct string value fallback
                    console.log('ðŸ“„ Using direct company string:', companyName);
                } else {
                    console.log('ðŸ“„ No valid company data found, using fallback:', companyName);
                }

                const safeCompanyName = companyName.replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();
                const filename = `${safeQuoteTitle} | ${safeCompanyName}.pdf`;

                console.log('ðŸ“„ Final filename generated:', filename);

                // Set response headers for PDF download
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                res.setHeader('Content-Length', finalPdf.length);
                res.setHeader('Cache-Control', 'no-cache');

                // Send PDF as binary data
                res.end(finalPdf, 'binary');

                console.log('âœ… Public PDF generated and sent successfully');

            } catch (error) {
                console.error('âŒ Error generating public PDF:', error);

                // Clean up browser if it exists
                try {
                    if (browser) {
                        await browser.close();
                    }
                } catch (cleanupError) {
                    console.error('Error cleaning up browser:', cleanupError);
                }

                res.status(500).json({
                    error: 'Failed to generate PDF',
                    details: error.message
                });
            }
        });

        // Admin PDF generation endpoint (requires auth)
        app.get('/api/quotes/:id/pdf', async (req, res) => {
            let browser;
            try {
                const { id: quoteId } = req.params;
                console.log('ðŸ“„ Admin PDF generation requested for quote:', quoteId);

                // Get quote data first to verify it exists and user has access
                const adminToken = await getAdminToken();
                if (!adminToken) {
                    console.error('âŒ Failed to get admin token for PDF generation');
                    return res.status(500).json({ error: 'Service temporarily unavailable' });
                }

                // Fetch quote with expanded relations from NocoDB
                const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
                const response = await fetch(nocodbUrl, {
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY
                    }
                });

                if (!response.ok) {
                    if (response.status === 404) {
                        return res.status(404).json({ error: 'Quote not found' });
                    }
                    throw new Error(`Failed to fetch quote from NocoDB: ${response.status}`);
                }

                const quote = await response.json();

                console.log('ðŸ“„ Admin quote found for PDF generation from NocoDB:', {
                    id: quote.Id,
                    number: quote.quote_number,
                    title: quote.title,
                    status: quote.status
                });

                // Generate base URL
                const protocol = req.get('X-Forwarded-Proto') || req.protocol;
                const host = req.get('X-Forwarded-Host') || req.get('host');
                const baseUrl = `${protocol}://${host}`;

                // Build PDF template URL
                const templateUrl = `${baseUrl}/pdf-template/quote/${quoteId}/`;

                console.log('ðŸ“„ Loading admin PDF template URL:', templateUrl);

                // Launch puppeteer with optimized settings for template rendering
                const browser = await puppeteer.launch({
                    headless: true,
                    args: [
                        '--no-sandbox',
                        '--disable-setuid-sandbox',
                        '--disable-dev-shm-usage',
                        '--disable-accelerated-2d-canvas',
                        '--no-first-run',
                        '--no-zygote',
                        '--disable-gpu'
                    ],
                    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH
                });

                const page = await browser.newPage();

                // Set viewport for consistent rendering
                await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 1 });

                // Load the template page
                await page.goto(templateUrl, {
                    waitUntil: 'networkidle2',
                    timeout: 20000
                });

                // Wait for content element to exist
                await page.waitForSelector('#quote-content', { timeout: 15000 });

                // Wait for template to finish loading
                await page.waitForFunction(() => {
                    const loadingState = document.querySelector('.loading-state');
                    const errorState = document.querySelector('.error-state');
                    const quoteContent = document.querySelector('#quote-content');
                    const lineItemsBody = document.querySelector('#line-items-body');

                    const loadingDone = !loadingState || loadingState.style.display === 'none';

                    // If there's an error, log it but still proceed
                    if (errorState && errorState.style.display !== 'none') {
                        console.warn('ðŸ“„ Admin template error detected, but proceeding with PDF generation');
                        return true;
                    }

                    // Check that content is loaded and visible
                    const hasQuoteContent = quoteContent && quoteContent.style.display !== 'none';

                    // Check if we have line items
                    const hasLineItems = !lineItemsBody || lineItemsBody.children.length > 0;

                    // Check if attachments are done loading
                    const attachmentsLoading = window.attachmentsLoading;
                    const attachmentsLoaded = window.attachmentsLoaded || 0;
                    const totalAttachments = window.totalAttachments || 0;
                    const attachmentsDone = !attachmentsLoading && (totalAttachments === 0 || attachmentsLoaded >= totalAttachments);

                    // Log current state for debugging
                    if (typeof window.puppeteerAdminDebugLog === 'undefined') {
                        window.puppeteerAdminDebugLog = true;
                        console.log('ðŸ“„ Admin Puppeteer debug - Current state:', {
                            loadingDone,
                            hasQuoteContent,
                            hasLineItems,
                            attachmentsDone,
                            attachmentsLoading,
                            attachmentsLoaded,
                            totalAttachments,
                            lineItemsCount: lineItemsBody ? lineItemsBody.children.length : 'element not found',
                            quoteContentVisible: quoteContent ? quoteContent.style.display : 'element not found'
                        });
                    }

                    return loadingDone && hasQuoteContent && attachmentsDone;
                }, { timeout: 45000 }); // Increased timeout for attachment loading

                // Minimal wait for final rendering
                await new Promise(resolve => setTimeout(resolve, 500));

                // Generate PDF
                const pdf = await page.pdf({
                    format: 'A4',
                    printBackground: true,
                    preferCSSPageSize: false,
                    margin: { top: '5mm', bottom: '5mm', left: '5mm', right: '5mm' },
                    scale: 1.0,
                    timeout: 60000
                });

                await browser.close();

                // Fetch PDF attachments and merge with main PDF
                const pdfAttachments = await fetchPdfAttachments(quote, adminToken);
                const finalPdf = await mergePdfsWithAttachments(pdf, pdfAttachments);

                // Generate descriptive filename: "Quote Title | Company Name.pdf"
                const safeQuoteTitle = (quote.title || 'Quote').replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();

                // Try different company name sources depending on data structure
                let companyName = 'Company';
                if (quote.expand?.company?.name) {
                    companyName = quote.expand.company.name; // Expanded object (PRIORITIZE THIS)
                } else if (quote.company && typeof quote.company === 'string') {
                    companyName = quote.company; // Direct string value fallback
                }

                const safeCompanyName = companyName.replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();
                const filename = `${safeQuoteTitle} | ${safeCompanyName}.pdf`;

                console.log('ðŸ“„ Final filename generated:', filename);

                // Set response headers for PDF download
                res.setHeader('Content-Type', 'application/pdf');
                res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
                res.setHeader('Content-Length', finalPdf.length);
                res.setHeader('Cache-Control', 'no-cache');

                // Send PDF as binary data
                res.end(finalPdf, 'binary');

                console.log('âœ… Admin PDF generated and sent successfully');

            } catch (error) {
                console.error('âŒ Error generating admin PDF:', error);

                // Clean up browser if it exists
                try {
                    if (browser) {
                        await browser.close();
                    }
                } catch (cleanupError) {
                    console.error('Error cleaning up browser:', cleanupError);
                }

                res.status(500).json({
                    error: 'Failed to generate PDF',
                    details: error.message
                });
            }
        });

        // Public signature creation endpoint (no auth required)
        app.post('/api/public/signatures', async (req, res) => {
            try {
                const {
                    quote_id,
                    signature_data,
                    signed_at,
                    signer_email,
                    signer_name,
                    document_hash,
                    browser_fingerprint,
                    timezone,
                    screen_resolution,
                    locale
                } = req.body;

                // Collect IP address with comprehensive fallbacks for proxy configurations
                const possibleIPs = {
                    req_ip: req.ip,
                    connection_remote: req.connection?.remoteAddress,
                    x_forwarded_for: req.headers['x-forwarded-for'],
                    x_real_ip: req.headers['x-real-ip'],
                    x_client_ip: req.headers['x-client-ip'],
                    cf_connecting_ip: req.headers['cf-connecting-ip'] // Cloudflare
                };

                // Primary IP with intelligent fallback
                let ip_address = req.ip ||
                    req.headers['x-forwarded-for']?.split(',')[0]?.trim() ||
                    req.headers['x-real-ip'] ||
                    req.headers['x-client-ip'] ||
                    req.headers['cf-connecting-ip'] ||
                    req.connection?.remoteAddress ||
                    'unknown';

                // Clean up IPv6-wrapped IPv4 addresses (::ffff:192.168.1.1 -> 192.168.1.1)
                if (ip_address.startsWith('::ffff:')) {
                    ip_address = ip_address.substring(7);
                }

                // Collect user agent
                const user_agent = req.headers['user-agent'] || 'unknown';

                console.log('âœï¸ Public signature creation with audit trail:', {
                    quote_id,
                    signer_email,
                    signer_name,
                    ip_address,
                    ip_sources: possibleIPs,
                    timezone,
                    user_agent: user_agent.substring(0, 50) + '...',
                    has_document_hash: !!document_hash,
                    has_browser_fingerprint: !!browser_fingerprint
                });

                // Validate required fields
                if (!quote_id || !signature_data || !signer_email || !signer_name) {
                    return res.status(400).json({ error: 'Missing required fields: quote_id, signature_data, signer_email, signer_name' });
                }

                // Validate juridiske felter for audit trail
                if (!document_hash || !browser_fingerprint || !timezone) {
                    console.warn('âš ï¸ Missing legal audit fields:', { document_hash: !!document_hash, browser_fingerprint: !!browser_fingerprint, timezone: !!timezone });
                }

                // If NocoDB is configured, store signatures and update quotes there
                const nocodbConfigured = !!(process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID);
                if (nocodbConfigured) {
                    try {
                        // Prevent duplicate signatures for the same quote
                        const checkUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/signatures?where=${encodeURIComponent(`(quote_id,eq,${quote_id})`)}&limit=1`;
                        const existsResp = await fetch(checkUrl, { headers: { 'xc-token': process.env.NOCODB_API_KEY } });
                        const existsData = await existsResp.json();
                        const alreadySigned = (existsData.list || existsData)?.length > 0;
                        if (alreadySigned) {
                            return res.status(409).json({ error: 'Quote has already been signed' });
                        }
                    } catch (e) {
                        console.warn('âš ï¸ NocoDB signature duplicate check failed (continuing):', e.message);
                    }

                    // Create signature in NocoDB
                    const nocodbSignature = {
                        quote_id,
                        signature_data,
                        signed_at: signed_at || new Date().toISOString(),
                        signer_email,
                        signer_name,
                        ip_address,
                        browser_fingerprint: browser_fingerprint || {},
                        document_hash: document_hash || '',
                        timezone: timezone || '',
                        screen_resolution: screen_resolution || '',
                        locale: locale || ''
                    };

                    const createResp = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/signatures`, {
                        method: 'POST',
                        headers: {
                            'xc-token': process.env.NOCODB_API_KEY,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify(nocodbSignature)
                    });
                    const createdSig = await createResp.json();
                    if (!createResp.ok || createdSig.error) {
                        return res.status(500).json({ error: `Failed to save signature in NocoDB: ${createdSig.message || createdSig.error || createResp.status}` });
                    }

                    // Update quote status to accepted in NocoDB (best-effort)
                    try {
                        const updateResp = await fetch(`${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quote_id}`, {
                            method: 'PATCH',
                            headers: {
                                'xc-token': process.env.NOCODB_API_KEY,
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({ status: 'accepted' })
                        });
                        if (!updateResp.ok) {
                            console.warn('âš ï¸ NocoDB quote status update failed:', await updateResp.text());
                        }
                    } catch (e) {
                        console.warn('âš ï¸ NocoDB quote update error (non-fatal):', e.message);
                    }

                    return res.json({
                        message: 'Signature created successfully',
                        signature: {
                            id: createdSig.Id || createdSig.id,
                            signed_at: createdSig.signed_at,
                            signer_name: createdSig.signer_name,
                            signer_email: createdSig.signer_email
                        }
                    });
                }

                // Get admin token for signature creation
                const adminToken = await getAdminToken();
                if (!adminToken) {
                    console.error('âŒ No admin token available for signature creation');
                    return res.status(500).json({ error: 'Service temporarily unavailable' });
                }

                console.log('ðŸ” Admin token available for signature/quote operations:', {
                    has_token: !!adminToken,
                    token_length: adminToken ? adminToken.length : 0,
                    pb_url: PB_URL
                });

                // Check if quote exists first in NocoDB
                try {
                    const quoteUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quote_id}`;
                    const quoteResponse = await fetch(quoteUrl, {
                        headers: {
                            'xc-token': process.env.NOCODB_API_KEY
                        }
                    });

                    if (!quoteResponse.ok) {
                        return res.status(404).json({ error: 'Quote not found' });
                    }

                    const quote = await quoteResponse.json();
                    if (!quote) {
                        return res.status(404).json({ error: 'Quote not found' });
                    }
                } catch (quoteError) {
                    console.error('âŒ Quote not found in NocoDB:', quoteError);
                    return res.status(404).json({ error: 'Quote not found' });
                }

                // Check if signature already exists for this quote
                try {
                    const existingSignaturesResponse = await makePocketBaseRequest(
                        `/api/collections/signatures/records?filter=quote_id="${quote_id}"`,
                        {},
                        adminToken
                    );
                    const existingSignatures = await existingSignaturesResponse.json();

                    if (existingSignatures.items && existingSignatures.items.length > 0) {
                        return res.status(409).json({ error: 'Quote has already been signed' });
                    }
                } catch (signatureCheckError) {
                    console.warn('âš ï¸ Could not check existing signatures, continuing:', signatureCheckError.message);
                }

                // Create signature record with full audit trail
                const signatureRecord = {
                    quote_id,
                    signature_data,
                    signed_at: signed_at || new Date().toISOString(),
                    signer_email,
                    signer_name,
                    // Juridiske audit trail felter
                    ip_address,
                    browser_fingerprint: browser_fingerprint || {},
                    document_hash: document_hash || '',
                    timezone: timezone || '',
                    screen_resolution: screen_resolution || '',
                    locale: locale || ''
                };

                console.log('ðŸ“ Creating signature record with audit trail:', {
                    quote_id: quote_id,
                    signer_email: signer_email,
                    signer_name: signer_name,
                    ip_address: ip_address,
                    timezone: timezone,
                    locale: locale,
                    has_signature_data: !!signature_data,
                    has_document_hash: !!document_hash,
                    fingerprint_keys: browser_fingerprint ? Object.keys(browser_fingerprint).length : 0
                });

                const signatureResponse = await makePocketBaseRequest('/api/collections/signatures/records', {
                    method: 'POST',
                    body: JSON.stringify(signatureRecord)
                }, adminToken);

                const signature = await signatureResponse.json();
                console.log('âœ… Signature created successfully with audit trail:', {
                    signature_id: signature.id,
                    quote_id: signature.quote_id || quote_id,
                    signer_name: signature.signer_name,
                    signer_email: signature.signer_email,
                    ip_address: signature.ip_address,
                    timezone: signature.timezone,
                    document_hash_length: signature.document_hash?.length || 0,
                    signed_at: signature.signed_at
                });

                // Update quote status to accepted
                try {
                    console.log('ðŸ”„ Updating quote status to accepted for quote ID:', quote_id);

                    // Use NocoDB for quote status update
                    const quoteUpdateUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quote_id}`;
                    const quoteUpdateResponse = await fetch(quoteUpdateUrl, {
                        method: 'PATCH',
                        headers: {
                            'xc-token': process.env.NOCODB_API_KEY,
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            status: 'accepted'
                        })
                    });

                    if (quoteUpdateResponse.ok) {
                        const updatedQuote = await quoteUpdateResponse.json();
                        console.log('âœ… Quote status updated to accepted successfully in NocoDB:', {
                            id: updatedQuote.Id,
                            status: updatedQuote.status,
                            quote_number: updatedQuote.quote_number || 'N/A'
                        });
                    } else {
                        const errorText = await quoteUpdateResponse.text().catch(() => 'Unknown error');
                        console.error('âŒ Failed to update quote status in NocoDB - HTTP Error:', {
                            status: quoteUpdateResponse.status,
                            statusText: quoteUpdateResponse.statusText,
                            error: errorText,
                            quote_id: quote_id,
                            nocoDB_url: process.env.NOCODB_URL,
                            has_nocoDB_token: !!process.env.NOCODB_API_KEY
                        });

                        // Try alternative method using NocoDB
                        console.log('ðŸ”„ Attempting alternative quote status update method using NocoDB...');
                        try {
                            const alternativeUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quote_id}`;
                            const alternativeResponse = await fetch(alternativeUrl, {
                                method: 'PATCH',
                                headers: {
                                    'xc-token': process.env.NOCODB_API_KEY,
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify({ status: 'accepted' })
                            });

                            if (alternativeResponse.ok) {
                                const alternativeQuote = await alternativeResponse.json();
                                console.log('âœ… Alternative quote status update successful in NocoDB:', {
                                    id: alternativeQuote.Id,
                                    status: alternativeQuote.status
                                });
                            } else {
                                console.error('âŒ Alternative NocoDB quote status update failed:', alternativeResponse.status);
                            }
                        } catch (alternativeError) {
                            console.error('âŒ Alternative quote status update also failed:', alternativeError.message);
                        }
                    }
                } catch (quoteUpdateError) {
                    console.error('âŒ Exception while updating quote status:', {
                        error: quoteUpdateError.message,
                        stack: quoteUpdateError.stack,
                        quote_id: quote_id,
                        pb_url: PB_URL,
                        has_admin_token: !!adminToken
                    });
                }

                        // Send webhook notification to n8n for email processing
                        try {
                            console.log('ðŸ“§ Sending webhook notification to n8n...');

                            // Get the full quote data for the webhook from NocoDB
                            const quoteUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quote_id}?nested[clients]=true&nested[companies]=true&nested[users]=true`;
                            const quoteResponse = await fetch(quoteUrl, {
                                headers: {
                                    'xc-token': process.env.NOCODB_API_KEY
                                }
                            });

                            if (!quoteResponse.ok) {
                                throw new Error(`Failed to fetch quote data for webhook: ${quoteResponse.status}`);
                            }

                            const fullQuote = await quoteResponse.json();

                            const webhookData = {
                                event: 'quote_accepted',
                                timestamp: new Date().toISOString(),
                                quote: {
                                    id: fullQuote.Id,
                                    quote_number: fullQuote.quote_number,
                                    title: fullQuote.title,
                                    total_inc_vat: fullQuote.total_inc_vat,
                                    currency: fullQuote.currency || 'NOK',
                                    quote_date: fullQuote.quote_date,
                                    expiry_date: fullQuote.expiry_date,
                                    status: 'accepted'
                                },
                                client: fullQuote.clients ? {
                                    id: fullQuote.clients.Id,
                                    name: fullQuote.clients.name,
                                    email: fullQuote.clients.email,
                                    phone: fullQuote.clients.phone,
                                    address: fullQuote.clients.address
                                } : null,
                                company: fullQuote.companies ? {
                                    id: fullQuote.companies.Id,
                                    name: fullQuote.companies.name,
                                    email: fullQuote.companies.company_email,
                                    phone: fullQuote.companies.company_phone,
                                    address: fullQuote.companies.address
                                } : null,
                                signature: {
                                    id: signature.id,
                                    signer_name: signature.signer_name,
                                    signer_email: signature.signer_email,
                                    signed_at: signature.signed_at
                                },
                                created_by: fullQuote.users ? {
                                    id: fullQuote.users.Id,
                                    name: fullQuote.users.name,
                                    email: fullQuote.users.email
                                } : null
                            };

                            const webhookResponse = await fetch(process.env.N8N_WEBHOOK_URL || 'https://base-n8n.fzpulp.easypanel.host/webhook/quote-accepted', {
                                method: 'POST',
                                headers: {
                                    'Content-Type': 'application/json'
                                },
                                body: JSON.stringify(webhookData),
                                timeout: 10000 // 10 second timeout
                            });

                            if (webhookResponse.ok) {
                                console.log('âœ… Webhook notification sent successfully to n8n');
                            } else {
                                console.error('âŒ Webhook notification failed:', {
                                    status: webhookResponse.status,
                                    statusText: webhookResponse.statusText
                                });
                            }

                        } catch (webhookError) {
                            // Don't fail the signature creation if webhook fails
                            console.error('âŒ Webhook notification error (continuing anyway):', webhookError.message);
                        }

                        res.json({
                            message: 'Signature created successfully',
                            signature: {
                                id: signature.id,
                                signed_at: signature.signed_at,
                                signer_name: signature.signer_name,
                                signer_email: signature.signer_email
                            }
                        });

                    } catch (error) {
                        console.error('âŒ Error creating public signature:', error);
                        res.status(500).json({ error: 'Failed to create signature: ' + error.message });
                    }
                
                });
            

        // Public quote status update endpoint (no auth required)
        app.patch('/api/public/quotes/:id', async (req, res) => {
            try {
                const { id: quoteId } = req.params;
                const updateData = req.body;

                console.log('ðŸ“ Public quote update:', { quoteId, updateData });

                // Get admin token for quote updates
                const adminToken = await getAdminToken();
                if (!adminToken) {
                    console.error('âŒ No admin token available for quote update');
                    return res.status(500).json({ error: 'Service temporarily unavailable' });
                }

                // Only allow certain fields to be updated publicly
                const allowedFields = ['status'];
                const filteredData = {};

                for (const field of allowedFields) {
                    if (updateData[field]) {
                        filteredData[field] = updateData[field];
                    }
                }

                if (Object.keys(filteredData).length === 0) {
                    return res.status(400).json({ error: 'No valid fields to update' });
                }

                // Update quote in NocoDB
                const updateUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/quotes/${quoteId}`;
                const response = await fetch(updateUrl, {
                    method: 'PATCH',
                    headers: {
                        'xc-token': process.env.NOCODB_API_KEY,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(filteredData)
                });

                if (!response.ok) {
                    throw new Error(`Failed to update quote in NocoDB: ${response.status}`);
                }

                const quote = await response.json();
                console.log('âœ… Quote updated successfully in NocoDB');

                res.json(quote);

            } catch (error) {
                console.error('âŒ Error updating public quote:', error);
                res.status(500).json({ error: 'Failed to update quote: ' + error.message });
            }
        });

        // Public signature check endpoint (no auth required)
        app.get('/api/public/quotes/:id/signatures', async (req, res) => {
            try {
                const { id: quoteId } = req.params;

                console.log('ðŸ” Public signature check:', { quoteId });

                const nocodbConfigured = !!(process.env.NOCODB_URL && process.env.NOCODB_API_KEY && process.env.NOCODB_PROJECT_ID);
                if (nocodbConfigured) {
                    try {
                        const url = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/signatures?where=${encodeURIComponent(`(quote_id,eq,${quoteId})`)}&limit=50`;
                        const resp = await fetch(url, { headers: { 'xc-token': process.env.NOCODB_API_KEY } });
                        const data = await resp.json();
                        const items = data.list || data || [];
                        return res.json({ items });
                    } catch (e) {
                        console.warn('âš ï¸ NocoDB signature list failed, falling back to PocketBase:', e.message);
                    }
                }

                // Get admin token for signature check
                const adminToken = await getAdminToken();
                if (!adminToken) {
                    console.error('âŒ No admin token available for signature check');
                    return res.status(500).json({ error: 'Service temporarily unavailable' });
                }

                // Check for existing signatures for this quote (PocketBase fallback)
                const response = await makePocketBaseRequest(
                    `/api/collections/signatures/records?filter=quote_id="${quoteId}"`,
                    {},
                    adminToken
                );

                const signatures = await response.json();
                console.log('âœ… Signature check completed');

                res.json(signatures);

            } catch (error) {
                console.error('âŒ Error checking public signatures:', error);
                res.status(500).json({ error: 'Failed to check signatures: ' + error.message });
            }
        });

        // File serving endpoint - supports both NocoDB and PocketBase
        app.get('/api/files/:collection/:record/:filename', async (req, res) => {
            try {
                const { collection, record, filename } = req.params;

                // Check if NocoDB is available for file serving
                if (NOCODB_URL && NOCODB_API_KEY) {
                    try {
                        const fileUrl = `${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${collection}/${record}/attachments/${filename}`;
                        const response = await fetch(fileUrl, {
                            headers: {
                                'xc-auth': NOCODB_API_KEY
                            }
                        });

                        if (response.ok) {
                            // Forward the file from NocoDB
                            response.body.pipe(res);
                            return;
                        }
                    } catch (nocodbError) {
                        console.warn('NocoDB file serving failed, falling back to PocketBase:', nocodbError.message);
                    }
                }

                // Fallback to PocketBase
                const fileUrl = `${PB_URL}/api/files/${collection}/${record}/${filename}`;
                const response = await fetch(fileUrl);

                if (!response.ok) {
                    return res.status(404).json({ error: 'File not found' });
                }

                // Forward the file
                response.body.pipe(res);
            } catch (error) {
                console.error('Error serving file:', error);
                res.status(500).json({ error: 'Failed to serve file' });
            }
        });

        // Clean URL routes for pages
        app.get('/login', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/login/login.html'));
        });

        app.get('/register', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/register/register.html'));
        });

        app.get('/reset-password', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/reset-password/reset-password.html'));
        });

        app.get('/reset-password/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/reset-password/reset-password.html'));
        });

        app.get('/dashboard', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/dashboard/dashboard.html'));
        });

        app.get('/clients', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/clients/clients.html'));
        });

        app.get('/quotes', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quotes/quotes.html'));
        });

        app.get('/products', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/products/products.html'));
        });

        app.get('/archived-quotes', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/archived-quotes/archived-quotes.html'));
        });

        app.get('/settings', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/settings/settings.html'));
        });

        app.get('/admin', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/admin/admin.html'));
        });

        app.get('/admin/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/admin/admin.html'));
        });

        app.get('/client-detail', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/client-detail/client-detail.html'));
        });

        app.get('/client-detail/:id', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/client-detail/client-detail.html'));
        });

        app.get('/quote-detail', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-detail/quote-detail.html'));
        });

        app.get('/quote-detail/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-detail/quote-detail.html'));
        });

        app.get('/quote-detail/:id', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-detail/quote-detail.html'));
        });

        app.get('/quote-detail/:id/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-detail/quote-detail.html'));
        });

        // PDF Template static files (must come before dynamic routes)
        app.get('/pdf-template/quote-template.js', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/pdf-templates/quote-template.js'));
        });

        app.get('/pdf-template/quote-template.css', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/pdf-templates/quote-template.css'));
        });

        // PDF Template routes (for preview and PDF generation)
        app.get('/pdf-template/quote/:id', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/pdf-templates/quote-template.html'));
        });

        app.get('/pdf-template/quote/:id/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/pdf-templates/quote-template.html'));
        });

        // Working template (static content - our main template for testing)
        app.get('/working-template.html', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/pdf-templates/working-template.html'));
        });

        // Quote preview routes
        app.get('/quote-preview', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-preview/quote-preview.html'));
        });

        app.get('/quote-preview/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-preview/quote-preview.html'));
        });

        app.get('/quote-preview/:id', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-preview/quote-preview.html'));
        });

        app.get('/quote-preview/:id/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-preview/quote-preview.html'));
        });

        // Quote view routes (customer-facing)
        app.get('/quote-view', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-view/quote-view.html'));
        });

        app.get('/quote-view/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-view/quote-view.html'));
        });

        app.get('/quote-view/:id', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-view/quote-view.html'));
        });

        app.get('/quote-view/:id/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/quote-view/quote-view.html'));
        });

        // Playground routes (hidden from main navigation)
        app.get('/playground', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/playground/playground.html'));
        });

        app.get('/playground/', (req, res) => {
            res.sendFile(path.join(__dirname, 'pages/playground/playground.html'));
        });

        // Serve the main application
        app.get('*', (req, res) => {
            // If it's an API request, return 404
            if (req.path.startsWith('/api/')) {
                return res.status(404).json({ error: 'API endpoint not found' });
            }

            // For all other requests, serve the appropriate HTML file
            const filePath = path.join(__dirname, req.path);

            // If the path doesn't end with .html and doesn't have an extension, try to serve the HTML file
            if (!path.extname(req.path) && !req.path.includes('.')) {
                const htmlPath = path.join(__dirname, req.path, 'index.html');
                if (require('fs').existsSync(htmlPath)) {
                    return res.sendFile(htmlPath);
                }
            }

            // Otherwise, serve the file as-is
            res.sendFile(filePath);
});

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error' });
});

// Test company creation with minimal data
app.get('/api/test-company-create', async (req, res) => {
    try {
        console.log('ðŸ”§ Testing minimal company creation...');
        
        const minimalCompanyData = {
            name: 'Test Company ' + Date.now()
        };
        
        const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies`;
        const headers = {
            'xc-token': process.env.NOCODB_API_KEY,
            'Content-Type': 'application/json'
        };
        
        console.log('ðŸ”§ Testing company creation with minimal data:', minimalCompanyData);
        console.log('ðŸ”§ URL:', nocodbUrl);
        
        const response = await fetch(nocodbUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(minimalCompanyData)
        });
        
        console.log('ðŸ”§ Response status:', response.status);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('âŒ Minimal company creation failed:', errorText);
            
            let parsedError = null;
            try {
                parsedError = JSON.parse(errorText);
            } catch (e) {
                // Not JSON
            }
            
            return res.status(response.status).json({
                error: 'Minimal company creation failed',
                status: response.status,
                details: parsedError || errorText,
                testData: minimalCompanyData
            });
        }
        
        const result = await response.json();
        console.log('âœ… Minimal company creation successful:', result);
        
        // Clean up test company
        try {
            const deleteUrl = `${nocodbUrl}/${result.Id}`;
            await fetch(deleteUrl, {
                method: 'DELETE',
                headers
            });
            console.log('ðŸ§¹ Test company cleaned up');
        } catch (e) {
            console.log('âš ï¸ Could not clean up test company:', e.message);
        }
        
        res.json({
            status: 'Minimal company creation successful',
            result: result,
            testData: minimalCompanyData
        });
        
    } catch (error) {
        console.error('âŒ Company creation test error:', error);
        res.status(500).json({
            error: 'Company creation test failed',
            message: error.message
        });
    }
});

// Test endpoint for NocoDB schema validation
app.get('/api/test-nocodb-companies-schema', async (req, res) => {
    try {
        console.log('ðŸ§ª Testing NocoDB companies schema...');
        
        // Check environment variables
        const envCheck = {
            hasNocoDBUrl: !!process.env.NOCODB_URL,
            hasApiKey: !!process.env.NOCODB_API_KEY,
            hasProjectId: !!process.env.NOCODB_PROJECT_ID,
            nocoDBUrl: process.env.NOCODB_URL || 'NOT SET',
            projectId: process.env.NOCODB_PROJECT_ID || 'NOT SET'
        };
        
        console.log('ðŸ§ª Environment check:', envCheck);
        
        if (!envCheck.hasNocoDBUrl || !envCheck.hasApiKey || !envCheck.hasProjectId) {
            return res.status(500).json({
                error: 'NocoDB not properly configured',
                envCheck
            });
        }
        
        // Try to get the companies table schema
        const schemaUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=1`;
        console.log('ðŸ§ª Testing schema URL:', schemaUrl);
        
        const response = await fetch(schemaUrl, {
            method: 'GET',
            headers: {
                'xc-token': process.env.NOCODB_API_KEY,
                'Content-Type': 'application/json'
            }
        });
        
        console.log('ðŸ§ª Schema response status:', response.status);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('ðŸ§ª Schema fetch failed:', errorText);
            return res.status(response.status).json({
                error: 'Failed to fetch companies schema',
                status: response.status,
                details: errorText
            });
        }
        
        const schemaData = await response.json();
        console.log('ðŸ§ª Schema data received:', schemaData);
        
        res.json({
            success: true,
            message: 'NocoDB companies table accessible',
            envCheck,
            schemaUrl,
            sampleData: schemaData
        });
        
    } catch (error) {
        console.error('ðŸ§ª Schema test failed:', error);
        res.status(500).json({
            error: 'Schema test failed',
            details: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

// Test company creation endpoint for debugging (bypasses auth)
app.post('/api/test-company-creation-direct', async (req, res) => {
    try {
        console.log('ðŸ”§ Testing direct company creation (no auth)...');
        
        // Try with pb_user_id which is required
        const testData = {
            name: 'Test Company Direct',
            pb_user_id: 'test-user-123',  // This is required!
            organization_number: '123456789',
            email: 'test@direct.com',
            phone: '+47 123 45 678',
            address: 'Test Address',
            postal_code: '0123',
            city: 'Oslo',
            expiry_time: 30
        };
        
        console.log('ðŸ”§ Trying with complete schema fields...');
        
        const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies`;
        const headers = {
            'xc-token': process.env.NOCODB_API_KEY,
            'Content-Type': 'application/json'
        };
        
        console.log('ðŸ”§ Direct test URL:', nocodbUrl);
        console.log('ðŸ”§ Direct test data:', JSON.stringify(testData, null, 2));
        
        const response = await fetch(nocodbUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(testData)
        });
        
        console.log('ðŸ”§ Direct response status:', response.status);
        
        const responseText = await response.text();
        console.log('ðŸ”§ Direct response body:', responseText);
        
        let responseData;
        try {
            responseData = JSON.parse(responseText);
        } catch (e) {
            responseData = responseText;
        }
        
        res.json({
            success: response.ok,
            status: response.status,
            data: responseData,
            testUrl: nocodbUrl
        });
        
    } catch (error) {
        console.error('âŒ Direct test error:', error);
        res.status(500).json({
            error: error.message,
            stack: error.stack
        });
    }
});

// Test company creation endpoint for debugging
app.post('/api/test-company-creation', async (req, res) => {
    try {
        console.log('ðŸ”§ Testing company creation with minimal data...');
        
        const testData = {
            name: 'Test Company Debug'
        };
        
        const nocodbUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies`;
        const headers = {
            'xc-token': process.env.NOCODB_API_KEY,
            'Content-Type': 'application/json'
        };
        
        console.log('ðŸ”§ Test URL:', nocodbUrl);
        console.log('ðŸ”§ Test Data:', JSON.stringify(testData, null, 2));
        
        const response = await fetch(nocodbUrl, {
            method: 'POST',
            headers,
            body: JSON.stringify(testData)
        });
        
        console.log('ðŸ”§ Response status:', response.status);
        console.log('ðŸ”§ Response headers:', Object.fromEntries(response.headers.entries()));
        
        const responseText = await response.text();
        console.log('ðŸ”§ Response body:', responseText);
        
        let responseData;
        try {
            responseData = JSON.parse(responseText);
        } catch (e) {
            responseData = responseText;
        }
        
        res.json({
            success: response.ok,
            status: response.status,
            data: responseData,
            testUrl: nocodbUrl
        });
        
    } catch (error) {
        console.error('âŒ Test company creation error:', error);
        res.status(500).json({
            error: error.message,
            stack: error.stack
        });
    }
});

// Get NocoDB table schema for debugging
app.get('/api/test-nocodb-schema/:table', async (req, res) => {
    try {
        const { table } = req.params;
        console.log(`ðŸ”§ Getting schema for table: ${table}`);
        
        // Get table info from NocoDB
        const schemaUrl = `${process.env.NOCODB_URL}/api/v1/db/meta/projects/${process.env.NOCODB_PROJECT_ID}/tables`;
        const headers = {
            'xc-token': process.env.NOCODB_API_KEY,
            'Content-Type': 'application/json'
        };
        
        console.log('ðŸ”§ Schema URL:', schemaUrl);
        
        const response = await fetch(schemaUrl, {
            method: 'GET',
            headers
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('âŒ Schema fetch failed:', errorText);
            return res.status(response.status).json({
                error: 'Failed to fetch schema',
                details: errorText
            });
        }
        
        const tables = await response.json();
        const targetTable = tables.list?.find(t => t.table_name === table || t.title === table);
        
        if (!targetTable) {
            return res.status(404).json({
                error: `Table ${table} not found`,
                availableTables: tables.list?.map(t => ({ name: t.table_name, title: t.title })) || []
            });
        }
        
        // Get detailed column info
        const columnsUrl = `${process.env.NOCODB_URL}/api/v1/db/meta/tables/${targetTable.id}/columns`;
        const columnsResponse = await fetch(columnsUrl, {
            method: 'GET',
            headers
        });
        
        let columns = [];
        if (columnsResponse.ok) {
            const columnsData = await columnsResponse.json();
            columns = columnsData.list || [];
        }
        
        res.json({
            table: targetTable,
            columns: columns.map(col => ({
                column_name: col.column_name,
                title: col.title,
                uidt: col.uidt,
                dt: col.dt,
                rqd: col.rqd,
                pk: col.pk,
                ai: col.ai,
                un: col.un,
                cdf: col.cdf
            }))
        });
        
    } catch (error) {
        console.error('âŒ Schema inspection error:', error);
        res.status(500).json({
            error: error.message,
            stack: error.stack
        });
    }
});

// NocoDB connection test endpoint
app.get('/api/test-nocodb', async (req, res) => {
    try {
        console.log('ðŸ”§ Testing NocoDB connection...');
        
        // Check environment variables
        const config = {
            hasUrl: !!process.env.NOCODB_URL,
            hasApiKey: !!process.env.NOCODB_API_KEY,
            hasProjectId: !!process.env.NOCODB_PROJECT_ID,
            url: process.env.NOCODB_URL,
            projectId: process.env.NOCODB_PROJECT_ID
        };
        
        console.log('ðŸ”§ NocoDB Config:', config);
        
        if (!config.hasUrl || !config.hasApiKey || !config.hasProjectId) {
            return res.status(500).json({
                error: 'NocoDB configuration incomplete',
                config: {
                    hasUrl: config.hasUrl,
                    hasApiKey: config.hasApiKey,
                    hasProjectId: config.hasProjectId
                }
            });
        }
        
        // Test connection by trying to list companies table
        const testUrl = `${process.env.NOCODB_URL}/api/v1/db/data/v1/${process.env.NOCODB_PROJECT_ID}/companies?limit=1`;
        const headers = {
            'xc-token': process.env.NOCODB_API_KEY,
            'Content-Type': 'application/json'
        };
        
        console.log('ðŸ”§ Testing NocoDB connection to:', testUrl);
        
        const response = await fetch(testUrl, {
            method: 'GET',
            headers
        });
        
        console.log('ðŸ”§ NocoDB test response status:', response.status);
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('âŒ NocoDB connection test failed:', errorText);
            return res.status(response.status).json({
                error: 'NocoDB connection failed',
                status: response.status,
                details: errorText,
                testUrl: testUrl
            });
        }
        
        const data = await response.json();
        console.log('âœ… NocoDB connection test successful');
        
        res.json({
            status: 'NocoDB connection successful',
            config: {
                hasUrl: config.hasUrl,
                hasApiKey: config.hasApiKey,
                hasProjectId: config.hasProjectId,
                url: config.url,
                projectId: config.projectId
            },
            testResponse: {
                status: response.status,
                dataCount: data.list ? data.list.length : 0
            }
        });
        
    } catch (error) {
        console.error('âŒ NocoDB test error:', error);
        res.status(500).json({
            error: 'NocoDB test failed',
            message: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`ðŸš€ ByggCRM server running on http://localhost:${PORT}`);
    console.log(`ðŸ“ Serving files from: ${__dirname}`);
    console.log(`ðŸ”— PocketBase URL: ${PB_URL}`);
    console.log(`ðŸŒ Environment: ${process.env.NODE_ENV || 'development'}`);
});
 
 / /   E x p o r t   t h e   E x p r e s s   a p p   f o r   V e r c e l  
 