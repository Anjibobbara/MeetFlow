from datetime import datetime, timedelta
from extensions import db
from models.meeting import Meeting
from models.participant import Participant
from models.notification import Notification
from utils.helpers import generate_meeting_code, get_now_utc
from utils.security import hash_password, verify_password
from utils.validators import validate_meeting_input

class MeetingService:

    @staticmethod
    def create_meeting(host_id, title, description=None, scheduled_at=None, duration=60, password=None, allow_screen_share=True, allow_chat=True, waiting_room=False):
        """Creates a new meeting record with a unique MS-XXXX-XXXX meeting code."""
        is_valid, error_msg = validate_meeting_input(title, duration)
        if not is_valid:
            return False, error_msg, None

        # Generate unique code
        meeting_code = generate_meeting_code()
        while Meeting.query.filter_by(meeting_code=meeting_code).first():
            meeting_code = generate_meeting_code()

        # Hash optional password
        pass_hash = hash_password(password) if password and password.strip() else None

        # Parse scheduled datetime if string provided
        sched_dt = None
        if scheduled_at:
            if isinstance(scheduled_at, str):
                try:
                    sched_dt = datetime.fromisoformat(scheduled_at.replace('Z', '+00:00'))
                except ValueError:
                    sched_dt = get_now_utc()
            else:
                sched_dt = scheduled_at

            if sched_dt and sched_dt.tzinfo is not None:
                sched_dt = sched_dt.replace(tzinfo=None)

        meeting = Meeting(
            meeting_code=meeting_code,
            title=title.strip(),
            description=description.strip() if description else None,
            host_id=host_id,
            scheduled_at=sched_dt,
            duration=int(duration),
            password_hash=pass_hash,
            status='scheduled' if sched_dt and sched_dt > get_now_utc() else 'live',
            allow_screen_share=bool(allow_screen_share),
            allow_chat=bool(allow_chat),
            waiting_room=bool(waiting_room)
        )

        try:
            db.session.add(meeting)
            db.session.commit()

            # Add host as a participant with 'host' role
            host_part = Participant(
                meeting_id=meeting.id,
                user_id=host_id,
                role='host'
            )
            db.session.add(host_part)
            db.session.commit()

            return True, "Meeting created successfully.", meeting
        except Exception as e:
            db.session.rollback()
            return False, f"Database error creating meeting: {str(e)}", None

    @staticmethod
    def update_meeting(meeting_id, user_id, title=None, description=None, scheduled_at=None, duration=None):
        """Allows meeting host to update meeting details."""
        meeting = db.session.get(Meeting, meeting_id)
        if not meeting:
            return False, "Meeting not found.", None
        if meeting.host_id != user_id:
            return False, "Unauthorized. Only meeting host can edit scheduling details.", None

        if title and title.strip():
            meeting.title = title.strip()
        if description is not None:
            meeting.description = description.strip() if description else None
        if duration is not None:
            meeting.duration = int(duration)
        if scheduled_at:
            if isinstance(scheduled_at, str):
                try:
                    s_dt = datetime.fromisoformat(scheduled_at.replace('Z', '+00:00'))
                    if s_dt.tzinfo is not None:
                        s_dt = s_dt.replace(tzinfo=None)
                    meeting.scheduled_at = s_dt
                except ValueError:
                    pass
            else:
                s_dt = scheduled_at
                if s_dt.tzinfo is not None:
                    s_dt = s_dt.replace(tzinfo=None)
                meeting.scheduled_at = s_dt

        try:
            db.session.commit()
            return True, "Meeting details updated successfully.", meeting
        except Exception as e:
            db.session.rollback()
            return False, f"Database update error: {str(e)}", None

    @staticmethod
    def cancel_meeting(meeting_id, user_id):
        """Allows host to cancel/delete a scheduled meeting."""
        meeting = db.session.get(Meeting, meeting_id)
        if not meeting:
            return False, "Meeting not found."
        if meeting.host_id != user_id:
            return False, "Unauthorized. Only meeting host can cancel this meeting."

        meeting.status = 'cancelled'
        try:
            db.session.commit()
            return True, "Meeting cancelled successfully."
        except Exception as e:
            db.session.rollback()
            return False, f"Database error: {str(e)}"

    @staticmethod
    def generate_ics_calendar(meeting):
        """Generates RFC 5545 iCalendar (.ics) export data for a meeting."""
        dt_start = meeting.scheduled_at or meeting.created_at or get_now_utc()
        dt_end = dt_start + timedelta(minutes=meeting.duration or 60)
        
        fmt = "%Y%m%dT%H%M%SZ"
        start_str = dt_start.strftime(fmt)
        end_str = dt_end.strftime(fmt)
        now_str = get_now_utc().strftime(fmt)

        ics_content = f"""BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//MeetFlow Platform//EN
CALSCALE:GREGORIAN
METHOD:REQUEST
BEGIN:VEVENT
UID:MeetFlow-{meeting.meeting_code}@{dt_start.strftime('%Y%m%d')}
DTSTAMP:{now_str}
DTSTART:{start_str}
DTEND:{end_str}
SUMMARY:MeetFlow: {meeting.title}
DESCRIPTION:{meeting.description or 'MeetFlow Video Conference'} (Room Code: {meeting.meeting_code})
LOCATION:MeetFlow Room Code: {meeting.meeting_code}
STATUS:CONFIRMED
END:VEVENT
END:VCALENDAR"""
        return ics_content.strip()

    @staticmethod
    def get_user_meetings(user_id):
        """Fetches upcoming and recent meetings for a given user."""
        hosted = Meeting.query.filter_by(host_id=user_id).order_by(Meeting.created_at.desc()).all()
        
        # Meetings attended as participant
        participated_ids = [p.meeting_id for p in Participant.query.filter_by(user_id=user_id).all()]
        participated_meetings = Meeting.query.filter(Meeting.id.in_(participated_ids)).all() if participated_ids else []

        # Merge and deduplicate
        all_meetings = {m.id: m for m in (hosted + participated_meetings)}.values()
        sorted_meetings = sorted(all_meetings, key=lambda m: m.created_at or get_now_utc(), reverse=True)

        return [m.to_dict() for m in sorted_meetings]

    @staticmethod
    def get_meeting_by_code(meeting_code):
        """Retrieves meeting by human readable code."""
        code_clean = meeting_code.strip().upper()
        return Meeting.query.filter_by(meeting_code=code_clean).first()

    @staticmethod
    def get_meeting_by_id(meeting_id):
        """Retrieves meeting by database ID."""
        return db.session.get(Meeting, meeting_id)

    @staticmethod
    def validate_join(meeting_code, user_id, password=None):
        """Validates if user can join meeting and checks password if set."""
        meeting = MeetingService.get_meeting_by_code(meeting_code)
        if not meeting:
            return False, "Invalid meeting code. Please check and try again.", None

        if meeting.status == 'completed' or meeting.status == 'cancelled':
            return False, f"This meeting has already been {meeting.status}.", None

        # Check password if configured
        if meeting.password_hash:
            if not password or not verify_password(password, meeting.password_hash):
                return False, "Password required or incorrect password for this meeting.", None

        # Register or update participant entry
        existing_part = Participant.query.filter_by(meeting_id=meeting.id, user_id=user_id).first()
        if not existing_part:
            role = 'host' if meeting.host_id == user_id else 'participant'
            existing_part = Participant(
                meeting_id=meeting.id,
                user_id=user_id,
                role=role
            )
            db.session.add(existing_part)
        else:
            # A returning participant starts a fresh active attendance interval.
            existing_part.joined_at = get_now_utc()
            existing_part.left_at = None
        db.session.commit()

        # Update meeting status to live if not already
        if meeting.status == 'scheduled':
            meeting.status = 'live'
            db.session.commit()

        return True, "Access granted.", meeting

    @staticmethod
    def end_meeting(meeting_id, user_id):
        """Allows host to end the meeting."""
        meeting = db.session.get(Meeting, meeting_id)

        if not meeting:
            return False, "Meeting not found."

        if meeting.host_id != user_id:
            return False, "Only the host can end this meeting."

        meeting.status = 'completed'
        db.session.commit()
        return True, "Meeting ended successfully."
