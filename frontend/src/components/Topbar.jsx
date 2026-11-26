import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Sun, Moon, Menu } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import ProfileModal from './ProfileModal';
import NotificationModal from './NotificationModal';
import { notificationService } from '../services';
import uosLogo from '../assets/uos_logo.png';

const roleColors = {
    super_admin: 'from-red-500 to-orange-500',
    hod: 'from-purple-500 to-pink-500',
    lecturer: 'from-blue-500 to-cyan-500',
    student: 'from-indigo-500 to-purple-600',
    lab_technician: 'from-emerald-500 to-teal-500',
    librarian: 'from-amber-500 to-orange-500',
};

const roleLabels = {
    super_admin: 'Super Admin',
    hod: 'Head of Department',
    lecturer: 'Lecturer',
    student: 'Student',
    lab_technician: 'Lab Technician',
    librarian: 'Librarian',
};

export default function Topbar({ sidebarCollapsed, sidebarWidth = 0, isDesktop = true, onToggleMobileMenu }) {
    const { user } = useAuth();
    const { isDark, toggleTheme } = useTheme();
    const [profileOpen, setProfileOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);

    const [notifications, setNotifications] = useState([]);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loadingNotifs, setLoadingNotifs] = useState(false);

    // Fetch unread count for badge
    const fetchUnreadCount = useCallback(async () => {
        if (!user) return;
        try {
            const data = await notificationService.getUnreadCount();
            setUnreadCount(data.unread_count || 0);
        } catch (err) {
            console.error('Error fetching unread notification count:', err);
        }
    }, [user]);

    // Fetch notification list
    const fetchNotifications = useCallback(async () => {
        if (!user) return;
        setLoadingNotifs(true);
        try {
            const data = await notificationService.list({ limit: 25 });
            setNotifications(data || []);
        } catch (err) {
            console.error('Error fetching notifications:', err);
        } finally {
            setLoadingNotifs(false);
        }
    }, [user]);

    // Poll unread count every 60 seconds
    useEffect(() => {
        if (!user) return;
        fetchUnreadCount();
        const intervalId = setInterval(fetchUnreadCount, 60000); // 60 seconds
        return () => clearInterval(intervalId);
    }, [user, fetchUnreadCount]);

    // When dropdown opens, fetch the notifications list
    const handleToggleNotif = () => {
        const next = !notifOpen;
        setNotifOpen(next);
        if (next) {
            fetchNotifications();
            fetchUnreadCount();
        }
    };

    // Mark single notification as read
    const handleMarkAsRead = async (id) => {
        try {
            await notificationService.markAsRead(id);
            setNotifications(prev =>
                prev.map(n => (n.id === id ? { ...n, is_read: true, read_at: new Date().toISOString() } : n))
            );
            setUnreadCount(prev => Math.max(0, prev - 1));
        } catch (err) {
            console.error('Error marking notification as read:', err);
        }
    };

    // Mark all notifications as read
    const handleMarkAllAsRead = async () => {
        try {
            await notificationService.markAllAsRead();
            setNotifications(prev => prev.map(n => ({ ...n, is_read: true, read_at: new Date().toISOString() })));
            setUnreadCount(0);
        } catch (err) {
            console.error('Error marking all notifications as read:', err);
        }
    };

    const role = user?.role || 'student';
    const gradient = roleColors[role] || 'from-indigo-500 to-purple-600';

    return (
        <header
            className="fixed top-0 right-0 z-30 flex items-center justify-between px-3 sm:px-6 h-16 border-b border-[var(--border-card)]"
            style={{
                left: isDesktop ? sidebarWidth : 0,
                background: 'var(--bg-card)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                transition: 'left 0.3s ease-in-out',
            }}
        >
            {/* Left: Hamburger (mobile) + Logo & breadcrumb */}
            <div className="flex items-center gap-2 sm:gap-3">
                {/* Mobile hamburger drawer toggle */}
                <button
                    onClick={onToggleMobileMenu}
                    className="lg:hidden p-2.5 rounded-xl text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-white/5 active:bg-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
                    aria-label="Toggle navigation menu"
                >
                    <Menu className="w-5 h-5" />
                </button>

                <img src={uosLogo} alt="UoS" className="h-7 sm:h-8 w-auto shrink-0" />
                <div className="text-xs sm:text-sm text-[var(--text-secondary)] truncate">
                    <span className="hidden sm:inline text-[var(--text-muted)]">University of Swabi</span>
                    <span className="hidden sm:inline mx-2 opacity-20">/</span>
                    <span className="text-[var(--text-primary)] font-medium">Utility Portal</span>
                </div>
            </div>

            {/* Right: Actions */}
            <div className="flex items-center gap-1.5 sm:gap-3">
                {/* Theme Toggle */}
                <button
                    onClick={toggleTheme}
                    className="btn-icon min-w-[44px] min-h-[44px] text-[var(--text-secondary)] hover:text-indigo-400"
                    title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                    aria-label="Toggle Theme"
                >
                    {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </button>

                {/* Notification Bell */}
                <button
                    onClick={handleToggleNotif}
                    className={`btn-icon min-w-[44px] min-h-[44px] relative transition-colors ${
                        notifOpen ? 'bg-indigo-500/10 text-indigo-400' : 'text-[var(--text-secondary)] hover:text-indigo-400'
                    }`}
                    title="Notifications"
                    aria-label="View notifications"
                >
                    <Bell className="w-4 h-4" />
                    {unreadCount > 0 && (
                        <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-[var(--bg-card)] shadow-sm animate-pulse">
                            {unreadCount > 99 ? '99+' : unreadCount}
                        </span>
                    )}
                </button>

                {/* User avatar */}
                <button
                    onClick={() => setProfileOpen(true)}
                    className="flex items-center gap-2 pl-2 sm:pl-3 border-l border-[var(--border-card)] text-left hover:bg-[var(--bg-card-hover)] rounded-xl transition-colors p-1 min-h-[44px]"
                    aria-label="User Profile"
                >
                    <div className={`w-8 h-8 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center text-white font-bold text-sm shadow-md shrink-0`}>
                        {user?.name?.[0]?.toUpperCase() || 'U'}
                    </div>
                    <div className="hidden md:block min-w-0 max-w-[120px]">
                        <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] leading-tight truncate">{user?.name || 'User'}</p>
                        <p className="text-[11px] text-[var(--text-muted)] truncate">{roleLabels[role] || role}</p>
                    </div>
                </button>
            </div>

            <ProfileModal isOpen={profileOpen} onClose={() => setProfileOpen(false)} />
            <NotificationModal
                isOpen={notifOpen}
                onClose={() => setNotifOpen(false)}
                notifications={notifications}
                unreadCount={unreadCount}
                onMarkAsRead={handleMarkAsRead}
                onMarkAllAsRead={handleMarkAllAsRead}
                loading={loadingNotifs}
            />
        </header>
    );
}
