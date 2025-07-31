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

    // Check if user is already logged in
    checkExistingSession();

    // Load remembered email
    loadRememberedEmail();

    // Form submission
    loginForm.addEventListener('submit', handleLogin);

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
}); 