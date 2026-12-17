from flask import Blueprint, request, jsonify, session
from services.auth_service import AuthService
from middleware.auth import login_required

auth_bp = Blueprint('auth_api', __name__, url_prefix='/api/auth')

@auth_bp.route('/register', methods=['POST'])
def register():
    data = request.get_json() or {}
    name = data.get('name')
    email = data.get('email')
    password = data.get('password')
    confirm_password = data.get('confirm_password')

    success, message, user = AuthService.register_user(name, email, password, confirm_password)
    
    if not success:
        return jsonify({'error': 'Registration Failed', 'message': message}), 400

    # Rotate the session contents on authentication to reduce fixation risk.
    session.clear()
    session.permanent = True
    session['user_id'] = user.id
    session['user_name'] = user.name
    session['user_email'] = user.email

    return jsonify({
        'message': message,
        'user': user.to_dict()
    }), 201

@auth_bp.route('/login', methods=['POST'])
def login():
    data = request.get_json() or {}
    email = data.get('email')
    password = data.get('password')
    remember = data.get('remember', False)

    success, message, user = AuthService.authenticate_user(email, password)
    
    if not success:
        return jsonify({'error': 'Login Failed', 'message': message}), 401

    # Rotate the session contents on authentication to reduce fixation risk.
    session.clear()
    session.permanent = bool(remember)
    session['user_id'] = user.id
    session['user_name'] = user.name
    session['user_email'] = user.email

    return jsonify({
        'message': message,
        'user': user.to_dict()
    }), 200

@auth_bp.route('/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'message': 'Logged out successfully.'}), 200

@auth_bp.route('/me', methods=['GET'])
def get_current_user():
    user_id = session.get('user_id')
    if not user_id:
        return jsonify({'authenticated': False, 'user': None}), 200

    user = AuthService.get_user_by_id(user_id)
    if not user:
        session.clear()
        return jsonify({'authenticated': False, 'user': None}), 200

    return jsonify({
        'authenticated': True,
        'user': user.to_dict()
    }), 200
