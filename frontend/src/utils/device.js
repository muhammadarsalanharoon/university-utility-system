/**
 * Device identification utility for anti-cheat verification.
 * Generates and persists a random UUID in the student's browser.
 */
export function getOrCreateDeviceId() {
    let id = localStorage.getItem('attendance_device_id');
    if (!id) {
        id = 'dev_' + (window.crypto?.randomUUID ? window.crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36));
        localStorage.setItem('attendance_device_id', id);
    }
    return id;
}
