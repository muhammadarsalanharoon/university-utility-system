import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    Download,
    FileSpreadsheet,
    FileText,
    Filter,
    Search,
    AlertTriangle,
    CheckCircle2,
    Calendar,
    BookOpen,
    Package,
    Clock,
    DollarSign,
    RefreshCw,
    GraduationCap,
    Users,
    Layers,
    ShieldAlert
} from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { useAuth } from '../../context/AuthContext';
import { reportService, academicService } from '../../services';

export default function AttendanceReports() {
    const { user } = useAuth();
    const isSuperOrHOD = user?.role === 'super_admin' || user?.role === 'hod';
    const isStudent = user?.role === 'student';
    const isLecturer = user?.role === 'lecturer';

    // Tabs: 'attendance' or 'hod-summary'
    const [activeTab, setActiveTab] = useState('attendance');

    // Filter state (shared across exports)
    const [filters, setFilters] = useState({
        batch_id: '',
        section_id: '',
        subject_id: '',
        start_date: '',
        end_date: '',
    });

    // Reference options for dropdowns
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [subjects, setSubjects] = useState([]);

    // Data states
    const [attendanceData, setAttendanceData] = useState(null);
    const [hodData, setHodData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(null); // 'excel' | 'pdf' | null

    // Table search & threshold filter for student rows
    const [searchQuery, setSearchQuery] = useState('');
    const [rateFilter, setRateFilter] = useState('all'); // 'all' | 'good' | 'low'

    // Load filter dropdown options
    useEffect(() => {
        const loadFilterOptions = async () => {
            try {
                const [bList, sList, subList] = await Promise.all([
                    academicService.getBatches().catch(() => []),
                    academicService.getSections().catch(() => []),
                    academicService.getSubjects().catch(() => []),
                ]);
                setBatches(bList || []);
                setSections(sList || []);
                // If lecturer, they can only query their own subjects
                if (isLecturer) {
                    const mySubjects = (subList || []).filter(s => s.lecturer_id === user?.id);
                    setSubjects(mySubjects);
                } else {
                    setSubjects(subList || []);
                }
            } catch (err) {
                console.error("Failed to load filter options", err);
            }
        };
        loadFilterOptions();
    }, [isLecturer, user?.id]);

    // Active query parameters object
    const getActiveParams = useCallback(() => {
        const params = {};
        if (filters.batch_id) params.batch_id = filters.batch_id;
        if (filters.section_id) params.section_id = filters.section_id;
        if (filters.subject_id) params.subject_id = filters.subject_id;
        if (filters.start_date) params.start_date = filters.start_date;
        if (filters.end_date) params.end_date = filters.end_date;
        return params;
    }, [filters]);

    // Fetch reports based on active tab and filters
    const fetchData = useCallback(async () => {
        setLoading(true);
        const params = getActiveParams();
        try {
            if (activeTab === 'attendance') {
                const data = await reportService.getAttendanceReport(params);
                setAttendanceData(data);
            } else if (activeTab === 'hod-summary' && isSuperOrHOD) {
                const data = await reportService.getHODSummary(params);
                setHodData(data);
            }
        } catch (error) {
            console.error("Report fetch error:", error);
            const msg = error.response?.data?.detail || "Failed to load report data";
            toast.error(msg);
        } finally {
            setLoading(false);
        }
    }, [activeTab, isSuperOrHOD, getActiveParams]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);

    // Filter handlers
    const handleFilterChange = (field, value) => {
        setFilters(prev => {
            const next = { ...prev, [field]: value };
            // If batch changed, reset section if not belonging to that batch
            if (field === 'batch_id') {
                next.section_id = '';
            }
            return next;
        });
    };

    const handleResetFilters = () => {
        setFilters({
            batch_id: '',
            section_id: '',
            subject_id: '',
            start_date: '',
            end_date: '',
        });
        setSearchQuery('');
        setRateFilter('all');
    };

    // Filter available sections by selected batch
    const availableSections = filters.batch_id
        ? sections.filter(sec => String(sec.batch_id) === String(filters.batch_id))
        : sections;

    // Export Handlers
    const handleExportExcel = async () => {
        try {
            setExporting('excel');
            const params = getActiveParams();
            if (activeTab === 'attendance') {
                await reportService.downloadAttendanceExcel(params);
                toast.success("Attendance Excel spreadsheet downloaded");
            } else {
                await reportService.downloadHODSummaryExcel(params);
                toast.success("HOD Executive Summary Excel report downloaded");
            }
        } catch (error) {
            console.error("Excel export failed:", error);
            toast.error("Failed to export Excel report");
        } finally {
            setExporting(null);
        }
    };

    const handleExportPDF = async () => {
        try {
            setExporting('pdf');
            const params = getActiveParams();
            if (activeTab === 'attendance') {
                await reportService.downloadAttendancePDF(params);
                toast.success("Attendance PDF report downloaded");
            } else {
                await reportService.downloadHODSummaryPDF(params);
                toast.success("HOD Executive Summary PDF downloaded");
            }
        } catch (error) {
            console.error("PDF export failed:", error);
            toast.error("Failed to export PDF report");
        } finally {
            setExporting(null);
        }
    };

    // Student rows filtering for Attendance tab
    const studentRows = attendanceData?.students || [];
    const filteredStudents = studentRows.filter(s => {
        const matchesSearch =
            s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.student_id.toLowerCase().includes(searchQuery.toLowerCase()) ||
            s.section.toLowerCase().includes(searchQuery.toLowerCase());
        const matchesRate =
            rateFilter === 'all' ||
            (rateFilter === 'good' && !s.is_low) ||
            (rateFilter === 'low' && s.is_low);
        return matchesSearch && matchesRate;
    });

    const summary = attendanceData?.summary || {
        total_students: 0,
        total_sessions: 0,
        avg_attendance: 0.0,
        low_attendance_count: 0,
    };

    return (
        <Layout>
            {/* Header */}
            <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="page-title flex items-center gap-2">
                        <GraduationCap className="w-7 h-7 text-indigo-400" />
                        {isStudent ? 'My Attendance Report' : 'Attendance & Academic Reports'}
                    </h1>
                    <p className="page-subtitle">
                        {isStudent
                            ? 'Review your official attendance records, session presence, and eligibility across courses.'
                            : 'Monitor student attendance, identify at-risk students (<75%), and stream executive analytics.'}
                    </p>
                </div>

                {/* Tab Switcher (For Super Admin and HOD) */}
                {isSuperOrHOD && (
                    <div className="flex bg-white/5 p-1 rounded-xl border border-white/10 self-start md:self-auto">
                        <button
                            onClick={() => setActiveTab('attendance')}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                                activeTab === 'attendance'
                                    ? 'bg-indigo-600 text-white shadow-md'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            Course Attendance
                        </button>
                        <button
                            onClick={() => setActiveTab('hod-summary')}
                            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                                activeTab === 'hod-summary'
                                    ? 'bg-indigo-600 text-white shadow-md'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            HOD Executive Summary
                        </button>
                    </div>
                )}
            </div>

            {/* Filter Bar (Synchronized with Screen & Export) */}
            <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="glass-card p-5 mb-6 border border-white/10"
            >
                <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
                    <div className="flex items-center gap-2 text-sm font-semibold text-slate-200">
                        <Filter className="w-4 h-4 text-indigo-400" />
                        Filter Parameters
                        <span className="text-xs text-slate-500 font-normal ml-2">
                            (Applied directly to active table and streamed exports)
                        </span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={handleResetFilters}
                            className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                            title="Reset all filters"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            Reset
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-4">
                    {/* Batch */}
                    {!isStudent && (
                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Batch</label>
                            <select
                                value={filters.batch_id}
                                onChange={e => handleFilterChange('batch_id', e.target.value)}
                                className="input-field text-sm py-2"
                            >
                                <option value="">All Batches</option>
                                {batches.map(b => (
                                    <option key={b.id} value={b.id}>
                                        {b.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Section */}
                    {!isStudent && (
                        <div>
                            <label className="block text-xs font-medium text-slate-400 mb-1">Section</label>
                            <select
                                value={filters.section_id}
                                onChange={e => handleFilterChange('section_id', e.target.value)}
                                className="input-field text-sm py-2"
                            >
                                <option value="">All Sections</option>
                                {availableSections.map(s => (
                                    <option key={s.id} value={s.id}>
                                        {s.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {/* Subject */}
                    <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Subject</label>
                        <select
                            value={filters.subject_id}
                            onChange={e => handleFilterChange('subject_id', e.target.value)}
                            className="input-field text-sm py-2"
                        >
                            <option value="">All Subjects</option>
                            {subjects.map(sub => (
                                <option key={sub.id} value={sub.id}>
                                    {sub.code} - {sub.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Start Date */}
                    <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">Start Date</label>
                        <input
                            type="date"
                            value={filters.start_date}
                            onChange={e => handleFilterChange('start_date', e.target.value)}
                            className="input-field text-sm py-2"
                        />
                    </div>

                    {/* End Date */}
                    <div>
                        <label className="block text-xs font-medium text-slate-400 mb-1">End Date</label>
                        <input
                            type="date"
                            value={filters.end_date}
                            onChange={e => handleFilterChange('end_date', e.target.value)}
                            className="input-field text-sm py-2"
                        />
                    </div>
                </div>

                {/* Export Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-white/5">
                    <div className="text-xs text-slate-400 flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                        Showing records for: <span className="text-slate-200 font-medium">
                            {attendanceData?.filters?.subject_name || 'Active Selection'}
                        </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={handleExportExcel}
                            disabled={exporting !== null}
                            className="btn-secondary text-sm py-2 px-3.5 min-h-[44px] flex items-center gap-2 border-emerald-500/30 hover:border-emerald-500/50 hover:bg-emerald-500/10 text-emerald-300"
                        >
                            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                            {exporting === 'excel' ? 'Exporting...' : 'Export Excel (.xlsx)'}
                        </button>
                        <button
                            onClick={handleExportPDF}
                            disabled={exporting !== null}
                            className="btn-secondary text-sm py-2 px-3.5 min-h-[44px] flex items-center gap-2 border-rose-500/30 hover:border-rose-500/50 hover:bg-rose-500/10 text-rose-300"
                        >
                            <FileText className="w-4 h-4 text-rose-400" />
                            {exporting === 'pdf' ? 'Exporting...' : 'Export PDF (.pdf)'}
                        </button>
                    </div>
                </div>
            </motion.div>

            {/* TAB 1: ATTENDANCE REPORT */}
            {activeTab === 'attendance' && (
                <>
                    {/* KPI Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="glass-card p-4 border-l-4 border-l-indigo-500"
                        >
                            <p className="text-2xl font-bold text-indigo-400">
                                {summary.avg_attendance}%
                            </p>
                            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                                Average Attendance
                            </p>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.05 }}
                            className="glass-card p-4 border-l-4 border-l-blue-500"
                        >
                            <p className="text-2xl font-bold text-blue-400">
                                {summary.total_students}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                                {isStudent ? 'Enrolled Records' : 'Total Students'}
                            </p>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.1 }}
                            className="glass-card p-4 border-l-4 border-l-purple-500"
                        >
                            <p className="text-2xl font-bold text-purple-400">
                                {summary.total_sessions}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                                Lecture Sessions Held
                            </p>
                        </motion.div>

                        <motion.div
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.15 }}
                            className={`glass-card p-4 border-l-4 ${
                                summary.low_attendance_count > 0 ? 'border-l-rose-500 bg-rose-500/5' : 'border-l-emerald-500'
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <p className={`text-2xl font-bold ${summary.low_attendance_count > 0 ? 'text-rose-400' : 'text-emerald-400'}`}>
                                    {summary.low_attendance_count}
                                </p>
                                {summary.low_attendance_count > 0 && (
                                    <span className="badge badge-danger text-[10px] px-2 py-0.5">
                                        Action Required
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                                <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
                                Under 75% Threshold
                            </p>
                        </motion.div>
                    </div>

                    {/* Table Card */}
                    <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="glass-card overflow-hidden"
                    >
                        {/* Table Search & Threshold Filter */}
                        <div className="p-4 border-b border-white/5 flex flex-col sm:flex-row gap-3 items-center justify-between">
                            <div className="relative w-full sm:w-72">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-500" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    className="input-field pl-9 py-2 text-sm w-full"
                                    placeholder="Search by name, roll no..."
                                />
                            </div>

                            <div className="flex items-center gap-1.5 self-end sm:self-auto">
                                <span className="text-xs text-slate-400 mr-1">Eligibility:</span>
                                {[
                                    { key: 'all', label: 'All Students' },
                                    { key: 'good', label: '≥ 75% (Eligible)' },
                                    { key: 'low', label: '< 75% (At Risk)' },
                                ].map(f => (
                                    <button
                                        key={f.key}
                                        onClick={() => setRateFilter(f.key)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                                            rateFilter === f.key
                                                ? f.key === 'low'
                                                    ? 'bg-rose-600 text-white shadow-sm'
                                                    : 'bg-indigo-600 text-white shadow-sm'
                                                : 'bg-white/5 text-slate-400 hover:bg-white/10'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* On-Screen Attendance Table */}
                        <div className="overflow-x-auto">
                            {loading ? (
                                <div className="p-12 text-center text-slate-400">
                                    <div className="inline-block w-6 h-6 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mb-2" />
                                    <p>Generating attendance report...</p>
                                </div>
                            ) : (
                                <table className="data-table">
                                    <thead>
                                        <tr>
                                            <th className="w-12">#</th>
                                            <th>Roll No / ID</th>
                                            <th>Student Name</th>
                                            <th>Batch / Section</th>
                                            <th className="text-center">Present</th>
                                            <th className="text-center">Late</th>
                                            <th className="text-center">Absent</th>
                                            <th className="text-center">Total</th>
                                            <th className="w-40">Attendance Progress</th>
                                            <th className="text-right">Rate %</th>
                                            <th className="text-center">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredStudents.map((s, idx) => (
                                            <tr
                                                key={s.id || idx}
                                                className={`transition-colors ${
                                                    s.is_low
                                                        ? 'bg-rose-500/10 hover:bg-rose-500/15'
                                                        : 'hover:bg-white/[0.02]'
                                                }`}
                                            >
                                                <td className="text-slate-500 font-mono text-xs">{idx + 1}</td>
                                                <td className="font-mono text-xs text-indigo-300 font-semibold">
                                                    {s.student_id}
                                                </td>
                                                <td>
                                                    <div className="font-medium text-white">{s.name}</div>
                                                    <div className="text-[11px] text-slate-500">{s.email}</div>
                                                </td>
                                                <td className="text-xs text-slate-300">
                                                    {s.batch} - <span className="font-semibold text-slate-200">{s.section}</span>
                                                </td>
                                                <td className="text-center text-emerald-400 font-semibold">{s.present}</td>
                                                <td className="text-center text-amber-400 font-semibold">{s.late}</td>
                                                <td className="text-center text-rose-400 font-semibold">{s.absent}</td>
                                                <td className="text-center text-slate-300 font-medium">{s.total_sessions}</td>
                                                <td>
                                                    <div className="flex items-center gap-2">
                                                        <div className="flex-1 bg-white/10 rounded-full h-2 overflow-hidden">
                                                            <div
                                                                className={`h-full rounded-full transition-all duration-500 ${
                                                                    s.is_low
                                                                        ? 'bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.6)]'
                                                                        : 'bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                                                                }`}
                                                                style={{ width: `${Math.min(s.percentage, 100)}%` }}
                                                            />
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="text-right">
                                                    <span className={`font-mono font-bold ${s.is_low ? 'text-rose-400' : 'text-emerald-400'}`}>
                                                        {(s.percentage ?? 0).toFixed(1)}%
                                                    </span>
                                                </td>
                                                <td className="text-center">
                                                    {s.is_low ? (
                                                        <span className="badge badge-danger text-[10px] px-2 py-0.5 inline-flex items-center gap-1 font-semibold">
                                                            <AlertTriangle className="w-3 h-3" />
                                                            Under 75%
                                                        </span>
                                                    ) : (
                                                        <span className="badge badge-success text-[10px] px-2 py-0.5 inline-flex items-center gap-1 font-semibold">
                                                            <CheckCircle2 className="w-3 h-3" />
                                                            Eligible
                                                        </span>
                                                    )}
                                                </td>
                                            </tr>
                                        ))}

                                        {filteredStudents.length === 0 && (
                                            <tr>
                                                <td colSpan="11" className="text-center py-10 text-slate-500">
                                                    No student records match the selected filters.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            )}
                        </div>
                    </motion.div>
                </>
            )}

            {/* TAB 2: HOD EXECUTIVE SUMMARY */}
            {activeTab === 'hod-summary' && isSuperOrHOD && (
                <div className="space-y-6">
                    {/* 1. Course Attendance Breakdown */}
                    <motion.div
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="glass-card overflow-hidden"
                    >
                        <div className="p-4 border-b border-white/5 flex items-center justify-between">
                            <div>
                                <h2 className="section-title flex items-center gap-2">
                                    <BookOpen className="w-4 h-4 text-indigo-400" />
                                    Course Attendance by Batch, Section & Subject
                                </h2>
                                <p className="text-xs text-slate-400 mt-0.5">
                                    Department-wide averages and low-attendance student distribution
                                </p>
                            </div>
                        </div>

                        <div className="overflow-x-auto">
                            <table className="data-table">
                                <thead>
                                    <tr>
                                        <th>Batch</th>
                                        <th>Section</th>
                                        <th>Subject</th>
                                        <th>Lecturer</th>
                                        <th className="text-center">Enrolled</th>
                                        <th className="text-center">Sessions Held</th>
                                        <th className="text-center">Avg Attendance</th>
                                        <th className="text-center">At-Risk (&lt;75%)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {(hodData?.attendance_breakdown || []).map((row, i) => (
                                        <tr key={i} className="hover:bg-white/[0.02]">
                                            <td className="font-medium text-slate-300">{row.batch}</td>
                                            <td className="text-indigo-300 font-semibold">{row.section}</td>
                                            <td className="text-white">{row.subject}</td>
                                            <td className="text-slate-400 text-xs">{row.lecturer}</td>
                                            <td className="text-center font-medium">{row.enrolled_students}</td>
                                            <td className="text-center font-medium">{row.sessions_held}</td>
                                            <td className="text-center">
                                                <span
                                                    className={`badge ${
                                                        (row.avg_attendance_pct ?? row.avg_attendance ?? 0) >= 75 ? 'badge-success' : 'badge-danger'
                                                    }`}
                                                >
                                                    {(row.avg_attendance_pct ?? row.avg_attendance ?? 0).toFixed(1)}%
                                                </span>
                                            </td>
                                            <td className="text-center">
                                                {row.low_attendance_students > 0 ? (
                                                    <span className="badge badge-danger text-xs font-semibold">
                                                        {row.low_attendance_students} students
                                                    </span>
                                                ) : (
                                                    <span className="text-emerald-400 text-xs">0</span>
                                                )}
                                            </td>
                                        </tr>
                                    ))}

                                    {(hodData?.attendance_breakdown || []).length === 0 && (
                                        <tr>
                                            <td colSpan="8" className="text-center py-6 text-slate-500">
                                                No course attendance records recorded for this filter range.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </motion.div>

                    {/* 2. Equipment Utilization & Top Booked Items */}
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {/* Equipment Stat KPI Cards */}
                        <div className="glass-card p-5 space-y-4">
                            <h2 className="section-title flex items-center gap-2">
                                <Package className="w-4 h-4 text-blue-400" />
                                Equipment Utilization
                            </h2>
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <p className="text-xs text-slate-400">Total Units</p>
                                    <p className="text-xl font-bold text-white mt-1">
                                        {hodData?.equipment_stats?.total_units || 0}
                                    </p>
                                </div>
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <p className="text-xs text-slate-400">Available Units</p>
                                    <p className="text-xl font-bold text-emerald-400 mt-1">
                                        {hodData?.equipment_stats?.available_units || 0}
                                    </p>
                                </div>
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <p className="text-xs text-slate-400">Total Bookings</p>
                                    <p className="text-xl font-bold text-indigo-400 mt-1">
                                        {hodData?.equipment_stats?.total_bookings || 0}
                                    </p>
                                </div>
                                <div className="p-3 bg-white/5 rounded-xl border border-white/5">
                                    <p className="text-xs text-slate-400">Approved</p>
                                    <p className="text-xl font-bold text-teal-400 mt-1">
                                        {hodData?.equipment_stats?.approved_bookings || 0}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Top Booked Equipment Table */}
                        <div className="lg:col-span-2 glass-card overflow-hidden">
                            <div className="p-4 border-b border-white/5">
                                <h3 className="text-sm font-semibold text-slate-200">
                                    Top Requested Lab Equipment
                                </h3>
                            </div>
                            <div className="overflow-x-auto max-h-60 overflow-y-auto">
                                <table className="data-table text-xs">
                                    <thead>
                                        <tr>
                                            <th>Item Name</th>
                                            <th>Category</th>
                                            <th>Available / Total</th>
                                            <th className="text-center">Bookings</th>
                                            <th className="text-center">Approved</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(hodData?.equipment_stats?.top_equipment || []).map((eq, i) => (
                                            <tr key={eq.id || i}>
                                                <td className="font-medium text-white">{eq.name}</td>
                                                <td className="text-slate-400">{eq.category}</td>
                                                <td>{eq.available_qty} / {eq.total_qty}</td>
                                                <td className="text-center font-bold text-indigo-400">{eq.total_bookings}</td>
                                                <td className="text-center text-emerald-400">{eq.approved_bookings}</td>
                                            </tr>
                                        ))}
                                        {(hodData?.equipment_stats?.top_equipment || []).length === 0 && (
                                            <tr>
                                                <td colSpan="5" className="text-center py-4 text-slate-500">
                                                    No equipment bookings logged yet.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    {/* 3. Library Statistics: Most-Borrowed Books & Overdue Loans */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        {/* Most Borrowed Books */}
                        <div className="glass-card overflow-hidden">
                            <div className="p-4 border-b border-white/5">
                                <h2 className="section-title flex items-center gap-2">
                                    <BookOpen className="w-4 h-4 text-purple-400" />
                                    Most Borrowed Library Books
                                </h2>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="data-table text-xs">
                                    <thead>
                                        <tr>
                                            <th>Title</th>
                                            <th>Author</th>
                                            <th>Copies Available</th>
                                            <th className="text-center">Times Borrowed</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(hodData?.library_stats?.most_borrowed_books || []).map((b, i) => (
                                            <tr key={b.id || i}>
                                                <td className="font-medium text-white">{b.title}</td>
                                                <td className="text-slate-400">{b.author}</td>
                                                <td>{b.available_copies} / {b.total_copies}</td>
                                                <td className="text-center font-bold text-purple-400">{b.times_borrowed}</td>
                                            </tr>
                                        ))}
                                        {(hodData?.library_stats?.most_borrowed_books || []).length === 0 && (
                                            <tr>
                                                <td colSpan="4" className="text-center py-4 text-slate-500">
                                                    No book loans recorded.
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>

                        {/* Overdue Loans & Accrued Fines */}
                        <div className="glass-card overflow-hidden border border-rose-500/20">
                            <div className="p-4 border-b border-white/5 flex items-center justify-between bg-rose-500/5">
                                <div>
                                    <h2 className="section-title flex items-center gap-2 text-rose-300">
                                        <Clock className="w-4 h-4 text-rose-400" />
                                        Overdue Loans & Fines (Rs. 5/day)
                                    </h2>
                                    <p className="text-[11px] text-slate-400 mt-0.5">
                                        Total Fines Accrued: <span className="font-bold text-amber-400">Rs. {hodData?.library_stats?.total_fines_accrued || 0}</span>
                                    </p>
                                </div>
                                <span className="badge badge-danger text-xs">
                                    {hodData?.library_stats?.overdue_count || 0} Overdue
                                </span>
                            </div>
                            <div className="overflow-x-auto max-h-72 overflow-y-auto">
                                <table className="data-table text-xs">
                                    <thead>
                                        <tr>
                                            <th>Student</th>
                                            <th>Book Title</th>
                                            <th>Due Date</th>
                                            <th className="text-center">Days Late</th>
                                            <th className="text-right">Fine</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {(hodData?.library_stats?.overdue_loans || []).map((loan, i) => (
                                            <tr key={loan.loan_id || i} className="bg-rose-500/5 hover:bg-rose-500/10">
                                                <td>
                                                    <div className="font-medium text-white">{loan.student_name}</div>
                                                    <div className="text-[10px] text-slate-400 font-mono">{loan.student_roll_no}</div>
                                                </td>
                                                <td className="text-slate-300">{loan.book_title}</td>
                                                <td className="text-slate-400 font-mono text-[11px]">{loan.due_date}</td>
                                                <td className="text-center font-bold text-rose-400">{loan.days_overdue} d</td>
                                                <td className="text-right font-mono font-bold text-amber-400">
                                                    Rs. {loan.fine_amount}
                                                </td>
                                            </tr>
                                        ))}
                                        {(hodData?.library_stats?.overdue_loans || []).length === 0 && (
                                            <tr>
                                                <td colSpan="5" className="text-center py-6 text-emerald-400">
                                                    All library loans are currently returned or on-time!
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </Layout>
    );
}
