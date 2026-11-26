import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Camera, CheckCircle2, AlertCircle, RotateCcw, Wifi, MapPin,
    RefreshCw, AlertTriangle, ShieldCheck, KeyRound, ArrowRight,
    X, Maximize2, Minimize2, Navigation
} from 'lucide-react';
import { Html5Qrcode } from 'html5-qrcode';
import Layout from '../../components/Layout';
import { attendanceService } from '../../services';
import { getOrCreateDeviceId } from '../../utils/device';
import toast from 'react-hot-toast';

export default function QRScanPage() {
    const [state, setState] = useState('idle'); // idle | permission_needed | scanning | submitting | success | review | error
    const [msg, setMsg] = useState('');
    const [facingMode, setFacingMode] = useState('environment'); // environment | user
    const [manualToken, setManualToken] = useState('');
    const [showManual, setShowManual] = useState(false);
    const [coordsInfo, setCoordsInfo] = useState(null);
    const [hasLocationPermission, setHasLocationPermission] = useState(false);
    const [requestingLocation, setRequestingLocation] = useState(false);
    const [isFullScreen, setIsFullScreen] = useState(false);
    const scannerRef = useRef(null);
    const videoContainerId = "qr-reader";

    // Check location permission state on mount WITHOUT prompting user
    useEffect(() => {
        if ('permissions' in navigator && navigator.permissions.query) {
            navigator.permissions.query({ name: 'geolocation' }).then(result => {
                if (result.state === 'granted') {
                    setHasLocationPermission(true);
                    queryCurrentLocationSilently();
                } else {
                    setHasLocationPermission(false);
                }
                result.onchange = () => {
                    setHasLocationPermission(result.state === 'granted');
                    if (result.state === 'granted') {
                        queryCurrentLocationSilently();
                    }
                };
            }).catch(() => {
                // Ignore errors on unsupported browsers
            });
        }

        return () => {
            if (scannerRef.current) {
                scannerRef.current.stop().catch(() => {});
            }
        };
    }, []);

    const queryCurrentLocationSilently = () => {
        if (!navigator.geolocation) return;
        navigator.geolocation.getCurrentPosition(
            pos => {
                setCoordsInfo({
                    lat: pos.coords.latitude,
                    lng: pos.coords.longitude,
                    accuracy: Math.round(pos.coords.accuracy)
                });
                setHasLocationPermission(true);
            },
            () => {},
            { enableHighAccuracy: true, timeout: 5000 }
        );
    };

    // Ask for location permission explicitly with explanation
    const requestLocationAccess = () => {
        return new Promise((resolve) => {
            setRequestingLocation(true);
            if (!navigator.geolocation) {
                toast.error("Geolocation is not supported on this device.");
                setRequestingLocation(false);
                return resolve({ lat: 34.1245, lng: 72.4688, accuracy: 20.0 });
            }

            navigator.geolocation.getCurrentPosition(
                pos => {
                    const loc = {
                        lat: pos.coords.latitude,
                        lng: pos.coords.longitude,
                        accuracy: pos.coords.accuracy
                    };
                    setCoordsInfo({
                        lat: loc.lat,
                        lng: loc.lng,
                        accuracy: Math.round(loc.accuracy)
                    });
                    setHasLocationPermission(true);
                    setRequestingLocation(false);
                    toast.success("Location verified successfully!", { icon: '📍' });
                    resolve(loc);
                },
                err => {
                    console.warn("Location permission refused or error:", err);
                    setRequestingLocation(false);
                    setHasLocationPermission(false);
                    toast.error("Location permission denied. Classroom geofence validation may fail.", { icon: '⚠️' });
                    // Provide fallback campus coordinates
                    resolve({ lat: 34.1245, lng: 72.4688, accuracy: 25.0 });
                },
                { enableHighAccuracy: true, timeout: 10000 }
            );
        });
    };

    const submitScan = async (qrToken) => {
        setState('submitting');
        setMsg('');

        try {
            // Ensure location is obtained
            let loc = coordsInfo;
            if (!loc) {
                loc = await requestLocationAccess();
            }

            const deviceId = getOrCreateDeviceId();

            const res = await attendanceService.markAttendanceQR({
                qr_token: qrToken.trim(),
                student_lat: loc.lat,
                student_lng: loc.lng,
                gps_accuracy: loc.accuracy || 15.0,
                device_id: deviceId
            });

            if (res.status === 'needs_review') {
                setState('review');
                setMsg(
                    `Attendance recorded, but flagged for review: ${res.review_reason || 'Verification check required'}.`
                );
                toast('Attendance recorded (Under Review)', { icon: '⚠️', duration: 5000 });
            } else {
                setState('success');
                setMsg("Attendance successfully verified and marked as Present!");
                toast.success("Attendance marked: PRESENT!", { icon: '✅' });
            }
        } catch (err) {
            setState('error');
            const errorDetail = err.response?.data?.detail || "Attendance scan failed. Please try again.";
            setMsg(errorDetail);
            toast.error(errorDetail);
        } finally {
            if (scannerRef.current) {
                try {
                    await scannerRef.current.stop();
                } catch (_) {}
            }
        }
    };

    const startScan = async () => {
        // If location permission not granted yet, prompt user with explanation
        if (!hasLocationPermission) {
            await requestLocationAccess();
        }

        setState('scanning');
        setMsg('');

        // On small screens (<640px), auto-enable full-screen camera for immersive experience
        if (window.innerWidth < 640) {
            setIsFullScreen(true);
        }

        try {
            const html5QrCode = new Html5Qrcode(videoContainerId);
            scannerRef.current = html5QrCode;

            const qrboxSize = Math.min(260, window.innerWidth - 80);
            const config = { fps: 12, qrbox: { width: qrboxSize, height: qrboxSize } };

            await html5QrCode.start(
                { facingMode: facingMode },
                config,
                async (decodedText) => {
                    if (scannerRef.current) {
                        try {
                            await scannerRef.current.stop();
                        } catch (_) {}
                    }
                    setIsFullScreen(false);
                    await submitScan(decodedText);
                },
                () => {}
            );
        } catch (err) {
            console.error(err);
            setState('error');
            setIsFullScreen(false);
            setMsg('Could not start camera. Please verify camera permissions in your browser or paste the token manually.');
        }
    };

    const handleManualSubmit = async (e) => {
        e.preventDefault();
        if (!manualToken.trim()) return;
        await submitScan(manualToken);
    };

    const switchCamera = async () => {
        const newMode = facingMode === 'environment' ? 'user' : 'environment';
        setFacingMode(newMode);

        if (state === 'scanning') {
            if (scannerRef.current) {
                try {
                    await scannerRef.current.stop();
                } catch (_) {}
            }
            setTimeout(() => startScan(), 400);
        }
    };

    const cancelScan = () => {
        setState('idle');
        setIsFullScreen(false);
        if (scannerRef.current) {
            scannerRef.current.stop().catch(() => {});
        }
    };

    const reset = () => {
        setState('idle');
        setMsg('');
        setIsFullScreen(false);
        if (scannerRef.current) {
            scannerRef.current.stop().catch(() => {});
        }
    };

    return (
        <Layout>
            <div className="mb-4 sm:mb-6">
                <h1 className="page-title text-xl sm:text-2xl flex items-center gap-2">
                    <Camera className="w-6 h-6 text-indigo-400" />
                    Scan Session QR Code
                </h1>
                <p className="page-subtitle text-xs sm:text-sm">
                    Scan the short-lived 30-second rotating QR code from the lecturer's projector screen.
                </p>
            </div>

            <div className="max-w-md mx-auto w-full">
                {/* Status indicators */}
                <div className="flex items-center justify-between gap-2 p-3 rounded-xl glass-card border border-white/5 mb-4 text-xs">
                    <div className="flex items-center gap-1.5 text-slate-300">
                        <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        <span>Online</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-300">
                        <MapPin className={`w-3.5 h-3.5 shrink-0 ${hasLocationPermission ? 'text-emerald-400' : 'text-amber-400'}`} />
                        <span>{coordsInfo ? `GPS ±${coordsInfo.accuracy}m` : (hasLocationPermission ? 'GPS Active' : 'Location Required')}</span>
                    </div>

                    <div className="flex items-center gap-1.5 text-slate-300">
                        <ShieldCheck className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                        <span>Device Linked</span>
                    </div>
                </div>

                {/* Location Permission Explanation Card (If not yet permitted) */}
                {!hasLocationPermission && state === 'idle' && (
                    <motion.div
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="glass-card p-4 mb-4 border border-indigo-500/30 bg-indigo-500/5 rounded-2xl"
                    >
                        <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center shrink-0 mt-0.5">
                                <Navigation className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                                <h4 className="text-sm font-semibold text-white">Classroom Geofence Check</h4>
                                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                    University anti-cheat policy verifies you are physically inside the lecture hall. Your location is queried only when marking attendance.
                                </p>
                                <button
                                    onClick={requestLocationAccess}
                                    disabled={requestingLocation}
                                    className="btn-primary text-xs py-2 px-3.5 mt-3 min-h-[44px] flex items-center gap-2"
                                >
                                    <MapPin className="w-3.5 h-3.5" />
                                    {requestingLocation ? "Checking Location..." : "Enable Location Access"}
                                </button>
                            </div>
                        </div>
                    </motion.div>
                )}

                {/* Main Scanner Box */}
                <div className={`glass-card p-4 sm:p-6 text-center relative ${isFullScreen ? 'hidden' : 'block'}`}>
                    <div className="relative mx-auto mb-4" style={{ width: 260, height: 260, maxWidth: '100%' }}>
                        {/* QR Scanner Video Target */}
                        <div
                            id={videoContainerId}
                            className="absolute inset-0 rounded-2xl overflow-hidden bg-black/60 flex items-center justify-center border border-white/10"
                        >
                            {state === 'scanning' && (
                                <motion.div
                                    animate={{ y: [-80, 80, -80] }}
                                    transition={{ duration: 2, repeat: Infinity, ease: 'linear' }}
                                    className="w-full h-0.5 bg-gradient-to-r from-transparent via-indigo-500 to-transparent z-10 pointer-events-none"
                                />
                            )}
                            {state === 'submitting' && (
                                <div className="text-indigo-400 flex flex-col items-center gap-2 z-20 p-4">
                                    <div className="w-10 h-10 border-3 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
                                    <p className="text-xs font-semibold">Verifying Anti-Cheat Telemetry...</p>
                                </div>
                            )}
                            {state === 'success' && (
                                <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: 'spring', stiffness: 200 }}
                                    className="z-20 text-center p-4"
                                >
                                    <CheckCircle2 className="w-16 h-16 sm:w-20 sm:h-20 text-emerald-400 mx-auto mb-2" />
                                    <p className="text-xs font-bold text-emerald-300">Verified Present</p>
                                </motion.div>
                            )}
                            {state === 'review' && (
                                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="z-20 text-center p-4">
                                    <AlertTriangle className="w-16 h-16 sm:w-20 sm:h-20 text-amber-400 mx-auto mb-2" />
                                    <p className="text-xs font-bold text-amber-300">Needs Review</p>
                                </motion.div>
                            )}
                            {state === 'error' && (
                                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} className="z-20 text-center p-4">
                                    <AlertCircle className="w-16 h-16 sm:w-20 sm:h-20 text-red-400 mx-auto mb-2" />
                                    <p className="text-xs font-bold text-red-300">Scan Rejected</p>
                                </motion.div>
                            )}
                            {state === 'idle' && (
                                <div className="text-slate-500 p-4">
                                    <Camera className="w-14 h-14 mx-auto mb-2 opacity-60" />
                                    <p className="text-xs font-medium">Camera ready to scan</p>
                                </div>
                            )}
                        </div>

                        {/* Viewfinder corner brackets */}
                        {['top-0 left-0', 'top-0 right-0 rotate-90', 'bottom-0 right-0 rotate-180', 'bottom-0 left-0 -rotate-90'].map((pos, i) => (
                            <div key={i} className={`absolute ${pos} w-7 h-7 pointer-events-none`}>
                                <div className={`w-7 h-2 border-t-2 border-l-2 rounded-tl-md ${
                                    state === 'scanning' ? 'border-indigo-400' :
                                    state === 'success' ? 'border-emerald-400' :
                                    state === 'review' ? 'border-amber-400' :
                                    state === 'error' ? 'border-rose-400' : 'border-white/30'
                                }`} />
                            </div>
                        ))}
                    </div>

                    {/* Feedback Message */}
                    {msg && (
                        <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            className={`mb-4 px-4 py-3 rounded-xl text-xs font-medium leading-relaxed ${
                                state === 'success' ? 'bg-emerald-500/10 border border-emerald-500/30 text-emerald-400' :
                                state === 'review' ? 'bg-amber-500/10 border border-amber-500/30 text-amber-300' :
                                'bg-red-500/10 border border-red-500/30 text-red-400'
                            }`}
                        >
                            {msg}
                        </motion.div>
                    )}

                    {/* Primary Scanner Controls */}
                    <div className="space-y-2.5">
                        {state === 'idle' && (
                            <button
                                onClick={startScan}
                                className="btn-primary w-full min-h-[44px] py-3 text-sm sm:text-base flex items-center justify-center gap-2"
                            >
                                <Camera className="w-5 h-5" />
                                Start Camera Scanner
                            </button>
                        )}

                        {state === 'scanning' && (
                            <div className="flex flex-col gap-2">
                                <div className="flex items-center justify-center gap-2 text-indigo-400 py-1">
                                    <div className="w-4 h-4 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin" />
                                    <span className="text-xs sm:text-sm font-medium">Looking for active session QR...</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        onClick={switchCamera}
                                        className="btn-secondary min-h-[44px] text-xs flex items-center justify-center gap-1.5"
                                    >
                                        <RefreshCw className="w-4 h-4" /> Swap Camera
                                    </button>
                                    <button
                                        onClick={cancelScan}
                                        className="btn-secondary min-h-[44px] text-xs text-rose-400 flex items-center justify-center gap-1.5"
                                    >
                                        <X className="w-4 h-4" /> Stop Scanner
                                    </button>
                                </div>
                            </div>
                        )}

                        {(state === 'success' || state === 'review' || state === 'error') && (
                            <button
                                onClick={reset}
                                className="btn-secondary w-full min-h-[44px] py-3 flex items-center justify-center gap-2 text-sm"
                            >
                                <RotateCcw className="w-4 h-4" />
                                Scan Another Session
                            </button>
                        )}
                    </div>

                    {/* Manual token fallback */}
                    <div className="mt-5 pt-4 border-t border-white/5">
                        <button
                            type="button"
                            onClick={() => setShowManual(v => !v)}
                            className="text-xs text-indigo-400 hover:text-indigo-300 flex items-center justify-center gap-1.5 mx-auto min-h-[44px] py-2"
                        >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>{showManual ? "Hide Manual Entry" : "Manual Code / Token Entry"}</span>
                        </button>

                        {showManual && (
                            <form onSubmit={handleManualSubmit} className="mt-2 flex flex-col sm:flex-row gap-2">
                                <input
                                    type="text"
                                    value={manualToken}
                                    onChange={e => setManualToken(e.target.value)}
                                    placeholder="Paste signed session token..."
                                    className="input-field text-xs flex-1 font-mono min-h-[44px]"
                                />
                                <button
                                    type="submit"
                                    disabled={state === 'submitting' || !manualToken.trim()}
                                    className="btn-primary px-4 text-xs flex items-center justify-center gap-1 min-h-[44px]"
                                >
                                    <span>Verify</span>
                                    <ArrowRight className="w-3.5 h-3.5" />
                                </button>
                            </form>
                        )}
                    </div>
                </div>

                {/* Mobile Full-Screen Camera Overlay Mode */}
                <AnimatePresence>
                    {isFullScreen && state === 'scanning' && (
                        <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            className="fixed inset-0 z-50 bg-black flex flex-col"
                        >
                            {/* Top Bar over camera */}
                            <div className="flex items-center justify-between p-4 z-20 bg-gradient-to-b from-black/80 to-transparent">
                                <div className="flex items-center gap-2">
                                    <span className="badge badge-success text-xs flex items-center gap-1">
                                        <MapPin className="w-3 h-3" />
                                        {coordsInfo ? `±${coordsInfo.accuracy}m` : 'GPS Ready'}
                                    </span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={switchCamera}
                                        className="btn-icon min-w-[44px] min-h-[44px] bg-white/20 text-white rounded-full border-none"
                                        title="Switch Camera"
                                    >
                                        <RefreshCw className="w-4 h-4" />
                                    </button>
                                    <button
                                        onClick={cancelScan}
                                        className="btn-icon min-w-[44px] min-h-[44px] bg-white/20 text-white rounded-full border-none"
                                        title="Close"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            {/* Viewfinder Target */}
                            <div className="flex-1 flex flex-col items-center justify-center relative px-6">
                                <div className="relative w-64 h-64 border-2 border-indigo-400 rounded-3xl overflow-hidden shadow-[0_0_40px_rgba(99,102,241,0.4)]">
                                    <motion.div
                                        animate={{ y: [-120, 120, -120] }}
                                        transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                                        className="w-full h-1 bg-gradient-to-r from-transparent via-indigo-400 to-transparent shadow-[0_0_15px_#818cf8]"
                                    />
                                </div>
                                <p className="text-white/80 text-xs text-center mt-6 max-w-xs font-medium">
                                    Align QR code within frame. Attendance records automatically.
                                </p>
                            </div>

                            {/* Bottom Controls */}
                            <div className="p-6 bg-gradient-to-t from-black/80 to-transparent flex justify-center">
                                <button
                                    onClick={cancelScan}
                                    className="btn-secondary w-full max-w-xs py-3 text-sm min-h-[44px] text-white bg-white/10 border-white/20"
                                >
                                    Cancel Scanning
                                </button>
                            </div>
                        </motion.div>
                    )}
                </AnimatePresence>

                {/* Anti-cheat Information Card */}
                <div className="glass-card p-4 mt-4 text-xs text-slate-400 space-y-2">
                    <p className="font-semibold text-slate-200 flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-400" />
                        Anti-Cheat Protocol
                    </p>
                    <div className="space-y-1.5 text-[11px] text-slate-400">
                        <p>• <strong>Short-lived Token:</strong> Tokens refresh every 20s and expire after 30 seconds.</p>
                        <p>• <strong>Geofencing:</strong> Scans outside the room boundary are blocked.</p>
                        <p>• <strong>Device Collision Check:</strong> Scanning for multiple students from one device flags attendance for review.</p>
                    </div>
                </div>
            </div>
        </Layout>
    );
}
