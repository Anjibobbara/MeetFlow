from extensions import db
from utils.helpers import get_now_utc

class Message(db.Model):
    __tablename__ = 'messages'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    meeting_id = db.Column(db.Integer, db.ForeignKey('meetings.id'), nullable=False)
    sender_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    content = db.Column(db.Text, nullable=False)
    created_at = db.Column(db.DateTime, default=get_now_utc)

    def to_dict(self):
        return {
            'id': self.id,
            'meeting_id': self.meeting_id,
            'sender_id': self.sender_id,
            'sender_name': self.sender.name if self.sender else 'Unknown',
            'sender_avatar': self.sender.avatar if self.sender else None,
            'content': self.content,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
