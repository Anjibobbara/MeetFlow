import unittest
import json
import os
import sys
import io

# Ensure backend path in sys.path
sys.path.insert(0, os.path.abspath(os.path.dirname(__file__)))

from app import create_app
from extensions import db
from models.user import User
from models.meeting import Meeting
from models.recording import Recording
from models.notification import Notification

class MeetFlowFullE2ETestCase(unittest.TestCase):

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

    def test_01_user_registration_and_validation(self):
        # 1. Valid Registration
        res = self.client.post('/api/auth/register', json={
            'name': 'Autonomous Tester',
            'email': 'tester@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })
        self.assertEqual(res.status_code, 201)
        data = json.loads(res.data)
        self.assertIn('user', data)
        self.assertEqual(data['user']['email'], 'tester@meetflow.com')

        # 2. Duplicate Email Registration
        dup_res = self.client.post('/api/auth/register', json={
            'name': 'Duplicate Tester',
            'email': 'tester@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password123'
        })
        self.assertEqual(dup_res.status_code, 400)

        # 3. Password Mismatch
        mismatch_res = self.client.post('/api/auth/register', json={
            'name': 'Mismatch Tester',
            'email': 'mismatch@MeetFlow.com',
            'password': 'Password123',
            'confirm_password': 'Password999'
        })
        self.assertEqual(mismatch_res.status_code, 400)

    def test_02_login_session_and_profile_management(self):
        # Register user
        self.client.post('/api/auth/register', json={
            'name': 'User One',
            'email': 'user1@MeetFlow.com',
            'password': 'SecretPassword123',
            'confirm_password': 'SecretPassword123'
        })

        # Incorrect password login
        bad_login = self.client.post('/api/auth/login', json={
            'email': 'user1@MeetFlow.com',
            'password': 'WrongPassword'
        })
        self.assertEqual(bad_login.status_code, 401)

        # Successful login
        login_res = self.client.post('/api/auth/login', json={
            'email': 'user1@MeetFlow.com',
            'password': 'SecretPassword123'
        })
        self.assertEqual(login_res.status_code, 200)

        # /api/auth/me
        me_res = self.client.get('/api/auth/me')
        self.assertEqual(me_res.status_code, 200)
        self.assertTrue(json.loads(me_res.data)['authenticated'])

        # Update profile name & avatar
        prof_upd = self.client.put('/api/users/profile', json={
            'name': 'User One Updated',
            'avatar': 'avatar2.png'
        })
        self.assertEqual(prof_upd.status_code, 200)
        prof_data = json.loads(prof_upd.data)
        self.assertEqual(prof_data['user']['name'], 'User One Updated')

        # Change password
        pwd_upd = self.client.put('/api/users/password', json={
            'current_password': 'SecretPassword123',
            'new_password': 'NewSecretPassword456',
            'confirm_password': 'NewSecretPassword456'
        })
        self.assertEqual(pwd_upd.status_code, 200)

    def test_03_meeting_lifecycle_and_password_protection(self):
        # Auth Host
        self.client.post('/api/auth/register', json={
            'name': 'Host User',
            'email': 'host@MeetFlow.com',
            'password': 'HostPassword123',
            'confirm_password': 'HostPassword123'
        })

        # Create Password-Protected Meeting
        meet_res = self.client.post('/api/meetings', json={
            'title': 'Secure Board Meeting',
            'description': 'Confidential discussion',
            'duration': 60,
            'password': 'MeetingPass123',
            'allow_screen_share': True,
            'allow_chat': True,
            'waiting_room': True
        })
        self.assertEqual(meet_res.status_code, 201)
        meet_data = json.loads(meet_res.data)['meeting']
        meeting_code = meet_data['meeting_code']
        meeting_id = meet_data['id']

        # Get meeting details by code
        det_res = self.client.get(f'/api/meetings/{meeting_code}')
        self.assertEqual(det_res.status_code, 200)
        self.assertTrue(json.loads(det_res.data)['meeting']['has_password'])

        # Logout host
        self.client.post('/api/auth/logout')

        # Register Participant
        self.client.post('/api/auth/register', json={
            'name': 'Guest User',
            'email': 'guest@MeetFlow.com',
            'password': 'GuestPassword123',
            'confirm_password': 'GuestPassword123'
        })

        # Try joining with invalid password
        wrong_join = self.client.post(f'/api/meetings/{meeting_code}/join', json={'password': 'WrongPassword'})
        self.assertEqual(wrong_join.status_code, 400)

        # Join with correct password
        correct_join = self.client.post(f'/api/meetings/{meeting_code}/join', json={'password': 'MeetingPass123'})
        self.assertEqual(correct_join.status_code, 200)

        # Logout guest, re-login host to end meeting
        self.client.post('/api/auth/logout')
        self.client.post('/api/auth/login', json={'email': 'host@MeetFlow.com', 'password': 'HostPassword123'})

        # End meeting
        end_res = self.client.post(f'/api/meetings/{meeting_id}/end')
        self.assertEqual(end_res.status_code, 200)

    def test_04_notifications_and_recordings(self):
        # Register user
        self.client.post('/api/auth/register', json={
            'name': 'Media User',
            'email': 'media@MeetFlow.com',
            'password': 'MediaPassword123',
            'confirm_password': 'MediaPassword123'
        })

        # Fetch notifications (should have welcome notif)
        notif_res = self.client.get('/api/notifications')
        self.assertEqual(notif_res.status_code, 200)
        notifs = json.loads(notif_res.data)['notifications']
        self.assertGreaterEqual(len(notifs), 1)
        notif_id = notifs[0]['id']

        # Mark single notification as read
        read_res = self.client.put(f'/api/notifications/{notif_id}/read')
        self.assertEqual(read_res.status_code, 200)

        # Mark all notifications read
        read_all_res = self.client.put('/api/notifications/read-all')
        self.assertEqual(read_all_res.status_code, 200)

        # Create meeting for recording test
        meet_res = self.client.post('/api/meetings', json={'title': 'Recording Test Meeting'})
        meet_id = json.loads(meet_res.data)['meeting']['id']

        # Upload dummy recording file
        dummy_file = (io.BytesIO(bytes.fromhex('1A45DFA3') + b'WEBM_DUMMY_HEADER_TEST_STREAM'), 'test_recording.webm')
        upload_res = self.client.post('/api/recordings', data={
            'meeting_id': meet_id,
            'duration': 120,
            'file': dummy_file
        }, content_type='multipart/form-data')
        self.assertEqual(upload_res.status_code, 201)
        rec_id = json.loads(upload_res.data)['recording']['id']

        # List recordings
        rec_list_res = self.client.get('/api/recordings')
        self.assertEqual(rec_list_res.status_code, 200)
        self.assertEqual(len(json.loads(rec_list_res.data)['recordings']), 1)

        # Delete recording
        del_rec_res = self.client.delete(f'/api/recordings/{rec_id}')
        self.assertEqual(del_rec_res.status_code, 200)

if __name__ == '__main__':
    unittest.main()
