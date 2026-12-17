/**
 * MeetFlow Dashboard Controller
 */

let currentUser = null;

document.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadDashboardData();
    await loadNotifications();
    setupEventListeners();
});

// Verify authenticated user session
async function checkAuth() {
    try {
        const response = await API.get('/auth/me');
        if (!response.authenticated || !response.user) {
            window.location.href = '/login';
            return;
        }

        currentUser = response.user;
        renderUserInfo();
    } catch (error) {
        console.error('Auth verification failed:', error);
        window.location.href = '/login';
    }
}

// Render user profile info in topbar & welcome header
function renderUserInfo() {
    if (!currentUser) return;

    const nameDisplay = document.getElementById('user-name-display');
    const avatarDisplay = document.getElementById('user-avatar');
    const welcomeText = document.getElementById('welcome-text');

    if (nameDisplay) nameDisplay.textContent = currentUser.name;
    if (welcomeText) welcomeText.textContent = `Welcome back, ${currentUser.name}!`;

    if (avatarDisplay) {
        const initials = currentUser.name.split(' ').map(n => n[0]).join('').toUpperCase().substring(0, 2);
        avatarDisplay.textContent = initials || '👤';
    }
}

// Fetch user meetings & stats
async function loadDashboardData() {
    try {
        const response = await API.get('/meetings');
        const meetings = response.meetings || [];

        renderMeetingsTable(meetings);
        calculateStats(meetings);

        // Fetch recordings count
        try {
            const recRes = await API.get('/recordings');
            const recs = recRes.recordings || [];
            const recCountElem = document.getElementById('stat-recordings-count');
            if (recCountElem) recCountElem.textContent = recs.length;
        } catch (e) {
            console.warn('Failed to load recordings count:', e);
        }
    } catch (error) {
        console.error('Error loading dashboard meetings:', error);
        API.showToast('Failed to load meeting list.', 'danger');
    }
}

// Fetch & render notifications badge
async function loadNotifications() {
    try {
        const res = await API.get('/notifications');
        const unreadCount = res.unread_count || 0;
        const badge = document.getElementById('notif-badge');
        if (badge) {
            badge.textContent = unreadCount;
            badge.classList.toggle('hidden', unreadCount === 0);
        }
    } catch (err) {
        console.warn('Failed to load notifications:', err);
    }
}

// Render notification modal list
async function renderNotificationsModal() {
    const container = document.getElementById('notif-modal-list');
    if (!container) return;

    try {
        const res = await API.get('/notifications');
        const list = res.notifications || [];

        if (list.length === 0) {
            container.innerHTML = `
                <div class="text-center" style="padding: 1.5rem; color: var(--text-secondary);">
                    <div>🔔</div>
                    <div>No notifications</div>
                </div>
            `;
            return;
        }

        container.innerHTML = list.map(n => {
            const dateStr = n.created_at ? new Date(n.created_at).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' }) : '';
            return `
                <div style="padding: 0.85rem; background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-color); ${n.is_read ? 'opacity: 0.7;' : 'border-left: 3px solid var(--primary);'}">
                    <div style="font-weight: 600; font-size: 0.9rem; margin-bottom: 0.2rem; color: var(--text-primary); display: flex; justify-content: space-between;">
                        <span>${escapeHtml(n.title)}</span>
                        <span style="font-size: 0.75rem; color: var(--text-secondary); font-weight: normal;">${dateStr}</span>
                    </div>
                    <div style="font-size: 0.85rem; color: var(--text-secondary);">${escapeHtml(n.message)}</div>
                </div>
            `;
        }).join('');
    } catch (err) {
        container.innerHTML = `<div class="text-center" style="color: var(--danger);">Error loading notifications</div>`;
    }
}

async function markAllNotificationsRead() {
    try {
        await API.patch('/notifications/read-all');
        await loadNotifications();
        await renderNotificationsModal();
        API.showToast('All notifications marked as read.', 'success');
    } catch (err) {
        API.showToast('Failed to mark notifications read.', 'danger');
    }
}

// Render meetings in summary data table
function renderMeetingsTable(meetings) {
    const tbody = document.getElementById('upcoming-meetings-tbody');
    if (!tbody) return;

    if (meetings.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center" style="padding: 2.5rem; color: var(--text-secondary);">
                    <div style="font-size: 2rem; margin-bottom: 0.5rem;">📅</div>
                    <div style="font-weight: 600;">No upcoming meetings</div>
                    <div style="font-size: 0.85rem; margin-top: 0.25rem;">Start an instant meeting or schedule your first session.</div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = meetings.map(m => {
        let statusBadge = `<span class="badge badge-info">${m.status}</span>`;
        if (m.status === 'live') statusBadge = `<span class="badge badge-success">🔴 Live</span>`;
        if (m.status === 'completed') statusBadge = `<span class="badge badge-warning">Completed</span>`;

        const dateStr = m.scheduled_at 
            ? new Date(m.scheduled_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
            : new Date(m.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

        return `
            <tr>
                <td style="font-weight: 600;">${escapeHtml(m.title)}</td>
                <td><code style="background: var(--bg-card); padding: 0.2rem 0.5rem; border-radius: 4px;">${m.meeting_code}</code></td>
                <td>${dateStr}</td>
                <td>${escapeHtml(m.host_name || 'Host')}</td>
                <td>${statusBadge}</td>
                <td>
                    <button class="btn btn-primary btn-sm" onclick="joinMeetingByCode('${m.meeting_code}')">
                        ${m.status === 'live' ? 'Join Now' : 'Enter Lobby'}
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}

// Calculate dashboard statistics
function calculateStats(meetings) {
    const monthCount = document.getElementById('stat-month-count');
    const hoursCount = document.getElementById('stat-hours-count');
    const hostedCount = document.getElementById('stat-hosted-count');

    if (monthCount) monthCount.textContent = meetings.length;
    if (hostedCount) hostedCount.textContent = meetings.filter(m => m.host_id === currentUser.id).length;

    const totalMinutes = meetings.reduce((sum, m) => sum + (m.duration || 60), 0);
    const hours = (totalMinutes / 60).toFixed(1);
    if (hoursCount) hoursCount.textContent = `${hours}h`;
}

// Setup Dashboard Event Listeners
function setupEventListeners() {
    // Logout button
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
            try {
                await API.post('/auth/logout');
                API.showToast('Logged out successfully.', 'info');
                setTimeout(() => window.location.href = '/login', 500);
            } catch (err) {
                window.location.href = '/login';
            }
        });
    }

    // Notification Trigger
    const notifBtn = document.getElementById('notif-btn');
    if (notifBtn) {
        notifBtn.addEventListener('click', async () => {
            openModal('modal-notifications');
            await renderNotificationsModal();
        });
    }

    // Modal & Card Triggers
    const startBtn = document.getElementById('action-start-instant');
    if (startBtn) {
        startBtn.addEventListener('click', () => openModal('modal-start-instant'));
    }

    const joinBtn = document.getElementById('action-join-code');
    if (joinBtn) {
        joinBtn.addEventListener('click', (e) => {
            if (e.target.closest('#inline-join-code') || e.target.closest('#inline-join-btn')) return;
            openModal('modal-join-code');
        });
    }

    const scheduleCard = document.getElementById('action-schedule-nav');
    if (scheduleCard) {
        scheduleCard.addEventListener('click', () => {
            window.location.href = '/schedule';
        });
    }

    // Inline Join Code Button Handler
    const inlineJoinBtn = document.getElementById('inline-join-btn');
    const inlineJoinInput = document.getElementById('inline-join-code');
    const handleInlineJoin = async () => {
        let code = inlineJoinInput ? inlineJoinInput.value.trim() : '';
        if (code.includes('code=')) {
            code = code.split('code=')[1].split('&')[0];
        }
        if (!code) {
            openModal('modal-join-code');
            return;
        }

        try {
            const response = await API.post(`/meetings/${code}/join`, {});
            API.showToast('Access granted! Redirecting to meeting room...', 'success');
            setTimeout(() => {
                window.location.href = `/meeting?code=${response.meeting.meeting_code}`;
            }, 600);
        } catch (error) {
            if (error.message && error.message.toLowerCase().includes('password')) {
                document.getElementById('join-code-input').value = code;
                openModal('modal-join-code');
            } else {
                API.showToast(error.message || 'Failed to join meeting.', 'danger');
            }
        }
    };

    if (inlineJoinBtn) {
        inlineJoinBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            handleInlineJoin();
        });
    }

    if (inlineJoinInput) {
        inlineJoinInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                handleInlineJoin();
            }
        });
    }

    // Instant Meeting Submit
    const instantForm = document.getElementById('instant-meeting-form');
    if (instantForm) {
        instantForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const title = document.getElementById('instant-title').value.trim();
            const allowScreen = document.getElementById('instant-screen-share').checked;
            const allowChat = document.getElementById('instant-chat').checked;

            try {
                const response = await API.post('/meetings', {
                    title: title || 'Instant Sync Meeting',
                    allow_screen_share: allowScreen,
                    allow_chat: allowChat
                });

                API.showToast('Meeting created! Redirecting to lobby...', 'success');
                closeModal('modal-start-instant');
                setTimeout(() => {
                    window.location.href = `/meeting?code=${response.meeting.meeting_code}`;
                }, 800);
            } catch (error) {
                API.showToast(error.message || 'Failed to create meeting.', 'danger');
            }
        });
    }

    // Join Code Submit
    const joinForm = document.getElementById('join-meeting-form');
    if (joinForm) {
        joinForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            let rawInput = document.getElementById('join-code-input').value.trim();
            const password = document.getElementById('join-password-input').value;

            // Extract code if user pasted a full URL
            if (rawInput.includes('code=')) {
                rawInput = rawInput.split('code=')[1].split('&')[0];
            }

            if (!rawInput) {
                API.showToast('Please enter a valid meeting code.', 'danger');
                return;
            }

            try {
                const response = await API.post(`/meetings/${rawInput}/join`, { password });
                API.showToast('Access granted! Joining room...', 'success');
                closeModal('modal-join-code');
                setTimeout(() => {
                    window.location.href = `/meeting?code=${response.meeting.meeting_code}`;
                }, 800);
            } catch (error) {
                API.showToast(error.message || 'Could not join meeting.', 'danger');
            }
        });
    }
}

// Join meeting helper function
function joinMeetingByCode(code) {
    window.location.href = `/meeting?code=${code}`;
}

// Modal helper functions
function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.add('active');
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) modal.classList.remove('active');
}

function escapeHtml(str) {
    return str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}

