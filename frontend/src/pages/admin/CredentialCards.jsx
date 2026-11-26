import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
    Fingerprint, 
    Printer, 
    Download, 
    RefreshCw, 
    Search, 
    UserCheck, 
    ShieldCheck, 
    FileSpreadsheet,
    GraduationCap,
    RotateCcw,
    Lock,
    KeyRound
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { CardSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { academicService, userService } from '../../services';

export default function CredentialCards() {
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [students, setStudents] = useState([]);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [resettingId, setResettingId] = useState(null);
    
    const [filters, setFilters] = useState({
        batch_id: '',
        section_id: '',
        search: ''
    });

    useEffect(() => {
        loadInitialData();
        loadStudents();
    }, []);

    useEffect(() => {
        loadStudents();
    }, [filters.batch_id, filters.section_id]);

    const loadInitialData = async () => {
        try {
            const b = await academicService.getBatches();
            setBatches(b);
            const s = await academicService.getSections();
            setSections(s);
        } catch (err) {
            console.error("Failed to load batches/sections", err);
        } finally {
            setLoading(false);
        }
    };

    const loadStudents = async () => {
        setLoading(true);
        try {
            const data = await userService.list({
                role: 'student',
                batch_id: filters.batch_id || undefined,
                section_id: filters.section_id || undefined
            });
            setStudents(data);
        } catch (err) {
            console.error("Failed to load students", err);
        } finally {
            setLoading(false);
        }
    };

    const handleGenerate = async () => {
        if (!filters.batch_id && !filters.section_id) {
            toast.error("Please select at least a batch to generate credentials.");
            return;
        }

        setGenerating(true);
        try {
            const updatedStudents = await userService.generateCredentials(
                filters.batch_id || null,
                filters.section_id || null
            );
            setStudents(updatedStudents);
            toast.success(`Generated credentials for ${updatedStudents.length} students.`);
        } catch (err) {
            toast.error("Failed to generate credentials.");
        } finally {
            setGenerating(false);
        }
    };

    const handleResetPasscode = async (studentId, studentName) => {
        if (!window.confirm(`Reset passcode for ${studentName}? A new secure 6-digit code will be generated for reprinting.`)) {
            return;
        }
        setResettingId(studentId);
        try {
            const res = await userService.resetPasscode(studentId);
            setStudents(prev => prev.map(s => s.id === studentId ? { 
                ...s, 
                passcode: res.passcode, 
                internal_id: res.internal_id, 
                has_passcode: true 
            } : s));
            toast.success(`New passcode for ${studentName}: ${res.passcode}`, { duration: 8000 });
        } catch (err) {
            toast.error("Failed to reset passcode. Please try again.");
        } finally {
            setResettingId(null);
        }
    };

    const handlePrint = () => {
        window.print();
    };

    const exportCSV = () => {
        const headers = ["Name", "Roll No", "Internal ID", "Passcode", "Batch", "Section", "Status"];
        const rows = students.map(s => [
            s.name,
            s.student_id || 'N/A',
            s.internal_id || 'NOT GENERATED',
            s.passcode || (s.has_passcode ? '[HASHED - ACTIVE]' : 'NOT SET'),
            batches.find(b => b.id === s.batch_id)?.name || 'N/A',
            sections.find(sec => sec.id === s.section_id)?.name || 'N/A',
            s.passcode ? 'New Code Ready' : (s.has_passcode ? 'Active (Hashed)' : 'Unset')
        ]);

        const csvContent = "data:text/csv;charset=utf-8," 
            + headers.join(",") + "\n"
            + rows.map(e => e.join(",")).join("\n");

        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", `student_credentials_${new Date().toLocaleDateString()}.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const filteredStudents = students.filter(s => 
        s.name.toLowerCase().includes(filters.search.toLowerCase()) ||
        s.student_id?.toLowerCase().includes(filters.search.toLowerCase())
    );

    return (
        <Layout>
            <div className="no-print">
                <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div>
                        <h1 className="page-title text-gradient-indigo flex items-center gap-2">
                             <ShieldCheck className="w-8 h-8" /> Student Credentials
                        </h1>
                        <p className="page-subtitle">Generate and manage secure access passcodes for students</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <button 
                            onClick={handleGenerate}
                            disabled={generating || (!filters.batch_id && !filters.section_id)}
                            className="btn-primary min-h-[44px] flex items-center gap-2 disabled:opacity-50"
                        >
                            <RefreshCw className={`w-4 h-4 ${generating ? 'animate-spin' : ''}`} />
                            {generating ? 'Generating...' : 'Generate Missing'}
                        </button>
                        <button onClick={exportCSV} className="btn-secondary min-h-[44px] flex items-center gap-2">
                            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                            Export CSV
                        </button>
                        <button onClick={handlePrint} className="btn-secondary min-h-[44px] flex items-center gap-2">
                            <Printer className="w-4 h-4 text-blue-400" />
                            Print Sheet
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="glass-card p-4 mb-6 grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div>
                        <label className="input-label">Batch</label>
                        <select 
                            value={filters.batch_id} 
                            onChange={e => setFilters({...filters, batch_id: e.target.value})}
                            className="input-field"
                        >
                            <option value="">All Batches</option>
                            {batches.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                    </div>
                    <div>
                        <label className="input-label">Section</label>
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
                    <div className="md:col-span-2">
                        <label className="input-label">Search Students</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                            <input 
                                type="text"
                                placeholder="Search by name or roll no..."
                                value={filters.search}
                                onChange={e => setFilters({...filters, search: e.target.value})}
                                className="input-field pl-10"
                            />
                        </div>
                    </div>
                </div>
            </div>

            {loading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                    <CardSkeleton count={6} />
                </div>
            ) : filteredStudents.length === 0 ? (
                <EmptyState
                    icon={GraduationCap}
                    title="No students found"
                    description="Select a batch or section, or search by name to view credential cards."
                />
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 print:grid-cols-2 print:gap-4 print:p-0">
                    <AnimatePresence>
                        {filteredStudents.map((student, idx) => (
                            <motion.div
                                key={student.id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: idx * 0.05 }}
                                className="glass-card overflow-hidden group border-2 border-transparent hover:border-indigo-500/30 transition-all duration-500 print:shadow-none print:border-slate-200 print:break-inside-avoid"
                            >
                                <div className="p-5 flex gap-4">
                                    {/* Student Avatar */}
                                    <div className="flex-shrink-0">
                                        <div className="w-20 h-24 rounded-lg bg-gradient-to-br from-indigo-500/10 to-purple-500/10 border border-indigo-500/20 flex items-center justify-center relative overflow-hidden print:border-slate-300">
                                            {student.photo_url ? (
                                                <img src={student.photo_url} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <GraduationCap className="w-10 h-10 text-indigo-400 opacity-40" />
                                            )}
                                            <div className="absolute bottom-0 inset-x-0 h-1 bg-gradient-to-r from-indigo-500 to-purple-500" />
                                        </div>
                                    </div>

                                    {/* Info */}
                                    <div className="flex-1 min-w-0">
                                        <div className="flex justify-between items-start mb-2">
                                            <h3 className="font-bold text-lg text-[var(--text-primary)] truncate">{student.name}</h3>
                                            <span className="text-[10px] uppercase font-bold tracking-widest text-indigo-400 opacity-60 print:text-indigo-600">Student</span>
                                        </div>
                                        
                                        <div className="space-y-1.5">
                                            <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
                                                <span>Roll Number</span>
                                                <span className="font-semibold text-[var(--text-primary)]">{student.student_id || 'N/A'}</span>
                                            </div>
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] text-[var(--text-muted)] uppercase font-medium">Internal ID</span>
                                                <div className="bg-[var(--bg-base)] px-2 py-1 rounded border border-[var(--border-card)] text-[11px] font-mono text-indigo-300 truncate print:text-indigo-800 print:bg-slate-50">
                                                    {student.internal_id || 'NOT GENERATED'}
                                                </div>
                                            </div>
                                            <div className="flex flex-col gap-0.5 mt-2">
                                                <div className="flex justify-between items-center">
                                                    <span className="text-[10px] text-[var(--text-muted)] uppercase font-medium">Security Passcode</span>
                                                    {student.passcode ? (
                                                        <span className="text-[10px] font-bold text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">Print Ready</span>
                                                    ) : student.has_passcode ? (
                                                        <span className="text-[10px] font-medium text-slate-400 bg-slate-500/10 px-1.5 py-0.5 rounded flex items-center gap-1">
                                                            <Lock className="w-2.5 h-2.5" /> Hashed
                                                        </span>
                                                    ) : (
                                                        <span className="text-[10px] text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded">Unset</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <div className={`flex-1 font-bold text-center tracking-widest text-xl py-2 rounded-lg border print:bg-slate-100 print:text-slate-900 print:border-slate-300 ${
                                                        student.passcode ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30' : 'bg-indigo-500/10 text-indigo-400 border-indigo-500/20'
                                                    }`}>
                                                        {student.passcode || (student.has_passcode ? '••••••' : 'XXXXXX')}
                                                    </div>
                                                    <div className="no-print">
                                                        <button
                                                            onClick={() => handleResetPasscode(student.id, student.name)}
                                                            disabled={resettingId === student.id}
                                                            title="Generate new passcode for card reprint"
                                                            className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-lg bg-[var(--bg-base)] flex items-center justify-center border border-[var(--border-card)] hover:border-indigo-500/50 hover:text-indigo-400 transition-colors"
                                                            aria-label="Reset passcode"
                                                        >
                                                            <RotateCcw className={`w-4 h-4 text-indigo-400 ${resettingId === student.id ? 'animate-spin' : ''}`} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                
                                {/* Footer / Footer Line */}
                                <div className="px-5 py-2 bg-indigo-500/5 text-center text-[10px] text-[var(--text-muted)] border-t border-[var(--border-card)] print:bg-transparent">
                                    University of Swabi • Smart Utility System
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            )}
        </Layout>
    );
}
