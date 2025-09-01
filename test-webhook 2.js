/**
 * Test script to demonstrate webhook data sent to n8n
 * This shows exactly what your n8n webhook will receive
 */

const webhookUrl = process.env.REGISTRATION_WEBHOOK_URL || 'https://base-n8n.fzpulp.easypanel.host/webhook/new-user-register';

// Sample data that will be sent to your n8n webhook
const webhookData = {
    event: 'user_registered',
    timestamp: new Date().toISOString(),
    user: {
        id: 'u62f5632o744263',
        name: 'N8N Test User',
        email: 'n8ntest@example.com',
        user_type: 'owner',
        language: 'norwegian',
        currency: 'NOK',
        created: '2025-01-24T16:53:56.851Z'
    },
    company: {
        id: 'comp123',
        name: 'N8N Test Company',
        organization_number: '123456789',
        city: 'Oslo'
    },
    registration_source: 'web_form',
    user_agent: 'Mozilla/5.0 (Test Browser)'
};

console.log('🔗 Testing webhook to n8n...');
console.log('📤 Webhook URL:', webhookUrl);
console.log('📤 Data being sent:');
console.log(JSON.stringify(webhookData, null, 2));

// Uncomment below to actually send test data to your n8n webhook
/*
fetch(webhookUrl, {
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'ByggCRM-Registration-Webhook/1.0'
    },
    body: JSON.stringify(webhookData)
})
.then(response => {
    console.log('✅ Webhook response status:', response.status);
    return response.text();
})
.then(data => {
    console.log('✅ Webhook response:', data);
})
.catch(error => {
    console.error('❌ Webhook error:', error);
});
*/ 