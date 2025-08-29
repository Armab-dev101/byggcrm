# 📋 Create NocoDB Business Database for ByggCRM

## 🎯 Goal
Create a new "business" database in NocoDB with clients and quotes tables.

## 🔧 Step-by-Step Setup

### **Step 1: Go to Your NocoDB Workspace**
Visit: https://app.nocodb.com/#/wsaxz2ax/

### **Step 2: Create New Database**
1. Click **"+ New Base"** or **"Create New Base"**
2. Name: **business**
3. Click **"Create"**

### **Step 3: Get the New Project ID**
After creating the database, look at the URL - it will be something like:
`https://app.nocodb.com/#/wsaxz2ax/p_XXXXXXXXXX`

The part after `/p_` is your new project ID. Copy this!

### **Step 4: Create "companies" Table (Create this FIRST)**
1. Click **"+ Add Table"**
2. Name: **companies**
3. Add these fields:

| Field Name | Field Type | Settings |
|------------|------------|----------|
| Id | Auto Number | Primary Key |
| name | Single Line Text | Required |
| org_number | Single Line Text | |
| address | Long Text | |
| phone | Phone Number | |
| email | Email | |
| created | DateTime | Default: now() |
| updated | DateTime | |
| archived | Checkbox | Default: false |

### **Step 5: Create "clients" Table**
1. Click **"+ Add Table"**
2. Name: **clients**
3. Add these fields:

| Field Name | Field Type | Settings |
|------------|------------|----------|
| Id | Auto Number | Primary Key |
| name | Single Line Text | Required |
| email | Email | |
| phone | Phone Number | |
| address | Long Text | |
| company_id | Link to Another Record | → companies table |
| lead_source | Single Select | Options: website, facebook, google_ads, referral, word_of_mouth, cold_call, other |
| facebook_campaign_id | Single Line Text | |
| facebook_lead_id | Single Line Text | |
| facebook_page_id | Single Line Text | |
| facebook_adset_id | Single Line Text | |
| facebook_ad_id | Single Line Text | |
| project_details | Long Text | |
| preferred_start | Single Line Text | |
| created | DateTime | Default: now() |
| updated | DateTime | |
| archived | Checkbox | Default: false |

### **Step 6: Create "quotes" Table**
1. Click **"+ Add Table"**
2. Name: **quotes**
3. Add these fields:

| Field Name | Field Type | Settings |
|------------|------------|----------|
| Id | Auto Number | Primary Key |
| quote_number | Single Line Text | Required |
| title | Single Line Text | |
| client_id | Link to Another Record | → clients table |
| company_id | Link to Another Record | → companies table |
| total_inc_vat | Number | Decimal places: 2 |
| status | Single Select | Options: draft, sent, accepted, rejected |
| created | DateTime | Default: now() |
| updated | DateTime | |
| sent_at | DateTime | |
| tracking_token | Single Line Text | |
| created_by | Single Line Text | (for user ID) |

### **Step 7: Update Your Environment File**
After creating the database and tables, update your `.env` file:

```env
# Replace the old project ID with your new business database project ID
NOCODB_PROJECT_ID=p_XXXXXXXXXX  # Your new business database project ID
```

## ✅ After Creating Database and Tables
1. **Update environment**: Copy the new project ID to your `.env` file
2. **Restart your server**: `node server.js`
3. **Test client creation**: Go to http://localhost:3000
4. **Add a client**: Should work immediately

## 🔍 Verify Setup
Run this test: `node debug-client-creation.js`

## 📋 Quick Checklist
- [ ] Created "business" database in NocoDB
- [ ] Created "companies" table with all fields
- [ ] Created "clients" table with all fields  
- [ ] Created "quotes" table with all fields
- [ ] Updated NOCODB_PROJECT_ID in .env file
- [ ] Restarted server

Once complete, your ByggCRM will be fully functional with the new business database!
