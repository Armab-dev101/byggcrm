// Vercel serverless function for ByggCRM Express app
const express = require('express');
const cors = require('cors');
const session = require('express-session');
const cookieParser = require('cookie-parser');

// Import the main server logic
// We'll inline the essential parts here for Vercel compatibility
const app = express();

// Configure Express to trust proxies for correct IP detection
app.set('trust proxy', true);

// Middleware
app.use(cors({
    origin: true,
    credentials: true
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Session configuration for Vercel
app.use(session({
    secret: process.env.SESSION_SECRET || 'byggcrm-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Basic health check endpoint
app.get('/', (req, res) => {
    res.json({ 
        message: 'ByggCRM API is running',
        status: 'ok',
        timestamp: new Date().toISOString()
    });
});

// API health check
app.get('/api/health', (req, res) => {
    res.json({ 
        status: 'healthy',
        timestamp: new Date().toISOString()
    });
});

// For now, let's add a simple endpoint to test
app.get('/api/test', (req, res) => {
    res.json({ 
        message: 'API is working!',
        environment: process.env.NODE_ENV,
        timestamp: new Date().toISOString()
    });
});

// Export for Vercel
module.exports = app;
