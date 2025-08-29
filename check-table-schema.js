// Check NocoDB table schema to understand field names
const NOCODB_URL = 'https://app.nocodb.com';
const NOCODB_PROJECT_ID = 'p7lwh3kxkz27gre';
const NOCODB_API_KEY = 'aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN';

async function checkTableSchema() {
    console.log('🔍 Checking NocoDB table schemas...\n');
    
    const tables = ['Companies', 'Clients', 'Quotes'];
    
    for (const table of tables) {
        console.log(`📋 ${table} table schema:`);
        try {
            // Get table metadata
            const response = await fetch(`${NOCODB_URL}/api/v1/db/meta/projects/${NOCODB_PROJECT_ID}/tables`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            });
            
            if (!response.ok) {
                console.error(`❌ Failed to get tables: ${response.status}`);
                continue;
            }
            
            const tablesData = await response.json();
            const tableInfo = tablesData.list.find(t => t.title === table);
            
            if (!tableInfo) {
                console.error(`❌ Table ${table} not found`);
                continue;
            }
            
            // Get columns for this table
            const columnsResponse = await fetch(`${NOCODB_URL}/api/v1/db/meta/tables/${tableInfo.id}/columns`, {
                headers: { 'xc-token': NOCODB_API_KEY }
            });
            
            if (!columnsResponse.ok) {
                console.error(`❌ Failed to get columns for ${table}: ${columnsResponse.status}`);
                continue;
            }
            
            const columns = await columnsResponse.json();
            console.log(`  Fields (${columns.list.length}):`);
            columns.list.forEach(col => {
                console.log(`    - ${col.title} (${col.uidt}) ${col.pk ? '[PRIMARY]' : ''} ${col.system ? '[SYSTEM]' : ''}`);
            });
            console.log('');
            
        } catch (error) {
            console.error(`❌ Error checking ${table}:`, error.message);
        }
    }
}

checkTableSchema().catch(console.error);
