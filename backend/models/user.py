from extensions import db
from utils.helpers import get_now_utc

class User(db.Model):
    __tablename__ = 'users'

    id = db.Column(db.Integer, primary_key=True, autoincrement=True)
    name = db.Column(db.String(100), nullable=False)
    email = db.Column(db.String(120), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    avatar = db.Column(db.String(255), default='default.png')
    created_at = db.Column(db.DateTime, default=get_now_utc)
    updated_at = db.Column(db.DateTime, default=get_now_utc, onupdate=get_now_utc)


    # Relationships
    hosted_meetings = db.relationship('Meeting', backref='host', lazy=True, cascade='all, delete-orphan')
    participations = db.relationship('Participant', backref='user', lazy=True, cascade='all, delete-orphan')
    messages = db.relationship('Message', backref='sender', lazy=True)
    recordings = db.relationship('Recording', backref='owner', lazy=True, cascade='all, delete-orphan')
    notifications = db.relationship('Notification', backref='user', lazy=True, cascade='all, delete-orphan')

    def to_dict(self):
        return {
            'id': self.id,
            'name': self.name,
            'email': self.email,
            'avatar': self.avatar,
            'created_at': self.created_at.isoformat() if self.created_at else None
        }
