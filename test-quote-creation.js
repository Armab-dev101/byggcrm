/**
 * Focused Test Script for Quote Creation
 * This script tests the specific quote creation functionality that's failing
 */

class QuoteCreationTest {
    constructor() {
        this.testResults = [];
    }

    async runQuoteCreationTest() {
        console.log('🧪 Starting Quote Creation Test...');
        console.log('=====================================');
        
        try {
            // Test 1: Check authentication
            await this.testAuthentication();
            
            // Test 2: Check user data
            await this.testUserData();
            
            // Test 3: Test quote data preparation
            await this.testQuoteDataPreparation();
            
            // Test 4: Test actual quote creation
            await this.testActualQuoteCreation();
            
            this.printResults();
            
        } catch (error) {
            console.error('❌ Quote creation test failed:', error);
        }
    }

    async testAuthentication() {
        console.log('🔐 Testing authentication...');
        
        try {
            const user = window.authManager?.getUser();
            console.log('✅ Current user:', user);
            
            if (user) {
                this.testResults.push({
                    test: 'Authentication',
                    status: 'PASS',
                    details: `User authenticated: ${user.email || user.username || 'Unknown'}`
                });
            } else {
                this.testResults.push({
                    test: 'Authentication',
                    status: 'FAIL',
                    details: 'No authenticated user found'
                });
            }
        } catch (error) {
            console.error('❌ Authentication test failed:', error);
            this.testResults.push({
                test: 'Authentication',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testUserData() {
        console.log('👤 Testing user data...');
        
        try {
            const user = window.authManager?.getUser();
            
            if (!user) {
                throw new Error('No user data available');
            }
            
            console.log('✅ User data:', {
                id: user.id,
                email: user.email,
                username: user.username,
                company: user.company,
                company_id: user.company_id,
                user_type: user.user_type
            });
            
            // Check if user has company assignment
            let hasCompany = false;
            if (user.company) {
                if (Array.isArray(user.company) && user.company.length > 0) {
                    hasCompany = true;
                } else if (typeof user.company === 'string') {
                    hasCompany = true;
                } else if (user.company.id) {
                    hasCompany = true;
                }
            } else if (user.company_id) {
                hasCompany = true;
            }
            
            this.testResults.push({
                test: 'User Data',
                status: hasCompany ? 'PASS' : 'WARN',
                details: hasCompany ? 'User has company assignment' : 'User has no company assignment (will use default)'
            });
            
        } catch (error) {
            console.error('❌ User data test failed:', error);
            this.testResults.push({
                test: 'User Data',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testQuoteDataPreparation() {
        console.log('📝 Testing quote data preparation...');
        
        try {
            // Simulate the gatherQuoteData method
            const currentUser = window.authManager?.getUser();
            
            const quoteData = {
                quote_number: 'TEST-' + Date.now(),
                title: 'Test Quote',
                client: '6', // Use the client ID from the error
                quote_date: new Date().toISOString().split('T')[0],
                expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                currency: 'NOK',
                project_description: 'Test project description',
                terms_conditions: 'Test terms and conditions',
                line_items: JSON.stringify([]),
                total_ex_vat: 1000,
                total_inc_vat: 1250,
                vat_amount: 250,
                status: 'draft'
            };
            
            // Handle company assignment
            if (currentUser) {
                if (currentUser.company) {
                    if (Array.isArray(currentUser.company) && currentUser.company.length > 0) {
                        quoteData.company = currentUser.company[0];
                    } else if (typeof currentUser.company === 'string') {
                        quoteData.company = currentUser.company;
                    } else if (currentUser.company.id) {
                        quoteData.company = currentUser.company.id;
                    }
                } else if (currentUser.company_id) {
                    quoteData.company = currentUser.company_id;
                } else {
                    quoteData.company = 'zo05w333j950b76'; // Default company ID
                }
                
                if (currentUser.id) {
                    quoteData.created_by = currentUser.id;
                }
            } else {
                quoteData.company = 'zo05w333j950b76'; // Default company ID
                quoteData.created_by = 'k4hc1qeu2yy258m'; // Default user ID
            }
            
            console.log('✅ Prepared quote data:', quoteData);
            
            this.testResults.push({
                test: 'Quote Data Preparation',
                status: 'PASS',
                details: 'Quote data prepared successfully'
            });
            
            return quoteData;
            
        } catch (error) {
            console.error('❌ Quote data preparation failed:', error);
            this.testResults.push({
                test: 'Quote Data Preparation',
                status: 'FAIL',
                details: error.message
            });
            return null;
        }
    }

    async testActualQuoteCreation() {
        console.log('📄 Testing actual quote creation...');
        
        try {
            const quoteData = await this.testQuoteDataPreparation();
            
            if (!quoteData) {
                throw new Error('Quote data preparation failed');
            }
            
            console.log('🔧 Attempting to create quote with data:', quoteData);
            
            const response = await window.apiClient.createRecord('quotes', quoteData);
            console.log('✅ Quote creation response:', response);
            
            if (response && (response.id || response.Id)) {
                const quoteId = response.id || response.Id;
                console.log('✅ Quote created successfully with ID:', quoteId);
                
                this.testResults.push({
                    test: 'Quote Creation',
                    status: 'PASS',
                    details: `Quote created with ID: ${quoteId}`
                });
                
                // Clean up - delete the test quote
                try {
                    await window.apiClient.deleteRecord('quotes', quoteId);
                    console.log('✅ Test quote deleted successfully');
                } catch (deleteError) {
                    console.warn('⚠️ Failed to delete test quote:', deleteError);
                }
                
            } else {
                throw new Error('Quote creation failed - no ID returned');
            }
            
        } catch (error) {
            console.error('❌ Quote creation failed:', error);
            
            // Try to get more detailed error information
            let errorDetails = error.message;
            if (error.response) {
                try {
                    const errorData = await error.response.json();
                    errorDetails += ` - Server Error: ${JSON.stringify(errorData)}`;
                } catch (e) {
                    errorDetails += ` - Response Status: ${error.response.status}`;
                }
            }
            
            this.testResults.push({
                test: 'Quote Creation',
                status: 'FAIL',
                details: errorDetails
            });
        }
    }

    printResults() {
        console.log('\n📊 Quote Creation Test Results:');
        console.log('=====================================');
        
        this.testResults.forEach(result => {
            const icon = result.status === 'PASS' ? '✅' : result.status === 'WARN' ? '⚠️' : '❌';
            console.log(`${icon} ${result.test}: ${result.status}`);
            console.log(`   ${result.details}`);
        });
        
        const passed = this.testResults.filter(r => r.status === 'PASS').length;
        const total = this.testResults.length;
        
        console.log(`\n📈 Summary: ${passed}/${total} tests passed`);
        
        if (passed === total) {
            console.log('🎉 All tests passed! Quote creation is working correctly.');
        } else {
            console.log('⚠️ Some tests failed. Check the details above.');
        }
    }
}

// Create and run the test
const quoteCreationTest = new QuoteCreationTest();
quoteCreationTest.runQuoteCreationTest();
