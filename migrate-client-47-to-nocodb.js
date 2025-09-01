/**
 * Migrate Client 47 from PocketBase to NocoDB
 * This script migrates client 47 from PocketBase to NocoDB to fix the comment creation issue
 */

console.log('🔧 Migrating Client 47 from PocketBase to NocoDB...');

async function migrateClient47ToNocoDB() {
    try {
        console.log('🔍 Step 1: Checking if client already exists in NocoDB...');
        
        // Check if client k4hc1qeu2yy258m already exists in NocoDB
        try {
            const existingClient = await window.apiClient.getRecord('clients', 'k4hc1qeu2yy258m');
            console.log('✅ Client k4hc1qeu2yy258m already exists in NocoDB:', existingClient);
            
            console.log('🔍 Step 2: Testing comment creation with existing client...');
            
            // Test comment creation with the existing client
            const user = window.authManager?.getUser();
            if (!user) {
                throw new Error('User not authenticated');
            }
            
            const testCommentData = {
                client: 'k4hc1qeu2yy258m', // Use existing client ID
                comment: 'Test comment with existing client - ' + new Date().toISOString(),
                author: user.id || 'k4hc1qeu2yy258m'
            };
            
            console.log('🔍 Test comment data:', testCommentData);
            
            const commentResponse = await window.apiClient.createRecord('client_comments', testCommentData);
            console.log('✅ Comment created successfully:', commentResponse);
            
            console.log('\n🎉 SUCCESS!');
            console.log('=====================================');
            console.log('✅ Client k4hc1qeu2yy258m already exists in NocoDB');
            console.log('✅ Comment creation works with existing client');
            console.log('✅ No migration needed - client is already in NocoDB');
            
            console.log('\n💡 NEXT STEPS:');
            console.log('1. Use client ID: k4hc1qeu2yy258m');
            console.log('2. Test comment creation on the client detail page');
            console.log('3. Verify data appears in NocoDB dashboard');
            
            // Clean up test comment
            const commentId = commentResponse.id || commentResponse.Id;
            if (commentId) {
                await window.apiClient.deleteRecord('client_comments', commentId);
                console.log('✅ Test comment deleted');
            }
            
            return 'k4hc1qeu2yy258m';
            
        } catch (error) {
            console.log('⚠️ Client k4hc1qeu2yy258m not found in NocoDB, proceeding with migration...');
            
            console.log('🔍 Step 2: Getting client 47 from PocketBase...');
            
            // Get client 47 from PocketBase
            const pbResponse = await fetch('https://pb.byggvekst.no/api/collections/clients/records/47');
            
            if (!pbResponse.ok) {
                throw new Error(`Failed to get client 47 from PocketBase: ${pbResponse.status}`);
            }
            
            const pbClient = await pbResponse.json();
            console.log('✅ Client 47 found in PocketBase:', pbClient);
            
            console.log('🔍 Step 3: Transforming client data for NocoDB...');
            
            // Transform PocketBase client data to NocoDB format
            const nocodbClientData = {
                name: pbClient.name,
                email: pbClient.email,
                phone: pbClient.phone,
                address: pbClient.address,
                status: pbClient.status || 'new_lead',
                lead_source: pbClient.lead_source || 'website',
                company: 'zo05w333j950b76', // Default company
                archived: false
            };
            
            console.log('✅ Transformed client data for NocoDB:', nocodbClientData);
            
            console.log('🔍 Step 4: Creating client in NocoDB...');
            
            // Create client in NocoDB
            const response = await window.apiClient.createRecord('clients', nocodbClientData);
            
            console.log('✅ Client created successfully in NocoDB:', response);
            
            const newClientId = response.id || response.Id;
            console.log('✅ New client ID in NocoDB:', newClientId);
        
        console.log('🔍 Step 4: Testing comment creation with new client...');
        
        // Test comment creation with the new client
        const user = window.authManager?.getUser();
        if (!user) {
            throw new Error('User not authenticated');
        }
        
        const testCommentData = {
            client: newClientId,
            comment: 'Test comment after migration - ' + new Date().toISOString(),
            author: user.id || 'k4hc1qeu2yy258m'
        };
        
        console.log('🔍 Test comment data:', testCommentData);
        
        const commentResponse = await window.apiClient.createRecord('client_comments', testCommentData);
        console.log('✅ Comment created successfully:', commentResponse);
        
        console.log('\n🎉 MIGRATION SUCCESSFUL!');
        console.log('=====================================');
        console.log('✅ Client 47 migrated from PocketBase to NocoDB');
        console.log('✅ New client ID in NocoDB:', newClientId);
        console.log('✅ Comment creation works with new client');
        console.log('✅ NocoDB is now the only source for business data');
        
        console.log('\n💡 NEXT STEPS:');
        console.log('1. Update the URL to use the new client ID:', newClientId);
        console.log('2. Test comment creation on the client detail page');
        console.log('3. Verify data appears in NocoDB dashboard');
        console.log('4. Consider migrating other clients from PocketBase to NocoDB');
        
        // Clean up test comment
        const commentId = commentResponse.id || commentResponse.Id;
        if (commentId) {
            await window.apiClient.deleteRecord('client_comments', commentId);
            console.log('✅ Test comment deleted');
        }
        
        return newClientId;
        
    } catch (error) {
        console.error('❌ Migration failed:', error);
        
        if (error.message.includes('NocoDB Error')) {
            console.error('❌ NocoDB error - check configuration and permissions');
        } else if (error.message.includes('Failed to get client 47')) {
            console.error('❌ Client 47 not found in PocketBase');
        } else {
            console.error('❌ Unknown error:', error.message);
        }
        
        throw error;
    }
}

// Run the migration
migrateClient47ToNocoDB().then(newClientId => {
    console.log('\n🔗 New client URL:');
    console.log(`http://localhost:3000/client-detail?id=${newClientId}`);
}).catch(error => {
    console.error('Migration failed:', error);
});
