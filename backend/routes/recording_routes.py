import os
from flask import Blueprint, request, jsonify, session, send_from_directory, current_app
from extensions import db
from services.recording_service import RecordingService
from middleware.auth import login_required
from models.recording import Recording

recording_bp = Blueprint('recording_api', __name__, url_prefix='/api/recordings')

@recording_bp.route('', methods=['GET'])
@login_required
def get_recordings():
    user_id = session['user_id']
    recordings = RecordingService.get_user_recordings(user_id)
    return jsonify({'recordings': recordings}), 200

@recording_bp.route('', methods=['POST'])
@login_required
def upload_recording():
    user_id = session['user_id']
    
    if 'file' not in request.files:
        return jsonify({'error': 'Bad Request', 'message': 'No recording file attached in form payload.'}), 400

    file = request.files['file']
    meeting_id = request.form.get('meeting_id')
    duration = request.form.get('duration', 0)

    if not meeting_id:
        return jsonify({'error': 'Bad Request', 'message': 'Meeting ID is required.'}), 400

    success, message, rec = RecordingService.save_recording(user_id, meeting_id, file, duration)
    if not success:
        return jsonify({'error': 'Upload Failed', 'message': message}), 400

    return jsonify({
        'message': message,
        'recording': rec.to_dict()
    }), 201

@recording_bp.route('/<int:recording_id>/download', methods=['GET'])
@login_required
def download_recording(recording_id):
    user_id = session['user_id']
    rec = db.session.get(Recording, recording_id)


    if not rec:
        return jsonify({'error': 'Not Found', 'message': 'Recording not found.'}), 404

    if rec.owner_id != user_id:
        return jsonify({'error': 'Forbidden', 'message': 'Access denied.'}), 403

    upload_folder = current_app.config['UPLOAD_FOLDER']
    return send_from_directory(upload_folder, rec.file_path, as_attachment=True, conditional=True)

@recording_bp.route('/<int:recording_id>/play', methods=['GET'])
@login_required
def play_recording(recording_id):
    user_id = session['user_id']
    rec = db.session.get(Recording, recording_id)

    if not rec:
        return jsonify({'error': 'Not Found', 'message': 'Recording not found.'}), 404

    if rec.owner_id != user_id:
        return jsonify({'error': 'Forbidden', 'message': 'Access denied.'}), 403

    upload_folder = current_app.config['UPLOAD_FOLDER']
    return send_from_directory(upload_folder, rec.file_path, as_attachment=False, conditional=True)

@recording_bp.route('/<int:recording_id>', methods=['DELETE'])
@login_required
def delete_recording(recording_id):
    user_id = session['user_id']
    success, message = RecordingService.delete_recording(recording_id, user_id)

    if not success:
        return jsonify({'error': 'Delete Failed', 'message': message}), 400

    return jsonify({'message': message}), 200
