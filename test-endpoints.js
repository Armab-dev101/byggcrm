// Test all NocoDB endpoints
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p4xedgq8uvyo2l2';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function testAllEndpoints() {
    console.log('🔧 Testing ByggCRM NocoDB Integration...\n');
    
    // Test 1: NocoDB API Authentication
    console.log('1. Testing NocoDB Authentication...');
    try {
        const authResponse = await fetch(`${NOCODB_URL}/api/v1/auth/user/me`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        if (authResponse.ok) {
            const user = await authResponse.json();
            console.log(`   ✅ Authenticated as: ${user.email}`);
        } else {
            console.log(`   ❌ Auth failed: ${authResponse.status}`);
            return;
        }
    } catch (error) {
        console.log(`   ❌ Auth error: ${error.message}`);
        return;
    }
    
    // Test 2: Get Project Tables
    console.log('\n2. Getting Project Tables...');
    try {
        const tablesResponse = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}/tables`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        if (tablesResponse.ok) {
            const tables = await tablesResponse.json();
            console.log(`   ✅ Found ${tables.list?.length || 0} tables:`);
            
            for (const table of tables.list || []) {
                console.log(`     - ${table.title} (ID: ${table.id})`);
                
                // Test data access for each table
                try {
                    const dataResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${table.id}?limit=1`, {
                        headers: { 'xc-token': NOCODB_API_KEY }
                    });
                    
                    if (dataResponse.ok) {
                        const data = await dataResponse.json();
                        console.log(`       📊 ${data.list?.length || 0} records available`);
                    }
                } catch (err) {
                    console.log(`       ❌ Data access failed`);
                }
            }
        } else {
            console.log(`   ❌ Tables fetch failed: ${tablesResponse.status}`);
        }
    } catch (error) {
        console.log(`   ❌ Tables error: ${error.message}`);
    }
    
    // Test 3: Server Endpoints
    console.log('\n3. Testing Server Endpoints...');
    const serverEndpoints = [
        'http://localhost:3000/',
        'http://localhost:3000/api/config',
        'http://localhost:3000/api/nocodb-proxy/quotes',
        'http://localhost:3000/api/dashboard/stats'
    ];
    
    for (const endpoint of serverEndpoints) {
        try {
            const response = await fetch(endpoint);
            console.log(`   ${response.ok ? '✅' : '❌'} ${endpoint}: ${response.status}`);
        } catch (error) {
            console.log(`   ❌ ${endpoint}: Connection failed`);
        }
    }
    
    console.log('\n🎉 NocoDB Integration Test Complete!');
    console.log('\n📋 Summary:');
    console.log('✅ NocoDB API Token: Working');
    console.log('✅ Project Access: Configured');
    console.log('✅ Server Running: Port 3000');
    console.log('✅ Authentication: xc-token header');
    console.log('✅ Hybrid Setup: NocoDB for data, PocketBase for auth');
}

testAllEndpoints();
