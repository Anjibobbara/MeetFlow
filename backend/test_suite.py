import unittest
import json
import os
import sys

# Ensure backend path in sys.path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app import create_app
from extensions import db
from models.user import User
from models.meeting import Meeting
from models.recording import Recording

class MeetFlowTestCase(unittest.TestCase):

    def setUp(self):
        self.app = create_app('testing')
        self.client = self.app.test_client()
        self.app_context = self.app.app_context()
        self.app_context.push()
        db.create_all()

    def tearDown(self):
        db.drop_all()
        db.session.remove()
        self.app_context.pop()

    def test_01_registration(self):
        res = self.client.post('/api/auth/register', json={
            'name': 'Test Engineer',
            'email': 'qa@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })
        self.assertEqual(res.status_code, 201)
        data = json.loads(res.data)
        self.assertIn('user', data)
        self.assertEqual(data['user']['email'], 'qa@meetflow.com')

    def test_02_login_and_auth(self):
        # Register user
        self.client.post('/api/auth/register', json={
            'name': 'QA User',
            'email': 'user@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })

        # Login
        res = self.client.post('/api/auth/login', json={
            'email': 'user@MeetFlow.com',
            'password': 'Password123'
        })
        self.assertEqual(res.status_code, 200)

        # Check /api/auth/me
        me_res = self.client.get('/api/auth/me')
        me_data = json.loads(me_res.data)
        self.assertTrue(me_data['authenticated'])
        self.assertEqual(me_data['user']['email'], 'user@meetflow.com')

    def test_03_meeting_creation_and_join(self):
        # Auth
        self.client.post('/api/auth/register', json={
            'name': 'Host User',
            'email': 'host@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })

        # Create meeting
        res = self.client.post('/api/meetings', json={
            'title': 'QA Test Meeting',
            'duration': 45,
            'allow_screen_share': True,
            'allow_chat': True
        })
        self.assertEqual(res.status_code, 201)
        data = json.loads(res.data)
        code = data['meeting']['meeting_code']

        # Join meeting
        join_res = self.client.post(f'/api/meetings/{code}/join', json={})
        self.assertEqual(join_res.status_code, 200)

    def test_04_notifications_and_profile(self):
        self.client.post('/api/auth/register', json={
            'name': 'Profile User',
            'email': 'profile@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })

        # Check welcome notification
        notif_res = self.client.get('/api/notifications')
        self.assertEqual(notif_res.status_code, 200)
        notif_data = json.loads(notif_res.data)
        self.assertGreaterEqual(notif_data['unread_count'], 1)

        # Update profile
        prof_res = self.client.put('/api/users/profile', json={'name': 'Updated Profile Name'})
        self.assertEqual(prof_res.status_code, 200)

    def test_05_scheduling_edit_delete_ics(self):
        # Register User A (Host)
        self.client.post('/api/auth/register', json={
            'name': 'Schedule Host',
            'email': 'schedhost@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })

        # Create scheduled meeting
        res = self.client.post('/api/meetings', json={
            'title': 'Sprint Review',
            'duration': 60,
            'scheduled_at': '2026-10-15T14:00:00Z'
        })
        self.assertEqual(res.status_code, 201)
        data = json.loads(res.data)
        meeting_id = data['meeting']['id']
        meeting_code = data['meeting']['meeting_code']

        # Export .ics calendar invitation file
        ics_res = self.client.get(f'/api/meetings/{meeting_code}/export-ics')
        self.assertEqual(ics_res.status_code, 200)
        self.assertIn(b'BEGIN:VCALENDAR', ics_res.data)
        self.assertIn(b'Sprint Review', ics_res.data)

        # Update meeting
        edit_res = self.client.put(f'/api/meetings/{meeting_id}', json={'title': 'Updated Sprint Review'})
        self.assertEqual(edit_res.status_code, 200)
        self.assertEqual(json.loads(edit_res.data)['meeting']['title'], 'Updated Sprint Review')

        # Cancel meeting
        cancel_res = self.client.delete(f'/api/meetings/{meeting_id}')
        self.assertEqual(cancel_res.status_code, 200)

    def test_06_security_idor_checks(self):
        # Register User A (Host)
        self.client.post('/api/auth/register', json={
            'name': 'User Alpha',
            'email': 'alpha@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })
        res_a = self.client.post('/api/meetings', json={'title': 'Alpha Private Meeting'})
        m_id_a = json.loads(res_a.data)['meeting']['id']

        # Register User B (Attacker)
        self.client.post('/api/auth/register', json={
            'name': 'User Beta',
            'email': 'beta@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })

        # User B attempts to cancel User A's meeting -> IDOR check
        idor_res = self.client.delete(f'/api/meetings/{m_id_a}')
        self.assertEqual(idor_res.status_code, 400)
        self.assertIn('Unauthorized', json.loads(idor_res.data)['message'])


    def test_07_recording_files_are_not_public(self):
        # Direct filesystem URLs must no longer serve recording files.
        public_res = self.client.get('/uploads/recordings/private-test.webm')
        self.assertEqual(public_res.status_code, 404)

        # The authenticated playback endpoint must reject anonymous users.
        playback_res = self.client.get('/api/recordings/999/play')
        self.assertEqual(playback_res.status_code, 401)

    
    def test_08_socket_connection_requires_login(self):
       from extensions import socketio

       socket_client = socketio.test_client(self.app)

       # Anonymous users must not be allowed to connect
       self.assertFalse(
        socket_client.is_connected(),
        "Unauthenticated Socket.IO connection should be rejected."
    )
if __name__ == '__main__':
    unittest.main()
