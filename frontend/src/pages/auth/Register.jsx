import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Mail, Lock, User, Building2, ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { academicService } from '../../services';
import uosLogo from '../../assets/uos_logo.png';

const ROLE_OPTIONS = [
    { value: 'student', label: 'Student', icon: '🎓', desc: 'Enroll in courses' },
    { value: 'lecturer', label: 'Lecturer', icon: '📚', desc: 'Manage sessions' },
    { value: 'lab_technician', label: 'Lab Tech', icon: '🔬', desc: 'Equipment management' },
    { value: 'librarian', label: 'Librarian', icon: '📖', desc: 'Library resources' },
];

export default function Register() {
    const [step, setStep] = useState(1);
    const [form, setForm] = useState({
        name: '', email: '', student_id: '', department: '',
        cnic: '', father_name: '', batch_id: '', section_id: '',
        role: 'student', password: '', confirm: ''
    });
    const [showPwd, setShowPwd] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Academic metadata
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [loadingData, setLoadingData] = useState(true);

    const { register } = useAuth();
    const navigate = useNavigate();

    useEffect(() => {
        const fetchInitialData = async () => {
            try {
                const b = await academicService.getBatches();
                setBatches(b);
            } catch (err) {
                console.error("Failed to load batches", err);
            } finally {
                setLoadingData(false);
            }
        };
        fetchInitialData();
    }, []);

    // Fetch related sections when batch changes
    useEffect(() => {
        if (!form.batch_id) {
            setSections([]);
            return;
        }
        const fetchSections = async () => {
            try {
                const s = await academicService.getSections(form.batch_id);
                setSections(s);
            } catch (err) {
                console.error("Failed to load sections", err);
            }
        };
        fetchSections();
    }, [form.batch_id]);

    const update = (key, val) => setForm(f => ({ ...f, [key]: val }));

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (form.password !== form.confirm) { setError('Passwords do not match'); return; }
        setError(''); setLoading(true);
        try {
            await register({
                name: form.name, email: form.email, student_id: form.student_id,
                department: form.department, role: form.role, password: form.password,
                cnic: form.cnic, father_name: form.father_name,
                batch_id: form.batch_id ? parseInt(form.batch_id) : null,
                section_id: form.section_id ? parseInt(form.section_id) : null
            });
            navigate('/');
        } catch (err) {
            setError(err.response?.data?.detail || 'Registration failed. Please try again.');
        } finally { setLoading(false); }
    };

    return (
        <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-[var(--bg-base)] transition-colors duration-300">
            <div className="absolute inset-0 overflow-hidden pointer-events-none">
                <motion.div animate={{ scale: [1, 1.2, 1] }} transition={{ duration: 8, repeat: Infinity }} className="absolute -top-40 -right-40 w-96 h-96 rounded-full" style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.4) 0%, transparent 70%)' }} />
                <motion.div animate={{ scale: [1.2, 1, 1.2] }} transition={{ duration: 10, repeat: Infinity, delay: 1 }} className="absolute -bottom-40 -left-40 w-96 h-96 rounded-full" style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.3) 0%, transparent 70%)' }} />
                <div className="absolute inset-0" style={{ backgroundImage: 'linear-gradient(rgba(99,102,241,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.05) 1px, transparent 1px)', backgroundSize: '40px 40px' }} />
            </div>

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }} className="relative z-10 w-full max-w-lg mx-3 sm:mx-4">
                <div className="glass-card p-5 sm:p-8">
                    {/* Header */}
                    <div className="text-center mb-6">
                        <div className="flex justify-center mb-3">
                            <img src={uosLogo} alt="University of Swabi" className="h-14 w-auto drop-shadow-lg" />
                        </div>
                        <h1 className="text-xl font-bold text-white">Create Account</h1>
                        <p className="text-slate-400 text-sm mt-1">University of Swabi Portal</p>
                    </div>

                    {/* Progress steps */}
                    <div className="flex items-center justify-center gap-2 mb-6">
                        {[1, 2].map(s => (
                            <React.Fragment key={s}>
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold transition-all duration-300 ${step >= s ? 'bg-indigo-600 text-white' : 'bg-white/10 text-slate-500'}`}>{s}</div>
                                {s < 2 && <div className={`flex-1 h-0.5 max-w-16 transition-all duration-300 ${step > s ? 'bg-indigo-600' : 'bg-white/10'}`} />}
                            </React.Fragment>
                        ))}
                    </div>

                    {error && (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-4 text-sm">
                            {error}
                        </motion.div>
                    )}

                    {/* Step 1: Role selection + basic info */}
                    {step === 1 && (
                        <motion.div initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                            <p className="text-sm font-medium text-slate-400 mb-3">Select your role</p>
                            <div className="grid grid-cols-2 gap-2 mb-4">
                                {ROLE_OPTIONS.map(r => (
                                    <button key={r.value} type="button" onClick={() => update('role', r.value)}
                                        className={`p-3 rounded-xl border text-left transition-all duration-200 min-h-[60px] ${form.role === r.value ? 'border-indigo-500/60 bg-indigo-500/10 text-indigo-300' : 'border-white/10 bg-white/5 text-slate-400 hover:border-white/20'}`}
                                    >
                                        <span className="text-xl">{r.icon}</span>
                                        <p className="text-sm font-medium mt-1">{r.label}</p>
                                        <p className="text-xs opacity-70">{r.desc}</p>
                                    </button>
                                ))}
                            </div>

                            <div>
                                <label className="input-label">Full Name</label>
                                <div className="relative">
                                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                    <input value={form.name} onChange={e => update('name', e.target.value)} className="input-field pl-10" placeholder="Your full name" required />
                                </div>
                            </div>

                            <div>
                                <label className="input-label">Email Address</label>
                                <div className="relative">
                                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                    <input type="email" value={form.email} onChange={e => update('email', e.target.value)} className="input-field pl-10" placeholder="you@uoswabi.edu.pk" required />
                                </div>
                            </div>

                            <button type="button" onClick={() => setStep(2)} disabled={!form.name || !form.email}
                                className="w-full btn-primary py-3 min-h-[44px] flex items-center justify-center gap-2 disabled:opacity-40">
                                Continue <ChevronRight className="w-4 h-4" />
                            </button>
                        </motion.div>
                    )}

                    {/* Step 2: ID, dept, password */}
                    {step === 2 && (
                        <motion.form onSubmit={handleSubmit} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} className="space-y-4">
                            {form.role === 'student' && (
                                <>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="input-label">Student ID (Roll No)</label>
                                            <input value={form.student_id} onChange={e => update('student_id', e.target.value)} className="input-field text-sm" placeholder="2021-CS-001" />
                                        </div>
                                        <div>
                                            <label className="input-label">CNIC</label>
                                            <input value={form.cnic} onChange={e => update('cnic', e.target.value)} className="input-field text-sm" placeholder="11111-1111111-1" />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="input-label">Father's Name</label>
                                        <input value={form.father_name} onChange={e => update('father_name', e.target.value)} className="input-field text-sm" placeholder="Father's Full Name" />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div>
                                            <label className="input-label">Batch</label>
                                            <select
                                                value={form.batch_id}
                                                onChange={e => { update('batch_id', e.target.value); update('section_id', ''); }}
                                                className="input-field text-sm"
                                                disabled={loadingData}
                                            >
                                                <option value="">Select Batch...</option>
                                                {batches.map(b => (
                                                    <option key={b.id} value={b.id}>{b.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="input-label">Section</label>
                                            <select
                                                value={form.section_id}
                                                onChange={e => update('section_id', e.target.value)}
                                                className="input-field text-sm"
                                                disabled={!form.batch_id || sections.length === 0}
                                            >
                                                <option value="">Select Section...</option>
                                                {sections.map(s => (
                                                    <option key={s.id} value={s.id}>{s.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </>
                            )}
                            <div>
                                <label className="input-label">Department</label>
                                <div className="relative">
                                    <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                    <input value={form.department} onChange={e => update('department', e.target.value)} className="input-field pl-10" placeholder="Computer Science" />
                                </div>
                            </div>
                            <div>
                                <label className="input-label">Password</label>
                                <div className="relative">
                                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                    <input type={showPwd ? 'text' : 'password'} value={form.password} onChange={e => update('password', e.target.value)} className="input-field pl-10 pr-12" placeholder="Min 8 characters" required />
                                    <button
                                        type="button"
                                        onClick={() => setShowPwd(v => !v)}
                                        className="w-11 h-11 min-w-[44px] min-h-[44px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 transition-colors"
                                        aria-label={showPwd ? "Hide password" : "Show password"}
                                    >
                                        {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>
                            <div>
                                <label className="input-label">Confirm Password</label>
                                <div className="relative">
                                    <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                    <input type="password" value={form.confirm} onChange={e => update('confirm', e.target.value)} className="input-field pl-10" placeholder="Repeat password" required />
                                </div>
                            </div>
                            <div className="flex gap-2">
                                <button type="button" onClick={() => setStep(1)} className="btn-secondary flex-1 py-3 min-h-[44px]">Back</button>
                                <motion.button type="submit" disabled={loading} whileTap={{ scale: 0.99 }} className="btn-primary flex-1 py-3 min-h-[44px] flex items-center justify-center gap-2 disabled:opacity-50">
                                    {loading ? <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Creating...</> : 'Create Account'}
                                </motion.button>
                            </div>
                        </motion.form>
                    )}

                    <div className="mt-5 text-center">
                        <p className="text-sm text-slate-500">Already have an account?{' '}
                            <Link to="/login" className="text-indigo-400 hover:text-indigo-300 font-medium transition-colors">Sign in</Link>
                        </p>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}