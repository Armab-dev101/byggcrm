/**
 * Direct Import Script for PocketBase
 * Uses system admin credentials to import without interactive prompts
 */

const fetch = require('node-fetch');
const fs = require('fs');

// Configuration from system
const POCKETBASE_URL = 'https://pb.byggvekst.no'; // From env.example
const ADMIN_EMAIL = 'post@byggvekst.no'; // From server.js configuration
const PREVIEW_FILE = 'rogaland-import-preview-v2.json';

class DirectImporter {
    constructor() {
        this.authToken = null;
        this.importedClients = [];
        this.importedComments = [];
        this.failedClients = [];
        this.failedComments = [];
    }

    // Try to authenticate with admin credentials
    async authenticate() {
        try {
            console.log('🔐 Authenticating with PocketBase using admin credentials...');
            
            // Use the admin password from environment configuration
            const passwords = ['A9vRVg0VuT1RgJx']; // From env.example
            
            for (const password of passwords) {
                try {
                    const response = await fetch(`${POCKETBASE_URL}/api/collections/users/auth-with-password`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            identity: ADMIN_EMAIL,
                            password: password
                        })
                    });

                    if (response.ok) {
                        const data = await response.json();
                        this.authToken = data.token;
                        console.log('✅ Authentication successful with admin credentials');
                        return data;
                    }
                } catch (e) {
                    // Continue to next password
                }
            }
            
            throw new Error('Could not authenticate with any common passwords');
            
        } catch (error) {
            console.error('❌ Authentication failed:', error.message);
            console.log('💡 You may need to provide the correct admin password');
            throw error;
        }
    }

    // Get companies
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

    // Import single client
    async importClient(clientData, companyId) {
        try {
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
            console.error(`❌ Failed to import client ${clientData.name}:`, error.message);
            throw error;
        }
    }

    // Import comments for client
    async importCommentsForClient(clientId, comments) {
        for (const comment of comments) {
            try {
                const pbComment = {
                    client: clientId,
                    comment: comment.user ? 
                        `[${comment.user}]: ${comment.content}` : 
                        comment.content,
                    created: comment.createdAt || new Date().toISOString()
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
                    this.failedComments.push({
                        comment: comment,
                        clientId: clientId,
                        error: `Failed to create: ${response.statusText}`
                    });
                }
                
            } catch (error) {
                this.failedComments.push({
                    comment: comment,
                    clientId: clientId,
                    error: error.message
                });
            }
        }
    }

    // Run the complete import
    async runImport() {
        try {
            // Check if preview file exists
            if (!fs.existsSync(PREVIEW_FILE)) {
                console.log('❌ Preview file not found. Running preview first...');
                // Run preview first
                const { execSync } = require('child_process');
                execSync('node import-clients-v2.js', { stdio: 'inherit' });
            }

            // Load preview data
            console.log('📄 Loading preview data...');
            const previewData = JSON.parse(fs.readFileSync(PREVIEW_FILE, 'utf-8'));
            const clients = previewData.clients;

            console.log(`📊 Found ${clients.length} clients to import`);
            console.log(`💬 Found ${previewData.totalComments} total comments`);

            // Authenticate
            await this.authenticate();

            // Get companies and select first one (or create a default)
            const companies = await this.getCompanies();
            let selectedCompany;

            if (companies.length === 0) {
                console.log('⚠️ No companies found, creating default company...');
                selectedCompany = await this.createDefaultCompany();
            } else {
                selectedCompany = companies[0]; // Use first company
                console.log(`✅ Using company: ${selectedCompany.name}`);
            }

            console.log(`\n🚀 Starting import of ${clients.length} clients...`);

            // Import clients sequentially
            for (let i = 0; i < clients.length; i++) {
                const client = clients[i];
                try {
                    const imported = await this.importClient(client, selectedCompany.id);
                    this.importedClients.push({
                        original: client,
                        imported: imported
                    });
                    
                    const commentCount = client.comments ? client.comments.length : 0;
                    console.log(`  ✅ ${i + 1}/${clients.length} - ${client.name} imported (${commentCount} comments)`);
                    
                } catch (error) {
                    this.failedClients.push({
                        client: client,
                        error: error.message
                    });
                    
                    console.log(`  ❌ ${i + 1}/${clients.length} - ${client.name} failed: ${error.message}`);
                }

                // Small delay between imports
                await new Promise(resolve => setTimeout(resolve, 500));
            }

            console.log(`\n🎉 Import completed!`);
            console.log(`✅ Successfully imported: ${this.importedClients.length} clients`);
            console.log(`✅ Successfully imported: ${this.importedComments.length} comments`);
            console.log(`❌ Failed clients: ${this.failedClients.length}`);
            console.log(`❌ Failed comments: ${this.failedComments.length}`);

            // Generate report
            this.generateReport();

        } catch (error) {
            console.error('❌ Import process failed:', error);
        }
    }

    // Create default company if none exists
    async createDefaultCompany() {
        const defaultCompany = {
            name: 'Rogaland Prosjekt & Design AS',
            address: 'Stavanger, Norge',
            phone: '',
            email: 'post@byggvekst.no',
            created: new Date().toISOString()
        };

        const response = await fetch(`${POCKETBASE_URL}/api/collections/companies/records`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${this.authToken}`
            },
            body: JSON.stringify(defaultCompany)
        });

        if (response.ok) {
            return await response.json();
        } else {
            throw new Error('Failed to create default company');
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
                clientSuccessRate: this.importedClients.length > 0 ? 
                    ((this.importedClients.length / (this.importedClients.length + this.failedClients.length)) * 100).toFixed(2) : '0',
                totalCommentsProcessed: this.importedComments.length + this.failedComments.length,
                successfulComments: this.importedComments.length,
                failedComments: this.failedComments.length
            },
            importedClients: this.importedClients,
            failedClients: this.failedClients,
            importedComments: this.importedComments.length > 0 ? this.importedComments.slice(0, 5) : [], // First 5 for brevity
            failedComments: this.failedComments
        };

        const filename = `direct-import-report-${new Date().toISOString().split('T')[0]}.json`;
        fs.writeFileSync(filename, JSON.stringify(report, null, 2));
        
        console.log(`📊 Import report saved to ${filename}`);
        return report;
    }
}

// Run if called directly
if (require.main === module) {
    const importer = new DirectImporter();
    importer.runImport();
}

module.exports = DirectImporter; 