from flask import session, request
from flask_socketio import emit
from extensions import socketio, db
from models.message import Message
from models.meeting import Meeting
from models.participant import Participant
from .signaling import connected_sockets

@socketio.on('chat-message')
def handle_chat_message(data):
    data = data or {}
    info = connected_sockets.get(request.sid)
    if not info or not session.get('user_id'):
        return

    room = info['room']
    sender_id = session['user_id']
    content = data.get('content', '')
    if not isinstance(content, str):
        return
    content = content.strip()
    if not content or len(content) > 2000:
        return

    meeting = Meeting.query.filter_by(meeting_code=room).first()
    if not meeting or not meeting.allow_chat:
        return
    participant = Participant.query.filter_by(meeting_id=meeting.id, user_id=sender_id).first()
    if not participant:
        return

    msg = Message(meeting_id=meeting.id, sender_id=sender_id, content=content)
    try:
        db.session.add(msg)
        db.session.commit()
    except Exception:
        db.session.rollback()
        return

    emit('chat-message', {
        'room': room, 'senderId': sender_id, 'senderName': info['userName'],
        'content': content, 'timestamp': msg.created_at.isoformat() if msg.created_at else None
    }, to=room)
