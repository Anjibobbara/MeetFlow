from extensions import db
from models.notification import Notification

class NotificationService:

    @staticmethod
    def get_user_notifications(user_id):
        """Fetches notifications for user."""
        notifs = Notification.query.filter_by(user_id=user_id).order_by(Notification.created_at.desc()).all()
        unread_count = Notification.query.filter_by(user_id=user_id, is_read=False).count()
        return {
            'notifications': [n.to_dict() for n in notifs],
            'unread_count': unread_count
        }

    @staticmethod
    def mark_as_read(notification_id, user_id):
        """Marks a notification as read."""
        notif = db.session.get(Notification, notification_id)

        if not notif or notif.user_id != user_id:
            return False, "Notification not found."

        notif.is_read = True
        db.session.commit()
        return True, "Marked as read."

    @staticmethod
    def mark_all_as_read(user_id):
        """Marks all notifications for a user as read."""
        Notification.query.filter_by(user_id=user_id, is_read=False).update({'is_read': True})
        db.session.commit()
        return True, "All notifications marked as read."
