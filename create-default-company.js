// Create a default company in NocoDB for client creation
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function createDefaultCompany() {
    console.log('🏢 Creating default company in NocoDB...\n');
    
    try {
        // First check if any companies exist
        const checkResponse = await fetch(`${NOCODB_URL}/api/v1/db/data/v1/${NOCODB_PROJECT_ID}/Companies?limit=1`, {
            headers: { 'xc-token': NOCODB_API_KEY }
        });
        
        if (checkResponse.ok) {
            const existingData = await checkResponse.json();
            if (existingData.list && existingData.list.length > 0) {
                console.log('✅ Company already exists:', existingData.list[0].Name || 'Unnamed Company');
                console.log('   Company ID:', existingData.list[0].Id);
                return existingData.list[0];
            }
        }
        
        // Create default company
        const companyData = {
            Name: 'ByggVekst AS',
            'Org Number': '123456789',
            Address: 'Norway',
            Phone: '+47 12345678',
            Email: 'post@byggvekst.no',
            Archived: false
        };
        
        console.log('📝 Creating company with data:', companyData);
        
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
            console.log('✅ Default company created successfully:');
            console.log('   Name:', result.Name);
            console.log('   ID:', result.Id);
            return result;
        } else {
            const error = await response.text();
            console.error('❌ Company creation failed:', response.status, error);
        }
        
    } catch (error) {
        console.error('❌ Error creating company:', error.message);
    }
}

createDefaultCompany().catch(console.error);
