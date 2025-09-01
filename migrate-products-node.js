/**
 * Migrate Products from PocketBase to NocoDB - Node.js Version
 * This script migrates products from PocketBase to NocoDB using Node.js
 */

const fetch = require('node-fetch');

console.log('🔧 Migrating Products from PocketBase to NocoDB (Node.js)...');

// NocoDB configuration
const NOCODB_CONFIG = {
    url: 'https://base-byggcrm-nocodb.fzpulp.easypanel.host',
    apiKey: process.env.NOCODB_API_KEY || 'your-api-key-here',
    projectId: 'p05l5547hv52dej'
};

// PocketBase configuration
const POCKETBASE_URL = 'https://pb.byggvekst.no';

async function migrateProductsToNocoDB() {
    try {
        console.log('🔍 Step 1: Checking NocoDB configuration...');
        
        if (!NOCODB_CONFIG.url || !NOCODB_CONFIG.apiKey || !NOCODB_CONFIG.projectId) {
            console.error('❌ NocoDB configuration is incomplete!');
            console.error('Please set NOCODB_API_KEY environment variable or update the script');
            return;
        }
        
        console.log('✅ NocoDB configuration found');
        
        console.log('🔍 Step 2: Getting products from PocketBase...');
        
        // Get products from PocketBase
        const pbResponse = await fetch(`${POCKETBASE_URL}/api/collections/products/records?perPage=100`);
        
        if (!pbResponse.ok) {
            throw new Error(`Failed to get products from PocketBase: ${pbResponse.status}`);
        }
        
        const pbData = await pbResponse.json();
        const pbProducts = pbData.items || [];
        
        console.log('✅ Found products in PocketBase:', pbProducts.length);
        
        if (pbProducts.length === 0) {
            console.log('⚠️ No products found in PocketBase');
            return;
        }
        
        console.log('🔍 Step 3: Checking existing products in NocoDB...');
        
        // Check existing products in NocoDB
        const nocodbListUrl = `${NOCODB_CONFIG.url}/api/v1/db/data/v1/${NOCODB_CONFIG.projectId}/products`;
        const nocodbResponse = await fetch(nocodbListUrl, {
            headers: {
                'xc-auth': NOCODB_CONFIG.apiKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (!nocodbResponse.ok) {
            throw new Error(`Failed to get products from NocoDB: ${nocodbResponse.status}`);
        }
        
        const nocodbData = await nocodbResponse.json();
        const existingProducts = nocodbData.list || [];
        
        console.log('✅ Found existing products in NocoDB:', existingProducts.length);
        
        console.log('🔍 Step 4: Migrating products to NocoDB...');
        
        let migratedCount = 0;
        let skippedCount = 0;
        let errorCount = 0;
        
        for (const pbProduct of pbProducts) {
            try {
                // Check if product already exists in NocoDB (by name)
                const existingProduct = existingProducts.find(p => p.name === pbProduct.name);
                
                if (existingProduct) {
                    console.log(`⚠️ Product "${pbProduct.name}" already exists in NocoDB, skipping`);
                    skippedCount++;
                    continue;
                }
                
                // Transform PocketBase product data to NocoDB format
                const nocodbProductData = {
                    name: pbProduct.name,
                    description: pbProduct.description || '',
                    cost_price: parseFloat(pbProduct.cost_price) || 0,
                    markup_type: pbProduct.markup_type || 'percent',
                    markup_value: parseFloat(pbProduct.markup_value) || 0,
                    vat_rate: parseFloat(pbProduct.vat_rate) || 25,
                    price: parseFloat(pbProduct.price) || 0,
                    unit_type: pbProduct.unit_type || 'hours',
                    discount: parseFloat(pbProduct.discount) || 0,
                    company_id: 'zo05w333j950b76', // Default company
                    pb_user_id: 'k4hc1qeu2yy258m',
                    created_by: 'k4hc1qeu2yy258m',
                    updated_by: 'k4hc1qeu2yy258m'
                };
                
                console.log(`📝 Migrating product: ${pbProduct.name}`);
                
                // Create product in NocoDB
                const createResponse = await fetch(nocodbListUrl, {
                    method: 'POST',
                    headers: {
                        'xc-auth': NOCODB_CONFIG.apiKey,
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(nocodbProductData)
                });
                
                if (!createResponse.ok) {
                    throw new Error(`Failed to create product: ${createResponse.status}`);
                }
                
                const response = await createResponse.json();
                console.log(`✅ Successfully migrated product: ${pbProduct.name}`);
                migratedCount++;
                
            } catch (error) {
                console.error(`❌ Failed to migrate product "${pbProduct.name}":`, error.message);
                errorCount++;
            }
        }
        
        console.log('\n🎉 MIGRATION COMPLETE!');
        console.log('=====================================');
        console.log(`✅ Products migrated: ${migratedCount}`);
        console.log(`⚠️ Products skipped (already exist): ${skippedCount}`);
        console.log(`❌ Products failed: ${errorCount}`);
        console.log(`📊 Total processed: ${pbProducts.length}`);
        
        console.log('\n🔍 Step 5: Verifying migration...');
        
        // Verify products in NocoDB
        const finalResponse = await fetch(nocodbListUrl, {
            headers: {
                'xc-auth': NOCODB_CONFIG.apiKey,
                'Content-Type': 'application/json'
            }
        });
        
        if (finalResponse.ok) {
            const finalData = await finalResponse.json();
            const finalProducts = finalData.list || [];
            
            console.log('✅ Total products in NocoDB after migration:', finalProducts.length);
            
            if (finalProducts.length > 0) {
                console.log('✅ Sample migrated product:', {
                    name: finalProducts[0].name,
                    price: finalProducts[0].price,
                    vat_rate: finalProducts[0].vat_rate
                });
            }
        }
        
        console.log('\n💡 NEXT STEPS:');
        console.log('1. Test the products page to ensure it loads from NocoDB');
        console.log('2. Verify all products are displayed correctly');
        console.log('3. Test product selection in quote creation');
        
    } catch (error) {
        console.error('❌ Migration failed:', error);
        
        if (error.message.includes('NocoDB Error')) {
            console.error('❌ NocoDB error - check configuration and permissions');
        } else if (error.message.includes('Failed to get products')) {
            console.error('❌ PocketBase error - cannot access products');
        } else {
            console.error('❌ Unknown error:', error.message);
        }
    }
}

// Run the migration
migrateProductsToNocoDB();
