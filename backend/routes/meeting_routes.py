
from flask import Blueprint, request, jsonify, session, Response, current_app
from services.meeting_service import MeetingService
from middleware.auth import login_required

meeting_bp = Blueprint('meeting_api', __name__, url_prefix='/api/meetings')


@meeting_bp.route('', methods=['POST'])
@login_required
def create_meeting():
    user_id = session['user_id']
    data = request.get_json() or {}

    title = data.get('title')
    description = data.get('description')
    scheduled_at = data.get('scheduled_at')
    duration = data.get('duration', 60)
    password = data.get('password')
    allow_screen_share = data.get('allow_screen_share', True)
    allow_chat = data.get('allow_chat', True)
    waiting_room = data.get('waiting_room', False)

    success, message, meeting = MeetingService.create_meeting(
        host_id=user_id,
        title=title,
        description=description,
        scheduled_at=scheduled_at,
        duration=duration,
        password=password,
        allow_screen_share=allow_screen_share,
        allow_chat=allow_chat,
        waiting_room=waiting_room
    )

    if not success:
        return jsonify({'error': 'Creation Failed', 'message': message}), 400

    return jsonify({
        'message': message,
        'meeting': meeting.to_dict()
    }), 201


@meeting_bp.route('', methods=['GET'])
@login_required
def get_meetings():
    user_id = session['user_id']
    meetings = MeetingService.get_user_meetings(user_id)
    return jsonify({'meetings': meetings}), 200


@meeting_bp.route('/<identifier>', methods=['GET'])
@login_required
def get_meeting_details(identifier):
    meeting = MeetingService.get_meeting_by_code(identifier)
    if not meeting and identifier.isdigit():
        meeting = MeetingService.get_meeting_by_id(int(identifier))

    if not meeting:
        return jsonify({
            'error': 'Not Found',
            'message': 'Meeting not found.'
        }), 404

    return jsonify({'meeting': meeting.to_dict()}), 200


@meeting_bp.route('/<int:meeting_id>', methods=['PUT'])
@login_required
def update_meeting(meeting_id):
    user_id = session['user_id']
    data = request.get_json() or {}

    title = data.get('title')
    description = data.get('description')
    scheduled_at = data.get('scheduled_at')
    duration = data.get('duration')

    success, message, meeting = MeetingService.update_meeting(
        meeting_id=meeting_id,
        user_id=user_id,
        title=title,
        description=description,
        scheduled_at=scheduled_at,
        duration=duration
    )

    if not success:
        return jsonify({
            'error': 'Update Failed',
            'message': message
        }), 400

    return jsonify({
        'message': message,
        'meeting': meeting.to_dict()
    }), 200


@meeting_bp.route('/<int:meeting_id>', methods=['DELETE'])
@login_required
def cancel_meeting(meeting_id):
    user_id = session['user_id']
    success, message = MeetingService.cancel_meeting(meeting_id, user_id)

    if not success:
        return jsonify({
            'error': 'Cancellation Failed',
            'message': message
        }), 400

    return jsonify({'message': message}), 200


@meeting_bp.route('/<identifier>/export-ics', methods=['GET'])
@login_required
def export_ics(identifier):
    meeting = MeetingService.get_meeting_by_code(identifier)
    if not meeting and identifier.isdigit():
        meeting = MeetingService.get_meeting_by_id(int(identifier))

    if not meeting:
        return jsonify({
            'error': 'Not Found',
            'message': 'Meeting not found.'
        }), 404

    ics_data = MeetingService.generate_ics_calendar(meeting)
    filename = f"MeetFlow-{meeting.meeting_code}.ics"

    return Response(
        ics_data,
        mimetype="text/calendar",
        headers={
            "Content-Disposition": f"attachment; filename={filename}"
        }
    )


@meeting_bp.route('/<code>/join', methods=['POST'])
@login_required
def join_meeting(code):
    user_id = session['user_id']
    data = request.get_json() or {}
    password = data.get('password')

    success, message, meeting = MeetingService.validate_join(
        code, user_id, password
    )

    if not success:
        return jsonify({
            'error': 'Join Failed',
            'message': message
        }), 400

    return jsonify({
        'message': message,
        'meeting': meeting.to_dict()
    }), 200


@meeting_bp.route('/<int:meeting_id>/end', methods=['POST'])
@login_required
def end_meeting(meeting_id):
    user_id = session['user_id']
    success, message = MeetingService.end_meeting(meeting_id, user_id)

    if not success:
        return jsonify({
            'error': 'Action Failed',
            'message': message
        }), 400

    return jsonify({'message': message}), 200


# WebRTC STUN/TURN configuration API
@meeting_bp.route('/webrtc-config', methods=['GET'])
@login_required
def get_webrtc_config():
    ice_servers = [
        {
            'urls': current_app.config.get(
                'STUN_SERVER',
                'stun:stun.l.google.com:19302'
            )
        }
    ]

    turn_server = current_app.config.get('TURN_SERVER')
    turn_username = current_app.config.get('TURN_USERNAME')
    turn_password = current_app.config.get('TURN_PASSWORD')

    if turn_server and turn_username and turn_password:
        ice_servers.append({
            'urls': turn_server,
            'username': turn_username,
            'credential': turn_password
        })

    return jsonify({'iceServers': ice_servers}), 200
