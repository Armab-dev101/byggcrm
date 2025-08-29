// Test field mapping by creating a minimal record
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function testFieldMapping() {
    console.log('🧪 Testing field mapping...\n');
    
    // Try to create a minimal client record to see what fields are accepted
    console.log('1. Testing Clients table fields...');
    try {
        const clientData = {
            name: 'Test Client',
            email: 'test@example.com'
        };
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(clientData)
        });
        
        if (response.ok) {
            const result = await response.json();
            console.log('✅ Client created successfully:');
            console.log('   Available fields:', Object.keys(result));
            console.log('   Sample record:', result);
            
            // Now fetch it back to see all fields
            const fetchResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients/${result.Id}`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            });
            
            if (fetchResponse.ok) {
                const fetchedRecord = await fetchResponse.json();
                console.log('   Full record structure:', Object.keys(fetchedRecord));
            }
            
        } else {
            const error = await response.text();
            console.log('❌ Client creation failed:', response.status, error);
        }
        
    } catch (error) {
        console.error('❌ Error testing client fields:', error.message);
    }
    
    console.log('\n2. Testing Companies table fields...');
    try {
        const companyData = {
            name: 'Test Company'
        };
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(companyData)
        });
        
        if (response.ok) {
            const result = await response.json();
            console.log('✅ Company created successfully:');
            console.log('   Available fields:', Object.keys(result));
        } else {
            const error = await response.text();
            console.log('❌ Company creation failed:', response.status, error);
        }
        
    } catch (error) {
        console.error('❌ Error testing company fields:', error.message);
    }
}

testFieldMapping().catch(console.error);
