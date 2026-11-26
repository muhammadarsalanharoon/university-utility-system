import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, X, Smartphone, Sparkles } from 'lucide-react';
import uosLogo from '../assets/uos_logo.png';

export default function PWAInstallPrompt() {
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [showBanner, setShowBanner] = useState(false);
    const [installed, setInstalled] = useState(false);

    useEffect(() => {
        // Check if already in standalone PWA mode
        if (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true) {
            setInstalled(true);
            return;
        }

        const handleBeforeInstall = (e) => {
            // Prevent auto-browser mini-infobar on mobile
            e.preventDefault();
            setDeferredPrompt(e);
            
            // Check if dismissed recently (within 7 days)
            const dismissedAt = localStorage.getItem('pwa_prompt_dismissed');
            if (dismissedAt) {
                const diffDays = (Date.now() - parseInt(dismissedAt, 10)) / (1000 * 60 * 60 * 24);
                if (diffDays < 7) return;
            }

            setShowBanner(true);
        };

        const handleAppInstalled = () => {
            setShowBanner(false);
            setInstalled(true);
            setDeferredPrompt(null);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstall);
        window.addEventListener('appinstalled', handleAppInstalled);

        return () => {
            window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    const handleInstallClick = async () => {
        if (!deferredPrompt) return;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        if (outcome === 'accepted') {
            setShowBanner(false);
        }
        setDeferredPrompt(null);
    };

    const handleDismiss = () => {
        setShowBanner(false);
        localStorage.setItem('pwa_prompt_dismissed', Date.now().toString());
    };

    if (!showBanner || installed) return null;

    return (
        <AnimatePresence>
            <motion.div
                initial={{ opacity: 0, y: 50, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 50, scale: 0.95 }}
                transition={{ duration: 0.3 }}
                className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:w-96 z-50 p-4 rounded-2xl glass-card border border-indigo-500/30 shadow-2xl bg-slate-900/95 backdrop-blur-xl"
            >
                <div className="flex items-start gap-3">
                    <img
                        src={uosLogo}
                        alt="UoS Logo"
                        className="w-12 h-12 rounded-xl p-1 bg-white/10 shrink-0 object-contain border border-white/10"
                    />
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h4 className="text-sm font-bold text-white">Install UoS Utility</h4>
                            <span className="badge badge-success text-[10px] px-1.5 py-0 flex items-center gap-0.5">
                                <Sparkles className="w-2.5 h-2.5" /> PWA
                            </span>
                        </div>
                        <p className="text-xs text-slate-300 mt-1 leading-snug">
                            Add to your home screen for offline access, instant notifications, and faster attendance scans.
                        </p>

                        <div className="flex items-center gap-2 mt-3">
                            <button
                                onClick={handleInstallClick}
                                className="btn-primary text-xs py-2 px-3 flex-1 flex items-center justify-center gap-1.5 min-h-[44px]"
                            >
                                <Download className="w-3.5 h-3.5" />
                                Install App
                            </button>
                            <button
                                onClick={handleDismiss}
                                className="btn-secondary text-xs py-2 px-3 text-slate-400 hover:text-white min-h-[44px]"
                            >
                                Later
                            </button>
                        </div>
                    </div>

                    <button
                        onClick={handleDismiss}
                        className="text-slate-500 hover:text-slate-300 p-1 -mr-1 -mt-1 rounded-lg"
                        aria-label="Dismiss install prompt"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </motion.div>
        </AnimatePresence>
    );
}
