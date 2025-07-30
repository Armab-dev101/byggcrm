/**
 * Client Import Script V2 for Rogaland Prosjekt & Design AS
 * 
 * This version handles:
 * - Clients from "rogaland prosjekt & d" sheet
 * - Comments from "rogaland prosjekt & d-updates" sheet
 * - Links comments to clients via Item ID (Monday's ID)
 */

const fs = require('fs');

// PocketBase API configuration
const POCKETBASE_URL = 'https://app.byggvekst.no';

// File paths
const CLIENTS_CSV = './assets/rogaland-clients.csv';
const COMMENTS_CSV = './assets/rogaland-comments.csv';

// Status mapping from Monday.com to PocketBase
const STATUS_MAPPING = {
    'Ny Interessent': 'new_lead',
    'Ikke svar': 'no_reply',
    'Bedt om bilder/dokumentasjon/tilstand': 'inspection_requested',
    'Sender info på mail': 'new_lead',
    'Sendt sms til kunde': 'new_lead',
    'Befaring Forespurt': 'inspection_requested',
    'Befaring forespurt': 'inspection_requested',
    'Befaring booket': 'inspection_booked',
    'Befaring Booket': 'inspection_booked',
    'Tilbud sendt': 'quote_sent',
    'Tilbud akseptert': 'quote_accepted',
    'Jobb fullført': 'job_completed',
    'Ikke interessert': 'not_interested',
    // Add more mappings as needed
};

class ClientImporterV2 {
    constructor() {
        this.clients = [];
        this.comments = [];
        this.clientsWithComments = [];
        this.errors = [];
    }

    // Parse CSV file
    parseCSV(filePath) {
        try {
            console.log('📄 Reading CSV file:', filePath);
            const fileContent = fs.readFileSync(filePath, 'utf-8');
            
            const lines = fileContent.split('\n');
            if (lines.length < 2) {
                throw new Error('CSV file must have at least a header and one data row');
            }

            // Get headers from first line
            const headers = this.parseCSVLine(lines[0]);
            const data = [];

            // Parse data lines
            for (let i = 1; i < lines.length; i++) {
                const line = lines[i].trim();
                if (!line) continue; // Skip empty lines

                const columns = this.parseCSVLine(line);
                if (columns.length < headers.length - 1) continue; // Skip incomplete rows

                // Create object from headers and columns
                const rowData = {};
                headers.forEach((header, index) => {
                    rowData[header.trim()] = columns[index]?.trim() || '';
                });

                data.push(rowData);
            }

            console.log(`✅ Parsed ${data.length} rows from ${filePath}`);
            return data;

        } catch (error) {
            console.error('❌ Error parsing CSV:', error);
            throw error;
        }
    }

    // Parse individual CSV line (handles commas in quotes)
    parseCSVLine(line) {
        const result = [];
        let current = '';
        let inQuotes = false;

        for (let i = 0; i < line.length; i++) {
            const char = line[i];

            if (char === '"') {
                inQuotes = !inQuotes;
            } else if (char === ',' && !inQuotes) {
                result.push(current.trim().replace(/^"/, '').replace(/"$/, ''));
                current = '';
            } else {
                current += char;
            }
        }

        result.push(current.trim().replace(/^"/, '').replace(/"$/, ''));
        return result;
    }

    // Parse clients from main sheet
    parseClients() {
        try {
            const clientsData = this.parseCSV(CLIENTS_CSV);
            
            this.clients = clientsData.map(row => {
                // Map CSV columns to client object
                const client = {
                    name: row['Name'] || row['name'] || '',
                    phone: row['telefon'] || row['Telefon'] || row['phone'] || '',
                    email: row['epost'] || row['Epost'] || row['email'] || '',
                    address: row['adresse'] || row['Adresse'] || row['address'] || '',
                    status: this.mapStatus(row['status'] || row['Status'] || ''),
                    lead_source: 'other', // Default since not specified
                    created: this.parseDate(row['dato for lead'] || row['Dato for lead'] || '') || new Date().toISOString(),
                    mondayId: row['Item ID'] || row['Item ID (mondays ID)'] || '',
                    originalStatus: row['status'] || row['Status'] || '',
                    // Additional fields for validation
                    rawData: row
                };

                return client;
            }).filter(client => client.name && client.name.length > 1); // Filter out empty names

            console.log(`✅ Processed ${this.clients.length} clients`);
            return this.clients;

        } catch (error) {
            console.error('❌ Error parsing clients:', error);
            if (!fs.existsSync(CLIENTS_CSV)) {
                console.error(`❌ File not found: ${CLIENTS_CSV}`);
                console.log('💡 Please export the "rogaland prosjekt & d" sheet to CSV as "rogaland-clients.csv"');
            }
            throw error;
        }
    }

    // Parse comments from updates sheet
    parseComments() {
        try {
            if (!fs.existsSync(COMMENTS_CSV)) {
                console.log('⚠️  Comments file not found, skipping comments import');
                return [];
            }

            const commentsData = this.parseCSV(COMMENTS_CSV);
            
            this.comments = commentsData.map(row => {
                const comment = {
                    mondayId: row['Item ID'] || row['Item ID (mondays ID)'] || '',
                    itemName: row['Item name'] || row['Item Name'] || '',
                    user: row['user'] || row['User'] || '',
                    createdAt: this.parseDate(row['created at'] || row['Created at'] || '') || new Date().toISOString(),
                    content: row['update content'] || row['Update content'] || row['comments'] || '',
                    rawData: row
                };

                return comment;
            }).filter(comment => comment.content && comment.content.length > 0); // Filter out empty comments

            console.log(`✅ Processed ${this.comments.length} comments`);
            return this.comments;

        } catch (error) {
            console.error('❌ Error parsing comments:', error);
            console.log('💡 Please export the "rogaland prosjekt & d-updates" sheet to CSV as "rogaland-comments.csv"');
            return [];
        }
    }

    // Map status from Monday.com to PocketBase
    mapStatus(status) {
        const mapped = STATUS_MAPPING[status];
        if (!mapped) {
            console.warn(`⚠️  Unknown status: "${status}", using "new_lead"`);
            return 'new_lead';
        }
        return mapped;
    }

    // Parse date from various formats
    parseDate(dateStr) {
        if (!dateStr) return null;

        try {
            // Handle various date formats
            if (dateStr.includes('-')) {
                return new Date(dateStr).toISOString();
            } else if (dateStr.includes('/')) {
                return new Date(dateStr).toISOString();
            }
            return null;
        } catch (error) {
            return null;
        }
    }

    // Link comments to clients
    linkCommentsToClients() {
        console.log('🔗 Linking comments to clients...');
        
        // Create a map of Monday ID to client
        const clientMap = new Map();
        this.clients.forEach(client => {
            if (client.mondayId) {
                clientMap.set(client.mondayId, client);
            }
        });

        // Group comments by Monday ID
        const commentsByClient = new Map();
        this.comments.forEach(comment => {
            if (comment.mondayId) {
                if (!commentsByClient.has(comment.mondayId)) {
                    commentsByClient.set(comment.mondayId, []);
                }
                commentsByClient.get(comment.mondayId).push(comment);
            }
        });

        // Combine clients with their comments
        this.clientsWithComments = this.clients.map(client => {
            const clientComments = commentsByClient.get(client.mondayId) || [];
            return {
                ...client,
                comments: clientComments,
                commentCount: clientComments.length
            };
        });

        const clientsWithComments = this.clientsWithComments.filter(c => c.commentCount > 0).length;
        console.log(`✅ Linked comments: ${clientsWithComments} clients have comments`);
        
        return this.clientsWithComments;
    }

    // Validate client data
    validateClients() {
        console.log('🔍 Validating client data...');
        
        const errors = [];
        let validClients = 0;

        this.clientsWithComments.forEach((client, index) => {
            const clientErrors = [];

            // Required fields
            if (!client.name || client.name.length < 2) {
                clientErrors.push('Name is required and must be at least 2 characters');
            }

            // Email validation
            if (client.email && !this.isValidEmail(client.email)) {
                clientErrors.push('Invalid email format');
            }

            // Phone validation
            if (client.phone && !this.isValidPhone(client.phone)) {
                clientErrors.push('Invalid phone format');
            }

            if (clientErrors.length > 0) {
                errors.push({
                    index: index + 1,
                    name: client.name,
                    errors: clientErrors
                });
            } else {
                validClients++;
            }
        });

        console.log(`✅ Validation complete: ${validClients} valid clients, ${errors.length} errors`);
        
        if (errors.length > 0) {
            console.log('\n❌ Validation errors:');
            errors.slice(0, 10).forEach(error => { // Show first 10 errors
                console.log(`  ${error.index}. ${error.name}: ${error.errors.join(', ')}`);
            });
            if (errors.length > 10) {
                console.log(`  ... and ${errors.length - 10} more errors`);
            }
        }

        this.errors = errors;
        return errors;
    }

    // Email validation
    isValidEmail(email) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    // Phone validation (Norwegian format)
    isValidPhone(phone) {
        const phoneRegex = /^(\+47)?[0-9]{8}$/;
        const cleanPhone = phone.replace(/\s/g, '');
        return phoneRegex.test(cleanPhone);
    }

    // Generate preview
    generatePreview() {
        console.log('\n📋 IMPORT PREVIEW V2');
        console.log('====================');
        console.log(`Total clients: ${this.clientsWithComments.length}`);
        console.log(`Total comments: ${this.comments.length}`);
        
        // Status breakdown
        const statusCounts = {};
        this.clientsWithComments.forEach(client => {
            statusCounts[client.status] = (statusCounts[client.status] || 0) + 1;
        });

        console.log('\n📊 Status breakdown:');
        Object.entries(statusCounts).forEach(([status, count]) => {
            console.log(`  ${status}: ${count}`);
        });

        // Comment statistics
        const clientsWithComments = this.clientsWithComments.filter(c => c.commentCount > 0);
        console.log(`\n💬 Comment statistics:`);
        console.log(`  Clients with comments: ${clientsWithComments.length}`);
        console.log(`  Average comments per client: ${(this.comments.length / this.clientsWithComments.length).toFixed(1)}`);

        // Show examples
        console.log('\n👥 First 5 clients:');
        this.clientsWithComments.slice(0, 5).forEach((client, index) => {
            console.log(`  ${index + 1}. ${client.name} (${client.status}) - ${client.email} [${client.commentCount} comments]`);
        });

        // Show comment examples
        if (clientsWithComments.length > 0) {
            console.log('\n💬 Comment examples:');
            clientsWithComments.slice(0, 3).forEach(client => {
                console.log(`  ${client.name}:`);
                client.comments.slice(0, 2).forEach(comment => {
                    console.log(`    - ${comment.user}: "${comment.content.substring(0, 50)}..."`);
                });
            });
        }
    }

    // Export to JSON
    exportToJSON(filename = 'rogaland-import-preview-v2.json') {
        try {
            const exportData = {
                totalClients: this.clientsWithComments.length,
                totalComments: this.comments.length,
                timestamp: new Date().toISOString(),
                statusBreakdown: this.getStatusBreakdown(),
                clients: this.clientsWithComments,
                validationErrors: this.errors
            };

            fs.writeFileSync(filename, JSON.stringify(exportData, null, 2));
            console.log(`✅ Exported preview to ${filename}`);
        } catch (error) {
            console.error('❌ Error exporting to JSON:', error);
        }
    }

    // Get status breakdown
    getStatusBreakdown() {
        const statusCounts = {};
        this.clientsWithComments.forEach(client => {
            statusCounts[client.status] = (statusCounts[client.status] || 0) + 1;
        });
        return statusCounts;
    }

    // Main process
    async process() {
        try {
            console.log('🚀 Starting Client Import V2...\n');

            // Parse clients and comments
            this.parseClients();
            this.parseComments();

            // Link comments to clients
            this.linkCommentsToClients();

            // Validate data
            this.validateClients();

            // Generate preview
            this.generatePreview();

            // Export to JSON
            this.exportToJSON();

            console.log('\n🎉 Processing completed!');
            console.log('📋 Review the rogaland-import-preview-v2.json file');
            console.log('💡 Next steps:');
            console.log('   1. Review the preview data');
            console.log('   2. Fix any validation errors if needed');
            console.log('   3. Run the import to PocketBase');

        } catch (error) {
            console.error('❌ Processing failed:', error);
            console.log('\n💡 Make sure you have exported the Excel sheets to CSV:');
            console.log('   1. "rogaland prosjekt & d" → rogaland-clients.csv');
            console.log('   2. "rogaland prosjekt & d-updates" → rogaland-comments.csv');
        }
    }
}

// Run if called directly
if (require.main === module) {
    const importer = new ClientImporterV2();
    importer.process();
}

module.exports = ClientImporterV2; 