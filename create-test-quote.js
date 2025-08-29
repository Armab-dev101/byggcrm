// Create a test quote in NocoDB to fix quote-view issues
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function createTestQuote() {
    console.log('📄 Creating test quote in NocoDB...\n');
    
    try {
        // First get the client ID from existing client
        const clientsResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Clients?limit=1`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        let clientId = 1; // Default
        if (clientsResponse.ok) {
            const clientsData = await clientsResponse.json();
            if (clientsData.list && clientsData.list.length > 0) {
                clientId = clientsData.list[0].Id;
                console.log('✅ Found existing client:', clientsData.list[0].Name || 'Unnamed', 'ID:', clientId);
            }
        }
        
        // Create test quote with minimal required fields
        const quoteData = {
            'Quote Number': 'Q0001',
            Title: 'Test Quote',
            Status: 'draft',
            'Quote Date': new Date().toISOString().split('T')[0],
            'Expiry Date': new Date(Date.now() + 30*24*60*60*1000).toISOString().split('T')[0], // 30 days from now
            'Project Description': 'Test project description',
            'Terms Conditions': 'Standard terms and conditions',
            'Total Ex VAT': 10000,
            'VAT Amount': 2500,
            'Total Inc VAT': 12500,
            Clients: clientId,
            Companies: 1,
            Archived: false
        };
        
        console.log('📝 Creating quote with data:', quoteData);
        
        const response = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Quotes`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'xc-token': NOCODB_API_KEY
            },
            body: JSON.stringify(quoteData)
        });
        
        if (response.ok) {
            const result = await response.json();
            console.log('✅ Test quote created successfully:');
            console.log('   Quote Number:', result['Quote Number']);
            console.log('   ID:', result.Id);
            console.log('   Title:', result.Title);
            return result;
        } else {
            const error = await response.text();
            console.error('❌ Quote creation failed:', response.status, error);
        }
        
    } catch (error) {
        console.error('❌ Error creating quote:', error.message);
    }
}

createTestQuote().catch(console.error);
