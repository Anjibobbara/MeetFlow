
import os
import sys

# Ensure backend directory is in Python module search path
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from flask import Flask, send_from_directory, redirect, url_for
from config import config_by_name
from extensions import db, socketio, cors
from database.db import init_db
from middleware.error_handler import register_error_handlers


def create_app(config_name=None):
    if config_name is None:
        config_name = os.getenv('APP_ENV', os.getenv('FLASK_ENV', 'development'))

    frontend_folder = os.path.abspath(
        os.path.join(os.path.dirname(__file__), '..', 'frontend')
    )

    app = Flask(
        __name__,
        static_folder=frontend_folder,
        static_url_path=''
    )

    # Load configuration
    app.config.from_object(
        config_by_name.get(config_name, config_by_name['default'])
    )

    if config_name == 'production':
        if not app.config.get('SECRET_KEY') or len(app.config['SECRET_KEY']) < 32:
            raise RuntimeError(
                'Production requires a SECRET_KEY of at least 32 characters.'
            )
        if not app.config.get('SQLALCHEMY_DATABASE_URI'):
            raise RuntimeError('Production requires DATABASE_URL.')

    # CORS configuration
    allowed_origins = [
        origin.strip()
        for origin in os.getenv('CORS_ALLOWED_ORIGINS', '').split(',')
        if origin.strip()
    ]

    # Initialize extensions
    db.init_app(app)

    if allowed_origins:
        cors.init_app(
            app,
            supports_credentials=True,
            origins=allowed_origins
        )

    socketio.init_app(
        app,
        cors_allowed_origins=allowed_origins or None,
        async_mode='gevent' if os.environ.get('USE_GEVENT') else 'threading'
    )

    # Register error handlers
    register_error_handlers(app)

    # Register Socket.IO event handlers
    import sockets
    from sockets.signaling import handle_connect

    socketio.on_event('connect', handle_connect, namespace='/')

    # Register API Blueprints
    from routes.auth_routes import auth_bp
    from routes.meeting_routes import meeting_bp
    from routes.recording_routes import recording_bp
    from routes.notification_routes import notification_bp
    from routes.user_routes import user_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(meeting_bp)
    app.register_blueprint(recording_bp)
    app.register_blueprint(notification_bp)
    app.register_blueprint(user_bp)

    # Serve HTML Views
    @app.route('/')
    def index_page():
        return send_from_directory(frontend_folder, 'index.html')

    @app.route('/login')
    def login_page():
        return send_from_directory(frontend_folder, 'login.html')

    @app.route('/register')
    def register_page():
        return send_from_directory(frontend_folder, 'register.html')

    @app.route('/dashboard')
    def dashboard_page():
        return send_from_directory(frontend_folder, 'dashboard.html')

    @app.route('/meeting')
    def meeting_page():
        return send_from_directory(frontend_folder, 'meeting.html')

    @app.route('/schedule')
    def schedule_page():
        return send_from_directory(frontend_folder, 'schedule.html')

    @app.route('/recordings')
    def recordings_page():
        return send_from_directory(frontend_folder, 'recordings.html')

    @app.route('/history')
    def history_page():
        return send_from_directory(frontend_folder, 'history.html')

    @app.route('/profile')
    def profile_page():
        return send_from_directory(frontend_folder, 'profile.html')

    @app.route('/settings')
    def settings_page():
        return send_from_directory(frontend_folder, 'settings.html')

    # Initialize database tables
    init_db(app)

    return app


app = create_app()


if __name__ == '__main__':
    if not app.config.get('DEBUG', False):
        raise RuntimeError(
            'Do not use the Flask development server in production. '
            'Start with the documented Gunicorn + gevent command.'
        )

    port = int(os.environ.get('PORT', 5000))

    print("\n=======================================================")
    print("  MeetFlow Platform Server Starting")
    print(f"  Access UI at: http://127.0.0.1:{port}")
    print("=======================================================\n")

    socketio.run(
        app,
        host='0.0.0.0',
        port=port,
        debug=app.config.get('DEBUG', False),
        use_reloader=False,
        allow_unsafe_werkzeug=app.config.get('DEBUG', False)
    )
