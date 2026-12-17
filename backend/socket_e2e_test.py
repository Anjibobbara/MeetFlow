import socketio
import time
import sys

GREEN = "\033[92m"
RED = "\033[91m"
RESET = "\033[0m"

events_received = {
    'client2_chat': False,
    'client2_offer': False,
    'client1_answer': False,
    'client2_candidate': False,
    'client2_muted': False,
    'client2_user_left': False
}

sio1 = socketio.Client()
sio2 = socketio.Client()

guest_socket_id = None
host_socket_id = None

# Host (Client 1) Handlers
@sio1.event
def connect():
    print("[Host SIO1] Connected to server.")

@sio1.on('user-joined')
def on_user_joined(data):
    global guest_socket_id
    guest_socket_id = data.get('socketId')
    print(f"[Host SIO1] Peer joined: {data.get('userName')} ({guest_socket_id})")

@sio1.on('answer')
def on_receive_answer(data):
    print(f"[Host SIO1] Received WebRTC Answer from target socket {data.get('senderSocketId')}")
    events_received['client1_answer'] = True

# Guest (Client 2) Handlers
@sio2.event
def connect():
    print("[Guest SIO2] Connected to server.")

@sio2.on('current-peers')
def on_current_peers(data):
    global host_socket_id
    peers = data.get('peers', [])
    if peers:
        host_socket_id = peers[0].get('socketId')
        print(f"[Guest SIO2] Found host in room with Socket ID: {host_socket_id}")

@sio2.on('chat-message')
def on_chat_message(data):
    print(f"[Guest SIO2] Received Chat: {data.get('senderName')}: {data.get('content')}")
    if data.get('content') == 'Hello Real-Time World':
        events_received['client2_chat'] = True

@sio2.on('offer')
def on_receive_offer(data):
    print(f"[Guest SIO2] Received WebRTC Offer from {data.get('senderUserName')}")
    events_received['client2_offer'] = True

@sio2.on('ice-candidate')
def on_receive_candidate(data):
    print(f"[Guest SIO2] Received ICE Candidate")
    events_received['client2_candidate'] = True

@sio2.on('remote-mute-requested')
def on_remote_mute(data):
    print(f"[Guest SIO2] Muted signal received for target user {data.get('targetUserId')}")
    events_received['client2_muted'] = True

@sio2.on('user-left')
def on_user_left(data):
    print(f"[Guest SIO2] User Left room notification: {data.get('userName')} ({data.get('userId')})")
    events_received['client2_user_left'] = True

def run_socket_e2e_test():
    SERVER_URL = "http://127.0.0.1:5000"
    ROOM = "MS-E2E-TEST"

    print("\n--- STARTING REAL-TIME SOCKET.IO SIGNALING & CHAT TEST ---")
    
    # 1. Connect clients
    sio1.connect(SERVER_URL)
    sio2.connect(SERVER_URL)
    time.sleep(0.5)

    # 2. Join room
    sio1.emit('join-room', {'room': ROOM, 'userId': 101, 'userName': 'Host Alex'})
    time.sleep(0.5)
    sio2.emit('join-room', {'room': ROOM, 'userId': 102, 'userName': 'Guest Sarah'})
    time.sleep(0.8)

    # 3. Chat Message
    sio1.emit('chat-message', {
        'room': ROOM,
        'senderId': 101,
        'senderName': 'Host Alex',
        'content': 'Hello Real-Time World'
    })
    time.sleep(0.5)

    # 4. WebRTC Offer (sio1 -> sio2 using server-assigned guest_socket_id)
    if guest_socket_id:
        sio1.emit('offer', {
            'targetSocketId': guest_socket_id,
            'offerSDP': {'type': 'offer', 'sdp': 'v=0\r\no=- 12345 2 IN IP4 127.0.0.1...'}
        })
        time.sleep(0.5)

    # 5. WebRTC Answer (sio2 -> sio1 using host_socket_id)
    if host_socket_id:
        sio2.emit('answer', {
            'targetSocketId': host_socket_id,
            'answerSDP': {'type': 'answer', 'sdp': 'v=0\r\no=- 67890 2 IN IP4 127.0.0.1...'}
        })
        time.sleep(0.5)

    # 6. ICE Candidate (sio1 -> sio2)
    if guest_socket_id:
        sio1.emit('ice-candidate', {
            'targetSocketId': guest_socket_id,
            'candidate': {'candidate': 'candidate:1 1 UDP 2013266431 127.0.0.1 54321 typ host'}
        })
        time.sleep(0.5)

    # 7. Host Mute Signal
    sio1.emit('mute-user', {
        'room': ROOM,
        'targetUserId': 102,
        'muteType': 'audio'
    })
    time.sleep(0.5)

    # 8. User Disconnect / Leave
    sio1.disconnect()
    time.sleep(0.5)
    sio2.disconnect()

    print("\n--- RESULTS ---")
    all_passed = True
    for event, status in events_received.items():
        res_str = f"{GREEN}PASSED{RESET}" if status else f"{RED}FAILED{RESET}"
        print(f"  Event '{event}': {res_str}")
        if not status:
            all_passed = False

    if all_passed:
        print(f"\n{GREEN}ALL SOCKET.IO REAL-TIME SIGNALING & CHAT TESTS PASSED PERFECTLY!{RESET}")
        sys.exit(0)
    else:
        print(f"\n{RED}SOME SOCKET.IO TESTS FAILED.{RESET}")
        sys.exit(1)

if __name__ == '__main__':
    run_socket_e2e_test()
