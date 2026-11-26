import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { 
    Shield, 
    Search, 
    RefreshCw, 
    Calendar, 
    Filter, 
    AlertTriangle, 
    CheckCircle2, 
    XCircle, 
    Key, 
    UserX, 
    UserPlus, 
    Clock, 
    Laptop
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { auditService } from '../../services';

export default function AuditLogs() {
    const [logs, setLogs] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);
    const [availableActions, setAvailableActions] = useState([]);
    
    const [filters, setFilters] = useState({
        action: '',
        search: '',
        date_from: '',
        date_to: '',
        page: 0,
        limit: 25
    });

    useEffect(() => {
        loadLogs();
    }, [filters.action, filters.date_from, filters.date_to, filters.page]);

    const loadLogs = async () => {
        setLoading(true);
        try {
            const params = {
                skip: filters.page * filters.limit,
                limit: filters.limit
            };
            if (filters.action) params.action = filters.action;
            if (filters.search) params.search = filters.search;
            if (filters.date_from) params.date_from = new Date(filters.date_from).toISOString();
            if (filters.date_to) params.date_to = new Date(filters.date_to).toISOString();

            const data = await auditService.getLogs(params);
            setLogs(data.logs || []);
            setTotal(data.total || 0);
            if (data.available_actions) {
                setAvailableActions(data.available_actions);
            }
        } catch (err) {
            console.error("Failed to load audit logs", err);
            toast.error("Could not fetch audit logs.");
        } finally {
            setLoading(false);
        }
    };

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        setFilters(f => ({ ...f, page: 0 }));
        loadLogs();
    };

    const getActionBadge = (action) => {
        if (action.includes('SUCCESS') || action.includes('CREATE') || action.includes('SETUP')) {
            return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {action}
                </span>
            );
        }
        if (action.includes('FAILED') || action.includes('LOCKED') || action.includes('DELETE') || action.includes('REUSE')) {
            return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-red-500/10 text-red-400 border border-red-500/20">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    {action}
                </span>
            );
        }
        if (action.includes('PASSCODE') || action.includes('EDIT')) {
            return (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-purple-500/10 text-purple-400 border border-purple-500/20">
                    <Key className="w-3.5 h-3.5" />
                    {action}
                </span>
            );
        }
        return (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-500/10 text-slate-300 border border-slate-500/20">
                <Clock className="w-3.5 h-3.5" />
                {action}
            </span>
        );
    };

    const totalPages = Math.ceil(total / filters.limit) || 1;

    return (
        <Layout>
            <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="page-title text-gradient-indigo flex items-center gap-2">
                        <Shield className="w-8 h-8 text-indigo-400" /> Security Audit Logs
                    </h1>
                    <p className="page-subtitle">Track authentication attempts, account lockouts, user edits, and administrative actions</p>
                </div>
                <div className="flex items-center gap-2">
                    <button 
                        onClick={loadLogs} 
                        disabled={loading}
                        className="btn-secondary flex items-center gap-2"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh Logs
                    </button>
                </div>
            </div>

            {/* Filter Bar */}
            <div className="glass-card p-4 mb-6">
                <form onSubmit={handleSearchSubmit} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                        <label className="input-label">Action Filter</label>
                        <select 
                            value={filters.action} 
                            onChange={e => setFilters(f => ({ ...f, action: e.target.value, page: 0 }))}
                            className="input-field"
                        >
                            <option value="">All Actions</option>
                            <option value="LOGIN_SUCCESS">LOGIN_SUCCESS</option>
                            <option value="LOGIN_FAILED">LOGIN_FAILED</option>
                            <option value="ACCOUNT_LOCKED">ACCOUNT_LOCKED</option>
                            <option value="LOGOUT">LOGOUT</option>
                            <option value="USER_CREATE">USER_CREATE</option>
                            <option value="USER_DELETE">USER_DELETE</option>
                            <option value="PASSCODE_RESET">PASSCODE_RESET</option>
                            <option value="PASSCODE_GENERATE">PASSCODE_GENERATE</option>
                            <option value="ATTENDANCE_EDIT">ATTENDANCE_EDIT</option>
                            <option value="PASSWORD_SETUP">PASSWORD_SETUP</option>
                            <option value="TOKEN_REFRESH">TOKEN_REFRESH</option>
                            <option value="TOKEN_REUSE_DETECTED">TOKEN_REUSE_DETECTED</option>
                            {availableActions.filter(a => ![
                                'LOGIN_SUCCESS', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'LOGOUT', 
                                'USER_CREATE', 'USER_DELETE', 'PASSCODE_RESET', 'PASSCODE_GENERATE', 
                                'ATTENDANCE_EDIT', 'PASSWORD_SETUP', 'TOKEN_REFRESH', 'TOKEN_REUSE_DETECTED'
                            ].includes(a)).map(act => (
                                <option key={act} value={act}>{act}</option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="input-label">From Date</label>
                        <input 
                            type="date"
                            value={filters.date_from}
                            onChange={e => setFilters(f => ({ ...f, date_from: e.target.value, page: 0 }))}
                            className="input-field"
                        />
                    </div>

                    <div>
                        <label className="input-label">To Date</label>
                        <input 
                            type="date"
                            value={filters.date_to}
                            onChange={e => setFilters(f => ({ ...f, date_to: e.target.value, page: 0 }))}
                            className="input-field"
                        />
                    </div>

                    <div>
                        <label className="input-label">Search Query</label>
                        <div className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                <input 
                                    type="text"
                                    placeholder="IP, user, details..."
                                    value={filters.search}
                                    onChange={e => setFilters(f => ({ ...f, search: e.target.value }))}
                                    className="input-field pl-10"
                                />
                            </div>
                            <button type="submit" className="btn-primary px-4 py-2 min-h-[44px]">
                                Search
                            </button>
                        </div>
                    </div>
                </form>
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                {loading ? (
                    <TableSkeleton rows={6} cols={5} />
                ) : logs.length === 0 ? (
                    <EmptyState
                        icon={Shield}
                        title="No audit logs found"
                        description="No security events or audit trails match the current filter selection."
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm table-auto">
                            <thead className="bg-white/5 border-b border-[var(--border-card)] text-xs text-[var(--text-muted)] uppercase tracking-wider">
                                <tr>
                                    <th className="px-3 py-3">Timestamp</th>
                                    <th className="px-3 py-3">Action</th>
                                    <th className="px-3 py-3">User / Identity</th>
                                    <th className="px-3 py-3">IP Address</th>
                                    <th className="px-3 py-3">Details</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-card)]">
                                {logs.map((log) => (
                                    <tr key={log.id} className="hover:bg-white/5 transition-colors">
                                        <td className="px-3 py-3 text-xs text-[var(--text-muted)] font-mono">
                                            {new Date(log.created_at).toLocaleString()}
                                        </td>
                                        <td className="px-3 py-3 whitespace-nowrap">
                                            {getActionBadge(log.action)}
                                        </td>
                                        <td className="px-3 py-3 text-xs text-[var(--text-primary)] font-medium break-all max-w-[180px]">
                                            {log.user_email || (log.user_id ? `User #${log.user_id}` : 'Anonymous / System')}
                                        </td>
                                        <td className="px-3 py-3 whitespace-nowrap font-mono text-xs text-indigo-400">
                                            {log.ip_address || '—'}
                                        </td>
                                        <td className="px-3 py-3 text-xs text-[var(--text-secondary)] max-w-[220px] break-words" title={log.details || ''}>
                                            {log.details || '—'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {/* Pagination */}
                <div className="p-4 border-t border-[var(--border-card)] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[var(--text-muted)]">
                    <div>
                        Showing {logs.length} of {total} total recorded events
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setFilters(f => ({ ...f, page: Math.max(0, f.page - 1) }))}
                            disabled={filters.page === 0 || loading}
                            className="btn-secondary px-3 py-2 min-h-[44px] disabled:opacity-40"
                        >
                            Previous
                        </button>
                        <span>Page {filters.page + 1} of {totalPages}</span>
                        <button
                            onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}
                            disabled={filters.page + 1 >= totalPages || loading}
                            className="btn-secondary px-3 py-2 min-h-[44px] disabled:opacity-40"
                        >
                            Next
                        </button>
                    </div>
                </div>
            </div>
        </Layout>
    );
}
