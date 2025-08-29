// Debug client creation issue
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function debugClientCreation() {
    console.log('🔧 Debugging Client Creation Issue...\n');
    
    // Step 1: Check what tables exist
    console.log('1. Checking existing tables...');
    try {
        const tablesResponse = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}/tables`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        if (tablesResponse.ok) {
            const tables = await tablesResponse.json();
            console.log(`   ✅ Found ${tables.list?.length || 0} tables:`);
            
            let hasClientsTable = false;
            for (const table of tables.list || []) {
                console.log(`     - ${table.title} (ID: ${table.id})`);
                if (table.title.toLowerCase().includes('client')) {
                    hasClientsTable = true;
                }
            }
            
            if (!hasClientsTable) {
                console.log('\n   ❌ NO CLIENTS TABLE FOUND!');
                console.log('   📋 You need to create a "clients" table in NocoDB first');
                return false;
            }
        }
    } catch (error) {
        console.log(`   ❌ Error checking tables: ${error.message}`);
        return false;
    }
    
    // Step 2: Test server client endpoint
    console.log('\n2. Testing server client endpoints...');
    try {
        // Test GET clients
        const getResponse = await fetch('http://localhost:3000/api/nocodb-proxy/clients');
        console.log(`   GET /api/nocodb-proxy/clients: ${getResponse.status}`);
        
        if (!getResponse.ok) {
            const errorText = await getResponse.text();
            console.log(`   ❌ Error: ${errorText}`);
        }
        
        // Test POST client (with sample data)
        const sampleClient = {
            name: 'Test Client',
            email: 'test@example.com',
            phone: '123-456-7890'
        };
        
        const postResponse = await fetch('http://localhost:3000/api/nocodb-proxy/clients', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sampleClient)
        });
        
        console.log(`   POST /api/nocodb-proxy/clients: ${postResponse.status}`);
        
        if (!postResponse.ok) {
            const errorText = await postResponse.text();
            console.log(`   ❌ POST Error: ${errorText}`);
        } else {
            console.log(`   ✅ Client creation endpoint works!`);
        }
        
    } catch (error) {
        console.log(`   ❌ Server endpoint error: ${error.message}`);
    }
    
    // Step 3: Check browser console for errors
    console.log('\n3. Next steps to debug:');
    console.log('   📱 Open browser developer tools (F12)');
    console.log('   🔍 Go to Console tab');
    console.log('   ➕ Try adding a client');
    console.log('   📋 Check for JavaScript errors');
    console.log('   🌐 Check Network tab for failed requests');
    
    return true;
}

debugClientCreation();
