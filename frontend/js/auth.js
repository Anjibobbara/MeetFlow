/**
 * MeetFlow Auth Form Event Handlers
 */

document.addEventListener('DOMContentLoaded', () => {
    const loginForm = document.getElementById('login-form');
    const registerForm = document.getElementById('register-form');

    // Handle Login Form Submission
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const emailInput = document.getElementById('email');
            const passwordInput = document.getElementById('password');
            const rememberInput = document.getElementById('remember');
            const submitBtn = document.getElementById('login-submit-btn');

            const email = emailInput.value.trim();
            const password = passwordInput.value;
            const remember = rememberInput ? rememberInput.checked : false;

            if (!email || !password) {
                API.showToast('Please enter both email and password.', 'danger');
                return;
            }

            try {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span>Signing In...</span>';

                const response = await API.post('/auth/login', { email, password, remember });
                API.showToast(response.message || 'Login successful!', 'success');

                setTimeout(() => {
                    window.location.href = '/dashboard';
                }, 800);
            } catch (error) {
                API.showToast(error.message || 'Invalid credentials', 'danger');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<span>Sign In</span>';
            }
        });
    }

    // Handle Register Form Submission
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const nameInput = document.getElementById('name');
            const emailInput = document.getElementById('email');
            const passwordInput = document.getElementById('password');
            const confirmInput = document.getElementById('confirm_password');
            const submitBtn = document.getElementById('register-submit-btn');

            const name = nameInput.value.trim();
            const email = emailInput.value.trim();
            const password = passwordInput.value;
            const confirm_password = confirmInput.value;

            if (!name || !email || !password || !confirm_password) {
                API.showToast('Please fill in all required fields.', 'danger');
                return;
            }

            if (password !== confirm_password) {
                API.showToast('Passwords do not match.', 'danger');
                return;
            }

            if (password.length < 6) {
                API.showToast('Password must be at least 6 characters long.', 'danger');
                return;
            }

            try {
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<span>Creating Account...</span>';

                const response = await API.post('/auth/register', {
                    name,
                    email,
                    password,
                    confirm_password
                });

                API.showToast(response.message || 'Account created successfully!', 'success');

                setTimeout(() => {
                    window.location.href = '/dashboard';
                }, 800);
            } catch (error) {
                API.showToast(error.message || 'Registration failed.', 'danger');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = '<span>Create Account</span>';
            }
        });
    }
});
