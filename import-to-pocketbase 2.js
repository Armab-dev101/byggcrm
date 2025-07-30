/**
 * PocketBase Client Import Script
 * 
 * This script takes the processed client data and imports it to PocketBase
 * Includes authentication, error handling, and comment creation
 */

const fetch = require('node-fetch');
const fs = require('fs');
const ClientImporter = require('./import-clients.js');

// Configuration
const POCKETBASE_URL = 'https://app.byggvekst.no';
const PREVIEW_FILE = 'rogaland-clients-preview.json';

class PocketBaseImporter {
    constructor() {
        this.authToken = null;
        this.importedClients = [];
        this.failedClients = [];
        this.companyId = null; // Will be set after company selection
    }

    // Authenticate with PocketBase
    async authenticate(email, password) {
        try {
            console.log('🔐 Authenticating with PocketBase...');
            
            const response = await fetch(`${POCKETBASE_URL}/api/collections/users/auth-with-password`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    identity: email,
                    password: password
                })
            });

            if (!response.ok) {
                throw new Error(`Authentication failed: ${response.statusText}`);
            }

            const data = await response.json();
            this.authToken = data.token;
            
            console.log('✅ Authentication successful');
            return data;
            
        } catch (error) {
            console.error('❌ Authentication failed:', error);
            throw error;
        }
    }

    // Get available companies for import
    async getCompanies() {
        try {
            const response = await fetch(`${POCKETBASE_URL}/api/collections/companies/records`, {
                headers: {
                    'Authorization': `Bearer ${this.authToken}`
                }
            });

            if (!response.ok) {
                throw new Error(`Failed to get companies: ${response.statusText}`);
            }

            const data = await response.json();
            return data.items;
            
        } catch (error) {
            console.error('❌ Failed to get companies:', error);
            throw error;
        }
    }

    // Import single client to PocketBase
    async importClient(clientData, companyId) {
        try {
            // Prepare client data for PocketBase
            const pbClient = {
                name: clientData.name,
                phone: clientData.phone || '',
                email: clientData.email || '',
                address: clientData.address || '',
                status: clientData.status,
                lead_source: clientData.lead_source || 'other',
                company: companyId,
                created: clientData.created || new Date().toISOString()
            };

            // Create client
            const response = await fetch(`${POCKETBASE_URL}/api/collections/clients/records`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.authToken}`
                },
                body: JSON.stringify(pbClient)
            });

            if (!response.ok) {
                const errorData = await response.text();
                throw new Error(`Failed to create client: ${response.statusText} - ${errorData}`);
            }

            const createdClient = await response.json();
            
            // Create initial comment if notes exist
            if (clientData.notes) {
                await this.createComment(createdClient.id, clientData.notes);
            }

            return createdClient;
            
        } catch (error) {
            console.error(`❌ Failed to import client ${clientData.name}:`, error);
            throw error;
        }
    }

    // Create comment for imported client
    async createComment(clientId, commentText) {
        try {
            const comment = {
                client: clientId,
                comment: commentText,
                created: new Date().toISOString()
            };

            const response = await fetch(`${POCKETBASE_URL}/api/collections/client_comments/records`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${this.authToken}`
                },
                body: JSON.stringify(comment)
            });

            if (!response.ok) {
                console.warn(`⚠️ Failed to create comment for client ${clientId}`);
                return null;
            }

            return await response.json();
            
        } catch (error) {
            console.warn(`⚠️ Failed to create comment:`, error);
            return null;
        }
    }

    // Import all clients with progress tracking
    async importAllClients(clients, companyId) {
        console.log(`\n🚀 Starting import of ${clients.length} clients...`);
        
        const batchSize = 5; // Import 5 clients at a time to avoid overwhelming the server
        
        for (let i = 0; i < clients.length; i += batchSize) {
            const batch = clients.slice(i, i + batchSize);
            
            console.log(`📦 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(clients.length / batchSize)} (clients ${i + 1}-${Math.min(i + batchSize, clients.length)})`);
            
            const batchPromises = batch.map(async (client, batchIndex) => {
                try {
                    const imported = await this.importClient(client, companyId);
                    this.importedClients.push({
                        original: client,
                        imported: imported
                    });
                    
                    console.log(`  ✅ ${client.name} imported successfully`);
                    return imported;
                    
                } catch (error) {
                    this.failedClients.push({
                        client: client,
                        error: error.message
                    });
                    
                    console.log(`  ❌ ${client.name} failed: ${error.message}`);
                    return null;
                }
            });
            
            // Wait for batch to complete
            await Promise.all(batchPromises);
            
            // Small delay between batches
            if (i + batchSize < clients.length) {
                await new Promise(resolve => setTimeout(resolve, 1000));
            }
        }
        
        console.log(`\n🎉 Import completed!`);
        console.log(`✅ Successfully imported: ${this.importedClients.length}`);
        console.log(`❌ Failed imports: ${this.failedClients.length}`);
        
        // Show failed imports if any
        if (this.failedClients.length > 0) {
            console.log('\n❌ Failed imports:');
            this.failedClients.forEach(failed => {
                console.log(`  - ${failed.client.name}: ${failed.error}`);
            });
        }
    }

    // Generate import report
    generateReport() {
        const report = {
            timestamp: new Date().toISOString(),
            totalProcessed: this.importedClients.length + this.failedClients.length,
            successful: this.importedClients.length,
            failed: this.failedClients.length,
            successRate: ((this.importedClients.length / (this.importedClients.length + this.failedClients.length)) * 100).toFixed(2),
            importedClients: this.importedClients,
            failedClients: this.failedClients
        };

        const filename = `import-report-${new Date().toISOString().split('T')[0]}.json`;
        fs.writeFileSync(filename, JSON.stringify(report, null, 2));
        
        console.log(`📊 Import report saved to ${filename}`);
        return report;
    }
}

// Interactive import process
async function interactiveImport() {
    try {
        // Check if preview file exists
        if (!fs.existsSync(PREVIEW_FILE)) {
            console.log('❌ Preview file not found. Please run the preview first:');
            console.log('   node import-clients.js');
            return;
        }

        // Load preview data
        console.log('📄 Loading preview data...');
        const previewData = JSON.parse(fs.readFileSync(PREVIEW_FILE, 'utf-8'));
        const clients = previewData.clients;

        console.log(`📊 Found ${clients.length} clients to import`);

        // Get authentication details
        const readline = require('readline').createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const question = (prompt) => new Promise(resolve => readline.question(prompt, resolve));

        console.log('\n🔐 PocketBase Authentication');
        const email = await question('Enter admin email: ');
        const password = await question('Enter admin password: ');

        const importer = new PocketBaseImporter();
        
        // Authenticate
        await importer.authenticate(email, password);

        // Get companies
        console.log('\n🏢 Available companies:');
        const companies = await importer.getCompanies();
        
        companies.forEach((company, index) => {
            console.log(`  ${index + 1}. ${company.name} (ID: ${company.id})`);
        });

        const companyChoice = await question('\nSelect company number: ');
        const selectedCompany = companies[parseInt(companyChoice) - 1];

        if (!selectedCompany) {
            console.log('❌ Invalid company selection');
            readline.close();
            return;
        }

        console.log(`✅ Selected company: ${selectedCompany.name}`);

        // Confirm import
        const confirm = await question(`\n⚠️  Are you sure you want to import ${clients.length} clients to ${selectedCompany.name}? (yes/no): `);
        
        if (confirm.toLowerCase() !== 'yes') {
            console.log('❌ Import cancelled');
            readline.close();
            return;
        }

        readline.close();

        // Start import
        await importer.importAllClients(clients, selectedCompany.id);

        // Generate report
        importer.generateReport();

        console.log('\n✨ Import process completed!');
        
    } catch (error) {
        console.error('❌ Import process failed:', error);
    }
}

// Run if called directly
if (require.main === module) {
    interactiveImport();
}

module.exports = PocketBaseImporter; 