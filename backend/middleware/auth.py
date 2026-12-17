from functools import wraps
from flask import session, jsonify, request, redirect, url_for

def login_required(f):
    """Decorator requiring an authenticated session for REST API routes."""
    @wraps(f)
    def decorated_function(*args, **kwargs):
        if 'user_id' not in session:
            # If request expects JSON response
            if request.path.startswith('/api/'):
                return jsonify({'error': 'Unauthorized', 'message': 'Please log in to perform this action.'}), 401
            return redirect(url_for('login_page'))
        return f(*args, **kwargs)
    return decorated_function
