/**
 * Test Script for Fixed Client Detail Page
 * This script tests the client detail page after the fixes
 */

class ClientDetailFixedTest {
    constructor() {
        this.testResults = [];
        this.clientId = null;
    }

    async runAllTests() {
        console.log('🧪 Starting Fixed Client Detail Tests...');
        console.log('=====================================');
        
        try {
            // Test 1: Check authentication
            await this.testAuthentication();
            
            // Test 2: Test client ID extraction
            await this.testClientIdExtraction();
            
            // Test 3: Test client fetching
            await this.testClientFetching();
            
            // Test 4: Test DOM elements
            await this.testDOMElements();
            
            // Test 5: Test rendering functions
            await this.testRenderingFunctions();
            
            // Test 6: Test error handling
            await this.testErrorHandling();
            
            this.printResults();
            
        } catch (error) {
            console.error('❌ Fixed client detail test failed:', error);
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

    async testClientIdExtraction() {
        console.log('🔗 Testing client ID extraction...');
        
        try {
            // Simulate the getClientIdFromURL method
            const pathParts = window.location.pathname.split('/');
            const clientDetailIndex = pathParts.indexOf('client-detail');
            
            let clientId = null;
            
            if (clientDetailIndex !== -1 && pathParts[clientDetailIndex + 1]) {
                const pathId = pathParts[clientDetailIndex + 1];
                if (pathId && pathId.trim() !== '') {
                    clientId = pathId.trim();
                    console.log('✅ Client ID from path:', clientId);
                }
            }
            
            if (!clientId) {
                const urlParams = new URLSearchParams(window.location.search);
                const queryId = urlParams.get('id');
                
                if (queryId) {
                    clientId = queryId;
                    console.log('✅ Client ID from query:', clientId);
                }
            }
            
            if (clientId) {
                this.clientId = clientId;
                this.testResults.push({
                    test: 'Client ID Extraction',
                    status: 'PASS',
                    details: `Client ID extracted: ${clientId}`
                });
            } else {
                this.testResults.push({
                    test: 'Client ID Extraction',
                    status: 'FAIL',
                    details: 'No client ID found in URL'
                });
            }
            
        } catch (error) {
            console.error('❌ Client ID extraction test failed:', error);
            this.testResults.push({
                test: 'Client ID Extraction',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testClientFetching() {
        console.log('📄 Testing client fetching...');
        
        if (!this.clientId) {
            console.log('⚠️ Skipping client fetching test - no client ID available');
            this.testResults.push({
                test: 'Client Fetching',
                status: 'SKIP',
                details: 'No client ID available for testing'
            });
            return;
        }
        
        try {
            console.log('🔍 Attempting to fetch client with ID:', this.clientId);
            
            const response = await window.apiClient.getRecord('clients', this.clientId);
            console.log('✅ Client fetch response:', response);
            
            if (response && (response.id || response.Id)) {
                const clientId = response.id || response.Id;
                console.log('✅ Client fetched successfully with ID:', clientId);
                
                this.testResults.push({
                    test: 'Client Fetching',
                    status: 'PASS',
                    details: `Client fetched successfully (ID: ${clientId})`
                });
                
            } else {
                throw new Error('Client fetch failed - no ID returned');
            }
            
        } catch (error) {
            console.error('❌ Client fetching failed:', error);
            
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
                test: 'Client Fetching',
                status: 'FAIL',
                details: errorDetails
            });
        }
    }

    async testDOMElements() {
        console.log('🏗️ Testing DOM elements...');
        
        try {
            // Test required DOM elements
            const requiredElements = [
                'loading-state',
                'error-state',
                'content-area',
                'error-message',
                'info-name',
                'info-created',
                'info-status-container',
                'info-status-badge'
            ];
            
            const missingElements = [];
            
            requiredElements.forEach(elementId => {
                const element = document.getElementById(elementId);
                if (!element) {
                    missingElements.push(elementId);
                }
            });
            
            if (missingElements.length === 0) {
                console.log('✅ All required DOM elements found');
                this.testResults.push({
                    test: 'DOM Elements',
                    status: 'PASS',
                    details: 'All required DOM elements found'
                });
            } else {
                console.warn('⚠️ Missing DOM elements:', missingElements);
                this.testResults.push({
                    test: 'DOM Elements',
                    status: 'WARN',
                    details: `Missing elements: ${missingElements.join(', ')}`
                });
            }
            
        } catch (error) {
            console.error('❌ DOM elements test failed:', error);
            this.testResults.push({
                test: 'DOM Elements',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testRenderingFunctions() {
        console.log('🎨 Testing rendering functions...');
        
        try {
            // Test if clientDetailPage instance exists
            if (window.clientDetailPage) {
                console.log('✅ ClientDetailPage instance found');
                
                // Test if renderClientInfo method exists
                if (typeof window.clientDetailPage.renderClientInfo === 'function') {
                    console.log('✅ renderClientInfo method exists');
                    
                    this.testResults.push({
                        test: 'Rendering Functions',
                        status: 'PASS',
                        details: 'ClientDetailPage instance and renderClientInfo method found'
                    });
                } else {
                    this.testResults.push({
                        test: 'Rendering Functions',
                        status: 'FAIL',
                        details: 'renderClientInfo method not found'
                    });
                }
            } else {
                this.testResults.push({
                    test: 'Rendering Functions',
                    status: 'FAIL',
                    details: 'ClientDetailPage instance not found'
                });
            }
            
        } catch (error) {
            console.error('❌ Rendering functions test failed:', error);
            this.testResults.push({
                test: 'Rendering Functions',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    async testErrorHandling() {
        console.log('⚠️ Testing error handling...');
        
        try {
            // Test with a non-existent client ID
            const nonExistentId = '999999999';
            console.log('🔍 Testing error handling with non-existent client ID:', nonExistentId);
            
            try {
                await window.apiClient.getRecord('clients', nonExistentId);
                throw new Error('Expected error for non-existent client, but request succeeded');
            } catch (error) {
                console.log('✅ Error handling working correctly:', error.message);
                
                if (error.message.includes('not found') || error.message.includes('404')) {
                    this.testResults.push({
                        test: 'Error Handling',
                        status: 'PASS',
                        details: 'Proper error handling for non-existent clients'
                    });
                } else {
                    this.testResults.push({
                        test: 'Error Handling',
                        status: 'WARN',
                        details: `Error handling working but unexpected message: ${error.message}`
                    });
                }
            }
            
        } catch (error) {
            console.error('❌ Error handling test failed:', error);
            this.testResults.push({
                test: 'Error Handling',
                status: 'FAIL',
                details: error.message
            });
        }
    }

    printResults() {
        console.log('\n📊 Fixed Client Detail Test Results:');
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
            console.log('🎉 All tests passed! Client detail page should be working correctly.');
            console.log('🚀 Try refreshing the page to see the client details.');
        } else {
            console.log('⚠️ Some tests failed. Check the details above.');
        }
        
        // Additional recommendations
        console.log('\n💡 Recommendations:');
        console.log('1. Refresh the page to see if client details load correctly');
        console.log('2. Check browser console for any remaining errors');
        console.log('3. Verify all DOM elements are present in the HTML');
        console.log('4. Test with different client IDs if available');
    }
}

// Create and run the test
const clientDetailFixedTest = new ClientDetailFixedTest();
clientDetailFixedTest.runAllTests();
