/**
 * MeetFlow Socket.IO Chat & Event Client Engine
 */

class ChatEngine {
    constructor(meetingCode, user, callbacks = {}) {
        this.meetingCode = meetingCode;
        this.user = user;
        this.callbacks = callbacks;
        this.socket = null;
        this.unreadCount = 0;
    }

    init() {
        // Load socket.io script dynamically if needed or rely on global io
        if (typeof io === 'undefined') {
            console.error('Socket.IO client library not loaded.');
            return;
        }

        this.socket = io({
            transports: ['websocket', 'polling']
        });

        this.setupSocketEvents();
    }

    setupSocketEvents() {
        this.socket.on('connect', () => {
            console.log('[Socket.IO] Connected to signaling server. Socket ID:', this.socket.id);
            
            // Join meeting room
            this.socket.emit('join-room', { room: this.meetingCode });
        });

        // Chat Message Received
        this.socket.on('room-error', (data) => {
            API.showToast(data.message || 'Unable to join this meeting.', 'danger');
            window.location.href = '/dashboard';
        });

        this.socket.on('chat-message', (data) => {
            this.renderChatMessage(data);
            if (this.callbacks.onChatMessage) {
                this.callbacks.onChatMessage(data);
            }
        });

        // Current Peers list
        this.socket.on('current-peers', (data) => {
            if (this.callbacks.onCurrentPeers) {
                this.callbacks.onCurrentPeers(data.peers);
            }
        });

        // User Joined
        this.socket.on('user-joined', (data) => {
            this.renderSystemMessage(`${data.userName} joined the meeting.`);
            if (this.callbacks.onUserJoined) {
                this.callbacks.onUserJoined(data);
            }
        });

        // User Left
        this.socket.on('user-left', (data) => {
            this.renderSystemMessage(`${data.userName} left the meeting.`);
            if (this.callbacks.onUserLeft) {
                this.callbacks.onUserLeft(data);
            }
        });

        // WebRTC Offer/Answer/ICE
        this.socket.on('offer', (data) => {
            if (this.callbacks.onOffer) this.callbacks.onOffer(data);
        });

        this.socket.on('answer', (data) => {
            if (this.callbacks.onAnswer) this.callbacks.onAnswer(data);
        });

        this.socket.on('ice-candidate', (data) => {
            if (this.callbacks.onCandidate) this.callbacks.onCandidate(data);
        });

        // Screen Share Signals
        this.socket.on('screen-share-started', (data) => {
            this.renderSystemMessage(`Screen sharing active.`);
            if (this.callbacks.onScreenStarted) this.callbacks.onScreenStarted(data);
        });

        this.socket.on('screen-share-stopped', (data) => {
            if (this.callbacks.onScreenStopped) this.callbacks.onScreenStopped(data);
        });

        // Reactions
        this.socket.on('reaction', (data) => {
            if (this.callbacks.onReaction) this.callbacks.onReaction(data);
        });

        // Host Actions
        this.socket.on('remote-mute-requested', (data) => {
            if (data.targetUserId === this.user.id && this.callbacks.onRemoteMute) {
                this.callbacks.onRemoteMute(data.muteType);
            }
        });

        this.socket.on('force-leave', (data) => {
            if (data.targetUserId === this.user.id) {
                API.showToast('You have been removed from the meeting by the host.', 'danger');
                setTimeout(() => window.location.href = '/dashboard', 1200);
            }
        });

        this.socket.on('meeting-ended-by-host', () => {
            API.showToast('The host has ended this meeting.', 'warning');
            setTimeout(() => window.location.href = '/dashboard', 1200);
        });
    }

    sendMessage(content) {
        if (!content || !content.strip ? !content.trim() : !content) return;
        
        const payload = { content: content.trim() };

        this.socket.emit('chat-message', payload);
    }

    sendSignal(eventName, payload) {
        if (this.socket) {
            this.socket.emit(eventName, payload);
        }
    }

    sendReaction(emoji) {
        if (this.socket) {
            this.socket.emit('reaction', {
                room: this.meetingCode,
                emoji: emoji
            });
        }
    }

    renderChatMessage(data) {
        const container = document.getElementById('chat-messages');
        if (!container) return;

        const isMe = data.senderId === this.user.id;
        const msgDiv = document.createElement('div');
        msgDiv.className = 'chat-bubble';
        if (isMe) msgDiv.style.borderColor = 'var(--primary)';

        msgDiv.innerHTML = `
            <div class="chat-sender" style="${isMe ? 'color: var(--secondary);' : ''}">
                ${isMe ? 'You' : escapeHtml(data.senderName)} • ${data.timestamp || ''}
            </div>
            <div>${escapeHtml(data.content)}</div>
        `;

        container.appendChild(msgDiv);
        container.scrollTop = container.scrollHeight;
    }

    renderSystemMessage(text) {
        const container = document.getElementById('chat-messages');
        if (!container) return;

        const sysDiv = document.createElement('div');
        sysDiv.className = 'chat-bubble chat-bubble-system';
        sysDiv.textContent = text;

        container.appendChild(sysDiv);
        container.scrollTop = container.scrollHeight;
    }

    disconnect() {
        if (this.socket) {
            this.socket.emit('leave-room');
            this.socket.disconnect();
        }
    }
}

function escapeHtml(str) {
    return str ? String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') : '';
}

window.ChatEngine = ChatEngine;
