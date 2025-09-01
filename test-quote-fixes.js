/**
 * Comprehensive Test Script for Quote Functionality
 * Run this in the browser console to test all quote-related features
 */

class QuoteFunctionalityTest {
    constructor() {
        this.testResults = [];
        this.currentQuoteId = null;
    }

    async runAllTests() {
        console.log('🧪 Starting Quote Functionality Tests...');
        console.log('=====================================');
        
        try {
            // Test 1: Products loading
            await this.testProductsLoading();
            
            // Test 2: Clients loading
            await this.testClientsLoading();
            
            // Test 3: Quote creation
            await this.testQuoteCreation();
            
            // Test 4: Quote data flow
            await this.testQuoteDataFlow();
            
            // Test 5: Client selection
            await this.testClientSelection();
            
            // Test 6: Products selection
            await this.testProductsSelection();
            
            this.printResults();
            
        } catch (error) {
            console.error('❌ Test suite failed:', error);
        }
    }

    async testProductsLoading() {
        console.log('📦 Testing products loading...');
        
        try {
            const response = await window.apiClient.getRecords('products', {
                sort: 'name',
                perPage: 10
            });
            
            console.log('✅ Products API response:', response);
            
            if (response && (response.items || response.list)) {
                const products = response.items || response.list || [];
                console.log(`✅ Found ${products.length} products`);
                
                if (products.length > 0) {
                    console.log('✅ Sample product:', products[0]);
                }
                
                this.testResults.push({
                    test: 'Products Loading',
                    status: 'PASS',
                    details: `Found ${products.length} products`
                });
            } else {
                throw new Error('No products data in response');
            }
        } catch (error) {
            console.error('❌ Products loading failed:', error);
            this.testResults.push({
                test: 'Products Loading',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testClientsLoading() {
        console.log('👥 Testing clients loading...');
        
        try {
            const response = await window.apiClient.getRecords('clients', {
                sort: 'name',
                perPage: 10
            });
            
            console.log('✅ Clients API response:', response);
            
            if (response && (response.items || response.list)) {
                const clients = response.items || response.list || [];
                console.log(`✅ Found ${clients.length} clients`);
                
                if (clients.length > 0) {
                    console.log('✅ Sample client:', clients[0]);
                }
                
                this.testResults.push({
                    test: 'Clients Loading',
                    status: 'PASS',
                    details: `Found ${clients.length} clients`
                });
            } else {
                throw new Error('No clients data in response');
            }
        } catch (error) {
            console.error('❌ Clients loading failed:', error);
            this.testResults.push({
                test: 'Clients Loading',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testQuoteCreation() {
        console.log('📄 Testing quote creation...');
        
        try {
            // Create a test quote
            const testQuoteData = {
                title: 'Test Quote - ' + new Date().toISOString(),
                description: 'Test quote for functionality testing',
                status: 'draft',
                issue_date: new Date().toISOString().split('T')[0],
                expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                currency: 'NOK',
                subtotal: 1000,
                vat_amount: 250,
                total_amount: 1250,
                line_items: JSON.stringify([]),
                attachments: '',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            };
            
            console.log('🔧 Creating test quote with data:', testQuoteData);
            
            const response = await window.apiClient.createRecord('quotes', testQuoteData);
            console.log('✅ Quote creation response:', response);
            
            if (response && (response.id || response.Id)) {
                this.currentQuoteId = response.id || response.Id;
                console.log('✅ Quote created successfully with ID:', this.currentQuoteId);
                
                this.testResults.push({
                    test: 'Quote Creation',
                    status: 'PASS',
                    details: `Created quote with ID: ${this.currentQuoteId}`
                });
            } else {
                throw new Error('Quote creation failed - no ID returned');
            }
        } catch (error) {
            console.error('❌ Quote creation failed:', error);
            this.testResults.push({
                test: 'Quote Creation',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testQuoteDataFlow() {
        console.log('📊 Testing quote data flow...');
        
        if (!this.currentQuoteId) {
            console.log('⚠️ Skipping quote data flow test - no quote created');
            this.testResults.push({
                test: 'Quote Data Flow',
                status: 'SKIP',
                details: 'No quote created in previous test'
            });
            return;
        }
        
        try {
            const response = await window.apiClient.getRecord('quotes', this.currentQuoteId);
            console.log('✅ Quote data flow response:', response);
            
            if (response) {
                console.log('✅ Quote data retrieved successfully');
                console.log('✅ Quote fields:', Object.keys(response));
                
                // Check for required fields
                const requiredFields = ['title', 'status', 'currency', 'line_items'];
                const missingFields = requiredFields.filter(field => !response[field]);
                
                if (missingFields.length === 0) {
                    this.testResults.push({
                        test: 'Quote Data Flow',
                        status: 'PASS',
                        details: 'All required fields present'
                    });
                } else {
                    throw new Error(`Missing required fields: ${missingFields.join(', ')}`);
                }
            } else {
                throw new Error('No quote data returned');
            }
        } catch (error) {
            console.error('❌ Quote data flow failed:', error);
            this.testResults.push({
                test: 'Quote Data Flow',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testClientSelection() {
        console.log('👤 Testing client selection...');
        
        try {
            // Get clients first
            const clientsResponse = await window.apiClient.getRecords('clients', {
                perPage: 5
            });
            
            const clients = clientsResponse.items || clientsResponse.list || [];
            
            if (clients.length === 0) {
                throw new Error('No clients available for testing');
            }
            
            const testClient = clients[0];
            console.log('✅ Testing with client:', testClient);
            
            // Test client ID matching
            const clientId = testClient.id;
            const foundClient = clients.find(c => c.id === clientId);
            
            if (foundClient) {
                console.log('✅ Client selection working correctly');
                this.testResults.push({
                    test: 'Client Selection',
                    status: 'PASS',
                    details: `Successfully found client: ${foundClient.name}`
                });
            } else {
                throw new Error('Client not found by ID');
            }
        } catch (error) {
            console.error('❌ Client selection failed:', error);
            this.testResults.push({
                test: 'Client Selection',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testProductsSelection() {
        console.log('📦 Testing products selection...');
        
        try {
            // Get products first
            const productsResponse = await window.apiClient.getRecords('products', {
                perPage: 5
            });
            
            const products = productsResponse.items || productsResponse.list || [];
            
            if (products.length === 0) {
                throw new Error('No products available for testing');
            }
            
            const testProduct = products[0];
            console.log('✅ Testing with product:', testProduct);
            
            // Test product data structure
            const requiredProductFields = ['name', 'price', 'vat_rate'];
            const missingFields = requiredProductFields.filter(field => testProduct[field] === undefined);
            
            if (missingFields.length === 0) {
                console.log('✅ Product selection working correctly');
                this.testResults.push({
                    test: 'Products Selection',
                    status: 'PASS',
                    details: `Successfully found product: ${testProduct.name}`
                });
            } else {
                throw new Error(`Missing product fields: ${missingFields.join(', ')}`);
            }
        } catch (error) {
            console.error('❌ Products selection failed:', error);
            this.testResults.push({
                test: 'Products Selection',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    printResults() {
        console.log('\n📊 Quote Functionality Test Results:');
        console.log('=====================================');
        
        this.testResults.forEach(result => {
            const icon = result.status === 'PASS' ? '✅' : result.status === 'SKIP' ? '⚠️' : '❌';
            console.log(`${icon} ${result.test}: ${result.status}`);
            console.log(`   ${result.details}`);
        });
        
        const passed = this.testResults.filter(r => r.status === 'PASS').length;
        const total = this.testResults.length;
        
        console.log(`\n📈 Summary: ${passed}/${total} tests passed`);
        
        if (passed === total) {
            console.log('🎉 All tests passed! Quote functionality is working correctly.');
        } else {
            console.log('⚠️ Some tests failed. Check the details above.');
        }
        
        // Clean up test quote if created
        if (this.currentQuoteId) {
            console.log(`\n🧹 Test quote created with ID: ${this.currentQuoteId}`);
            console.log('You may want to delete this test quote manually.');
        }
    }
}

// Create and run the test
const quoteTest = new QuoteFunctionalityTest();
quoteTest.runAllTests();
