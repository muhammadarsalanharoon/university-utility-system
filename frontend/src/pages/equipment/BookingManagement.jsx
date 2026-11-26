import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Check, X, Eye, Search, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import { equipmentService } from '../../services';
import { useAuth } from '../../context/AuthContext';

const statusBadge = {
    pending: 'badge-warning',
    approved: 'badge-success',
    rejected: 'badge-danger',
    completed: 'badge-info',
    cancelled: 'badge-gray',
};

export default function BookingManagement() {
    const { user } = useAuth();
    const canManage = ['super_admin', 'hod', 'lab_technician'].includes(user?.role);

    const [bookings, setBookings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('all');
    const [search, setSearch] = useState('');
    const [selected, setSelected] = useState(null);
    const [updatingId, setUpdatingId] = useState(null);

    const loadBookings = async () => {
        setLoading(true);
        try {
            const data = await equipmentService.listBookings({ limit: 100 });
            setBookings(data || []);
        } catch (err) {
            console.error('Failed to load bookings:', err);
            toast.error('Failed to load equipment bookings.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadBookings();
    }, []);

    const updateStatus = async (id, status) => {
        setUpdatingId(id);
        try {
            await equipmentService.approveBooking(id, { status });
            toast.success(`Booking ${status} successfully.`);
            setSelected(null);
            await loadBookings();
        } catch (err) {
            toast.error(err.response?.data?.detail || `Failed to ${status} booking.`);
        } finally {
            setUpdatingId(null);
        }
    };

    const filtered = bookings.filter((b) => {
        if (filter !== 'all' && b.status !== filter) return false;
        const q = search.toLowerCase();
        if (!q) return true;
        return (
            (b.user_name || '').toLowerCase().includes(q) ||
            (b.student_roll || '').toLowerCase().includes(q) ||
            (b.equipment_name || '').toLowerCase().includes(q)
        );
    });

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">{canManage ? 'Booking Management' : 'My Equipment Bookings'}</h1>
                <p className="page-subtitle">
                    {canManage ? 'Approve or reject equipment booking requests' : 'Track your laboratory equipment reservations'}
                </p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                {[
                    { l: 'Pending', v: bookings.filter(b => b.status === 'pending').length, c: 'text-amber-400' },
                    { l: 'Approved', v: bookings.filter(b => b.status === 'approved').length, c: 'text-emerald-400' },
                    { l: 'Rejected', v: bookings.filter(b => b.status === 'rejected').length, c: 'text-red-400' },
                ].map(s => (
                    <div key={s.l} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.c}`}>{s.v}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.l}</p>
                    </div>
                ))}
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                <div className="p-4 border-b border-[var(--border-card)] flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="input-field pl-9 py-2 text-sm min-h-[44px]"
                            placeholder={canManage ? 'Search by student or equipment...' : 'Search equipment...'}
                        />
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                        {['all', 'pending', 'approved', 'rejected'].map(f => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all min-h-[44px] flex items-center ${
                                    filter === f ? 'bg-indigo-600 text-white' : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/10'
                                }`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <TableSkeleton rows={5} cols={5} />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    {canManage && <th>Requester</th>}
                                    <th>Equipment</th>
                                    <th>Date / Time</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((b, i) => (
                                    <motion.tr key={b.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.03 }}>
                                        {canManage && (
                                            <td>
                                                <p className="font-medium text-[var(--text-primary)]">{b.user_name || `User #${b.user_id}`}</p>
                                                <p className="text-xs text-[var(--text-muted)]">{b.student_roll || ''}</p>
                                            </td>
                                        )}
                                        <td className="text-[var(--text-primary)] font-medium">{b.equipment_name || `Equipment #${b.equipment_id}`}</td>
                                        <td>
                                            <p className="text-xs text-[var(--text-primary)]">{new Date(b.start_time).toLocaleDateString()}</p>
                                            <p className="text-xs text-[var(--text-muted)]">
                                                {new Date(b.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(b.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                            </p>
                                        </td>
                                        <td><span className={`badge ${statusBadge[b.status] || 'badge-gray'} capitalize`}>{b.status}</span></td>
                                        <td>
                                            <div className="flex items-center gap-1.5">
                                                <button onClick={() => setSelected(b)} className="btn-icon" title="View"><Eye className="w-4 h-4" /></button>
                                                {canManage && b.status === 'pending' && (
                                                    <>
                                                        <button
                                                            onClick={() => updateStatus(b.id, 'approved')}
                                                            disabled={updatingId === b.id}
                                                            className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-all"
                                                            title="Approve"
                                                        >
                                                            <Check className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => updateStatus(b.id, 'rejected')}
                                                            disabled={updatingId === b.id}
                                                            className="w-10 h-10 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-all"
                                                            title="Reject"
                                                        >
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </>
                                                )}
                                            </div>
                                        </td>
                                    </motion.tr>
                                ))}
                                {filtered.length === 0 && (
                                    <tr>
                                        <td colSpan={canManage ? 5 : 4} className="p-8">
                                            <EmptyState
                                                icon={Package}
                                                title="No bookings found"
                                                description="No equipment reservations match your search or filter."
                                            />
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Detail modal */}
            <AnimatePresence>
                {selected && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
                        onClick={(e) => e.target === e.currentTarget && setSelected(null)}
                    >
                        <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} className="glass-card bg-white/95 dark:bg-slate-900/95 w-full max-w-sm p-6">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="font-bold text-[var(--text-primary)]">Booking Details</h3>
                                <button onClick={() => setSelected(null)} className="btn-icon"><X className="w-4 h-4" /></button>
                            </div>
                            <div className="space-y-3 text-sm">
                                {[
                                    ['Requester', selected.user_name || `User #${selected.user_id}`],
                                    ['Equipment', selected.equipment_name || `Equipment #${selected.equipment_id}`],
                                    ['Date', new Date(selected.start_time).toLocaleDateString()],
                                    ['Time', `${new Date(selected.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – ${new Date(selected.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`],
                                    ['Status', selected.status],
                                    ['Purpose', selected.purpose || '—'],
                                ].map(([l, v]) => (
                                    <div key={l} className="flex justify-between gap-4">
                                        <span className="text-[var(--text-muted)]">{l}</span>
                                        <span className="text-[var(--text-primary)] text-right capitalize">{v}</span>
                                    </div>
                                ))}
                            </div>
                            {canManage && selected.status === 'pending' && (
                                <div className="flex gap-2 mt-5">
                                    <button
                                        onClick={() => updateStatus(selected.id, 'rejected')}
                                        disabled={updatingId === selected.id}
                                        className="btn-danger flex-1 flex items-center justify-center gap-1.5"
                                    >
                                        <X className="w-4 h-4" /> Reject
                                    </button>
                                    <button
                                        onClick={() => updateStatus(selected.id, 'approved')}
                                        disabled={updatingId === selected.id}
                                        className="btn-success flex-1 flex items-center justify-center gap-1.5"
                                    >
                                        <Check className="w-4 h-4" /> Approve
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </Layout>
    );
}
