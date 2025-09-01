/**
 * Test Script for Comment Creation Fixes
 */

console.log('🧪 Testing Comment Creation Fixes...');

// Test 1: Check authentication
const user = window.authManager?.getUser();
console.log('✅ User authenticated:', !!user);

// Test 2: Check client ID
const urlParams = new URLSearchParams(window.location.search);
const clientId = urlParams.get('id');
console.log('✅ Client ID from URL:', clientId);

// Test 3: Test comment creation
async function testCommentCreation() {
    try {
        if (!user || !clientId) {
            console.log('⚠️ Skipping comment test - missing user or client ID');
            return;
        }
        
        const testCommentData = {
            client: clientId,
            comment: 'Test comment from automated test - ' + new Date().toISOString(),
            author: user.id,
            company: user.company?.[0] || 'zo05w333j950b76'
        };
        
        console.log('🔍 Creating test comment with data:', testCommentData);
        
        const response = await window.apiClient.createRecord('client_comments', testCommentData);
        console.log('✅ Comment created successfully:', response);
        
        // Clean up
        if (response && response.id) {
            await window.apiClient.deleteRecord('client_comments', response.id);
            console.log('✅ Test comment deleted');
        }
        
    } catch (error) {
        console.error('❌ Comment creation failed:', error);
    }
}

testCommentCreation();
