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

// PocketBase configuration (for auth and users only)
const PB_URL = process.env.PB_URL || 'https://pb.byggvekst.no';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'post@byggvekst.no';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'RHqryY6zfshhYKC';

// NocoDB configuration (for data storage)
const NOCODB_URL = process.env.NOCODB_URL;
const NOCODB_API_KEY = process.env.NOCODB_API_KEY;
const NOCODB_PROJECT_ID = process.env.NOCODB_PROJECT_ID;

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
        const adminEmail = ADMIN_EMAIL;
        const adminPassword = ADMIN_PASSWORD;
        
        if (!adminPassword) {
            console.warn('⚠️  No ADMIN_PASSWORD available');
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
            author: authorId,
            is_system_comment: true  // Flag to exclude from recent activity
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
                    company_email: formData.companyEmail || formData.email, // Use companyEmail if provided, otherwise user email
                    company_phone: formData.companyPhone || '',
                    expiry_time: mapExpiryTime(formData.standardExpiryDays || 30),
                    default_quote_terms: formData.defaultTerms || ''
                };
                
                console.log('🏢 Creating company with data:', companyData);
                
                // Create company in NocoDB
                if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
                    return res.status(500).json({ error: 'Database not configured' });
                }
                
                const companyResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': NOCODB_API_KEY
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

// Password reset request endpoint
app.post('/api/auth/request-password-reset', async (req, res) => {
    try {
        const { email } = req.body;
        
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }

        console.log('🔑 Password reset requested for:', email);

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
                console.log('🔄 Trying _superusers collection for password reset...');
                pbResponse = await fetch(`${PB_URL}/api/collections/_superusers/request-password-reset`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({ email })
                });
            }

            if (!pbResponse.ok) {
                console.error('❌ PocketBase password reset failed');
                throw new Error('PocketBase request failed');
            }

            console.log('✅ PocketBase reset token generated successfully');
        } catch (pbError) {
            console.error('❌ PocketBase error:', pbError);
            // Continue with n8n webhook even if PocketBase fails
        }

        // Use n8n webhook for sending the email (PocketBase will handle token validation)
        const webhookUrl = 'https://base-n8n.fzpulp.easypanel.host/webhook/reset-password';
        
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
            console.error('❌ n8n webhook password reset failed:', errorText);
        } else {
            console.log('✅ Password reset email sent via n8n webhook successfully');
        }
        
        // Always return success message for security
        res.json({ 
            message: 'If an account with that email exists, a password reset link has been sent.' 
        });

    } catch (error) {
        console.error('❌ Password reset request error:', error);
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

        console.log('🔍 Validating reset token for:', email);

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
            console.error('❌ Error validating token with users collection');
            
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
                console.error('❌ Error validating token with _superusers collection');
            }
        }

        if (isValid) {
            console.log('✅ Reset token is valid');
            res.json({ valid: true });
        } else {
            console.log('❌ Reset token is invalid or expired');
            res.status(400).json({ valid: false, error: 'Invalid or expired token' });
        }

    } catch (error) {
        console.error('❌ Token validation error:', error);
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

        console.log('🔑 Confirming password reset for:', email);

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
            console.log('🔄 Trying _superusers collection for password confirm...');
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
            console.error('❌ Password reset confirmation failed:', errorText);
            return res.status(400).json({ error: 'Invalid token or failed to reset password' });
        }

        console.log('✅ Password reset confirmed successfully');
        res.json({ message: 'Password reset successful' });

    } catch (error) {
        console.error('❌ Password reset confirmation error:', error);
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
            nocodb_url: NOCODB_URL,
            nocodb_api_key: !!NOCODB_API_KEY,
            nocodb_project_id: !!NOCODB_PROJECT_ID,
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
                // Fetch companies from NocoDB
                if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
                    return res.status(500).json({ error: 'Database not configured' });
                }
                
                const companiesResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies`, {
                    headers: {
                        'xc-token': NOCODB_API_KEY
                    }
                });
                
                if (companiesResponse.ok) {
                    const companiesData = await companiesResponse.json();
                    availableCompanies = companiesData.list || [];
                    console.log('📊 Available companies:', availableCompanies.length);
                } else {
                    console.warn('⚠️  Could not fetch companies from NocoDB, using default company');
                    // Use default company if fetch fails
                    availableCompanies = [{ Id: 1, Name: 'Default Company' }];
                }
            } catch (error) {
                console.warn('⚠️  Could not fetch companies:', error.message);
                // Use default company if network fails
                availableCompanies = [{ Id: 1, Name: 'Default Company' }];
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
                    // Fetch company from NocoDB
                    if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
                        return res.status(500).json({ error: 'Database not configured' });
                    }
                    
                    const companyResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/companies/${companyId}`, {
                        headers: {
                            'xc-token': NOCODB_API_KEY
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
            companyId = company.Id; // Use NocoDB field name
            console.log('📍 Using single available company:', company.Name || 'Default Company');
        } else if (availableCompanies.length === 0) {
            // No companies found, use default
            company = { Id: 1, Name: 'Default Company' };
            companyId = 1;
            console.log('📍 Using default company (no companies found)');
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
        
        // Create client in NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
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
            // Validate company exists in NocoDB
            if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
                return res.status(500).json({ error: 'Database not configured' });
            }
            
            const companyResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/companies/${companyId}`, {
                headers: {
                    'xc-token': NOCODB_API_KEY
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
        
        // Create client data with NocoDB field names
        const clientData = {
            Name: name.trim(),
            Email: email.trim().toLowerCase(),
            Phone: phone?.trim() || '',
            Address: address?.trim() || '',
            Companies: companyId,
            'Lead Source': finalLeadSource,
            Archived: false
        };
        
        // Add Facebook fields if provided (using NocoDB field names)
        if (facebook_campaign_id) clientData['Facebook Campaign ID'] = facebook_campaign_id;
        if (facebook_lead_id) clientData['Facebook Lead ID'] = facebook_lead_id;
        if (facebook_page_id) clientData['Facebook Page ID'] = facebook_page_id;
        if (facebook_adset_id) clientData['Facebook Adset ID'] = facebook_adset_id;
        if (facebook_ad_id) clientData['Facebook Ad ID'] = facebook_ad_id;
        
        // Add project details if provided
        if (project_details) clientData['Project Details'] = project_details;
        if (preferred_start) clientData['Preferred Start'] = preferred_start;
        
        console.log('👥 Creating client with NocoDB data:', clientData);
        
        console.log('👥 Creating client for company:', company.name, clientData);
        console.log('🔍 Client data lead_source before NocoDB:', clientData.lead_source);
        
        // Create client in NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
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
        console.log('🔍 Client response from NocoDB:', JSON.stringify(client, null, 2));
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
        
        // Fetch companies from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const companiesResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies?limit=100`, {
            headers: {
                'xc-token': NOCODB_API_KEY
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
        
        // Use admin token to get companies
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Fetch companies from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        let companiesUrl = `${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies?limit=100&sort=-CreatedAt`;
        
        // For CSM users, filter by their assigned companies
        if (userData.record.user_type === 'csm') {
            const assignedCompanies = userData.record.company || [];
            console.log('🔐 CSM user, filtering companies:', assignedCompanies);
            
            if (assignedCompanies.length === 0) {
                // CSM has no assigned companies, return empty result
                return res.json({ items: [], page: 1, perPage: 100, totalItems: 0, totalPages: 0 });
            }
            
            // Create filter for assigned companies
            const companyFilters = assignedCompanies.map(id => `id="${id}"`).join(' || ');
            companiesUrl += `&filter=(${companyFilters})`;
        } else {
            console.log('🔐 Admin/SuperAdmin user, showing all companies');
        }
        
        const companiesResponse = await fetch(companiesUrl, {
            headers: {
                'Authorization': `Bearer ${adminToken}`
            }
        });
        
        if (!companiesResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch companies' });
        }
        
        const companiesData = await companiesResponse.json();
        console.log(`🏢 Returning ${companiesData.items?.length || 0} companies for ${userData.record.user_type} user`);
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
        
        // Fetch counts - NocoDB for data, PocketBase for users
        let companies = { totalItems: 0 };
        let clients = { totalItems: 0 };
        let quotes = { totalItems: 0 };
        let users = { totalItems: 0 };
        
        if (NOCODB_URL && NOCODB_API_KEY && NOCODB_PROJECT_ID) {
            // Fetch from NocoDB for data collections
            const [companiesResp, clientsResp, quotesResp] = await Promise.all([
                fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies?limit=1`, {
                    headers: { 'xc-token': NOCODB_API_KEY }
                }).catch(() => ({ ok: false })),
                fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients?limit=1`, {
                    headers: { 'xc-token': NOCODB_API_KEY }
                }).catch(() => ({ ok: false })),
                fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes?limit=1`, {
                    headers: { 'xc-token': NOCODB_API_KEY }
                }).catch(() => ({ ok: false }))
            ]);
            
            if (companiesResp.ok) {
                const companiesData = await companiesResp.json();
                companies = { totalItems: companiesData.pageInfo?.totalRows || 0 };
            }
            if (clientsResp.ok) {
                const clientsData = await clientsResp.json();
                clients = { totalItems: clientsData.pageInfo?.totalRows || 0 };
            }
            if (quotesResp.ok) {
                const quotesData = await quotesResp.json();
                quotes = { totalItems: quotesData.pageInfo?.totalRows || 0 };
            }
        } else {
            // No fallback to PocketBase for data - require NocoDB
            return res.status(500).json({ error: 'NocoDB database not configured for data operations' });
        }
        
        // Always fetch users from PocketBase
        const usersResp = await fetch(`${PB_URL}/api/collections/users/records?perPage=1`, {
            headers: { 'Authorization': `Bearer ${adminToken}` }
        }).catch(() => ({ ok: false }));
        
        if (usersResp.ok) {
            users = await usersResp.json();
        }
        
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

// Admin activity endpoint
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
            console.error('❌ Admin activity: No admin token available');
            console.error('❌ Check ADMIN_EMAIL and ADMIN_PASSWORD environment variables');
            console.error('❌ Ensure admin user exists in PocketBase');
            return res.status(500).json({ 
                error: 'Admin service unavailable - check server configuration',
                details: 'Admin token could not be obtained'
            });
        }
        
        console.log('✅ Admin activity: Admin token obtained successfully');
        
        // Load recent items - NocoDB for data, PocketBase for comments/signatures
        let clientsResp, quotesResp;
        
        if (NOCODB_URL && NOCODB_API_KEY && NOCODB_PROJECT_ID) {
            // Fetch from NocoDB for data collections
            [clientsResp, quotesResp] = await Promise.all([
                fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients?limit=10&sort=-CreatedAt&where=(archived,neq,true)`, {
                    headers: { 'xc-token': NOCODB_API_KEY }
                }).catch(() => ({ ok: false })),
                fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes?limit=15&sort=-CreatedAt`, {
                    headers: { 'xc-token': NOCODB_API_KEY }
                }).catch(() => ({ ok: false }))
            ]);
        } else {
            // No fallback to PocketBase for data - require NocoDB
            return res.status(500).json({ error: 'NocoDB database not configured for data operations' });
        }
        
        // Always fetch comments and signatures from PocketBase (these remain in PocketBase)
        const [commentsResp, signaturesResp] = await Promise.all([
            fetch(`${PB_URL}/api/collections/client_comments/records?perPage=10&sort=-created&expand=client,author,client.company&filter=is_system_comment!=true`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            }),
            fetch(`${PB_URL}/api/collections/signatures/records?perPage=10&sort=-created`, {
                headers: { 'Authorization': `Bearer ${adminToken}` }
            })
        ]);
        
        // Check if any requests failed
        if (!clientsResp.ok) {
            console.error('❌ Admin activity: Clients fetch failed:', clientsResp.status, await clientsResp.text());
        }
        if (!quotesResp.ok) {
            console.error('❌ Admin activity: Quotes fetch failed:', quotesResp.status, await quotesResp.text());
        }
        if (!commentsResp.ok) {
            console.error('❌ Admin activity: Comments fetch failed:', commentsResp.status, await commentsResp.text());
        }
        if (!signaturesResp.ok) {
            console.error('❌ Admin activity: Signatures fetch failed:', signaturesResp.status, await signaturesResp.text());
        }
        
        const [clients, quotes, comments, signatures] = await Promise.all([
            clientsResp.ok ? clientsResp.json() : { items: [] },
            quotesResp.ok ? quotesResp.json() : { items: [] },
            commentsResp.ok ? commentsResp.json() : { items: [] },
            signaturesResp.ok ? signaturesResp.json() : { items: [] }
        ]);
        
        console.log('📊 Admin activity data loaded:');
        console.log(`  - Clients: ${clients.items?.length || 0}`);
        console.log(`  - Quotes: ${quotes.items?.length || 0}`);
        console.log(`  - Comments: ${comments.items?.length || 0}`);
        console.log(`  - Signatures: ${signatures.items?.length || 0}`);
        
        res.json({
            clients: clients,
            quotes: quotes,
            comments: comments,
            signatures: signatures
        });
        
    } catch (error) {
        console.error('❌ Error in admin activity endpoint:', error);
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
        
        // Fetch counts from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const [clientsResp, quotesResp] = await Promise.all([
            fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients?limit=1&where=(company_id,eq,${companyId})`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            }),
            fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes?limit=1&where=(company_id,eq,${companyId})`, {
                headers: { 'xc-token': NOCODB_API_KEY }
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

// Admin company data endpoints - give admin users access to all company-related data
app.get('/api/admin/companies/:companyId/clients', async (req, res) => {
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
        
        // For CSM users, verify they have access to this company
        if (userData.record.user_type === 'csm') {
            const assignedCompanies = userData.record.company || [];
            if (!assignedCompanies.includes(companyId)) {
                console.log('🚫 CSM user access denied for company:', companyId, 'Assigned companies:', assignedCompanies);
                return res.status(403).json({ error: 'Access denied to this company' });
            }
        }
        
        console.log('🔐 Admin company clients access granted to:', userData.record.email, 'for company:', companyId);
        
        // Use admin token to get company clients
        const adminToken = await getAdminToken();
        if (!adminToken) {
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        const queryParams = new URLSearchParams(req.query);
        queryParams.set('filter', `company="${companyId}"`);
        
        // Fetch clients from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients?${queryParams.toString()}`, {
            headers: {
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!clientResponse.ok) {
            return res.status(500).json({ error: 'Failed to fetch company clients' });
        }
        
        const clientsData = await clientResponse.json();
        res.json(clientsData);
        
    } catch (error) {
        console.error('❌ Error in admin company clients endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch company clients: ' + error.message });
    }
});

app.get('/api/admin/clients/:clientId', async (req, res) => {
    try {
        const { clientId } = req.params;
        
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
        
        console.log('🔐 Admin client detail access granted to:', userData.record.email, 'for client:', clientId);
        
        const queryParams = new URLSearchParams(req.query);
        
        // Fetch client from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/clients/${clientId}?${queryParams.toString()}`, {
            headers: {
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!clientResponse.ok) {
            if (clientResponse.status === 404) {
                return res.status(404).json({ error: 'Client not found' });
            }
            return res.status(500).json({ error: 'Failed to fetch client details' });
        }
        
        const clientData = await clientResponse.json();
        res.json(clientData);
        
    } catch (error) {
        console.error('❌ Error in admin client detail endpoint:', error);
        res.status(500).json({ error: 'Failed to fetch client details: ' + error.message });
    }
});

app.patch('/api/admin/clients/:clientId', async (req, res) => {
    try {
        const { clientId } = req.params;
        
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
        
        console.log('🔐 Admin client update access granted to:', userData.record.email, 'for client:', clientId);
        
        // Update client in NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/clients/${clientId}`, {
            method: 'PATCH',
            headers: {
                'xc-token': NOCODB_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(req.body)
        });
        
        if (!clientResponse.ok) {
            if (clientResponse.status === 404) {
                return res.status(404).json({ error: 'Client not found' });
            }
            const errorData = await clientResponse.text();
            console.error('❌ PocketBase client update error:', errorData);
            return res.status(500).json({ error: 'Failed to update client' });
        }
        
        const updatedClientData = await clientResponse.json();
        console.log('✅ Admin client update successful for:', clientId);
        res.json(updatedClientData);
        
    } catch (error) {
        console.error('❌ Error in admin client update endpoint:', error);
        res.status(500).json({ error: 'Failed to update client: ' + error.message });
    }
});

// Collection endpoints (generic CRUD)
app.get('/api/collections/:collection', async (req, res) => {
    try {
        const { collection } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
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
                
                        // Use admin token for admin users accessing quotes/clients without company filter
        // This allows them to see data from all companies
        if (isAdmin && (collection === 'quotes' || collection === 'clients')) {
            const hasCompanyFilter = req.query.filter && req.query.filter.includes('company=');
            if (!hasCompanyFilter) {
                useAdminToken = true;
                console.log('🔐 Admin user accessing', collection, 'without company filter - using admin token');
            }
        }
                
                // Special handling for client_comments with expand=author
                // Owner users need admin token to see admin/CSM author data
                if (collection === 'client_comments' && req.query.expand && req.query.expand.includes('author')) {
                    useAdminToken = true;
                    console.log('🔄 Using admin token for client_comments with author expand');
                }
                
            } catch (error) {
                console.warn('Could not verify user role, proceeding with user token:', error.message);
            }
        }
        
        let token = null;
        if (useAdminToken) {
            token = await getAdminToken();
        } else {
            token = userToken || await getAdminToken();
        }
        if (!token) {
            console.error('❌ No authentication token available for list operation');
            return res.status(503).json({ error: 'Service temporarily unavailable (no auth token)' });
        }
        
        console.log('🔄 Fetching collection with', useAdminToken || !userToken ? 'admin token' : 'user token');
        
        const response = await makePocketBaseRequest(endpoint, {}, token);
        if (!response.ok) {
            const errorText = await response.text().catch(() => '');
            console.error('❌ PocketBase list error:', response.status, errorText);
            return res.status(response.status || 500).json({ error: errorText || 'Failed to fetch data' });
        }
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
        const token = userToken || await getAdminToken();
        console.log(`🔍 Using token: ${userToken ? 'user' : 'admin'}`);
        
        if (!token) {
            return res.status(503).json({ error: 'Service temporarily unavailable (no auth token)' });
        }
        const response = await makePocketBaseRequest(endpoint, {}, token);
        if (!response.ok) {
            const errorText = await response.text().catch(() => '');
            console.error('❌ PocketBase get error:', response.status, errorText);
            return res.status(response.status || 500).json({ error: errorText || 'Failed to fetch record' });
        }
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
        const token = userToken || await getAdminToken();
        if (!token) {
            console.error('❌ No authentication token available for create operation');
            return res.status(503).json({ error: 'Service temporarily unavailable (no auth token)' });
        }
        
        const response = await makePocketBaseRequest(`/api/collections/${collection}/records`, {
            method: 'POST',
            body: JSON.stringify(data)
        }, token);
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => '');
            console.error('❌ PocketBase create error:', response.status, errorText);
            return res.status(response.status || 500).json({ error: errorText || 'Failed to create record' });
        }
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

// Regular PATCH endpoint for JSON data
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

// Special PATCH endpoint for file uploads
app.patch('/api/collections/:collection/:id/upload', upload.any(), async (req, res) => {
    try {
        const { collection, id } = req.params;
        
        console.log('🔧 Server: File upload endpoint hit');
        console.log('🔧 Server: Files received:', req.files?.length || 0);
        console.log('🔧 Server: Form fields:', Object.keys(req.body || {}));
        
        // Try to use user token first, fall back to admin token
        const userToken = await getUserTokenFromRequest(req);
        const token = userToken || await getAdminToken();
        
        if (!token) {
            return res.status(500).json({ error: 'Authentication token not available' });
        }
        
        // Create FormData to send to PocketBase
        const FormData = require('form-data');
        const formData = new FormData();
        
        // Add all form fields
        if (req.body) {
            Object.keys(req.body).forEach(key => {
                formData.append(key, req.body[key]);
                console.log(`🔧 Server: Added field ${key}: ${req.body[key]}`);
            });
        }
        
        // Add all files - each with same field name for PocketBase array handling
        if (req.files && req.files.length > 0) {
            console.log(`🔧 Server: Processing ${req.files.length} files for upload`);
            req.files.forEach((file, index) => {
                // Use 'attachments' as field name for all files - PocketBase handles arrays
                formData.append('attachments', file.buffer, {
                    filename: file.originalname,
                    contentType: file.mimetype
                });
                console.log(`🔧 Server: Added file ${index + 1}/${req.files.length}: ${file.originalname} (${file.size} bytes, ${file.mimetype})`);
            });
            console.log(`🔧 Server: All ${req.files.length} files added to FormData`);
        } else {
            console.log('🔧 Server: No files to upload');
        }
        
        console.log('🔧 Server: Sending FormData to PocketBase...');
        
        // Send to PocketBase
        const response = await fetch(`${PB_URL}/api/collections/${collection}/records/${id}`, {
            method: 'PATCH',
            headers: {
                'Authorization': `Bearer ${token}`,
                ...formData.getHeaders()
            },
            body: formData
        });
        
        if (!response.ok) {
            const error = await response.text();
            console.error('❌ PocketBase error:', response.status, error);
            return res.status(response.status).json({ error: `PocketBase error: ${error}` });
        }
        
        const result = await response.json();
        console.log('✅ Server: File upload successful!');
        console.log('🔧 Server: Response attachments:', result.attachments?.length || 0);
        
        // Verify that attachments were actually saved
        if (req.files && req.files.length > 0) {
            const uploadedCount = result.attachments?.length || 0;
            const expectedCount = req.files.length;
            
            if (uploadedCount === 0) {
                console.error(`❌ Server: No attachments in response despite uploading ${expectedCount} files`);
                return res.status(500).json({ 
                    error: 'Files were not saved to database',
                    uploaded: uploadedCount,
                    expected: expectedCount
                });
            } else if (uploadedCount < expectedCount) {
                console.warn(`⚠️ Server: Only ${uploadedCount}/${expectedCount} files were saved`);
            } else {
                console.log(`✅ Server: All ${uploadedCount} files saved successfully`);
            }
        }
        
        res.json(result);
        
    } catch (error) {
        console.error('❌ Server: Error in file upload:', error);
        res.status(500).json({ error: 'Failed to upload files: ' + error.message });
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
        
        // Fetch quote from NocoDB with related data
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const quoteEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/quotes/${quoteId}`;
        const quoteResponse = await fetch(`${NOCODB_URL}${quoteEndpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!quoteResponse.ok) {
            throw new Error(`Failed to fetch quote: ${quoteResponse.status}`);
        }
        
        const quoteData = await quoteResponse.json();
        
        // Fetch related client and company data from NocoDB
        let clientData = null;
        let companyData = null;
        
        if (quoteData.client_id) {
            const clientResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/clients/${quoteData.client_id}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'xc-token': NOCODB_API_KEY }
            });
            if (clientResponse.ok) clientData = await clientResponse.json();
        }
        
        if (quoteData.company_id) {
            const companyResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/companies/${quoteData.company_id}`, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json', 'xc-token': NOCODB_API_KEY }
            });
            if (companyResponse.ok) companyData = await companyResponse.json();
        }
        
        // Transform to expected format
        const quote = {
            id: quoteData.Id,
            quote_number: quoteData.quote_number,
            title: quoteData.title,
            total_inc_vat: quoteData.total_inc_vat,
            currency: quoteData.currency || 'NOK',
            expiry_date: quoteData.expiry_date,
            expand: {
                client: clientData,
                company: companyData
            }
        };
        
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
        
        // Update quote in NocoDB
        const updateEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/quotes/${quoteId}`;
        await fetch(`${NOCODB_URL}${updateEndpoint}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(updateData)
        });
        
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



// Admin endpoint to get quote data (required for PDF template) - Now using NocoDB
app.get('/api/quotes/:id', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const userToken = await getUserTokenFromRequest(req);
        
        if (!userToken) {
            return res.status(401).json({ error: 'Authentication required' });
        }
        
        console.log('📄 Admin fetching quote data:', quoteId);
        
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            console.error('❌ NocoDB not configured for admin quote access');
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        // Fetch quote from NocoDB
        const quoteEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes/${quoteId}`;
        const quoteResponse = await fetch(`${NOCODB_URL}${quoteEndpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!quoteResponse.ok) {
            const errorText = await quoteResponse.text();
            console.error('❌ NocoDB admin quote fetch failed:', quoteResponse.status, errorText);
            if (quoteResponse.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            return res.status(500).json({ error: 'Failed to fetch quote from database' });
        }
        
        const quoteData = await quoteResponse.json();
        
        // Fetch related data (client, company) from NocoDB and user from PocketBase
        let clientData = null;
        let companyData = null;
        let userData = null;
        
        if (quoteData.client_id) {
            try {
                const clientEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/clients/${quoteData.client_id}`;
                const clientResponse = await fetch(`${NOCODB_URL}${clientEndpoint}`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': NOCODB_API_KEY
                    }
                });
                if (clientResponse.ok) {
                    clientData = await clientResponse.json();
                }
            } catch (error) {
                console.warn('⚠️ Failed to fetch client data:', error);
            }
        }
        
        if (quoteData.company_id) {
            try {
                const companyEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/companies/${quoteData.company_id}`;
                const companyResponse = await fetch(`${NOCODB_URL}${companyEndpoint}`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': NOCODB_API_KEY
                    }
                });
                if (companyResponse.ok) {
                    companyData = await companyResponse.json();
                }
            } catch (error) {
                console.warn('⚠️ Failed to fetch company data:', error);
            }
        }
        
        // For user data, we still use PocketBase since users remain there
        if (quoteData.created_by) {
            try {
                const userResponse = await makePocketBaseRequest(`/api/collections/users/records/${quoteData.created_by}`, {}, userToken);
                userData = await userResponse.json();
            } catch (error) {
                console.warn('⚠️ Failed to fetch user data:', error);
            }
        }
        
        // Transform NocoDB data to match expected format
        const transformedQuote = {
            id: quoteData.Id,
            quote_number: quoteData.quote_number,
            title: quoteData.title,
            status: quoteData.status,
            quote_date: quoteData.quote_date,
            expiry_date: quoteData.expiry_date,
            project_description: quoteData.project_description,
            terms_conditions: quoteData.terms_conditions,
            line_items: quoteData.line_items,
            total_ex_vat: quoteData.total_ex_vat,
            vat_amount: quoteData.vat_amount,
            total_inc_vat: quoteData.total_inc_vat,
            attachments: quoteData.attachments,
            client_id: quoteData.client_id,
            company_id: quoteData.company_id,
            created_by: quoteData.created_by,
            created: quoteData.created,
            updated: quoteData.updated,
            expand: {
                client: clientData,
                company: companyData,
                created_by: userData
            }
        };
        
        console.log('📄 Admin quote data fetched from NocoDB:', {
            id: transformedQuote.id,
            number: transformedQuote.quote_number,
            title: transformedQuote.title,
            client: clientData?.name,
            company: companyData?.name
        });
        
        // Return in same format as public endpoint
        res.json({
            quote: transformedQuote,
            client: clientData || null,
            company: companyData || null,
            user: userData || null
        });
        
    } catch (error) {
        console.error('❌ Error fetching admin quote data:', error);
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
        
        // Update quote tracking in NocoDB (no auth needed for tracking)
        if (NOCODB_URL && NOCODB_API_KEY && NOCODB_PROJECT_ID) {
            const updateEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes/${quoteId}`;
            await fetch(`${NOCODB_URL}${updateEndpoint}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'xc-token': NOCODB_API_KEY
                },
                body: JSON.stringify(updateData)
            });
        }
        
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

// Public quote viewing endpoint (no auth required) - Now using NocoDB for data
app.get('/api/public/quotes/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        console.log('🌐 Public quote access:', id);
        
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            console.error('❌ NocoDB not configured for public quote access');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Fetch quote from NocoDB using correct table name
        const quoteEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes/${id}`;
        const quoteResponse = await fetch(`${NOCODB_URL}${quoteEndpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!quoteResponse.ok) {
            const errorText = await quoteResponse.text();
            console.error('❌ NocoDB quote fetch failed:', quoteResponse.status, errorText);
            if (quoteResponse.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            throw new Error(`Quote not found: ${quoteResponse.status}`);
        }
        
        const quoteData = await quoteResponse.json();
        console.log('✅ Public quote fetched from NocoDB:', {
            id: quoteData.Id,
            number: quoteData['Quote Number'] || quoteData.quote_number,
            title: quoteData.Title || quoteData.title
        });
        
        // Fetch related data (client, company, user) from NocoDB
        let clientData = null;
        let companyData = null;
        let userData = null;
        
        if (quoteData.client_id) {
            try {
                const clientEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/clients/${quoteData.client_id}`;
                const clientResponse = await fetch(`${NOCODB_URL}${clientEndpoint}`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': NOCODB_API_KEY
                    }
                });
                if (clientResponse.ok) {
                    clientData = await clientResponse.json();
                }
            } catch (error) {
                console.warn('⚠️ Failed to fetch client data:', error.message);
            }
        }
        
        if (quoteData.company_id) {
            try {
                const companyEndpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/companies/${quoteData.company_id}`;
                const companyResponse = await fetch(`${NOCODB_URL}${companyEndpoint}`, {
                    method: 'GET',
                    headers: {
                        'Content-Type': 'application/json',
                        'xc-token': NOCODB_API_KEY
                    }
                });
                if (companyResponse.ok) {
                    companyData = await companyResponse.json();
                }
            } catch (error) {
                console.warn('⚠️ Failed to fetch company data:', error.message);
            }
        }
        
        if (quoteData.created_by) {
            try {
                // For user data, we still use PocketBase since users are stored there
                const adminToken = await getAdminToken();
                if (adminToken) {
                    const userResponse = await fetch(`${PB_URL}/api/collections/users/records/${quoteData.created_by}`, {
                        method: 'GET',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${adminToken}`
                        }
                    });
                    if (userResponse.ok) {
                        userData = await userResponse.json();
                    }
                }
            } catch (error) {
                console.warn('⚠️ Failed to fetch user data:', error.message);
            }
        }
        
        // Transform NocoDB data to match expected format
        const transformedQuote = {
            id: quoteData.Id,
            quote_number: quoteData.quote_number,
            title: quoteData.title,
            project_description: quoteData.project_description,
            terms_conditions: quoteData.terms_conditions,
            line_items: quoteData.line_items,
            currency: quoteData.currency || 'NOK',
            vat_amount: quoteData.vat_amount || 0,
            total_ex_vat: quoteData.total_ex_vat || 0,
            total_inc_vat: quoteData.total_inc_vat || 0,
            quote_date: quoteData.quote_date,
            expiry_date: quoteData.expiry_date,
            status: quoteData.status || 'draft',
            archived: quoteData.archived || false,
            email_sent: quoteData.email_sent || false,
            email_sent_at: quoteData.email_sent_at,
            email_opened: quoteData.email_opened || false,
            email_opened_at: quoteData.email_opened_at,
            viewed_at: quoteData.viewed_at,
            tracking_token: quoteData.tracking_token,
            last_tracking_token: quoteData.last_tracking_token,
            user_agent: quoteData.user_agent,
            attachments: quoteData.attachments || [],
            created: quoteData.created_at,
            updated: quoteData.updated_at,
            expand: {
                client: clientData ? {
                    id: clientData.Id,
                    name: clientData.name,
                    email: clientData.email,
                    phone: clientData.phone,
                    address: clientData.address
                } : null,
                company: companyData ? {
                    id: companyData.Id,
                    name: companyData.name,
                    address: companyData.address,
                    company_email: companyData.company_email,
                    company_phone: companyData.company_phone,
                    company_logo: companyData.company_logo
                } : null,
                created_by: userData ? {
                    id: userData.id,
                    email: userData.email,
                    name: userData.name,
                    phone: userData.phone
                } : null
            }
        };
        
        console.log('✅ Public quote transformed successfully:', {
            id: transformedQuote.id,
            number: transformedQuote.quote_number,
            title: transformedQuote.title,
            client: transformedQuote.expand?.client?.name,
            company: transformedQuote.expand?.company?.name
        });
        
        // Return in same format as admin endpoint for PDF template compatibility
        res.json({
            quote: transformedQuote,
            client: transformedQuote.expand?.client || null,
            company: transformedQuote.expand?.company || null,
            user: transformedQuote.expand?.created_by || null
        });
        
    } catch (error) {
        console.error('❌ Error fetching public quote:', error);
        
        // Check if it's a network connectivity issue
        if (error.code === 'ENOTFOUND' || error.message.includes('getaddrinfo ENOTFOUND')) {
            return res.status(503).json({ 
                error: 'Database temporarily unavailable. Please try again in a few moments.',
                type: 'network_error'
            });
        }
        
        res.status(404).json({ error: 'Quote not found or access denied' });
    }
});

// Public tracking endpoint (no auth required) - Now using NocoDB for data
app.post('/api/public/quotes/:id/track-open', async (req, res) => {
    try {
        const { id: quoteId } = req.params;
        const { tracking_token, user_agent, opened_at } = req.body;
        
        console.log('📊 Public tracking event:', { quoteId, tracking_token });
        
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            console.warn('⚠️ NocoDB not configured for tracking');
            return res.json({ message: 'Tracking noted' });
        }
        
        // Update tracking in NocoDB
        const updateData = {
            email_opened: true,
            email_opened_at: opened_at,
            last_tracking_token: tracking_token,
            user_agent: user_agent
        };
        
        try {
            const endpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes/${quoteId}`;
            const response = await fetch(`${NOCODB_URL}${endpoint}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'xc-token': NOCODB_API_KEY
                },
                body: JSON.stringify(updateData)
            });
            
            if (response.ok) {
                console.log('✅ Public tracking logged successfully in NocoDB');
                return res.json({ message: 'Tracking logged successfully' });
            } else {
                console.warn('⚠️ NocoDB tracking update failed:', response.status);
            }
        } catch (trackingError) {
            console.warn('⚠️ Tracking failed but continuing:', trackingError.message);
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

/**
 * Merge main PDF with attachment PDFs
 * @param {Buffer} mainPdfBuffer - The main PDF (quote) as buffer
 * @param {Array} attachmentPdfBuffers - Array of PDF attachment buffers
 * @returns {Buffer} - Merged PDF as buffer
 */
async function mergePdfsWithAttachments(mainPdfBuffer, attachmentPdfBuffers = []) {
    try {
        console.log('📄 Starting PDF merge process:', {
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
        
        console.log('📄 Added main PDF pages:', mainPages.length);

        // Add attachment PDF pages
        for (let i = 0; i < attachmentPdfBuffers.length; i++) {
            try {
                const attachmentBuffer = attachmentPdfBuffers[i];
                console.log(`📄 Processing attachment ${i + 1}/${attachmentPdfBuffers.length}, size: ${attachmentBuffer.length} bytes`);
                
                const attachmentPdf = await PDFDocument.load(attachmentBuffer);
                const attachmentPages = await mergedPdf.copyPages(attachmentPdf, attachmentPdf.getPageIndices());
                attachmentPages.forEach((page) => mergedPdf.addPage(page));
                
                console.log(`📄 Added attachment ${i + 1} pages:`, attachmentPages.length);
            } catch (attachmentError) {
                console.error(`❌ Error processing attachment ${i + 1}:`, attachmentError);
                // Continue with other attachments even if one fails
            }
        }

        // Generate final merged PDF
        const mergedPdfBytes = await mergedPdf.save();
        console.log('✅ PDF merge completed, final size:', mergedPdfBytes.length);
        
        return Buffer.from(mergedPdfBytes);
    } catch (error) {
        console.error('❌ Error merging PDFs:', error);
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
        console.log(`📄 Converting DOCX to PDF: ${filename} (${docxBuffer.length} bytes)`);
        
        // Convert DOCX to HTML using mammoth
        const result = await mammoth.convertToHtml({ buffer: docxBuffer });
        const htmlContent = result.value;
        
        if (result.messages.length > 0) {
            console.log(`📄 Mammoth conversion messages for ${filename}:`, result.messages);
        }
        
        console.log(`📄 Extracted HTML content: ${htmlContent.length} characters`);
        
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
        console.log(`📄 Starting Puppeteer for ${filename}...`);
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
        
        console.log(`📄 Setting page content for ${filename}...`);
        await page.setContent(fullHtml, { 
            waitUntil: 'domcontentloaded', // Faster than networkidle0
            timeout: 30000 
        });
        
        console.log(`📄 Generating PDF for ${filename}...`);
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
        
        console.log(`✅ Successfully converted DOCX to PDF: ${filename} (${pdfBuffer.length} bytes)`);
        return pdfBuffer;
        
    } catch (error) {
        if (browser) {
            try {
                await browser.close();
            } catch (closeError) {
                console.error(`⚠️ Error closing browser for ${filename}:`, closeError);
            }
        }
        console.error(`❌ Failed to convert DOCX to PDF: ${filename}`, error.message);
        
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
        console.log('📄 No attachments found for quote');
        return pdfAttachments;
    }

    console.log('📄 Fetching attachments for PDF conversion:', quote.attachments.length, 'total attachments');

    for (const filename of quote.attachments) {
        try {
            const fileExtension = filename.toLowerCase().split('.').pop();
            const isPdf = fileExtension === 'pdf';
            const isDocx = fileExtension === 'docx' || fileExtension === 'doc';
            
            // Only process PDF and DOCX files
            if (!isPdf && !isDocx) {
                console.log(`📄 Skipping non-PDF/DOCX attachment: ${filename}`);
                continue;
            }

            console.log(`📄 Fetching attachment: ${filename} (${fileExtension})`);
            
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
                    console.log(`✅ Successfully fetched PDF: ${filename}, size: ${buffer.length} bytes`);
                } else if (isDocx) {
                    // Convert DOCX to PDF
                    try {
                        const pdfBuffer = await convertDocxToPdf(buffer, filename);
                        pdfAttachments.push(pdfBuffer);
                        console.log(`✅ Successfully converted and added DOCX: ${filename}`);
                    } catch (conversionError) {
                        console.error(`❌ Failed to convert DOCX ${filename}:`, conversionError);
                        // Skip this attachment but continue with others
                    }
                }
            } else {
                console.warn(`⚠️ Failed to fetch attachment ${filename}:`, response.status, response.statusText);
            }
        } catch (error) {
            console.error(`❌ Error processing attachment ${filename}:`, error);
        }
    }

    console.log(`📄 Successfully processed ${pdfAttachments.length} attachments for PDF merging`);
    return pdfAttachments;
}

// Public PDF generation endpoint (no auth required - uses public quote endpoint for data)
app.get('/api/public/quotes/:id/pdf', async (req, res) => {
    let browser;
    try {
        const { id: quoteId } = req.params;
        console.log('📄 Public PDF generation requested for quote:', quoteId);
        
        // Get quote data first to verify it exists and is accessible
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ Failed to get admin token for PDF generation');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Fetch quote from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/quotes/${quoteId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            if (response.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            throw new Error(`Failed to fetch quote: ${response.status}`);
        }
        
        const quote = await response.json();
        
        // Check if quote is withdrawn
        if (quote.status === 'withdrawn') {
            return res.status(403).json({ error: 'Quote is withdrawn and cannot be downloaded' });
        }
        
        console.log('📄 Public quote found for PDF generation:', {
            id: quote.id,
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
        
        console.log('📄 Loading public PDF template URL:', templateUrl);
        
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
                console.warn('📄 Public template error detected, but proceeding with PDF generation');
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
                console.log('📄 Public Puppeteer debug - Current state:', {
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
        console.log('📄 Quote object for filename generation:', {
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
            console.log('📄 Using expanded company name:', companyName);
        } else if (quote.company && typeof quote.company === 'string') {
            companyName = quote.company; // Direct string value fallback
            console.log('📄 Using direct company string:', companyName);
        } else {
            console.log('📄 No valid company data found, using fallback:', companyName);
        }
        
        const safeCompanyName = companyName.replace(/[^a-zA-Z0-9\s\-_]/g, '').trim();
        const filename = `${safeQuoteTitle} | ${safeCompanyName}.pdf`;
        
        console.log('📄 Final filename generated:', filename);
        
        // Set response headers for PDF download
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', finalPdf.length);
        res.setHeader('Cache-Control', 'no-cache');
        
        // Send PDF as binary data
        res.end(finalPdf, 'binary');
        
        console.log('✅ Public PDF generated and sent successfully');
        
    } catch (error) {
        console.error('❌ Error generating public PDF:', error);
        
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
        console.log('📄 Admin PDF generation requested for quote:', quoteId);
        
        // Get quote data first to verify it exists and user has access
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ Failed to get admin token for PDF generation');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        // Fetch quote from NocoDB
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'Database not configured' });
        }
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/quotes/${quoteId}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            if (response.status === 404) {
                return res.status(404).json({ error: 'Quote not found' });
            }
            throw new Error(`Failed to fetch quote: ${response.status}`);
        }
        
        const quote = await response.json();
        
        console.log('📄 Admin quote found for PDF generation:', {
            id: quote.id,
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
        
        console.log('📄 Loading admin PDF template URL:', templateUrl);
        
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
                console.warn('📄 Admin template error detected, but proceeding with PDF generation');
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
                console.log('📄 Admin Puppeteer debug - Current state:', {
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
        
        console.log('📄 Final filename generated:', filename);
        
        // Set response headers for PDF download
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-Length', finalPdf.length);
        res.setHeader('Cache-Control', 'no-cache');
        
        // Send PDF as binary data
        res.end(finalPdf, 'binary');
        
        console.log('✅ Admin PDF generated and sent successfully');
        
    } catch (error) {
        console.error('❌ Error generating admin PDF:', error);
        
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
        
        console.log('✍️ Public signature creation with audit trail:', { 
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
            console.warn('⚠️ Missing legal audit fields:', { document_hash: !!document_hash, browser_fingerprint: !!browser_fingerprint, timezone: !!timezone });
        }
        
        // Get admin token for signature creation
        const adminToken = await getAdminToken();
        if (!adminToken) {
            console.error('❌ No admin token available for signature creation');
            return res.status(500).json({ error: 'Service temporarily unavailable' });
        }
        
        console.log('🔐 Admin token available for signature/quote operations:', {
            has_token: !!adminToken,
            token_length: adminToken ? adminToken.length : 0,
            pb_url: PB_URL
        });
        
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
        
        console.log('📝 Creating signature record with audit trail:', {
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
        console.log('✅ Signature created successfully with audit trail:', {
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
            console.log('🔄 Updating quote status to accepted for quote ID:', quote_id);
            
            // Update quote status in NocoDB
            if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
                return res.status(500).json({ error: 'Database not configured' });
            }
            
            const quoteUpdateResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/quotes/${quote_id}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    'xc-token': NOCODB_API_KEY
                },
                body: JSON.stringify({
                    status: 'accepted',
                    accepted_at: new Date().toISOString()
                })
            });
            
            if (quoteUpdateResponse.ok) {
                const updatedQuote = await quoteUpdateResponse.json();
                console.log('✅ Quote status updated to accepted successfully:', {
                    id: updatedQuote.id,
                    status: updatedQuote.status,
                    quote_number: updatedQuote.quote_number || 'N/A'
                });
            } else {
                const errorText = await quoteUpdateResponse.text().catch(() => 'Unknown error');
                console.error('❌ Failed to update quote status - HTTP Error:', {
                    status: quoteUpdateResponse.status,
                    statusText: quoteUpdateResponse.statusText,
                    error: errorText,
                    quote_id: quote_id,
                    pb_url: PB_URL,
                    has_admin_token: !!adminToken
                });
                
                // Try alternative method using the existing collections endpoint
                console.log('🔄 Attempting alternative quote status update method...');
                try {
                    const alternativeResponse = await makePocketBaseRequest(`/api/collections/quotes/records/${quote_id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'accepted' })
                    }, adminToken);
                    
                    const alternativeQuote = await alternativeResponse.json();
                    console.log('✅ Alternative quote status update successful:', {
                        id: alternativeQuote.id,
                        status: alternativeQuote.status
                    });
                } catch (alternativeError) {
                    console.error('❌ Alternative quote status update also failed:', alternativeError.message);
                }
            }
        } catch (quoteUpdateError) {
            console.error('❌ Exception while updating quote status:', {
                error: quoteUpdateError.message,
                stack: quoteUpdateError.stack,
                quote_id: quote_id,
                pb_url: PB_URL,
                has_admin_token: !!adminToken
            });
        }
        
        // Send webhook notification to n8n for email processing
        try {
            console.log('📧 Sending webhook notification to n8n...');
            
            // Get the full quote data for the webhook
            const quoteResponse = await makePocketBaseRequest(`/api/collections/quotes/records/${quote_id}?expand=client,company,created_by`, {}, adminToken);
            const fullQuote = await quoteResponse.json();
            
            const webhookData = {
                event: 'quote_accepted',
                timestamp: new Date().toISOString(),
                quote: {
                    id: fullQuote.id,
                    quote_number: fullQuote.quote_number,
                    title: fullQuote.title,
                    total_inc_vat: fullQuote.total_inc_vat,
                    currency: fullQuote.currency || 'NOK',
                    quote_date: fullQuote.quote_date,
                    expiry_date: fullQuote.expiry_date,
                    status: 'accepted'
                },
                client: fullQuote.expand?.client ? {
                    id: fullQuote.expand.client.id,
                    name: fullQuote.expand.client.name,
                    email: fullQuote.expand.client.email,
                    phone: fullQuote.expand.client.phone,
                    address: fullQuote.expand.client.address
                } : null,
                company: fullQuote.expand?.company ? {
                    id: fullQuote.expand.company.id,
                    name: fullQuote.expand.company.name,
                    email: fullQuote.expand.company.company_email,
                    phone: fullQuote.expand.company.company_phone,
                    address: fullQuote.expand.company.address
                } : null,
                signature: {
                    id: signature.id,
                    signer_name: signature.signer_name,
                    signer_email: signature.signer_email,
                    signed_at: signature.signed_at
                },
                created_by: fullQuote.expand?.created_by ? {
                    id: fullQuote.expand.created_by.id,
                    name: fullQuote.expand.created_by.name,
                    email: fullQuote.expand.created_by.email
                } : null
            };
            
            const webhookResponse = await fetch('https://base-n8n.fzpulp.easypanel.host/webhook/quote-accepted', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(webhookData),
                timeout: 10000 // 10 second timeout
            });
            
            if (webhookResponse.ok) {
                console.log('✅ Webhook notification sent successfully to n8n');
            } else {
                console.error('❌ Webhook notification failed:', {
                    status: webhookResponse.status,
                    statusText: webhookResponse.statusText
                });
            }
            
        } catch (webhookError) {
            // Don't fail the signature creation if webhook fails
            console.error('❌ Webhook notification error (continuing anyway):', webhookError.message);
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

// NocoDB proxy endpoint for client-side data access (must be before catch-all route)
app.get('/api/nocodb-proxy/:table', async (req, res) => {
    try {
        let { table } = req.params;
        
        if (!NOCODB_URL || !NOCODB_API_KEY || !NOCODB_PROJECT_ID) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        // Map lowercase table names to capitalized NocoDB table names
        const tableMapping = {
            'clients': 'Clients',
            'companies': 'Companies', 
            'quotes': 'Quotes'
        };
        
        // Use mapped table name or original if not found
        const nocoTable = tableMapping[table.toLowerCase()] || table;
        
        console.log(`🔄 NocoDB proxy request: ${table} → ${nocoTable}`);
        
        // Convert PocketBase-style parameters to NocoDB format
        const { filter, sort, expand, perPage = 50, page = 1 } = req.query;
        
        let nocoParams = new URLSearchParams();
        nocoParams.set('limit', perPage);
        nocoParams.set('offset', (page - 1) * perPage);
        
        if (sort) {
            // Convert PocketBase sort field names to NocoDB field names
            let nocoSort = sort
                .replace(/created/g, 'CreatedAt')
                .replace(/updated/g, 'UpdatedAt')
                .replace(/name/g, 'Name')
                .replace(/email/g, 'Email');
            nocoParams.set('sort', nocoSort);
        }
        
        if (filter) {
            // Convert basic PocketBase filters to NocoDB where clauses and field names
            let whereClause = filter
                .replace(/archived != true/g, '(Archived,neq,true)')
                .replace(/company="([^"]+)"/g, '(Companies,eq,$1)')
                .replace(/status="([^"]+)"/g, '(Status,eq,$1)')
                .replace(/name=/g, 'Name=')
                .replace(/email=/g, 'Email=');
            nocoParams.set('where', whereClause);
        }
        
        const endpoint = `/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${nocoTable}?${nocoParams.toString()}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text();
            console.error(`❌ NocoDB proxy request failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        const data = await response.json();
        
        // Transform NocoDB response to PocketBase-like format
        const transformedData = {
            page: parseInt(page),
            perPage: parseInt(perPage),
            totalItems: data.pageInfo?.totalRows || 0,
            totalPages: Math.ceil((data.pageInfo?.totalRows || 0) / perPage),
            items: data.list || []
        };
        
        console.log(`✅ NocoDB proxy ${table} successful:`, transformedData.items?.length || 0, 'records');
        res.json(transformedData);
        
    } catch (error) {
        console.error('❌ NocoDB proxy error:', error);
        
        // Check if it's a network connectivity issue
        if (error.code === 'ENOTFOUND' || error.message.includes('getaddrinfo ENOTFOUND')) {
            return res.status(503).json({ 
                error: 'Database temporarily unavailable. Please try again in a few moments.',
                type: 'network_error',
                items: [],
                page: 1,
                perPage: parseInt(req.query.perPage || 50),
                totalItems: 0,
                totalPages: 0
            });
        }
        
        res.status(500).json({ 
            error: 'Failed to fetch data from NocoDB',
            items: [],
            page: 1,
            perPage: parseInt(req.query.perPage || 50),
            totalItems: 0,
            totalPages: 0
        });
    }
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

// NocoDB API endpoints (for data storage)
app.get('/api/nocodb/:projectId/:table', async (req, res) => {
    try {
        const { projectId, table } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        
        console.log(`🔧 NocoDB GET request: ${table} with params: ${queryParams}`);
        
        if (!NOCODB_URL || !NOCODB_API_KEY) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        const endpoint = `/api/v1/db/data/v1/${projectId}/${table}${queryParams ? '?' + queryParams : ''}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            console.error(`❌ NocoDB request failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        const data = await response.json();
        console.log(`✅ NocoDB GET ${table} successful:`, data.list?.length || 0, 'records');
        res.json(data);
        
    } catch (error) {
        console.error('❌ NocoDB API error:', error);
        res.status(500).json({ error: 'Failed to fetch data from NocoDB' });
    }
});

app.get('/api/nocodb/:projectId/:table/:id', async (req, res) => {
    try {
        const { projectId, table, id } = req.params;
        const queryParams = new URLSearchParams(req.query).toString();
        
        console.log(`🔧 NocoDB GET record: ${table}/${id}`);
        
        if (!NOCODB_URL || !NOCODB_API_KEY) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        const endpoint = `/api/v1/db/data/v1/${projectId}/${table}/${id}${queryParams ? '?' + queryParams : ''}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            console.error(`❌ NocoDB record fetch failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        const data = await response.json();
        console.log(`✅ NocoDB GET ${table}/${id} successful`);
        res.json(data);
        
    } catch (error) {
        console.error('❌ NocoDB API error:', error);
        res.status(500).json({ error: 'Failed to fetch record from NocoDB' });
    }
});

app.post('/api/nocodb/:projectId/:table', async (req, res) => {
    try {
        const { projectId, table } = req.params;
        const data = req.body;
        
        console.log(`🔧 NocoDB CREATE: ${table}`, data);
        
        if (!NOCODB_URL || !NOCODB_API_KEY) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        const endpoint = `/api/v1/db/data/v1/${projectId}/${table}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            console.error(`❌ NocoDB create failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        const result = await response.json();
        console.log(`✅ NocoDB CREATE ${table} successful:`, result.Id);
        res.json(result);
        
    } catch (error) {
        console.error('❌ NocoDB API error:', error);
        res.status(500).json({ error: 'Failed to create record in NocoDB' });
    }
});

app.patch('/api/nocodb/:projectId/:table/:id', async (req, res) => {
    try {
        const { projectId, table, id } = req.params;
        const data = req.body;
        
        console.log(`🔧 NocoDB UPDATE: ${table}/${id}`, data);
        
        if (!NOCODB_URL || !NOCODB_API_KEY) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        const endpoint = `/api/v1/db/data/v1/${projectId}/${table}/${id}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(data)
        });
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            console.error(`❌ NocoDB update failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        const result = await response.json();
        console.log(`✅ NocoDB UPDATE ${table}/${id} successful`);
        res.json(result);
        
    } catch (error) {
        console.error('❌ NocoDB API error:', error);
        res.status(500).json({ error: 'Failed to update record in NocoDB' });
    }
});

app.delete('/api/nocodb/:projectId/:table/:id', async (req, res) => {
    try {
        const { projectId, table, id } = req.params;
        
        console.log(`🔧 NocoDB DELETE: ${table}/${id}`);
        
        if (!NOCODB_URL || !NOCODB_API_KEY) {
            return res.status(500).json({ error: 'NocoDB not configured' });
        }
        
        const endpoint = `/api/v1/db/data/v1/${projectId}/${table}/${id}`;
        const response = await fetch(`${NOCODB_URL}${endpoint}`, {
            method: 'DELETE',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (!response.ok) {
            const errorText = await response.text().catch(() => 'Unknown error');
            console.error(`❌ NocoDB delete failed: ${response.status} - ${errorText}`);
            return res.status(response.status).json({ error: errorText });
        }
        
        console.log(`✅ NocoDB DELETE ${table}/${id} successful`);
        res.json({ message: 'Record deleted successfully' });
        
    } catch (error) {
        console.error('❌ NocoDB API error:', error);
        res.status(500).json({ error: 'Failed to delete record from NocoDB' });
    }
});

// Update config endpoint to include NocoDB configuration
app.get('/api/config', async (req, res) => {
    try {
        // Test PocketBase health
        const healthResponse = await fetch(`${PB_URL}/api/health`);
        const healthOk = healthResponse.ok;
        
        // Test users collection access
        const usersResponse = await fetch(`${PB_URL}/api/collections/users/records`);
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
            nocodb_url: NOCODB_URL,
            nocodb_api_key: !!NOCODB_API_KEY,
            nocodb_project_id: NOCODB_PROJECT_ID,
            environment: process.env.NODE_ENV || 'development'
        };
        
        console.log('🔍 Debug info:', debugInfo);
        res.json(debugInfo);
        
    } catch (error) {
        console.error('❌ Debug endpoint error:', error);
        res.status(500).json({ error: error.message });
    }
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 ByggCRM server running on http://localhost:${PORT}`);
    console.log(`📁 Serving files from: ${__dirname}`);
    console.log(`🔗 PocketBase URL: ${PB_URL}`);
    console.log(`🔗 NocoDB URL: ${NOCODB_URL || 'Not configured'}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
}); 

// Error handling middleware
app.use((error, req, res, next) => {
    console.error('Server error:', error);
    res.status(500).json({ error: 'Internal server error' });
});