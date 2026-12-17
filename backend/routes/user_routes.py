from flask import Blueprint, request, jsonify, session
from extensions import db
from models.user import User
from middleware.auth import login_required
from utils.security import hash_password, verify_password

user_bp = Blueprint('user_api', __name__, url_prefix='/api/users')

@user_bp.route('/profile', methods=['GET'])
@login_required
def get_profile():
    user_id = session['user_id']
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'error': 'Not Found', 'message': 'User not found.'}), 404
    return jsonify({'user': user.to_dict()}), 200

@user_bp.route('/profile', methods=['PUT'])
@login_required
def update_profile():
    user_id = session['user_id']
    user = db.session.get(User, user_id)
    if not user:
        return jsonify({'error': 'Not Found', 'message': 'User not found.'}), 404

    data = request.get_json() or {}
    name = data.get('name')
    avatar = data.get('avatar')

    if name and name.strip():
        user.name = name.strip()
        session['user_name'] = user.name

    if avatar:
        user.avatar = avatar

    try:
        db.session.commit()
        return jsonify({'message': 'Profile updated successfully.', 'user': user.to_dict()}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Database Error', 'message': str(e)}), 500

@user_bp.route('/password', methods=['PUT'])
@login_required
def update_password():
    user_id = session['user_id']
    user = db.session.get(User, user_id)

    if not user:
        return jsonify({'error': 'Not Found', 'message': 'User not found.'}), 404

    data = request.get_json() or {}
    current_pass = data.get('current_password')
    new_pass = data.get('new_password')
    confirm_pass = data.get('confirm_password')

    if not current_pass or not new_pass or not confirm_pass:
        return jsonify({'error': 'Bad Request', 'message': 'All password fields are required.'}), 400

    if not verify_password(current_pass, user.password_hash):
        return jsonify({'error': 'Unauthorized', 'message': 'Current password is incorrect.'}), 401

    if new_pass != confirm_pass:
        return jsonify({'error': 'Bad Request', 'message': 'New passwords do not match.'}), 400

    if len(new_pass) < 6:
        return jsonify({'error': 'Bad Request', 'message': 'New password must be at least 6 characters.'}), 400

    user.password_hash = hash_password(new_pass)
    try:
        db.session.commit()
        return jsonify({'message': 'Password updated successfully.'}), 200
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': 'Database Error', 'message': str(e)}), 500
