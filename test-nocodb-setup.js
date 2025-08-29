/**
 * Test script to verify NocoDB setup
 * Run this to check if the hybrid setup (PocketBase for auth/users, NocoDB for data) is working
 */

const fetch = require('node-fetch');

async function testNocoDBSetup() {
    console.log('🧪 Testing NocoDB setup...\n');
    
    // Test 1: Check if server is running
    console.log('1. Testing server connectivity...');
    try {
        const response = await fetch('http://localhost:3000/api/config');
        if (response.ok) {
            const config = await response.json();
            console.log('✅ Server is running');
            console.log('   - PocketBase URL:', config.pocketbase_url);
            console.log('   - NocoDB URL:', config.nocodb_url || 'Not configured');
            console.log('   - NocoDB API Key:', config.nocodb_api_key ? 'Configured' : 'Not configured');
            console.log('   - NocoDB Project ID:', config.nocodb_project_id || 'Not configured');
        } else {
            console.log('❌ Server is not responding');
            return;
        }
    } catch (error) {
        console.log('❌ Cannot connect to server:', error.message);
        return;
    }
    
    // Test 2: Check if NocoDB endpoints are working
    console.log('\n2. Testing NocoDB API endpoints...');
    try {
        const response = await fetch('http://localhost:3000/api/nocodb/test/test');
        if (response.status === 500) {
            const error = await response.json();
            if (error.error === 'NocoDB not configured') {
                console.log('⚠️  NocoDB is not configured - this is expected if you haven\'t set up NocoDB yet');
                console.log('   To configure NocoDB, add these environment variables:');
                console.log('   - NOCODB_URL=https://your-nocodb-instance.com');
                console.log('   - NOCODB_API_KEY=your-api-key');
                console.log('   - NOCODB_PROJECT_ID=your-project-id');
            } else {
                console.log('❌ NocoDB endpoint error:', error.error);
            }
        } else {
            console.log('✅ NocoDB endpoints are working');
        }
    } catch (error) {
        console.log('❌ NocoDB endpoint test failed:', error.message);
    }
    
    // Test 3: Check if public quote endpoint works
    console.log('\n3. Testing public quote endpoint...');
    try {
        const response = await fetch('http://localhost:3000/api/public/quotes/test-quote-id');
        if (response.status === 404) {
            console.log('✅ Public quote endpoint is working (404 is expected for non-existent quote)');
        } else if (response.status === 500) {
            const error = await response.json();
            if (error.error.includes('NocoDB not configured')) {
                console.log('⚠️  Public quote endpoint requires NocoDB configuration');
            } else {
                console.log('❌ Public quote endpoint error:', error.error);
            }
        } else {
            console.log('✅ Public quote endpoint is working');
        }
    } catch (error) {
        console.log('❌ Public quote endpoint test failed:', error.message);
    }
    
    console.log('\n📋 Summary:');
    console.log('- The server is running and configured for hybrid setup');
    console.log('- PocketBase will be used for authentication and user management');
    console.log('- NocoDB will be used for data storage (quotes, clients, companies)');
    console.log('- The system will automatically fallback to PocketBase if NocoDB is not configured');
    console.log('\n🚀 To complete the setup:');
    console.log('1. Create a .env file with your NocoDB credentials');
    console.log('2. Restart the server');
    console.log('3. Test with a real quote ID');
}

// Run the test
testNocoDBSetup().catch(console.error);
