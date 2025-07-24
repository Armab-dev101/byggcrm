/**
 * Register Page JavaScript
 */

document.addEventListener('DOMContentLoaded', () => {
    const registerForm = document.getElementById('register-form');
    const submitBtn = document.getElementById('submit-btn');
    const btnText = document.getElementById('btn-text');
    const btnLoading = document.getElementById('btn-loading');
    const errorMessage = document.getElementById('error-message');
    const successMessage = document.getElementById('success-message');
    
    // All form inputs
    const formInputs = {
        name: document.getElementById('name'),
        email: document.getElementById('email'),
        password: document.getElementById('password'),
        passwordConfirm: document.getElementById('passwordConfirm'),
        website: document.getElementById('website'),
        companyName: document.getElementById('companyName'),
        orgNumber: document.getElementById('orgNumber'),
        companyAddress: document.getElementById('companyAddress'),
        postalCode: document.getElementById('postalCode'),
        city: document.getElementById('city'),
        language: document.getElementById('language'),
        currency: document.getElementById('currency'),
        default_vat: document.getElementById('default_vat'),
        theme_color: document.getElementById('theme_color'),
        standardExpiryDays: document.getElementById('standardExpiryDays')
    };

    // Focus on first input
    formInputs.name.focus();

    // Form submission
    registerForm.addEventListener('submit', handleRegister);

    /**
     * Handle registration form submission
     */
    async function handleRegister(e) {
        e.preventDefault();
        
        // Clear previous messages
        hideMessages();
        
        // Get form values
        const formData = {};
        for (const [key, input] of Object.entries(formInputs)) {
            formData[key] = input.value.trim();
        }
        
        // Add additional metadata for webhook
        formData.userAgent = navigator.userAgent;
        formData.registrationTimestamp = new Date().toISOString();
        
        // Debug logging
        console.log('📝 Sending registration data:', {
            name: formData.name,
            email: formData.email,
            password: formData.password ? '[SET]' : '[MISSING]',
            passwordConfirm: formData.passwordConfirm ? '[SET]' : '[MISSING]',
            companyName: formData.companyName,
            website: formData.website,
            theme_color: formData.theme_color,
            userAgent: formData.userAgent.substring(0, 50) + '...',
            allKeys: Object.keys(formData)
        });
        
        // Validate form
        const validation = validateForm(formData);
        if (!validation.valid) {
            showError(validation.message);
            return;
        }
        
        // Show loading state
        setLoading(true);
        
        try {
            // Attempt registration
            const response = await window.authManager.register(formData);
            
            // Show enhanced success message
            showSuccess('🎉 Kontoen din er opprettet! Du blir automatisk sendt til innloggingssiden...');
            
            // Redirect to login after 3 seconds (give more time to read message)
            setTimeout(() => {
                window.location.href = '/login';
            }, 3000);
            
        } catch (error) {
            console.error('Registration failed:', error);
            
            // Show error message
            if (error.message.includes('already exists')) {
                showError('An account with this email already exists');
            } else if (error.message.includes('network')) {
                showError('Network error. Please check your connection.');
            } else {
                showError('Registration failed. Please try again.');
            }
        } finally {
            setLoading(false);
        }
    }

    /**
     * Validate form data
     */
    function validateForm(data) {
        // Check required fields
        if (!data.name) {
            return { valid: false, message: 'Full name is required' };
        }
        
        if (!data.email) {
            return { valid: false, message: 'Email is required' };
        }
        
        if (!Utils.validateEmail(data.email)) {
            return { valid: false, message: 'Please enter a valid email address' };
        }
        
        if (!data.password) {
            return { valid: false, message: 'Password is required' };
        }
        
        if (data.password.length < 8) {
            return { valid: false, message: 'Password must be at least 8 characters long' };
        }
        
        if (data.password !== data.passwordConfirm) {
            return { valid: false, message: 'Passwords do not match' };
        }
        
        if (!data.companyName) {
            return { valid: false, message: 'Company name is required' };
        }
        
        // Validate website URL if provided
        if (data.website && !isValidUrl(data.website)) {
            return { valid: false, message: 'Please enter a valid website URL' };
        }
        
        // Validate numeric fields
        const vat = parseFloat(data.default_vat);
        if (isNaN(vat) || vat < 0 || vat > 100) {
            return { valid: false, message: 'VAT must be between 0 and 100' };
        }
        
        const expiry = parseInt(data.standardExpiryDays);
        if (isNaN(expiry) || expiry < 1 || expiry > 365) {
            return { valid: false, message: 'Quote expiry must be between 1 and 365 days' };
        }
        
        return { valid: true };
    }

    /**
     * Validate URL
     */
    function isValidUrl(string) {
        try {
            new URL(string);
            return true;
        } catch (_) {
            return false;
        }
    }

    /**
     * Show error message
     */
    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
        successMessage.style.display = 'none';
        
        // Scroll to top to show message
        registerForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    /**
     * Show success message with enhanced visual feedback
     */
    function showSuccess(message) {
        successMessage.textContent = message;
        successMessage.style.display = 'block';
        errorMessage.style.display = 'none';
        
        // Add show class for animation
        successMessage.classList.add('show');
        
        // Scroll to top to show message
        registerForm.scrollIntoView({ behavior: 'smooth', block: 'start' });
        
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

    /**
     * Hide all messages
     */
    function hideMessages() {
        errorMessage.style.display = 'none';
        errorMessage.textContent = '';
        successMessage.style.display = 'none';
        successMessage.textContent = '';
    }

    /**
     * Set loading state
     */
    function setLoading(loading) {
        submitBtn.disabled = loading;
        btnText.style.display = loading ? 'none' : 'inline';
        btnLoading.style.display = loading ? 'inline' : 'none';
        
        // Disable all inputs during loading
        Object.values(formInputs).forEach(input => {
            input.disabled = loading;
        });
    }

    // Real-time validation for password confirmation
    formInputs.passwordConfirm.addEventListener('input', () => {
        if (formInputs.passwordConfirm.value && formInputs.password.value !== formInputs.passwordConfirm.value) {
            formInputs.passwordConfirm.setCustomValidity('Passwords do not match');
        } else {
            formInputs.passwordConfirm.setCustomValidity('');
        }
    });

    // Auto-format website URL
    formInputs.website.addEventListener('blur', () => {
        let value = formInputs.website.value.trim();
        if (value && !value.startsWith('http://') && !value.startsWith('https://')) {
            formInputs.website.value = 'https://' + value;
        }
    });
}); 