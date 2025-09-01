/**
 * NocoDB Configuration and Table Structure Test
 * This script tests the NocoDB configuration and verifies table structure
 */

console.log('🔍 Testing NocoDB Configuration and Table Structure...');

// Test 1: Check environment variables
async function testEnvironmentVariables() {
    try {
        console.log('🔧 Checking environment variables...');
        
        const response = await fetch('/api/config');
        const config = await response.json();
        
        console.log('✅ Config response:', config);
        
        if (config.nocodb) {
            console.log('✅ NocoDB URL:', config.nocodb.url);
            console.log('✅ NocoDB API Key:', config.nocodb.apiKey ? 'SET' : 'NOT SET');
            console.log('✅ NocoDB Project ID:', config.nocodb.projectId);
            
            if (!config.nocodb.url || !config.nocodb.apiKey || !config.nocodb.projectId) {
                console.error('❌ NocoDB configuration is incomplete!');
                return false;
            }
        } else {
            console.error('❌ NocoDB configuration not found!');
            return false;
        }
        
        return true;
    } catch (error) {
        console.error('❌ Failed to get config:', error);
        return false;
    }
}

// Test 2: Test NocoDB connectivity
async function testNocoDBConnectivity() {
    try {
        console.log('🔧 Testing NocoDB connectivity...');
        
        // Test companies table
        const companiesResponse = await window.apiClient.getRecords('companies', { perPage: 1 });
        console.log('✅ Companies table accessible:', companiesResponse);
        
        // Test clients table
        const clientsResponse = await window.apiClient.getRecords('clients', { perPage: 1 });
        console.log('✅ Clients table accessible:', clientsResponse);
        
        // Test client_comments table
        const commentsResponse = await window.apiClient.getRecords('client_comments', { perPage: 1 });
        console.log('✅ Client comments table accessible:', commentsResponse);
        
        // Test quotes table
        const quotesResponse = await window.apiClient.getRecords('quotes', { perPage: 1 });
        console.log('✅ Quotes table accessible:', quotesResponse);
        
        return true;
    } catch (error) {
        console.error('❌ NocoDB connectivity test failed:', error);
        return false;
    }
}

// Test 3: Check specific client in NocoDB
async function testClientInNocoDB() {
    try {
        console.log('🔧 Checking if client 47 exists in NocoDB...');
        
        // Get client ID from URL
        const urlParams = new URLSearchParams(window.location.search);
        const clientId = urlParams.get('id');
        console.log('✅ Client ID from URL:', clientId);
        
        if (!clientId) {
            console.log('⚠️ No client ID found in URL');
            return false;
        }
        
        // Try to get client from NocoDB
        try {
            const clientResponse = await window.apiClient.getRecord('clients', clientId);
            console.log('✅ Client found in NocoDB:', clientResponse);
            return true;
        } catch (error) {
            console.log('⚠️ Client not found in NocoDB:', error.message);
            
            // Try to get client from PocketBase
            try {
                console.log('🔍 Trying to get client from PocketBase...');
                const pbResponse = await fetch(`https://pb.byggvekst.no/api/collections/clients/records/${clientId}`);
                if (pbResponse.ok) {
                    const pbClient = await pbResponse.json();
                    console.log('✅ Client found in PocketBase:', pbClient);
                    console.log('⚠️ Client exists in PocketBase but not in NocoDB!');
                } else {
                    console.log('❌ Client not found in PocketBase either');
                }
            } catch (pbError) {
                console.log('❌ PocketBase check failed:', pbError.message);
            }
            
            return false;
        }
    } catch (error) {
        console.error('❌ Client check failed:', error);
        return false;
    }
}

// Test 4: Test comment creation with proper client ID
async function testCommentCreationWithValidClient() {
    try {
        console.log('🔧 Testing comment creation with valid client...');
        
        // First, get a valid client from NocoDB
        const clientsResponse = await window.apiClient.getRecords('clients', { perPage: 1 });
        console.log('✅ Available clients:', clientsResponse);
        
        if (clientsResponse.list && clientsResponse.list.length > 0) {
            const validClient = clientsResponse.list[0];
            console.log('✅ Using valid client for test:', validClient);
            
            const user = window.authManager?.getUser();
            if (!user) {
                console.error('❌ User not authenticated');
                return false;
            }
            
            const testCommentData = {
                client: validClient.id,
                comment: 'Test comment with valid client - ' + new Date().toISOString(),
                author: user.id || 'k4hc1qeu2yy258m'
            };
            
            console.log('🔍 Test comment data:', testCommentData);
            
            const response = await window.apiClient.createRecord('client_comments', testCommentData);
            console.log('✅ Comment created successfully with valid client:', response);
            
            // Clean up
            const commentId = response.id || response.Id;
            if (commentId) {
                await window.apiClient.deleteRecord('client_comments', commentId);
                console.log('✅ Test comment deleted');
            }
            
            return true;
        } else {
            console.log('⚠️ No clients found in NocoDB');
            return false;
        }
    } catch (error) {
        console.error('❌ Comment creation test failed:', error);
        return false;
    }
}

// Test 5: Check NocoDB table structure
async function checkNocoDBTableStructure() {
    try {
        console.log('🔧 Checking NocoDB table structure...');
        
        // Test different collections to understand the structure
        const collections = ['companies', 'clients', 'client_comments', 'quotes', 'products'];
        
        for (const collection of collections) {
            try {
                const response = await window.apiClient.getRecords(collection, { perPage: 1 });
                console.log(`✅ ${collection} table structure:`, {
                    hasList: !!response.list,
                    hasItems: !!response.items,
                    isArray: Array.isArray(response),
                    sampleRecord: response.list?.[0] || response.items?.[0] || response[0]
                });
            } catch (error) {
                console.log(`❌ ${collection} table not accessible:`, error.message);
            }
        }
        
        return true;
    } catch (error) {
        console.error('❌ Table structure check failed:', error);
        return false;
    }
}

// Run all tests
async function runAllTests() {
    console.log('\n🔧 Running NocoDB Configuration Tests...');
    
    const results = {
        envVars: await testEnvironmentVariables(),
        connectivity: await testNocoDBConnectivity(),
        clientExists: await testClientInNocoDB(),
        commentCreation: await testCommentCreationWithValidClient(),
        tableStructure: await checkNocoDBTableStructure()
    };
    
    console.log('\n📊 Test Results Summary:');
    console.log('=====================================');
    Object.entries(results).forEach(([test, result]) => {
        console.log(`${result ? '✅' : '❌'} ${test}: ${result ? 'PASSED' : 'FAILED'}`);
    });
    
    console.log('\n🔍 Analysis:');
    if (!results.envVars) {
        console.log('❌ NocoDB environment variables are not properly configured');
        console.log('💡 Check your .env file and ensure NOCODB_URL, NOCODB_API_KEY, and NOCODB_PROJECT_ID are set');
    }
    
    if (!results.connectivity) {
        console.log('❌ Cannot connect to NocoDB');
        console.log('💡 Check your NocoDB URL and API key');
    }
    
    if (!results.clientExists) {
        console.log('❌ Client 47 does not exist in NocoDB');
        console.log('💡 The client exists in PocketBase but not in NocoDB');
        console.log('💡 You need to migrate the client data to NocoDB or use PocketBase for this client');
    }
    
    if (!results.commentCreation) {
        console.log('❌ Comment creation is failing');
        console.log('💡 This could be due to missing client in NocoDB or incorrect field mappings');
    }
    
    if (results.envVars && results.connectivity && !results.clientExists) {
        console.log('\n🎯 RECOMMENDATION:');
        console.log('The issue is that client 47 exists in PocketBase but not in NocoDB.');
        console.log('You have two options:');
        console.log('1. Migrate client 47 to NocoDB');
        console.log('2. Use PocketBase for clients that don\'t exist in NocoDB');
        console.log('3. Create a new client in NocoDB and use that for testing');
    }
}

// Run the tests
runAllTests();
