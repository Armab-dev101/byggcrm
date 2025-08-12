/**
 * Reset Password Page JavaScript
 */

document.addEventListener('DOMContentLoaded', () => {
    const loadingState = document.getElementById('loading-state');
    const invalidState = document.getElementById('invalid-state');
    const resetForm = document.getElementById('reset-form');
    const successState = document.getElementById('success-state');
    
    const newPasswordInput = document.getElementById('new-password');
    const confirmPasswordInput = document.getElementById('confirm-password');
    const resetSubmitBtn = document.getElementById('reset-submit-btn');
    const resetBtnText = document.getElementById('reset-btn-text');
    const resetBtnLoading = document.getElementById('reset-btn-loading');
    const errorMessage = document.getElementById('error-message');
    const successMessage = document.getElementById('success-message');

    let resetToken = null;
    let resetEmail = null;

    // Initialize the page
    init();

    async function init() {
        try {
            // Show loading state
            showState('loading');
            
            // Get URL parameters
            const urlParams = new URLSearchParams(window.location.search);
            resetToken = urlParams.get('token');
            resetEmail = urlParams.get('email');
            
            console.log('🔑 Reset password page loaded with:', { 
                hasToken: !!resetToken, 
                hasEmail: !!resetEmail 
            });

            // Validate parameters
            if (!resetToken || !resetEmail) {
                console.error('❌ Missing token or email parameters');
                showState('invalid');
                return;
            }

            // Validate token with backend
            const isValid = await validateResetToken(resetToken, resetEmail);
            
            if (isValid) {
                console.log('✅ Reset token is valid');
                showState('form');
                setupFormListeners();
            } else {
                console.error('❌ Reset token is invalid or expired');
                showState('invalid');
            }

        } catch (error) {
            console.error('❌ Error initializing reset password page:', error);
            showState('invalid');
        }
    }

    async function validateResetToken(token, email) {
        try {
            const response = await fetch('/api/auth/validate-reset-token', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ token, email })
            });

            return response.ok;
        } catch (error) {
            console.error('❌ Error validating reset token:', error);
            return false;
        }
    }

    function setupFormListeners() {
        // Form submission
        resetForm.addEventListener('submit', handleResetPassword);

        // Password confirmation validation
        confirmPasswordInput.addEventListener('input', validatePasswordMatch);
        newPasswordInput.addEventListener('input', validatePasswordMatch);

        // Enter key handling
        [newPasswordInput, confirmPasswordInput].forEach(input => {
            input.addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    resetForm.dispatchEvent(new Event('submit'));
                }
            });
        });
    }

    function validatePasswordMatch() {
        const password = newPasswordInput.value;
        const confirmPassword = confirmPasswordInput.value;
        
        if (confirmPassword && password !== confirmPassword) {
            confirmPasswordInput.setCustomValidity('Passwords do not match');
        } else {
            confirmPasswordInput.setCustomValidity('');
        }
    }

    async function handleResetPassword(e) {
        e.preventDefault();
        
        // Clear previous messages
        hideError();
        hideSuccess();
        
        // Get form values
        const newPassword = newPasswordInput.value.trim();
        const confirmPassword = confirmPasswordInput.value.trim();
        
        // Validate
        if (!newPassword) {
            showError('Please enter a new password');
            return;
        }
        
        if (newPassword.length < 8) {
            showError('Password must be at least 8 characters long');
            return;
        }
        
        if (newPassword !== confirmPassword) {
            showError('Passwords do not match');
            return;
        }
        
        // Show loading state
        setLoading(true);
        
        try {
            // Submit password reset
            const response = await fetch('/api/auth/confirm-password-reset', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    token: resetToken,
                    email: resetEmail,
                    password: newPassword
                })
            });
            
            if (!response.ok) {
                const errorData = await response.json();
                throw new Error(errorData.error || 'Failed to reset password');
            }
            
            // Success
            console.log('✅ Password reset successful');
            showState('success');
            
        } catch (error) {
            console.error('❌ Password reset failed:', error);
            showError(error.message || 'Failed to reset password. Please try again.');
        } finally {
            setLoading(false);
        }
    }

    function showState(state) {
        // Hide all states
        loadingState.style.display = 'none';
        invalidState.style.display = 'none';
        resetForm.style.display = 'none';
        successState.style.display = 'none';
        
        // Show requested state
        switch (state) {
            case 'loading':
                loadingState.style.display = 'block';
                break;
            case 'invalid':
                invalidState.style.display = 'block';
                break;
            case 'form':
                resetForm.style.display = 'block';
                newPasswordInput.focus();
                break;
            case 'success':
                successState.style.display = 'block';
                break;
        }
    }

    function showError(message) {
        errorMessage.textContent = message;
        errorMessage.style.display = 'block';
        successMessage.style.display = 'none';
        
        // Auto-hide after 5 seconds
        setTimeout(hideError, 5000);
    }

    function hideError() {
        errorMessage.style.display = 'none';
        errorMessage.textContent = '';
    }

    function showSuccess(message) {
        successMessage.textContent = message;
        successMessage.style.display = 'block';
        errorMessage.style.display = 'none';
    }

    function hideSuccess() {
        successMessage.style.display = 'none';
        successMessage.textContent = '';
    }

    function setLoading(loading) {
        resetSubmitBtn.disabled = loading;
        resetBtnText.style.display = loading ? 'none' : 'inline';
        resetBtnLoading.style.display = loading ? 'inline' : 'none';
        
        // Disable inputs during loading
        newPasswordInput.disabled = loading;
        confirmPasswordInput.disabled = loading;
    }
});



