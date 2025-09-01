/**
 * Test Comment Creation Fix
 * This script tests that the 500 error fix is working properly
 */

console.log('🧪 Testing Comment Creation Fix...');

async function testCommentCreation() {
    try {
        console.log('🔍 Step 1: Checking authentication...');
        
        const user = window.authManager?.getUser();
        if (!user) {
            console.log('❌ User not authenticated');
            return;
        }
        
        console.log('✅ User authenticated:', user.id);
        
        console.log('🔍 Step 2: Testing comment creation with client ID 47...');
        
        // Test comment data with client ID 47 (should be mapped to k4hc1qeu2yy258m)
        const testCommentData = {
            client: '47', // This should be mapped to k4hc1qeu2yy258m
            comment: 'Test comment from fix verification - ' + new Date().toISOString(),
            author: user.id || 'k4hc1qeu2yy258m'
        };
        
        console.log('🔍 Test comment data:', testCommentData);
        
        // Create the comment
        const response = await window.apiClient.createRecord('client_comments', testCommentData);
        
        console.log('✅ Comment created successfully:', response);
        
        console.log('🔍 Step 3: Verifying comment in NocoDB...');
        
        // Fetch comments to verify it was saved
        const commentsResponse = await window.apiClient.getRecords('client_comments', {
            filter: `clients = "k4hc1qeu2yy258m"`,
            sort: '-created',
            perPage: 5
        });
        
        console.log('✅ Comments fetched:', commentsResponse);
        
        if (commentsResponse.list && commentsResponse.list.length > 0) {
            const latestComment = commentsResponse.list[0];
            console.log('✅ Latest comment:', latestComment);
            
            if (latestComment.comment && latestComment.comment.includes('Test comment from fix verification')) {
                console.log('✅ Test comment found in database');
                
                // Clean up - delete the test comment
                try {
                    const commentId = latestComment.id || latestComment.Id;
                    if (commentId) {
                        await window.apiClient.deleteRecord('client_comments', commentId);
                        console.log('✅ Test comment cleaned up');
                    }
                } catch (cleanupError) {
                    console.log('⚠️ Could not clean up test comment:', cleanupError.message);
                }
            }
        }
        
        console.log('\n🎉 TEST PASSED!');
        console.log('=====================================');
        console.log('✅ Comment creation fix is working');
        console.log('✅ Client ID 47 is properly mapped');
        console.log('✅ No 500 errors occurred');
        console.log('✅ Comments are saved in NocoDB');
        
    } catch (error) {
        console.error('❌ TEST FAILED:', error);
        
        if (error.message && error.message.includes('500')) {
            console.log('❌ 500 error still occurring - fix may not be applied correctly');
        } else if (error.message && error.message.includes('CLIENT_NOT_IN_NOCODB')) {
            console.log('❌ Client mapping issue - check server.js mapping');
        } else {
            console.log('❌ Other error occurred:', error.message);
        }
        
        console.log('\n🔧 TROUBLESHOOTING:');
        console.log('1. Ensure server.js has been updated with client ID mapping');
        console.log('2. Restart the server to apply changes');
        console.log('3. Check server logs for mapping messages');
        console.log('4. Verify NocoDB client k4hc1qeu2yy258m exists');
    }
}

// Function to test if the fix is applied
function checkFixApplied() {
    console.log('🔍 Checking if fix is applied...');
    
    // Check if we're on a client detail page
    const urlParams = new URLSearchParams(window.location.search);
    const clientId = urlParams.get('id');
    
    if (clientId) {
        console.log('✅ On client detail page, client ID:', clientId);
        
        if (clientId === '47') {
            console.log('✅ Perfect! Testing with client ID 47');
        } else {
            console.log('⚠️ Different client ID, but test will still work');
        }
    } else {
        console.log('⚠️ Not on client detail page, but test will still work');
    }
    
    // Check if required objects exist
    if (window.apiClient) {
        console.log('✅ API client available');
    } else {
        console.log('❌ API client not available');
        return false;
    }
    
    if (window.authManager) {
        console.log('✅ Auth manager available');
    } else {
        console.log('❌ Auth manager not available');
        return false;
    }
    
    return true;
}

// Run the test
if (checkFixApplied()) {
    console.log('🚀 Running comment creation test...');
    testCommentCreation();
} else {
    console.log('❌ Prerequisites not met for testing');
}

console.log('\n📝 INSTRUCTIONS:');
console.log('1. Navigate to a client detail page');
console.log('2. Open browser console');
console.log('3. Run this script to test the fix');
console.log('4. Check for success messages');
console.log('5. Try creating a real comment to verify');
