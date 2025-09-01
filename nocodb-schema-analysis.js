/**
 * NocoDB Schema Analysis and Verification
 * This script analyzes the current field mappings and verifies they match the actual NocoDB database structure
 */

console.log('🔍 Analyzing NocoDB Schema Mappings...');

// Current field mappings from server.js
const currentMappings = {
    quotes: {
        // Current mapping in server.js
        current: {
            title: 'data.title || data.quote_number',
            description: 'data.project_description || data.description',
            status: 'data.status',
            issue_date: 'data.quote_date || data.issue_date',
            expiry_date: 'data.expiry_date',
            expiry_time: 'data.expiry_time',
            currency: 'data.currency',
            subtotal: 'data.total_ex_vat || data.subtotal',
            vat_amount: 'data.vat_amount',
            total_amount: 'data.total_inc_vat || data.total_amount',
            discount_amount: 'data.discount_amount',
            discount_percentage: 'data.discount_percentage',
            notes: 'data.notes',
            terms: 'data.terms_conditions || data.terms',
            line_items: 'data.line_items (JSON string)',
            attachments: 'data.attachments (comma-separated)',
            client_id: 'data.client',
            company_id: 'mapped from data.company',
            pb_user_id: 'k4hc1qeu2yy258m',
            created_by: 'k4hc1qeu2yy258m',
            updated_by: 'k4hc1qeu2yy258m',
            email_sent: 'false',
            email_sent_at: 'null',
            email_opened: 'false',
            email_opened_at: 'null',
            viewed_at: 'null',
            tracking_token: '""',
            last_tracking_token: '""',
            user_agent: '""',
            archived: 'false',
            quote_number: 'data.quote_number'
        },
        // Expected NocoDB schema based on documentation
        expected: {
            quote_number: 'Text (required)',
            title: 'Text',
            description: 'Editor (project_description)',
            status: 'Select (draft, sent, viewed, accepted, rejected)',
            issue_date: 'Date (quote_date)',
            expiry_date: 'Date',
            currency: 'Select (NOK, SEK, DKK, EUR, USD, GB)',
            vat_amount: 'Number',
            total_ex_vat: 'Number (subtotal)',
            total_inc_vat: 'Number (total_amount)',
            line_items: 'JSON',
            company: 'Relation → companies (required)',
            created_by: 'Relation → users (required)',
            viewed_at: 'Date',
            project_description: 'Editor',
            terms_conditions: 'Editor',
            attachments: 'File (multiple)',
            email_sent: 'Bool',
            email_sent_at: 'Date',
            email_opened: 'Bool',
            email_opened_at: 'Date',
            tracking_token: 'Text',
            last_tracking_token: 'Text',
            user_agent: 'Text',
            archived: 'Bool'
        }
    },
    clients: {
        // Current mapping in server.js
        current: {
            name: 'data.name',
            email: 'data.email',
            phone: 'data.phone',
            address: 'data.address',
            status: 'data.status',
            lead_source: 'data.lead_source (validated)',
            company_id: 'data.company',
            companies_id: 'mapped from data.company',
            pb_user_id: 'extracted from auth token'
        },
        // Expected NocoDB schema based on documentation
        expected: {
            name: 'Text (required)',
            email: 'Email (required)',
            phone: 'Text',
            address: 'Text',
            company: 'Relation → companies (required)',
            status: 'Select (new_lead, inspection_requested, inspection_booked, quote_sent, quote_accepted, job_completed, no_reply, not_interested)',
            lead_source: 'Select (website, facebook, google_ads, referral, word_of_mouth, cold_call, other)',
            facebook_campaign_id: 'Text',
            facebook_lead_id: 'Text',
            facebook_page_id: 'Text',
            facebook_adset_id: 'Text',
            facebook_ad_id: 'Text',
            archived: 'Bool'
        }
    },
    client_comments: {
        // Current mapping in server.js
        current: {
            comment: 'data.comment',
            client_id: 'data.client',
            author_id: 'data.author',
            company_id: 'data.company',
            pb_user_id: 'k4hc1qeu2yy258m',
            created_by: 'k4hc1qeu2yy258m',
            updated_by: 'k4hc1qeu2yy258m'
        },
        // Expected NocoDB schema based on documentation
        expected: {
            comment: 'Editor (required)',
            client: 'Relation → clients (required)',
            author: 'Relation → users (required)'
        }
    }
};

// Analysis function
function analyzeSchemaMappings() {
    console.log('\n📊 NocoDB Schema Analysis Results:');
    console.log('=====================================');
    
    Object.keys(currentMappings).forEach(collection => {
        console.log(`\n🔍 ${collection.toUpperCase()} Collection:`);
        console.log('-------------------------------------');
        
        const mapping = currentMappings[collection];
        const current = mapping.current;
        const expected = mapping.expected;
        
        console.log('✅ Current Mappings:');
        Object.keys(current).forEach(field => {
            console.log(`   ${field}: ${current[field]}`);
        });
        
        console.log('\n📋 Expected Schema:');
        Object.keys(expected).forEach(field => {
            console.log(`   ${field}: ${expected[field]}`);
        });
        
        // Check for mismatches
        const currentFields = Object.keys(current);
        const expectedFields = Object.keys(expected);
        
        const missingInCurrent = expectedFields.filter(field => !currentFields.includes(field));
        const extraInCurrent = currentFields.filter(field => !expectedFields.includes(field));
        
        if (missingInCurrent.length > 0) {
            console.log('\n⚠️ Missing fields in current mapping:');
            missingInCurrent.forEach(field => {
                console.log(`   ❌ ${field}: ${expected[field]}`);
            });
        }
        
        if (extraInCurrent.length > 0) {
            console.log('\n⚠️ Extra fields in current mapping:');
            extraInCurrent.forEach(field => {
                console.log(`   ⚠️ ${field}: ${current[field]}`);
            });
        }
        
        if (missingInCurrent.length === 0 && extraInCurrent.length === 0) {
            console.log('\n✅ Schema mapping is correct!');
        }
    });
}

// Field mapping recommendations
function generateMappingRecommendations() {
    console.log('\n🔧 Field Mapping Recommendations:');
    console.log('==================================');
    
    console.log('\n📝 QUOTES Collection Fixes:');
    console.log('1. Remove extra fields: pb_user_id, created_by, updated_by (not in NocoDB schema)');
    console.log('2. Fix field names:');
    console.log('   - description → project_description');
    console.log('   - issue_date → quote_date');
    console.log('   - subtotal → total_ex_vat');
    console.log('   - total_amount → total_inc_vat');
    console.log('   - terms → terms_conditions');
    console.log('3. Fix relation fields:');
    console.log('   - client_id → client (relation)');
    console.log('   - company_id → company (relation)');
    
    console.log('\n👥 CLIENTS Collection Fixes:');
    console.log('1. Remove extra fields: company_id, companies_id, pb_user_id (not in NocoDB schema)');
    console.log('2. Fix relation fields:');
    console.log('   - company_id → company (relation)');
    console.log('3. Add missing fields: archived (Bool)');
    
    console.log('\n💬 CLIENT_COMMENTS Collection Fixes:');
    console.log('1. Remove extra fields: company_id, pb_user_id, created_by, updated_by (not in NocoDB schema)');
    console.log('2. Fix relation fields:');
    console.log('   - client_id → client (relation)');
    console.log('   - author_id → author (relation)');
}

// Run analysis
analyzeSchemaMappings();
generateMappingRecommendations();

console.log('\n🚀 Next Steps:');
console.log('1. Update server.js field mappings to match NocoDB schema');
console.log('2. Test quote creation with corrected mappings');
console.log('3. Verify data appears correctly in NocoDB dashboard');
console.log('4. Update frontend to handle NocoDB response format');
