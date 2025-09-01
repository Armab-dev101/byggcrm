/**
 * Test Script for Quote NocoDB Fixes
 * This script tests that quotes are being saved to NocoDB instead of PocketBase
 */

console.log('🧪 Testing Quote NocoDB Fixes...');

// Test 1: Check authentication
const user = window.authManager?.getUser();
console.log('✅ User authenticated:', !!user);
console.log('✅ User details:', user);

// Test 2: Check client ID
const urlParams = new URLSearchParams(window.location.search);
const clientId = urlParams.get('client');
console.log('✅ Client ID from URL:', clientId);

// Test 3: Test quote data preparation
function testQuoteDataPreparation() {
    try {
        const currentUser = window.authManager?.getUser();
        
        const testQuoteData = {
            quote_number: 'TEST-' + Date.now(),
            title: 'Test Quote for NocoDB',
            client: clientId || 'zo05w333j950b76', // Use client from URL or default
            quote_date: new Date().toISOString().split('T')[0],
            expiry_date: '',
            currency: 'NOK',
            project_description: 'Test project description',
            terms_conditions: 'Test terms and conditions',
            line_items: JSON.stringify([
                {
                    description: 'Test item',
                    quantity: 1,
                    unit_price: 100,
                    vat_rate: 25
                }
            ]),
            total_ex_vat: 100,
            total_inc_vat: 125,
            vat_amount: 25,
            status: 'draft'
        };
        
        // Add required fields
        if (currentUser) {
            if (currentUser.company) {
                if (Array.isArray(currentUser.company) && currentUser.company.length > 0) {
                    testQuoteData.company = currentUser.company[0];
                } else if (typeof currentUser.company === 'string') {
                    testQuoteData.company = currentUser.company;
                } else if (currentUser.company.id) {
                    testQuoteData.company = currentUser.company.id;
                }
            } else if (currentUser.company_id) {
                testQuoteData.company = currentUser.company_id;
            } else {
                testQuoteData.company = 'zo05w333j950b76';
            }
            
            if (currentUser.id) {
                testQuoteData.created_by = currentUser.id;
            } else {
                testQuoteData.created_by = 'k4hc1qeu2yy258m';
            }
        } else {
            testQuoteData.company = 'zo05w333j950b76';
            testQuoteData.created_by = 'k4hc1qeu2yy258m';
        }
        
        // Final validation
        if (!testQuoteData.company) {
            testQuoteData.company = 'zo05w333j950b76';
        }
        
        if (!testQuoteData.created_by) {
            testQuoteData.created_by = 'k4hc1qeu2yy258m';
        }
        
        console.log('✅ Quote data prepared:', testQuoteData);
        
        // Validate required fields
        if (!testQuoteData.client) {
            throw new Error('Client field is missing');
        }
        
        if (!testQuoteData.company) {
            throw new Error('Company field is missing');
        }
        
        if (!testQuoteData.created_by) {
            throw new Error('Created_by field is missing');
        }
        
        console.log('✅ All required fields present');
        return testQuoteData;
        
    } catch (error) {
        console.error('❌ Quote data preparation failed:', error);
        return null;
    }
}

// Test 4: Test quote creation
async function testQuoteCreation() {
    try {
        const quoteData = testQuoteDataPreparation();
        if (!quoteData) {
            console.log('⚠️ Skipping quote creation - data preparation failed');
            return;
        }
        
        console.log('🔍 Creating test quote with data:', quoteData);
        
        const response = await window.apiClient.createRecord('quotes', quoteData);
        console.log('✅ Quote created successfully:', response);
        
        // Check if it's a NocoDB response (should have different structure)
        if (response.Id) {
            console.log('✅ Quote saved to NocoDB (has Id field)');
        } else if (response.id) {
            console.log('⚠️ Quote saved to PocketBase (has id field)');
        }
        
        // Clean up - delete the test quote
        const quoteId = response.id || response.Id;
        if (quoteId) {
            await window.apiClient.deleteRecord('quotes', quoteId);
            console.log('✅ Test quote deleted');
        }
        
    } catch (error) {
        console.error('❌ Quote creation failed:', error);
        
        // Check if it's a PocketBase validation error
        if (error.message.includes('PocketBase error: 400')) {
            console.error('❌ Quote was sent to PocketBase instead of NocoDB!');
            console.error('❌ This indicates the NocoDB configuration is not working properly.');
        }
    }
}

// Run the tests
testQuoteCreation();
