import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Bell, X, Info, CheckCircle2, AlertCircle, AlertTriangle,
    Clock, BookOpen, Calendar, CheckCheck, Check
} from 'lucide-react';

function formatTimeAgo(dateString) {
    if (!dateString) return '';
    try {
        const date = new Date(dateString);
        if (isNaN(date.getTime())) return '';
        const now = new Date();
        const diffSec = Math.floor((now.getTime() - date.getTime()) / 1000);
        if (diffSec < 45) return 'Just now';
        const diffMin = Math.floor(diffSec / 60);
        if (diffMin < 60) return `${diffMin}m ago`;
        const diffHr = Math.floor(diffMin / 60);
        if (diffHr < 24) return `${diffHr}h ago`;
        const diffDays = Math.floor(diffHr / 24);
        if (diffDays < 7) return `${diffDays}d ago`;
        return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    } catch {
        return '';
    }
}

function getNotificationIcon(type) {
    switch (type) {
        case 'low_attendance':
            return {
                icon: AlertTriangle,
                style: 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            };
        case 'booking_approved':
            return {
                icon: CheckCircle2,
                style: 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
            };
        case 'booking_rejected':
            return {
                icon: AlertCircle,
                style: 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
            };
        case 'book_due_soon':
            return {
                icon: Clock,
                style: 'bg-amber-500/15 text-amber-400 border border-amber-500/30'
            };
        case 'book_overdue':
            return {
                icon: BookOpen,
                style: 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
            };
        case 'timetable_uploaded':
            return {
                icon: Calendar,
                style: 'bg-cyan-500/15 text-cyan-400 border border-cyan-500/30'
            };
        default:
            return {
                icon: Info,
                style: 'bg-indigo-500/15 text-indigo-400 border border-indigo-500/30'
            };
    }
}

export default function NotificationModal({
    isOpen,
    onClose,
    notifications = [],
    unreadCount = 0,
    onMarkAsRead,
    onMarkAllAsRead,
    loading = false
}) {
    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <div className="fixed inset-0 z-40" onClick={onClose} />

                    {/* Modal Dropdown */}
                    <motion.div
                        initial={{ opacity: 0, y: -15, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -15, scale: 0.96 }}
                        transition={{ duration: 0.18 }}
                        className="fixed right-4 sm:right-6 top-16 z-50 w-96 max-w-[calc(100vw-2rem)] bg-[var(--bg-popover)] border border-[var(--border-card)] shadow-2xl rounded-2xl overflow-hidden flex flex-col max-h-[520px]"
                    >
                        {/* Header */}
                        <div className="p-4 border-b border-[var(--border-card)] bg-black/10 flex items-center justify-between">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-lg bg-indigo-500/15 text-indigo-400 flex items-center justify-center">
                                    <Bell className="w-4 h-4" />
                                </div>
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="font-semibold text-[var(--text-primary)] text-sm">Notifications</h3>
                                        {unreadCount > 0 && (
                                            <span className="px-2 py-0.5 text-[10px] font-bold rounded-full bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                                                {unreadCount} new
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-[11px] text-[var(--text-muted)]">Campus alerts & updates</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1">
                                {unreadCount > 0 && (
                                    <button
                                        onClick={onMarkAllAsRead}
                                        className="text-xs text-indigo-400 hover:text-indigo-300 px-2 py-1 rounded-lg hover:bg-white/5 transition-colors flex items-center gap-1 font-medium"
                                        title="Mark all as read"
                                    >
                                        <CheckCheck className="w-3.5 h-3.5" />
                                        <span className="hidden sm:inline">Mark all read</span>
                                    </button>
                                )}
                                <button
                                    onClick={onClose}
                                    className="p-1 hover:bg-white/10 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* List */}
                        <div className="overflow-y-auto flex-1 divide-y divide-[var(--border-card)]">
                            {loading && notifications.length === 0 ? (
                                <div className="p-8 text-center">
                                    <div className="w-6 h-6 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-2" />
                                    <p className="text-xs text-[var(--text-muted)]">Loading notifications...</p>
                                </div>
                            ) : notifications.length === 0 ? (
                                <div className="p-10 text-center">
                                    <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-3">
                                        <Bell className="w-6 h-6 text-[var(--text-muted)] opacity-60" />
                                    </div>
                                    <p className="text-sm font-medium text-[var(--text-primary)]">All caught up!</p>
                                    <p className="text-xs text-[var(--text-muted)] mt-1">You have no notifications right now.</p>
                                </div>
                            ) : (
                                notifications.map((n) => {
                                    const { icon: IconComponent, style } = getNotificationIcon(n.type);
                                    const isUnread = !n.is_read;

                                    return (
                                        <div
                                            key={n.id}
                                            onClick={() => isUnread && onMarkAsRead && onMarkAsRead(n.id)}
                                            className={`p-3.5 transition-colors cursor-pointer flex gap-3 items-start relative group ${
                                                isUnread
                                                    ? 'bg-indigo-500/[0.07] hover:bg-indigo-500/[0.12]'
                                                    : 'hover:bg-white/5 opacity-75 hover:opacity-100'
                                            }`}
                                        >
                                            {/* Unread indicator bar */}
                                            {isUnread && (
                                                <div className="absolute left-0 top-3 bottom-3 w-1 bg-indigo-500 rounded-r" />
                                            )}

                                            {/* Icon */}
                                            <div className={`mt-0.5 w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${style}`}>
                                                <IconComponent className="w-4 h-4" />
                                            </div>

                                            {/* Content */}
                                            <div className="flex-1 min-w-0 pr-1">
                                                <div className="flex items-center justify-between gap-2 mb-0.5">
                                                    <p className={`text-xs truncate ${isUnread ? 'font-semibold text-[var(--text-primary)]' : 'font-medium text-[var(--text-primary)]'}`}>
                                                        {n.title}
                                                    </p>
                                                    <span className="text-[10px] text-[var(--text-muted)] shrink-0">
                                                        {formatTimeAgo(n.created_at)}
                                                    </span>
                                                </div>
                                                <p className="text-xs text-[var(--text-secondary)] leading-relaxed mb-1 break-words">
                                                    {n.message}
                                                </p>
                                            </div>

                                            {/* Mark Read checkmark button if unread */}
                                            {isUnread && (
                                                <button
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onMarkAsRead && onMarkAsRead(n.id);
                                                    }}
                                                    className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-indigo-400 hover:bg-white/10 rounded transition-all shrink-0 mt-0.5"
                                                    title="Mark as read"
                                                >
                                                    <Check className="w-3.5 h-3.5" />
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Footer */}
                        {notifications.length > 0 && (
                            <div className="p-2.5 border-t border-[var(--border-card)] bg-black/10 flex items-center justify-between px-4">
                                <span className="text-[11px] text-[var(--text-muted)]">
                                    {unreadCount} unread of {notifications.length} total
                                </span>
                                {unreadCount > 0 ? (
                                    <button
                                        onClick={onMarkAllAsRead}
                                        className="text-xs text-indigo-400 font-medium hover:text-indigo-300 transition-colors"
                                    >
                                        Mark all as read
                                    </button>
                                ) : (
                                    <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                                        <CheckCheck className="w-3.5 h-3.5" /> Up to date
                                    </span>
                                )}
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
}
