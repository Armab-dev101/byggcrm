/**
 * Multi-Step Register Page JavaScript
 */

document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('register-form');
    const nextBtn = document.getElementById('next-btn');
    const prevBtn = document.getElementById('prev-btn');
    const submitBtn = document.getElementById('submit-btn');
    const btnText = document.getElementById('btn-text');
    const btnLoading = document.getElementById('btn-loading');
    const errorMessage = document.getElementById('error-message');
    const successMessage = document.getElementById('success-message');
    
    // Image upload elements
    const profileImageInput = document.getElementById('profileImage');
    const uploadBtn = document.getElementById('upload-btn');
    const removeImageBtn = document.getElementById('remove-image-btn');
    const imagePreview = document.getElementById('image-preview');
    
    // Multi-step state
    let currentStep = 1;
    const totalSteps = 4;
    let uploadedImageFile = null;
    
    // All form inputs - organized by step
    const formInputs = {
        step1: {
            name: document.getElementById('name'),
            email: document.getElementById('email'),
            password: document.getElementById('password'),
            passwordConfirm: document.getElementById('passwordConfirm'),
            website: document.getElementById('website')
        },
        step2: {
            companyName: document.getElementById('companyName'),
            orgNumber: document.getElementById('orgNumber'),
            companyAddress: document.getElementById('companyAddress'),
            postalCode: document.getElementById('postalCode'),
            city: document.getElementById('city'),
            companyPhone: document.getElementById('companyPhone'),
            companyEmail: document.getElementById('companyEmail')
        },
        step3: {
            language: document.getElementById('language'),
            currency: document.getElementById('currency'),
            default_vat: document.getElementById('default_vat'),
            theme_color: document.getElementById('theme_color')
        },
        step4: {
            standardExpiryDays: document.getElementById('standardExpiryDays'),
            defaultProjectDescription: document.getElementById('defaultProjectDescription'),
            defaultTerms: document.getElementById('defaultTerms')
        }
    };

    // Initialize
    init();

    function init() {
        // Focus on first input
        formInputs.step1.name.focus();
        
        // Setup event listeners
        setupEventListeners();
        
        // Initialize step display
        updateStepDisplay();
        
        // Initialize rich editor
        initializeRichEditor();
    }

    function setupEventListeners() {
        // Navigation buttons
        nextBtn.addEventListener('click', handleNext);
        prevBtn.addEventListener('click', handlePrevious);
        
        // Form submission
        registerForm.addEventListener('submit', handleRegister);
        
        // Image upload
        uploadBtn.addEventListener('click', () => profileImageInput.click());
        removeImageBtn.addEventListener('click', removeImage);
        profileImageInput.addEventListener('change', handleImageUpload);
        imagePreview.addEventListener('click', () => profileImageInput.click());
        
        // Step indicator clicks
        document.querySelectorAll('.step-item').forEach(item => {
            item.addEventListener('click', (e) => {
                const stepNum = parseInt(e.currentTarget.dataset.step);
                if (stepNum < currentStep || (stepNum === currentStep + 1 && validateCurrentStep())) {
                    goToStep(stepNum);
                }
            });
        });
        
        // Real-time validation for password confirmation
        formInputs.step1.passwordConfirm.addEventListener('input', () => {
            const password = formInputs.step1.password.value;
            const confirmPassword = formInputs.step1.passwordConfirm.value;
            
            if (confirmPassword && password !== confirmPassword) {
                formInputs.step1.passwordConfirm.setCustomValidity('Passwords do not match');
            } else {
                formInputs.step1.passwordConfirm.setCustomValidity('');
            }
        });

        // Auto-format website URLs
        if (formInputs.step1.website) {
            formInputs.step1.website.addEventListener('blur', () => {
                let value = formInputs.step1.website.value.trim();
                if (value && !value.startsWith('http://') && !value.startsWith('https://')) {
                    formInputs.step1.website.value = 'https://' + value;
                }
            });
        }
    }

    // ========================================
    // STEP NAVIGATION
    // ========================================

    function handleNext() {
        if (validateCurrentStep()) {
            if (currentStep < totalSteps) {
                goToStep(currentStep + 1);
            }
        }
    }

    function handlePrevious() {
        if (currentStep > 1) {
            goToStep(currentStep - 1);
        }
    }

    function goToStep(stepNum) {
        if (stepNum < 1 || stepNum > totalSteps) return;
        
        // Hide current step
        const currentStepEl = document.getElementById(`step-${currentStep}`);
        currentStepEl.classList.remove('active');
        
        // Update step number
        currentStep = stepNum;
        
        // Show new step
        const newStepEl = document.getElementById(`step-${currentStep}`);
        newStepEl.classList.add('active');
        
        // Update UI
        updateStepDisplay();
        hideMessages();
        
        // Focus first input in new step
        focusFirstInput();
        
        // Scroll to top
        document.querySelector('.register-card').scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    }

    function updateStepDisplay() {
        // Update progress indicator
        document.querySelectorAll('.step-item').forEach((item, index) => {
            const stepNum = index + 1;
            item.classList.remove('active', 'completed');
            
            if (stepNum === currentStep) {
                item.classList.add('active');
            } else if (stepNum < currentStep) {
                item.classList.add('completed');
            }
        });
        
        // Update navigation buttons
        prevBtn.style.display = currentStep > 1 ? 'inline-flex' : 'none';
        nextBtn.style.display = currentStep < totalSteps ? 'inline-flex' : 'none';
        submitBtn.style.display = currentStep === totalSteps ? 'inline-flex' : 'none';
        
        // Update next button text
        if (currentStep < totalSteps) {
            nextBtn.innerHTML = 'Next <i class="fas fa-arrow-right"></i>';
        }
    }

    function focusFirstInput() {
        const stepInputs = Object.values(formInputs[`step${currentStep}`]);
        const firstInput = stepInputs.find(input => input && !input.disabled);
        if (firstInput) {
            setTimeout(() => firstInput.focus(), 100);
        }
    }

    // ========================================
    // VALIDATION
    // ========================================

    function validateCurrentStep() {
        hideMessages();
        
        const stepInputs = formInputs[`step${currentStep}`];
        
        switch (currentStep) {
            case 1:
                return validateStep1(stepInputs);
            case 2:
                return validateStep2(stepInputs);
            case 3:
                return validateStep3(stepInputs);
            case 4:
                return validateStep4(stepInputs);
            default:
                return true;
        }
    }

    function validateStep1(inputs) {
        // Check required fields
        if (!inputs.name.value.trim()) {
            showError('Full name is required');
            inputs.name.focus();
            return false;
        }
        
        if (!inputs.email.value.trim()) {
            showError('Email is required');
            inputs.email.focus();
            return false;
        }
        
        if (!Utils.validateEmail(inputs.email.value)) {
            showError('Please enter a valid email address');
            inputs.email.focus();
            return false;
        }
        
        if (!inputs.password.value) {
            showError('Password is required');
            inputs.password.focus();
            return false;
        }
        
        if (inputs.password.value.length < 8) {
            showError('Password must be at least 8 characters long');
            inputs.password.focus();
            return false;
        }
        
        if (inputs.password.value !== inputs.passwordConfirm.value) {
            showError('Passwords do not match');
            inputs.passwordConfirm.focus();
            return false;
        }
        
        // Validate website URL if provided
        if (inputs.website.value && !isValidUrl(inputs.website.value)) {
            showError('Please enter a valid website URL');
            inputs.website.focus();
            return false;
        }
        
        return true;
    }

    function validateStep2(inputs) {
        if (!inputs.companyName.value.trim()) {
            showError('Company name is required');
            inputs.companyName.focus();
            return false;
        }
        
        // Validate company email if provided
        if (inputs.companyEmail.value && !Utils.validateEmail(inputs.companyEmail.value)) {
            showError('Please enter a valid company email address');
            inputs.companyEmail.focus();
            return false;
        }
        
        return true;
    }

    function validateStep3(inputs) {
        // Validate VAT
        const vat = parseFloat(inputs.default_vat.value);
        if (isNaN(vat) || vat < 0 || vat > 100) {
            showError('VAT must be between 0 and 100');
            inputs.default_vat.focus();
            return false;
        }
        
        return true;
    }

    function validateStep4(inputs) {
        // Validate quote expiry (now a select field, so just check if selected)
        if (!inputs.standardExpiryDays.value) {
            showError('Please select a quote expiry period');
            inputs.standardExpiryDays.focus();
            return false;
        }
        
        return true;
    }

    // ========================================
    // RICH EDITOR
    // ========================================
    
    function initializeRichEditor() {
        // Initialize toolbar event listeners for all toolbars
        const toolbars = document.querySelectorAll('.rich-editor-toolbar');
        toolbars.forEach(toolbar => {
            const buttons = toolbar.querySelectorAll('.toolbar-btn');
            buttons.forEach(button => {
                button.addEventListener('mousedown', (e) => {
                    // Prevent the button from stealing focus but don't prevent the click
                    e.preventDefault();
                });
                
                button.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    
                    const command = button.getAttribute('data-command');
                    console.log('🔧 Toolbar button clicked:', command);
                    
                    // Add visual feedback
                    button.classList.add('active');
                    setTimeout(() => button.classList.remove('active'), 200);
                    
                    executeRichTextCommand(command);
                });
            });
        });
        
        // Initialize editor content areas - track active editor
        const editors = document.querySelectorAll('.rich-editor');
        editors.forEach(editor => {
            editor.addEventListener('focus', () => {
                console.log('🔧 Editor focused:', editor.id);
                window.activeRichEditor = editor;
                
                // Add visual indicator for active editor
                document.querySelectorAll('.rich-editor').forEach(e => e.classList.remove('editor-active'));
                editor.classList.add('editor-active');
            });
            
            // Handle paste events to clean up pasted content
            editor.addEventListener('paste', (e) => {
                e.preventDefault();
                
                // Get plain text from clipboard
                const paste = (e.clipboardData || window.clipboardData).getData('text');
                
                // Insert as plain text but preserve line breaks
                const selection = window.getSelection();
                if (selection.getRangeAt && selection.rangeCount) {
                    const range = selection.getRangeAt(0);
                    range.deleteContents();
                    
                    // Split by line breaks and create paragraphs
                    const lines = paste.split('\n');
                    lines.forEach((line, index) => {
                        if (index > 0) {
                            const br = document.createElement('br');
                            range.insertNode(br);
                        }
                        const textNode = document.createTextNode(line);
                        range.insertNode(textNode);
                    });
                    
                    // Move cursor to end
                    range.collapse(false);
                    selection.removeAllRanges();
                    selection.addRange(range);
                }
            });
            
            editor.addEventListener('keydown', (e) => {
                // Handle Enter key in headings
                if (e.key === 'Enter') {
                    const selection = window.getSelection();
                    if (selection.rangeCount > 0) {
                        const range = selection.getRangeAt(0);
                        const element = range.startContainer.nodeType === Node.TEXT_NODE 
                            ? range.startContainer.parentElement 
                            : range.startContainer;
                        
                        // If we're in a heading, create a new paragraph
                        if (element.tagName === 'H3') {
                            e.preventDefault();
                            const newParagraph = document.createElement('p');
                            newParagraph.innerHTML = '<br>'; // Empty paragraph with line break
                            
                            // Insert after the heading
                            element.parentNode.insertBefore(newParagraph, element.nextSibling);
                            
                            // Move cursor to the new paragraph
                            const newRange = document.createRange();
                            newRange.setStart(newParagraph, 0);
                            newRange.collapse(true);
                            selection.removeAllRanges();
                            selection.addRange(newRange);
                        }
                    }
                }
                
                // Allow basic formatting shortcuts
                if (e.ctrlKey || e.metaKey) {
                    switch(e.key) {
                        case 'b':
                            e.preventDefault();
                            executeRichTextCommand('bold');
                            break;
                        case 'i':
                            e.preventDefault();
                            executeRichTextCommand('italic');
                            break;
                        case 'u':
                            e.preventDefault();
                            executeRichTextCommand('underline');
                            break;
                    }
                }
            });
        });
    }
    
    function executeRichTextCommand(command) {
        // Use the tracked active editor
        const activeEditor = window.activeRichEditor || document.activeElement;
        
        if (!activeEditor || !activeEditor.classList.contains('rich-editor')) {
            console.warn('No active rich editor found');
            return;
        }
        
        console.log('🔧 Executing command:', command, 'on editor:', activeEditor.id);
        
        try {
            // Ensure the editor has focus
            activeEditor.focus();
            
            // Handle special commands
            if (command === 'heading') {
                toggleHeading(activeEditor);
            } else if (command === 'removeFormat') {
                clearFormatting(activeEditor);
            } else {
                // Use standard execCommand for other commands
                document.execCommand(command, false, null);
            }
            
        } catch (error) {
            console.error('Error executing command:', command, error);
        }
    }
    
    function toggleHeading(editor) {
        const selection = window.getSelection();
        if (selection.rangeCount === 0) return;
        
        const range = selection.getRangeAt(0);
        const selectedText = range.toString();
        
        if (selectedText) {
            const heading = document.createElement('h3');
            heading.textContent = selectedText;
            range.deleteContents();
            range.insertNode(heading);
            
            // Clear selection and place cursor after
            selection.removeAllRanges();
            const newRange = document.createRange();
            newRange.setStartAfter(heading);
            newRange.collapse(true);
            selection.addRange(newRange);
        } else {
            // If no selection, create empty heading at cursor position
            const heading = document.createElement('h3');
            heading.innerHTML = 'Heading';
            range.insertNode(heading);
            
            // Select the heading text for easy editing
            const newRange = document.createRange();
            newRange.selectNodeContents(heading);
            selection.removeAllRanges();
            selection.addRange(newRange);
        }
    }
    
    function clearFormatting(editor) {
        const selection = window.getSelection();
        
        if (selection.rangeCount === 0) {
            // If no selection, clear formatting of entire editor
            const content = editor.innerHTML;
            // Strip all HTML tags except line breaks
            editor.innerHTML = content
                .replace(/<br\s*\/?>/gi, '\n')  // Convert <br> to newlines temporarily
                .replace(/<[^>]+>/g, '')        // Remove all HTML tags
                .replace(/\n/g, '<br>')         // Convert newlines back to <br>
                .trim();
        } else {
            // If there's a selection, only clear formatting of selected text
            try {
                // Try the standard removeFormat command first
                document.execCommand('removeFormat', false, null);
                
                // Also remove any remaining tags manually
                const range = selection.getRangeAt(0);
                const selectedContent = range.extractContents();
                
                // Create a temporary div to clean the content
                const tempDiv = document.createElement('div');
                tempDiv.appendChild(selectedContent);
                
                // Strip HTML but preserve text and line breaks
                const cleanText = tempDiv.innerHTML
                    .replace(/<br\s*\/?>/gi, '\n')
                    .replace(/<[^>]+>/g, '')
                    .replace(/\n/g, '<br>');
                
                // Create new text node and insert
                const textFragment = document.createDocumentFragment();
                if (cleanText.includes('<br>')) {
                    // Handle line breaks
                    const parts = cleanText.split('<br>');
                    parts.forEach((part, index) => {
                        if (index > 0) {
                            textFragment.appendChild(document.createElement('br'));
                        }
                        if (part) {
                            textFragment.appendChild(document.createTextNode(part));
                        }
                    });
                } else {
                    textFragment.appendChild(document.createTextNode(cleanText));
                }
                
                range.insertNode(textFragment);
                
            } catch (error) {
                console.error('Error clearing formatting:', error);
                // Fallback: just use removeFormat
                document.execCommand('removeFormat', false, null);
            }
        }
        
        console.log('🔧 Formatting cleared for editor:', editor.id);
    }

    // ========================================
    // IMAGE UPLOAD
    // ========================================

    function handleImageUpload(e) {
        const file = e.target.files[0];
        if (!file) return;
        
        // Validate file type
        if (!file.type.startsWith('image/')) {
            showError('Please select a valid image file');
            return;
        }
        
        // Validate file size (5MB max)
        if (file.size > 5 * 1024 * 1024) {
            showError('Image file must be smaller than 5MB');
            return;
        }
        
        // Store file reference
        uploadedImageFile = file;
        
        // Create preview
        const reader = new FileReader();
        reader.onload = (e) => {
            imagePreview.innerHTML = `<img src="${e.target.result}" alt="Profile preview">`;
            imagePreview.classList.add('has-image');
            removeImageBtn.classList.remove('hidden');
        };
        reader.readAsDataURL(file);
    }

    function removeImage() {
        uploadedImageFile = null;
        imagePreview.innerHTML = `
            <i class="fas fa-user"></i>
            <span>Upload your photo</span>
        `;
        imagePreview.classList.remove('has-image');
        removeImageBtn.classList.add('hidden');
        profileImageInput.value = '';
    }

    // ========================================
    // FORM SUBMISSION
    // ========================================

    async function handleRegister(e) {
        e.preventDefault();
        
        // Final validation
        if (!validateCurrentStep()) {
            return;
        }
        
        // Clear previous messages
        hideMessages();
        
        // Collect all form data
        const formData = {};
        Object.values(formInputs).forEach(stepInputs => {
            Object.entries(stepInputs).forEach(([key, input]) => {
                if (key === 'defaultTerms' || key === 'defaultProjectDescription') {
                    // For rich editors, get innerHTML content
                    formData[key] = input.innerHTML.trim();
                } else {
                    formData[key] = input.value.trim();
                }
            });
        });
        
        // Add metadata
        formData.userAgent = navigator.userAgent;
        formData.registrationTimestamp = new Date().toISOString();
        
        // Add image if uploaded
        if (uploadedImageFile) {
            formData.profileImage = uploadedImageFile;
        }
        
        console.log('📝 Sending registration data:', {
            ...formData,
            password: formData.password ? '[SET]' : '[MISSING]',
            passwordConfirm: formData.passwordConfirm ? '[SET]' : '[MISSING]',
            profileImage: uploadedImageFile ? `[FILE: ${uploadedImageFile.name}]` : '[NONE]'
        });
        
        // Show loading state
        setLoading(true);
        
        try {
            // Attempt registration
            const response = await window.authManager.register(formData);
            
            // Show enhanced success message
            showSuccess('🎉 Kontoen din er opprettet! Du blir automatisk sendt til innloggingssiden...');
            
            // Redirect to login after 3 seconds
            setTimeout(() => {
                window.location.href = '/login';
            }, 3000);
            
        } catch (error) {
            console.error('Registration failed:', error);
            
            // Show error message
            if (error.message.includes('already exists')) {
                showError('An account with this email already exists');
                goToStep(1); // Go back to step 1 to fix email
            } else if (error.message.includes('network')) {
                showError('Network error. Please check your connection.');
            } else {
                showError('Registration failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    }

    // ========================================
    // UTILITY FUNCTIONS
    // ========================================

    function isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
        successMessage.style.display = 'none';
        
        // Scroll to top to show message
        document.querySelector('.register-card').scrollTo({
            top: 0,
            behavior: 'smooth'
        });
    }

    function showSuccess(message) {
        successMessage.textContent = message;
        successMessage.style.display = 'block';
        errorMessage.style.display = 'none';
        
        // Add show class for animation
        successMessage.classList.add('show');
        
        // Scroll to top to show message
        document.querySelector('.register-card').scrollTo({
            top: 0,
            behavior: 'smooth'
        });
        
        // Flash the page briefly to draw attention
        document.body.style.backgroundColor = 'rgba(34, 197, 94, 0.05)';
        setTimeout(() => {
            document.body.style.backgroundColor = '';
        }, 300);
        
        // Remove animation class after animation completes
        setTimeout(() => {
            successMessage.classList.remove('show');
        }, 600);
    }

    function hideMessages() {
        errorMessage.style.display = 'none';
        errorMessage.textContent = '';
        successMessage.style.display = 'none';
        successMessage.textContent = '';
    }

    function setLoading(loading) {
        // Disable navigation during loading
        nextBtn.disabled = loading;
        prevBtn.disabled = loading;
        submitBtn.disabled = loading;
        
        // Update submit button
        btnText.style.display = loading ? 'none' : 'inline';
        btnLoading.style.display = loading ? 'inline' : 'none';
        
        // Disable all inputs during loading
        Object.values(formInputs).forEach(stepInputs => {
            Object.values(stepInputs).forEach(input => {
                input.disabled = loading;
            });
        });
        
        // Disable image upload
        uploadBtn.disabled = loading;
        removeImageBtn.disabled = loading;
        profileImageInput.disabled = loading;
    }

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && e.ctrlKey) {
            // Ctrl+Enter to go to next step or submit
            if (currentStep < totalSteps) {
                handleNext();
            } else {
                registerForm.dispatchEvent(new Event('submit'));
            }
        }
    });
});