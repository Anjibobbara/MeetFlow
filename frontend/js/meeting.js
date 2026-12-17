/**
 * MeetFlow Meeting Room Orchestrator & Coordinator
 */

let meetingData = null;
let currentUser = null;
let webrtc = null;
let chat = null;
let meetingTimerInterval = null;
let secondsElapsed = 0;

// Recording state
let mediaRecorder = null;
let recordedChunks = [];
let isRecording = false;
let resolveRecordingStop = null;

document.addEventListener('DOMContentLoaded', async () => {
    const urlParams = new URLSearchParams(window.location.search);
    const code = urlParams.get('code');

    if (!code) {
        alert('Invalid meeting URL or missing meeting code.');
        window.location.href = '/dashboard';
        return;
    }

    await verifyUserAndLoadMeeting(code);
    setupPreJoinLobby();
});

// Verify user authentication & fetch meeting details
async function verifyUserAndLoadMeeting(code) {
    try {
        const meRes = await API.get('/auth/me');
        if (!meRes.authenticated || !meRes.user) {
            window.location.href = `/login?redirect=${encodeURIComponent(window.location.href)}`;
            return;
        }
        currentUser = meRes.user;

        const meetingRes = await API.get(`/meetings/${code}`);
        meetingData = meetingRes.meeting;

        renderHeaderDetails();
    } catch (error) {
        console.error('Failed to load meeting:', error);
        alert(error.message || 'Meeting not found or access denied.');
        window.location.href = '/dashboard';
    }
}

// Render header details
function renderHeaderDetails() {
    if (!meetingData) return;

    document.getElementById('lobby-meeting-title').textContent = meetingData.title;
    document.getElementById('lobby-meeting-code').textContent = meetingData.meeting_code;
    document.getElementById('lobby-display-name').value = currentUser.name;

    document.getElementById('meeting-title-header').textContent = meetingData.title;
    document.getElementById('meeting-code-badge').textContent = meetingData.meeting_code;
    document.getElementById('name-local').textContent = currentUser.name;

    const lobbyName = document.getElementById('lobby-display-name');
    if (lobbyName) {
        lobbyName.readOnly = true;
        lobbyName.title = 'Your MeetFlow profile name is used in this meeting.';
    }

    // Copy invitation link listener
    document.getElementById('copy-link-btn').addEventListener('click', () => {
        const inviteUrl = window.location.href;
        navigator.clipboard.writeText(inviteUrl).then(() => {
            API.showToast('Meeting link copied to clipboard!', 'success');
        });
    });
}

// Pre-Join Lobby Setup & Hardware Test
async function setupPreJoinLobby() {
    const lobbyVideo = document.getElementById('lobby-video');
    const lobbyMicBtn = document.getElementById('lobby-mic-btn');
    const lobbyCamBtn = document.getElementById('lobby-cam-btn');
    const joinBtn = document.getElementById('join-room-btn');

    const settings = JSON.parse(localStorage.getItem('MeetFlow_settings') || '{}');
    let lobbyAudioEnabled = settings.muteOnJoin ? false : true;
    let lobbyVideoEnabled = settings.cameraOnJoin ?? true;
    let lobbyStream = null;

    lobbyMicBtn.className = `control-btn ${lobbyAudioEnabled ? 'active-on' : 'active-off'}`;
    lobbyCamBtn.className = `control-btn ${lobbyVideoEnabled ? 'active-on' : 'active-off'}`;

    try {
        lobbyStream = await navigator.mediaDevices.getUserMedia({ audio: lobbyAudioEnabled, video: lobbyVideoEnabled });
        lobbyVideo.srcObject = lobbyStream;
    } catch (err) {
        console.warn('Camera/Mic permission warning in lobby:', err);
    }


    lobbyMicBtn.addEventListener('click', () => {
        lobbyAudioEnabled = !lobbyAudioEnabled;
        if (lobbyStream && lobbyStream.getAudioTracks()[0]) {
            lobbyStream.getAudioTracks()[0].enabled = lobbyAudioEnabled;
        }
        lobbyMicBtn.className = `control-btn ${lobbyAudioEnabled ? 'active-on' : 'active-off'}`;
    });

    lobbyCamBtn.addEventListener('click', () => {
        lobbyVideoEnabled = !lobbyVideoEnabled;
        if (lobbyStream && lobbyStream.getVideoTracks()[0]) {
            lobbyStream.getVideoTracks()[0].enabled = lobbyVideoEnabled;
        }
        lobbyCamBtn.className = `control-btn ${lobbyVideoEnabled ? 'active-on' : 'active-off'}`;
    });

    joinBtn.addEventListener('click', async () => {
        let password = '';
        if (meetingData && meetingData.has_password) {
            password = window.prompt('Enter the meeting password:') || '';
            if (!password) return;
        }

        joinBtn.disabled = true;
        try {
            // Register the authenticated user as a meeting participant before
            // opening the Socket.IO room. The server verifies the password.
            await API.post(`/meetings/${encodeURIComponent(meetingData.meeting_code)}/join`, { password });
        } catch (error) {
            API.showToast(error.message || 'Unable to join this meeting.', 'danger');
            joinBtn.disabled = false;
            return;
        }

        // The server owns participant identity; don't accept a client-side name override.
        const displayName = document.getElementById('lobby-display-name');
        if (displayName) displayName.value = currentUser.name;

        // Stop lobby test stream only after access is granted.
        if (lobbyStream) {
            lobbyStream.getTracks().forEach(t => t.stop());
        }

        document.getElementById('prejoin-lobby').classList.add('hidden');
        await startLiveConference(lobbyAudioEnabled, lobbyVideoEnabled);
    });
}

// Start Live Video Conference Room
async function startLiveConference(audioEnabled, videoEnabled) {
    // Initialize WebRTC Manager
    webrtc = new WebRTCManager({
        onRemoteStream: (socketId, stream) => addRemoteVideoTile(socketId, stream),
        onPeerLeft: (socketId) => removeRemoteVideoTile(socketId),
        onScreenShareEnded: () => {
            document.getElementById('ctrl-screen').classList.remove('active-on');
            chat.sendSignal('screen-share-stopped', { room: meetingData.meeting_code, userId: currentUser.id });
        }
    });

    // Initialize Chat Engine
    chat = new ChatEngine(meetingData.meeting_code, currentUser, {
        onUserJoined: (data) => handlePeerJoined(data),
        onUserLeft: (data) => handlePeerLeft(data),
        onCurrentPeers: (peers) => handleCurrentPeers(peers),
        onOffer: (data) => webrtc.handleOffer(data.senderSocketId, data.offerSDP, (evt, payload) => chat.sendSignal(evt, payload)),
        onAnswer: (data) => webrtc.handleAnswer(data.senderSocketId, data.answerSDP),
        onCandidate: (data) => webrtc.handleCandidate(data.senderSocketId, data.candidate),
        onScreenStarted: (data) => API.showToast('A participant started screen sharing.', 'info'),
        onScreenStopped: (data) => API.showToast('Screen sharing ended.', 'info'),
        onReaction: (data) => renderReactionOverlay(data.senderSocketId, data.emoji),
        onRemoteMute: (type) => handleRemoteMute(type)
    });

    try {
        const localStream = await webrtc.initLocalMedia(audioEnabled, videoEnabled);
        document.getElementById('local-video').srcObject = localStream;
        
        // Update local mic & cam UI status
        document.getElementById('ctrl-mic').className = `control-btn ${audioEnabled ? 'active-on' : 'active-off'}`;
        document.getElementById('ctrl-cam').className = `control-btn ${videoEnabled ? 'active-on' : 'active-off'}`;
    } catch (err) {
        API.showToast('Joined meeting without camera/mic permissions.', 'warning');
    }

    chat.init();
    setupMeetingControls();
    startMeetingTimer();
}

let peerUsers = {}; // socketId -> { userId, userName }

// Handle current connected peers list when joining
function handleCurrentPeers(peers) {
    peers.forEach(peer => {
        peerUsers[peer.socketId] = { userId: peer.userId, userName: peer.userName };
        webrtc.createPeerConnection(peer.socketId, true, (evt, payload) => chat.sendSignal(evt, payload));
    });
    updateParticipantsList();
}

// Peer Joined Event
function handlePeerJoined(data) {
    peerUsers[data.socketId] = { userId: data.userId, userName: data.userName };
    webrtc.createPeerConnection(data.socketId, true, (evt, payload) => chat.sendSignal(evt, payload));
    updateParticipantsList();
}

// Peer Left Event
function handlePeerLeft(data) {
    webrtc.closePeerConnection(data.socketId);
    removeRemoteVideoTile(data.socketId);
    delete peerUsers[data.socketId];
    updateParticipantsList();
}

// Add Remote Participant Video Tile
function addRemoteVideoTile(socketId, stream) {
    const grid = document.getElementById('video-grid');
    let tile = document.getElementById(`tile-${socketId}`);
    const peerInfo = peerUsers[socketId] || { userName: 'Participant' };

    if (!tile) {
        tile = document.createElement('div');
        tile.id = `tile-${socketId}`;
        tile.className = 'video-tile';

        tile.innerHTML = `
            <video id="video-${socketId}" autoplay playsinline></video>
            <div id="avatar-${socketId}" class="video-avatar-fallback hidden">👤</div>
            <div class="participant-overlay-bar">
                <span id="name-${socketId}">${escapeHtml(peerInfo.userName)}</span>
                <div id="mic-icon-${socketId}" class="tile-mic-status mic-on">🎤</div>
            </div>
            <div id="reaction-container-${socketId}"></div>
        `;
        grid.appendChild(tile);
    } else {
        const nameElem = document.getElementById(`name-${socketId}`);
        if (nameElem) nameElem.textContent = peerInfo.userName;
    }

    const videoElem = document.getElementById(`video-${socketId}`);
    if (videoElem) videoElem.srcObject = stream;

    updateGridClass();
}

// Remove Remote Participant Video Tile
function removeRemoteVideoTile(socketId) {
    const tile = document.getElementById(`tile-${socketId}`);
    if (tile) tile.remove();
    updateGridClass();
}

// Update Grid CSS Layout Class based on tile count
function updateGridClass() {
    const grid = document.getElementById('video-grid');
    const tileCount = grid.children.length;

    grid.className = 'video-grid-container';
    if (tileCount <= 1) grid.classList.add('grid-1');
    else if (tileCount === 2) grid.classList.add('grid-2');
    else if (tileCount <= 4) grid.classList.add('grid-4');
    else grid.classList.add('grid-6');

    document.getElementById('part-count').textContent = tileCount;
}

// Floating Animated Emoji Reaction Overlay
function renderReactionOverlay(senderSocketId, emoji) {
    let targetContainer = document.getElementById('reaction-container-local');
    if (senderSocketId && senderSocketId !== chat.socket.id) {
        targetContainer = document.getElementById(`reaction-container-${senderSocketId}`);
    }

    if (!targetContainer) targetContainer = document.getElementById('tile-local');

    const reactionElem = document.createElement('div');
    reactionElem.className = 'floating-reaction';
    reactionElem.textContent = emoji;

    targetContainer.appendChild(reactionElem);
    setTimeout(() => reactionElem.remove(), 2000);
}

// Remote Mute Command Handler
function handleRemoteMute(type) {
    if (type === 'audio') {
        if (!webrtc.isAudioMuted) {
            webrtc.toggleAudio();
            document.getElementById('ctrl-mic').className = 'control-btn active-off';
            API.showToast('You were muted by the meeting host.', 'warning');
        }
    }
}

// Setup Bottom Bar Controls & Event Listeners
function setupMeetingControls() {
    // Show the correct action for the host and regular participants.
    const leaveButton = document.getElementById('ctrl-leave');
    const isHost = Number(meetingData.host_id) === Number(currentUser.id);
    if (leaveButton && isHost) {
        leaveButton.textContent = 'End Meeting';
        leaveButton.title = 'End this meeting for everyone';
    }

    // Respect meeting-level permissions in the UI; the server also enforces
    // chat and screen-share permissions for corresponding Socket.IO events.
    const screenShareButton = document.getElementById('ctrl-screen');
    if (screenShareButton && meetingData && !meetingData.allow_screen_share) {
        screenShareButton.disabled = true;
        screenShareButton.title = 'Screen sharing is disabled by the meeting host.';
    }
    const chatButton = document.getElementById('ctrl-chat');
    if (chatButton && meetingData && !meetingData.allow_chat) {
        chatButton.disabled = true;
        chatButton.title = 'Chat is disabled by the meeting host.';
    }

    // Microphone Toggle
    document.getElementById('ctrl-mic').addEventListener('click', () => {
        const isMuted = webrtc.toggleAudio();
        document.getElementById('ctrl-mic').className = `control-btn ${isMuted ? 'active-off' : 'active-on'}`;
        document.getElementById('mic-icon-local').className = `tile-mic-status ${isMuted ? 'mic-off' : 'mic-on'}`;
    });

    // Camera Toggle
    document.getElementById('ctrl-cam').addEventListener('click', () => {
        const isOff = webrtc.toggleVideo();
        document.getElementById('ctrl-cam').className = `control-btn ${isOff ? 'active-off' : 'active-on'}`;
        document.getElementById('avatar-local').classList.toggle('hidden', !isOff);
    });

    // Screen Share Toggle
    document.getElementById('ctrl-screen').addEventListener('click', async () => {
        const btn = document.getElementById('ctrl-screen');
        if (!webrtc.isScreenSharing) {
            try {
                await webrtc.startScreenShare();
                btn.classList.add('active-on');
                chat.sendSignal('screen-share-started', { room: meetingData.meeting_code, userId: currentUser.id });
                API.showToast('Screen sharing activated.', 'info');
            } catch (err) {
                btn.classList.remove('active-on');
            }
        } else {
            webrtc.stopScreenShare();
            btn.classList.remove('active-on');
        }
    });

    // Recording Toggle (MediaRecorder)
    document.getElementById('ctrl-record').addEventListener('click', () => {
        toggleMeetingRecording();
    });

    // Reactions Toggle
    document.getElementById('ctrl-reactions').addEventListener('click', () => {
        document.getElementById('reaction-picker').classList.toggle('hidden');
    });

    // Side Panel Chat Toggle
    document.getElementById('ctrl-chat').addEventListener('click', () => {
        toggleSidePanel('chat');
    });

    // Side Panel Participants Toggle
    document.getElementById('ctrl-participants').addEventListener('click', () => {
        toggleSidePanel('participants');
    });

    // Close Panel Button
    document.getElementById('close-panel-btn').addEventListener('click', () => {
        document.getElementById('side-panel').classList.add('hidden');
    });

    // Chat Form Submit
    document.getElementById('chat-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const input = document.getElementById('chat-input');
        const text = input.value.trim();
        if (text) {
            chat.sendMessage(text);
            input.value = '';
        }
    });

    // Host ends the meeting for everyone; participants only leave.
    document.getElementById('ctrl-leave').addEventListener('click', async () => {
        const isHost = Number(meetingData.host_id) === Number(currentUser.id);

        if (isHost) {
            if (confirm('End this meeting for everyone?')) {
                await endMeetingRoom();
            }
        } else if (confirm('Are you sure you want to leave this meeting?')) {
            await leaveMeetingRoom();
        }
    });
}

// Side Panel Tab Switching
function toggleSidePanel(tab) {
    const panel = document.getElementById('side-panel');
    const chatContent = document.getElementById('tab-chat-content');
    const partContent = document.getElementById('tab-participants-content');
    const chatBtn = document.getElementById('tab-chat-btn');
    const partBtn = document.getElementById('tab-participants-btn');

    if (panel.classList.contains('hidden')) {
        panel.classList.remove('hidden');
    }

    if (tab === 'chat') {
        chatContent.classList.remove('hidden');
        partContent.classList.add('hidden');
        chatBtn.className = 'btn btn-sm btn-primary';
        partBtn.className = 'btn btn-sm btn-outline';
    } else {
        chatContent.classList.add('hidden');
        partContent.classList.remove('hidden');
        chatBtn.className = 'btn btn-sm btn-outline';
        partBtn.className = 'btn btn-sm btn-primary';
        updateParticipantsList();
    }
}

// Update Participants Side List & Host Moderation Buttons
function updateParticipantsList() {
    const list = document.getElementById('participants-list');
    if (!list) return;

    const isHost = Number(meetingData.host_id) === Number(currentUser.id);
    let html = `
        <li style="display: flex; align-items: center; justify-content: space-between; padding: 0.6rem 0.85rem; background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-color);">
            <div>
                <strong>${escapeHtml(currentUser.name)} (You)</strong>
                ${isHost ? '<span class="badge badge-info" style="margin-left: 0.5rem;">Host</span>' : ''}
            </div>
        </li>
    `;

    for (const sid in peerUsers) {
        const peer = peerUsers[sid];
        html += `
            <li style="display: flex; align-items: center; justify-content: space-between; padding: 0.6rem 0.85rem; background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-color);">
                <div>
                    <strong>${escapeHtml(peer.userName)}</strong>
                </div>
                ${isHost ? `
                    <div style="display: flex; gap: 0.4rem;">
                        <button class="btn btn-outline btn-sm" onclick="remoteMuteUser('${peer.userId}')">Mute</button>
                        <button class="btn btn-danger btn-sm" onclick="remoteKickUser('${peer.userId}')">Kick</button>
                    </div>
                ` : ''}
            </li>
        `;
    }

    list.innerHTML = html;
}

// Host Remote Mute Action
function remoteMuteUser(targetUserId) {
    chat.sendSignal('mute-user', {
        room: meetingData.meeting_code,
        targetUserId: parseInt(targetUserId),
        muteType: 'audio'
    });
    API.showToast('Mute request sent to participant.', 'info');
}

// Host Remote Kick Action
function remoteKickUser(targetUserId) {
    if (!confirm('Are you sure you want to remove this participant from the meeting?')) return;
    chat.sendSignal('remove-user', {
        room: meetingData.meeting_code,
        targetUserId: parseInt(targetUserId)
    });
    API.showToast('Participant removal request sent.', 'warning');
}

// Send Emoji Reaction
function sendEmoji(emoji) {
    chat.sendReaction(emoji);
    renderReactionOverlay(null, emoji);
    document.getElementById('reaction-picker').classList.add('hidden');
}

// Toggle Meeting Recording (MediaRecorder API)
function toggleMeetingRecording() {
    if (!isRecording) {
        startRecording();
    } else {
        stopRecording();
    }
}

function startRecording() {
    if (!webrtc.localStream) {
        API.showToast('Cannot record without active media stream.', 'danger');
        return;
    }

    try {
        recordedChunks = [];
        const supportedTypes = [
            'video/webm;codecs=vp9',
            'video/webm;codecs=vp8',
            'video/webm'
        ];
        const mimeType = supportedTypes.find(type => MediaRecorder.isTypeSupported(type));
        mediaRecorder = mimeType
            ? new MediaRecorder(webrtc.localStream, { mimeType })
            : new MediaRecorder(webrtc.localStream);

        mediaRecorder.ondataavailable = (e) => {
            if (e.data && e.data.size > 0) {
                recordedChunks.push(e.data);
            }
        };

        mediaRecorder.onstop = async () => {
            await uploadRecording();
            if (resolveRecordingStop) {
                resolveRecordingStop();
                resolveRecordingStop = null;
            }
        };

        mediaRecorder.start(1000); // 1s timeslice
        isRecording = true;

        document.getElementById('recording-badge').classList.remove('hidden');
        document.getElementById('ctrl-record').classList.add('active-off');
        API.showToast('Meeting recording started.', 'info');
    } catch (err) {
        console.error('Failed to start MediaRecorder:', err);
    }
}

function stopRecording() {
    if (mediaRecorder && isRecording) {
        const uploadComplete = new Promise(resolve => {
            resolveRecordingStop = resolve;
        });
        mediaRecorder.stop();
        isRecording = false;

        document.getElementById('recording-badge').classList.add('hidden');
        document.getElementById('ctrl-record').classList.remove('active-off');
        API.showToast('Recording stopped. Uploading to server...', 'info');
        return uploadComplete;
    }
    return Promise.resolve();
}

// Upload Recorded Video Chunks to Backend
async function uploadRecording() {
    if (recordedChunks.length === 0) return;

    const blob = new Blob(recordedChunks, { type: (mediaRecorder && mediaRecorder.mimeType) || 'video/webm' });
    const formData = new FormData();
    formData.append('file', blob, `rec_${meetingData.meeting_code}.webm`);
    formData.append('meeting_id', meetingData.id);
    formData.append('duration', secondsElapsed);

    try {
        const response = await API.upload('/recordings', formData);
        API.showToast('Recording uploaded successfully!', 'success');
    } catch (err) {
        console.error('Failed to upload recording:', err);
        API.showToast('Failed to save recording file.', 'danger');
    }
}

// Meeting Timer
function startMeetingTimer() {
    const timerElem = document.getElementById('meeting-timer');
    meetingTimerInterval = setInterval(() => {
        secondsElapsed++;
        const mins = String(Math.floor(secondsElapsed / 60)).padStart(2, '0');
        const secs = String(secondsElapsed % 60).padStart(2, '0');
        if (timerElem) timerElem.textContent = `${mins}:${secs}`;
    }, 1000);
}

// Host-only: persist completion first, then notify everyone in the room.
async function endMeetingRoom() {
    const leaveButton = document.getElementById('ctrl-leave');
    if (leaveButton) leaveButton.disabled = true;

    try {
        // Finish any recording upload before changing the meeting state or leaving.
        if (isRecording) await stopRecording();

        await API.post(`/meetings/${meetingData.id}/end`, {});

        // This event only notifies room members; the REST endpoint above updates
        // the authoritative meeting status in the database.
        if (chat) chat.sendSignal('meeting-ended', {});

        API.showToast('Meeting ended for everyone.', 'success');
        await leaveMeetingRoom();
    } catch (error) {
        console.error('Failed to end meeting:', error);
        API.showToast(error.message || 'Could not end the meeting. Please try again.', 'danger');
        if (leaveButton) leaveButton.disabled = false;
    }
}

// Leave Meeting & Clean up
async function leaveMeetingRoom() {
    // Finish the recording upload before navigating away, otherwise the browser
    // may cancel the upload while unloading the meeting page.
    if (isRecording) await stopRecording();
    if (meetingTimerInterval) clearInterval(meetingTimerInterval);
    if (chat) chat.disconnect();
    if (webrtc) webrtc.cleanup();

    window.location.href = '/dashboard';
}

function escapeHtml(str) {
    return str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}
