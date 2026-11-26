import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { User, LogOut, Settings, HelpCircle, X, CheckCircle2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { userService } from '../services';

export default function ProfileModal({ isOpen, onClose }) {
    const { user, logout } = useAuth();
    const navigate = useNavigate();
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState(user?.name || '');
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);

    if (!user) return null;

    const roleColors = {
        super_admin: 'from-red-500 to-orange-500',
        hod: 'from-purple-500 to-pink-500',
        lecturer: 'from-blue-500 to-cyan-500',
        student: 'from-indigo-500 to-purple-600',
        lab_technician: 'from-emerald-500 to-teal-500',
        librarian: 'from-amber-500 to-orange-500',
    };
    const gradient = roleColors[user.role] || 'from-indigo-500 to-purple-600';

    const handleSaveProfile = async () => {
        if (!name.trim()) return;
        setLoading(true);
        try {
            await userService.updateProfile({ name });
            setSuccess(true);
            setTimeout(() => {
                setSuccess(false);
                setEditing(false);
                window.location.reload(); // Reload to refresh context safely
            }, 1000);
        } catch (error) {
            console.error("Failed to update profile", error);
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
        onClose();
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <div className="fixed inset-0 z-40 bg-black/20 backdrop-blur-sm" onClick={onClose} />

                    {/* Modal Dropdown */}
                    <motion.div
                        initial={{ opacity: 0, y: -20, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -20, scale: 0.95 }}
                        className="fixed right-6 top-20 z-50 w-80 bg-slate-900 border border-white/10 shadow-2xl rounded-2xl overflow-hidden"
                    >
                        <div className="p-5 border-b border-white/10 bg-black/20">
                            <div className="flex items-start justify-between">
                                <div className="flex items-center gap-3">
                                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-white font-bold text-xl shadow-lg`}>
                                        {user.name?.[0]?.toUpperCase() || 'U'}
                                    </div>
                                    <div>
                                        <p className="font-semibold text-white">{user.name}</p>
                                        <p className="text-xs text-slate-400">{user.email}</p>
                                        <div className="mt-1">
                                            <span className={`badge border text-xs bg-gradient-to-r ${gradient} bg-opacity-20`}>{user.role.replace('_', ' ').toUpperCase()}</span>
                                        </div>
                                    </div>
                                </div>
                                <button onClick={onClose} className="p-1 hover:bg-white/10 rounded-lg text-slate-400 transition-colors">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        <div className="p-4 space-y-1">
                            {editing ? (
                                <div className="p-3 bg-white/5 rounded-xl border border-white/10 mb-2">
                                    <p className="text-xs font-medium text-slate-400 mb-2">Edit display name</p>
                                    <input
                                        type="text"
                                        value={name}
                                        onChange={e => setName(e.target.value)}
                                        className="input-field mb-3 py-2 text-sm"
                                        placeholder="Full Name"
                                    />
                                    <div className="flex gap-2">
                                        <button onClick={() => setEditing(false)} className="flex-1 py-1.5 rounded-lg text-xs font-medium text-slate-400 hover:bg-white/10 transition-colors">
                                            Cancel
                                        </button>
                                        <button onClick={handleSaveProfile} disabled={loading} className="flex-1 py-1.5 rounded-lg text-xs font-medium bg-indigo-600 text-white hover:bg-indigo-500 transition-colors flex items-center justify-center gap-1">
                                            {loading ? <div className="w-3 h-3 border-2 border-white/30 border-t-white rounded-full animate-spin" /> :
                                                success ? <CheckCircle2 className="w-3 h-3 text-emerald-300" /> : 'Save'}
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <button onClick={() => setEditing(true)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 text-slate-300 hover:text-white transition-colors group">
                                    <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center group-hover:bg-indigo-500/20 group-hover:text-indigo-400 transition-colors">
                                        <User className="w-4 h-4" />
                                    </div>
                                    <div className="text-left flex-1">
                                        <p className="text-sm font-medium">Edit Profile</p>
                                        <p className="text-xs text-slate-500">Update your display name</p>
                                    </div>
                                </button>
                            )}

                            <button onClick={() => { onClose(); navigate('/settings'); }} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-white/5 text-slate-300 hover:text-white transition-colors group">
                                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center group-hover:bg-amber-500/20 group-hover:text-amber-400 transition-colors">
                                    <Settings className="w-4 h-4" />
                                </div>
                                <div className="text-left flex-1">
                                    <p className="text-sm font-medium">Password Settings</p>
                                    <p className="text-xs text-slate-500">Change your password</p>
                                </div>
                            </button>

                            <hr className="border-white/5 my-2" />

                            <button onClick={handleLogout} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl hover:bg-red-500/10 text-slate-300 hover:text-red-400 transition-colors group">
                                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center group-hover:bg-red-500/20 transition-colors">
                                    <LogOut className="w-4 h-4" />
                                </div>
                                <div className="text-left flex-1">
                                    <p className="text-sm font-medium">Log Out</p>
                                </div>
                            </button>
                        </div>
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
