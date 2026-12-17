/**
 * MeetFlow Meeting History Controller
 */

let allHistory = [];
let currentFilter = 'all';
let currentUserId = null;

document.addEventListener('DOMContentLoaded', async () => {
    try {
        const meRes = await API.get('/auth/me');
        if (meRes.authenticated && meRes.user) {
            currentUserId = meRes.user.id;
        }

        const meetingsRes = await API.get('/meetings');
        allHistory = meetingsRes.meetings || [];
        renderHistoryTable();
        setupFilters();
    } catch (err) {
        console.error('Failed to load history:', err);
    }
});

function renderHistoryTable() {
    const tbody = document.getElementById('history-tbody');
    if (!tbody) return;

    let filtered = allHistory;
    if (currentFilter === 'hosted') {
        filtered = allHistory.filter(m => m.host_id === currentUserId);
    } else if (currentFilter === 'attended') {
        filtered = allHistory.filter(m => m.host_id !== currentUserId);
    }

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center" style="padding: 2.5rem; color: var(--text-secondary);">
                    <div style="font-size: 2rem; margin-bottom: 0.5rem;">🕒</div>
                    <div style="font-weight: 600;">No history logs found</div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = filtered.map(m => {
        const dateStr = m.created_at
            ? new Date(m.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
            : 'N/A';

        let badge = `<span class="badge badge-info">${m.status}</span>`;
        if (m.status === 'live') badge = `<span class="badge badge-success">🔴 Live</span>`;

        return `
            <tr>
                <td style="font-weight: 600;">${escapeHtml(m.title)}</td>
                <td><code style="background: var(--bg-card); padding: 0.2rem 0.5rem; border-radius: 4px;">${m.meeting_code}</code></td>
                <td>${dateStr}</td>
                <td>${m.duration} mins</td>
                <td>${escapeHtml(m.host_name || 'Host')}</td>
                <td>${badge}</td>
            </tr>
        `;
    }).join('');
}

function setupFilters() {
    const btnAll = document.getElementById('filter-all');
    const btnHosted = document.getElementById('filter-hosted');
    const btnAttended = document.getElementById('filter-attended');

    if (btnAll) btnAll.addEventListener('click', () => setFilter('all'));
    if (btnHosted) btnHosted.addEventListener('click', () => setFilter('hosted'));
    if (btnAttended) btnAttended.addEventListener('click', () => setFilter('attended'));
}

function setFilter(filter) {
    currentFilter = filter;
    ['filter-all', 'filter-hosted', 'filter-attended'].forEach(id => {
        const btn = document.getElementById(id);
        if (btn) btn.className = `btn btn-sm ${id === `filter-${filter}` ? 'btn-primary' : 'btn-outline'}`;
    });
    renderHistoryTable();
}

function escapeHtml(str) {
    return str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}
