import secrets
import string
import uuid
from datetime import datetime, timezone

def get_now_utc():
    """Returns naive UTC datetime for database storage without Python 3.12 deprecation warnings."""
    return datetime.now(timezone.utc).replace(tzinfo=None)

def generate_meeting_code():
    """
    Generates a secure, human-readable meeting code in MS-XXXX-XXXX format.
    Does not expose database IDs.
    Example: MS-7F42-K9P3
    """
    chars = string.ascii_uppercase + string.digits
    part1 = ''.join(secrets.choice(chars) for _ in range(4))
    part2 = ''.join(secrets.choice(chars) for _ in range(4))
    return f"MS-{part1}-{part2}"

def format_datetime(dt):
    """Formats datetime objects to ISO strings."""
    if isinstance(dt, datetime):
        return dt.isoformat()
    return dt

def generate_unique_filename(filename):
    """Generates a safe UUID-prefixed filename for uploaded media."""
    ext = filename.rsplit('.', 1)[1].lower() if '.' in filename else 'webm'
    safe_id = str(uuid.uuid4())[:8]
    timestamp = int(get_now_utc().timestamp())
    return f"rec_{timestamp}_{safe_id}.{ext}"

