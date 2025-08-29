@echo off
echo 🚀 Setting up ByggCRM with NocoDB...

echo.
echo 📝 Creating .env file...
(
echo # NocoDB Configuration ^(YOUR REAL CREDENTIALS^)
echo NOCODB_URL=https://app.nocodb.com
echo NOCODB_PROJECT_ID=p4xedgq8uvyo2l2
echo NOCODB_API_KEY=aicckstBcu95to80wJJIDhRQeJ-LzjObvI1bnkaN
echo.
echo # PocketBase Configuration  
echo PB_URL=https://pb.byggvekst.no
echo ADMIN_EMAIL=post@byggvekst.no
echo ADMIN_PASSWORD=A9vRVg0VuT1RgJx
echo.
echo # Server Configuration
echo SESSION_SECRET=byggcrm-secret-key-2025
echo PORT=3000
echo NODE_ENV=development
) > .env

echo ✅ .env file created successfully!

echo.
echo 🔧 Testing NocoDB connection...
node test-real-nocodb.js

echo.
echo 🚀 Starting ByggCRM server...
echo Press Ctrl+C to stop the server
node server.js
