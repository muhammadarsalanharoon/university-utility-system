import React, { useState, useEffect } from 'react';
import { 
    Plus, 
    Upload, 
    Calendar, 
    BookOpen, 
    Users, 
    Trash2, 
    Building2,
    Check,
    AlertCircle,
    Loader2,
    ChevronRight,
    Search
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { academicService, userService } from '../../services';
import Layout from '../../components/Layout';
import toast from 'react-hot-toast';

export default function AcademicManagement() {
    const [activeTab, setActiveTab] = useState('departments');
    const [departments, setDepartments] = useState([]);
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [lecturers, setLecturers] = useState([]);
    const [loading, setLoading] = useState(true);

    // Form states
    const [deptForm, setDeptForm] = useState({ name: '', code: '' });
    const [batchForm, setBatchForm] = useState({ name: '', description: '' });
    const [sectionForm, setSectionForm] = useState({ name: '', batch_id: '' });
    const [subjectForm, setSubjectForm] = useState({ name: '', code: '', semester: '', department_id: '', lecturer_id: '' });
    const [timetableFile, setTimetableFile] = useState(null);
    const [timetableTitle, setTimetableTitle] = useState('');
    const [targetSection, setTargetSection] = useState('');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [d, b, s, sub, users] = await Promise.all([
                academicService.getDepartments(),
                academicService.getBatches(),
                academicService.getSections(),
                academicService.getSubjects(),
                userService.list({ role: 'lecturer' })
            ]);
            setDepartments(d);
            setBatches(b);
            setSections(s);
            setSubjects(sub);
            setLecturers(users);
        } catch (err) {
            toast.error("Failed to load academic data");
        } finally {
            setLoading(false);
        }
    };

    // --- Create Handlers ---
    const handleCreateDept = async (e) => {
        e.preventDefault();
        try {
            await academicService.createDepartment(deptForm);
            setDeptForm({ name: '', code: '' });
            loadData();
            toast.success("Department created");
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to create department");
        }
    };

    const handleCreateBatch = async (e) => {
        e.preventDefault();
        try {
            await academicService.createBatch(batchForm);
            setBatchForm({ name: '', description: '' });
            loadData();
            toast.success("Batch created");
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to create batch");
        }
    };

    const handleCreateSection = async (e) => {
        e.preventDefault();
        try {
            await academicService.createSection(sectionForm);
            setSectionForm({ name: '', batch_id: '' });
            loadData();
            toast.success("Section created");
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to create section");
        }
    };

    const handleCreateSubject = async (e) => {
        e.preventDefault();
        try {
            await academicService.createSubject({
                ...subjectForm,
                semester: parseInt(subjectForm.semester),
                department_id: parseInt(subjectForm.department_id),
                lecturer_id: subjectForm.lecturer_id ? parseInt(subjectForm.lecturer_id) : null
            });
            setSubjectForm({ name: '', code: '', semester: '', department_id: '', lecturer_id: '' });
            loadData();
            toast.success("Subject created");
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to create subject");
        }
    };

    const handleUploadTimetable = async (e) => {
        e.preventDefault();
        if (!timetableFile || !targetSection) return;
        try {
            const res = await academicService.uploadTimetable(targetSection, timetableTitle, timetableFile);
            setTimetableFile(null);
            setTimetableTitle('');
            setTargetSection('');
            toast.success("Timetable uploaded successfully");
        } catch (err) {
            toast.error("Failed to upload timetable");
        }
    };

    // --- Delete Handlers ---
    const handleDeleteBatch = async (id) => {
        if (!window.confirm("Delete this batch and all its sections/users?")) return;
        try {
            await academicService.deleteBatch(id);
            setBatches(batches.filter(b => b.id !== id));
            toast.success("Batch deleted");
        } catch (err) {
            toast.error("Failed to delete batch");
        }
    };

    const handleDeleteSection = async (id) => {
        if (!window.confirm("Delete this section?")) return;
        try {
            await academicService.deleteSection(id);
            setSections(sections.filter(s => s.id !== id));
            toast.success("Section deleted");
        } catch (err) {
            toast.error("Failed to delete section");
        }
    };

    const handleDeleteDept = async (id) => {
        if (!window.confirm("Delete this department?")) return;
        try {
            await academicService.deleteDepartment(id);
            setDepartments(departments.filter(d => d.id !== id));
            toast.success("Department deleted");
        } catch (err) {
            toast.error("Failed to delete department");
        }
    };

    const handleDeleteSubject = async (id) => {
        if (!window.confirm("Delete this subject?")) return;
        try {
            await academicService.deleteSubject(id);
            setSubjects(subjects.filter(s => s.id !== id));
            toast.success("Subject deleted");
        } catch (err) {
            toast.error("Failed to delete subject");
        }
    };

    const tabs = [
        { id: 'departments', label: 'Departments', icon: Building2 },
        { id: 'subjects', label: 'Subjects', icon: BookOpen },
        { id: 'batches', label: 'Batches', icon: Users },
        { id: 'sections', label: 'Sections', icon: ChevronRight },
        { id: 'timetables', label: 'Timetables', icon: Calendar },
    ];

    if (loading) return (
        <Layout>
            <div className="flex flex-col items-center justify-center h-[60vh] text-slate-500">
                <Loader2 className="w-10 h-10 animate-spin mb-4 text-indigo-500" />
                <p>Loading management interface...</p>
            </div>
        </Layout>
    );

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title text-gradient-indigo">Academic Management</h1>
                <p className="page-subtitle">Configure departments, batches, sections, and class schedules</p>
            </div>

            {/* Tab Navigation */}
            <div className="flex overflow-x-auto no-scrollbar gap-2 mb-8 bg-[var(--bg-glass)] p-1.5 rounded-2xl border border-[var(--border-card)] max-w-full">
                {tabs.map(tab => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all flex items-center gap-2 whitespace-nowrap min-h-[44px] ${
                            activeTab === tab.id 
                            ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' 
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                        }`}
                    >
                        <tab.icon className="w-4 h-4" />
                        {tab.label}
                    </button>
                ))}
            </div>

            <AnimatePresence mode="wait">
                <motion.div
                    key={activeTab}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -10 }}
                    transition={{ duration: 0.2 }}
                >
                    {/* DEPARTMENTS TAB */}
                    {activeTab === 'departments' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-indigo-400" /> Add New Department
                                </h2>
                                <form onSubmit={handleCreateDept} className="space-y-4">
                                    <div>
                                        <label className="input-label">Department Name</label>
                                        <input 
                                            type="text" required
                                            placeholder="e.g. Computer Science"
                                            className="input-field"
                                            value={deptForm.name}
                                            onChange={e => setDeptForm({...deptForm, name: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Department Code (Optional)</label>
                                        <input 
                                            type="text"
                                            placeholder="e.g. CS"
                                            className="input-field font-mono"
                                            value={deptForm.code}
                                            onChange={e => setDeptForm({...deptForm, code: e.target.value})}
                                        />
                                    </div>
                                    <button type="submit" className="btn-primary w-full py-3">Create Department</button>
                                </form>
                            </div>

                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6">Existing Departments</h2>
                                <div className="space-y-3">
                                    {departments.map(dept => (
                                        <div key={dept.id} className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-between group">
                                            <div>
                                                <p className="font-bold text-slate-200">{dept.name}</p>
                                                <p className="text-xs text-indigo-400 font-mono">{dept.code || 'NO-CODE'}</p>
                                            </div>
                                            <button 
                                                onClick={() => handleDeleteDept(dept.id)}
                                                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                                                aria-label="Delete department"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                    {departments.length === 0 && <p className="text-center py-10 text-slate-600 italic">No departments configured.</p>}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SUBJECTS TAB */}
                    {activeTab === 'subjects' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-indigo-400" /> Add New Subject
                                </h2>
                                <form onSubmit={handleCreateSubject} className="space-y-4">
                                    <div>
                                        <label className="input-label">Subject Name</label>
                                        <input 
                                            type="text" required
                                            placeholder="e.g. Data Structures"
                                            className="input-field"
                                            value={subjectForm.name}
                                            onChange={e => setSubjectForm({...subjectForm, name: e.target.value})}
                                        />
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="input-label">Subject Code</label>
                                            <input 
                                                type="text" required
                                                placeholder="e.g. CS201"
                                                className="input-field font-mono"
                                                value={subjectForm.code}
                                                onChange={e => setSubjectForm({...subjectForm, code: e.target.value})}
                                            />
                                        </div>
                                        <div>
                                            <label className="input-label">Semester</label>
                                            <input 
                                                type="number" required min="1" max="12"
                                                placeholder="e.g. 3"
                                                className="input-field"
                                                value={subjectForm.semester}
                                                onChange={e => setSubjectForm({...subjectForm, semester: e.target.value})}
                                            />
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="input-label">Department</label>
                                            <select 
                                                required
                                                className="input-field"
                                                value={subjectForm.department_id}
                                                onChange={e => setSubjectForm({...subjectForm, department_id: e.target.value})}
                                            >
                                                <option value="">Select department...</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="input-label">Assigned Lecturer</label>
                                            <select 
                                                className="input-field"
                                                value={subjectForm.lecturer_id}
                                                onChange={e => setSubjectForm({...subjectForm, lecturer_id: e.target.value})}
                                            >
                                                <option value="">Optional lecturer...</option>
                                                {lecturers.map(l => (
                                                    <option key={l.id} value={l.id}>{l.name}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                    <button type="submit" className="btn-primary w-full py-3 min-h-[44px]">Create Subject</button>
                                </form>
                            </div>

                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6">Existing Subjects</h2>
                                <div className="space-y-3">
                                    {subjects.map(sub => (
                                        <div key={sub.id} className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-between group">
                                            <div className="min-w-0 pr-2">
                                                <p className="font-bold text-slate-200 truncate">{sub.name}</p>
                                                <p className="text-xs text-indigo-400 font-mono">
                                                    {sub.code} · Sem {sub.semester}
                                                    {sub.department_name ? ` · ${sub.department_name}` : ''}
                                                </p>
                                                {sub.lecturer_name && (
                                                    <p className="text-xs text-slate-400 mt-0.5">Lecturer: {sub.lecturer_name}</p>
                                                )}
                                            </div>
                                            <button 
                                                onClick={() => handleDeleteSubject(sub.id)}
                                                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all shrink-0"
                                                aria-label="Delete subject"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                    {subjects.length === 0 && <p className="text-center py-10 text-slate-600 italic">No subjects configured.</p>}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* BATCHES TAB */}
                    {activeTab === 'batches' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-indigo-400" /> Create New Batch
                                </h2>
                                <form onSubmit={handleCreateBatch} className="space-y-4">
                                    <div>
                                        <label className="input-label">Batch Name / Year</label>
                                        <input 
                                            type="text" required
                                            placeholder="e.g. Fall 2024"
                                            className="input-field"
                                            value={batchForm.name}
                                            onChange={e => setBatchForm({...batchForm, name: e.target.value})}
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Description (Optional)</label>
                                        <textarea 
                                            placeholder="Short description..."
                                            className="input-field min-h-[100px]"
                                            value={batchForm.description}
                                            onChange={e => setBatchForm({...batchForm, description: e.target.value})}
                                        />
                                    </div>
                                    <button type="submit" className="btn-primary w-full py-3">Create Batch</button>
                                </form>
                            </div>

                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6">Available Batches</h2>
                                <div className="space-y-3">
                                    {batches.map(batch => (
                                        <div key={batch.id} className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-between group">
                                            <div>
                                                <p className="font-bold text-slate-200">{batch.name}</p>
                                                <p className="text-xs text-slate-500">{batch.description || 'No description'}</p>
                                            </div>
                                            <button 
                                                onClick={() => handleDeleteBatch(batch.id)}
                                                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                                                aria-label="Delete batch"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* SECTIONS TAB */}
                    {activeTab === 'sections' && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6 flex items-center gap-2">
                                    <Plus className="w-5 h-5 text-indigo-400" /> Define New Section
                                </h2>
                                <form onSubmit={handleCreateSection} className="space-y-4">
                                    <div>
                                        <label className="input-label">Select Batch</label>
                                        <select 
                                            required
                                            className="input-field"
                                            value={sectionForm.batch_id}
                                            onChange={e => setSectionForm({...sectionForm, batch_id: e.target.value})}
                                        >
                                            <option value="">Select a batch...</option>
                                            {batches.map(b => (
                                                <option key={b.id} value={b.id}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="input-label">Section Name</label>
                                        <input 
                                            type="text" required
                                            placeholder="e.g. CS-A"
                                            className="input-field font-bold"
                                            value={sectionForm.name}
                                            onChange={e => setSectionForm({...sectionForm, name: e.target.value})}
                                        />
                                    </div>
                                    <button type="submit" className="btn-primary w-full py-3">Define Section</button>
                                </form>
                            </div>

                            <div className="glass-card p-6">
                                <h2 className="text-xl font-bold mb-6">Configured Sections</h2>
                                <div className="space-y-3">
                                    {sections.map(sec => (
                                        <div key={sec.id} className="p-4 bg-white/5 rounded-2xl border border-white/5 flex items-center justify-between group">
                                            <div className="flex items-center gap-4">
                                                <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center text-purple-400 font-bold">
                                                    {sec.name[0]}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-slate-200">{sec.name}</p>
                                                    <p className="text-xs text-slate-500">{batches.find(b => b.id === sec.batch_id)?.name}</p>
                                                </div>
                                            </div>
                                            <button 
                                                onClick={() => handleDeleteSection(sec.id)}
                                                className="p-2 min-w-[44px] min-h-[44px] flex items-center justify-center text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-xl transition-all"
                                                aria-label="Delete section"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* TIMETABLES TAB */}
                    {activeTab === 'timetables' && (
                        <div className="max-w-3xl mx-auto">
                            <div className="glass-card p-8">
                                <h2 className="text-2xl font-bold mb-2">Upload Timetable</h2>
                                <p className="text-slate-500 mb-8">Upload class schedules for specific sections (PDF or Image)</p>
                                
                                <form onSubmit={handleUploadTimetable} className="space-y-6">
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                        <div>
                                            <label className="input-label">Select Section</label>
                                            <select 
                                                required
                                                className="input-field"
                                                value={targetSection}
                                                onChange={e => setTargetSection(e.target.value)}
                                            >
                                                <option value="">Select section...</option>
                                                {sections.map(s => (
                                                    <option key={s.id} value={s.id}>{s.name} ({batches.find(b => b.id === s.batch_id)?.name})</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="input-label">Document Title</label>
                                            <input 
                                                type="text" required
                                                placeholder="e.g. Spring 2024 Schedule"
                                                className="input-field"
                                                value={timetableTitle}
                                                onChange={e => setTimetableTitle(e.target.value)}
                                            />
                                        </div>
                                    </div>

                                    <div className="relative group">
                                        <input 
                                            type="file" required
                                            className="absolute inset-0 opacity-0 cursor-pointer z-10"
                                            onChange={e => setTimetableFile(e.target.files[0])}
                                            accept=".pdf,.png,.jpg,.jpeg,.doc,.docx"
                                        />
                                        <div className="p-12 border-2 border-dashed border-white/10 rounded-3xl bg-white/5 flex flex-col items-center justify-center group-hover:bg-white/10 group-hover:border-indigo-500/30 transition-all">
                                            <Upload className={`w-12 h-12 mb-4 ${timetableFile ? 'text-indigo-400 animate-bounce' : 'text-slate-500'}`} />
                                            <p className="font-medium text-slate-300">
                                                {timetableFile ? timetableFile.name : 'Click or drop file to upload'}
                                            </p>
                                            <p className="text-xs text-slate-600 mt-2">Support: PDF, Word, Excel, Images</p>
                                        </div>
                                    </div>

                                    <button 
                                        type="submit" 
                                        disabled={!timetableFile || !targetSection}
                                        className="btn-primary w-full py-4 text-lg disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-indigo-500/20"
                                    >
                                        Publish Timetable
                                    </button>
                                </form>
                            </div>
                        </div>
                    )}
                </motion.div>
            </AnimatePresence>
        </Layout>
    );
}
