/**
 * MeetFlow User Settings Controller
 */

document.addEventListener('DOMContentLoaded', () => {
    loadSettings();
    setupSettingsForm();
});

function loadSettings() {
    const settings = JSON.parse(localStorage.getItem('MeetFlow_settings') || '{}');

    const muteJoin = document.getElementById('mute-on-join');
    const camJoin = document.getElementById('camera-on-join');
    const waitingRoom = document.getElementById('enable-waiting-room');
    const emailNotifs = document.getElementById('email-notifs');

    if (muteJoin) muteJoin.checked = settings.muteOnJoin ?? false;
    if (camJoin) camJoin.checked = settings.cameraOnJoin ?? true;
    if (waitingRoom) waitingRoom.checked = settings.enableWaitingRoom ?? false;
    if (emailNotifs) emailNotifs.checked = settings.emailNotifs ?? true;
}

function setupSettingsForm() {
    const form = document.getElementById('settings-form');
    if (form) {
        form.addEventListener('submit', (e) => {
            e.preventDefault();

            const settings = {
                muteOnJoin: document.getElementById('mute-on-join').checked,
                cameraOnJoin: document.getElementById('camera-on-join').checked,
                enableWaitingRoom: document.getElementById('enable-waiting-room').checked,
                emailNotifs: document.getElementById('email-notifs').checked
            };

            localStorage.setItem('MeetFlow_settings', JSON.stringify(settings));
            API.showToast('Platform preferences saved successfully!', 'success');
        });
    }
}
