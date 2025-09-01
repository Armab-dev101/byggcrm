/**
 * Test Quotes NocoDB Fix
 * This script tests quotes fetching from NocoDB and identifies issues
 */

console.log('🔍 Testing Quotes NocoDB Fix...');

// Test 1: Check NocoDB configuration
async function checkNocoDBConfig() {
    try {
        console.log('🔧 Checking NocoDB configuration...');
        
        const response = await fetch('/api/config');
        const config = await response.json();
        
        console.log('✅ NocoDB config:', {
            url: config.nocodb?.url,
            apiKey: config.nocodb?.apiKey ? 'SET' : 'NOT SET',
            projectId: config.nocodb?.projectId
        });
        
        return !!config.nocodb?.url && !!config.nocodb?.apiKey && !!config.nocodb?.projectId;
    } catch (error) {
        console.error('❌ Failed to check NocoDB config:', error);
        return false;
    }
}

// Test 2: Check if quotes exist in NocoDB
async function checkQuotesInNocoDB() {
    try {
        console.log('🔧 Checking if quotes exist in NocoDB...');
        
        const response = await window.apiClient.getRecords('quotes', { perPage: 5 });
        console.log('✅ Quotes API response:', response);
        
        if (response.items && response.items.length > 0) {
            console.log('✅ Quotes found in NocoDB:', response.items.length);
            console.log('✅ Sample quote:', response.items[0]);
            return true;
        } else if (response.list && response.list.length > 0) {
            console.log('✅ Quotes found in NocoDB (list format):', response.list.length);
            console.log('✅ Sample quote:', response.list[0]);
            return true;
        } else {
            console.log('⚠️ No quotes found in NocoDB');
            return false;
        }
    } catch (error) {
        console.error('❌ Failed to fetch quotes from NocoDB:', error);
        return false;
    }
}

// Test 3: Create a test quote in NocoDB
async function createTestQuote() {
    try {
        console.log('🔧 Creating test quote in NocoDB...');
        
        const user = window.authManager?.getUser();
        if (!user) {
            console.error('❌ User not authenticated');
            return false;
        }
        
        // Get a client from NocoDB
        const clientsResponse = await window.apiClient.getRecords('clients', { perPage: 1 });
        let clientId = 'k4hc1qeu2yy258m'; // Default client ID
        
        if (clientsResponse.items && clientsResponse.items.length > 0) {
            clientId = clientsResponse.items[0].id;
        } else if (clientsResponse.list && clientsResponse.list.length > 0) {
            clientId = clientsResponse.list[0].id;
        }
        
        const testQuoteData = {
            quote_number: 'TEST-' + Date.now(),
            title: 'Test Quote for NocoDB',
            project_description: 'Test project description',
            terms_conditions: 'Test terms and conditions',
            status: 'draft',
            quote_date: new Date().toISOString().split('T')[0],
            expiry_date: '',
            currency: 'NOK',
            vat_amount: 25,
            total_ex_vat: 100,
            total_inc_vat: 125,
            line_items: JSON.stringify([
                {
                    description: 'Test item',
                    quantity: 1,
                    unit_price: 100,
                    vat_rate: 25
                }
            ]),
            attachments: '',
            email_sent: false,
            email_sent_at: null,
            email_opened: false,
            email_opened_at: null,
            viewed_at: null,
            tracking_token: '',
            last_tracking_token: '',
            user_agent: '',
            archived: false
        };
        
        // Add relation fields
        if (user.company) {
            if (Array.isArray(user.company) && user.company.length > 0) {
                testQuoteData.company = user.company[0];
            } else if (typeof user.company === 'string') {
                testQuoteData.company = user.company;
            } else if (user.company.id) {
                testQuoteData.company = user.company.id;
            }
        } else {
            testQuoteData.company = 'zo05w333j950b76';
        }
        
        if (user.id) {
            testQuoteData.created_by = user.id;
        } else {
            testQuoteData.created_by = 'k4hc1qeu2yy258m';
        }
        
        // Add client relation
        testQuoteData.client = clientId;
        
        console.log('🔍 Test quote data:', testQuoteData);
        
        const response = await window.apiClient.createRecord('quotes', testQuoteData);
        console.log('✅ Test quote created successfully:', response);
        
        // Clean up - delete the test quote
        const quoteId = response.id || response.Id;
        if (quoteId) {
            await window.apiClient.deleteRecord('quotes', quoteId);
            console.log('✅ Test quote deleted');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Failed to create test quote:', error);
        return false;
    }
}

// Test 4: Test quotes page functionality
async function testQuotesPage() {
    try {
        console.log('🔧 Testing quotes page functionality...');
        
        // Simulate the quotes page loadQuotes method
        const response = await window.apiClient.getRecords('quotes', {
            filter: 'archived != true',
            sort: '-created',
            expand: 'client'
        });
        
        console.log('✅ Quotes page API response:', response);
        
        let quotes = [];
        if (response.items && Array.isArray(response.items)) {
            quotes = response.items;
        } else if (response.list && Array.isArray(response.list)) {
            quotes = response.list;
        } else if (Array.isArray(response)) {
            quotes = response;
        }
        
        console.log('✅ Quotes found:', quotes.length);
        
        if (quotes.length > 0) {
            console.log('✅ Sample quote for display:', {
                id: quotes[0].id,
                quote_number: quotes[0].quote_number,
                title: quotes[0].title,
                status: quotes[0].status,
                client: quotes[0].client,
                created: quotes[0].created
            });
        }
        
        return quotes.length > 0;
    } catch (error) {
        console.error('❌ Quotes page test failed:', error);
        return false;
    }
}

// Test 5: Check quote detail functionality
async function testQuoteDetail() {
    try {
        console.log('🔧 Testing quote detail functionality...');
        
        // First, get a quote to test with
        const response = await window.apiClient.getRecords('quotes', { perPage: 1 });
        
        let quoteId = null;
        if (response.items && response.items.length > 0) {
            quoteId = response.items[0].id;
        } else if (response.list && response.list.length > 0) {
            quoteId = response.list[0].id;
        }
        
        if (!quoteId) {
            console.log('⚠️ No quotes available for detail test');
            return false;
        }
        
        console.log('🔍 Testing quote detail with ID:', quoteId);
        
        // Test getting quote by ID
        const quoteDetail = await window.apiClient.getRecord('quotes', quoteId);
        console.log('✅ Quote detail retrieved:', quoteDetail);
        
        return true;
    } catch (error) {
        console.error('❌ Quote detail test failed:', error);
        return false;
    }
}

// Run all tests
async function runAllTests() {
    console.log('\n🔧 Running Quotes NocoDB Fix Tests...');
    
    const results = {
        config: await checkNocoDBConfig(),
        quotesExist: await checkQuotesInNocoDB(),
        createQuote: await createTestQuote(),
        quotesPage: await testQuotesPage(),
        quoteDetail: await testQuoteDetail()
    };
    
    console.log('\n📊 Test Results Summary:');
    console.log('=====================================');
    Object.entries(results).forEach(([test, result]) => {
        console.log(`${result ? '✅' : '❌'} ${test}: ${result ? 'PASSED' : 'FAILED'}`);
    });
    
    console.log('\n🔍 Analysis:');
    if (!results.config) {
        console.log('❌ NocoDB configuration is not properly set up');
    }
    
    if (!results.quotesExist) {
        console.log('❌ No quotes found in NocoDB');
        console.log('💡 This explains why the quotes page shows no data');
    }
    
    if (!results.createQuote) {
        console.log('❌ Cannot create quotes in NocoDB');
        console.log('💡 This indicates a schema or permission issue');
    }
    
    if (!results.quotesPage) {
        console.log('❌ Quotes page functionality is broken');
        console.log('💡 The page cannot fetch or display quotes');
    }
    
    if (!results.quoteDetail) {
        console.log('❌ Quote detail functionality is broken');
        console.log('💡 Cannot load individual quotes by ID');
    }
    
    if (results.config && !results.quotesExist) {
        console.log('\n🎯 RECOMMENDATION:');
        console.log('1. Create some test quotes in NocoDB');
        console.log('2. Verify the quotes page can fetch them');
        console.log('3. Test quote detail functionality');
    }
}

// Run the tests
runAllTests();
