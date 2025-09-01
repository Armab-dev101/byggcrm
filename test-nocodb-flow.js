/**
 * Test script to verify NocoDB data flow
 * Run this in the browser console to test data connectivity
 */

class NocoDBFlowTest {
    constructor() {
        this.testResults = [];
    }

    async runAllTests() {
        console.log('🧪 Starting NocoDB Flow Tests...');
        
        try {
            // Test 1: Companies loading
            await this.testCompaniesLoading();
            
            // Test 2: Quotes data flow
            await this.testQuotesDataFlow();
            
            // Test 3: Products data flow
            await this.testProductsDataFlow();
            
            // Test 4: Clients data flow
            await this.testClientsDataFlow();
            
            // Test 5: Menu companies dropdown
            await this.testMenuCompaniesDropdown();
            
            this.printResults();
            
        } catch (error) {
            console.error('❌ Test suite failed:', error);
        }
    }

    async testCompaniesLoading() {
        console.log('🏢 Testing companies loading...');
        
        try {
            const response = await window.apiClient.get('/api/admin/companies');
            console.log('✅ Companies API response:', response);
            
            if (response && (response.items || response.list)) {
                const companies = response.items || response.list || [];
                console.log(`✅ Found ${companies.length} companies`);
                
                if (companies.length > 0) {
                    console.log('✅ Sample company:', companies[0]);
                }
                
                this.testResults.push({
                    test: 'Companies Loading',
                    status: 'PASS',
                    details: `Found ${companies.length} companies`
                });
            } else {
                throw new Error('No companies data in response');
            }
        } catch (error) {
            console.error('❌ Companies loading failed:', error);
            this.testResults.push({
                test: 'Companies Loading',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testQuotesDataFlow() {
        console.log('📄 Testing quotes data flow...');
        
        try {
            const response = await window.apiClient.getRecords('quotes', {
                perPage: 5,
                sort: '-created'
            });
            
            console.log('✅ Quotes API response:', response);
            
            if (response && (response.items || response.list)) {
                const quotes = response.items || response.list || [];
                console.log(`✅ Found ${quotes.length} quotes`);
                
                if (quotes.length > 0) {
                    const quote = quotes[0];
                    console.log('✅ Sample quote:', quote);
                    
                    // Check for line_items and attachments
                    if (quote.line_items) {
                        console.log('✅ Quote has line_items:', quote.line_items);
                    }
                    
                    if (quote.attachments) {
                        console.log('✅ Quote has attachments:', quote.attachments);
                    }
                }
                
                this.testResults.push({
                    test: 'Quotes Data Flow',
                    status: 'PASS',
                    details: `Found ${quotes.length} quotes`
                });
            } else {
                throw new Error('No quotes data in response');
            }
        } catch (error) {
            console.error('❌ Quotes data flow failed:', error);
            this.testResults.push({
                test: 'Quotes Data Flow',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testProductsDataFlow() {
        console.log('📦 Testing products data flow...');
        
        try {
            const response = await window.apiClient.getRecords('products', {
                perPage: 5,
                sort: 'name'
            });
            
            console.log('✅ Products API response:', response);
            
            if (response && (response.items || response.list)) {
                const products = response.items || response.list || [];
                console.log(`✅ Found ${products.length} products`);
                
                if (products.length > 0) {
                    console.log('✅ Sample product:', products[0]);
                }
                
                this.testResults.push({
                    test: 'Products Data Flow',
                    status: 'PASS',
                    details: `Found ${products.length} products`
                });
            } else {
                throw new Error('No products data in response');
            }
        } catch (error) {
            console.error('❌ Products data flow failed:', error);
            this.testResults.push({
                test: 'Products Data Flow',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testClientsDataFlow() {
        console.log('👥 Testing clients data flow...');
        
        try {
            const response = await window.apiClient.getRecords('clients', {
                perPage: 5,
                sort: '-created'
            });
            
            console.log('✅ Clients API response:', response);
            
            if (response && (response.items || response.list)) {
                const clients = response.items || response.list || [];
                console.log(`✅ Found ${clients.length} clients`);
                
                if (clients.length > 0) {
                    console.log('✅ Sample client:', clients[0]);
                }
                
                this.testResults.push({
                    test: 'Clients Data Flow',
                    status: 'PASS',
                    details: `Found ${clients.length} clients`
                });
            } else {
                throw new Error('No clients data in response');
            }
        } catch (error) {
            console.error('❌ Clients data flow failed:', error);
            this.testResults.push({
                test: 'Clients Data Flow',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testMenuCompaniesDropdown() {
        console.log('🏢 Testing menu companies dropdown...');
        
        try {
            // Check if menu component exists
            if (!window.menuComponent) {
                throw new Error('Menu component not found');
            }
            
            // Check if companies are loaded
            if (!window.menuComponent.companiesLoaded) {
                console.log('🔄 Loading companies for menu...');
                await window.menuComponent.loadCompanies();
            }
            
            console.log(`✅ Menu has ${window.menuComponent.companies.length} companies`);
            
            // Check if dropdown elements exist
            const dropdown = document.getElementById('company-dropdown-menu');
            const options = document.getElementById('company-options');
            
            if (dropdown && options) {
                console.log('✅ Company dropdown elements found');
                
                // Check if companies are populated
                const companyOptions = options.querySelectorAll('.company-option:not(.company-option-all)');
                console.log(`✅ Found ${companyOptions.length} company options in dropdown`);
                
                this.testResults.push({
                    test: 'Menu Companies Dropdown',
                    status: 'PASS',
                    details: `Menu has ${window.menuComponent.companies.length} companies, ${companyOptions.length} options in dropdown`
                });
            } else {
                throw new Error('Company dropdown elements not found');
            }
        } catch (error) {
            console.error('❌ Menu companies dropdown failed:', error);
            this.testResults.push({
                test: 'Menu Companies Dropdown',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    printResults() {
        console.log('\n📊 NocoDB Flow Test Results:');
        console.log('=====================================');
        
        this.testResults.forEach(result => {
            const icon = result.status === 'PASS' ? '✅' : '❌';
            console.log(`${icon} ${result.test}: ${result.status}`);
            console.log(`   ${result.details}`);
        });
        
        const passed = this.testResults.filter(r => r.status === 'PASS').length;
        const total = this.testResults.length;
        
        console.log(`\n📈 Summary: ${passed}/${total} tests passed`);
        
        if (passed === total) {
            console.log('🎉 All tests passed! NocoDB data flow is working correctly.');
        } else {
            console.log('⚠️ Some tests failed. Check the details above.');
        }
    }
}

// Create and run the test
const nocodbTest = new NocoDBFlowTest();
nocodbTest.runAllTests();
