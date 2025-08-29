// Test script to verify NocoDB connection with real credentials
require('dotenv').config();

const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p4xedgq8uvyo2l2';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function testNocoDBConnection() {
    console.log('🔧 Testing NocoDB connection with real credentials...');
    console.log(`📍 URL: ${NOCODB_URL}`);
    console.log(`📍 Project ID: ${NOCODB_PROJECT_ID}`);
    console.log(`📍 API Key: ${NOCODB_API_KEY.substring(0, 8)}...`);
    
    try {
        // Test basic connection - try different endpoint formats
        console.log('\n1. Testing NocoDB API access...');
        
        // Try different authentication methods
        console.log('\n   Testing different auth methods...');
        
        // Method 1: xc-token header (correct for NocoDB Cloud)
        const tokenResponse = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        console.log(`   xc-token method: ${tokenResponse.status}`);
        
        if (tokenResponse.ok) {
            const projects = await tokenResponse.json();
            console.log('   ✅ API connection successful with xc-token');
            console.log(`   📊 Found ${projects.list?.length || 0} projects`);
        } else {
            const errorText = await tokenResponse.text();
            console.log(`   ❌ xc-token failed: ${errorText}`);
        }
        
        // Use the successful method for further tests
        const workspaceResponse = tokenResponse;
        
        console.log(`   Workspace Status: ${workspaceResponse.status}`);
        if (workspaceResponse.ok) {
            const projects = await workspaceResponse.json();
            console.log('   ✅ API connection successful');
            console.log(`   📊 Found ${projects.list?.length || 0} projects`);
        } else {
            console.log(`   ❌ Workspace access failed: ${await workspaceResponse.text()}`);
        }
        
        // Test project-specific endpoint
        const response = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-auth': NOCODB_API_KEY
            }
        });
        
        console.log(`   Status: ${response.status}`);
        if (response.ok) {
            console.log('   ✅ Basic connection successful');
        } else {
            const errorText = await response.text();
            console.log(`   ❌ Connection failed: ${errorText}`);
            return;
        }
        
        // Get project tables first
        console.log('\n2. Getting project tables...');
        const tablesResponse = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}/tables`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            }
        });
        
        if (tablesResponse.ok) {
            const tablesData = await tablesResponse.json();
            console.log(`   ✅ Found ${tablesData.list?.length || 0} tables`);
            
            // Test data access for each table
            console.log('\n3. Testing table data access...');
            for (const table of tablesData.list || []) {
                try {
                    const dataResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${table.id}?limit=1`, {
                        method: 'GET',
                        headers: {
                            'Content-Type': 'application/json',
                            'xc-token': NOCODB_API_KEY
                        }
                    });
                    
                    if (dataResponse.ok) {
                        const data = await dataResponse.json();
                        console.log(`   ✅ ${table.title}: ${data.list?.length || 0} records (table_id: ${table.id})`);
                    } else {
                        console.log(`   ❌ ${table.title}: ${dataResponse.status}`);
                    }
                } catch (error) {
                    console.log(`   ❌ ${table.title} error: ${error.message}`);
                }
            }
        } else {
            console.log(`   ❌ Tables access failed: ${await tablesResponse.text()}`);
        }
        
        // Test server endpoints
        console.log('\n3. Testing server endpoints...');
        console.log('   Start your server with: node server.js');
        console.log('   Then test: http://localhost:3000/api/config');
        console.log('   And test: http://localhost:3000/api/nocodb-proxy/quotes');
        
        console.log('\n🎉 NocoDB connection test completed!');
        
    } catch (error) {
        console.error('❌ Connection test failed:', error.message);
    }
}

// Run the test
testNocoDBConnection();
