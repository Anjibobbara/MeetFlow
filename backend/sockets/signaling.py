from flask import request, session
from flask_socketio import join_room, leave_room, emit
from extensions import socketio, db
from utils.helpers import get_now_utc
from models.meeting import Meeting
from models.participant import Participant

# Per-process socket registry. A shared Socket.IO message queue is required
# before running multiple application workers/instances.
connected_sockets = {}

def _socket_info():
    return connected_sockets.get(request.sid)

def _room_info(room):
    info = _socket_info()
    if not info or not room or info.get('room') != room:
        return None
    return info

def _target_in_same_room(target_sid, room):
    target = connected_sockets.get(target_sid)
    return bool(target and target.get('room') == room)

def _is_host(room, info):
    meeting = Meeting.query.filter_by(meeting_code=room).first()
    return bool(meeting and info and meeting.host_id == info.get('userId'))

@socketio.on('connect')
def handle_connect(auth=None):
    # Socket.IO shares the authenticated Flask session cookie. Never trust
    # user IDs or display names supplied in event payloads.
    if not session.get('user_id'):
        return False
    return True

@socketio.on('join-room')
def handle_join_room(data):
    data = data or {}
    room = str(data.get('room') or '').strip().upper()
    user_id = session.get('user_id')
    if not room or not user_id:
        return

    meeting = Meeting.query.filter_by(meeting_code=room).first()
    if not meeting or meeting.status in {'completed', 'cancelled'}:
        emit('room-error', {'message': 'Meeting is unavailable.'}, to=request.sid)
        return

    participant = Participant.query.filter_by(meeting_id=meeting.id, user_id=user_id).first()
    if not participant:
        emit('room-error', {'message': 'Join the meeting through MeetFlow before connecting.'}, to=request.sid)
        return

    # A socket may only be in one meeting room at a time.
    previous = connected_sockets.pop(request.sid, None)
    if previous:
        leave_room(previous['room'])

    user_name = session.get('user_name') or 'Participant'
    join_room(room)
    connected_sockets[request.sid] = {
        'room': room, 'userId': user_id, 'userName': user_name
    }

    emit('user-joined', {
        'socketId': request.sid, 'userId': user_id, 'userName': user_name
    }, to=room, include_self=False)

    peers = [
        {'socketId': sid, 'userId': info['userId'], 'userName': info['userName']}
        for sid, info in connected_sockets.items()
        if info['room'] == room and sid != request.sid
    ]
    emit('current-peers', {'peers': peers}, to=request.sid)

@socketio.on('offer')
def handle_offer(data):
    data = data or {}
    info = _socket_info()
    room = info.get('room') if info else None
    target = data.get('targetSocketId')
    if room and target and _target_in_same_room(target, room) and data.get('offerSDP'):
        emit('offer', {
            'senderSocketId': request.sid,
            'senderUserId': info['userId'],
            'senderUserName': info['userName'],
            'offerSDP': data['offerSDP']
        }, to=target)

@socketio.on('answer')
def handle_answer(data):
    data = data or {}
    info = _socket_info()
    room = info.get('room') if info else None
    target = data.get('targetSocketId')
    if room and target and _target_in_same_room(target, room) and data.get('answerSDP'):
        emit('answer', {'senderSocketId': request.sid, 'answerSDP': data['answerSDP']}, to=target)

@socketio.on('ice-candidate')
def handle_ice_candidate(data):
    data = data or {}
    info = _socket_info()
    room = info.get('room') if info else None
    target = data.get('targetSocketId')
    if room and target and _target_in_same_room(target, room) and data.get('candidate'):
        emit('ice-candidate', {'senderSocketId': request.sid, 'candidate': data['candidate']}, to=target)

@socketio.on('screen-share-started')
def handle_screen_started(data):
    info = _socket_info()
    if info:
        meeting = Meeting.query.filter_by(meeting_code=info['room']).first()
        if meeting and meeting.allow_screen_share:
            emit('screen-share-started', {
                'senderSocketId': request.sid, 'userId': info['userId']
            }, to=info['room'], include_self=False)

@socketio.on('screen-share-stopped')
def handle_screen_stopped(data):
    info = _socket_info()
    if info:
        emit('screen-share-stopped', {
            'senderSocketId': request.sid, 'userId': info['userId']
        }, to=info['room'], include_self=False)

@socketio.on('reaction')
def handle_reaction(data):
    data = data or {}
    info = _socket_info()
    emoji = data.get('emoji')
    if info and isinstance(emoji, str) and emoji in {'👍', '👏', '😂', '❤️', '🎉', '😮'}:
        emit('reaction', {
            'senderSocketId': request.sid, 'userName': info['userName'], 'emoji': emoji
        }, to=info['room'])

@socketio.on('mute-user')
def handle_mute_user(data):
    data = data or {}
    info = _socket_info()
    room = info.get('room') if info else None
    target_user_id = data.get('targetUserId')
    mute_type = data.get('muteType', 'audio')
    if room and target_user_id and mute_type in {'audio', 'video'} and _is_host(room, info):
        emit('remote-mute-requested', {
            'targetUserId': target_user_id, 'muteType': mute_type
        }, to=room)

@socketio.on('remove-user')
def handle_remove_user(data):
    data = data or {}
    info = _socket_info()
    room = info.get('room') if info else None
    target_user_id = data.get('targetUserId')
    if room and target_user_id and _is_host(room, info):
        emit('force-leave', {
            'targetUserId': target_user_id, 'reason': 'Removed by the host.'
        }, to=room)

@socketio.on('meeting-ended')
def handle_meeting_ended(data):
    info = _socket_info()
    if info and _is_host(info['room'], info):
        emit('meeting-ended-by-host', {'room': info['room']}, to=info['room'])

@socketio.on('leave-room')
def handle_leave_room(data=None):
    _remove_socket()

@socketio.on('disconnect')
def handle_disconnect():
    _remove_socket()

def _remove_socket():
    info = connected_sockets.pop(request.sid, None)
    if info:
        meeting = Meeting.query.filter_by(meeting_code=info['room']).first()
        still_connected = any(
            peer.get('room') == info['room'] and peer.get('userId') == info['userId']
            for peer in connected_sockets.values()
        )
        if meeting and not still_connected:
            participant = Participant.query.filter_by(
                meeting_id=meeting.id, user_id=info['userId']
            ).first()
            if participant:
                participant.left_at = get_now_utc()
                try:
                    db.session.commit()
                except Exception:
                    db.session.rollback()
        leave_room(info['room'])
        emit('user-left', {
            'socketId': request.sid, 'userId': info['userId'], 'userName': info['userName']
        }, to=info['room'])
