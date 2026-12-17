import os
from flask import current_app
from extensions import db
from models.recording import Recording
from models.meeting import Meeting
from models.participant import Participant
from models.notification import Notification
from utils.helpers import generate_unique_filename

class RecordingService:

    @staticmethod
    def save_recording(owner_id, meeting_id, file, duration=0):
        """Saves uploaded video file chunk to uploads directory and registers DB metadata."""
        if not file or not file.filename:
            return False, "No recording file provided.", None

        try:
            meeting_id = int(meeting_id)
        except (TypeError, ValueError):
            return False, "A valid meeting ID is required.", None

        meeting = db.session.get(Meeting, meeting_id)
        if not meeting:
            return False, "Meeting not found.", None

        participant = Participant.query.filter_by(meeting_id=meeting_id, user_id=owner_id).first()
        if meeting.host_id != owner_id and not participant:
            return False, "You must be a meeting participant to upload its recording.", None

        if meeting.status not in {'live', 'completed'}:
            return False, "Recordings can only be uploaded for an active or completed meeting.", None

        ext = file.filename.rsplit('.', 1)[1].lower() if '.' in file.filename else 'webm'
        allowed = current_app.config.get('ALLOWED_RECORDING_EXTENSIONS', {'webm', 'mp4', 'mkv'})
        if ext not in allowed:
            return False, f"Unsupported video file extension '.{ext}'. Supported: webm, mp4, mkv", None

        # Check the container signature instead of trusting the client filename/MIME.
        try:
            file.stream.seek(0, os.SEEK_END)
            file_size = file.stream.tell()
            file.stream.seek(0)
            header = file.stream.read(12)
            file.stream.seek(0)
        except (AttributeError, OSError):
            return False, 'Unable to read the uploaded recording.', None

        if file_size <= 0:
            return False, 'The uploaded recording is empty.', None

        try:
            duration_seconds = int(duration or 0)
        except (TypeError, ValueError):
            return False, 'Recording duration must be a valid number of seconds.', None
        if duration_seconds < 0 or duration_seconds > 86400:
            return False, 'Recording duration must be between 0 and 24 hours.', None
        if ext in {'webm', 'mkv'} and not header.startswith(bytes.fromhex('1A45DFA3')):
            return False, 'The uploaded file does not appear to be a valid WebM/Matroska recording.', None
        if ext == 'mp4' and (len(header) < 8 or header[4:8] != b'ftyp'):
            return False, 'The uploaded file does not appear to be a valid MP4 recording.', None

        filename = generate_unique_filename(file.filename)
        upload_folder = current_app.config['UPLOAD_FOLDER']

        if not os.path.exists(upload_folder):
            os.makedirs(upload_folder, exist_ok=True)

        file_path = os.path.join(upload_folder, filename)
        file.save(file_path)

        file_size = os.path.getsize(file_path)

        recording = Recording(
            meeting_id=meeting_id,
            owner_id=owner_id,
            file_path=filename,
            file_size=file_size,
            duration=duration_seconds,
            status='ready'
        )

        try:
            db.session.add(recording)
            db.session.commit()

            # Create notification
            meeting = db.session.get(Meeting, meeting_id)
            title = meeting.title if meeting else 'Meeting'
            notif = Notification(
                user_id=owner_id,
                title='Recording Ready',
                message=f'Your meeting recording for "{title}" is ready for playback.',
                type='recording'
            )
            db.session.add(notif)
            db.session.commit()

            return True, "Recording saved successfully.", recording
        except Exception:
            db.session.rollback()
            if os.path.exists(file_path):
                os.remove(file_path)
            current_app.logger.exception('Recording metadata could not be saved')
            return False, 'Recording could not be saved. Please try again.', None

    @staticmethod
    def get_user_recordings(user_id):
        """Fetches recordings owned by the user."""
        recs = Recording.query.filter_by(owner_id=user_id).order_by(Recording.created_at.desc()).all()
        return [r.to_dict() for r in recs]

    @staticmethod
    def delete_recording(recording_id, user_id):
        """Deletes recording file from disk and database."""
        rec = db.session.get(Recording, recording_id)

        if not rec:
            return False, "Recording not found."

        if rec.owner_id != user_id:
            return False, "You do not have permission to delete this recording."

        upload_folder = current_app.config['UPLOAD_FOLDER']
        full_path = os.path.join(upload_folder, rec.file_path)

        try:
            if os.path.exists(full_path):
                os.remove(full_path)

            db.session.delete(rec)
            db.session.commit()
            return True, "Recording deleted successfully."
        except Exception as e:
            db.session.rollback()
            return False, f"Error deleting recording: {str(e)}"
