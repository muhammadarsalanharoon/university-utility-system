import React, { useState, useEffect } from 'react';
import { Lock, Shield, CheckCircle2, AlertCircle, Sliders, Bell, Play, RefreshCw, Info } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import Layout from '../../components/Layout';
import { authService, systemSettingsService } from '../../services';
import { useAuth } from '../../context/AuthContext';
import toast from 'react-hot-toast';

export default function Settings() {
    const navigate = useNavigate();
    const { user } = useAuth();
    const isAdmin = user?.role === 'super_admin' || user?.role === 'hod';

    // Password State
    const [loadingPassword, setLoadingPassword] = useState(false);
    const [passwordData, setPasswordData] = useState({ old_password: '', new_password: '', confirm_password: '' });
    const [passwordError, setPasswordError] = useState('');

    // Attendance Threshold State
    const [threshold, setThreshold] = useState(75);
    const [loadingThreshold, setLoadingThreshold] = useState(false);
    const [savingThreshold, setSavingThreshold] = useState(false);
    const [runningJob, setRunningJob] = useState(false);

    // Fetch current attendance threshold on mount if admin
    useEffect(() => {
        if (!isAdmin) return;
        const fetchThreshold = async () => {
            setLoadingThreshold(true);
            try {
                const res = await systemSettingsService.getAttendanceThreshold();
                if (res && res.threshold !== undefined) {
                    setThreshold(res.threshold);
                }
            } catch (err) {
                console.error("Failed to load attendance threshold:", err);
            } finally {
                setLoadingThreshold(false);
            }
        };
        fetchThreshold();
    }, [isAdmin]);

    // Handle Password Change
    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        setPasswordError('');

        if (passwordData.new_password !== passwordData.confirm_password) {
            setPasswordError("New passwords do not match.");
            return;
        }

        if (passwordData.new_password.length < 8) {
            setPasswordError("Password must be at least 8 characters long.");
            return;
        }

        if (passwordData.old_password === passwordData.new_password) {
            setPasswordError("New password must be different from the old password.");
            return;
        }

        setLoadingPassword(true);
        try {
            await authService.changePassword(passwordData.old_password, passwordData.new_password);
            toast.success("Password changed successfully! Please log in again.");
            setTimeout(() => {
                authService.logout();
                window.location.href = '/login';
            }, 1500);
        } catch (err) {
            setPasswordError(err.response?.data?.detail || "Failed to update password. Please verify your old password.");
        } finally {
            setLoadingPassword(false);
        }
    };

    // Handle Threshold Save
    const handleThresholdSave = async (e) => {
        e.preventDefault();
        const numThreshold = Number(threshold);
        if (isNaN(numThreshold) || numThreshold < 1 || numThreshold > 100) {
            toast.error("Threshold must be a percentage between 1 and 100.");
            return;
        }

        setSavingThreshold(true);
        try {
            const res = await systemSettingsService.updateAttendanceThreshold(numThreshold);
            toast.success(res?.message || `Attendance threshold updated to ${numThreshold}%.`);
            setThreshold(res.threshold);
        } catch (err) {
            console.error("Failed to update threshold:", err);
            toast.error(err.response?.data?.detail || "Failed to update attendance threshold.");
        } finally {
            setSavingThreshold(false);
        }
    };

    // Handle Manual Trigger of Daily Checks
    const handleRunDailyCheck = async () => {
        setRunningJob(true);
        try {
            const res = await systemSettingsService.runDailyCheck();
            const attAlerts = res?.attendance_alerts_created ?? res?.attendance_alerts ?? 0;
            const libAlerts = res?.book_alerts_created ?? res?.library_alerts ?? 0;
            toast.success(
                `Daily check completed: ${attAlerts} low-attendance alerts, ${libAlerts} book loan alerts generated.`,
                { duration: 5000 }
            );
        } catch (err) {
            console.error("Failed to run daily checks:", err);
            toast.error(err.response?.data?.detail || "Failed to execute daily automation checks.");
        } finally {
            setRunningJob(false);
        }
    };

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">System & Account Settings</h1>
                <p className="page-subtitle">Manage campus automation preferences and personal security</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
                {/* Admin Attendance & Notification Automation Card */}
                {isAdmin && (
                    <div className="glass-card overflow-hidden">
                        <div className="p-5 border-b border-white/5 bg-white/5 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-indigo-500/20 text-indigo-400 flex items-center justify-center">
                                    <Bell className="w-5 h-5" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-semibold text-white">Attendance Alerts & Threshold</h2>
                                    <p className="text-xs text-slate-400">Configure automated low-attendance warnings</p>
                                </div>
                            </div>
                            <span className="badge border border-indigo-500/30 bg-indigo-500/10 text-indigo-400 text-xs">
                                Admin Only
                            </span>
                        </div>

                        <form onSubmit={handleThresholdSave} className="p-6 space-y-6">
                            <div className="p-4 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 leading-relaxed flex items-start gap-2.5">
                                <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-medium text-white mb-0.5">How Low-Attendance Alerts Work</p>
                                    <p className="text-indigo-200/80">
                                        The daily background scheduler checks all enrolled students. If a student's attendance
                                        in any subject falls below this percentage, notifications are sent to both the student
                                        and that subject's lecturer.
                                    </p>
                                </div>
                            </div>

                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-xs font-medium text-slate-300">
                                        Low-Attendance Warning Threshold
                                    </label>
                                    <span className="text-sm font-bold text-indigo-400 bg-indigo-500/10 px-2.5 py-0.5 rounded-lg border border-indigo-500/20">
                                        {threshold}%
                                    </span>
                                </div>

                                <div className="space-y-3">
                                    <input
                                        type="range"
                                        min="1"
                                        max="100"
                                        step="1"
                                        value={threshold}
                                        disabled={loadingThreshold || savingThreshold}
                                        onChange={(e) => setThreshold(Number(e.target.value))}
                                        className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                                    />
                                    <div className="flex justify-between text-[11px] text-slate-500 px-1">
                                        <span>1% (Min)</span>
                                        <span>50% (Lenient)</span>
                                        <span className="font-semibold text-indigo-400">75% (Default)</span>
                                        <span>100% (Max)</span>
                                    </div>
                                </div>
                            </div>

                            <div className="pt-2 flex flex-col sm:flex-row gap-2 sm:items-center justify-between border-t border-white/5">
                                <button
                                    type="button"
                                    onClick={handleRunDailyCheck}
                                    disabled={runningJob}
                                    className="px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-medium text-slate-300 bg-white/5 hover:bg-white/10 hover:text-white transition-colors flex items-center justify-center gap-2 border border-white/10"
                                    title="Trigger the daily scheduled job immediately"
                                >
                                    {runningJob ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin" />
                                            Running Checks...
                                        </>
                                    ) : (
                                        <>
                                            <RefreshCw className="w-3.5 h-3.5 text-indigo-400" />
                                            Run Daily Checks Now
                                        </>
                                    )}
                                </button>

                                <button
                                    type="submit"
                                    disabled={savingThreshold || loadingThreshold}
                                    className="btn-primary py-2.5 px-5 min-h-[44px] text-xs flex items-center justify-center gap-1.5"
                                >
                                    {savingThreshold ? (
                                        <>
                                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle2 className="w-3.5 h-3.5" /> Save Threshold
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>
                )}

                {/* Password Change Card */}
                <div className="glass-card overflow-hidden">
                    <div className="p-5 border-b border-white/5 bg-white/5 flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center">
                            <Shield className="w-5 h-5" />
                        </div>
                        <div>
                            <h2 className="text-sm font-semibold text-white">Change Password</h2>
                            <p className="text-xs text-slate-400">Update your account password securely</p>
                        </div>
                    </div>

                    <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
                        {passwordError && (
                            <div className="bg-red-500/10 border border-red-500/20 text-red-400 p-3 rounded-xl text-sm flex items-start gap-2">
                                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
                                <p>{passwordError}</p>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1.5 ml-1">Current Password</label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                <input
                                    type="password"
                                    required
                                    value={passwordData.old_password}
                                    onChange={e => setPasswordData({ ...passwordData, old_password: e.target.value })}
                                    className="input-field pl-10"
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1.5 ml-1">New Password</label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                <input
                                    type="password"
                                    required
                                    value={passwordData.new_password}
                                    onChange={e => setPasswordData({ ...passwordData, new_password: e.target.value })}
                                    className="input-field pl-10"
                                    placeholder="••••••••"
                                />
                            </div>
                            <p className="text-[10px] text-slate-500 mt-1 ml-1">Must be at least 8 characters</p>
                        </div>

                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1.5 ml-1">Confirm New Password</label>
                            <div className="relative">
                                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                <input
                                    type="password"
                                    required
                                    value={passwordData.confirm_password}
                                    onChange={e => setPasswordData({ ...passwordData, confirm_password: e.target.value })}
                                    className="input-field pl-10"
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>

                        <div className="pt-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3 border-t border-white/5">
                            <button
                                type="button"
                                onClick={() => navigate(-1)}
                                className="px-4 py-2.5 min-h-[44px] text-sm font-medium text-slate-400 hover:text-white transition-colors flex items-center justify-center"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={loadingPassword}
                                className="btn-primary py-2.5 px-6 min-h-[44px] flex items-center justify-center gap-2"
                            >
                                {loadingPassword ? (
                                    <>
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        Updating...
                                    </>
                                ) : (
                                    <>
                                        <CheckCircle2 className="w-4 h-4" /> Save Password
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </Layout>
    );
}
