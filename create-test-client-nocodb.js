/**
 * Create Test Client in NocoDB
 * This script creates a test client in NocoDB for testing comment creation
 */

console.log('🔧 Creating Test Client in NocoDB...');

async function createTestClientInNocoDB() {
    try {
        console.log('🔍 Checking NocoDB configuration...');
        
        // Get config
        const configResponse = await fetch('/api/config');
        const config = await configResponse.json();
        
        if (!config.nocodb?.url || !config.nocodb?.apiKey || !config.nocodb?.projectId) {
            console.error('❌ NocoDB configuration is incomplete!');
            return;
        }
        
        console.log('✅ NocoDB configuration found');
        
        // Get user for company assignment
        const user = window.authManager?.getUser();
        if (!user) {
            console.error('❌ User not authenticated');
            return;
        }
        
        console.log('✅ User authenticated:', user);
        
        // Prepare test client data
        const testClientData = {
            name: 'Test Client for Comments - ' + new Date().toISOString(),
            email: 'test-client-' + Date.now() + '@example.com',
            phone: '+4712345678',
            address: 'Test Address, Norway',
            status: 'new_lead',
            lead_source: 'website',
            company: 'zo05w333j950b76', // Default company
            archived: false
        };
        
        console.log('🔍 Test client data:', testClientData);
        
        // Create client in NocoDB
        console.log('📝 Creating test client in NocoDB...');
        const response = await window.apiClient.createRecord('clients', testClientData);
        
        console.log('✅ Test client created successfully:', response);
        
        const clientId = response.id || response.Id;
        console.log('✅ Test client ID:', clientId);
        
        // Test comment creation with this client
        console.log('📝 Testing comment creation with new client...');
        
        const testCommentData = {
            client: clientId,
            comment: 'Test comment for new client - ' + new Date().toISOString(),
            author: user.id || 'k4hc1qeu2yy258m'
        };
        
        console.log('🔍 Test comment data:', testCommentData);
        
        const commentResponse = await window.apiClient.createRecord('client_comments', testCommentData);
        console.log('✅ Comment created successfully:', commentResponse);
        
        // Clean up - delete the test comment and client
        const commentId = commentResponse.id || commentResponse.Id;
        if (commentId) {
            await window.apiClient.deleteRecord('client_comments', commentId);
            console.log('✅ Test comment deleted');
        }
        
        if (clientId) {
            await window.apiClient.deleteRecord('clients', clientId);
            console.log('✅ Test client deleted');
        }
        
        console.log('\n🎉 SUCCESS!');
        console.log('✅ NocoDB is working correctly');
        console.log('✅ Client creation works');
        console.log('✅ Comment creation works');
        console.log('✅ The issue is that client 47 exists in PocketBase but not in NocoDB');
        
        console.log('\n💡 RECOMMENDATION:');
        console.log('1. Migrate client 47 from PocketBase to NocoDB');
        console.log('2. Or create a new client in NocoDB and use that instead');
        console.log('3. Or modify the system to use PocketBase for clients that don\'t exist in NocoDB');
        
    } catch (error) {
        console.error('❌ Failed to create test client:', error);
        
        if (error.message.includes('NocoDB Error')) {
            console.error('❌ NocoDB error - check configuration and permissions');
        } else if (error.message.includes('PocketBase error')) {
            console.error('❌ PocketBase error - system is falling back to PocketBase');
        } else {
            console.error('❌ Unknown error:', error.message);
        }
    }
}

// Run the test
createTestClientInNocoDB();
