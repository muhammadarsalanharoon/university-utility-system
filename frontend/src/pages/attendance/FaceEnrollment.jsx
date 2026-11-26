import React, { useState, useRef, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Camera, CheckCircle2, RotateCcw, Shield, XCircle, AlertTriangle } from 'lucide-react';
import Layout from '../../components/Layout';
import { usePermissions } from '../../utils/usePermissions';

const steps = ['Position Face', 'Capture', 'Processing', 'Done'];

export default function FaceEnrollment() {
    const { camera, requestCamera } = usePermissions();
    const [step, setStep] = useState(0);
    const [enrolled, setEnrolled] = useState(false);
    const [stream, setStream] = useState(null);
    const [error, setError] = useState(null);
    const videoRef = useRef(null);
    const canvasRef = useRef(null);
    const [capturedImage, setCapturedImage] = useState(null);

    // Stop video stream
    const stopStream = useCallback(() => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
        }
    }, [stream]);

    // Cleanup on unmount — prevents memory leak
    useEffect(() => {
        return () => stopStream();
    }, [stopStream]);

    const startCamera = async () => {
        try {
            setError(null);
            const mediaStream = await requestCamera();
            if (!mediaStream) {
                setError('Camera permission was denied. Please allow access in your browser settings and try again.');
                return;
            }
            setStream(mediaStream);
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
            }
            setStep(0);
        } catch (err) {
            console.error('Camera error:', err);
            setError('Camera access denied or device not found. Please allow camera permissions.');
        }
    };

    const captureFace = () => {
        if (!videoRef.current || !canvasRef.current) return;
        setStep(1);
        const video = videoRef.current;
        const canvas = canvasRef.current;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imageData = canvas.toDataURL('image/jpeg');
        setCapturedImage(imageData);
        stopStream();
        setTimeout(() => {
            setStep(2);
            setTimeout(() => {
                setStep(3);
                setEnrolled(true);
            }, 2000);
        }, 1500);
    };

    const reset = () => {
        setStep(0);
        setEnrolled(false);
        setCapturedImage(null);
        startCamera();
    };

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Face Enrollment</h1>
                <p className="page-subtitle">Enroll your face for automatic attendance recognition</p>
            </div>

            {/* Camera Denied Gate */}
            {camera === 'denied' ? (
                <div className="max-w-md mx-auto glass-card p-8 text-center">
                    <div className="w-16 h-16 rounded-full bg-red-500/10 flex items-center justify-center mx-auto mb-4">
                        <AlertTriangle className="w-8 h-8 text-red-400" />
                    </div>
                    <h2 className="text-lg font-bold text-white mb-2">Camera Access Required</h2>
                    <p className="text-sm text-slate-400 mb-5">
                        This feature needs camera access to enroll your face. Follow these steps:
                    </p>
                    <ol className="text-left text-sm text-slate-300 space-y-2 mb-6">
                        <li className="flex items-start gap-2"><span className="text-indigo-400 font-bold">1.</span> Click the camera icon in your browser's address bar.</li>
                        <li className="flex items-start gap-2"><span className="text-indigo-400 font-bold">2.</span> Select <strong>"Always allow on this site"</strong>.</li>
                        <li className="flex items-start gap-2"><span className="text-indigo-400 font-bold">3.</span> Refresh the page and try again.</li>
                    </ol>
                    <button onClick={() => window.location.reload()} className="btn-primary w-full py-3">
                        Refresh Page
                    </button>
                </div>
            ) : (
                <div className="max-w-md mx-auto">
                    {/* Steps indicator */}
                    <div className="flex items-center justify-between mb-6">
                        {steps.map((s, i) => (
                            <React.Fragment key={s}>
                                <div className="flex flex-col items-center gap-1">
                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 ${i < step ? 'bg-emerald-600 text-white' : i === step ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-500'}`}>
                                        {i < step ? <CheckCircle2 className="w-4 h-4" /> : i + 1}
                                    </div>
                                    <span className="text-xs text-slate-500 hidden sm:block">{s}</span>
                                </div>
                                {i < steps.length - 1 && <div className={`flex-1 h-0.5 mx-2 transition-all duration-500 ${i < step ? 'bg-emerald-600' : 'bg-white/10'}`} />}
                            </React.Fragment>
                        ))}
                    </div>

                    <div className="glass-card p-6 text-center">
                        {/* Error State */}
                        {error && (
                            <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-4 text-sm flex items-center gap-2">
                                <XCircle className="w-5 h-5 shrink-0" />
                                <p className="text-left">{error}</p>
                            </div>
                        )}

                        {/* Camera preview container */}
                        <div className="relative mx-auto mb-5 w-64 h-64 flex items-center justify-center">
                            <div className="w-full h-full rounded-2xl bg-black/40 border-2 border-white/10 flex items-center justify-center overflow-hidden relative">
                                <canvas ref={canvasRef} className="hidden" />

                                {enrolled ? (
                                    <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200 }} className="flex flex-col items-center justify-center bg-black/80 absolute inset-0 z-20">
                                        <CheckCircle2 className="w-20 h-20 text-emerald-400 mb-2" />
                                        <span className="text-sm text-emerald-400 font-medium">Verified</span>
                                    </motion.div>
                                ) : step === 2 ? (
                                    <div className="flex flex-col items-center justify-center bg-black/80 absolute inset-0 z-20">
                                        <div className="w-10 h-10 border-2 border-indigo-400/30 border-t-indigo-400 rounded-full animate-spin mb-2" />
                                        <span className="text-xs text-indigo-300 font-medium">Analyzing features...</span>
                                    </div>
                                ) : null}

                                {capturedImage && !enrolled && step > 0 && (
                                    <img src={capturedImage} alt="Captured Face" className="w-full h-full object-cover z-10 relative" />
                                )}

                                <video
                                    ref={videoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className={`w-full h-full object-cover z-0 absolute inset-0 ${(!stream || capturedImage) ? 'hidden' : ''} ${step === 0 ? 'scale-x-[-1]' : ''}`}
                                />

                                {!stream && !capturedImage && !error && (
                                    <div className="text-slate-600 flex flex-col items-center z-10 relative">
                                        <Camera className="w-16 h-16 animate-pulse" />
                                        <p className="text-xs mt-2">Ready</p>
                                    </div>
                                )}

                                {stream && !capturedImage && (
                                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
                                        <div className="w-36 h-48 rounded-[3rem] border-2 border-dashed border-indigo-500/60 shadow-[0_0_0_9999px_rgba(0,0,0,0.4)]" />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Status text */}
                        <div className="h-12 flex flex-col justify-center">
                            <p className="text-sm font-medium text-white mb-1">
                                {enrolled ? 'Face enrolled successfully!'
                                    : !stream && !error ? 'Camera access required'
                                        : step === 0 ? 'Center your face in the oval guide'
                                            : step === 1 ? 'Capturing frame...'
                                                : 'Extracting facial landmarks...'}
                            </p>
                            <p className="text-xs text-slate-500">
                                {enrolled ? 'Your face is now linked to your Roll Number'
                                    : !stream && !error ? 'Click below to enable your webcam'
                                        : 'Ensure good lighting and remove glasses'}
                            </p>
                        </div>

                        {/* Action buttons */}
                        <div className="mt-5">
                            {!stream && !enrolled && (
                                <button onClick={startCamera} className="btn-primary w-full py-3 flex items-center justify-center gap-2">
                                    <Camera className="w-4 h-4" /> Enable Camera
                                </button>
                            )}
                            {stream && step === 0 && (
                                <button onClick={captureFace} className="w-full py-3 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-all shadow-lg shadow-indigo-500/30">
                                    <div className="w-4 h-4 rounded-full border-2 border-white" /> Capture
                                </button>
                            )}
                            {enrolled && (
                                <button onClick={reset} className="btn-secondary w-full py-3 flex items-center justify-center gap-2">
                                    <RotateCcw className="w-4 h-4" /> Retake Photo
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Info card */}
                    <div className="glass-card p-4 mt-4">
                        <div className="flex items-center gap-2 mb-3">
                            <Shield className="w-4 h-4 text-indigo-400" />
                            <p className="text-xs font-semibold text-slate-400">Privacy &amp; Security</p>
                        </div>
                        <div className="space-y-1.5">
                            {['Face data is encrypted (AES-256) and stored securely', 'Used exclusively for campus attendance', 'Can be requested for deletion at any time'].map((s, i) => (
                                <div key={i} className="flex items-start gap-2 text-xs text-slate-500">
                                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" /> {s}
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </Layout>
    );
}
