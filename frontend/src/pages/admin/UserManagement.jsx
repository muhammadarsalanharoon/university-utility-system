import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Users, 
    UserPlus, 
    Upload, 
    Trash2, 
    Search, 
    Filter, 
    MoreVertical,
    Mail,
    UserCircle,
    Download,
    X,
    Check,
    AlertCircle,
    Loader2
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { TableSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { userService, academicService } from '../../services';

export default function UserManagement() {
    const [users, setUsers] = useState([]);
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filters, setFilters] = useState({
        role: '',
        batch_id: '',
        section_id: '',
        search: ''
    });

    // Modals
    const [showAddModal, setShowAddModal] = useState(false);
    const [showImportModal, setShowImportModal] = useState(false);
    const [importing, setImporting] = useState(false);
    const [importResult, setImportResult] = useState(null);

    useEffect(() => {
        loadData();
    }, [filters.role, filters.batch_id, filters.section_id]);

    const loadData = async () => {
        setLoading(true);
        try {
            const [u, b, s] = await Promise.all([
                userService.list({
                    role: filters.role || undefined,
                    batch_id: filters.batch_id || undefined,
                    section_id: filters.section_id || undefined
                }),
                academicService.getBatches(),
                academicService.getSections()
            ]);
            setUsers(u);
            setBatches(b);
            setSections(s);
        } catch (err) {
            console.error(err);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (userId) => {
        if (!window.confirm("Are you sure you want to delete this user? This action cannot be undone.")) return;
        try {
            await userService.delete(userId);
            setUsers(users.filter(u => u.id !== userId));
            toast.success("User deleted successfully");
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to delete user");
        }
    };

    const handleImport = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        setImporting(true);
        setImportResult(null);
        try {
            const res = await userService.bulkImport(file);
            setImportResult(res);
            loadData();
        } catch (err) {
            setImportResult({ error: err.response?.data?.detail || "Import failed" });
        } finally {
            setImporting(false);
        }
    };

    const filteredUsers = users.filter(u => 
        u.name.toLowerCase().includes(filters.search.toLowerCase()) ||
        u.email.toLowerCase().includes(filters.search.toLowerCase())
    );

    return (
        <Layout>
            <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="page-title text-gradient-indigo flex items-center gap-2">
                        <Users className="w-8 h-8" /> User Management
                    </h1>
                    <p className="page-subtitle">Manage system users, students, and bulk import records</p>
                </div>
                <div className="flex items-center gap-3">
                    <button 
                        onClick={() => setShowImportModal(true)}
                        className="btn-secondary flex items-center gap-2"
                    >
                        <Upload className="w-4 h-4 text-emerald-400" />
                        Bulk Import
                    </button>
                    <button className="btn-primary flex items-center gap-2">
                        <UserPlus className="w-4 h-4" />
                        Add User
                    </button>
                </div>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {[
                    { label: 'Total Users', count: users.length, color: 'indigo', icon: Users },
                    { label: 'Students', count: users.filter(u => u.role === 'student').length, color: 'purple', icon: UserCircle },
                    { label: 'Batches', count: batches.length, color: 'emerald', icon: Filter },
                    { label: 'Sections', count: sections.length, color: 'amber', icon: MoreVertical }
                ].map((stat, i) => (
                    <div key={i} className="stat-card">
                        <div className={`p-2 rounded-lg bg-${stat.color}-500/10 w-fit mb-3`}>
                            <stat.icon className={`w-5 h-5 text-${stat.color}-400`} />
                        </div>
                        <p className="text-2xl font-bold">{stat.count}</p>
                        <p className="text-xs text-slate-500 font-medium uppercase tracking-wider">{stat.label}</p>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className="glass-card p-4 mb-6">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                        <input 
                            type="text"
                            placeholder="Search users..."
                            value={filters.search}
                            onChange={e => setFilters({...filters, search: e.target.value})}
                            className="input-field pl-10"
                        />
                    </div>
                    <select 
                        value={filters.role}
                        onChange={e => setFilters({...filters, role: e.target.value})}
                        className="input-field"
                    >
                        <option value="">All Roles</option>
                        <option value="super_admin">Super Admin</option>
                        <option value="hod">HOD</option>
                        <option value="lecturer">Lecturer</option>
                        <option value="student">Student</option>
                        <option value="lab_technician">Lab Technician</option>
                        <option value="librarian">Librarian</option>
                    </select>
                    <select 
                        value={filters.batch_id}
                        onChange={e => setFilters({...filters, batch_id: e.target.value})}
                        className="input-field"
                    >
                        <option value="">All Batches</option>
                        {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    <select 
                        value={filters.section_id}
                        onChange={e => setFilters({...filters, section_id: e.target.value})}
                        className="input-field"
                    >
                        <option value="">All Sections</option>
                        {sections.filter(s => !filters.batch_id || s.batch_id === parseInt(filters.batch_id)).map(s => (
                            <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Table */}
            <div className="glass-card overflow-hidden">
                {loading ? (
                    <TableSkeleton rows={5} cols={5} />
                ) : filteredUsers.length === 0 ? (
                    <EmptyState
                        icon={Users}
                        title="No users found"
                        description="Try adjusting your search criteria or role and batch filters."
                    />
                ) : (
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>User</th>
                                    <th>Role</th>
                                    <th>Department/Batch</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredUsers.map((user, idx) => (
                                    <tr key={user.id}>
                                        <td>
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 font-bold shrink-0">
                                                    {user.name[0].toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="font-semibold text-[var(--text-primary)] truncate">{user.name}</p>
                                                    <p className="text-xs text-[var(--text-muted)] flex items-center gap-1 truncate"><Mail className="w-3 h-3 shrink-0" /> {user.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td>
                                            <span className={`badge ${
                                                user.role === 'super_admin' ? 'badge-danger' : 
                                                user.role === 'hod' ? 'badge-warning' : 
                                                user.role === 'lecturer' ? 'badge-info' : 'badge-purple'
                                            }`}>
                                                {user.role.replace('_', ' ')}
                                            </span>
                                        </td>
                                        <td>
                                            <div>
                                                <p className="text-sm font-medium">{user.department_name || user.department || 'N/A'}</p>
                                                <p className="text-xs text-slate-500">
                                                    {batches.find(b => b.id === user.batch_id)?.name || 'No Batch'}
                                                </p>
                                            </div>
                                        </td>
                                        <td>
                                            <span className="badge badge-success">Active</span>
                                        </td>
                                        <td>
                                            <div className="flex items-center gap-2">
                                                <button className="btn-icon hover:text-indigo-400" aria-label="Options"><MoreVertical className="w-4 h-4" /></button>
                                                <button 
                                                    onClick={() => handleDelete(user.id)}
                                                    className="btn-icon hover:text-red-400"
                                                    aria-label="Delete user"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Import Modal */}
            <AnimatePresence>
                {showImportModal && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm">
                        <motion.div 
                            initial={{ scale: 0.9, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.9, opacity: 0 }}
                            className="glass-card w-full max-w-xl p-6 relative overflow-hidden"
                        >
                            <button 
                                onClick={() => { setShowImportModal(false); setImportResult(null); }}
                                className="absolute top-4 right-4 text-slate-500 hover:text-white"
                            >
                                <X className="w-6 h-6" />
                            </button>

                            <h2 className="text-2xl font-bold mb-2">Bulk Import Students</h2>
                            <p className="text-slate-400 text-sm mb-6">Upload an XLSX or CSV file to create multiple student accounts at once.</p>

                            {!importResult ? (
                                <div className="space-y-6">
                                    <div className="p-8 border-2 border-dashed border-white/10 rounded-2xl flex flex-col items-center justify-center bg-white/5 hover:bg-white/10 transition-colors cursor-pointer group relative">
                                        <input 
                                            type="file" 
                                            accept=".xlsx,.xls,.csv"
                                            onChange={handleImport}
                                            className="absolute inset-0 opacity-0 cursor-pointer"
                                            disabled={importing}
                                        />
                                        {importing ? (
                                            <>
                                                <Loader2 className="w-10 h-10 animate-spin text-indigo-500 mb-3" />
                                                <p className="text-indigo-400 font-medium">Processing File...</p>
                                            </>
                                        ) : (
                                            <>
                                                <Upload className="w-10 h-10 text-slate-500 mb-3 group-hover:text-indigo-400 group-hover:scale-110 transition-all" />
                                                <p className="text-slate-400">Click or drag & drop student list</p>
                                                <p className="text-xs text-slate-600 mt-2">Support: .xlsx, .csv (Max 10MB)</p>
                                            </>
                                        )}
                                    </div>

                                    <div className="bg-indigo-500/5 p-4 rounded-xl border border-indigo-500/10">
                                        <h4 className="text-xs font-bold text-indigo-400 uppercase tracking-widest mb-2">Required Template Column Names:</h4>
                                        <div className="flex flex-wrap gap-2">
                                            {['name', 'email', 'password', 'student_id', 'batch_id', 'section_id'].map(col => (
                                                <span key={col} className="px-2 py-1 bg-[var(--bg-base)] rounded text-[10px] font-mono border border-[var(--border-card)]">{col}</span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {importResult.error ? (
                                        <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl flex gap-3 text-red-400">
                                            <AlertCircle className="w-5 h-5 shrink-0" />
                                            <p className="text-sm">{importResult.error}</p>
                                        </div>
                                    ) : (
                                        <>
                                            <div className="p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl flex gap-3 text-emerald-400">
                                                <Check className="w-5 h-5 shrink-0" />
                                                <div>
                                                    <p className="font-bold">Import Complete!</p>
                                                    <p className="text-sm">Successfully created {importResult.imported} students.</p>
                                                </div>
                                            </div>
                                            {importResult.errors.length > 0 && (
                                                <div className="max-h-40 overflow-y-auto no-scrollbar space-y-2">
                                                    <p className="text-xs font-bold text-amber-500 uppercase tracking-widest">Errors ({importResult.errors.length})</p>
                                                    {importResult.errors.map((err, i) => (
                                                        <div key={i} className="text-xs p-2 bg-white/5 rounded border border-white/5 text-slate-400">
                                                            {err}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                            <button 
                                                onClick={() => { setShowImportModal(false); setImportResult(null); }}
                                                className="btn-primary w-full py-2.5"
                                            >
                                                Close & View Users
                                            </button>
                                        </>
                                    )}
                                </div>
                            )}
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </Layout>
    );
}
