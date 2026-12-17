from extensions import db
from flask import current_app
from models.user import User
from models.notification import Notification
from utils.security import hash_password, verify_password
from utils.validators import validate_registration_input

class AuthService:
    
    @staticmethod
    def register_user(name, email, password, confirm_password):
        """Validates input, checks duplicates, and creates a new user."""
        is_valid, error_msg = validate_registration_input(name, email, password, confirm_password)
        if not is_valid:
            return False, error_msg, None

        email_clean = email.strip().lower()
        
        # Check duplicate email
        existing_user = User.query.filter_by(email=email_clean).first()
        if existing_user:
            return False, "An account with this email address already exists.", None

        # Create user with hashed password
        hashed = hash_password(password)
        new_user = User(
            name=name.strip(),
            email=email_clean,
            password_hash=hashed
        )

        try:
            db.session.add(new_user)
            db.session.commit()

            # Create welcome notification
            welcome_notif = Notification(
                user_id=new_user.id,
                title='Welcome to MeetFlow!',
                message='Your account has been successfully created. Start by creating or joining a meeting.',
                type='system'
            )
            db.session.add(welcome_notif)
            db.session.commit()

            return True, "Registration successful!", new_user
        except Exception:
            db.session.rollback()
            current_app.logger.exception('Registration failed while writing to the database')
            return False, 'Registration could not be completed. Please try again.', None

    @staticmethod
    def authenticate_user(email, password):
        """Verifies login credentials and returns user if valid."""
        if not email or not password:
            return False, "Email and password are required.", None

        email_clean = email.strip().lower()
        user = User.query.filter_by(email=email_clean).first()

        if not user or not verify_password(password, user.password_hash):
            return False, "Invalid email or password credentials.", None

        return True, "Login successful!", user

    @staticmethod
    def get_user_by_id(user_id):
        """Retrieves user by ID."""
        return db.session.get(User, user_id)

