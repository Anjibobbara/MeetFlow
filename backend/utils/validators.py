import re

EMAIL_REGEX = re.compile(r'^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+$')

def validate_registration_input(name, email, password, confirm_password):
    """
    Validates user registration input fields.
    Returns (is_valid, error_message).
    """
    if not name or not name.strip():
        return False, "Full name is required."
    
    if len(name.strip()) < 2:
        return False, "Full name must be at least 2 characters."
        
    if not email or not EMAIL_REGEX.match(email.strip()):
        return False, "Please provide a valid email address."
        
    if not password or len(password) < 6:
        return False, "Password must be at least 6 characters long."
        
    if password != confirm_password:
        return False, "Passwords do not match."
        
    return True, None

def validate_meeting_input(title, duration=60):
    """
    Validates meeting creation input fields.
    Returns (is_valid, error_message).
    """
    if not title or not title.strip():
        return False, "Meeting title is required."
        
    if len(title.strip()) < 3:
        return False, "Meeting title must be at least 3 characters."
        
    try:
        dur = int(duration)
        if dur < 5 or dur > 1440:
            return False, "Duration must be between 5 minutes and 24 hours."
    except (ValueError, TypeError):
        return False, "Duration must be a valid integer."
        
    return True, None
