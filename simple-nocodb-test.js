// Simple NocoDB API test
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = process.env.NOCODB_PROJECT_ID || 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function simpleTest() {
    console.log(' Simple NocoDB API test...');
    
    // First, let's see what tables exist in your business database
    console.log(`\nChecking tables in project: ${NOCODB_PROJECT_ID}`);
    
    try {
        const response = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}/tables`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        if (response.ok) {
            const data = await response.json();
            console.log(`✅ Found ${data.list?.length || 0} tables:`);
            if (data.list) {
                data.list.forEach(table => {
                    console.log(`  - ${table.title} (id: ${table.id})`);
                });
            }
        } else {
            const error = await response.text();
            console.log(`❌ Error getting tables: ${error}`);
        }
    } catch (error) {
        console.log(`❌ Exception getting tables: ${error.message}`);
    }
    
    // Test different endpoints that might work
    const endpoints = [
        '/api/v1/auth/user/me'
    ];
    
    for (const endpoint of endpoints) {
        try {
            console.log(`\nTesting: ${endpoint}`);
            
            const response = await fetch(`${NOCODB_URL}${endpoint}`, {
                method: 'GET',
                headers: {
                    'Content-Type': 'application/json',
                    'xc-token': NOCODB_API_KEY
                }
            });
            
            console.log(`  Status: ${response.status}`);
            
            if (response.ok) {
                const data = await response.json();
                console.log(`  Success: ${JSON.stringify(data).substring(0, 100)}...`);
                
                // If this is the tables endpoint, show table info
                if (endpoint.includes('tables') && data.list) {
                    console.log(`  Tables found:`);
                    data.list.forEach(table => {
                        console.log(`    - ${table.title} (id: ${table.id})`);
                    });
                }
                break; // Stop on first success
            } else {
                const errorText = await response.text();
                console.log(`  Error: ${errorText.substring(0, 100)}`);
            }
        } catch (error) {
            console.log(`  Exception: ${error.message}`);
        }
    }
    
    // Test specific table access with correct capitalized names
    console.log('\nTesting table access...');
    const tables = ['Companies', 'Clients', 'Quotes'];

    for (const table of tables) {
        try {
            console.log(`\nTesting: /api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${table}`);
            const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/${table}?limit=1`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            });
            
            console.log(`  Status: ${response.status}`);
            if (response.ok) {
                const data = await response.json();
                console.log(`  Success: Table '${table}' exists with ${data.pageInfo?.totalRows || 0} records`);
                console.log(`  Sample structure:`, Object.keys(data.list?.[0] || {}));
            } else {
                const error = await response.text();
                console.log(`  Error: ${error}`);
            }
        } catch (error) {
            console.log(`  Exception: ${error.message}`);
        }
    }
}

simpleTest();
