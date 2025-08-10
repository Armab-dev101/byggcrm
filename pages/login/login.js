/**
 * Login Page JavaScript
 */

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const emailInput = document.getElementById('email');
    const passwordInput = document.getElementById('password');
    const rememberInput = document.getElementById('remember');
    const submitBtn = document.getElementById('submit-btn');
    const btnText = document.getElementById('btn-text');
    const btnLoading = document.getElementById('btn-loading');
    const errorMessage = document.getElementById('error-message');
    const successMessage = document.getElementById('success-message');

    // Forgot password elements
    const forgotPasswordBtn = document.getElementById('forgot-password-btn');
    const forgotPasswordModal = document.getElementById('forgot-password-modal');
    const closeForgotModal = document.getElementById('close-forgot-modal');
    const forgotPasswordForm = document.getElementById('forgot-password-form');
    const resetEmailInput = document.getElementById('reset-email');
    const resetSubmitBtn = document.getElementById('reset-submit-btn');
    const resetBtnText = document.getElementById('reset-btn-text');
    const resetBtnLoading = document.getElementById('reset-btn-loading');
    const resetErrorMessage = document.getElementById('reset-error-message');
    const resetSuccessMessage = document.getElementById('reset-success-message');

    // Check if user is already logged in
    checkExistingSession();

    // Load remembered email
    loadRememberedEmail();

    // Form submission
    loginForm.addEventListener('submit', handleLogin);

    // Forgot password functionality
    forgotPasswordBtn.addEventListener('click', (e) => {
        e.preventDefault();
        openForgotPasswordModal();
    });

    closeForgotModal.addEventListener('click', closeForgotPasswordModal);
    forgotPasswordModal.addEventListener('click', (e) => {
        if (e.target === forgotPasswordModal) {
            closeForgotPasswordModal();
        }
    });

    forgotPasswordForm.addEventListener('submit', handleForgotPassword);

    /**
     * Check if user already has a session
     * Enhanced to handle session conflicts and stale data
     */
    async function checkExistingSession() {
        try {
            console.log('🔍 Login: Checking existing session...');
            const isAuth = await window.authManager.checkAuth();
            
            if (isAuth) {
                console.log('✅ Login: Valid session found, redirecting to dashboard');
                // Redirect to dashboard if already authenticated
                window.location.href = '/dashboard';
            } else {
                console.log('🚫 Login: No valid session found');
            }
        } catch (error) {
            console.warn('⚠️ Login: Session check failed:', error.message);
            
            // If auth check fails, ensure localStorage is clean
            if (window.authManager && window.authManager.clearStoredAuth) {
                window.authManager.clearStoredAuth();
                console.log('🧹 Login: Cleared potentially stale auth data');
            }
            
            // User not authenticated, stay on login page
        }
    }

    /**
     * Load remembered email if exists
     */
    function loadRememberedEmail() {
        const remembered = localStorage.getItem('crm_remember') === 'true';
        const email = localStorage.getItem('crm_email');
        
        if (remembered && email) {
            emailInput.value = email;
            rememberInput.checked = true;
            passwordInput.focus();
        } else {
            emailInput.focus();
        }
    }

    /**
     * Handle login form submission
     */
    async function handleLogin(e) {
        e.preventDefault();
        
        // Clear previous errors
        hideError();
        
        // Get form values
        const email = emailInput.value.trim();
        const password = passwordInput.value;
        const remember = rememberInput.checked;
        
        // Validate
        if (!email || !password) {
            showError('Please enter both email and password');
            return;
        }
        
        if (!Utils.validateEmail(email)) {
            showError('Please enter a valid email address');
            return;
        }
        
        // Show loading state
        setLoading(true);
        
        try {
            // Attempt login
            await window.authManager.login(email, password, remember);
            
            // Success - redirect to dashboard
            window.location.href = '/dashboard';
            
        } catch (error) {
            console.error('Login failed:', error);
            
            // Show error message
            if (error.message.includes('401')) {
                showError('Invalid email or password');
            } else if (error.message.includes('network')) {
                showError('Network error. Please check your connection.');
            } else {
                showError('Login failed. Please try again.');
            }
            
            // Clear password field
            passwordInput.value = '';
            passwordInput.focus();
        } finally {
            setLoading(false);
        }
    }

    /**
     * Show error message
     */
    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
        
        // Auto-hide after 5 seconds
        setTimeout(hideError, 5000);
    }

    /**
     * Hide error message
     */
    function hideError() {
        errorMessage.style.display = 'none';
        errorMessage.textContent = '';
    }

    /**
     * Set loading state
     */
    function setLoading(loading) {
        submitBtn.disabled = loading;
        btnText.style.display = loading ? 'none' : 'inline';
        btnLoading.style.display = loading ? 'inline' : 'none';
        
        // Disable inputs during loading
        emailInput.disabled = loading;
        passwordInput.disabled = loading;
        rememberInput.disabled = loading;
    }

    // Handle enter key in inputs
    [emailInput, passwordInput].forEach(input => {
        input.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                loginForm.dispatchEvent(new Event('submit'));
            }
        });
    });

    /**
     * Open forgot password modal
     */
    function openForgotPasswordModal() {
        forgotPasswordModal.style.display = 'flex';
        resetEmailInput.value = emailInput.value; // Pre-fill with login email if available
        resetEmailInput.focus();
        hideResetError();
        hideResetSuccess();
    }

    /**
     * Close forgot password modal
     */
    function closeForgotPasswordModal() {
        forgotPasswordModal.style.display = 'none';
        resetEmailInput.value = '';
        hideResetError();
        hideResetSuccess();
    }

    /**
     * Handle forgot password form submission
     */
    async function handleForgotPassword(e) {
        e.preventDefault();
        
        // Clear previous messages
        hideResetError();
        hideResetSuccess();
        
        // Get form values
        const email = resetEmailInput.value.trim();
        
        // Validate
        if (!email) {
            showResetError('Please enter your email address');
            return;
        }
        
        if (!Utils.validateEmail(email)) {
            showResetError('Please enter a valid email address');
            return;
        }
        
        // Show loading state
        setResetLoading(true);
        
        try {
            // Make password reset request through backend
            const response = await fetch('/api/auth/request-password-reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ email })
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to send reset email');
            }
            
            // Success
            showResetSuccess('Password reset email sent! Check your inbox for further instructions.');
            resetEmailInput.value = '';
            
            // Auto-close modal after 3 seconds
            setTimeout(() => {
                closeForgotPasswordModal();
            }, 3000);
            
        } catch (error) {
            console.error('Password reset failed:', error);
            showResetError(error.message || 'Failed to send reset email. Please try again.');
        } finally {
            setResetLoading(false);
        }
    }

    /**
     * Show reset error message
     */
    function showResetError(message) {
        resetErrorMessage.textContent = message;
        resetErrorMessage.style.display = 'block';
        resetSuccessMessage.style.display = 'none';
        
        // Auto-hide after 5 seconds
        setTimeout(hideResetError, 5000);
    }

    /**
     * Hide reset error message
     */
    function hideResetError() {
        resetErrorMessage.style.display = 'none';
        resetErrorMessage.textContent = '';
    }

    /**
     * Show reset success message
     */
    function showResetSuccess(message) {
        resetSuccessMessage.textContent = message;
        resetSuccessMessage.style.display = 'block';
        resetErrorMessage.style.display = 'none';
    }

    /**
     * Hide reset success message
     */
    function hideResetSuccess() {
        resetSuccessMessage.style.display = 'none';
        resetSuccessMessage.textContent = '';
    }

    /**
     * Set reset loading state
     */
    function setResetLoading(loading) {
        resetSubmitBtn.disabled = loading;
        resetBtnText.style.display = loading ? 'none' : 'inline';
        resetBtnLoading.style.display = loading ? 'inline' : 'none';
        resetEmailInput.disabled = loading;
    }

    /**
     * Show main success message
     */
    function showSuccess(message) {
        successMessage.textContent = message;
        successMessage.style.display = 'block';
        errorMessage.style.display = 'none';
        
        // Auto-hide after 5 seconds
        setTimeout(() => {
            successMessage.style.display = 'none';
        }, 5000);
    }
}); 