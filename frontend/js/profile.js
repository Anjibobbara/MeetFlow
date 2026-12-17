/**
 * MeetFlow User Profile Controller
 */

document.addEventListener('DOMContentLoaded', async () => {
    await loadUserProfile();
    setupProfileForms();
});

async function loadUserProfile() {
    try {
        const response = await API.get('/users/profile');
        const user = response.user;

        if (user) {
            document.getElementById('name').value = user.name || '';
            document.getElementById('email').value = user.email || '';
        }
    } catch (error) {
        console.error('Failed to load profile:', error);
        API.showToast('Failed to load user profile.', 'danger');
    }
}

function setupProfileForms() {
    const profileForm = document.getElementById('profile-form');
    if (profileForm) {
        profileForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const name = document.getElementById('name').value.trim();
            if (!name) {
                API.showToast('Full name is required.', 'danger');
                return;
            }

            try {
                await API.put('/users/profile', { name });
                API.showToast('Profile updated successfully!', 'success');
            } catch (error) {
                API.showToast(error.message || 'Failed to update profile.', 'danger');
            }
        });
    }

    const passwordForm = document.getElementById('password-form');
    if (passwordForm) {
        passwordForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const current_password = document.getElementById('current_password').value;
            const new_password = document.getElementById('new_password').value;
            const confirm_password = document.getElementById('confirm_new_password').value;

            if (!current_password || !new_password || !confirm_password) {
                API.showToast('Please fill in all password fields.', 'danger');
                return;
            }

            if (new_password !== confirm_password) {
                API.showToast('New passwords do not match.', 'danger');
                return;
            }

            try {
                await API.put('/users/password', {
                    current_password,
                    new_password,
                    confirm_password
                });

                API.showToast('Password updated successfully!', 'success');
                passwordForm.reset();
            } catch (error) {
                API.showToast(error.message || 'Failed to update password.', 'danger');
            }
        });
    }
}
