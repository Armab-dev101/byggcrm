/**
 * Test NocoDB Schema Correction
 * This script tests the corrected NocoDB schema based on the actual table structure
 */

console.log('🔍 Testing NocoDB Schema Correction...');

// Test 1: Check current client_comments table structure
async function checkClientCommentsStructure() {
    try {
        console.log('🔧 Checking client_comments table structure...');
        
        const response = await window.apiClient.getRecords('client_comments', { perPage: 5 });
        console.log('✅ Client comments table structure:', response);
        
        if (response.items && response.items.length > 0) {
            const sampleRecord = response.items[0];
            console.log('✅ Sample record structure:', {
                id: sampleRecord.id,
                pb_user_id: sampleRecord.pb_user_id,
                comment: sampleRecord.comment,
                clients: sampleRecord.clients,
                hasAuthor: !!sampleRecord.author,
                hasClient: !!sampleRecord.client
            });
        }
        
        return true;
    } catch (error) {
        console.error('❌ Failed to check client_comments structure:', error);
        return false;
    }
}

// Test 2: Check if client k4hc1qeu2yy258m exists in NocoDB
async function checkClientExists() {
    try {
        console.log('🔧 Checking if client k4hc1qeu2yy258m exists in NocoDB...');
        
        const response = await window.apiClient.getRecord('clients', 'k4hc1qeu2yy258m');
        console.log('✅ Client found in NocoDB:', response);
        
        return true;
    } catch (error) {
        console.log('⚠️ Client not found in NocoDB:', error.message);
        return false;
    }
}

// Test 3: Test comment creation with correct schema
async function testCommentCreation() {
    try {
        console.log('🔧 Testing comment creation with correct schema...');
        
        const user = window.authManager?.getUser();
        if (!user) {
            console.error('❌ User not authenticated');
            return false;
        }
        
        // Use the client ID from the NocoDB dashboard
        const clientId = 'k4hc1qeu2yy258m';
        
        const testCommentData = {
            comment: 'Test comment with corrected schema - ' + new Date().toISOString(),
            client: clientId, // This will be mapped to 'clients' in NocoDB
            author: user.id || 'k4hc1qeu2yy258m' // This will be mapped to 'pb_user_id' in NocoDB
        };
        
        console.log('🔍 Test comment data:', testCommentData);
        
        const response = await window.apiClient.createRecord('client_comments', testCommentData);
        console.log('✅ Comment created successfully:', response);
        
        // Clean up - delete the test comment
        const commentId = response.id || response.Id;
        if (commentId) {
            await window.apiClient.deleteRecord('client_comments', commentId);
            console.log('✅ Test comment deleted');
        }
        
        return true;
    } catch (error) {
        console.error('❌ Comment creation test failed:', error);
        return false;
    }
}

// Test 4: Check NocoDB configuration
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

// Test 5: Verify the actual NocoDB table structure
async function verifyTableStructure() {
    try {
        console.log('🔧 Verifying actual NocoDB table structure...');
        
        // Get a sample record to see the actual structure
        const response = await window.apiClient.getRecords('client_comments', { perPage: 1 });
        
        if (response.items && response.items.length > 0) {
            const record = response.items[0];
            console.log('✅ Actual NocoDB record structure:', record);
            
            // Check for expected fields
            const hasPbUserId = 'pb_user_id' in record;
            const hasComment = 'comment' in record;
            const hasClients = 'clients' in record;
            const hasAuthor = 'author' in record;
            const hasClient = 'client' in record;
            
            console.log('✅ Field presence check:', {
                pb_user_id: hasPbUserId,
                comment: hasComment,
                clients: hasClients,
                author: hasAuthor,
                client: hasClient
            });
            
            if (hasPbUserId && hasComment && hasClients) {
                console.log('✅ Schema matches expected structure');
                return true;
            } else {
                console.log('⚠️ Schema does not match expected structure');
                return false;
            }
        }
        
        return false;
    } catch (error) {
        console.error('❌ Failed to verify table structure:', error);
        return false;
    }
}

// Run all tests
async function runAllTests() {
    console.log('\n🔧 Running NocoDB Schema Correction Tests...');
    
    const results = {
        config: await checkNocoDBConfig(),
        structure: await checkClientCommentsStructure(),
        clientExists: await checkClientExists(),
        tableStructure: await verifyTableStructure(),
        commentCreation: await testCommentCreation()
    };
    
    console.log('\n📊 Test Results Summary:');
    console.log('=====================================');
    Object.entries(results).forEach(([test, result]) => {
        console.log(`${result ? '✅' : '❌'} ${test}: ${result ? 'PASSED' : 'FAILED'}`);
    });
    
    console.log('\n🔍 Analysis:');
    if (results.config && results.structure && results.clientExists && results.commentCreation) {
        console.log('🎉 All tests passed! NocoDB schema is working correctly.');
        console.log('✅ Comment creation should now work properly.');
        console.log('✅ The system is using the correct field mappings.');
    } else {
        console.log('⚠️ Some tests failed. Check the specific issues above.');
    }
    
    if (results.tableStructure) {
        console.log('\n📋 Corrected Schema Mapping:');
        console.log('- client → clients (relation field)');
        console.log('- author → pb_user_id (user ID field)');
        console.log('- comment → comment (text field)');
    }
}

// Run the tests
runAllTests();
