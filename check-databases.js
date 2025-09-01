/**
 * Check Databases - PocketBase and NocoDB
 * This script checks what data exists in both databases
 */

const fetch = require('node-fetch');

console.log('🔍 Checking Databases - PocketBase and NocoDB...');

// NocoDB configuration
const NOCODB_CONFIG = {
    url: 'https://base-byggcrm-nocodb.fzpulp.easypanel.host',
    apiKey: process.env.NOCODB_API_KEY || 'your-api-key-here',
    projectId: 'p05l5547hv52dej'
};

// PocketBase configuration
const POCKETBASE_URL = 'https://pb.byggvekst.no';

async function checkDatabases() {
    try {
        console.log('🔍 Step 1: Checking PocketBase collections...');
        
        // Check PocketBase collections
        const pbCollectionsResponse = await fetch(`${POCKETBASE_URL}/api/collections`);
        
        if (pbCollectionsResponse.ok) {
            const pbCollections = await pbCollectionsResponse.json();
            console.log('✅ PocketBase collections found:', pbCollections.collections?.length || 0);
            
            if (pbCollections.collections) {
                pbCollections.collections.forEach(collection => {
                    console.log(`   - ${collection.name} (${collection.type})`);
                });
            }
        } else {
            console.log('❌ Could not fetch PocketBase collections');
        }
        
        // Check specific collections in PocketBase
        const collectionsToCheck = ['products', 'clients', 'quotes', 'companies'];
        
        for (const collection of collectionsToCheck) {
            try {
                const response = await fetch(`${POCKETBASE_URL}/api/collections/${collection}/records?perPage=5`);
                if (response.ok) {
                    const data = await response.json();
                    console.log(`✅ PocketBase ${collection}: ${data.items?.length || 0} records`);
                    
                    if (data.items && data.items.length > 0) {
                        console.log(`   Sample ${collection}:`, {
                            id: data.items[0].id,
                            name: data.items[0].name || data.items[0].title || 'N/A'
                        });
                    }
                } else {
                    console.log(`❌ PocketBase ${collection}: Not found or no access`);
                }
            } catch (error) {
                console.log(`❌ PocketBase ${collection}: Error - ${error.message}`);
            }
        }
        
        console.log('\n🔍 Step 2: Checking NocoDB tables...');
        
        // Check NocoDB tables
        const nocodbTablesUrl = `${NOCODB_CONFIG.url}/api/v1/db/meta/projects/${NOCODB_CONFIG.projectId}/tables`;
        
        try {
            const nocodbTablesResponse = await fetch(nocodbTablesUrl, {
                headers: {
                    'xc-auth': NOCODB_CONFIG.apiKey,
                    'Content-Type': 'application/json'
                }
            });
            
            if (nocodbTablesResponse.ok) {
                const nocodbTables = await nocodbTablesResponse.json();
                console.log('✅ NocoDB tables found:', nocodbTables.list?.length || 0);
                
                if (nocodbTables.list) {
                    nocodbTables.list.forEach(table => {
                        console.log(`   - ${table.table_name} (${table.type})`);
                    });
                }
            } else {
                console.log('❌ Could not fetch NocoDB tables');
            }
        } catch (error) {
            console.log('❌ NocoDB tables error:', error.message);
        }
        
        // Check specific tables in NocoDB
        const tablesToCheck = ['products', 'clients', 'quotes', 'companies', 'client_comments'];
        
        for (const table of tablesToCheck) {
            try {
                const nocodbListUrl = `${NOCODB_CONFIG.url}/api/v1/db/data/v1/${NOCODB_CONFIG.projectId}/${table}`;
                const response = await fetch(nocodbListUrl, {
                    headers: {
                        'xc-auth': NOCODB_CONFIG.apiKey,
                        'Content-Type': 'application/json'
                    }
                });
                
                if (response.ok) {
                    const data = await response.json();
                    console.log(`✅ NocoDB ${table}: ${data.list?.length || 0} records`);
                    
                    if (data.list && data.list.length > 0) {
                        console.log(`   Sample ${table}:`, {
                            id: data.list[0].Id || data.list[0].id,
                            name: data.list[0].name || data.list[0].title || 'N/A'
                        });
                    }
                } else {
                    console.log(`❌ NocoDB ${table}: Not found or no access (${response.status})`);
                }
            } catch (error) {
                console.log(`❌ NocoDB ${table}: Error - ${error.message}`);
            }
        }
        
        console.log('\n📊 DATABASE SUMMARY:');
        console.log('=====================================');
        console.log('🔍 PocketBase: Authentication and some data');
        console.log('🔍 NocoDB: Main business database (ByggCRM)');
        console.log('\n💡 RECOMMENDATIONS:');
        console.log('1. If no products in PocketBase, create sample products in NocoDB');
        console.log('2. If no quotes in either database, create sample quotes');
        console.log('3. Verify client data exists in NocoDB');
        console.log('4. Test the application with sample data');
        
    } catch (error) {
        console.error('❌ Database check failed:', error);
    }
}

// Run the check
checkDatabases();
