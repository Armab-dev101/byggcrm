/**
 * Analyze NocoDB Schema for ByggCRM Database
 * This script analyzes the NocoDB database structure and verifies all tables
 */

console.log('🔍 Analyzing NocoDB Schema for ByggCRM Database...');

async function analyzeNocoDBSchema() {
    try {
        console.log('🔧 Step 1: Checking NocoDB configuration...');
        
        // Get config
        const configResponse = await fetch('/api/config');
        const config = await configResponse.json();
        
        console.log('✅ NocoDB config:', {
            url: config.nocodb?.url,
            apiKey: config.nocodb?.apiKey ? 'SET' : 'NOT SET',
            projectId: config.nocodb?.projectId
        });
        
        if (!config.nocodb?.url || !config.nocodb?.apiKey || !config.nocodb?.projectId) {
            console.error('❌ NocoDB configuration is incomplete!');
            return;
        }
        
        console.log('🔧 Step 2: Analyzing all tables in ByggCRM database...');
        
        // List of tables to analyze
        const tables = [
            'clients',
            'quotes', 
            'products',
            'client_comments',
            'companies',
            'signatures',
            'description_terms_templates'
        ];
        
        const tableAnalysis = {};
        
        for (const table of tables) {
            try {
                console.log(`\n🔍 Analyzing table: ${table}`);
                
                // Get table structure by fetching a few records
                const response = await window.apiClient.getRecords(table, { perPage: 1 });
                
                let sampleRecord = null;
                if (response.items && response.items.length > 0) {
                    sampleRecord = response.items[0];
                } else if (response.list && response.list.length > 0) {
                    sampleRecord = response.list[0];
                } else if (Array.isArray(response) && response.length > 0) {
                    sampleRecord = response[0];
                }
                
                if (sampleRecord) {
                    console.log(`✅ Table ${table} exists and has data`);
                    console.log(`📊 Sample record fields:`, Object.keys(sampleRecord));
                    console.log(`📊 Sample record:`, sampleRecord);
                    
                    tableAnalysis[table] = {
                        exists: true,
                        hasData: true,
                        fields: Object.keys(sampleRecord),
                        sampleRecord: sampleRecord
                    };
                } else {
                    console.log(`⚠️ Table ${table} exists but has no data`);
                    
                    tableAnalysis[table] = {
                        exists: true,
                        hasData: false,
                        fields: [],
                        sampleRecord: null
                    };
                }
                
            } catch (error) {
                console.error(`❌ Error analyzing table ${table}:`, error);
                
                tableAnalysis[table] = {
                    exists: false,
                    hasData: false,
                    error: error.message,
                    fields: [],
                    sampleRecord: null
                };
            }
        }
        
        console.log('\n🔧 Step 3: Analyzing specific table schemas...');
        
        // Analyze specific tables in detail
        await analyzeClientsTable(tableAnalysis);
        await analyzeQuotesTable(tableAnalysis);
        await analyzeProductsTable(tableAnalysis);
        await analyzeClientCommentsTable(tableAnalysis);
        
        console.log('\n📊 COMPLETE SCHEMA ANALYSIS:');
        console.log('=====================================');
        
        Object.entries(tableAnalysis).forEach(([table, analysis]) => {
            console.log(`\n📋 Table: ${table}`);
            console.log(`   Exists: ${analysis.exists ? '✅' : '❌'}`);
            console.log(`   Has Data: ${analysis.hasData ? '✅' : '❌'}`);
            console.log(`   Fields: ${analysis.fields.length}`);
            
            if (analysis.error) {
                console.log(`   Error: ${analysis.error}`);
            }
            
            if (analysis.fields.length > 0) {
                console.log(`   Field Names: ${analysis.fields.join(', ')}`);
            }
        });
        
        console.log('\n🔧 Step 4: Generating schema recommendations...');
        generateSchemaRecommendations(tableAnalysis);
        
        return tableAnalysis;
        
    } catch (error) {
        console.error('❌ Schema analysis failed:', error);
        return null;
    }
}

async function analyzeClientsTable(tableAnalysis) {
    console.log('\n🔍 Detailed analysis: clients table');
    
    if (!tableAnalysis.clients?.exists) {
        console.log('❌ Clients table does not exist');
        return;
    }
    
    const clients = tableAnalysis.clients.sampleRecord;
    if (!clients) {
        console.log('⚠️ No client data to analyze');
        return;
    }
    
    console.log('✅ Client table structure:');
    console.log('   - ID field:', clients.id || clients.Id);
    console.log('   - Name field:', clients.name || clients.Name);
    console.log('   - Email field:', clients.email || clients.Email);
    console.log('   - Phone field:', clients.phone || clients.Phone);
    console.log('   - Status field:', clients.status || clients.Status);
    console.log('   - Company relation:', clients.company || clients.companies);
}

async function analyzeQuotesTable(tableAnalysis) {
    console.log('\n🔍 Detailed analysis: quotes table');
    
    if (!tableAnalysis.quotes?.exists) {
        console.log('❌ Quotes table does not exist');
        return;
    }
    
    const quotes = tableAnalysis.quotes.sampleRecord;
    if (!quotes) {
        console.log('⚠️ No quote data to analyze');
        return;
    }
    
    console.log('✅ Quote table structure:');
    console.log('   - ID field:', quotes.id || quotes.Id);
    console.log('   - Quote number:', quotes.quote_number || quotes.quoteNumber);
    console.log('   - Title:', quotes.title || quotes.Title);
    console.log('   - Status:', quotes.status || quotes.Status);
    console.log('   - Client relation:', quotes.client || quotes.clients);
    console.log('   - Company relation:', quotes.company || quotes.companies);
    console.log('   - Line items:', quotes.line_items || quotes.lineItems);
}

async function analyzeProductsTable(tableAnalysis) {
    console.log('\n🔍 Detailed analysis: products table');
    
    if (!tableAnalysis.products?.exists) {
        console.log('❌ Products table does not exist');
        return;
    }
    
    const products = tableAnalysis.products.sampleRecord;
    if (!products) {
        console.log('⚠️ No product data to analyze');
        return;
    }
    
    console.log('✅ Product table structure:');
    console.log('   - ID field:', products.id || products.Id);
    console.log('   - Name:', products.name || products.Name);
    console.log('   - Price:', products.price || products.Price);
    console.log('   - VAT rate:', products.vat_rate || products.vatRate);
    console.log('   - Company relation:', products.company || products.companies);
}

async function analyzeClientCommentsTable(tableAnalysis) {
    console.log('\n🔍 Detailed analysis: client_comments table');
    
    if (!tableAnalysis.client_comments?.exists) {
        console.log('❌ Client comments table does not exist');
        return;
    }
    
    const comments = tableAnalysis.client_comments.sampleRecord;
    if (!comments) {
        console.log('⚠️ No comment data to analyze');
        return;
    }
    
    console.log('✅ Client comments table structure:');
    console.log('   - ID field:', comments.id || comments.Id);
    console.log('   - Comment:', comments.comment || comments.Comment);
    console.log('   - Client relation:', comments.client || comments.clients);
    console.log('   - Author:', comments.author || comments.pb_user_id);
}

function generateSchemaRecommendations(tableAnalysis) {
    console.log('\n🎯 SCHEMA RECOMMENDATIONS:');
    console.log('=====================================');
    
    // Check for missing tables
    const missingTables = Object.entries(tableAnalysis)
        .filter(([table, analysis]) => !analysis.exists)
        .map(([table]) => table);
    
    if (missingTables.length > 0) {
        console.log('❌ Missing tables that need to be created:');
        missingTables.forEach(table => console.log(`   - ${table}`));
    }
    
    // Check for empty tables
    const emptyTables = Object.entries(tableAnalysis)
        .filter(([table, analysis]) => analysis.exists && !analysis.hasData)
        .map(([table]) => table);
    
    if (emptyTables.length > 0) {
        console.log('⚠️ Tables that exist but have no data:');
        emptyTables.forEach(table => console.log(`   - ${table}`));
    }
    
    // Check field mappings
    console.log('\n🔧 Field mapping recommendations:');
    
    if (tableAnalysis.clients?.hasData) {
        const clientFields = tableAnalysis.clients.fields;
        console.log('📋 Clients table field mappings:');
        console.log('   - Use "id" for client ID');
        console.log('   - Use "name" for client name');
        console.log('   - Use "email" for client email');
        console.log('   - Use "phone" for client phone');
        console.log('   - Use "status" for client status');
    }
    
    if (tableAnalysis.quotes?.hasData) {
        const quoteFields = tableAnalysis.quotes.fields;
        console.log('📋 Quotes table field mappings:');
        console.log('   - Use "id" for quote ID');
        console.log('   - Use "quote_number" for quote number');
        console.log('   - Use "title" for quote title');
        console.log('   - Use "status" for quote status');
        console.log('   - Use "client" for client relation');
        console.log('   - Use "company" for company relation');
    }
    
    if (tableAnalysis.client_comments?.hasData) {
        const commentFields = tableAnalysis.client_comments.fields;
        console.log('📋 Client comments table field mappings:');
        console.log('   - Use "id" for comment ID');
        console.log('   - Use "comment" for comment text');
        console.log('   - Use "clients" for client relation (plural)');
        console.log('   - Use "pb_user_id" for author');
    }
    
    console.log('\n💡 NEXT STEPS:');
    console.log('1. Verify all required tables exist');
    console.log('2. Create missing tables if needed');
    console.log('3. Migrate data from PocketBase to NocoDB');
    console.log('4. Update backend field mappings');
    console.log('5. Test all functionality');
}

// Run the analysis
analyzeNocoDBSchema();
