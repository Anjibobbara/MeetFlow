from extensions import db
from utils.helpers import get_now_utc

class Recording(db.Model):
    __tablename__ = 'recordings'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    meeting_id = db.Column(db.Integer, db.ForeignKey('meetings.id'), nullable=False)
    owner_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    file_path = db.Column(db.String(255), nullable=False)
    file_size = db.Column(db.Integer, nullable=False, default=0)  # bytes
    duration = db.Column(db.Integer, default=0)  # seconds
    status = db.Column(db.String(20), default='ready')  # 'processing', 'ready', 'failed'
    created_at = db.Column(db.DateTime, default=get_now_utc)

    def to_dict(self):
        return {
            'id': self.id,
            'meeting_id': self.meeting_id,
            'meeting_title': self.meeting.title if self.meeting else 'Untitled Meeting',
            'meeting_code': self.meeting.meeting_code if self.meeting else '',
            'owner_id': self.owner_id,
            'play_url': f"/api/recordings/{self.id}/play",
            'file_size': self.file_size,
            'duration': self.duration,
            'status': self.status,
            'download_url': f"/api/recordings/{self.id}/download",
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
