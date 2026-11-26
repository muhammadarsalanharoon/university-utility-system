import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    Users, Activity, Package, BookOpen, TrendingUp, TrendingDown,
    ArrowUpRight, AlertCircle, CheckCircle2, Clock, BarChart3,
    GraduationCap, Settings
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { userService, attendanceService, equipmentService, resourceService } from '../../services';
import Layout from '../../components/Layout';
import {
    AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
    ResponsiveContainer, PieChart, Pie, Cell, Legend
} from 'recharts';

const attendanceData = [
    { day: 'Mon', attendance: 82, sessions: 12 },
    { day: 'Tue', attendance: 76, sessions: 10 },
    { day: 'Wed', attendance: 91, sessions: 15 },
    { day: 'Thu', attendance: 88, sessions: 11 },
    { day: 'Fri', attendance: 73, sessions: 9 },
    { day: 'Sat', attendance: 65, sessions: 6 },
];

const deptData = [
    { name: 'CS', students: 420, color: '#6366f1' },
    { name: 'EE', students: 310, color: '#8b5cf6' },
    { name: 'ME', students: 280, color: '#a78bfa' },
    { name: 'CE', students: 224, color: '#c4b5fd' },
];

const kpis = [
    { label: 'Total Students', value: '1,234', change: '+12%', up: true, icon: GraduationCap, color: 'from-indigo-600 to-blue-600', glow: 'rgba(99,102,241,0.3)' },
    { label: 'Active Sessions', value: '45', change: '+5', up: true, icon: Activity, color: 'from-emerald-600 to-teal-600', glow: 'rgba(52,211,153,0.3)' },
    { label: 'Equipment Items', value: '89', change: '-2', up: false, icon: Package, color: 'from-amber-600 to-orange-600', glow: 'rgba(251,191,36,0.3)' },
    { label: 'Library Books', value: '2,567', change: '+34', up: true, icon: BookOpen, color: 'from-purple-600 to-pink-600', glow: 'rgba(168,85,247,0.3)' },
];

const recentActivity = [
    { type: 'session', msg: 'New session created for Data Structures', time: '2 min ago', icon: Activity, color: 'text-indigo-400' },
    { type: 'booking', msg: 'Equipment booking approved – Oscilloscope', time: '15 min ago', icon: CheckCircle2, color: 'text-emerald-400' },
    { type: 'overdue', msg: '3 library books are overdue', time: '1 hr ago', icon: AlertCircle, color: 'text-amber-400' },
    { type: 'user', msg: 'New student registered – Ali Khan', time: '2 hr ago', icon: Users, color: 'text-blue-400' },
    { type: 'session', msg: 'Attendance session expired – OOP Lab', time: '3 hr ago', icon: Clock, color: 'text-slate-400' },
];

const CustomTooltip = ({ active, payload, label }) => {
    if (!active || !payload?.length) return null;
    return (
        <div className="glass-card px-3 py-2 text-xs">
            <p className="text-slate-400 mb-1">{label}</p>
            {payload.map((p, i) => (
                <p key={i} style={{ color: p.color }}>{p.name}: <span className="font-bold">{p.value}</span></p>
            ))}
        </div>
    );
};

export default function AdminDashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const [counts, setCounts] = useState({ students: 0, sessions: 0, equipment: 0, books: 0 });

    useEffect(() => {
        const loadStats = async () => {
            try {
                const [users, sessions, equipment, resources] = await Promise.all([
                    userService.list({ role: 'student', limit: 100 }).catch(() => []),
                    attendanceService.listSessions({ limit: 100 }).catch(() => []),
                    equipmentService.listEquipment({ limit: 100 }).catch(() => []),
                    resourceService.listResources({ limit: 100 }).catch(() => []),
                ]);
                setCounts({
                    students: Array.isArray(users) ? users.length : 0,
                    sessions: Array.isArray(sessions) ? sessions.length : 0,
                    equipment: Array.isArray(equipment) ? equipment.reduce((a, e) => a + (e.quantity || 1), 0) : 0,
                    books: Array.isArray(resources) ? resources.reduce((a, r) => a + (r.quantity || 1), 0) : 0,
                });
            } catch (err) {
                console.error('Admin dashboard stats error:', err);
            }
        };
        loadStats();
    }, []);

    const liveKpis = [
        { ...kpis[0], value: String(counts.students) },
        { ...kpis[1], value: String(counts.sessions) },
        { ...kpis[2], value: String(counts.equipment) },
        { ...kpis[3], value: String(counts.books) },
    ];

    return (
        <Layout>
            {/* Page header */}
            <div className="mb-6">
                <h1 className="page-title">Welcome back, {user?.name?.split(' ')[0] || 'Admin'} 👋</h1>
                <p className="page-subtitle">Here's what's happening across the campus today.</p>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-6">
                {liveKpis.map((kpi, i) => (
                    <motion.div
                        key={kpi.label}
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.08 }}
                        className="glass-card p-5 relative overflow-hidden group cursor-default"
                    >
                        <div className="absolute -right-4 -top-4 w-20 h-20 rounded-full opacity-10 group-hover:opacity-20 transition-opacity"
                            style={{ background: `radial-gradient(circle, ${kpi.glow}, transparent 70%)` }} />
                        <div className="flex items-start justify-between mb-4">
                            <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${kpi.color} flex items-center justify-center shadow-lg`}
                                style={{ boxShadow: `0 4px 12px ${kpi.glow}` }}>
                                <kpi.icon className="w-5 h-5 text-white" />
                            </div>
                            <span className={`flex items-center gap-0.5 text-xs font-semibold ${kpi.up ? 'text-emerald-400' : 'text-red-400'}`}>
                                {kpi.up ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
                                {kpi.change}
                            </span>
                        </div>
                        <p className="text-2xl font-bold text-[var(--text-primary)] mb-0.5">{kpi.value}</p>
                        <p className="text-xs text-slate-400">{kpi.label}</p>
                    </motion.div>
                ))}
            </div>

            {/* Charts Row */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 mb-6">
                {/* Attendance Area Chart */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }} className="glass-card p-5 xl:col-span-2">
                    <div className="section-header">
                        <p className="section-title">Weekly Attendance Rate</p>
                        <span className="badge badge-success">This Week</span>
                    </div>
                    <ResponsiveContainer width="100%" height={200}>
                        <AreaChart data={attendanceData}>
                            <defs>
                                <linearGradient id="attGrad" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#6366f1" stopOpacity={0.4} />
                                    <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
                            <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <YAxis tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
                            <Tooltip content={<CustomTooltip />} />
                            <Area type="monotone" dataKey="attendance" name="Attendance %" stroke="#6366f1" strokeWidth={2} fill="url(#attGrad)" />
                        </AreaChart>
                    </ResponsiveContainer>
                </motion.div>

                {/* Department Pie */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }} className="glass-card p-5">
                    <p className="section-title mb-4">Students by Dept</p>
                    <ResponsiveContainer width="100%" height={200}>
                        <PieChart>
                            <Pie data={deptData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="students">
                                {deptData.map((d, i) => <Cell key={i} fill={d.color} />)}
                            </Pie>
                            <Tooltip content={<CustomTooltip />} />
                        </PieChart>
                    </ResponsiveContainer>
                    <div className="space-y-1 mt-2">
                        {deptData.map(d => (
                            <div key={d.name} className="flex items-center justify-between text-xs">
                                <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full" style={{ background: d.color }} /><span className="text-slate-400">{d.name}</span></div>
                                <span className="text-slate-300 font-medium">{d.students}</span>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </div>

            {/* Bottom Row */}
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
                {/* Recent Activity */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55 }} className="glass-card p-5 xl:col-span-2">
                    <p className="section-title mb-4">Recent Activity</p>
                    <div className="space-y-3">
                        {recentActivity.map((act, i) => (
                            <div key={i} className="flex items-start gap-3 py-2 border-b border-white/5 last:border-0">
                                <div className={`w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0 ${act.color}`}>
                                    <act.icon className="w-4 h-4" />
                                </div>
                                <div className="flex-1 min-w-0">
                                    <p className="text-sm text-slate-300">{act.msg}</p>
                                    <p className="text-xs text-slate-600 mt-0.5">{act.time}</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </motion.div>

                {/* Quick Actions */}
                <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="glass-card p-5">
                    <p className="section-title mb-4">Quick Actions</p>
                    <div className="space-y-2">
                        {[
                            { label: 'View All Sessions', path: '/sessions', color: 'bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20' },
                            { label: 'Attendance Reports', path: '/attendance/reports', color: 'bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20' },
                            { label: 'Equipment Bookings', path: '/equipment/bookings', color: 'bg-amber-500/10 text-amber-400 hover:bg-amber-500/20' },
                            { label: 'Library Catalog', path: '/library', color: 'bg-purple-500/10 text-purple-400 hover:bg-purple-500/20' },
                        ].map(a => (
                            <button key={a.path} onClick={() => navigate(a.path)}
                                className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-sm font-medium transition-all duration-200 ${a.color}`}>
                                {a.label}
                                <ArrowUpRight className="w-4 h-4" />
                            </button>
                        ))}
                    </div>
                </motion.div>
            </div>
        </Layout>
    );
}
