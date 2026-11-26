import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
    FlaskConical, BookMarked, Package, BookOpen, Clock,
    AlertCircle, CheckCircle2, ArrowUpRight, ClipboardList
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { equipmentService, resourceService } from '../../services';
import Layout from '../../components/Layout';
import { StatSkeleton, CardSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';

export default function StaffDashboard() {
    const { user } = useAuth();
    const navigate = useNavigate();
    const isLibrarian = user?.role === 'librarian';
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({ total: 0, available: 0, pendingOrActive: 0, overdueOrRejected: 0 });
    const [items, setItems] = useState([]);

    useEffect(() => {
        const fetchStaffData = async () => {
            setLoading(true);
            try {
                if (isLibrarian) {
                    const [resources, allLoans, overdueLoans] = await Promise.all([
                        resourceService.listResources({ limit: 100 }),
                        resourceService.listAllLoans({ active_only: true, limit: 50 }),
                        resourceService.getOverdueLoans(),
                    ]);
                    const totalCopies = resources.reduce((acc, r) => acc + (r.quantity || 0), 0);
                    const availCopies = resources.reduce((acc, r) => acc + (r.available_qty || 0), 0);
                    setStats({
                        total: totalCopies,
                        available: availCopies,
                        pendingOrActive: allLoans.length,
                        overdueOrRejected: overdueLoans.length,
                    });
                    setItems(overdueLoans.length > 0 ? overdueLoans.slice(0, 6) : allLoans.slice(0, 6));
                } else {
                    const [equipment, bookings] = await Promise.all([
                        equipmentService.listEquipment({ limit: 100 }),
                        equipmentService.listBookings({ limit: 100 }),
                    ]);
                    const totalUnits = equipment.reduce((acc, e) => acc + (e.quantity || 0), 0);
                    const availUnits = equipment.reduce((acc, e) => acc + (e.available_qty || 0), 0);
                    const pending = bookings.filter(b => b.status === 'pending');
                    const approved = bookings.filter(b => b.status === 'approved');
                    setStats({
                        total: totalUnits,
                        available: availUnits,
                        pendingOrActive: pending.length,
                        overdueOrRejected: approved.length,
                    });
                    setItems(pending.length > 0 ? pending.slice(0, 6) : bookings.slice(0, 6));
                }
            } catch (err) {
                console.error('Staff dashboard error:', err);
            } finally {
                setLoading(false);
            }
        };
        fetchStaffData();
    }, [isLibrarian]);

    if (loading) {
        return (
            <Layout>
                <div className="space-y-6">
                    <div className="h-10 w-56 bg-slate-800/40 rounded-lg animate-pulse" />
                    <StatSkeleton count={4} />
                    <CardSkeleton count={2} />
                </div>
            </Layout>
        );
    }

    const cards = isLibrarian
        ? [
            { label: 'Total Book Copies', value: stats.total, icon: BookOpen, color: 'from-indigo-600 to-blue-600' },
            { label: 'Available on Shelf', value: stats.available, icon: CheckCircle2, color: 'from-emerald-600 to-teal-600' },
            { label: 'Active Loans', value: stats.pendingOrActive, icon: ClipboardList, color: 'from-amber-600 to-orange-600' },
            { label: 'Overdue Books', value: stats.overdueOrRejected, icon: AlertCircle, color: 'from-rose-600 to-red-600' },
        ]
        : [
            { label: 'Total Equipment Units', value: stats.total, icon: FlaskConical, color: 'from-indigo-600 to-blue-600' },
            { label: 'Available Units', value: stats.available, icon: CheckCircle2, color: 'from-emerald-600 to-teal-600' },
            { label: 'Pending Requests', value: stats.pendingOrActive, icon: Clock, color: 'from-amber-600 to-orange-600' },
            { label: 'Approved Bookings', value: stats.overdueOrRejected, icon: BookMarked, color: 'from-purple-600 to-pink-600' },
        ];

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Welcome, {user?.name || (isLibrarian ? 'Librarian' : 'Lab Technician')} 👋</h1>
                <p className="page-subtitle">
                    {isLibrarian
                        ? 'Manage library inventory, student book loans, and overdue returns.'
                        : 'Manage laboratory equipment inventory and review student booking requests.'}
                </p>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6">
                <button
                    onClick={() => navigate(isLibrarian ? '/library' : '/equipment')}
                    className="glass-card glass-card-hover p-5 flex items-center justify-between text-left"
                >
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center shadow-lg">
                            {isLibrarian ? <BookOpen className="w-6 h-6 text-white" /> : <FlaskConical className="w-6 h-6 text-white" />}
                        </div>
                        <div>
                            <p className="font-semibold text-[var(--text-primary)]">{isLibrarian ? 'Library Catalog' : 'Equipment Catalog'}</p>
                            <p className="text-xs text-[var(--text-secondary)]">
                                {isLibrarian ? 'Browse books, check stock & issue copies' : 'Inspect available lab inventory'}
                            </p>
                        </div>
                    </div>
                    <ArrowUpRight className="w-5 h-5 text-[var(--text-muted)]" />
                </button>

                <button
                    onClick={() => navigate(isLibrarian ? '/library/loans' : '/equipment/bookings')}
                    className="glass-card glass-card-hover p-5 flex items-center justify-between text-left"
                >
                    <div className="flex items-center gap-4">
                        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-500 to-orange-600 flex items-center justify-center shadow-lg">
                            {isLibrarian ? <ClipboardList className="w-6 h-6 text-white" /> : <BookMarked className="w-6 h-6 text-white" />}
                        </div>
                        <div>
                            <p className="font-semibold text-[var(--text-primary)]">{isLibrarian ? 'Loans & Overdue' : 'Booking Requests'}</p>
                            <p className="text-xs text-[var(--text-secondary)]">
                                {isLibrarian ? 'Track active loans, returns & overdue fines' : 'Approve or reject pending equipment bookings'}
                            </p>
                        </div>
                    </div>
                    <ArrowUpRight className="w-5 h-5 text-[var(--text-muted)]" />
                </button>
            </div>

            {/* KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {cards.map((c, i) => (
                    <motion.div
                        key={c.label}
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: i * 0.06 }}
                        className="glass-card p-5"
                    >
                        <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${c.color} flex items-center justify-center mb-3`}>
                            <c.icon className="w-5 h-5 text-white" />
                        </div>
                        <p className="text-2xl font-bold text-[var(--text-primary)]">{c.value}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{c.label}</p>
                    </motion.div>
                ))}
            </div>

            {/* Recent Queue */}
            <div className="glass-card p-5">
                <div className="section-header mb-4">
                    <h2 className="section-title">
                        {isLibrarian ? 'Priority Library Loans' : 'Recent Equipment Bookings'}
                    </h2>
                    <button
                        onClick={() => navigate(isLibrarian ? '/library/loans' : '/equipment/bookings')}
                        className="text-xs text-indigo-400 hover:text-indigo-300 font-medium"
                    >
                        View all →
                    </button>
                </div>

                {items.length === 0 ? (
                    <EmptyState
                        icon={isLibrarian ? BookOpen : Package}
                        title={isLibrarian ? 'No active or overdue loans' : 'No booking requests yet'}
                        description={isLibrarian ? 'All library loans are currently settled.' : 'No equipment reservations have been submitted yet.'}
                    />
                ) : (
                    <div className="space-y-3">
                        {items.map((item) => (
                            <div key={item.id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-[var(--border-card)]">
                                <div className="min-w-0">
                                    <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                                        {isLibrarian ? (item.resource_name || `Resource #${item.resource_id}`) : (item.equipment_name || `Equipment #${item.equipment_id}`)}
                                    </p>
                                    <p className="text-xs text-[var(--text-secondary)] truncate">
                                        {isLibrarian
                                            ? `${item.student_name || `Student #${item.student_id}`} · Due ${new Date(item.due_date).toLocaleDateString()}`
                                            : `${item.user_name || `User #${item.user_id}`} · ${new Date(item.start_time).toLocaleDateString()}`}
                                    </p>
                                </div>
                                <span className={`badge shrink-0 capitalize ${
                                    isLibrarian
                                        ? (new Date(item.due_date) < new Date() ? 'badge-danger' : 'badge-warning')
                                        : (item.status === 'approved' ? 'badge-success' : item.status === 'rejected' ? 'badge-danger' : 'badge-warning')
                                }`}>
                                    {isLibrarian ? (new Date(item.due_date) < new Date() ? 'Overdue' : 'Active') : item.status}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </Layout>
    );
}
