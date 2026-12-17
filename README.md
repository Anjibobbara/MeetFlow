# MeetFlow — Secure Real-Time Video Conferencing & Meeting Management Platform

MeetFlow is a professional, full-stack real-time video conferencing SaaS platform built with **Python (Flask)**, **Flask-SocketIO**, **WebRTC**, **SQLAlchemy**, and **Vanilla HTML5/CSS3/JavaScript (ES6+)**.

---

## 🌟 Platform Key Features

- 🔒 **Authentication**: Werkzeug password hashing and HTTP-only session cookies. Production hardening is in progress.
- 📹 **Real-Time WebRTC Conferencing**: Peer-to-peer audio, video, and screen sharing in a multi-party mesh network.
- ⚡ **Socket.IO Signaling & Chat**: Low-latency SDP exchange, ICE candidate relay, and real-time meeting chat.
- 🛡️ **Host Moderation & Controls**: Authenticated host-only mute, participant removal signals, and room termination.
- 📅 **Meeting Scheduling & Calendar Integration**: Unique human-readable code generation (`MS-XXXX-XXXX`), waiting room toggles, `.ics` calendar exports.
- 🔴 **Browser Meeting Recording**: Client-side `MediaRecorder` capture with backend upload and recordings dashboard.
- 🔔 **In-App Notification Center**: Unread count badges, invitation alerts, and recording status notifications.

---

## 🛠️ Technology Stack

- **Frontend**: HTML5, Vanilla CSS3 (Custom Design System with Glassmorphism), Vanilla JavaScript (ES6+ Native Modules, Fetch API, WebRTC APIs).
- **Backend**: Python 3.10+, Flask, Flask-SocketIO, Flask-Cors.
- **Database**: SQLite (Development) with SQLAlchemy ORM abstraction layer (PostgreSQL / MySQL ready).
- **Real-Time Communication**: WebRTC (`RTCPeerConnection`, `MediaDevices`, `MediaRecorder`), Socket.IO (WebSocket / WSS).
- **Security**: Werkzeug scrypt password hashing, HTTP-only session cookies, authenticated Socket.IO connections, room-scoped signaling, and protected recording playback/download endpoints.

---

## 📐 System Architecture

```text
                               ┌─────────────────────────────────────────────────────────────┐
                               │                    Client Web Browser                       │
                               │  HTML5 Views / Modular ES6+ JS / Vanilla CSS Design System  │
                               └──────────┬──────────────────┬──────────────────┬────────────┘
                                          │                  │                  │
                                   HTTP / REST API    Socket.IO Signaling  WebRTC Media Streams
                                  (Fetch / JSON)      (WebSocket/WSS)     (Full Mesh P2P)
                                          │                  │                  │
                                          ▼                  ▼                  ▼
                          ┌────────────────────────┐ ┌───────────────┐ ┌────────────────────────┐
                          │  Flask Application     │ │ Flask-SocketIO│ │  Remote Peer Browser   │
                          │  (Routes & Controller) │ │ Signaling Hub │ │  (Connected WebRTC)    │
                          └───────────┬────────────┘ └───────┬───────┘ └────────────────────────┘
                                      │                      │
                                      ▼                      ▼
                          ┌──────────────────────────────────────────┐
                          │         Services & Business Layer        │
                          │  Auth, Meeting, Recording, Notification  │
                          └───────────┬──────────────────────┬───────┘
                                      │                      │
                                      ▼                      ▼
                          ┌──────────────────────┐  ┌──────────────────────────┐
                          │  SQLAlchemy ORM Layer│  │ Storage Adapter Service  │
                          │ (SQLite / PostgreSQL)│  │ Local Uploads / AWS S3   │
                          └───────────┬──────────┘  └──────────────────────────┘
                                      │
                                      ▼
                          ┌──────────────────────┐
                          │  SQLite Database     │
                          │  (meetFlow.db)     │
                          └──────────────────────┘
```

---

## 🌐 WebRTC Architecture & Signaling Lifecycle

MeetFlow uses **Full Mesh WebRTC** for peer connections (suitable for 2–6 participants per room).

1. **Room Registration**: Client connects via Socket.IO and emits `join-room`.
2. **Peer Discovery**: Server notifies existing peers with `user-joined` carrying the new socket ID.
3. **SDP Offer/Answer Exchange**:
   - Initiator creates `RTCPeerConnection`, generates SDP Offer, emits `offer` via Socket.IO.
   - Recipient sets remote description, generates SDP Answer, emits `answer` back via Socket.IO.
4. **ICE Candidate Relay**: Peers exchange ICE network routing candidates via `ice-candidate` events.
5. **Direct Media Flow**: Peer-to-Peer audio/video/screen tracks flow directly between clients without passing media through Flask.

---

## 📂 Project Structure

```text
MeetFlow/
│
├── frontend/
│   ├── index.html          <-- SaaS Landing Page
│   ├── login.html          <-- User Login Page
│   ├── register.html       <-- Account Registration
│   ├── dashboard.html      <-- User Dashboard & Stats
│   ├── meeting.html        <-- WebRTC Meeting Room & Pre-Join Lobby
│   ├── schedule.html       <-- Meeting Scheduler
│   ├── recordings.html     <-- Video Playback & Management
│   ├── history.html        <-- Meeting History
│   ├── profile.html        <-- Profile Preferences
│   ├── settings.html       <-- Media & Account Settings
│   │
│   ├── css/                <-- CSS Modules & Design System
│   └── js/                 <-- Modular JavaScript Engines
│
├── backend/
│   ├── app.py              <-- Application Factory & Server Entrypoint
│   ├── config.py           <-- Environment Configuration
│   ├── extensions.py       <-- Flask Extensions (db, socketio)
│   ├── models/             <-- SQLAlchemy Data Models
│   ├── routes/             <-- REST API Blueprints
│   ├── services/           <-- Business Services
│   ├── sockets/            <-- Socket.IO Event Handlers
│   ├── middleware/         <-- Auth Decorators & Error Handlers
│   ├── database/           <-- DB Init & Migrations
│   ├── utils/              <-- Security & Validator Helpers
│   └── uploads/recordings/ <-- Local Video Storage
│
├── README.md
└── requirements.txt
```

---

## 🚀 Running the Project Locally

### 1. Install Dependencies

```bash
pip install -r requirements.txt
```

### 2. Start the Development Server

```bash
python backend/app.py
```

The built-in server is development-only. The Socket.IO handlers require an authenticated browser session and a successful meeting join before joining a signaling room.

### 3. Production deployment (Linux)

Install production dependencies with `pip install -r requirements-production.txt`. Configure `APP_ENV=production`, a random `SECRET_KEY` of at least 32 characters, a PostgreSQL `DATABASE_URL` using the psycopg driver (for example `postgresql+psycopg://...`), and `TURN_SERVER`, `TURN_USERNAME`, and `TURN_PASSWORD`. If frontend and backend are on different origins, explicitly configure `CORS_ALLOWED_ORIGINS` as a comma-separated allowlist.

Run from the project root:

```bash
APP_ENV=production USE_GEVENT=1 gunicorn --worker-class geventwebsocket.gunicorn.workers.GeventWebSocketWorker --workers 1 --bind 0.0.0.0:5000 backend.app:app
```

Use one worker until a shared Socket.IO message queue (such as Redis) and distributed presence handling are configured. Put the service behind HTTPS and configure a production TURN service.

### 4. Access Application

Open your browser and navigate to:  
`http://127.0.0.1:5000` (development)

---

## 📜 License

Academic & Internship Presentation License — Built with ❤️ for MeetFlow Project.


## Production readiness notes

- Do not commit `.env`, database files, local recordings, virtual environments, or `.git` internals.
- Recording playback and downloads are served through authenticated API endpoints; do not expose the upload directory as a static public route.
- Waiting-room admission, CSRF protection, rate limiting, durable attendance sessions, database migrations, and large-room SFU media routing remain planned work before a public launch.
