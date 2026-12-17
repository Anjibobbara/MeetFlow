from flask import Blueprint, jsonify, session
from services.notification_service import NotificationService
from middleware.auth import login_required

notification_bp = Blueprint('notification_api', __name__, url_prefix='/api/notifications')

@notification_bp.route('', methods=['GET'])
@login_required
def get_notifications():
    user_id = session['user_id']
    data = NotificationService.get_user_notifications(user_id)
    return jsonify(data), 200

@notification_bp.route('/<int:notification_id>/read', methods=['PUT', 'PATCH'])
@login_required
def mark_read(notification_id):
    user_id = session['user_id']
    success, message = NotificationService.mark_as_read(notification_id, user_id)
    if not success:
        return jsonify({'error': 'Failed', 'message': message}), 400
    return jsonify({'message': message}), 200

@notification_bp.route('/read-all', methods=['PUT', 'PATCH'])
@login_required
def mark_all_read():
    user_id = session['user_id']
    success, message = NotificationService.mark_all_as_read(user_id)
    return jsonify({'message': message}), 200
