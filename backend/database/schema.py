from extensions import db
from models import User, Meeting, Participant, Message, Recording, Notification
from utils.security import hash_password
from utils.helpers import generate_meeting_code, get_now_utc
from datetime import datetime, timedelta

def seed_demo_data(app):
    """Seeds demo user and meeting data into SQLite database for quick testing."""
    with app.app_context():
        db.create_all()
        
        # Check if users already exist
        if User.query.first():
            print("[MeetFlow Seed] Database already contains data.")
            return

        print("[MeetFlow Seed] Seeding demo user and meeting data...")
        
        # Demo Users
        user1 = User(
            name='Alex Morgan',
            email='alex@MeetFlow.com',
            password_hash=hash_password('password123'),
            avatar='default.png'
        )
        user2 = User(
            name='Sarah Chen',
            email='sarah@MeetFlow.com',
            password_hash=hash_password('password123'),
            avatar='default.png'
        )
        user3 = User(
            name='Michael Scott',
            email='michael@MeetFlow.com',
            password_hash=hash_password('password123'),
            avatar='default.png'
        )
        
        db.session.add_all([user1, user2, user3])
        db.session.commit()

        # Demo Meeting
        meeting1 = Meeting(
            meeting_code='MS-DEMO-2026',
            title='MeetFlow Project Review & Architecture Viva',
            description='Professional presentation of real-time video conferencing platform architecture.',
            host_id=user1.id,
            scheduled_at=get_now_utc() + timedelta(hours=2),
            duration=45,
            status='scheduled',
            allow_screen_share=True,
            allow_chat=True,
            waiting_room=False
        )
        
        db.session.add(meeting1)
        db.session.commit()

        # Demo Notification
        notif = Notification(
            user_id=user1.id,
            title='Welcome to MeetFlow!',
            message='Your account has been created successfully. Create or schedule your first meeting now.',
            type='system',
            is_read=False
        )
        db.session.add(notif)
        db.session.commit()
        
        print("[MeetFlow Seed] Seeding completed successfully.")
