import React, { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../context/AuthContext';
import {
    LayoutDashboard, QrCode, Users, BookOpen, Calendar,
    Package, ClipboardList, BarChart3, Library, BookMarked,
    Settings, LogOut, ChevronRight, Zap,
    GraduationCap, FlaskConical, ChevronLeft, ShieldCheck, Shield,
    X
} from 'lucide-react';

const navConfig = {
    super_admin: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        { label: 'Academic', icon: GraduationCap, path: '/academic' },
        { label: 'User Management', icon: Users, path: '/admin/users' },
        { label: 'Credentials', icon: ShieldCheck, path: '/admin/credentials' },
        { label: 'Audit Logs', icon: Shield, path: '/admin/audit-logs' },
        {
            label: 'Attendance',
            icon: ClipboardList,
            children: [
                { label: 'Sessions', icon: Calendar, path: '/sessions' },
                { label: 'Reports', icon: BarChart3, path: '/attendance/reports' },
            ]
        },
        {
            label: 'Equipment',
            icon: Package,
            children: [
                { label: 'Catalog', icon: FlaskConical, path: '/equipment' },
                { label: 'Bookings', icon: BookMarked, path: '/equipment/bookings' },
            ]
        },
        {
            label: 'Library',
            icon: Library,
            children: [
                { label: 'Catalog', icon: BookOpen, path: '/library' },
            ]
        },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
    hod: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        { label: 'Credentials', icon: ShieldCheck, path: '/admin/credentials' },
        { label: 'Audit Logs', icon: Shield, path: '/admin/audit-logs' },
        { label: 'Attendance Reports', icon: BarChart3, path: '/attendance/reports' },
        {
            label: 'Equipment',
            icon: Package,
            children: [
                { label: 'Catalog', icon: FlaskConical, path: '/equipment' },
                { label: 'Bookings', icon: BookMarked, path: '/equipment/bookings' },
            ]
        },
        { label: 'Library', icon: Library, path: '/library' },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
    lecturer: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        {
            label: 'Attendance',
            icon: ClipboardList,
            children: [
                { label: 'Sessions', icon: Calendar, path: '/sessions' },
                { label: 'Reports', icon: BarChart3, path: '/attendance/reports' },
            ]
        },
        { label: 'Equipment', icon: Package, path: '/equipment' },
        { label: 'Library', icon: Library, path: '/library' },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
    lab_technician: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        { label: 'Equipment Catalog', icon: FlaskConical, path: '/equipment' },
        { label: 'Booking Requests', icon: BookMarked, path: '/equipment/bookings' },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
    librarian: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        { label: 'Library Catalog', icon: BookOpen, path: '/library' },
        { label: 'Loans & Overdue', icon: ClipboardList, path: '/library/loans' },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
    student: [
        { label: 'Dashboard', icon: LayoutDashboard, path: '/' },
        {
            label: 'Attendance',
            icon: ClipboardList,
            children: [
                { label: 'Scan QR', icon: QrCode, path: '/attendance/scan' },
                { label: 'Enroll Face', icon: Users, path: '/attendance/enroll-face' },
                { label: 'My Attendance', icon: BarChart3, path: '/attendance/reports' },
                { label: 'My Timetable', icon: Calendar, path: '/timetable' },
            ]
        },
        {
            label: 'Equipment',
            icon: Package,
            children: [
                { label: 'Browse', icon: FlaskConical, path: '/equipment' },
                { label: 'My Bookings', icon: BookMarked, path: '/equipment/bookings' },
            ]
        },
        {
            label: 'Library',
            icon: Library,
            children: [
                { label: 'Catalog', icon: BookOpen, path: '/library' },
                { label: 'My Borrowings', icon: GraduationCap, path: '/library/my-borrowings' },
            ]
        },
        { label: 'Settings', icon: Settings, path: '/settings' },
    ],
};

function NavItem({ item, collapsed, onItemClick }) {
    const [open, setOpen] = useState(false);
    const location = useLocation();

    if (item.children) {
        const isChildActive = item.children.some(c => c.path === location.pathname);

        return (
            <div>
                <button
                    onClick={() => setOpen(o => !o)}
                    className={`sidebar-item w-full min-h-[44px] ${isChildActive ? 'active' : ''}`}
                >
                    <item.icon className="sidebar-icon w-5 h-5 shrink-0" />
                    {!collapsed && (
                        <>
                            <span className="flex-1 text-left">{item.label}</span>
                            <motion.div animate={{ rotate: open ? 90 : 0 }} transition={{ duration: 0.2 }}>
                                <ChevronRight className="w-4 h-4 opacity-50" />
                            </motion.div>
                        </>
                    )}
                </button>
                <AnimatePresence>
                    {open && !collapsed && (
                        <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: 'auto', opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            transition={{ duration: 0.2 }}
                            className="overflow-hidden ml-4 mt-1 space-y-1 border-l border-white/10 pl-3"
                        >
                            {item.children.map(child => (
                                <NavLink
                                    key={child.path}
                                    to={child.path}
                                    onClick={onItemClick}
                                >
                                    {({ isActive }) => (
                                        <div className={`sidebar-item min-h-[44px] ${isActive ? 'active' : ''}`}>
                                            <child.icon className="sidebar-icon w-4 h-4 shrink-0" />
                                            <span>{child.label}</span>
                                        </div>
                                    )}
                                </NavLink>
                            ))}
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>
        );
    }

    return (
        <NavLink to={item.path} end onClick={onItemClick}>
            {({ isActive }) => (
                <div
                    className={`sidebar-item min-h-[44px] ${isActive ? 'active' : ''}`}
                    title={collapsed ? item.label : ''}
                >
                    <item.icon className="sidebar-icon w-5 h-5 shrink-0" />
                    {!collapsed && <span>{item.label}</span>}
                </div>
            )}
        </NavLink>
    );
}

export default function Sidebar({ collapsed, setCollapsed, mobileOpen, setMobileOpen, isDesktop }) {
    const { user, logout } = useAuth();
    const role = user?.role || 'student';
    const navItems = navConfig[role] || navConfig.student;

    const roleLabels = {
        super_admin: 'Super Admin',
        hod: 'Head of Dept',
        lecturer: 'Lecturer',
        student: 'Student',
        lab_technician: 'Lab Tech',
        librarian: 'Librarian',
    };

    const handleItemClick = () => {
        if (!isDesktop) {
            setMobileOpen(false);
        }
    };

    return (
        <>
            {/* Mobile Drawer Overlay */}
            <AnimatePresence>
                {!isDesktop && mobileOpen && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        transition={{ duration: 0.2 }}
                        onClick={() => setMobileOpen(false)}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden"
                        aria-hidden="true"
                    />
                )}
            </AnimatePresence>

            {/* Sidebar / Drawer Container */}
            <aside
                className={`fixed left-0 top-0 h-screen z-50 flex flex-col transition-all duration-300 ease-in-out shadow-2xl lg:shadow-none ${
                    isDesktop
                        ? 'translate-x-0'
                        : mobileOpen
                        ? 'translate-x-0'
                        : '-translate-x-full'
                }`}
                style={{
                    width: isDesktop ? (collapsed ? 72 : 260) : 280,
                    background: 'var(--sidebar-bg)',
                    borderRight: '1px solid var(--sidebar-border)',
                }}
            >
                {/* Header Logo + Mobile Close Button */}
                <div className="flex items-center justify-between px-4 py-4 sm:py-5 border-b border-white/5 shrink-0">
                    <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shrink-0 shadow-lg shadow-indigo-500/30">
                            <Zap className="w-5 h-5 text-white" />
                        </div>
                        {(!collapsed || !isDesktop) && (
                            <div>
                                <p className="text-sm font-bold text-white leading-tight">UoSwabi</p>
                                <p className="text-xs text-slate-400">Utility System</p>
                            </div>
                        )}
                    </div>

                    {/* Mobile Close Button */}
                    {!isDesktop && (
                        <button
                            onClick={() => setMobileOpen(false)}
                            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center transition-colors"
                            aria-label="Close menu drawer"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    )}
                </div>

                {/* Navigation Items */}
                <nav className="flex-1 overflow-y-auto no-scrollbar px-3 py-4 space-y-1">
                    {navItems.map((item, i) => (
                        <NavItem
                            key={i}
                            item={item}
                            collapsed={isDesktop && collapsed}
                            onItemClick={handleItemClick}
                        />
                    ))}
                </nav>

                {/* User Info & Logout */}
                <div className="border-t border-white/5 p-3 shrink-0">
                    <div
                        className={`flex items-center gap-3 p-2 rounded-xl hover:bg-white/5 transition-all cursor-default ${
                            isDesktop && collapsed ? 'justify-center' : ''
                        }`}
                    >
                        <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center text-white font-bold text-sm shrink-0">
                            {user?.name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        {(!collapsed || !isDesktop) && (
                            <div className="flex-1 min-w-0">
                                <p className="text-sm font-medium text-slate-200 truncate">{user?.name || 'User'}</p>
                                <p className="text-xs text-slate-400 truncate">{roleLabels[role] || role}</p>
                            </div>
                        )}
                    </div>
                    <button
                        onClick={logout}
                        className={`sidebar-item w-full mt-1 min-h-[44px] text-red-400 hover:text-red-300 hover:bg-red-500/10 ${
                            isDesktop && collapsed ? 'justify-center' : ''
                        }`}
                        title={isDesktop && collapsed ? 'Logout' : ''}
                    >
                        <LogOut className="w-4 h-4 shrink-0" />
                        {(!collapsed || !isDesktop) && <span>Logout</span>}
                    </button>
                </div>

                {/* Desktop Collapse Toggle */}
                {isDesktop && (
                    <button
                        onClick={() => setCollapsed(c => !c)}
                        className="hidden lg:flex absolute top-6 -right-3 w-6 h-6 rounded-full bg-slate-800 border border-white/10 items-center justify-center text-slate-400 hover:text-white hover:bg-slate-700 transition-all z-50 shadow-md"
                        aria-label="Toggle sidebar width"
                    >
                        <motion.div animate={{ rotate: collapsed ? 180 : 0 }} transition={{ duration: 0.3 }}>
                            <ChevronLeft className="w-3 h-3" />
                        </motion.div>
                    </button>
                )}
            </aside>
        </>
    );
}
