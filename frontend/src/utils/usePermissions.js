import { useState, useEffect, useCallback } from 'react';

/**
 * usePermissions — A hook to check and request browser permissions.
 * 
 * @returns {object} { camera, notifications, requestCamera, requestNotifications }
 */
export function usePermissions() {
    const [camera, setCamera] = useState('unknown'); // 'granted' | 'denied' | 'prompt' | 'unknown'
    const [notifications, setNotifications] = useState('unknown');

    // Check initial permission states
    useEffect(() => {
        const checkPermissions = async () => {
            if (navigator.permissions) {
                try {
                    const camResult = await navigator.permissions.query({ name: 'camera' });
                    setCamera(camResult.state);
                    camResult.onchange = () => setCamera(camResult.state);
                } catch (_) {
                    setCamera('unknown');
                }
                try {
                    const notifResult = await navigator.permissions.query({ name: 'notifications' });
                    setNotifications(notifResult.state);
                    notifResult.onchange = () => setNotifications(notifResult.state);
                } catch (_) {
                    setNotifications(Notification.permission);
                }
            }
        };
        checkPermissions();
    }, []);

    /**
     * Requests camera access by calling getUserMedia.
     * @returns {MediaStream|null}
     */
    const requestCamera = useCallback(async () => {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ video: true });
            setCamera('granted');
            return stream;
        } catch (err) {
            if (err.name === 'NotAllowedError') {
                setCamera('denied');
            }
            return null;
        }
    }, []);

    /**
     * Requests browser notification permission.
     */
    const requestNotifications = useCallback(async () => {
        if ('Notification' in window) {
            const result = await Notification.requestPermission();
            setNotifications(result);
            return result;
        }
        return 'unsupported';
    }, []);

    return { camera, notifications, requestCamera, requestNotifications };
}
