/**
 * MeetFlow Meeting Scheduler Controller
 */

document.addEventListener('DOMContentLoaded', () => {
    // Set default date & time values to today/next hour
    const dateInput = document.getElementById('scheduled_date');
    const timeInput = document.getElementById('scheduled_time');
    
    if (dateInput && timeInput) {
        const now = new Date();
        now.setHours(now.getHours() + 1);
        dateInput.value = now.toISOString().split('T')[0];
        timeInput.value = now.toTimeString().substring(0, 5);
    }

    const form = document.getElementById('schedule-form');
    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();

            const title = document.getElementById('title').value.trim();
            const description = document.getElementById('description').value.trim();
            const dateStr = document.getElementById('scheduled_date').value;
            const timeStr = document.getElementById('scheduled_time').value;
            const duration = document.getElementById('duration').value;
            const password = document.getElementById('password').value;
            const allowScreen = document.getElementById('allow_screen_share').checked;
            const allowChat = document.getElementById('allow_chat').checked;

            if (!title || !dateStr || !timeStr) {
                API.showToast('Please complete all required fields.', 'danger');
                return;
            }

            const scheduledAt = `${dateStr}T${timeStr}:00`;

            try {
                const response = await API.post('/meetings', {
                    title,
                    description,
                    scheduled_at: scheduledAt,
                    duration: parseInt(duration) || 60,
                    password: password || null,
                    allow_screen_share: allowScreen,
                    allow_chat: allowChat
                });

                API.showToast('Meeting scheduled successfully!', 'success');

                // Generate .ics calendar invite file for download
                downloadIcsCalendarFile(response.meeting);

                setTimeout(() => {
                    window.location.href = '/dashboard';
                }, 1500);
            } catch (error) {
                API.showToast(error.message || 'Failed to schedule meeting.', 'danger');
            }
        });
    }
});

/**
 * Generates and triggers download of standard .ics calendar invite
 */
function downloadIcsCalendarFile(meeting) {
    const startTime = new Date(meeting.scheduled_at || Date.now()).toISOString().replace(/-|:|\.\d\d\d/g, "");
    const endTime = new Date(new Date(meeting.scheduled_at || Date.now()).getTime() + (meeting.duration * 60000)).toISOString().replace(/-|:|\.\d\d\d/g, "");

    const icsData = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//MeetFlow//Video Conferencing Platform//EN",
        "BEGIN:VEVENT",
        `UID:MeetFlow-${meeting.meeting_code}`,
        `DTSTAMP:${startTime}`,
        `DTSTART:${startTime}`,
        `DTEND:${endTime}`,
        `SUMMARY:MeetFlow: ${meeting.title}`,
        `DESCRIPTION:Join MeetFlow Meeting Code: ${meeting.meeting_code}\\n\\n${meeting.description || ''}`,
        `LOCATION:${window.location.origin}/meeting?code=${meeting.meeting_code}`,
        "END:VEVENT",
        "END:VCALENDAR"
    ].join("\n");

    const blob = new Blob([icsData], { type: 'text/calendar;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.setAttribute('download', `MeetFlow_${meeting.meeting_code}.ics`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}
