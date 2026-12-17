from datetime import datetime
from extensions import db
from utils.helpers import get_now_utc

class Meeting(db.Model):
    __tablename__ = 'meetings'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    meeting_code = db.Column(db.String(12), unique=True, nullable=False, index=True)
    title = db.Column(db.String(150), nullable=False)
    description = db.Column(db.Text, nullable=True)
    host_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    scheduled_at = db.Column(db.DateTime, nullable=True)
    duration = db.Column(db.Integer, default=60)  # minutes
    password_hash = db.Column(db.String(255), nullable=True)
    status = db.Column(db.String(20), default='scheduled')  # 'scheduled', 'live', 'completed', 'cancelled'
    allow_screen_share = db.Column(db.Boolean, default=True)
    allow_chat = db.Column(db.Boolean, default=True)
    waiting_room = db.Column(db.Boolean, default=False)
    created_at = db.Column(db.DateTime, default=get_now_utc)
    updated_at = db.Column(db.DateTime, default=get_now_utc, onupdate=get_now_utc)

    # Relationships
    participants = db.relationship('Participant', backref='meeting', lazy=True, cascade='all, delete-orphan')
    messages = db.relationship('Message', backref='meeting', lazy=True, cascade='all, delete-orphan')
    recordings = db.relationship('Recording', backref='meeting', lazy=True, cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'meeting_code': self.meeting_code,
            'title': self.title,
            'description': self.description,
            'host_id': self.host_id,
            'host_name': self.host.name if self.host else None,
            'scheduled_at': self.scheduled_at.isoformat() if self.scheduled_at else None,
            'duration': self.duration,
            'has_password': bool(self.password_hash),
            'status': self.status,
            'allow_screen_share': self.allow_screen_share,
            'allow_chat': self.allow_chat,
            'waiting_room': self.waiting_room,
            'participant_count': sum(1 for participant in self.participants if participant.left_at is None),
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
