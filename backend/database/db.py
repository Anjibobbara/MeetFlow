import os
from extensions import db

def init_db(app):
    """Initializes database tables and directories within Flask application context."""
    with app.app_context():
        # Ensure database folder exists for SQLite
        db_uri = app.config.get('SQLALCHEMY_DATABASE_URI', '')
        if db_uri.startswith('sqlite:///'):
            db_path = db_uri.replace('sqlite:///', '')
            db_dir = os.path.dirname(db_path)
            if db_dir and not os.path.exists(db_dir):
                os.makedirs(db_dir, exist_ok=True)

        # Ensure uploads folder exists
        upload_path = app.config.get('UPLOAD_FOLDER')
        if upload_path and not os.path.exists(upload_path):
            os.makedirs(upload_path, exist_ok=True)
            
        # Create all SQLAlchemy models
        db.create_all()
        print("[MeetFlow DB] Database tables initialized successfully.")
