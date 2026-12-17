/**
 * MeetFlow WebRTC Core Connection Manager
 * Manages RTCPeerConnections, local media streams,
 * screen sharing, and ICE candidates.
 */

class WebRTCManager {
    constructor(callbacks = {}) {
        this.localStream = null;
        this.screenStream = null;
        this.peerConnections = {};
        this.pendingCandidates = {};
        this.callbacks = callbacks;

        this.isAudioMuted = false;
        this.isVideoOff = false;
        this.isScreenSharing = false;
    }

    /**
     * STUN / TURN ICE Server Configuration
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
     * Initialize Local Camera and Microphone
     */
    async initLocalMedia(audioEnabled = true, videoEnabled = true) {
        try {
            this.localStream = await navigator.mediaDevices.getUserMedia({
                audio: audioEnabled,
                video: videoEnabled
                    ? {
                        width: { ideal: 1280 },
                        height: { ideal: 720 }
                    }
                    : false
            });

            this.isAudioMuted = !audioEnabled;
            this.isVideoOff = !videoEnabled;

            return this.localStream;

        } catch (error) {
            console.error('Failed to get local media:', error);

            // Try audio-only fallback
            if (videoEnabled) {
                try {
                    this.localStream =
                        await navigator.mediaDevices.getUserMedia({
                            audio: true,
                            video: false
                        });

                    this.isVideoOff = true;

                    if (this.callbacks.onPermissionWarning) {
                        this.callbacks.onPermissionWarning(
                            'Camera permission denied. Joined with audio only.'
                        );
                    }

                    return this.localStream;

                } catch (audioError) {
                    console.error(
                        'Audio permission also denied:',
                        audioError
                    );
                }
            }

            throw error;
        }
    }

    /**
     * Create Peer Connection
     */
    createPeerConnection(targetSocketId, isInitiator, onSignal) {
        if (this.peerConnections[targetSocketId]) {
            return this.peerConnections[targetSocketId];
        }

        const pc = new RTCPeerConnection(this.getIceServers());

        this.peerConnections[targetSocketId] = pc;
        if (!this.pendingCandidates[targetSocketId]) {
    this.pendingCandidates[targetSocketId] = [];
}
        // Add local media tracks
        const activeStream = this.screenStream || this.localStream;

        if (activeStream) {
            activeStream.getTracks().forEach(track => {
                pc.addTrack(track, activeStream);
            });
        }

        // Receive Remote Media
        pc.ontrack = (event) => {
            console.log('[WebRTC] Remote track received:', targetSocketId);

            if (event.streams && event.streams[0]) {
                if (this.callbacks.onRemoteStream) {
                    this.callbacks.onRemoteStream(
                        targetSocketId,
                        event.streams[0]
                    );
                }
            }
        };

        // Send ICE Candidates
        pc.onicecandidate = (event) => {
            if (event.candidate && onSignal) {
                onSignal('ice-candidate', {
                    targetSocketId: targetSocketId,
                    candidate: event.candidate
                });
            }
        };

        // Monitor ICE Connection
        pc.oniceconnectionstatechange = () => {
            console.log(
                `[ICE State] Peer ${targetSocketId}:`,
                pc.iceConnectionState
            );

            if (
                pc.iceConnectionState === 'failed' ||
                pc.iceConnectionState === 'closed'
            ) {
                this.closePeerConnection(targetSocketId);
            }
        };

        pc.onconnectionstatechange = () => {
            console.log(
                `[Peer State] ${targetSocketId}:`,
                pc.connectionState
            );

            if (pc.connectionState === 'failed') {
                this.closePeerConnection(targetSocketId);
            }
        };

        // Create Offer
        if (isInitiator) {
            this.createOffer(targetSocketId, pc, onSignal);
        }

        return pc;
    }

    /**
     * Create and Send SDP Offer
     */
    async createOffer(targetSocketId, pc, onSignal) {
        try {
            const offer = await pc.createOffer();

            await pc.setLocalDescription(offer);

            if (onSignal) {
                onSignal('offer', {
                    targetSocketId: targetSocketId,
                    offerSDP: pc.localDescription
                });
            }

        } catch (error) {
            console.error('Error creating SDP Offer:', error);
        }
    }

    /**
     * Process ICE Candidates Received Before Remote Description
     */
    async processPendingCandidates(socketId) {
        const pc = this.peerConnections[socketId];

        if (!pc || !pc.remoteDescription) {
            return;
        }

        const candidates = this.pendingCandidates[socketId] || [];

        for (const candidate of candidates) {
            try {
                await pc.addIceCandidate(
                    new RTCIceCandidate(candidate)
                );
            } catch (error) {
                console.error(
                    'Error processing pending ICE candidate:',
                    error
                );
            }
        }

        this.pendingCandidates[socketId] = [];
    }

    /**
     * Handle Incoming SDP Offer
     */
    async handleOffer(senderSocketId, offerSDP, onSignal) {
        try {
            let pc = this.peerConnections[senderSocketId];

            if (!pc) {
                pc = this.createPeerConnection(
                    senderSocketId,
                    false,
                    onSignal
                );
            }

            await pc.setRemoteDescription(
                new RTCSessionDescription(offerSDP)
            );

            await this.processPendingCandidates(senderSocketId);

            const answer = await pc.createAnswer();

            await pc.setLocalDescription(answer);

            if (onSignal) {
                onSignal('answer', {
                    targetSocketId: senderSocketId,
                    answerSDP: pc.localDescription
                });
            }

        } catch (error) {
            console.error('Error handling SDP Offer:', error);
        }
    }

    /**
     * Handle Incoming SDP Answer
     */
async handleAnswer(senderSocketId, answerSDP) {
    try {
        const pc = this.peerConnections[senderSocketId];

        if (!pc) {
            console.error(
                '[WebRTC] Peer connection not found:',
                senderSocketId
            );
            return;
        }

        // Accept answer only when an offer is waiting for an answer
        if (pc.signalingState !== 'have-local-offer') {
            console.warn(
                '[WebRTC] Ignoring unexpected answer. Current state:',
                pc.signalingState
            );
            return;
        }

        await pc.setRemoteDescription(
            new RTCSessionDescription(answerSDP)
        );

        console.log(
            '[WebRTC] Remote answer successfully applied:',
            senderSocketId
        );

        await this.processPendingCandidates(senderSocketId);

    } catch (error) {
        console.error('[WebRTC] Error handling SDP Answer:', error);
    }
}

    /**
     * Handle Incoming ICE Candidate
     */
    async handleCandidate(senderSocketId, candidate) {
        const pc = this.peerConnections[senderSocketId];

        if (!pc || !pc.remoteDescription) {
            if (!this.pendingCandidates[senderSocketId]) {
                this.pendingCandidates[senderSocketId] = [];
            }

            this.pendingCandidates[senderSocketId].push(candidate);
            return;
        }

        try {
            await pc.addIceCandidate(
                new RTCIceCandidate(candidate)
            );
        } catch (error) {
            console.error('Error adding ICE Candidate:', error);
        }
    }

    /**
     * Toggle Microphone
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
     * Toggle Camera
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
     * Start Screen Sharing
     */
    async startScreenShare() {
        try {
            this.screenStream =
                await navigator.mediaDevices.getDisplayMedia({
                    video: true,
                    audio: true
                });

            const screenTrack =
                this.screenStream.getVideoTracks()[0];

            this.isScreenSharing = true;

            for (const socketId in this.peerConnections) {
                const pc = this.peerConnections[socketId];

                const sender = pc.getSenders().find(
                    s => s.track && s.track.kind === 'video'
                );

                if (sender) {
                    await sender.replaceTrack(screenTrack);
                }
            }

            screenTrack.onended = () => {
                this.stopScreenShare();
            };

            return this.screenStream;

        } catch (error) {
            console.error('Screen sharing failed:', error);
            this.isScreenSharing = false;
            throw error;
        }
    }

    /**
     * Stop Screen Sharing
     */
    stopScreenShare() {
        if (!this.isScreenSharing) return;

        if (this.screenStream) {
            this.screenStream.getTracks().forEach(track => {
                track.stop();
            });

            this.screenStream = null;
        }

        this.isScreenSharing = false;

        if (this.localStream) {
            const cameraTrack =
                this.localStream.getVideoTracks()[0];

            if (cameraTrack) {
                for (const socketId in this.peerConnections) {
                    const pc = this.peerConnections[socketId];

                    const sender = pc.getSenders().find(
                        s => s.track && s.track.kind === 'video'
                    );

                    if (sender) {
                        sender.replaceTrack(cameraTrack).catch(error => {
                            console.error(
                                'Error restoring camera:',
                                error
                            );
                        });
                    }
                }
            }
        }

        if (this.callbacks.onScreenShareEnded) {
            this.callbacks.onScreenShareEnded();
        }
    }

    /**
     * Close Peer Connection
     */
    closePeerConnection(socketId) {
        const pc = this.peerConnections[socketId];

        if (pc) {
            pc.ontrack = null;
            pc.onicecandidate = null;
            pc.close();

            delete this.peerConnections[socketId];
        }

        delete this.pendingCandidates[socketId];

        if (this.callbacks.onPeerLeft) {
            this.callbacks.onPeerLeft(socketId);
        }
    }

    /**
     * Cleanup All Connections and Media
     */
    cleanup() {
        this.stopScreenShare();

        if (this.localStream) {
            this.localStream.getTracks().forEach(track => {
                track.stop();
            });

            this.localStream = null;
        }

        for (const socketId in this.peerConnections) {
            this.peerConnections[socketId].close();
        }

        this.peerConnections = {};
        this.pendingCandidates = {};
    }
}

// Make WebRTCManager globally available
window.WebRTCManager = WebRTCManager;