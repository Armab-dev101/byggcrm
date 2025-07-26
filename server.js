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
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors({
    origin: process.env.NODE_ENV === 'production' ? false : true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser()); // Add cookie parser middleware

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
        console.log('🔐 Attempting to get admin token...');
        
        // Try with a known admin user email and password from environment
        const adminEmail = process.env.ADMIN_EMAIL || 'post@byggvekst.no';
        const adminPassword = process.env.ADMIN_PASSWORD;
        
        if (!adminPassword) {
            console.warn('⚠️  No ADMIN_PASSWORD set in environment');
            return null;
        }
        
        // Try users collection first
        console.log('🔄 Trying users collection with email:', adminEmail);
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
            console.log('✅ Admin token obtained from users collection');
            console.log('🔍 User type:', userData.record?.user_type || 'unknown');
            return adminToken;
        } else {
            const errorText = await userResponse.text();
            console.warn(`⚠️  Users auth failed (${userResponse.status}):`, errorText);
            console.warn(`⚠️  Admin email used: ${adminEmail}`);
            console.warn(`⚠️  Admin password available: ${!!adminPassword}`);
        }
        
        // If users fails, try _superusers
        console.log('🔄 Trying _superusers collection...');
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
            console.log('✅ Admin token obtained from _superusers collection');
            return adminToken;
        } else {
            const errorText = await superResponse.text();
            console.warn(`⚠️  Superusers auth failed (${superResponse.status}):`, errorText);
        }
        
        console.error('❌ All admin authentication methods failed');
        return null;
        
    } catch (error) {
        console.error('❌ Exception in admin auth:', error.message);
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
            console.log('🔗 No registration webhook URL configured, skipping webhook');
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

        console.log('🔗 Sending registration webhook to:', webhookUrl);
        console.log('📤 Webhook data:', JSON.stringify(webhookData, null, 2));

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
            console.log('✅ Registration webhook sent successfully');
        } else {
            console.warn('⚠️  Registration webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('❌ Registration webhook error:', error.message);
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
            console.warn('⚠️  No admin token available for creating client comment');
            return;
        }

        // Build comment content in HTML format
        let commentContent = '<h4>📋 Lead Information</h4>';
        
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
        
        console.log('🔍 Searching for user for comment author (must be from users collection):', adminEmail);
        
        // First try to find admin email in users collection
        try {
            const userResponse = await fetch(`${PB_URL}/api/collections/users/records?filter=email="${adminEmail}"&perPage=1`, {
                headers: {
                    'Authorization': `Bearer ${adminToken}`
                }
            });
            
            console.log('🔍 Users collection search for admin email status:', userResponse.status);
            
            if (userResponse.ok) {
                const userData = await userResponse.json();
                console.log('🔍 Users collection search result:', userData);
                if (userData.items && userData.items.length > 0) {
                    authorId = userData.items[0].id;
                    console.log('✅ Found admin user in users collection:', authorId);
                }
            } else {
                console.warn('⚠️  Users collection search failed:', userResponse.status);
            }
        } catch (error) {
            console.warn('⚠️  Could not search users collection for admin:', error.message);
        }

        // If admin not found in users, find any user to use as fallback author
        if (!authorId) {
            console.log('🔍 Admin not found in users collection, searching for any user as fallback...');
            try {
                const anyUserResponse = await fetch(`${PB_URL}/api/collections/users/records?perPage=1`, {
                    headers: {
                        'Authorization': `Bearer ${adminToken}`
                    }
                });
                
                console.log('🔍 Any user search status:', anyUserResponse.status);
                
                if (anyUserResponse.ok) {
                    const anyUserData = await anyUserResponse.json();
                    console.log('🔍 Any user search result:', anyUserData);
                    if (anyUserData.items && anyUserData.items.length > 0) {
                        authorId = anyUserData.items[0].id;
                        console.log('✅ Using fallback user as author:', authorId, anyUserData.items[0].email);
                    }
                } else {
                    console.warn('⚠️  Fallback user search failed:', anyUserResponse.status);
                }
            } catch (error) {
                console.warn('⚠️  Could not search for fallback user:', error.message);
            }
        }

        if (!authorId) {
            console.warn('⚠️  No user found for client comment author, skipping comment creation');
            console.warn('⚠️  Note: client_comments.author must reference users collection, not _superusers');
            return;
        }

        // Create client comment
        const commentData = {
            client: clientId,
            comment: commentContent,
            author: authorId
        };

        console.log('💬 Creating client comment with project details:', {
            clientId,
            hasProjectDetails: !!projectDetails,
            hasPreferredStart: !!preferredStart,
            authorId
        });

        const commentResponse = await fetch(`${PB_URL}/api/collections/client_comments/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify(commentData)
        });

        if (commentResponse.ok) {
            const comment = await commentResponse.json();
            console.log('✅ Project details comment created successfully:', comment.id);
        } else {
            const error = await commentResponse.text();
            console.error('❌ Failed to create project details comment:', error);
        }

    } catch (error) {
        console.error('❌ Error creating project details comment:', error.message);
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
            console.log('🔗 No client creation webhook URL configured, skipping webhook');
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

        console.log('🔗 Sending client creation webhook to:', webhookUrl);
        console.log('📤 Client webhook data:', JSON.stringify(webhookData, null, 2));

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
            console.log('✅ Client creation webhook sent successfully');
        } else {
            console.warn('⚠️  Client creation webhook failed:', response.status, response.statusText);
        }

    } catch (error) {
        console.error('❌ Client creation webhook error:', error.message);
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
        
        console.log('📝 Storing in session:', { userId: data.record.id, userEmail: data.record.email, sessionId: req.sessionID });
        
        // Force session save
        req.session.save((err) => {
            if (err) {
                console.error('❌ Session save error:', err);
            } else {
                console.log('💾 Session saved successfully');
                console.log('💾 Session after save:', req.session);
            }
        });
        
        console.log('✅ Login successful - User:', data.record.email, 'SessionID:', req.sessionID);
        
        // Set auth cookie as backup
        res.cookie('authToken', data.token, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            maxAge: 24 * 60 * 60 * 1000,
            sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
        });
        
        console.log('🍪 Setting authToken cookie, token length:', data.token.length);
        console.log('🍪 Cookie settings:', {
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
        console.log('📝 Registration attempt with data:', Object.keys(formData));
        console.log('📝 Form data values:', {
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

        console.log('👤 Creating user with data:', { ...userData, password: '[HIDDEN]', passwordConfirm: '[HIDDEN]' });
        console.log('👤 Sending JSON to PocketBase:', JSON.stringify({ ...userData, password: '[HIDDEN]', passwordConfirm: '[HIDDEN]' }, null, 2));
        
        const userResponse = await fetch(`${PB_URL}/api/collections/users/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(userData)
        });
        
        if (!userResponse.ok) {
            const error = await userResponse.text();
            console.error('❌ User creation failed:', error);
            return res.status(400).json({ error: 'Failed to create user: ' + error });
        }
        
        const user = await userResponse.json();
        console.log('✅ User created successfully:', user.email);

        // Step 2: Create company if company data is provided (requires admin token)
        let companyId = null;
        if (formData.companyName) {
            // Get admin token for company creation
            const adminToken = await getAdminToken();
            if (!adminToken) {
                console.warn('⚠️  No admin token available for company creation, skipping company');
            } else {
                const companyData = {
                    name: formData.companyName,
                    organization_number: formData.orgNumber || '',
                    address: formData.companyAddress || '',
                    postal_code: formData.postalCode || '',
                    city: formData.city || '',
                    company_email: formData.email, // Use user email as company email initially
                    expiry_time: mapExpiryTime(formData.standardExpiryDays || 30)
                };
                
                console.log('🏢 Creating company with data:', companyData);
                
                const companyResponse = await fetch(`${PB_URL}/api/collections/companies/records`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${adminToken}`
                    },
                    body: JSON.stringify(companyData)
                });
                
                if (companyResponse.ok) {
                    const company = await companyResponse.json();
                    companyId = company.id;
                    console.log('✅ Company created with ID:', companyId);
                    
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
                            console.log('✅ User linked to company successfully');
                        } else {
                            console.warn('⚠️  Failed to link user to company');
                        }
                    } catch (linkError) {
                        console.warn('⚠️  Error linking user to company:', linkError);
                    }
                } else {
                    const error = await companyResponse.text();
                    console.error('❌ Company creation failed:', error);
                    console.warn('⚠️  Continuing without company - user can add company details later');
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
        console.error('❌ Registration error:', error);
        res.status(500).json({ error: 'Registration failed: ' + error.message });
    }
});

app.post('/api/auth/logout', (req, res) => {
    console.log('🚪 Logout request - SessionID:', req.sessionID);
    
    // Clear auth cookie
    res.clearCookie('authToken', {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'strict' : 'lax'
    });
    
    // Destroy session
    req.session.destroy((err) => {
        if (err) {
            console.error('❌ Session destroy error:', err);
            return res.status(500).json({ error: 'Logout failed' });
        }
        console.log('✅ Session destroyed and cookie cleared');
        res.json({ message: 'Logged out successfully' });
    });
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
        console.log('🔍 Debug: Checking PocketBase connectivity...');
        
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
        
        console.log('🔍 Debug info:', debugInfo);
        res.json(debugInfo);
        
    } catch (error) {
        console.error('❌ Debug endpoint error:', error);
        res.status(500).json({ error: error.message });
    }
});

app.get('/api/auth/me', async (req, res) => {
    console.log('🔍 Auth check - Session:', !!req.session, 'User:', !!req.session?.user, 'SessionID:', req.sessionID);
    console.log('🔍 Session data:', req.session);
    console.log('🔍 All cookies:', req.cookies);
    console.log('🔍 Headers:', req.headers);
    
    // Check session first, then token in cookie/header
    let user = req.session?.user;
    let token = req.session?.token;
    
    if (!user) {
        // Try to get token from cookie or Authorization header
        token = req.cookies?.authToken || req.headers.authorization?.replace('Bearer ', '');
        
        console.log('🔍 Token debugging:');
        console.log('  - req.cookies:', Object.keys(req.cookies || {}));
        console.log('  - authToken cookie exists:', !!req.cookies?.authToken);
        console.log('  - authToken length:', req.cookies?.authToken?.length || 0);
        console.log('  - Authorization header:', !!req.headers.authorization);
        
        if (token) {
            console.log('🔄 Attempting token-based auth, token exists:', !!token);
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
                    console.log('✅ Token auth successful for:', user.email);
                } else {
                    console.log('❌ Token auth failed:', response.status);
                }
            } catch (error) {
                console.log('❌ Token auth error:', error.message);
            }
        }
    }
    
    if (!user) {
        return res.status(401).json({ error: 'Not authenticated' });
    }
    
    try {
        // Try to get fresh user data from PocketBase if we have user id and token
        if (user.id && token) {
            console.log('🔄 Fetching fresh user data with user token');
            const response = await makePocketBaseRequest(`/api/collections/users/records/${user.id}`, {}, token);
            const userData = await response.json();
            res.json(userData);
        } else {
            console.log('📦 Using cached user data');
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
        
        console.log('👥 Client creation attempt:', { 
            name, 
            email, 
            lead_source, 
            company_id, 
            hasProjectDetails: !!project_details,
            hasPreferredStart: !!preferred_start
        });
        
        console.log('📝 Raw project data:', {
            project_details: project_details,
            preferred_start: preferred_start,
            project_details_type: typeof project_details,
            preferred_start_type: typeof preferred_start
        });
        
        // Validate required fields
        if (!name || !email) {
            return res.status(400).json({ error: 'Name and email are required' });
        }
        
        // Check if we have multiple companies and no company_id specified
        const adminToken = await getAdminToken();
        let availableCompanies = [];
        
        if (adminToken) {
            try {
                const companiesResponse = await fetch(`${PB_URL}/api/collections/companies/records?perPage=100`, {
                    headers: {
                        'Authorization': `Bearer ${adminToken}`
                    }
                });
                
                if (companiesResponse.ok) {
                    const companiesData = await companiesResponse.json();
                    availableCompanies = companiesData.items;
                }
            } catch (error) {
                console.warn('⚠️  Could not fetch companies:', error.message);
            }
        }
        
        // If multiple companies exist and no company_id specified, require it
        if (availableCompanies.length > 1 && !company_id) {
            return res.status(400).json({ 
                error: 'Multiple companies found. Please specify company_id',
                available_companies: availableCompanies.map(c => ({
                    id: c.id,
                    name: c.name
                })),
                help: 'Add "company_id": "your_company_id" to your request body'
            });
        }
        
        // Validate and normalize lead_source - Use exact PocketBase values
        const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
        const finalLeadSource = validLeadSources.includes(lead_source) ? lead_source : 'website';
        
        console.log('🔍 Lead source processing:', {
            received_lead_source: lead_source,
            is_valid: validLeadSources.includes(lead_source),
            final_lead_source: finalLeadSource,
            valid_options: validLeadSources
        });
        
        // Determine company
        let companyId = company_id;
        let company = null;
        
        if (companyId) {
            // Validate specified company exists
            company = availableCompanies.find(c => c.id === companyId);
            if (!company && adminToken) {
                try {
                    const companyResponse = await fetch(`${PB_URL}/api/collections/companies/records/${companyId}`, {
                        headers: {
                            'Authorization': `Bearer ${adminToken}`
                        }
                    });
                    
                    if (companyResponse.ok) {
                        company = await companyResponse.json();
                    }
                } catch (error) {
                    console.warn('⚠️  Could not fetch company details:', error.message);
                }
            }
            
            if (!company) {
                return res.status(400).json({ error: `Company with id "${companyId}" not found` });
            }
        } else if (availableCompanies.length === 1) {
            // Only one company - use it
            company = availableCompanies[0];
            companyId = company.id;
            console.log('📍 Using single available company:', company.name);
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
        
        console.log('👥 Creating client with data:', clientData);
        console.log('🔍 Client data lead_source before PocketBase:', clientData.lead_source);
        
        // Create client in PocketBase
        const clientResponse = await fetch(`${PB_URL}/api/collections/clients/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': adminToken ? `Bearer ${adminToken}` : undefined
            },
            body: JSON.stringify(clientData)
        });
        
        if (!clientResponse.ok) {
            const error = await clientResponse.text();
            console.error('❌ Client creation failed:', error);
            return res.status(400).json({ error: 'Failed to create client: ' + error });
        }
        
        const client = await clientResponse.json();
        console.log('✅ Client created successfully:', client.email);
        console.log('🔍 Client response from PocketBase:', JSON.stringify(client, null, 2));
        console.log('🔍 Client lead_source in response:', client.lead_source);
        // Send client creation webhook
        await sendClientCreationWebhook(client, company, lead_source);
        
        // Create automatic comment with project details if provided
        await createProjectDetailsComment(client.id, project_details, preferred_start);
        
        res.json({
            client: client,
            company: { id: company.id, name: company.name }
        });
        
    } catch (error) {
        console.error('❌ Client creation error:', error);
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
        
        console.log('👥 Company-specific client creation:', { 
            companyId, 
            name, 
            email, 
            lead_source,
            hasProjectDetails: !!project_details,
            hasPreferredStart: !!preferred_start
        });
        
        console.log('📝 Raw project data (company-specific):', {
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
            const companyResponse = await fetch(`${PB_URL}/api/collections/companies/records/${companyId}`, {
                headers: {
                    'Authorization': `Bearer ${adminToken}`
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
        
        console.log('🔍 Lead source processing (company-specific):', {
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
        
        console.log('👥 Creating client for company:', company.name, clientData);
        console.log('🔍 Client data lead_source before PocketBase:', clientData.lead_source);
        
        // Create client in PocketBase
        const clientResponse = await fetch(`${PB_URL}/api/collections/clients/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify(clientData)
        });
        
        if (!clientResponse.ok) {
            const error = await clientResponse.text();
            console.error('❌ Client creation failed:', error);
            return res.status(400).json({ error: 'Failed to create client: ' + error });
        }
        
        const client = await clientResponse.json();
        console.log('✅ Client created successfully for company:', company.name, client.email);
        console.log('🔍 Client response from PocketBase:', JSON.stringify(client, null, 2));
        console.log('🔍 Client lead_source in response:', client.lead_source);
        // Send client creation webhook
        await sendClientCreationWebhook(client, company, lead_source);
        
        // Create automatic comment with project details if provided
        await createProjectDetailsComment(client.id, project_details, preferred_start);
        
        res.json({
            client: client,
            company: { id: company.id, name: company.name }
        });
        
    } catch (error) {
        console.error('❌ Company-specific client creation error:', error);
        res.status(500).json({ error: 'Client creation failed: ' + error.message });
    }
});

// Get available companies (helper endpoint)
app.get('/api/companies', async (req, res) => {
    try {
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const companiesResponse = await fetch(`${PB_URL}/api/collections/companies/records?perPage=100`, {
            headers: {
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (!companiesResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch companies' });
        }
        
        const companiesData = await companiesResponse.json();
        
        // Return only basic company info
        const companies = companiesData.items.map(company => ({
            id: company.id,
            name: company.name,
            city: company.city || null,
            created: company.created
        }));
        
        res.json({
            companies: companies,
            total: companiesData.totalItems,
            count: companies.length
        });
        
    } catch (error) {
        console.error('❌ Error fetching companies:', error);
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
        
        console.log('🔐 Admin API access granted to:', userData.record.email, 'Role:', userData.record.user_type);
        
        // Use admin token to get ALL companies
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const companiesResponse = await fetch(`${PB_URL}/api/collections/companies/records?perPage=100&sort=-created`, {
            headers: {
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (!companiesResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch companies' });
        }
        
        const companiesData = await companiesResponse.json();
        res.json(companiesData);
        
    } catch (error) {
        console.error('❌ Error in admin companies endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch companies: ' + error.message });
    }
});

// Admin global stats endpoint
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
        
        // Fetch counts from all collections using admin token
        const [companiesResp, clientsResp, quotesResp, usersResp] = await Promise.all([
            fetch(`${PB_URL}/api/collections/companies/records?perPage=1`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            }),
            fetch(`${PB_URL}/api/collections/clients/records?perPage=1`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            }),
            fetch(`${PB_URL}/api/collections/quotes/records?perPage=1`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            }),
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
        
        res.json({
            companies: companies.totalItems || 0,
            clients: clients.totalItems || 0,
            quotes: quotes.totalItems || 0,
            users: users.totalItems || 0
        });
        
    } catch (error) {
        console.error('❌ Error in admin stats endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch stats: ' + error.message });
    }
});

// Admin activity endpoint with enhanced filtering and activity types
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
        
        // Parse query parameters for filtering
        const { 
            type,           // activity type filter: 'clients', 'quotes', 'comments', 'system', 'all'
            company_id,     // filter by specific company
            start_date,     // filter activities after this date
            end_date,       // filter activities before this date  
            status,         // filter by status: 'positive', 'neutral', 'negative', 'all'
            limit = 50,     // max number of activities to return
            since          // return activities since this timestamp (for polling)
        } = req.query;
        
        console.log('📊 Activity endpoint called with filters:', { type, company_id, start_date, end_date, status, limit, since });
        
        // Use admin token to get ALL activity data
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Build date filters for PocketBase queries
        let dateFilter = '';
        if (start_date || end_date || since) {
            const dateConditions = [];
            if (start_date) dateConditions.push(`created >= "${start_date}"`);
            if (end_date) dateConditions.push(`created <= "${end_date}"`);
            if (since) dateConditions.push(`updated >= "${since}"`);
            if (dateConditions.length > 0) {
                dateFilter = '&filter=' + encodeURIComponent(dateConditions.join(' && '));
            }
        }
        
        // Build company filter
        let companyFilter = '';
        if (company_id && company_id !== 'all') {
            companyFilter = '&filter=' + encodeURIComponent(`company="${company_id}"`);
        }
        
        // Determine perPage based on limit
        const perPage = Math.min(parseInt(limit) || 50, 100); // Max 100 for performance
        
        // Load data from collections based on type filter
        const promises = [];
        let shouldLoadClients = !type || type === 'all' || type === 'clients';
        let shouldLoadQuotes = !type || type === 'all' || type === 'quotes';
        let shouldLoadComments = !type || type === 'all' || type === 'comments';
        let shouldLoadSignatures = !type || type === 'all' || type === 'quotes'; // signatures relate to quotes
        let shouldLoadCompanies = !type || type === 'all' || type === 'system';
        let shouldLoadUsers = !type || type === 'all' || type === 'system';
        
        // Load clients
        if (shouldLoadClients) {
            promises.push(
                fetch(`${PB_URL}/api/collections/clients/records?perPage=${perPage}&sort=-created,-updated&expand=company${companyFilter}${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'clients', data }))
            );
        }
        
        // Load quotes
        if (shouldLoadQuotes) {
            promises.push(
                fetch(`${PB_URL}/api/collections/quotes/records?perPage=${perPage}&sort=-created,-updated&expand=client,company,created_by${companyFilter}${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'quotes', data }))
            );
        }
        
        // Load comments
        if (shouldLoadComments) {
            promises.push(
                fetch(`${PB_URL}/api/collections/client_comments/records?perPage=${perPage}&sort=-created,-updated&expand=client,author,client.company${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'comments', data }))
            );
        }
        
        // Load signatures
        if (shouldLoadSignatures) {
            promises.push(
                fetch(`${PB_URL}/api/collections/signatures/records?perPage=${perPage}&sort=-created&expand=quote_id,quote_id.client,quote_id.company${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'signatures', data }))
            );
        }
        
        // Load companies (for new company registrations)
        if (shouldLoadCompanies) {
            promises.push(
                fetch(`${PB_URL}/api/collections/companies/records?perPage=${Math.min(perPage, 20)}&sort=-created${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'companies', data }))
            );
        }
        
        // Load users (for new user registrations)
        if (shouldLoadUsers) {
            promises.push(
                fetch(`${PB_URL}/api/collections/users/records?perPage=${Math.min(perPage, 20)}&sort=-created&expand=company${dateFilter}`, {
                    headers: { 'Authorization': `Bearer ${adminToken}` }
                }).then(r => r.json()).then(data => ({ type: 'users', data }))
            );
        }
        
        const results = await Promise.all(promises);
        
        // Process and format all activities into enhanced activity objects
        const activities = [];
        
        results.forEach(result => {
            const { type: resultType, data } = result;
            
            if (resultType === 'clients' && data.items) {
                data.items.forEach(client => {
                    // Skip if company filter doesn't match
                    if (company_id && company_id !== 'all' && client.company !== company_id) return;
                    
                    activities.push({
                        id: `client-created-${client.id}`,
                        type: 'client-created',
                        category: 'client',
                        title: `New client "${client.name}" added`,
                        description: `Client from ${client.lead_source || 'unknown source'}`,
                        
                        actor: {
                            type: 'system',
                            name: 'System',
                            id: null
                        },
                        
                        target: {
                            type: 'client',
                            id: client.id,
                            name: client.name,
                            link: `/client-detail/${client.id}/`
                        },
                        
                        company: {
                            id: client.company,
                            name: client.expand?.company?.name || 'Unknown Company'
                        },
                        
                        timestamp: client.created,
                        status: 'positive',
                        priority: 'medium',
                        
                        metadata: {
                            lead_source: client.lead_source,
                            client_email: client.email,
                            client_phone: client.phone
                        }
                    });
                });
            }
            
            if (resultType === 'quotes' && data.items) {
                data.items.forEach(quote => {
                    // Skip if company filter doesn't match
                    if (company_id && company_id !== 'all' && quote.company !== company_id) return;
                    
                    const baseActivity = {
                        company: {
                            id: quote.company,
                            name: quote.expand?.company?.name || 'Unknown Company'
                        },
                        
                        target: {
                            type: 'quote',
                            id: quote.id,
                            name: quote.quote_number,
                            link: `/quote-detail/${quote.id}/`
                        },
                        
                        value: quote.total_inc_vat ? {
                            amount: quote.total_inc_vat,
                            currency: quote.currency || 'NOK'
                        } : null,
                        
                        metadata: {
                            client_name: quote.expand?.client?.name,
                            quote_title: quote.title
                        }
                    };
                    
                    // Quote created
                    activities.push({
                        ...baseActivity,
                        id: `quote-created-${quote.id}`,
                        type: 'quote-created',
                        category: 'quote',
                        title: `Quote ${quote.quote_number} created`,
                        description: `For client "${quote.expand?.client?.name}"`,
                        
                        actor: {
                            type: 'user',
                            name: quote.expand?.created_by?.name || 'Unknown User',
                            id: quote.created_by
                        },
                        
                        timestamp: quote.created,
                        status: 'neutral',
                        priority: 'medium'
                    });
                    
                    // Quote sent (if sent)
                    if (quote.email_sent && quote.email_sent_at) {
                        activities.push({
                            ...baseActivity,
                            id: `quote-sent-${quote.id}`,
                            type: 'quote-sent',
                            category: 'quote',
                            title: `Quote ${quote.quote_number} sent to client`,
                            description: `Sent via email to ${quote.expand?.client?.email}`,
                            
                            actor: {
                                type: 'user',
                                name: quote.expand?.created_by?.name || 'Unknown User',
                                id: quote.created_by
                            },
                            
                            timestamp: quote.email_sent_at,
                            status: 'positive',
                            priority: 'medium'
                        });
                    }
                    
                    // Quote viewed (if opened)
                    if (quote.email_opened && quote.email_opened_at) {
                        activities.push({
                            ...baseActivity,
                            id: `quote-viewed-${quote.id}`,
                            type: 'quote-viewed',
                            category: 'quote',
                            title: `Quote ${quote.quote_number} viewed by client`,
                            description: `Client opened the quote via email link`,
                            
                            actor: {
                                type: 'client',
                                name: quote.expand?.client?.name || 'Client',
                                id: quote.client
                            },
                            
                            timestamp: quote.email_opened_at,
                            status: 'positive',
                            priority: 'high'
                        });
                    }
                    
                    // Quote accepted (if accepted)
                    if (quote.status === 'accepted') {
                        activities.push({
                            ...baseActivity,
                            id: `quote-accepted-${quote.id}`,
                            type: 'quote-accepted',
                            category: 'quote',
                            title: `Quote ${quote.quote_number} accepted!`,
                            description: `Client accepted the quote - project ready to start`,
                            
                            actor: {
                                type: 'client',
                                name: quote.expand?.client?.name || 'Client',
                                id: quote.client
                            },
                            
                            timestamp: quote.viewed_at || quote.updated,
                            status: 'positive',
                            priority: 'high'
                        });
                    }
                    
                    // Quote rejected (if rejected)
                    if (quote.status === 'rejected') {
                        activities.push({
                            ...baseActivity,
                            id: `quote-rejected-${quote.id}`,
                            type: 'quote-rejected',
                            category: 'quote',
                            title: `Quote ${quote.quote_number} rejected`,
                            description: `Client declined the quote`,
                            
                            actor: {
                                type: 'client',
                                name: quote.expand?.client?.name || 'Client',
                                id: quote.client
                            },
                            
                            timestamp: quote.updated,
                            status: 'negative',
                            priority: 'medium'
                        });
                    }
                });
            }
            
            if (resultType === 'comments' && data.items) {
                data.items.forEach(comment => {
                    // Skip if company filter doesn't match
                    const commentCompanyId = comment.expand?.client?.company;
                    if (company_id && company_id !== 'all' && commentCompanyId !== company_id) return;
                    
                    activities.push({
                        id: `comment-added-${comment.id}`,
                        type: 'comment-added',
                        category: 'comment',
                        title: `Comment added to client "${comment.expand?.client?.name}"`,
                        description: 'New note added to client profile',
                        
                        actor: {
                            type: 'user',
                            name: comment.expand?.author?.name || 'Unknown User',
                            id: comment.author
                        },
                        
                        target: {
                            type: 'client',
                            id: comment.client,
                            name: comment.expand?.client?.name,
                            link: `/client-detail/${comment.client}/`
                        },
                        
                        company: {
                            id: commentCompanyId,
                            name: comment.expand?.client?.expand?.company?.name || 'Unknown Company'
                        },
                        
                        timestamp: comment.created,
                        status: 'neutral',
                        priority: 'low',
                        
                        metadata: {
                            comment_length: comment.comment?.length || 0
                        }
                    });
                });
            }
            
            if (resultType === 'signatures' && data.items) {
                data.items.forEach(signature => {
                    // Skip if company filter doesn't match
                    const signatureCompanyId = signature.expand?.quote_id?.company;
                    if (company_id && company_id !== 'all' && signatureCompanyId !== company_id) return;
                    
                    activities.push({
                        id: `quote-signed-${signature.id}`,
                        type: 'quote-signed',
                        category: 'quote',
                        title: `Quote ${signature.expand?.quote_id?.quote_number} digitally signed!`,
                        description: `Client ${signature.signer_name} signed the quote`,
                        
                        actor: {
                            type: 'client',
                            name: signature.signer_name,
                            id: signature.expand?.quote_id?.client
                        },
                        
                        target: {
                            type: 'quote',
                            id: signature.quote_id,
                            name: signature.expand?.quote_id?.quote_number,
                            link: `/quote-detail/${signature.quote_id}/`
                        },
                        
                        company: {
                            id: signatureCompanyId,
                            name: signature.expand?.quote_id?.expand?.company?.name || 'Unknown Company'
                        },
                        
                        value: signature.expand?.quote_id?.total_inc_vat ? {
                            amount: signature.expand.quote_id.total_inc_vat,
                            currency: signature.expand.quote_id.currency || 'NOK'
                        } : null,
                        
                        timestamp: signature.signed_at,
                        status: 'positive',
                        priority: 'high',
                        
                        metadata: {
                            signer_email: signature.signer_email,
                            client_name: signature.expand?.quote_id?.expand?.client?.name
                        }
                    });
                });
            }
            
            if (resultType === 'companies' && data.items) {
                data.items.forEach(company => {
                    // Skip if company filter doesn't match
                    if (company_id && company_id !== 'all' && company.id !== company_id) return;
                    
                    activities.push({
                        id: `company-created-${company.id}`,
                        type: 'company-created',
                        category: 'system',
                        title: `New company "${company.name}" registered`,
                        description: `Company registration completed`,
                        
                        actor: {
                            type: 'system',
                            name: 'System',
                            id: null
                        },
                        
                        target: {
                            type: 'company',
                            id: company.id,
                            name: company.name,
                            link: `/admin/?company=${company.id}`
                        },
                        
                        company: {
                            id: company.id,
                            name: company.name
                        },
                        
                        timestamp: company.created,
                        status: 'positive',
                        priority: 'medium',
                        
                        metadata: {
                            city: company.city,
                            organization_number: company.organization_number
                        }
                    });
                });
            }
            
            if (resultType === 'users' && data.items) {
                data.items.forEach(user => {
                    // Skip if company filter doesn't match (only show if user belongs to filtered company)
                    const userCompanies = user.company || [];
                    if (company_id && company_id !== 'all' && !userCompanies.includes(company_id)) return;
                    
                    activities.push({
                        id: `user-registered-${user.id}`,
                        type: 'user-registered',
                        category: 'system',
                        title: `New user "${user.name}" registered`,
                        description: `${user.user_type || 'User'} account created`,
                        
                        actor: {
                            type: 'system',
                            name: 'System',
                            id: null
                        },
                        
                        target: {
                            type: 'user',
                            id: user.id,
                            name: user.name,
                            link: `/admin/?section=csms`
                        },
                        
                        company: {
                            id: userCompanies[0] || null,
                            name: user.expand?.company?.[0]?.name || 'No Company'
                        },
                        
                        timestamp: user.created,
                        status: 'positive',
                        priority: 'low',
                        
                        metadata: {
                            user_type: user.user_type,
                            email: user.email,
                            company_count: userCompanies.length
                        }
                    });
                });
            }
        });
        
        // Sort activities by timestamp (newest first)
        activities.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
        
        // Apply status filter if specified
        let filteredActivities = activities;
        if (status && status !== 'all') {
            filteredActivities = activities.filter(activity => activity.status === status);
        }
        
        // Limit results
        filteredActivities = filteredActivities.slice(0, parseInt(limit));
        
        console.log(`✅ Activity endpoint returning ${filteredActivities.length} activities`);
        
        res.json({
            activities: filteredActivities,
            totalCount: filteredActivities.length,
            filters: {
                type: type || 'all',
                company_id: company_id || 'all',
                start_date: start_date || null,
                end_date: end_date || null,
                status: status || 'all',
                limit: parseInt(limit)
            },
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('❌ Error in enhanced admin activity endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch activity: ' + error.message });
    }
});

// Admin company stats endpoint
app.get('/api/admin/company-stats/:companyId', async (req, res) => {
    try {
        const { companyId } = req.params;
        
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
        
        // Use admin token to get company stats
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const [clientsResp, quotesResp] = await Promise.all([
            fetch(`${PB_URL}/api/collections/clients/records?perPage=1&filter=company="${companyId}"`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            }),
            fetch(`${PB_URL}/api/collections/quotes/records?perPage=1&filter=company="${companyId}"`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            })
        ]);
        
        const [clients, quotes] = await Promise.all([
            clientsResp.json(),
            quotesResp.json()
        ]);
        
        res.json({
            clients: clients.totalItems || 0,
            quotes: quotes.totalItems || 0
        });
        
    } catch (error) {
        console.error('❌ Error in admin company stats endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch company stats: ' + error.message });
    }
});

// Admin CSM management endpoint
app.get('/api/admin/csms', async (req, res) => {
    try {
        // Check if user has admin access
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        // Verify user role - only admin and superadmin can manage CSMs
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);
        
        const userData = await userResponse.json();
        const adminRoles = ['superadmin', 'admin'];
        
        if (!adminRoles.includes(userData.record.user_type)) {
            return res.status(403).json({ error: 'Admin access required for CSM management' });
        }
        
        console.log('👥 CSM management access granted to:', userData.record.email, 'Role:', userData.record.user_type);
        
        // Use admin token to get all CSM users
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const csmResponse = await fetch(`${PB_URL}/api/collections/users/records?filter=user_type="csm"&expand=company&perPage=100&sort=name`, {
            headers: {
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (!csmResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch CSMs' });
        }
        
        const csmData = await csmResponse.json();
        res.json(csmData);
        
    } catch (error) {
        console.error('❌ Error in admin CSMs endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch CSMs: ' + error.message });
    }
});

// Admin user update endpoint (for CSM company assignments)
app.patch('/api/admin/users/:id', async (req, res) => {
    try {
        // Check if user has admin access
        const userToken = await getUserTokenFromRequest(req);
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        // Verify user role - only admin and superadmin can update users
        const userResponse = await makePocketBaseRequest('/api/collections/users/auth-refresh', {
            method: 'POST'
        }, userToken);
        
        const userData = await userResponse.json();
        const adminRoles = ['superadmin', 'admin'];
        
        if (!adminRoles.includes(userData.record.user_type)) {
            return res.status(403).json({ error: 'Admin access required for user management' });
        }
        
        const { id } = req.params;
        const updateData = req.body;
        
        // Use admin token to update user
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const updateResponse = await fetch(`${PB_URL}/api/collections/users/records/${id}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            },
            body: JSON.stringify(updateData)
        });
        
        if (!updateResponse.ok) {
            const error = await updateResponse.text();
            return res.status(400).json({ error: 'Failed to update user: ' + error });
        }
        
        const updatedUser = await updateResponse.json();
        
        // Log the change
        console.log('👤 USER UPDATED BY ADMIN:', {
            admin: userData.record.email,
            admin_role: userData.record.user_type,
            updated_user: id,
            changes: Object.keys(updateData),
            company_assignments: updateData.company || 'not changed',
            timestamp: new Date().toISOString()
        });
        
        res.json(updatedUser);
        
    } catch (error) {
        console.error('❌ Error updating user:', error);
        res.status(500).json({ error: 'Failed to update user: ' + error.message });
    }
});

// Collection endpoints (generic CRUD)
app.get('/api/collections/:collection', async (req, res) => {
    try {
        const { collection } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        const endpoint = `/api/collections/${collection}/records${queryParams ? '?' + queryParams : ''}`;
        
        // Special handling for client_comments with expand=author
        // Owner users need admin token to see admin/CSM author data
        let useAdminToken = false;
        if (collection === 'client_comments' && req.query.expand && req.query.expand.includes('author')) {
            useAdminToken = true;
            console.log('🔄 Using admin token for client_comments with author expand');
        }
        
        let token;
        if (useAdminToken) {
            token = await getAdminToken();
        } else {
        // Try to use user token first, fall back to admin token
            token = await getUserTokenFromRequest(req);
        }
        
        console.log('🔄 Fetching collection with', useAdminToken ? 'admin token (author expand)' : (token ? 'user token' : 'admin token'));
        
        const response = await makePocketBaseRequest(endpoint, {}, token);
        const data = await response.json();
        
        res.json(data);
    } catch (error) {
        console.error('Error fetching collection:', error);
        res.status(500).json({ error: 'Failed to fetch data' });
    }
});

app.get('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        const endpoint = `/api/collections/${collection}/records/${id}${queryParams ? '?' + queryParams : ''}`;
        
        console.log(`🔍 Fetching record: ${collection}/${id}`);
        console.log(`🔍 Endpoint: ${endpoint}`);
        console.log(`🔍 Query params: ${queryParams}`);
        
        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        console.log(`🔍 Using token: ${userToken ? 'user' : 'admin'}`);
        
        const response = await makePocketBaseRequest(endpoint, {}, userToken);
        const data = await response.json();
        
        console.log(`✅ Successfully fetched ${collection}/${id}:`, data);
        res.json(data);
    } catch (error) {
        const { collection, id } = req.params;
        console.error(`❌ Error fetching record ${collection}/${id}:`, error);
        console.error(`❌ Error message:`, error.message);
        res.status(500).json({ error: 'Failed to fetch record: ' + error.message });
    }
});

app.post('/api/collections/:collection', async (req, res) => {
    try {
        const { collection } = req.params;
        let data = req.body;
        
        // Variables for project details comment creation (scoped outside clients block)
        let hasProjectDetails = false;
        let projectDetailsForComment = {};
        
        // Special handling for clients collection - validate lead_source and format client_notes
        if (collection === 'clients') {
            // Validate and normalize lead_source
            if (data.lead_source) {
                const validLeadSources = ['website', 'facebook', 'google_ads', 'referral', 'word_of_mouth', 'cold_call', 'other'];
                const finalLeadSource = validLeadSources.includes(data.lead_source) ? data.lead_source : 'website';
                
                console.log('🔍 Generic endpoint - Lead source processing for clients:', {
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
            
            // Store project details for comment creation after client is created
            hasProjectDetails = !!(data.project_details || data.preferred_start);
            projectDetailsForComment = {
                project_details: data.project_details,
                preferred_start: data.preferred_start
            };
            
            // Facebook fields are passed through automatically in data object
            
            console.log('🔍 Generic endpoint - Client data being sent to PocketBase:', data);
        }
        
        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        
        const response = await makePocketBaseRequest(`/api/collections/${collection}/records`, {
            method: 'POST',
            body: JSON.stringify(data)
        }, userToken);
        
        const result = await response.json();
        
        // Log the result for clients collection
        if (collection === 'clients') {
            console.log('🔍 Generic endpoint - PocketBase response for client:', JSON.stringify(result, null, 2));
            console.log('🔍 Generic endpoint - Client lead_source in response:', result.lead_source);
            
            // Create automatic comment with project details if provided
            if (hasProjectDetails) {
                await createProjectDetailsComment(result.id, projectDetailsForComment.project_details, projectDetailsForComment.preferred_start);
            }
        }
        
        res.json(result);
    } catch (error) {
        console.error('Error creating record:', error);
        res.status(500).json({ error: 'Failed to create record' });
    }
});

app.patch('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;
        const data = req.body;
        
        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        
        const response = await makePocketBaseRequest(`/api/collections/${collection}/records/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(data)
        }, userToken);
        
        const result = await response.json();
        res.json(result);
    } catch (error) {
        console.error('Error updating record:', error);
        res.status(500).json({ error: 'Failed to update record' });
    }
});

app.delete('/api/collections/:collection/:id', async (req, res) => {
    try {
        const { collection, id } = req.params;
        
        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        
        await makePocketBaseRequest(`/api/collections/${collection}/records/${id}`, {
            method: 'DELETE'
        }, userToken);
        
        res.json({ message: 'Record deleted successfully' });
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
        
        console.log('📧 Sending quote email for quote:', quoteId);
        
        // Fetch quote with expanded relations
        const response = await makePocketBaseRequest(`/api/collections/quotes/records/${quoteId}?expand=client,company,created_by`, {}, userToken);
        const quote = await response.json();
        
        // Validate quote and client email
        if (!quote.expand?.client?.email) {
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
                id: quote.id,
                quote_number: quote.quote_number,
                title: quote.title,
                quote_url: quoteUrl,
                total_inc_vat: quote.total_inc_vat,
                currency: quote.currency || 'NOK',
                expiry_date: quote.expiry_date
            },
            client: {
                name: quote.expand.client.name,
                email: quote.expand.client.email
            },
            company: {
                name: quote.expand?.company?.name || 'Company',
                email: quote.expand?.company?.company_email || quote.expand?.created_by?.email,
                phone: quote.expand?.company?.company_phone || quote.expand?.created_by?.phone
            },
            sender: {
                name: quote.expand?.created_by?.name || 'Team',
                email: quote.expand?.created_by?.email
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
                
                console.log('📧 n8n webhook successful');
            } catch (webhookError) {
                console.error('📧 n8n webhook failed:', webhookError);
                // Continue with quote update even if webhook fails
            }
        } else {
            console.warn('📧 N8N_WEBHOOK_URL not configured - skipping email send');
        }
        
        // Update quote with email sent info and tracking token
        const updateData = {
            email_sent: true,
            email_sent_at: new Date().toISOString(),
            status: 'sent',
            tracking_token: trackingToken
        };
        
        await makePocketBaseRequest(`/api/collections/quotes/records/${quoteId}`, {
            method: 'PATCH',
            body: JSON.stringify(updateData)
        }, userToken);
        
        console.log('✅ Quote email sent successfully');
        res.json({ 
            message: 'Quote sent successfully',
            tracking_token: trackingToken,
            quote_url: quoteUrl
        });
        
    } catch (error) {
        console.error('❌ Error sending quote email:', error);
        res.status(500).json({ error: 'Failed to send quote email: ' + error.message });
    }
});

// Quote tracking endpoint
app.post('/api/quotes/:id/track-open', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const { tracking_token, user_agent, opened_at } = req.body;
        
        console.log('📊 Tracking quote open event:', { quoteId, tracking_token });
        
        // Verify tracking token matches the quote (optional security check)
        // We'll update the quote with tracking info regardless
        
        // Update quote with tracking information
        const updateData = {
            email_opened: true,
            email_opened_at: opened_at,
            last_tracking_token: tracking_token,
            user_agent: user_agent
        };
        
        // Use admin token for tracking updates (since customer might not be authenticated)
        const adminToken = await getAdminToken();
        await makePocketBaseRequest(`/api/collections/quotes/records/${quoteId}`, {
            method: 'PATCH',
            body: JSON.stringify(updateData)
        }, adminToken);
        
        console.log('✅ Quote tracking updated successfully');
        res.json({ message: 'Tracking logged successfully' });
        
    } catch (error) {
        console.error('❌ Error tracking quote open:', error);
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
        const queryParams = new URLSearchParams(req.query).toString();
        const endpoint = `/api/collections/quotes/records/${id}${queryParams ? '?' + queryParams : ''}`;
        
        console.log('🌐 Public quote access:', id);
        
        // For quotes, we need to use admin token since PocketBase likely doesn't allow public read
        const adminToken = await getAdminToken();
        
        if (!adminToken) {
            console.error('❌ No admin token available for public quote access');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const response = await fetch(`${PB_URL}${endpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error('❌ PocketBase quote fetch failed:', response.status, errorText);
            throw new Error(`Quote not found: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('✅ Public quote fetched successfully');
        res.json(data);
        
    } catch (error) {
        console.error('❌ Error fetching public quote:', error);
        res.status(404).json({ error: 'Quote not found or access denied' });
    }
});

// Public tracking endpoint (no auth required)
app.post('/api/public/quotes/:id/track-open', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const { tracking_token, user_agent, opened_at } = req.body;
        
        console.log('📊 Public tracking event:', { quoteId, tracking_token });
        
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
                await makePocketBaseRequest(`/api/collections/quotes/records/${quoteId}`, {
                    method: 'PATCH',
                    body: JSON.stringify(updateData)
                }, adminToken);
                
                console.log('✅ Public tracking logged successfully');
                return res.json({ message: 'Tracking logged successfully' });
            } catch (trackingError) {
                console.warn('⚠️ Tracking failed but continuing:', trackingError.message);
            }
        }
        
        // Even if tracking fails, don't block the user - return success
        console.log('📝 Tracking noted (may have failed silently)');
        res.json({ message: 'Tracking noted' });
        
    } catch (error) {
        console.error('❌ Error in public tracking:', error);
        // Don't return error to client - tracking is not critical
        res.json({ message: 'Tracking noted' });
    }
});

// Public signature creation endpoint (no auth required)
app.post('/api/public/signatures', async (req, res) => {
    try {
        const { quote_id, signature_data, signed_at, signer_email, signer_name } = req.body;
        
        console.log('✍️ Public signature creation:', { quote_id, signer_email, signer_name });
        
        // Validate required fields
        if (!quote_id || !signature_data || !signer_email || !signer_name) {
            return res.status(400).json({ error: 'Missing required fields' });
        }
        
        // Get admin token for signature creation
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ No admin token available for signature creation');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Check if quote exists first
        try {
            const quoteResponse = await makePocketBaseRequest(`/api/collections/quotes/records/${quote_id}`, {}, adminToken);
            const quote = await quoteResponse.json();
            
            if (!quote) {
                return res.status(404).json({ error: 'Quote not found' });
            }
        } catch (quoteError) {
            console.error('❌ Quote not found:', quoteError);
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
            console.warn('⚠️ Could not check existing signatures, continuing:', signatureCheckError.message);
        }
        
        // Create signature record
        const signatureRecord = {
            quote_id,
            signature_data,
            signed_at: signed_at || new Date().toISOString(),
            signer_email,
            signer_name
        };
        
        const signatureResponse = await makePocketBaseRequest('/api/collections/signatures/records', {
            method: 'POST',
            body: JSON.stringify(signatureRecord)
        }, adminToken);
        
        const signature = await signatureResponse.json();
        console.log('✅ Signature created successfully:', signature.id);
        
        // Update quote status to accepted
        try {
            const quoteUpdateResponse = await makePocketBaseRequest(`/api/collections/quotes/records/${quote_id}`, {
                method: 'PATCH',
                body: JSON.stringify({
                    status: 'accepted'
                })
            }, adminToken);
            
            console.log('✅ Quote status updated to accepted');
        } catch (quoteUpdateError) {
            console.warn('⚠️ Failed to update quote status but signature was saved:', quoteUpdateError.message);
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
        console.error('❌ Error creating public signature:', error);
        res.status(500).json({ error: 'Failed to create signature: ' + error.message });
    }
});

// Public quote status update endpoint (no auth required)
app.patch('/api/public/quotes/:id', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const updateData = req.body;
        
        console.log('📝 Public quote update:', { quoteId, updateData });
        
        // Get admin token for quote updates
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ No admin token available for quote update');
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
        
        const response = await makePocketBaseRequest(`/api/collections/quotes/records/${quoteId}`, {
            method: 'PATCH',
            body: JSON.stringify(filteredData)
        }, adminToken);
        
        const quote = await response.json();
        console.log('✅ Quote updated successfully');
        
        res.json(quote);
        
    } catch (error) {
        console.error('❌ Error updating public quote:', error);
        res.status(500).json({ error: 'Failed to update quote: ' + error.message });
    }
});

// Public signature check endpoint (no auth required)
app.get('/api/public/quotes/:id/signatures', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        
        console.log('🔍 Public signature check:', { quoteId });
        
        // Get admin token for signature check
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ No admin token available for signature check');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Check for existing signatures for this quote
        const response = await makePocketBaseRequest(
            `/api/collections/signatures/records?filter=quote_id="${quoteId}"`, 
            {}, 
            adminToken
        );
        
        const signatures = await response.json();
        console.log('✅ Signature check completed');
        
        res.json(signatures);
        
    } catch (error) {
        console.error('❌ Error checking public signatures:', error);
        res.status(500).json({ error: 'Failed to check signatures: ' + error.message });
    }
});

// File serving endpoint
app.get('/api/files/:collection/:record/:filename', async (req, res) => {
    try {
        const { collection, record, filename } = req.params;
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

// Start server
app.listen(PORT, () => {
    console.log(`🚀 ByggCRM server running on http://localhost:${PORT}`);
    console.log(`📁 Serving files from: ${__dirname}`);
    console.log(`🔗 PocketBase URL: ${PB_URL}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
}); 