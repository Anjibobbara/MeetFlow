import os
from datetime import timedelta

BASE_DIR = os.path.abspath(os.path.dirname(__file__))

class Config:
    """Base application configuration."""
    SECRET_KEY = os.getenv('SECRET_KEY', 'meetflow-development-only-change-before-deploy')
    SQLALCHEMY_TRACK_MODIFICATIONS = False
    
    # Upload folder configuration
    UPLOAD_FOLDER = os.path.join(BASE_DIR, 'uploads', 'recordings')
    MAX_CONTENT_LENGTH = 500 * 1024 * 1024  # 500MB max recording upload
    ALLOWED_RECORDING_EXTENSIONS = {'webm', 'mp4', 'mkv'}

    # Session settings
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = 'Lax'
    SESSION_REFRESH_EACH_REQUEST = False
    PERMANENT_SESSION_LIFETIME = timedelta(days=7)

    # WebRTC STUN/TURN Configuration
    STUN_SERVER = os.getenv('STUN_SERVER', 'stun:stun.l.google.com:19302')
    TURN_SERVER = os.getenv('TURN_SERVER', '')
    TURN_USERNAME = os.getenv('TURN_USERNAME', '')
    TURN_PASSWORD = os.getenv('TURN_PASSWORD', '')

class DevelopmentConfig(Config):
    """Development environment configuration."""
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = os.getenv(
        'DATABASE_URL',
        'sqlite:///' + os.path.join(BASE_DIR, 'database', 'MeetFlow.db')
    )

class ProductionConfig(Config):
    """Production environment configuration."""
    DEBUG = False
    SECRET_KEY = os.getenv('SECRET_KEY')
    SQLALCHEMY_DATABASE_URI = os.getenv('DATABASE_URL')
    SESSION_COOKIE_SECURE = True

class TestingConfig(Config):
    """Testing environment configuration."""
    TESTING = True
    DEBUG = True
    SQLALCHEMY_DATABASE_URI = 'sqlite:///:memory:'

config_by_name = {
    'development': DevelopmentConfig,
    'production': ProductionConfig,
    'testing': TestingConfig,
    'default': DevelopmentConfig
}


