/**
 * Client Import Script for Rogaland Prosjekt & Design AS
 * 
 * This script imports clients from the Excel/CSV export into PocketBase
 * Maps Norwegian statuses to PocketBase client statuses
 * Creates initial comments based on status information
 */

const fs = require('fs');

// PocketBase API configuration
const POCKETBASE_URL = 'https://app.byggvekst.no'; // Update with your PocketBase URL
const ADMIN_EMAIL = ''; // Add admin email
const ADMIN_PASSWORD = ''; // Add admin password

// Status mapping from Excel to PocketBase
const STATUS_MAPPING = {
    'Ny Interessent': 'new_lead',
    'Ikke svar': 'no_reply',
    'Bedt om bilder/dokumentasjon/tilstand': 'inspection_requested',
    'Sender info på mail': 'new_lead',
    'Sendt sms til kunde': 'new_lead',
    'Befaring Forespurt': 'inspection_requested',
    'Befaring booket': 'inspection_booked',
    'Befaring Booket': 'inspection_booked',
    // Add more mappings as needed
};

// Lead source mapping (you can adjust this based on your needs)
const LEAD_SOURCE_MAPPING = {
    'default': 'other' // Since the Excel doesn't specify lead sources
};

class ClientImporter {
    constructor() {
        this.clients = [];
        this.errors = [];
        this.successCount = 0;
    }

    // Parse CSV file
    parseCSV(filePath) {
        try {
            console.log('📄 Reading CSV file:', filePath);
            const fileContent = fs.readFileSync(filePath, 'utf-8');
            
            // Split by lines to handle multiple sections
            const lines = fileContent.split('\n');
            let currentSection = null;
            let headerFound = false;
            let headers = [];
            
            for (let i = 0; i < lines.length; i++) {
                const line = lines[i].trim();
                
                // Skip empty lines
                if (!line) continue;
                
                // Detect section headers
                if (line.includes('Nye Interessenter')) {
                    currentSection = 'new_prospects';
                    headerFound = false;
                    continue;
                } else if (line.includes('Befaring Booket')) {
                    currentSection = 'survey_booked';
                    headerFound = false;
                    continue;
                }
                
                // Parse CSV line
                const columns = this.parseCSVLine(line);
                
                // Check if this is a header line
                if (!headerFound && columns[0] === 'Name') {
                    headers = columns;
                    headerFound = true;
                    continue;
                }
                
                // Skip if no headers found yet or if this looks like a header
                if (!headerFound || !columns[0] || columns[0] === 'Name') {
                    continue;
                }
                
                // Create client object
                const client = this.createClientObject(headers, columns, currentSection);
                if (client) {
                    this.clients.push(client);
                }
            }
            
            console.log(`✅ Parsed ${this.clients.length} clients from CSV`);
            return this.clients;
            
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
                result.push(current.trim());
                current = '';
            } else {
                current += char;
            }
        }
        
        result.push(current.trim());
        return result;
    }
    
    // Create client object from CSV data
    createClientObject(headers, columns, section) {
        try {
            // Map column indices
            const nameIndex = headers.indexOf('Name');
            const phoneIndex = headers.indexOf('Kundens telefonnummer');
            const emailIndex = headers.indexOf('Kundens epost');
            const addressIndex = headers.indexOf('Kundens adresse');
            const statusIndex = headers.indexOf('Status');
            const dateIndex = headers.indexOf('Dato for lead');
            const nextContactIndex = headers.indexOf('Neste kontakt');
            
            // Extract data
            const name = columns[nameIndex]?.trim();
            const phone = columns[phoneIndex]?.trim();
            const email = columns[emailIndex]?.trim();
            const address = columns[addressIndex]?.trim();
            const status = columns[statusIndex]?.trim();
            const leadDate = columns[dateIndex]?.trim();
            const nextContact = columns[nextContactIndex]?.trim();
            
            // Skip if no name
            if (!name || name.length < 2) {
                return null;
            }
            
            // Map status
            const mappedStatus = STATUS_MAPPING[status] || 'new_lead';
            
            // Create client object
            const client = {
                name: name,
                phone: phone || '',
                email: email || '',
                address: address || '',
                status: mappedStatus,
                lead_source: 'other', // Default since not specified in Excel
                created: this.parseDate(leadDate) || new Date().toISOString(),
                section: section,
                originalStatus: status,
                nextContact: nextContact,
                // Add custom fields if needed
                notes: this.generateInitialNote(status, section, nextContact)
            };
            
            return client;
            
        } catch (error) {
            console.error('❌ Error creating client object:', error);
            return null;
        }
    }
    
    // Parse date from Excel format
    parseDate(dateStr) {
        if (!dateStr) return null;
        
        try {
            // Handle different date formats
            if (dateStr.includes('-')) {
                return new Date(dateStr).toISOString();
            }
            return null;
        } catch (error) {
            return null;
        }
    }
    
    // Generate initial note based on status and section
    generateInitialNote(status, section, nextContact) {
        let note = `Importert fra Excel (${section || 'unknown section'})`;
        
        if (status) {
            note += `\nOpprinnelig status: ${status}`;
        }
        
        if (nextContact) {
            note += `\nNeste kontakt: ${nextContact}`;
        }
        
        return note;
    }
    
    // Validate client data
    validateClient(client) {
        const errors = [];
        
        if (!client.name || client.name.length < 2) {
            errors.push('Name is required and must be at least 2 characters');
        }
        
        if (client.email && !this.isValidEmail(client.email)) {
            errors.push('Invalid email format');
        }
        
        if (client.phone && !this.isValidPhone(client.phone)) {
            errors.push('Invalid phone format');
        }
        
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
    
    // Preview import data
    previewImport() {
        console.log('\n📋 IMPORT PREVIEW');
        console.log('=================');
        console.log(`Total clients to import: ${this.clients.length}`);
        
        // Status breakdown
        const statusCounts = {};
        this.clients.forEach(client => {
            statusCounts[client.status] = (statusCounts[client.status] || 0) + 1;
        });
        
        console.log('\n📊 Status breakdown:');
        Object.entries(statusCounts).forEach(([status, count]) => {
            console.log(`  ${status}: ${count}`);
        });
        
        // Section breakdown
        const sectionCounts = {};
        this.clients.forEach(client => {
            sectionCounts[client.section] = (sectionCounts[client.section] || 0) + 1;
        });
        
        console.log('\n📁 Section breakdown:');
        Object.entries(sectionCounts).forEach(([section, count]) => {
            console.log(`  ${section}: ${count}`);
        });
        
        // Show first 5 examples
        console.log('\n👥 First 5 clients:');
        this.clients.slice(0, 5).forEach((client, index) => {
            console.log(`  ${index + 1}. ${client.name} (${client.status}) - ${client.email}`);
        });
    }
    
    // Export to JSON for manual review
    exportToJSON(filename = 'clients-preview.json') {
        try {
            const exportData = {
                totalClients: this.clients.length,
                timestamp: new Date().toISOString(),
                clients: this.clients
            };
            
            fs.writeFileSync(filename, JSON.stringify(exportData, null, 2));
            console.log(`✅ Exported preview to ${filename}`);
        } catch (error) {
            console.error('❌ Error exporting to JSON:', error);
        }
    }
}

// Usage example
async function main() {
    try {
        const importer = new ClientImporter();
        
        // Parse the CSV file
        const csvPath = './assets/Rogaland_Prosjekt_Design_AS_1753609814.xlsx - rogaland prosjekt & d.csv';
        importer.parseCSV(csvPath);
        
        // Preview the import
        importer.previewImport();
        
        // Export to JSON for review
        importer.exportToJSON('rogaland-clients-preview.json');
        
        console.log('\n🎉 Import preview completed!');
        console.log('📋 Review the rogaland-clients-preview.json file');
        console.log('💡 Next steps:');
        console.log('   1. Review the preview data');
        console.log('   2. Run the actual import to PocketBase');
        console.log('   3. Verify imported data in the dashboard');
        
    } catch (error) {
        console.error('❌ Import failed:', error);
    }
}

// Run if called directly
if (require.main === module) {
    main();
}

module.exports = ClientImporter; 