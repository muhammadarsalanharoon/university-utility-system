import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import {
    Plus, Calendar, Users, QrCode, Clock, CheckCircle2, X, Loader2, Copy,
    Check, Play, Eye, AlertTriangle, ShieldAlert, CheckCheck, XCircle,
    UserCheck, MapPin, Smartphone, RefreshCw, Sparkles, LayoutList, CalendarDays
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import Layout from '../../components/Layout';
import { attendanceService, academicService } from '../../services';

const badgeMap = {
    active: 'badge-success',
    upcoming: 'badge-info',
    ended: 'badge-gray'
};

export default function SessionManagement() {
    const { user } = useAuth();
    const [sessions, setSessions] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [batches, setBatches] = useState([]);
    const [sections, setSections] = useState([]);
    const [loading, setLoading] = useState(true);
    const [viewMode, setViewMode] = useState('table'); // 'table' | 'calendar'
    const [isMobile, setIsMobile] = useState(
        typeof window !== 'undefined' ? window.innerWidth < 768 : false
    );

    useEffect(() => {
        const handleResize = () => setIsMobile(window.innerWidth < 768);
        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    // Create session modal state
    const [showModal, setShowModal] = useState(false);
    const [createLoading, setCreateLoading] = useState(false);
    const [form, setForm] = useState({
        subject_id: '',
        batch_id: '',
        section_id: '',
        type: 'lecture',
        room: 'Lab 1',
        date: new Date().toISOString().split('T')[0],
        start_time: '09:00',
        end_time: '10:30',
        geo_lat: 34.124500,
        geo_lng: 72.468800
    });

    // QR modal state
    const [qrModal, setQrModal] = useState(null);
    const [qrData, setQrData] = useState(null);
    const [qrCountdown, setQrCountdown] = useState(20);
    const [qrRefreshing, setQrRefreshing] = useState(false);
    const [copied, setCopied] = useState(false);
    const qrIntervalRef = useRef(null);
    const countdownIntervalRef = useRef(null);

    // Attendee & Review modal state
    const [attendeeModal, setAttendeeModal] = useState(null);
    const [attendeeTab, setAttendeeTab] = useState('attendees'); // 'attendees' | 'needs_review' | 'manual'
    const [attendees, setAttendees] = useState([]);
    const [needsReviewList, setNeedsReviewList] = useState([]);
    const [attendeesLoading, setAttendeesLoading] = useState(false);
    const [reviewActionLoading, setReviewActionLoading] = useState(false);
    const [manualForm, setManualForm] = useState({ student_id: '', status: 'present', reason: '' });
    const [manualSubmitting, setManualSubmitting] = useState(false);

    // Initial load
    useEffect(() => {
        loadData();
    }, []);

    // Close open modals on Escape key
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                setShowModal(false);
                setAttendeeModal(null);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [sessList, subjList, batchList, secList] = await Promise.allSettled([
                attendanceService.listSessions(),
                academicService.getSubjects(),
                academicService.getBatches(),
                academicService.getSections()
            ]);

            if (sessList.status === 'fulfilled') setSessions(sessList.value || []);
            if (subjList.status === 'fulfilled') {
                setSubjects(subjList.value || []);
                if (subjList.value?.length > 0 && !form.subject_id) {
                    setForm(f => ({ ...f, subject_id: subjList.value[0].id }));
                }
            }
            if (batchList.status === 'fulfilled') setBatches(batchList.value || []);
            if (secList.status === 'fulfilled') setSections(secList.value || []);
        } catch (err) {
            console.error("Error loading session data:", err);
            toast.error("Failed to load sessions");
        } finally {
            setLoading(false);
        }
    };

    // --- QR Modal Logic (Auto-refresh every 20s, 30s TTL) ---
    const fetchSessionQR = async (sessionId) => {
        setQrRefreshing(true);
        try {
            const data = await attendanceService.getSessionQR(sessionId);
            setQrData(data);
            setQrCountdown(20);
        } catch (err) {
            console.error("Error fetching session QR:", err);
            toast.error("Failed to generate signed QR token");
        } finally {
            setQrRefreshing(false);
        }
    };

    const handleOpenQR = (session) => {
        setQrModal(session);
        setQrData(null);
        setQrCountdown(20);
        fetchSessionQR(session.id);
    };

    const handleCloseQR = () => {
        setQrModal(null);
        setQrData(null);
        if (qrIntervalRef.current) clearInterval(qrIntervalRef.current);
        if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
    };

    useEffect(() => {
        if (!qrModal) return;

        // 1-second interval to update countdown
        countdownIntervalRef.current = setInterval(() => {
            setQrCountdown(prev => {
                if (prev <= 1) {
                    fetchSessionQR(qrModal.id);
                    return 20;
                }
                return prev - 1;
            });
        }, 1000);

        return () => {
            if (countdownIntervalRef.current) clearInterval(countdownIntervalRef.current);
        };
    }, [qrModal]);

    const copyToken = () => {
        if (!qrData?.qr_token) return;
        navigator.clipboard.writeText(qrData.qr_token);
        setCopied(true);
        toast.success("Signed QR token copied to clipboard!");
        setTimeout(() => setCopied(false), 2000);
    };

    // --- Attendee & Review Modal Logic ---
    const handleOpenAttendees = async (session) => {
        setAttendeeModal(session);
        setAttendeeTab('attendees');
        loadSessionAttendees(session.id);
    };

    const loadSessionAttendees = async (sessionId) => {
        setAttendeesLoading(true);
        try {
            const [attList, reviewList] = await Promise.all([
                attendanceService.getSessionAttendances(sessionId),
                attendanceService.getNeedsReview(sessionId)
            ]);
            setAttendees(attList || []);
            setNeedsReviewList(reviewList || []);
        } catch (err) {
            console.error("Error loading attendees:", err);
            toast.error("Failed to load session attendance records");
        } finally {
            setAttendeesLoading(false);
        }
    };

    const handleReviewAction = async (attendanceId, action) => {
        setReviewActionLoading(true);
        try {
            await attendanceService.reviewAttendance(attendanceId, action, `Lecturer ${action}ed from session dashboard`);
            toast.success(`Attendance successfully ${action === 'approve' ? 'approved (Present)' : 'rejected (Absent)'}!`);
            if (attendeeModal) {
                await loadSessionAttendees(attendeeModal.id);
            }
        } catch (err) {
            toast.error(err.response?.data?.detail || "Action failed");
        } finally {
            setReviewActionLoading(false);
        }
    };

    const handleManualMark = async (e) => {
        e.preventDefault();
        if (!manualForm.student_id || !manualForm.reason.trim()) {
            toast.error("Please specify a student ID and a mandatory justification reason");
            return;
        }

        setManualSubmitting(true);
        try {
            await attendanceService.manualMark(attendeeModal.id, {
                student_id: parseInt(manualForm.student_id),
                status: manualForm.status,
                reason: manualForm.reason.trim()
            });
            toast.success("Manual attendance entry recorded and logged to audit trail!");
            setManualForm({ student_id: '', status: 'present', reason: '' });
            await loadSessionAttendees(attendeeModal.id);
            setAttendeeTab('attendees');
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to mark manual attendance");
        } finally {
            setManualSubmitting(false);
        }
    };

    // --- Create Session Handler ---
    const handleCreate = async (e) => {
        e.preventDefault();
        setCreateLoading(true);

        try {
            const startDateTime = new Date(`${form.date}T${form.start_time}:00`).toISOString();
            const endDateTime = new Date(`${form.date}T${form.end_time}:00`).toISOString();

            const payload = {
                subject_id: parseInt(form.subject_id),
                batch_id: form.batch_id ? parseInt(form.batch_id) : null,
                section_id: form.section_id ? parseInt(form.section_id) : null,
                type: form.type,
                date: new Date(form.date).toISOString(),
                start_time: startDateTime,
                end_time: endDateTime,
                room: form.room,
                geo_lat: parseFloat(form.geo_lat) || 34.124500,
                geo_lng: parseFloat(form.geo_lng) || 72.468800
            };

            const created = await attendanceService.createSession(payload);
            toast.success("Session created with signed QR attendance!");
            setShowModal(false);
            setSessions(prev => [created, ...prev]);
        } catch (err) {
            toast.error(err.response?.data?.detail || "Failed to create session");
        } finally {
            setCreateLoading(false);
        }
    };

    const getSessionStatus = (session) => {
        const now = new Date();
        const start = new Date(session.start_time);
        const end = new Date(session.end_time);
        if (now < start) return 'upcoming';
        if (now > end) return 'ended';
        return 'active';
    };

    const calendarEvents = sessions.map(s => {
        const subj = subjects.find(sub => sub.id === s.subject_id);
        const status = getSessionStatus(s);
        return {
            id: String(s.id),
            title: `${subj?.name || 'Session'} (${s.room || 'Room'})`,
            start: s.start_time,
            end: s.end_time,
            backgroundColor: status === 'active' ? '#10b981' : (status === 'upcoming' ? '#6366f1' : '#64748b'),
            borderColor: status === 'active' ? '#059669' : (status === 'upcoming' ? '#4f46e5' : '#475569'),
            extendedProps: s
        };
    });

    return (
        <Layout>
            <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="page-title text-xl sm:text-2xl">Session Management</h1>
                    <p className="page-subtitle text-xs sm:text-sm">Create sessions, present short-lived anti-cheat QR codes, and review flagged scans</p>
                </div>
                {(user?.role === 'lecturer' || user?.role === 'super_admin' || user?.role === 'hod') && (
                    <button onClick={() => setShowModal(true)} className="btn-primary flex items-center justify-center gap-2 min-h-[44px]">
                        <Plus className="w-4 h-4" /> New Session
                    </button>
                )}
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 mb-6">
                {[
                    { label: 'Total Sessions', value: sessions.length, color: 'text-indigo-400' },
                    { label: 'Active Now', value: sessions.filter(s => getSessionStatus(s) === 'active').length, color: 'text-emerald-400' },
                    { label: 'Upcoming', value: sessions.filter(s => getSessionStatus(s) === 'upcoming').length, color: 'text-blue-400' },
                ].map(s => (
                    <div key={s.label} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-slate-400 mt-0.5">{s.label}</p>
                    </div>
                ))}
            </div>

            {/* Sessions Table & Calendar View */}
            <div className="glass-card overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-white/5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="section-title text-sm sm:text-base">All Lecture & Lab Sessions</p>
                        <p className="text-xs text-slate-500">Live sessions auto-rotate signed 30s tokens every 20s to prevent cheating</p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                        {/* View Mode Switcher */}
                        <div className="flex items-center bg-white/5 p-1 rounded-xl border border-white/10">
                            <button
                                onClick={() => setViewMode('table')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all min-h-[36px] ${
                                    viewMode === 'table' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                <LayoutList className="w-3.5 h-3.5" />
                                Table View
                            </button>
                            <button
                                onClick={() => setViewMode('calendar')}
                                className={`px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-all min-h-[36px] ${
                                    viewMode === 'calendar' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
                                }`}
                            >
                                <CalendarDays className="w-3.5 h-3.5" />
                                Calendar View
                            </button>
                        </div>

                        <button onClick={loadData} className="btn-secondary text-xs flex items-center gap-1.5 py-1.5 px-3 min-h-[36px]">
                            <RefreshCw className="w-3.5 h-3.5" /> Refresh
                        </button>
                    </div>
                </div>

                {loading ? (
                    <div className="p-12 text-center text-slate-400">
                        <Loader2 className="w-8 h-8 animate-spin mx-auto mb-2 text-indigo-400" />
                        <p className="text-xs">Loading sessions...</p>
                    </div>
                ) : sessions.length === 0 ? (
                    <div className="p-12 text-center text-slate-500 text-xs">
                        No sessions found. Create a session to start tracking attendance.
                    </div>
                ) : viewMode === 'calendar' ? (
                    <div className="p-3 sm:p-5">
                        <FullCalendar
                            plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
                            initialView={isMobile ? 'listWeek' : 'timeGridWeek'}
                            headerToolbar={{
                                left: 'prev,next today',
                                center: 'title',
                                right: isMobile ? 'listWeek,timeGridDay' : 'dayGridMonth,timeGridWeek,timeGridDay'
                            }}
                            events={calendarEvents}
                            eventClick={(info) => {
                                const s = sessions.find(sess => sess.id === parseInt(info.event.id, 10));
                                if (s) openQR(s);
                            }}
                            height="auto"
                        />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>Subject / Session</th>
                                    <th>Target Batch & Section</th>
                                    <th>Room & Coordinates</th>
                                    <th>Date & Schedule</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {sessions.map((s, i) => {
                                    const sessStatus = getSessionStatus(s);
                                    const subj = subjects.find(sub => sub.id === s.subject_id);
                                    const bch = batches.find(b => b.id === s.batch_id);
                                    const sec = sections.find(sc => sc.id === s.section_id);

                                    return (
                                        <motion.tr key={s.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: i * 0.04 }}>
                                            <td>
                                                <p className="font-semibold text-white">{subj?.name || `Subject #${s.subject_id}`}</p>
                                                <span className="text-[10px] uppercase font-mono text-indigo-400 tracking-wider">
                                                    {s.type} · ID #{s.id}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="text-xs">
                                                    {bch ? <p className="text-slate-300 font-medium">{bch.name}</p> : <span className="text-slate-500 italic">All Batches</span>}
                                                    {sec ? <span className="text-indigo-400 font-semibold">Section {sec.name}</span> : <span className="text-slate-500 text-[11px]">All Sections</span>}
                                                </div>
                                            </td>
                                            <td>
                                                <p className="text-slate-300 text-xs font-medium">{s.room || 'General Room'}</p>
                                                {s.geo_lat ? (
                                                    <span className="text-[10px] text-slate-500 flex items-center gap-1 font-mono">
                                                        <MapPin className="w-2.5 h-2.5 text-indigo-400" />
                                                        {s.geo_lat.toFixed(4)}, {s.geo_lng.toFixed(4)}
                                                    </span>
                                                ) : (
                                                    <span className="text-[10px] text-slate-500">No Geofence</span>
                                                )}
                                            </td>
                                            <td>
                                                <p className="text-slate-300 text-xs">{new Date(s.date).toLocaleDateString()}</p>
                                                <p className="text-[11px] text-slate-500">
                                                    {new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} – {new Date(s.end_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                </p>
                                            </td>
                                            <td>
                                                <span className={`badge ${badgeMap[sessStatus]} capitalize`}>
                                                    {sessStatus}
                                                </span>
                                            </td>
                                            <td>
                                                <div className="flex items-center gap-1.5">
                                                    {/* Show Live QR Button */}
                                                    <button
                                                        onClick={() => handleOpenQR(s)}
                                                        className="btn-icon text-indigo-400 hover:bg-indigo-500/10"
                                                        title="Display Anti-Cheat QR Code"
                                                    >
                                                        <QrCode className="w-4 h-4" />
                                                    </button>

                                                    {/* Attendees & Review Button */}
                                                    <button
                                                        onClick={() => handleOpenAttendees(s)}
                                                        className="btn-icon text-emerald-400 hover:bg-emerald-500/10"
                                                        title="View Attendees & Needs Review"
                                                    >
                                                        <Users className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </motion.tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* --- LIVE ANTI-CHEAT QR CODE MODAL --- */}
            <AnimatePresence>
                {qrModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
                        onClick={(e) => e.target === e.currentTarget && handleCloseQR()}
                    >
                        <motion.div
                            initial={{ scale: 0.92, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.92, y: 20 }}
                            className="glass-card w-full max-w-sm p-6 text-center border-indigo-500/30 relative"
                        >
                            <div className="flex items-center justify-between mb-3">
                                <div className="text-left">
                                    <h3 className="text-base font-bold text-white flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4 text-indigo-400" />
                                        <span>Anti-Cheat QR Code</span>
                                    </h3>
                                    <p className="text-[11px] text-slate-400">Rotates every 20s · Valid for 30s</p>
                                </div>
                                <button onClick={handleCloseQR} className="btn-icon">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Session Information */}
                            <div className="mb-4 bg-indigo-500/10 border border-indigo-500/20 py-1.5 px-3 rounded-lg text-xs">
                                <span className="font-semibold text-indigo-300">Room: {qrModal.room || 'General'}</span>
                                <span className="text-slate-400"> · Session #{qrModal.id}</span>
                            </div>

                            {/* QR Display with Countdown Ring */}
                            <div className="relative mx-auto mb-4 w-52 h-52 bg-white rounded-2xl p-2 flex items-center justify-center shadow-2xl">
                                {qrData?.qr_code ? (
                                    <img
                                        src={qrData.qr_code}
                                        alt="Session Attendance QR"
                                        className="w-full h-full object-contain"
                                    />
                                ) : (
                                    <div className="flex flex-col items-center justify-center text-slate-800">
                                        <Loader2 className="w-8 h-8 animate-spin mb-2 text-indigo-600" />
                                        <p className="text-xs font-medium">Generating Token...</p>
                                    </div>
                                )}

                                {qrRefreshing && (
                                    <div className="absolute inset-0 bg-white/70 backdrop-blur-xs rounded-2xl flex items-center justify-center">
                                        <div className="flex items-center gap-2 text-xs font-bold text-indigo-600">
                                            <div className="w-3.5 h-3.5 border-2 border-indigo-600/30 border-t-indigo-600 rounded-full animate-spin" />
                                            <span>Rotating...</span>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Countdown bar */}
                            <div className="mb-4">
                                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-400 mb-1.5">
                                    <span className="flex items-center gap-1">
                                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                        Live Signed Token
                                    </span>
                                    <span className={qrCountdown <= 5 ? "text-amber-400 font-bold" : "text-indigo-400"}>
                                        Next rotation in: {qrCountdown}s
                                    </span>
                                </div>
                                <div className="w-full bg-white/10 rounded-full h-1.5 overflow-hidden">
                                    <div
                                        className={`h-full transition-all duration-1000 ${
                                            qrCountdown <= 5 ? 'bg-amber-400' : 'bg-gradient-to-r from-indigo-500 to-purple-500'
                                        }`}
                                        style={{ width: `${(qrCountdown / 20) * 100}%` }}
                                    />
                                </div>
                            </div>

                            {/* Copy manual token button */}
                            <button
                                onClick={copyToken}
                                disabled={!qrData?.qr_token}
                                className="btn-secondary w-full text-xs py-2 flex items-center justify-center gap-2"
                            >
                                {copied ? (
                                    <><Check className="w-3.5 h-3.5 text-emerald-400" /> <span>Token Copied!</span></>
                                ) : (
                                    <><Copy className="w-3.5 h-3.5" /> <span>Copy Signed Token (For Testing)</span></>
                                )}
                            </button>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* --- ATTENDEE & NEEDS REVIEW MODAL --- */}
            <AnimatePresence>
                {attendeeModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
                        onClick={(e) => e.target === e.currentTarget && setAttendeeModal(null)}
                    >
                        <motion.div
                            initial={{ scale: 0.94, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.94, y: 20 }}
                            className="glass-card w-full max-w-2xl p-6 max-h-[85vh] flex flex-col border-indigo-500/20"
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between mb-4 pb-3 border-b border-white/5">
                                <div>
                                    <h3 className="text-lg font-bold text-white flex items-center gap-2">
                                        <Users className="w-5 h-5 text-indigo-400" />
                                        <span>Session Attendance & Review</span>
                                    </h3>
                                    <p className="text-xs text-slate-400">
                                        Session #{attendeeModal.id} · Room {attendeeModal.room || 'General'}
                                    </p>
                                </div>
                                <button onClick={() => setAttendeeModal(null)} className="btn-icon">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            {/* Modal Tabs */}
                            <div className="flex gap-2 mb-4 border-b border-white/5 pb-2">
                                <button
                                    onClick={() => setAttendeeTab('attendees')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                        attendeeTab === 'attendees'
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                                    }`}
                                >
                                    All Attendees ({attendees.length})
                                </button>
                                <button
                                    onClick={() => setAttendeeTab('needs_review')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center gap-1.5 ${
                                        attendeeTab === 'needs_review'
                                            ? 'bg-amber-600 text-white'
                                            : needsReviewList.length > 0
                                                ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                                                : 'text-slate-400 hover:text-white hover:bg-white/5'
                                    }`}
                                >
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    <span>Needs Review</span>
                                    {needsReviewList.length > 0 && (
                                        <span className="bg-amber-400 text-black text-[10px] font-bold px-1.5 rounded-full">
                                            {needsReviewList.length}
                                        </span>
                                    )}
                                </button>
                                <button
                                    onClick={() => setAttendeeTab('manual')}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                        attendeeTab === 'manual'
                                            ? 'bg-indigo-600 text-white'
                                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                                    }`}
                                >
                                    + Manual Marking
                                </button>
                            </div>

                            {/* Modal Tab Content */}
                            <div className="flex-1 overflow-y-auto pr-1">
                                {attendeesLoading ? (
                                    <div className="p-8 text-center text-slate-400">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-indigo-400" />
                                        <p className="text-xs">Loading records...</p>
                                    </div>
                                ) : (
                                    <>
                                        {/* TAB 1: ALL ATTENDEES */}
                                        {attendeeTab === 'attendees' && (
                                            attendees.length === 0 ? (
                                                <div className="p-8 text-center text-slate-500 text-xs">
                                                    No attendance recorded yet for this session.
                                                </div>
                                            ) : (
                                                <div className="space-y-2">
                                                    {attendees.map(att => (
                                                        <div key={att.id} className="glass-card p-3 flex items-center justify-between text-xs border-white/5">
                                                            <div>
                                                                <p className="font-semibold text-white">{att.student_name || `Student #${att.student_id}`}</p>
                                                                <p className="text-[11px] text-slate-400 font-mono">
                                                                    Roll: {att.student_roll_no || 'N/A'} · Time: {new Date(att.marked_at).toLocaleTimeString()}
                                                                </p>
                                                                {att.manual_reason && (
                                                                    <p className="text-[10px] text-indigo-300 mt-0.5 italic">
                                                                        Note: {att.manual_reason}
                                                                    </p>
                                                                )}
                                                            </div>
                                                            <div className="text-right">
                                                                <span className={`badge ${
                                                                    att.status === 'present' ? 'badge-success' :
                                                                    att.status === 'late' ? 'badge-warning' :
                                                                    att.status === 'needs_review' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                                                                    'badge-danger'
                                                                } capitalize`}>
                                                                    {att.status.replace('_', ' ')}
                                                                </span>
                                                                <p className="text-[10px] text-slate-500 mt-1 uppercase font-mono">
                                                                    {att.method}
                                                                </p>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )
                                        )}

                                        {/* TAB 2: NEEDS REVIEW */}
                                        {attendeeTab === 'needs_review' && (
                                            needsReviewList.length === 0 ? (
                                                <div className="p-8 text-center text-slate-400 text-xs flex flex-col items-center">
                                                    <CheckCircle2 className="w-8 h-8 text-emerald-400 mb-2" />
                                                    <p className="font-semibold text-slate-300">Clean Session</p>
                                                    <p className="text-[11px] text-slate-500 mt-0.5">No suspicious scans or device collisions detected.</p>
                                                </div>
                                            ) : (
                                                <div className="space-y-3">
                                                    <p className="text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 p-2.5 rounded-xl">
                                                        These student scans were flagged by the anti-cheat engine due to low GPS accuracy or device ID collisions.
                                                    </p>

                                                    {needsReviewList.map(record => (
                                                        <div key={record.id} className="glass-card p-3.5 border-amber-500/30 text-xs">
                                                            <div className="flex items-start justify-between mb-2">
                                                                <div>
                                                                    <p className="font-bold text-white text-sm">{record.student_name || `Student #${record.student_id}`}</p>
                                                                    <p className="text-[11px] text-slate-400 font-mono">Roll: {record.student_roll_no || 'N/A'}</p>
                                                                </div>
                                                                <span className="bg-amber-500/20 border border-amber-500/40 text-amber-300 px-2 py-0.5 rounded-full text-[10px] font-bold">
                                                                    Flagged for Review
                                                                </span>
                                                            </div>

                                                            {/* Flag Reason */}
                                                            <div className="mb-2.5 bg-black/40 p-2 rounded-lg border border-amber-500/20 text-amber-200 text-[11px]">
                                                                <strong>Reason:</strong> {record.review_reason || 'Anti-cheat telemetry check failed'}
                                                            </div>

                                                            {/* Telemetry metadata */}
                                                            <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400 mb-3 bg-white/5 p-2 rounded-lg font-mono">
                                                                <div>Distance: {record.distance !== null ? `${record.distance}m` : 'N/A'}</div>
                                                                <div>Accuracy: {record.gps_accuracy !== null ? `±${record.gps_accuracy}m` : 'N/A'}</div>
                                                                <div>IP: {record.ip_address || 'unknown'}</div>
                                                                <div className="truncate">Device: {record.device_id || 'unknown'}</div>
                                                            </div>

                                                            {/* Action buttons */}
                                                            <div className="flex gap-2">
                                                                <button
                                                                    onClick={() => handleReviewAction(record.id, 'approve')}
                                                                    disabled={reviewActionLoading}
                                                                    className="btn-primary py-1.5 flex-1 flex items-center justify-center gap-1 text-xs bg-emerald-600 hover:bg-emerald-500"
                                                                >
                                                                    <CheckCheck className="w-3.5 h-3.5" /> Approve (Present)
                                                                </button>
                                                                <button
                                                                    onClick={() => handleReviewAction(record.id, 'reject')}
                                                                    disabled={reviewActionLoading}
                                                                    className="btn-secondary py-1.5 flex-1 flex items-center justify-center gap-1 text-xs text-red-400 border-red-500/30 hover:bg-red-500/10"
                                                                >
                                                                    <XCircle className="w-3.5 h-3.5" /> Reject (Absent)
                                                                </button>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )
                                        )}

                                        {/* TAB 3: MANUAL MARKING */}
                                        {attendeeTab === 'manual' && (
                                            <form onSubmit={handleManualMark} className="space-y-3.5">
                                                <p className="text-[11px] text-slate-400 leading-relaxed">
                                                    Manual adjustments require a mandatory reason and are recorded permanently in the system audit log.
                                                </p>

                                                <div>
                                                    <label className="input-label text-xs">Student Database ID</label>
                                                    <input
                                                        type="number"
                                                        value={manualForm.student_id}
                                                        onChange={e => setManualForm(f => ({ ...f, student_id: e.target.value }))}
                                                        placeholder="e.g. 5"
                                                        className="input-field text-xs"
                                                        required
                                                    />
                                                </div>

                                                <div>
                                                    <label className="input-label text-xs">Attendance Status</label>
                                                    <select
                                                        value={manualForm.status}
                                                        onChange={e => setManualForm(f => ({ ...f, status: e.target.value }))}
                                                        className="input-field text-xs"
                                                    >
                                                        <option value="present">Present</option>
                                                        <option value="late">Late</option>
                                                        <option value="absent">Absent</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="input-label text-xs">Mandatory Justification Reason</label>
                                                    <textarea
                                                        value={manualForm.reason}
                                                        onChange={e => setManualForm(f => ({ ...f, reason: e.target.value }))}
                                                        placeholder="Provide the reason for this manual override (e.g. Medical excuse certificate verified, Phone battery died)..."
                                                        className="input-field text-xs h-20 resize-none"
                                                        required
                                                    />
                                                </div>

                                                <button
                                                    type="submit"
                                                    disabled={manualSubmitting}
                                                    className="btn-primary w-full py-2 text-xs flex items-center justify-center gap-2"
                                                >
                                                    {manualSubmitting ? (
                                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                    ) : (
                                                        <UserCheck className="w-3.5 h-3.5" />
                                                    )}
                                                    <span>Record Manual Attendance</span>
                                                </button>
                                            </form>
                                        )}
                                    </>
                                )}
                            </div>

                            <div className="mt-4 pt-3 border-t border-white/5 flex justify-end">
                                <button onClick={() => setAttendeeModal(null)} className="btn-secondary text-xs px-4">
                                    Close
                                </button>
                            </div>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* --- CREATE SESSION MODAL --- */}
            <AnimatePresence>
                {showModal && (
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md"
                        onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
                    >
                        <motion.div
                            initial={{ scale: 0.92, y: 20 }}
                            animate={{ scale: 1, y: 0 }}
                            exit={{ scale: 0.92, y: 20 }}
                            className="glass-card w-full max-w-md p-6"
                        >
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-base font-bold text-white flex items-center gap-2">
                                    <Plus className="w-4 h-4 text-indigo-400" />
                                    <span>Create New Class Session</span>
                                </h3>
                                <button onClick={() => setShowModal(false)} className="btn-icon">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleCreate} className="space-y-3.5 text-xs">
                                <div>
                                    <label className="input-label">Subject</label>
                                    <select
                                        value={form.subject_id}
                                        onChange={e => setForm(f => ({ ...f, subject_id: e.target.value }))}
                                        className="input-field"
                                        required
                                    >
                                        <option value="">Select subject...</option>
                                        {subjects.map(s => (
                                            <option key={s.id} value={s.id}>{s.name} ({s.code})</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="input-label">Target Batch (Optional)</label>
                                        <select
                                            value={form.batch_id}
                                            onChange={e => setForm(f => ({ ...f, batch_id: e.target.value }))}
                                            className="input-field"
                                        >
                                            <option value="">All Batches</option>
                                            {batches.map(b => (
                                                <option key={b.id} value={b.id}>{b.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="input-label">Section (Optional)</label>
                                        <select
                                            value={form.section_id}
                                            onChange={e => setForm(f => ({ ...f, section_id: e.target.value }))}
                                            className="input-field"
                                        >
                                            <option value="">All Sections</option>
                                            {sections.map(sc => (
                                                <option key={sc.id} value={sc.id}>{sc.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="input-label">Room</label>
                                        <input
                                            value={form.room}
                                            onChange={e => setForm(f => ({ ...f, room: e.target.value }))}
                                            className="input-field"
                                            placeholder="e.g. Lab 204"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">Session Type</label>
                                        <select
                                            value={form.type}
                                            onChange={e => setForm(f => ({ ...f, type: e.target.value }))}
                                            className="input-field"
                                        >
                                            <option value="lecture">Lecture</option>
                                            <option value="lab">Lab</option>
                                            <option value="exam">Exam</option>
                                            <option value="tutorial">Tutorial</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="input-label">Date</label>
                                    <input
                                        type="date"
                                        value={form.date}
                                        onChange={e => setForm(f => ({ ...f, date: e.target.value }))}
                                        className="input-field"
                                        required
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="input-label">Start Time</label>
                                        <input
                                            type="time"
                                            value={form.start_time}
                                            onChange={e => setForm(f => ({ ...f, start_time: e.target.value }))}
                                            className="input-field"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="input-label">End Time</label>
                                        <input
                                            type="time"
                                            value={form.end_time}
                                            onChange={e => setForm(f => ({ ...f, end_time: e.target.value }))}
                                            className="input-field"
                                            required
                                        />
                                    </div>
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <button type="button" onClick={() => setShowModal(false)} className="btn-secondary flex-1">
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={createLoading || !form.subject_id}
                                        className="btn-primary flex-1 flex items-center justify-center gap-1.5 disabled:opacity-50"
                                    >
                                        {createLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                                        <span>Create Session</span>
                                    </button>
                                </div>
                            </form>
                        </motion.div>
                    </motion.div>
                )}
            </AnimatePresence>
        </Layout>
    );
}
