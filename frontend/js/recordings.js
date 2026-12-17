/**
 * MeetFlow Recordings Dashboard Controller
 */

let allRecordings = [];

document.addEventListener('DOMContentLoaded', async () => {
    await loadRecordings();
    setupSearchFilter();
    setupRecordingActions();
});

async function loadRecordings() {
    try {
        const response = await API.get('/recordings');
        allRecordings = response.recordings || [];
        renderRecordingsTable(allRecordings);
    } catch (error) {
        console.error('Error loading recordings:', error);
        API.showToast('Failed to load meeting recordings.', 'danger');
    }
}

function renderRecordingsTable(recordings) {
    const tbody = document.getElementById('recordings-tbody');
    if (!tbody) return;

    if (recordings.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="6" class="text-center" style="padding: 2.5rem; color: var(--text-secondary);">
                    <div style="font-size: 2rem; margin-bottom: 0.5rem;">🔴</div>
                    <div style="font-weight: 600;">No recordings available</div>
                    <div style="font-size: 0.85rem; margin-top: 0.25rem;">Recordings captured during live meetings will appear here.</div>
                </td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = recordings.map(rec => {
        const dateStr = rec.created_at
            ? new Date(rec.created_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })
            : 'Recently';
            
        const sizeMb = (rec.file_size / (1024 * 1024)).toFixed(2);

        return `
            <tr>
                <td style="font-weight: 600;">${escapeHtml(rec.meeting_title)}</td>
                <td><code style="background: var(--bg-card); padding: 0.2rem 0.5rem; border-radius: 4px;">${rec.meeting_code}</code></td>
                <td>${dateStr}</td>
                <td>${sizeMb} MB</td>
                <td><span class="badge badge-success">Ready</span></td>
                <td>
                    <div style="display: flex; gap: 0.5rem;">
                        <button class="btn btn-primary btn-sm" data-action="play" data-id="${Number(rec.id)}" data-title="${escapeHtml(rec.meeting_title)}">Play</button>
                        <a href="${rec.download_url}" download class="btn btn-secondary btn-sm">Download</a>
                        <button class="btn btn-danger btn-sm" data-action="delete" data-id="${Number(rec.id)}">Delete</button>
                    </div>
                </td>
            </tr>
        `;
    }).join('');
}

function setupRecordingActions() {
    const tbody = document.getElementById('recordings-tbody');
    if (!tbody) return;

    tbody.addEventListener('click', (event) => {
        const button = event.target.closest('button[data-action]');
        if (!button) return;
        const id = button.dataset.id;
        if (button.dataset.action === 'play') {
            playRecording(id, button.dataset.title || 'Meeting recording');
        } else if (button.dataset.action === 'delete') {
            deleteRecording(id);
        }
    });
}

function playRecording(id, title) {
    const player = document.getElementById('recording-video-player');
    const playerTitle = document.getElementById('player-title');
    const modal = document.getElementById('modal-video-player');

    if (player && modal) {
        playerTitle.textContent = title;
        player.src = `/api/recordings/${encodeURIComponent(id)}/play`;
        modal.classList.add('active');
        player.play().catch(() => {});
    }
}

async function deleteRecording(recordingId) {
    if (!confirm('Are you sure you want to delete this meeting recording? This action cannot be undone.')) {
        return;
    }

    try {
        await API.delete(`/recordings/${recordingId}`);
        API.showToast('Recording deleted successfully.', 'success');
        await loadRecordings();
    } catch (error) {
        API.showToast(error.message || 'Failed to delete recording.', 'danger');
    }
}

function setupSearchFilter() {
    const searchInput = document.getElementById('recording-search');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            const filtered = allRecordings.filter(r => 
                (r.meeting_title && r.meeting_title.toLowerCase().includes(query)) ||
                (r.meeting_code && r.meeting_code.toLowerCase().includes(query))
            );
            renderRecordingsTable(filtered);
        });
    }
}

function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
        modal.classList.remove('active');
        const player = document.getElementById('recording-video-player');
        if (player) {
            player.pause();
            player.src = '';
        }
    }
}

function escapeHtml(str) {
    return str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') : '';
}
