import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { BookOpen, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import { CardSkeleton } from '../../components/LoadingSkeleton';
import { useAuth } from '../../context/AuthContext';
import { resourceService } from '../../services';

const coverColors = [
    'from-indigo-700 to-blue-900',
    'from-emerald-700 to-teal-900',
    'from-purple-700 to-pink-900',
    'from-amber-700 to-orange-900',
];

const statusConfig = {
    active: { label: 'Active', badge: 'badge-success', icon: CheckCircle2, iconColor: 'text-emerald-400' },
    overdue: { label: 'Overdue', badge: 'badge-danger', icon: AlertCircle, iconColor: 'text-red-400' },
    due_soon: { label: 'Due Soon', badge: 'badge-warning', icon: Clock, iconColor: 'text-amber-400' },
    returned: { label: 'Returned', badge: 'badge-gray', icon: CheckCircle2, iconColor: 'text-slate-400' },
};

export default function MyBorrowings() {
    const { user } = useAuth();
    const [loans, setLoans] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const loadMyLoans = async () => {
            if (!user?.id) return;
            setLoading(true);
            try {
                const data = await resourceService.getStudentLoans(user.id);
                setLoans(data || []);
            } catch (err) {
                console.error('Failed to load borrowings:', err);
                toast.error('Could not load your borrowed books.');
            } finally {
                setLoading(false);
            }
        };
        loadMyLoans();
    }, [user?.id]);

    const classifyLoan = (loan) => {
        if (loan.returned_at) return { status: 'returned', daysLeft: null };
        const diffMs = new Date(loan.due_date).getTime() - Date.now();
        const daysLeft = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
        if (daysLeft < 0) return { status: 'overdue', daysLeft };
        if (daysLeft <= 2) return { status: 'due_soon', daysLeft };
        return { status: 'active', daysLeft };
    };

    const classified = loans.map(l => ({ ...l, ...classifyLoan(l) }));

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">My Borrowings</h1>
                <p className="page-subtitle">Track your borrowed books and due dates</p>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                {[
                    { l: 'Currently Borrowed', v: classified.filter(l => l.status === 'active').length, c: 'text-indigo-400' },
                    { l: 'Due Soon', v: classified.filter(l => l.status === 'due_soon').length, c: 'text-amber-400' },
                    { l: 'Overdue', v: classified.filter(l => l.status === 'overdue').length, c: 'text-red-400' },
                    { l: 'Returned', v: classified.filter(l => l.status === 'returned').length, c: 'text-slate-400' },
                ].map(s => (
                    <div key={s.l} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.c}`}>{s.v}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.l}</p>
                    </div>
                ))}
            </div>

            {/* Book cards */}
            {loading ? (
                <CardSkeleton count={3} />
            ) : classified.length === 0 ? (
                <EmptyState
                    icon={BookOpen}
                    title="No borrowed books"
                    description="You haven't borrowed any books from the campus library yet."
                />
            ) : (
                <div className="space-y-3">
                    {classified.map((loan, i) => {
                        const cfg = statusConfig[loan.status];
                        const Icon = cfg.icon;
                        const cover = coverColors[i % coverColors.length];
                        const progressPct = loan.daysLeft !== null
                            ? Math.max(0, Math.min(100, (loan.daysLeft / 14) * 100))
                            : 100;

                        return (
                            <motion.div
                                key={loan.id}
                                initial={{ opacity: 0, x: -16 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ delay: i * 0.05 }}
                                className="glass-card p-4 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                            >
                                <div className="flex items-center gap-3 w-full sm:w-auto">
                                    <div className={`w-14 h-20 rounded-lg bg-gradient-to-b ${cover} flex items-center justify-center shrink-0`}>
                                        <BookOpen className="w-6 h-6 text-white/40" />
                                    </div>
                                    <div className="sm:hidden flex-1 min-w-0">
                                        <span className={`badge ${cfg.badge} mb-1 inline-block`}>{cfg.label}</span>
                                        <p className="font-semibold text-[var(--text-primary)] truncate">{loan.resource_name || `Book #${loan.resource_id}`}</p>
                                        <p className="text-xs text-[var(--text-muted)]">{loan.resource_author || 'Campus Library'}</p>
                                    </div>
                                </div>

                                <div className="flex-1 min-w-0 w-full sm:w-auto">
                                    <div className="hidden sm:flex items-start justify-between gap-2 mb-1">
                                        <p className="font-semibold text-[var(--text-primary)]">{loan.resource_name || `Book #${loan.resource_id}`}</p>
                                        <span className={`badge ${cfg.badge} shrink-0`}>{cfg.label}</span>
                                    </div>
                                    <p className="hidden sm:block text-xs text-[var(--text-muted)] mb-2">{loan.resource_author || 'Campus Library'}</p>
                                    <div className="flex flex-wrap items-center gap-2 sm:gap-4 text-xs text-[var(--text-secondary)] mb-2">
                                        <span>Borrowed: {new Date(loan.issued_at).toLocaleDateString()}</span>
                                        <span className={loan.status === 'overdue' ? 'text-red-400 font-medium' : ''}>
                                            Due: {new Date(loan.due_date).toLocaleDateString()}
                                        </span>
                                    </div>
                                    {loan.daysLeft !== null && (
                                        <div>
                                            <div className="flex items-center justify-between text-xs mb-1">
                                                <span className={`flex items-center gap-1 ${cfg.iconColor}`}>
                                                    <Icon className="w-3 h-3" />
                                                    {loan.daysLeft < 0 ? `${Math.abs(loan.daysLeft)} days overdue` : `${loan.daysLeft} days remaining`}
                                                </span>
                                            </div>
                                            <div className="w-full bg-white/5 rounded-full h-1.5 max-w-48">
                                                <div
                                                    className={`h-full rounded-full transition-all ${
                                                        loan.status === 'overdue' ? 'bg-red-500' : loan.status === 'due_soon' ? 'bg-amber-500' : 'bg-indigo-500'
                                                    }`}
                                                    style={{ width: `${progressPct}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {classified.some(l => l.status === 'overdue') && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-4 bg-red-500/10 border border-red-500/30 text-red-500 dark:text-red-400 px-4 py-3 rounded-xl text-sm flex items-center gap-2"
                >
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    You have overdue books. Please return them to the library desk to avoid fines (Rs. 5/day).
                </motion.div>
            )}
        </Layout>
    );
}
