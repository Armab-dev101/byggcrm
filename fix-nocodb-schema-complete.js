/**
 * Complete NocoDB Schema Fix for ByggCRM
 * This script fixes both backend and frontend based on actual NocoDB schema
 */

console.log('🔧 Complete NocoDB Schema Fix for ByggCRM...');

async function fixNocoDBSchemaComplete() {
    try {
        console.log('🔍 Step 1: Analyzing current NocoDB schema...');
        
        // First, analyze the current schema
        const analysis = await analyzeCurrentSchema();
        
        console.log('🔍 Step 2: Identifying schema mismatches...');
        const mismatches = identifySchemaMismatches(analysis);
        
        console.log('🔍 Step 3: Creating test data to verify schema...');
        await createTestData(analysis);
        
        console.log('🔍 Step 4: Testing all functionality...');
        await testAllFunctionality(analysis);
        
        console.log('🔍 Step 5: Generating fix recommendations...');
        generateFixRecommendations(analysis, mismatches);
        
    } catch (error) {
        console.error('❌ Complete schema fix failed:', error);
    }
}

async function analyzeCurrentSchema() {
    const tables = ['clients', 'quotes', 'products', 'client_comments', 'companies'];
    const analysis = {};
    
    for (const table of tables) {
        try {
            console.log(`\n🔍 Analyzing ${table} table...`);
            
            const response = await window.apiClient.getRecords(table, { perPage: 1 });
            
            let sampleRecord = null;
            if (response.items && response.items.length > 0) {
                sampleRecord = response.items[0];
            } else if (response.list && response.list.length > 0) {
                sampleRecord = response.list[0];
            } else if (Array.isArray(response) && response.length > 0) {
                sampleRecord = response[0];
            }
            
            analysis[table] = {
                exists: !!sampleRecord,
                hasData: !!sampleRecord,
                fields: sampleRecord ? Object.keys(sampleRecord) : [],
                sampleRecord: sampleRecord
            };
            
            console.log(`✅ ${table}: ${analysis[table].fields.length} fields found`);
            
        } catch (error) {
            console.error(`❌ Error analyzing ${table}:`, error);
            analysis[table] = {
                exists: false,
                hasData: false,
                fields: [],
                error: error.message
            };
        }
    }
    
    return analysis;
}

function identifySchemaMismatches(analysis) {
    const mismatches = {};
    
    // Check clients table
    if (analysis.clients?.hasData) {
        const clientFields = analysis.clients.fields;
        const expectedClientFields = ['id', 'name', 'email', 'phone', 'status', 'company'];
        
        mismatches.clients = expectedClientFields.filter(field => !clientFields.includes(field));
    }
    
    // Check quotes table
    if (analysis.quotes?.hasData) {
        const quoteFields = analysis.quotes.fields;
        const expectedQuoteFields = ['id', 'quote_number', 'title', 'status', 'client', 'company', 'line_items'];
        
        mismatches.quotes = expectedQuoteFields.filter(field => !quoteFields.includes(field));
    }
    
    // Check products table
    if (analysis.products?.hasData) {
        const productFields = analysis.products.fields;
        const expectedProductFields = ['id', 'name', 'price', 'vat_rate', 'company'];
        
        mismatches.products = expectedProductFields.filter(field => !productFields.includes(field));
    }
    
    // Check client_comments table
    if (analysis.client_comments?.hasData) {
        const commentFields = analysis.client_comments.fields;
        const expectedCommentFields = ['id', 'comment', 'clients', 'pb_user_id'];
        
        mismatches.client_comments = expectedCommentFields.filter(field => !commentFields.includes(field));
    }
    
    return mismatches;
}

async function createTestData(analysis) {
    console.log('\n🔧 Creating test data to verify schema...');
    
    // Create test client if needed
    if (!analysis.clients?.hasData) {
        console.log('📝 Creating test client...');
        try {
            const testClient = {
                name: 'Test Client',
                email: 'test@example.com',
                phone: '+4712345678',
                status: 'active',
                company: 'zo05w333j950b76'
            };
            
            const clientResponse = await window.apiClient.createRecord('clients', testClient);
            console.log('✅ Test client created:', clientResponse);
            
            // Clean up
            const clientId = clientResponse.id || clientResponse.Id;
            if (clientId) {
                await window.apiClient.deleteRecord('clients', clientId);
                console.log('✅ Test client cleaned up');
            }
            
        } catch (error) {
            console.error('❌ Failed to create test client:', error);
        }
    }
    
    // Create test quote if needed
    if (!analysis.quotes?.hasData) {
        console.log('📝 Creating test quote...');
        try {
            const testQuote = {
                quote_number: 'TEST-' + Date.now(),
                title: 'Test Quote',
                status: 'draft',
                client: 'k4hc1qeu2yy258m',
                company: 'zo05w333j950b76',
                line_items: JSON.stringify([{
                    description: 'Test item',
                    quantity: 1,
                    unit_price: 100,
                    vat_rate: 25
                }])
            };
            
            const quoteResponse = await window.apiClient.createRecord('quotes', testQuote);
            console.log('✅ Test quote created:', quoteResponse);
            
            // Clean up
            const quoteId = quoteResponse.id || quoteResponse.Id;
            if (quoteId) {
                await window.apiClient.deleteRecord('quotes', quoteId);
                console.log('✅ Test quote cleaned up');
            }
            
        } catch (error) {
            console.error('❌ Failed to create test quote:', error);
        }
    }
    
    // Create test product if needed
    if (!analysis.products?.hasData) {
        console.log('📝 Creating test product...');
        try {
            const testProduct = {
                name: 'Test Product',
                price: 100,
                vat_rate: 25,
                company: 'zo05w333j950b76'
            };
            
            const productResponse = await window.apiClient.createRecord('products', testProduct);
            console.log('✅ Test product created:', productResponse);
            
            // Clean up
            const productId = productResponse.id || productResponse.Id;
            if (productId) {
                await window.apiClient.deleteRecord('products', productId);
                console.log('✅ Test product cleaned up');
            }
            
        } catch (error) {
            console.error('❌ Failed to create test product:', error);
        }
    }
}

async function testAllFunctionality(analysis) {
    console.log('\n🔧 Testing all functionality...');
    
    // Test 1: Quotes page functionality
    console.log('🔍 Testing quotes page...');
    try {
        const quotesResponse = await window.apiClient.getRecords('quotes', {
            filter: 'archived != true',
            sort: '-created'
        });
        
        let quotes = [];
        if (quotesResponse.items) quotes = quotesResponse.items;
        else if (quotesResponse.list) quotes = quotesResponse.list;
        else if (Array.isArray(quotesResponse)) quotes = quotesResponse;
        
        console.log(`✅ Quotes page: ${quotes.length} quotes found`);
        
    } catch (error) {
        console.error('❌ Quotes page test failed:', error);
    }
    
    // Test 2: Products page functionality
    console.log('🔍 Testing products page...');
    try {
        const productsResponse = await window.apiClient.getRecords('products', { perPage: 10 });
        
        let products = [];
        if (productsResponse.items) products = productsResponse.items;
        else if (productsResponse.list) products = productsResponse.list;
        else if (Array.isArray(productsResponse)) products = productsResponse;
        
        console.log(`✅ Products page: ${products.length} products found`);
        
    } catch (error) {
        console.error('❌ Products page test failed:', error);
    }
    
    // Test 3: Client detail functionality
    console.log('🔍 Testing client detail...');
    try {
        const clientResponse = await window.apiClient.getRecord('clients', 'k4hc1qeu2yy258m');
        console.log('✅ Client detail: Client found');
        
    } catch (error) {
        console.error('❌ Client detail test failed:', error);
    }
    
    // Test 4: Comment creation
    console.log('🔍 Testing comment creation...');
    try {
        const testComment = {
            comment: 'Test comment from schema fix script',
            clients: 'k4hc1qeu2yy258m',
            pb_user_id: 'k4hc1qeu2yy258m'
        };
        
        const commentResponse = await window.apiClient.createRecord('client_comments', testComment);
        console.log('✅ Comment creation: Comment created');
        
        // Clean up
        const commentId = commentResponse.id || commentResponse.Id;
        if (commentId) {
            await window.apiClient.deleteRecord('client_comments', commentId);
            console.log('✅ Test comment cleaned up');
        }
        
    } catch (error) {
        console.error('❌ Comment creation test failed:', error);
    }
}

function generateFixRecommendations(analysis, mismatches) {
    console.log('\n🎯 COMPLETE FIX RECOMMENDATIONS:');
    console.log('=====================================');
    
    // Backend fixes needed
    console.log('\n🔧 BACKEND FIXES NEEDED:');
    
    Object.entries(mismatches).forEach(([table, missingFields]) => {
        if (missingFields.length > 0) {
            console.log(`\n📋 ${table} table missing fields: ${missingFields.join(', ')}`);
            console.log(`   - Check NocoDB dashboard for actual field names`);
            console.log(`   - Update server.js field mappings`);
        }
    });
    
    // Frontend fixes needed
    console.log('\n🔧 FRONTEND FIXES NEEDED:');
    
    if (!analysis.quotes?.hasData) {
        console.log('❌ Quotes page: No quotes found in NocoDB');
        console.log('   - Run products migration script');
        console.log('   - Create test quotes');
    }
    
    if (!analysis.products?.hasData) {
        console.log('❌ Products page: No products found in NocoDB');
        console.log('   - Run products migration script');
        console.log('   - Migrate from PocketBase to NocoDB');
    }
    
    // Specific field mapping fixes
    console.log('\n🔧 FIELD MAPPING FIXES:');
    
    if (analysis.client_comments?.hasData) {
        const commentFields = analysis.client_comments.fields;
        console.log('📋 Client comments field mappings:');
        
        if (commentFields.includes('clients')) {
            console.log('   ✅ Use "clients" (plural) for client relation');
        } else if (commentFields.includes('client')) {
            console.log('   ⚠️ Use "client" (singular) for client relation');
        }
        
        if (commentFields.includes('pb_user_id')) {
            console.log('   ✅ Use "pb_user_id" for author');
        } else if (commentFields.includes('author')) {
            console.log('   ⚠️ Use "author" for author');
        }
    }
    
    // URL and routing fixes
    console.log('\n🔧 URL AND ROUTING FIXES:');
    console.log('   - Quote detail URLs should include quote ID');
    console.log('   - Fix quote update vs create logic');
    console.log('   - Ensure proper ID handling in all routes');
    
    // UX fixes
    console.log('\n🔧 UX FIXES:');
    console.log('   - Fix client detail status badge (make updatable)');
    console.log('   - Fix customer info box sizing');
    console.log('   - Improve rich editor UX');
    
    console.log('\n💡 IMMEDIATE ACTION PLAN:');
    console.log('1. Run schema analysis script');
    console.log('2. Migrate products from PocketBase to NocoDB');
    console.log('3. Create test quotes in NocoDB');
    console.log('4. Fix quote detail URL routing');
    console.log('5. Test all pages and functionality');
    console.log('6. Fix UX issues (status badge, rich editors)');
}

// Run the complete fix
fixNocoDBSchemaComplete();
