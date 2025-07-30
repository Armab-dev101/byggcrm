/**
 * PocketBase Client Import Script V2
 * 
 * This script imports clients and their comments to PocketBase
 * Handles the new structure with linked comments
 */

const fetch = require('node-fetch');
const fs = require('fs');

// Configuration
const POCKETBASE_URL = 'https://app.byggvekst.no';
const PREVIEW_FILE = 'rogaland-import-preview-v2.json';

class PocketBaseImporterV2 {
    constructor() {
        this.authToken = null;
        this.importedClients = [];
        this.importedComments = [];
        this.failedClients = [];
        this.failedComments = [];
        this.companyId = null;
        this.currentUser = null;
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
            this.currentUser = data.record;
            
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
            
            // Import comments for this client
            if (clientData.comments && clientData.comments.length > 0) {
                await this.importCommentsForClient(createdClient.id, clientData.comments);
            }

            return createdClient;
            
        } catch (error) {
            console.error(`❌ Failed to import client ${clientData.name}:`, error);
            throw error;
        }
    }

    // Import comments for a specific client
    async importCommentsForClient(clientId, comments) {
        for (const comment of comments) {
            try {
                const pbComment = {
                    client: clientId,
                    comment: comment.content,
                    created: comment.createdAt || new Date().toISOString(),
                    // Add the original user info in the comment if available
                    comment: comment.user ? 
                        `[${comment.user}]: ${comment.content}` : 
                        comment.content
                };

                const response = await fetch(`${POCKETBASE_URL}/api/collections/client_comments/records`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${this.authToken}`
                    },
                    body: JSON.stringify(pbComment)
                });

                if (response.ok) {
                    const createdComment = await response.json();
                    this.importedComments.push({
                        original: comment,
                        imported: createdComment,
                        clientId: clientId
                    });
                } else {
                    console.warn(`⚠️ Failed to create comment for client ${clientId}: ${comment.content.substring(0, 50)}...`);
                    this.failedComments.push({
                        comment: comment,
                        clientId: clientId,
                        error: `Failed to create: ${response.statusText}`
                    });
                }
                
            } catch (error) {
                console.warn(`⚠️ Error creating comment:`, error);
                this.failedComments.push({
                    comment: comment,
                    clientId: clientId,
                    error: error.message
                });
            }
        }
    }

    // Import all clients with progress tracking
    async importAllClients(clients, companyId) {
        console.log(`\n🚀 Starting import of ${clients.length} clients...`);
        
        const batchSize = 3; // Smaller batches since we're also importing comments
        
        for (let i = 0; i < clients.length; i += batchSize) {
            const batch = clients.slice(i, i + batchSize);
            
            console.log(`📦 Processing batch ${Math.floor(i / batchSize) + 1}/${Math.ceil(clients.length / batchSize)} (clients ${i + 1}-${Math.min(i + batchSize, clients.length)})`);
            
            // Process clients sequentially within batch to avoid overwhelming the server
            for (const client of batch) {
                try {
                    const imported = await this.importClient(client, companyId);
                    this.importedClients.push({
                        original: client,
                        imported: imported
                    });
                    
                    const commentCount = client.comments ? client.comments.length : 0;
                    console.log(`  ✅ ${client.name} imported successfully (${commentCount} comments)`);
                    
                } catch (error) {
                    this.failedClients.push({
                        client: client,
                        error: error.message
                    });
                    
                    console.log(`  ❌ ${client.name} failed: ${error.message}`);
                }
            }
            
            // Small delay between batches
            if (i + batchSize < clients.length) {
                await new Promise(resolve => setTimeout(resolve, 2000));
            }
        }
        
        console.log(`\n🎉 Import completed!`);
        console.log(`✅ Successfully imported: ${this.importedClients.length} clients`);
        console.log(`✅ Successfully imported: ${this.importedComments.length} comments`);
        console.log(`❌ Failed clients: ${this.failedClients.length}`);
        console.log(`❌ Failed comments: ${this.failedComments.length}`);
        
        // Show failed imports if any
        if (this.failedClients.length > 0) {
            console.log('\n❌ Failed client imports:');
            this.failedClients.forEach(failed => {
                console.log(`  - ${failed.client.name}: ${failed.error}`);
            });
        }

        if (this.failedComments.length > 0) {
            console.log(`\n⚠️ Failed comment imports: ${this.failedComments.length} comments failed`);
        }
    }

    // Generate import report
    generateReport() {
        const report = {
            timestamp: new Date().toISOString(),
            summary: {
                totalClientsProcessed: this.importedClients.length + this.failedClients.length,
                successfulClients: this.importedClients.length,
                failedClients: this.failedClients.length,
                clientSuccessRate: ((this.importedClients.length / (this.importedClients.length + this.failedClients.length)) * 100).toFixed(2),
                totalCommentsProcessed: this.importedComments.length + this.failedComments.length,
                successfulComments: this.importedComments.length,
                failedComments: this.failedComments.length,
                commentSuccessRate: this.importedComments.length > 0 ? 
                    ((this.importedComments.length / (this.importedComments.length + this.failedComments.length)) * 100).toFixed(2) : 
                    '0'
            },
            importedClients: this.importedClients,
            failedClients: this.failedClients,
            importedComments: this.importedComments.map(c => ({
                clientName: this.importedClients.find(ic => ic.imported.id === c.clientId)?.imported.name || 'Unknown',
                comment: c.original.content.substring(0, 100),
                user: c.original.user,
                imported: c.imported
            })),
            failedComments: this.failedComments
        };

        const filename = `import-report-v2-${new Date().toISOString().split('T')[0]}.json`;
        fs.writeFileSync(filename, JSON.stringify(report, null, 2));
        
        console.log(`📊 Import report saved to ${filename}`);
        return report;
    }
}

// Interactive import process
async function interactiveImportV2() {
    try {
        // Check if preview file exists
        if (!fs.existsSync(PREVIEW_FILE)) {
            console.log('❌ Preview file not found. Please run the preview first:');
            console.log('   node import-clients-v2.js');
            return;
        }

        // Load preview data
        console.log('📄 Loading preview data...');
        const previewData = JSON.parse(fs.readFileSync(PREVIEW_FILE, 'utf-8'));
        const clients = previewData.clients;

        console.log(`📊 Found ${clients.length} clients to import`);
        console.log(`💬 Found ${previewData.totalComments} total comments`);

        // Show validation errors if any
        if (previewData.validationErrors && previewData.validationErrors.length > 0) {
            console.log(`\n⚠️ Warning: ${previewData.validationErrors.length} validation errors found`);
            console.log('Review the preview file for details.');
        }

        // Get authentication details
        const readline = require('readline').createInterface({
            input: process.stdin,
            output: process.stdout
        });

        const question = (prompt) => new Promise(resolve => readline.question(prompt, resolve));

        console.log('\n🔐 PocketBase Authentication');
        const email = await question('Enter admin email: ');
        const password = await question('Enter admin password: ');

        const importer = new PocketBaseImporterV2();
        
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

        // Show import summary
        console.log(`\n📋 Import Summary:`);
        console.log(`  Clients: ${clients.length}`);
        console.log(`  Comments: ${previewData.totalComments}`);
        console.log(`  Target Company: ${selectedCompany.name}`);

        // Confirm import
        const confirm = await question(`\n⚠️  Are you sure you want to import all data to ${selectedCompany.name}? (yes/no): `);
        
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
    interactiveImportV2();
}

module.exports = PocketBaseImporterV2; 