// Check Quotes table schema to understand field structure
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function checkQuotesSchema() {
    console.log('🔍 Testing Quotes table with minimal data...\n');
    
    try {
        // Try creating with just basic fields first
        const minimalQuote = {
            Title: 'Test Quote'
        };
        
        console.log('📝 Trying minimal quote:', minimalQuote);
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(minimalQuote)
        });
        
        if (response.ok) {
            const result = await response.json();
            console.log('✅ Minimal quote created successfully:');
            console.log('   Available fields:', Object.keys(result));
            console.log('   Sample record:', result);
            
            // Now fetch it back to see full structure
            const fetchResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes/${result.Id}`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            });
            
            if (fetchResponse.ok) {
                const fetchedRecord = await fetchResponse.json();
                console.log('   Full record structure:', Object.keys(fetchedRecord));
            }
            
        } else {
            const error = await response.text();
            console.error('❌ Minimal quote creation failed:', response.status, error);
        }
        
    } catch (error) {
        console.error('❌ Error testing quotes schema:', error.message);
    }
}

checkQuotesSchema().catch(console.error);
