import React from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Plus, BarChart3, Clock, Users, Calendar, CheckCircle2,
    AlertCircle, ArrowUpRight, BookOpen
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { attendanceService } from '../../services';
import Layout from '../../components/Layout';
import { StatSkeleton, CardSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';

const weeklyData = [
    { subject: 'DS', present: 28, absent: 5 },
    { subject: 'OOP', present: 32, absent: 2 },
    { subject: 'DBMS', present: 25, absent: 8 },
    { subject: 'SE', present: 30, absent: 4 },
    { subject: 'AI', present: 22, absent: 11 },
];

const todaySessions = [
    { subject: 'Data Structures', room: 'Lab 3', time: '08:00 – 09:30', students: 33, status: 'ongoing' },
    { subject: 'OOP Lab', room: 'CS Lab 1', time: '10:00 – 11:30', students: 34, status: 'upcoming' },
    { subject: 'Database Systems', room: 'Room 205', time: '13:00 – 14:30', students: 33, status: 'upcoming' },
];

const statusStyle = {
    ongoing: 'badge-success',
    upcoming: 'badge-info',
    ended: 'badge-gray',
};

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="glass-card px-3 py-2 text-xs">
            <p className="text-slate-400 mb-1">{label}</p>
            {payload.map((p, i) => <p key={i} style={{ color: p.color }}>{p.name}: <b>{p.value}</b></p>)}
        </div>
    );
};

export default function LecturerDashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [sessions, setSessions] = React.useState([]);
    const [stats, setStats] = React.useState({ sessionsToday: 0, totalStudents: 0, avgAttendance: '0%', pendingReports: 0 });
    const [loading, setLoading] = React.useState(true);

    React.useEffect(() => {
        const fetchData = async () => {
            try {
                // Get sessions
                const sessionData = await attendanceService.listSessions();
                
                // Filter for today
                const today = new Date().toISOString().split('T')[0];
                const todaySess = sessionData.filter(s => s.date.split('T')[0] === today);
                setSessions(todaySess);

                // Get attendance reports for summary stats
                const reportData = await attendanceService.getAttendanceReports();
                const totalStudents = reportData?.summary?.total_students ?? (Array.isArray(reportData) ? reportData.length : 0);
                const avgPct = reportData?.summary?.avg_attendance ?? (
                    Array.isArray(reportData) && totalStudents > 0
                        ? (reportData.reduce((acc, s) => acc + (s.pct || s.percentage || 0), 0) / totalStudents).toFixed(0)
                        : 0
                );

                setStats({
                    sessionsToday: todaySess.length,
                    totalStudents,
                    avgAttendance: `${Math.round(avgPct)}%`,
                    pendingReports: reportData?.summary?.low_attendance_count ?? 0
                });
            } catch (error) {
                console.error("Dashboard fetch error:", error);
            } finally {
                setLoading(false);
            }
        };
        fetchData();
    }, []);

    const getStatus = (start, end) => {
        const now = new Date();
        const s = new Date(start);
        const e = new Date(end);
        if (now < s) return 'upcoming';
        if (now > e) return 'ended';
        return 'ongoing';
    };

    if (loading) return (
        <Layout>
            <div className="space-y-6">
                <div className="h-10 w-48 bg-slate-800/40 rounded-lg animate-pulse" />
                <StatSkeleton count={4} />
                <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                    <div className="xl:col-span-3">
                        <CardSkeleton count={2} />
                    </div>
                    <div className="xl:col-span-2">
                        <CardSkeleton count={2} />
                    </div>
                </div>
            </div>
        </Layout>
    );

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Good morning, {user?.name || 'Lecturer'} 👋</h1>
                <p className="page-subtitle">You have {stats.sessionsToday} sessions scheduled today.</p>
            </div>

            {/* Quick stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                    { label: "Today's Sessions", value: stats.sessionsToday, icon: Calendar, color: 'from-indigo-600 to-blue-600' },
                    { label: 'Total Students', value: stats.totalStudents, icon: Users, color: 'from-emerald-600 to-teal-600' },
                    { label: 'Avg Attendance', value: stats.avgAttendance, icon: BarChart3, color: 'from-purple-600 to-pink-600' },
                    { label: 'Pending Reports', value: stats.pendingReports, icon: AlertCircle, color: 'from-amber-600 to-orange-600' },
                ].map((s, i) => (
                    <motion.div key={s.label} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="glass-card p-5">
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${s.color} flex items-center justify-center mb-3`}>
                            <s.icon className="w-5 h-5 text-white" />
                        </div>
                        <p className="text-2xl font-bold text-[var(--text-primary)]">{s.value}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{s.label}</p>
                    </motion.div>
                ))}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-5 gap-4">
                {/* Today's sessions */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }} className="glass-card p-5 xl:col-span-3">
                    <div className="section-header flex flex-wrap gap-2 items-center justify-between">
                        <p className="section-title">Today's Sessions</p>
                        <button onClick={() => navigate('/sessions')} className="btn-primary text-xs px-3 py-2 min-h-[44px] flex items-center gap-1.5">
                            <Plus className="w-4 h-4" /> New Session
                        </button>
                    </div>
                    <div className="space-y-3">
                        {sessions.length > 0 ? sessions.map((s, i) => {
                            const status = getStatus(s.start_time, s.end_time);
                            return (
                                <div key={s.id} className="flex items-center gap-4 p-3 rounded-xl bg-white/5 border border-white/5 hover:bg-white/8 transition-all">
                                    <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-indigo-500/20 to-purple-500/20 border border-indigo-500/20 flex items-center justify-center shrink-0">
                                        <BookOpen className="w-5 h-5 text-indigo-400" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">{s.subject?.name || 'Subject'}</p>
                                        <p className="text-xs text-slate-500 truncate">{s.room || 'TBD'} · {new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(s.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <span className={`badge ${statusStyle[status]} capitalize`}>{status}</span>
                                    </div>
                                </div>
                            );
                        }) : (
                            <EmptyState
                                icon={Calendar}
                                title="No sessions today"
                                description="You have no active teaching sessions scheduled for today."
                                actionLabel="Schedule Session"
                                onAction={() => navigate('/sessions')}
                            />
                        )}
                    </div>
                </motion.div>

                {/* Right column */}
                <div className="xl:col-span-2 space-y-4">
                    {/* Attendance bar chart */}
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }} className="glass-card p-5">
                        <p className="section-title mb-4">Attendance by Subject</p>
                        <ResponsiveContainer width="100%" height={160}>
                            <BarChart data={weeklyData} barSize={10}>
                                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                                <XAxis dataKey="subject" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
                                <Tooltip content={<CustomTooltip />} />
                                <Bar dataKey="present" name="Present" fill="#4f46e5" radius={[4, 4, 0, 0]} />
                                <Bar dataKey="absent" name="Absent" fill="#f43f5e" radius={[4, 4, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </motion.div>

                    {/* Quick links */}
                    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="glass-card p-5">
                        <p className="section-title mb-3">Quick Actions</p>
                        <div className="space-y-2">
                            {[
                                { label: 'Attendance Reports', path: '/attendance/reports', color: 'text-indigo-400' },
                                { label: 'All Sessions', path: '/sessions', color: 'text-emerald-400' },
                                { label: 'Equipment Catalog', path: '/equipment', color: 'text-amber-400' },
                            ].map(a => (
                                <button key={a.path} onClick={() => navigate(a.path)} className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 transition-all text-sm font-medium ${a.color}`}>
                                    {a.label} <ArrowUpRight className="w-4 h-4" />
                                </button>
                            ))}
                        </div>
                    </motion.div>
                </div>
            </div>
        </Layout>
    );
}
