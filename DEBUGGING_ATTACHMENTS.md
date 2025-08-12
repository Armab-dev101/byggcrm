# 🐛 Debugging Attachment Display Issues

## Current Status
- ✅ PDF files should now display in HTML template (filename + icon)
- ❌ Images may be showing twice (need to investigate)
- ❌ PDF merging may not be working properly

## Debugging Steps

### 1. **Test PDF File Display**

Create a quote with the following attachments to test:
- 1 PDF file (e.g., `test.pdf`)
- 1 image file (e.g., `image.jpg`)
- 1 Word document (e.g., `document.docx`)

**Expected Result:**
- PDF: Filename + PDF icon shown in HTML template
- Image: Full-size embedded image in HTML template  
- Word: Filename + Word icon shown in HTML template

### 2. **Check Browser Console for Logs**

When downloading the PDF, open browser Console (F12) and look for:

```
📄 PDF Template: Populating attachments...
📄 Processing attachment: test.pdf (pdf)
📄 Processing attachment: image.jpg (jpg)
📄 Processing attachment: document.docx (docx)
```

**Questions:**
- Are all files being processed?
- Any error messages?
- How many times is each file processed?

### 3. **Check Server Logs for PDF Merging**

In the server logs, look for PDF merging activity:

```
📄 Fetching PDF attachments: 3 total attachments
📄 Skipping non-PDF attachment: image.jpg
📄 Skipping non-PDF attachment: document.docx
📄 Fetching PDF attachment: test.pdf
✅ Successfully fetched PDF: test.pdf, size: XXXXX bytes
📄 Starting PDF merge process: { mainPdfSize: XXXXX, attachmentCount: 1 }
📄 Added main PDF pages: X
📄 Processing attachment 1/1, size: XXXXX bytes
📄 Added attachment 1 pages: Y
✅ PDF merge completed, final size: XXXXX
```

**Questions:**
- Are PDF files being fetched from PocketBase?
- Is PDF merging happening?
- Any error messages in server logs?

### 4. **Count Final PDF Pages**

Download the final PDF and check:
- **Main quote pages**: How many pages is the HTML-generated content?
- **PDF attachment pages**: Are the additional PDF pages appended?

**Expected Structure:**
```
Page 1-N: Main quote (HTML content with embedded images)
Page N+1-X: PDF attachment content (if merging works)
```

### 5. **Image Duplication Debug**

If images appear twice, check:

**In HTML Template (while generating):**
- Image should appear embedded in main quote content
- Should NOT appear as separate pages

**In Final PDF:**
- Image should only appear embedded in main quote
- Should NOT appear as separate pages after main content

## Possible Issues & Solutions

### Issue 1: "PDF files missing completely"
**Cause:** Backend PDF merging not working
**Check:** Server logs for PDF fetching/merging errors
**Solution:** Debug PocketBase file access or admin token issues

### Issue 2: "Images showing twice"
**Cause:** Images being treated as PDFs in merging process
**Check:** Server logs - should show "Skipping non-PDF attachment" for images
**Solution:** Verify backend only processes .pdf files

### Issue 3: "All attachments duplicated"
**Cause:** JavaScript populating attachments multiple times
**Check:** Browser console for duplicate processing logs
**Solution:** Clear cache, check for multiple populateAttachments() calls

### Issue 4: "Backend merging fails silently"
**Cause:** PocketBase authentication or file access issues
**Check:** 
- Environment variables: `POCKETBASE_URL`
- Admin token generation
- File permissions in PocketBase
**Solution:** Verify admin access to attachment files

## Quick Test Case

**Minimal test setup:**
1. Create quote with exactly 1 PDF file and 1 image file
2. Download PDF
3. Check final PDF page count:
   - Should be: Main quote pages + PDF attachment pages
   - Images should be embedded in main quote, not as separate pages

## Report Format

When reporting results, please include:

1. **Attachment types tested:** (list files used)
2. **Browser console logs:** (copy/paste relevant logs)
3. **Server logs:** (if accessible - copy/paste PDF merging logs)
4. **Final PDF structure:** (page count and what appears where)
5. **Specific duplicate behavior:** (where exactly do duplicates appear?)

This will help pinpoint whether the issue is:
- Frontend (HTML template rendering)
- Backend (PDF merging process)
- Both (configuration or logic error)