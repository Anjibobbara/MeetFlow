/**
 * MeetFlow WebRTC Core Connection Manager
 * Manages RTCPeerConnections, local media streams, screen sharing, and ICE candidates.
 */

class WebRTCManager {
    constructor(callbacks = {}) {
        this.localStream = null;
        this.screenStream = null;
        this.peerConnections = {}; // socketId -> RTCPeerConnection
        this.callbacks = callbacks; // onRemoteStream, onPeerLeft, onIceCandidate, etc.
        
        this.isAudioMuted = false;
        this.isVideoOff = false;
        this.isScreenSharing = false;
    }

    /**
     * STUN/TURN IceServer Configuration
     */
    getIceServers() {
        const iceServers = [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' }
        ];

        if (window.ENV && window.ENV.TURN_SERVER) {
            iceServers.push({
                urls: window.ENV.TURN_SERVER,
                username: window.ENV.TURN_USERNAME || '',
                credential: window.ENV.TURN_PASSWORD || ''
            });
        }
        return { iceServers };
    }

    /**
     * Initializes local user camera and microphone
     */
    async initLocalMedia(audioEnabled = true, videoEnabled = true) {
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia({
                audio: audioEnabled,
                video: videoEnabled ? { width: { ideal: 1280 }, height: { ideal: 720 } } : false
            });

            this.isAudioMuted = !audioEnabled;
            this.isVideoOff = !videoEnabled;

            return this.localStream;
        } catch (error) {
            console.error('Failed to get local media permissions:', error);
            // Fallback to audio only if video permissions fail
            if (videoEnabled) {
                try {
                    this.localStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
                    this.isVideoOff = true;
                    if (this.callbacks.onPermissionWarning) {
                        this.callbacks.onPermissionWarning('Camera permission denied. Joined with audio only.');
                    }
                    return this.localStream;
                } catch (audioErr) {
                    console.error('Audio permission also denied:', audioErr);
                }
            }
            throw error;
        }
    }

    /**
     * Create RTCPeerConnection for a remote peer
     */
    createPeerConnection(targetSocketId, isInitiator, onSignal) {
        if (this.peerConnections[targetSocketId]) {
            return this.peerConnections[targetSocketId];
        }

        const pc = new RTCPeerConnection(this.getIceServers());
        this.peerConnections[targetSocketId] = pc;

        // Add local tracks to peer connection
        const activeStream = this.screenStream || this.localStream;
        if (activeStream) {
            activeStream.getTracks().forEach(track => {
                pc.addTrack(track, activeStream);
            });
        }

        // Handle inbound remote stream tracks
        pc.ontrack = (event) => {
            if (event.streams && event.streams[0]) {
                if (this.callbacks.onRemoteStream) {
                    this.callbacks.onRemoteStream(targetSocketId, event.streams[0]);
                }
            }
        };

        // Handle ICE candidate generation
        pc.onicecandidate = (event) => {
            if (event.candidate) {
                if (onSignal) {
                    onSignal('ice-candidate', {
                        targetSocketId: targetSocketId,
                        candidate: event.candidate
                    });
                }
            }
        };

        // ICE Connection State Monitoring
        pc.oniceconnectionstatechange = () => {
            console.log(`[ICE State] Peer ${targetSocketId}: ${pc.iceConnectionState}`);
            if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed') {
                this.closePeerConnection(targetSocketId);
            }
        };

        // Create Offer if Initiator
        if (isInitiator) {
            pc.createOffer()
                .then(offer => pc.setLocalDescription(offer))
                .then(() => {
                    if (onSignal) {
                        onSignal('offer', {
                            targetSocketId: targetSocketId,
                            offerSDP: pc.localDescription
                        });
                    }
                })
                .catch(err => console.error('Error creating SDP Offer:', err));
        }

        return pc;
    }

    /**
     * Handle inbound SDP Offer from Peer
     */
    async handleOffer(senderSocketId, offerSDP, onSignal) {
        let pc = this.peerConnections[senderSocketId];
        if (!pc) {
            pc = this.createPeerConnection(senderSocketId, false, onSignal);
        }

        await pc.setRemoteDescription(new RTCSessionDescription(offerSDP));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);

        if (onSignal) {
            onSignal('answer', {
                targetSocketId: senderSocketId,
                answerSDP: pc.localDescription
            });
        }
    }

    /**
     * Handle inbound SDP Answer from Peer
     */
    async handleAnswer(senderSocketId, answerSDP) {
        const pc = this.peerConnections[senderSocketId];
        if (pc) {
            await pc.setRemoteDescription(new RTCSessionDescription(answerSDP));
        }
    }

    /**
     * Handle inbound ICE Candidate from Peer
     */
    async handleCandidate(senderSocketId, candidate) {
        const pc = this.peerConnections[senderSocketId];
        if (pc) {
            await pc.addIceCandidate(new RTCIceCandidate(candidate)).catch(err => {
                console.error('Error adding ICE Candidate:', err);
            });
        }
    }

    /**
     * Toggle Local Microphone Mute
     */
    toggleAudio() {
        if (!this.localStream) return true;
        const audioTrack = this.localStream.getAudioTracks()[0];
        if (audioTrack) {
            audioTrack.enabled = !audioTrack.enabled;
            this.isAudioMuted = !audioTrack.enabled;
            return this.isAudioMuted;
        }
        return true;
    }

    /**
     * Toggle Local Camera Off/On
     */
    toggleVideo() {
        if (!this.localStream) return true;
        const videoTrack = this.localStream.getVideoTracks()[0];
        if (videoTrack) {
            videoTrack.enabled = !videoTrack.enabled;
            this.isVideoOff = !videoTrack.enabled;
            return this.isVideoOff;
        }
        return true;
    }

    /**
     * Start Browser Screen Sharing using getDisplayMedia()
     */
    async startScreenShare() {
        try {
            this.screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            const screenTrack = this.screenStream.getVideoTracks()[0];
            this.isScreenSharing = true;

            // Replace video track across all active Peer Connections
            for (const socketId in this.peerConnections) {
                const pc = this.peerConnections[socketId];
                const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                if (sender) {
                    sender.replaceTrack(screenTrack);
                }
            }

            // Detect when user stops sharing via browser bar UI
            screenTrack.onended = () => {
                this.stopScreenShare();
            };

            return this.screenStream;
        } catch (error) {
            console.error('Screen sharing canceled or failed:', error);
            this.isScreenSharing = false;
            throw error;
        }
    }

    /**
     * Stop Screen Sharing and restore camera track
     */
    stopScreenShare() {
        if (!this.isScreenSharing) return;

        if (this.screenStream) {
            this.screenStream.getTracks().forEach(track => track.stop());
            this.screenStream = null;
        }

        this.isScreenSharing = false;

        // Restore camera track to all active peer connections
        if (this.localStream) {
            const cameraTrack = this.localStream.getVideoTracks()[0];
            if (cameraTrack) {
                for (const socketId in this.peerConnections) {
                    const pc = this.peerConnections[socketId];
                    const sender = pc.getSenders().find(s => s.track && s.track.kind === 'video');
                    if (sender) {
                        sender.replaceTrack(cameraTrack);
                    }
                }
            }
        }

        if (this.callbacks.onScreenShareEnded) {
            this.callbacks.onScreenShareEnded();
        }
    }

    /**
     * Close PeerConnection for a disconnected user
     */
    closePeerConnection(socketId) {
        const pc = this.peerConnections[socketId];
        if (pc) {
            pc.close();
            delete this.peerConnections[socketId];
        }
        if (this.callbacks.onPeerLeft) {
            this.callbacks.onPeerLeft(socketId);
        }
    }

    /**
     * Clean up all peer connections and media streams on room exit
     */
    cleanup() {
        this.stopScreenShare();
        if (this.localStream) {
            this.localStream.getTracks().forEach(track => track.stop());
            this.localStream = null;
        }

        for (const socketId in this.peerConnections) {
            this.peerConnections[socketId].close();
        }
        this.peerConnections = {};
    }
}

window.WebRTCManager = WebRTCManager;
