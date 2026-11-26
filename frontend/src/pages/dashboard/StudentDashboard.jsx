import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    QrCode, Scan, Package, Library, CheckCircle2, Clock,
    AlertCircle, BookOpen, ArrowUpRight, TrendingUp, Calendar
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { attendanceService, resourceService, equipmentService } from '../../services';
import Layout from '../../components/Layout';
import { CardSkeleton, StatSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from 'recharts';

const attendancePie = [
    { name: 'Present', value: 85, color: '#4f46e5' },
    { name: 'Absent', value: 15, color: '#1e1b4b' },
];

const quickActions = [
    { title: 'Scan QR', subtitle: 'Mark attendance', icon: QrCode, path: '/attendance/scan', gradient: 'from-indigo-600 to-blue-600', glow: 'rgba(99,102,241,0.4)' },
    { title: 'Enroll Face', subtitle: 'Face recognition', icon: Scan, path: '/attendance/enroll-face', gradient: 'from-emerald-600 to-teal-600', glow: 'rgba(16,185,129,0.4)' },
    { title: 'My Timetable', subtitle: 'Class schedule', icon: CheckCircle2, path: '/timetable', gradient: 'from-amber-600 to-orange-600', glow: 'rgba(245,158,11,0.4)' },
    { title: 'Book Equipment', subtitle: 'Lab equipment', icon: Package, path: '/equipment', gradient: 'from-cyan-600 to-blue-600', glow: 'rgba(6,182,212,0.4)' },
    { title: 'Library', subtitle: 'Browse books', icon: Library, path: '/library', gradient: 'from-purple-600 to-pink-600', glow: 'rgba(168,85,247,0.4)' },
];

const recentActivity = [
    { msg: 'Attendance marked – Data Structures', time: '2 hr ago', icon: CheckCircle2, type: 'success' },
    { msg: 'Equipment booked – Oscilloscope (Approved)', time: 'Yesterday', icon: Package, type: 'info' },
    { msg: 'Book borrowed – Clean Code', time: '3 days ago', icon: BookOpen, type: 'warning' },
    { msg: 'QR scan failed – Session expired', time: '4 days ago', icon: AlertCircle, type: 'danger' },
];

const typeStyles = { success: 'text-emerald-400', info: 'text-blue-400', warning: 'text-amber-400', danger: 'text-red-400' };

const upcomingSessions = [
    { subject: 'Data Structures', time: '08:00 AM', room: 'Lab 3' },
    { subject: 'OOP Lab', time: '10:00 AM', room: 'CS Lab 1' },
    { subject: 'Database Systems', time: '01:00 PM', room: 'Room 205' },
];

export default function StudentDashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [data, setData] = React.useState({
        attendance: { percentage: 0, present: 0, total: 0 },
        sessions: [],
        books: [],
        bookings: [],
        recent: []
    });
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchDashboardData = async () => {
            if (!user?.id) return;
            try {
                const [attSummary, sessions, loans, bookings] = await Promise.all([
                    attendanceService.getStudentAttendanceSummary(user.id),
                    attendanceService.listSessions(),
                    resourceService.getStudentLoans(user.id),
                    equipmentService.listBookings()
                ]);

                // Filter sessions for today
                const today = new Date().toISOString().split('T')[0];
                const todaySess = sessions.filter(s => s.date.split('T')[0] === today);

                // Format activity (simple merge of recent items)
                const recent = [
                    ...loans.slice(0, 2).map(l => ({ msg: `Borrowed ${l.resource?.name || 'Book'}`, time: 'Recent', icon: BookOpen, type: 'info' })),
                    ...bookings.slice(0, 2).map(b => ({ msg: `Equipment ${b.status}`, time: 'Recent', icon: Package, type: b.status === 'approved' ? 'success' : 'warning' }))
                ];

                setData({
                    attendance: { 
                        percentage: attSummary.percentage, 
                        present: attSummary.attended, 
                        total: attSummary.total_sessions 
                    },
                    sessions: todaySess,
                    books: loans.filter(l => !l.returned_at).map(l => l.resource?.name || 'Book'),
                    bookings: bookings.filter(b => b.status === 'pending' || b.status === 'approved'),
                    recent: recent
                });
            } catch (error) {
                console.error("Student dashboard fetch error:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchDashboardData();
    }, [user?.id]);

    const attendanceData = [
        { name: 'Present', value: data.attendance.percentage, color: '#4f46e5' },
        { name: 'Absent', value: 100 - data.attendance.percentage, color: 'rgba(255,255,255,0.05)' },
    ];

    if (loading) return (
        <Layout>
            <div className="space-y-6">
                <div className="h-10 w-48 bg-slate-800/40 rounded-lg animate-pulse" />
                <StatSkeleton count={5} />
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <CardSkeleton count={3} />
                </div>
            </div>
        </Layout>
    );

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Hey, {user?.name?.split(' ')[0] || 'Student'} 👋</h1>
                <p className="page-subtitle">{new Date().toLocaleDateString('en-PK', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
            </div>

            {/* Quick actions */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
                {quickActions.map((a, i) => (
                    <motion.button
                        key={a.path}
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ delay: i * 0.07 }}
                        whileHover={{ scale: 1.03, y: -2 }}
                        whileTap={{ scale: 0.98 }}
                        onClick={() => navigate(a.path)}
                        className="glass-card p-4 sm:p-5 text-left group relative overflow-hidden min-h-[90px] flex flex-col justify-between"
                    >
                        <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-gradient-to-br ${a.gradient} flex items-center justify-center mb-2 sm:mb-3 shadow-lg transition-all group-hover:scale-110`}
                            style={{ boxShadow: `0 4px 16px ${a.glow}` }}>
                            <a.icon className="w-5 h-5 text-white" />
                        </div>
                        <div>
                            <p className="text-sm font-semibold text-[var(--text-primary)] leading-tight">{a.title}</p>
                            <p className="text-xs text-slate-500 mt-0.5 leading-tight">{a.subtitle}</p>
                        </div>
                    </motion.button>
                ))}
            </div>

            {/* Stats row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
                {/* Attendance donut */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="glass-card p-5">
                    <p className="section-title mb-4">Attendance</p>
                    <div className="flex items-center gap-4">
                        <div className="relative w-24 h-24 shrink-0">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie data={attendanceData} cx="50%" cy="50%" innerRadius={28} outerRadius={44} startAngle={90} endAngle={-270} dataKey="value" strokeWidth={0}>
                                        {attendanceData.map((e, i) => <Cell key={i} fill={e.color} />)}
                                    </Pie>
                                </PieChart>
                            </ResponsiveContainer>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <span className="text-lg font-bold text-[var(--text-primary)]">{data.attendance.percentage}%</span>
                            </div>
                        </div>
                        <div>
                            <p className="text-2xl font-bold text-[var(--text-primary)]">{data.attendance.percentage}%</p>
                            <p className="text-xs text-slate-400 mb-2">{data.attendance.present} / {data.attendance.total} sessions</p>
                            <span className={`badge ${data.attendance.percentage >= 75 ? 'badge-success' : 'badge-danger'} text-xs`}>
                                {data.attendance.percentage >= 75 ? 'Good standing' : 'Low attendance'}
                            </span>
                        </div>
                    </div>
                </motion.div>

                {/* Borrowed books */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="glass-card p-5">
                    <p className="section-title mb-4">Library</p>
                    <p className="text-3xl font-bold text-[var(--text-primary)] mb-1">{data.books.length}</p>
                    <p className="text-xs text-slate-400 mb-3">Active borrowings</p>
                    <div className="space-y-1.5 min-h-[60px]">
                        {data.books.length > 0 ? data.books.slice(0, 3).map(b => (
                            <div key={b} className="flex items-center gap-2 text-xs text-slate-400">
                                <div className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                                <span className="truncate">{b}</span>
                            </div>
                        )) : (
                            <p className="text-xs text-slate-500 py-3">No active borrowings</p>
                        )}
                    </div>
                </motion.div>

                {/* Active bookings */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="glass-card p-5 sm:col-span-2 lg:col-span-1">
                    <p className="section-title mb-4">Equipment Bookings</p>
                    <p className="text-3xl font-bold text-[var(--text-primary)] mb-1">{data.bookings.length}</p>
                    <p className="text-xs text-slate-400 mb-3">Active reservations</p>
                    <div className="space-y-2 min-h-[60px]">
                        {data.bookings.length > 0 ? data.bookings.slice(0, 2).map(b => (
                            <div key={b.id} className="flex items-center justify-between bg-white/5 rounded-lg px-3 py-2 text-xs truncate">
                                <span className="text-slate-400 truncate mr-2">{b.equipment?.name || 'Equipment'}</span>
                                <span className={`badge ${b.status === 'approved' ? 'badge-success' : 'badge-warning'} text-[10px] shrink-0`}>{b.status}</span>
                            </div>
                        )) : (
                            <p className="text-xs text-slate-500 py-3">No active bookings</p>
                        )}
                    </div>
                </motion.div>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {/* Upcoming sessions */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="glass-card p-5 text-xs">
                    <p className="section-title mb-4">Today's Schedule</p>
                    <div className="space-y-3 min-h-[120px]">
                        {data.sessions.length > 0 ? data.sessions.map((s, i) => (
                            <div key={s.id} className="flex items-center gap-3 p-3 rounded-xl bg-white/5 border border-white/5">
                                <div className="w-1 h-10 rounded-full bg-gradient-to-b from-indigo-500 to-purple-600" />
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{s.subject?.name || 'Subject'}</p>
                                    <p className="text-xs text-slate-500 truncate">{s.room || 'TBD'}</p>
                                </div>
                                <div className="text-right shrink-0">
                                    <p className="text-sm font-medium text-indigo-400">{new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                </div>
                            </div>
                        )) : (
                            <EmptyState
                                icon={Calendar}
                                title="No classes today"
                                description="You have no lectures or lab sessions scheduled for today."
                            />
                        )}
                    </div>
                </motion.div>

                {/* Recent activity */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }} className="glass-card p-5">
                    <p className="section-title mb-4">Recent Activity</p>
                    <div className="space-y-3 min-h-[120px]">
                        {data.recent.length > 0 ? data.recent.map((a, i) => (
                            <div key={i} className="flex items-start gap-3 py-2 border-b border-white/5 last:border-0 text-xs">
                                <a.icon className={`w-4 h-4 mt-0.5 shrink-0 ${typeStyles[a.type]}`} />
                                <div>
                                    <p className="text-sm text-[var(--text-primary)]">{a.msg}</p>
                                    <p className="text-xs text-[var(--text-muted)] mt-0.5">{a.time}</p>
                                </div>
                            </div>
                        )) : (
                            <EmptyState
                                icon={Clock}
                                title="No recent activity"
                                description="Your recent library loans and equipment bookings will appear here."
                            />
                        )}
                    </div>
                </motion.div>
            </div>
        </Layout>
    );
}
