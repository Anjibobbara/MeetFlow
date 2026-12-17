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

    // Initialize Socket.IO connection
    init() {
        if (typeof io === 'undefined') {
            console.error('Socket.IO client library not loaded.');
            return;
        }

        this.socket = io({
            transports: ['websocket', 'polling']
        });

        this.setupSocketEvents();
    }

    // Setup all Socket.IO event listeners
    setupSocketEvents() {

        this.socket.on('connect', () => {
            console.log(
                '[Socket.IO] Connected. Socket ID:',
                this.socket.id
            );

            // Join meeting room
            this.socket.emit('join-room', {
                room: this.meetingCode
            });
        });

        this.socket.on('connect_error', (error) => {
            console.error('[Socket.IO] Connection error:', error);
        });

        this.socket.on('disconnect', (reason) => {
            console.log('[Socket.IO] Disconnected:', reason);
        });

        // Room Error
        this.socket.on('room-error', (data) => {
            API.showToast(
                data.message || 'Unable to join this meeting.',
                'danger'
            );

            window.location.href = '/dashboard';
        });

        // Current Peers
        this.socket.on('current-peers', (data) => {
            console.log('[Socket.IO] Current peers:', data.peers);

            if (this.callbacks.onCurrentPeers) {
                this.callbacks.onCurrentPeers(data.peers || []);
            }
        });

        // User Joined
        this.socket.on('user-joined', (data) => {
            console.log('[Socket.IO] User joined:', data);

            this.renderSystemMessage(
                `${data.userName} joined the meeting.`
            );

            if (this.callbacks.onUserJoined) {
                this.callbacks.onUserJoined(data);
            }
        });

        // User Left
        this.socket.on('user-left', (data) => {
            console.log('[Socket.IO] User left:', data);

            this.renderSystemMessage(
                `${data.userName} left the meeting.`
            );

            if (this.callbacks.onUserLeft) {
                this.callbacks.onUserLeft(data);
            }
        });

        // WebRTC Offer
        this.socket.on('offer', (data) => {
            console.log('[WebRTC] Offer received:', data.senderSocketId);

            if (this.callbacks.onOffer) {
                this.callbacks.onOffer(data);
            }
        });

        // WebRTC Answer
        this.socket.on('answer', (data) => {
            console.log('[WebRTC] Answer received:', data.senderSocketId);

            if (this.callbacks.onAnswer) {
                this.callbacks.onAnswer(data);
            }
        });

        // ICE Candidate
        this.socket.on('ice-candidate', (data) => {
            if (this.callbacks.onCandidate) {
                this.callbacks.onCandidate(data);
            }
        });

        // Chat Message
        this.socket.on('chat-message', (data) => {
            this.renderChatMessage(data);

            if (this.callbacks.onChatMessage) {
                this.callbacks.onChatMessage(data);
            }
        });

        // Screen Share Started
        this.socket.on('screen-share-started', (data) => {
            this.renderSystemMessage('Screen sharing started.');

            if (this.callbacks.onScreenStarted) {
                this.callbacks.onScreenStarted(data);
            }
        });

        // Screen Share Stopped
        this.socket.on('screen-share-stopped', (data) => {
            if (this.callbacks.onScreenStopped) {
                this.callbacks.onScreenStopped(data);
            }
        });

        // Reactions
        this.socket.on('reaction', (data) => {
            if (this.callbacks.onReaction) {
                this.callbacks.onReaction(data);
            }
        });

        // Remote Mute
        this.socket.on('remote-mute-requested', (data) => {
            if (
                String(data.targetUserId) === String(this.user.id) &&
                this.callbacks.onRemoteMute
            ) {
                this.callbacks.onRemoteMute(data.muteType);
            }
        });

        // Force Leave
        this.socket.on('force-leave', (data) => {
            if (
                String(data.targetUserId) === String(this.user.id)
            ) {
                API.showToast(
                    'You have been removed from the meeting by the host.',
                    'danger'
                );

                setTimeout(() => {
                    window.location.href = '/dashboard';
                }, 1200);
            }
        });

        // Meeting Ended
        this.socket.on('meeting-ended-by-host', () => {
            API.showToast(
                'The host has ended this meeting.',
                'warning'
            );

            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 1200);
        });
    }

    // Send Chat Message
    sendMessage(content) {
        if (typeof content !== 'string' || !content.trim()) {
            return;
        }

        if (!this.socket || !this.socket.connected) {
            console.error('Socket is not connected.');
            API.showToast('Connection unavailable. Please try again.', 'warning');
            return;
        }

        this.socket.emit('chat-message', {
            content: content.trim()
        });
    }

    // Send WebRTC or other signaling events
    sendSignal(eventName, payload) {
        if (this.socket && this.socket.connected) {
            this.socket.emit(eventName, payload);
        } else {
            console.warn('Cannot send signal. Socket is disconnected.');
        }
    }

    // Send Reaction
    sendReaction(emoji) {
        if (this.socket && this.socket.connected) {
            this.socket.emit('reaction', {
                room: this.meetingCode,
                emoji: emoji
            });
        }
    }

    // Render Chat Message
    renderChatMessage(data) {
        const container = document.getElementById('chat-messages');

        if (!container) return;

        const isMe =
            String(data.senderId) === String(this.user.id);

        const msgDiv = document.createElement('div');
        msgDiv.className = 'chat-bubble';

        if (isMe) {
            msgDiv.style.borderColor = 'var(--primary)';
        }

        const sender = document.createElement('div');
        sender.className = 'chat-sender';
        sender.style.color = isMe ? 'var(--secondary)' : '';
        sender.textContent =
            `${isMe ? 'You' : (data.senderName || 'Participant')} • ${data.timestamp || ''}`;

        const message = document.createElement('div');
        message.textContent = data.content || '';

        msgDiv.appendChild(sender);
        msgDiv.appendChild(message);

        container.appendChild(msgDiv);
        container.scrollTop = container.scrollHeight;
    }

    // Render System Message
    renderSystemMessage(message) {
        const container = document.getElementById('chat-messages');

        if (!container) return;

        const sysDiv = document.createElement('div');
        sysDiv.className = 'chat-bubble chat-bubble-system';
        sysDiv.textContent = message;

        container.appendChild(sysDiv);
        container.scrollTop = container.scrollHeight;
    }

    // Disconnect Socket
    disconnect() {
        if (this.socket) {
            if (this.socket.connected) {
                this.socket.emit('leave-room');
            }

            this.socket.disconnect();
            this.socket = null;
        }
    }
}

// Make ChatEngine available globally
window.ChatEngine = ChatEngine;