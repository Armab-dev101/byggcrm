/**
 * Create Sample Data in NocoDB - Fixed Version
 * This script creates sample data in the ByggCRM NocoDB database using correct headers
 */

const fetch = require('node-fetch');

console.log('🔧 Creating Sample Data in NocoDB (ByggCRM) - Fixed Version...');

// NocoDB configuration from env.example
const NOCODB_CONFIG = {
    url: 'https://base-byggcrm-nocodb.fzpulp.easypanel.host',
    apiKey: '8_5RNssxSyqMjKVSE-IOmbHc2uwnbTfxXywYBgmv',
    projectId: 'p05l5547hv52dej'
};

async function createSampleData() {
    try {
        console.log('🔍 Step 1: Testing NocoDB connection...');
        
        // Test connection first
        const testUrl = `${NOCODB_CONFIG.url}/api/v1/db/data/v1/${NOCODB_CONFIG.projectId}/clients?limit=1`;
        const testResponse = await fetch(testUrl, {
            headers: {
                'xc-token': NOCODB_CONFIG.apiKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (testResponse.ok) {
            console.log('✅ NocoDB connection successful');
        } else {
            console.log(`❌ NocoDB connection failed: ${testResponse.status}`);
            const errorText = await testResponse.text();
            console.log(`Error details: ${errorText}`);
            return;
        }
        
        console.log('\n🔍 Step 2: Creating sample products...');
        
        const sampleProducts = [
            {
                name: 'Construction Labor',
                description: 'General construction labor services',
                cost_price: 800,
                markup_type: 'percent',
                markup_value: 25,
                vat_rate: 25,
                price: 1000,
                unit_type: 'hours',
                discount: 0,
                company_id: 'zo05w333j950b76',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            },
            {
                name: 'Electrical Work',
                description: 'Electrical installation and maintenance',
                cost_price: 1200,
                markup_type: 'percent',
                markup_value: 30,
                vat_rate: 25,
                price: 1560,
                unit_type: 'hours',
                discount: 0,
                company_id: 'zo05w333j950b76',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            },
            {
                name: 'Plumbing Services',
                description: 'Plumbing installation and repair',
                cost_price: 1000,
                markup_type: 'percent',
                markup_value: 25,
                vat_rate: 25,
                price: 1250,
                unit_type: 'hours',
                discount: 0,
                company_id: 'zo05w333j950b76',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            },
            {
                name: 'Cement',
                description: 'High-quality construction cement',
                cost_price: 50,
                markup_type: 'percent',
                markup_value: 20,
                vat_rate: 25,
                price: 60,
                unit_type: 'bags',
                discount: 0,
                company_id: 'zo05w333j950b76',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            },
            {
                name: 'Steel Beams',
                description: 'Structural steel beams for construction',
                cost_price: 2000,
                markup_type: 'percent',
                markup_value: 15,
                vat_rate: 25,
                price: 2300,
                unit_type: 'pieces',
                discount: 0,
                company_id: 'zo05w333j950b76',
                pb_user_id: 'k4hc1qeu2yy258m',
                created_by: 'k4hc1qeu2yy258m',
                updated_by: 'k4hc1qeu2yy258m'
            }
        ];
        
        const productsUrl = `${NOCODB_CONFIG.url}/api/v1/db/data/v1/${NOCODB_CONFIG.projectId}/products`;
        let productsCreated = 0;
        
        for (const product of sampleProducts) {
            try {
                const response = await fetch(productsUrl, {
                    method: 'POST',
                    headers: {
                        'xc-token': NOCODB_CONFIG.apiKey,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(product)
                });
                
                if (response.ok) {
                    const result = await response.json();
                    console.log(`✅ Created product: ${product.name}`);
                    productsCreated++;
                } else {
                    const errorText = await response.text();
                    console.log(`❌ Failed to create product ${product.name}: ${response.status} - ${errorText}`);
                }
            } catch (error) {
                console.log(`❌ Error creating product ${product.name}: ${error.message}`);
            }
        }
        
        console.log(`\n📊 Products created: ${productsCreated}/${sampleProducts.length}`);
        
        console.log('\n🔍 Step 3: Creating sample quotes...');
        
        const sampleQuotes = [
            {
                quote_number: 'Q-2024-001',
                title: 'House Renovation Project',
                project_description: 'Complete renovation of residential property including kitchen and bathroom updates',
                terms_conditions: 'Payment terms: 50% upfront, 50% upon completion. Warranty: 2 years on all work.',
                status: 'draft',
                quote_date: new Date().toISOString().split('T')[0],
                expiry_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                currency: 'NOK',
                vat_amount: 25,
                total_ex_vat: 50000,
                total_inc_vat: 62500,
                line_items: JSON.stringify([
                    {
                        description: 'Kitchen renovation',
                        quantity: 1,
                        unit_price: 30000,
                        vat_rate: 25
                    },
                    {
                        description: 'Bathroom renovation',
                        quantity: 1,
                        unit_price: 20000,
                        vat_rate: 25
                    }
                ]),
                attachments: '',
                email_sent: false,
                email_sent_at: null,
                email_opened: false,
                email_opened_at: null,
                viewed_at: null,
                tracking_token: '',
                last_tracking_token: '',
                user_agent: '',
                archived: false,
                client: 'k4hc1qeu2yy258m',
                company: 'zo05w333j950b76',
                created_by: 'k4hc1qeu2yy258m'
            },
            {
                quote_number: 'Q-2024-002',
                title: 'Office Building Construction',
                project_description: 'New office building construction with modern amenities',
                terms_conditions: 'Payment terms: 30% upfront, 40% at 50% completion, 30% upon final inspection.',
                status: 'sent',
                quote_date: new Date().toISOString().split('T')[0],
                expiry_date: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
                currency: 'NOK',
                vat_amount: 25,
                total_ex_vat: 250000,
                total_inc_vat: 312500,
                line_items: JSON.stringify([
                    {
                        description: 'Foundation work',
                        quantity: 1,
                        unit_price: 50000,
                        vat_rate: 25
                    },
                    {
                        description: 'Structural framework',
                        quantity: 1,
                        unit_price: 100000,
                        vat_rate: 25
                    },
                    {
                        description: 'Interior finishing',
                        quantity: 1,
                        unit_price: 100000,
                        vat_rate: 25
                    }
                ]),
                attachments: '',
                email_sent: true,
                email_sent_at: new Date().toISOString(),
                email_opened: false,
                email_opened_at: null,
                viewed_at: null,
                tracking_token: 'track_' + Date.now(),
                last_tracking_token: '',
                user_agent: '',
                archived: false,
                client: 'k4hc1qeu2yy258m',
                company: 'zo05w333j950b76',
                created_by: 'k4hc1qeu2yy258m'
            }
        ];
        
        const quotesUrl = `${NOCODB_CONFIG.url}/api/v1/db/data/v1/${NOCODB_CONFIG.projectId}/quotes`;
        let quotesCreated = 0;
        
        for (const quote of sampleQuotes) {
            try {
                const response = await fetch(quotesUrl, {
                    method: 'POST',
                    headers: {
                        'xc-token': NOCODB_CONFIG.apiKey,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(quote)
                });
                
                if (response.ok) {
                    const result = await response.json();
                    console.log(`✅ Created quote: ${quote.quote_number} - ${quote.title}`);
                    quotesCreated++;
                } else {
                    const errorText = await response.text();
                    console.log(`❌ Failed to create quote ${quote.quote_number}: ${response.status} - ${errorText}`);
                }
            } catch (error) {
                console.log(`❌ Error creating quote ${quote.quote_number}: ${error.message}`);
            }
        }
        
        console.log(`\n📊 Quotes created: ${quotesCreated}/${sampleQuotes.length}`);
        
        console.log('\n🔍 Step 4: Verifying data creation...');
        
        // Verify products
        const productsResponse = await fetch(productsUrl, {
            headers: {
                'xc-token': NOCODB_CONFIG.apiKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (productsResponse.ok) {
            const productsData = await productsResponse.json();
            console.log(`✅ Total products in NocoDB: ${productsData.list?.length || 0}`);
        }
        
        // Verify quotes
        const quotesResponse = await fetch(quotesUrl, {
            headers: {
                'xc-token': NOCODB_CONFIG.apiKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (quotesResponse.ok) {
            const quotesData = await quotesResponse.json();
            console.log(`✅ Total quotes in NocoDB: ${quotesData.list?.length || 0}`);
        }
        
        console.log('\n🎉 SAMPLE DATA CREATION COMPLETE!');
        console.log('=====================================');
        console.log('✅ Sample products created');
        console.log('✅ Sample quotes created');
        console.log('\n💡 NEXT STEPS:');
        console.log('1. Test the products page - should now show products');
        console.log('2. Test the quotes page - should now show quotes');
        console.log('3. Test quote creation with products');
        console.log('4. Verify all functionality works correctly');
        
    } catch (error) {
        console.error('❌ Sample data creation failed:', error);
    }
}

// Run the sample data creation
createSampleData();
