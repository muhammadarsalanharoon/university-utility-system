import React, { useEffect, useState } from 'react';
import { BookOpen, Clock, AlertCircle, CheckCircle2, RotateCcw, Search, Plus } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { resourceService } from '../../services';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';

export default function LoanManagement() {
    const [loans, setLoans] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('active'); // all | active | overdue | returned
    const [search, setSearch] = useState('');
    const [returningId, setReturningId] = useState(null);

    const loadLoans = async () => {
        setLoading(true);
        try {
            const data = await resourceService.listAllLoans({ limit: 100 });
            setLoans(data || []);
        } catch (err) {
            console.error('Failed to load library loans:', err);
            toast.error('Failed to load library loans.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadLoans();
    }, []);

    const handleReturn = async (loanId) => {
        setReturningId(loanId);
        try {
            await resourceService.returnResource(loanId, { notes: 'Returned via library desk' });
            toast.success('Book marked as returned.');
            await loadLoans();
        } catch (err) {
            toast.error(err.response?.data?.detail || 'Failed to mark book returned.');
        } finally {
            setReturningId(null);
        }
    };

    const getLoanStatus = (loan) => {
        if (loan.returned_at) return 'returned';
        if (new Date(loan.due_date) < new Date()) return 'overdue';
        return 'active';
    };

    const filtered = loans.filter((l) => {
        const status = getLoanStatus(l);
        if (filter !== 'all' && status !== filter) return false;
        const q = search.toLowerCase();
        if (!q) return true;
        return (
            (l.resource_name || '').toLowerCase().includes(q) ||
            (l.student_name || '').toLowerCase().includes(q) ||
            (l.student_roll || '').toLowerCase().includes(q)
        );
    });

    const activeCount = loans.filter(l => !l.returned_at).length;
    const overdueCount = loans.filter(l => !l.returned_at && new Date(l.due_date) < new Date()).length;
    const returnedCount = loans.filter(l => !!l.returned_at).length;

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Library Loans & Overdue</h1>
                <p className="page-subtitle">Track active student borrowings, overdue books, and process returns</p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                {[
                    { label: 'Active Loans', value: activeCount, color: 'text-indigo-400' },
                    { label: 'Overdue', value: overdueCount, color: 'text-rose-400' },
                    { label: 'Returned', value: returnedCount, color: 'text-emerald-400' },
                ].map((s) => (
                    <div key={s.label} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.label}</p>
                    </div>
                ))}
            </div>

            <div className="glass-card overflow-hidden">
                <div className="p-4 border-b border-[var(--border-card)] flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="input-field pl-9 py-2 text-sm min-h-[44px]"
                            placeholder="Search by book title, student name, or roll no..."
                        />
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                        {['active', 'overdue', 'returned', 'all'].map((f) => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all min-h-[44px] flex items-center ${
                                    filter === f
                                        ? 'bg-indigo-600 text-white'
                                        : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/10'
                                }`}
                            >
                                {f}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <TableSkeleton rows={5} cols={5} />
                ) : filtered.length === 0 ? (
                    <div className="p-8">
                        <EmptyState
                            icon={BookOpen}
                            title="No loans found"
                            description="No library loans match your current filter."
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Book</th>
                                    <th>Student</th>
                                    <th>Issued / Due</th>
                                    <th>Status & Fine</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.map((loan) => {
                                    const st = getLoanStatus(loan);
                                    return (
                                        <tr key={loan.id}>
                                            <td>
                                                <p className="font-medium text-[var(--text-primary)]">{loan.resource_name || `Book #${loan.resource_id}`}</p>
                                                <p className="text-xs text-[var(--text-muted)]">{loan.resource_author || ''}</p>
                                            </td>
                                            <td>
                                                <p className="text-sm text-[var(--text-primary)]">{loan.student_name || `Student #${loan.student_id}`}</p>
                                                <p className="text-xs text-[var(--text-muted)]">{loan.student_roll || ''}</p>
                                            </td>
                                            <td>
                                                <p className="text-xs text-[var(--text-secondary)]">
                                                    Issued: {new Date(loan.issued_at).toLocaleDateString()}
                                                </p>
                                                <p className={`text-xs ${st === 'overdue' ? 'text-rose-400 font-semibold' : 'text-[var(--text-muted)]'}`}>
                                                    Due: {new Date(loan.due_date).toLocaleDateString()}
                                                </p>
                                            </td>
                                            <td>
                                                <span className={`badge capitalize ${
                                                    st === 'returned' ? 'badge-success' : st === 'overdue' ? 'badge-danger' : 'badge-warning'
                                                }`}>
                                                    {st}
                                                </span>
                                                {loan.fine_amount > 0 && (
                                                    <p className="text-xs text-rose-400 mt-1 font-medium">Fine: Rs. {loan.fine_amount}</p>
                                                )}
                                            </td>
                                            <td>
                                                {!loan.returned_at ? (
                                                    <button
                                                        onClick={() => handleReturn(loan.id)}
                                                        disabled={returningId === loan.id}
                                                        className="btn-secondary px-3 py-1.5 min-h-[38px] text-xs flex items-center gap-1.5"
                                                    >
                                                        <RotateCcw className="w-3.5 h-3.5" />
                                                        {returningId === loan.id ? 'Returning...' : 'Mark Returned'}
                                                    </button>
                                                ) : (
                                                    <span className="text-xs text-[var(--text-muted)]">
                                                        Returned {new Date(loan.returned_at).toLocaleDateString()}
                                                    </span>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </Layout>
    );
}
