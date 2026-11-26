import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Calendar, FileText, Download } from 'lucide-react';
import Layout from '../../components/Layout';
import { CardSkeleton } from '../../components/LoadingSkeleton';
import EmptyState from '../../components/EmptyState';
import { academicService } from '../../services';

export default function TimetableView() {
    const [timetables, setTimetables] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        loadTimetables();
    }, []);

    const loadTimetables = async () => {
        try {
            const data = await academicService.getMyTimetable();
            setTimetables(data);
        } catch (err) {
            setError(err.response?.data?.detail || "Failed to load timetable");
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <Layout>
                <div className="mb-6">
                    <h1 className="page-title">My Timetable</h1>
                    <p className="page-subtitle">View your class schedule and academic plan</p>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <CardSkeleton count={2} />
                </div>
            </Layout>
        );
    }

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">My Timetable</h1>
                <p className="page-subtitle">View your class schedule and academic plan</p>
            </div>

            {error && (
                <div className="bg-red-500/10 border border-red-500/30 text-red-400 px-4 py-3 rounded-xl mb-6 text-sm">
                    {error}
                </div>
            )}

            <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-6 min-h-[300px]">
                {timetables.length === 0 ? (
                    <EmptyState
                        icon={Calendar}
                        title="No Timetable Available"
                        description="Your department hasn't uploaded a timetable for your section yet. Please check back later."
                    />
                ) : (
                    <div className="space-y-4">
                        <h3 className="section-title mb-4 border-b border-white/10 pb-2">Available Documents</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {timetables.map(tt => (
                                <div key={tt.id} className="p-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors flex items-center justify-between group">
                                    <div className="flex items-center gap-3 sm:gap-4 min-w-0 mr-2">
                                        <div className="w-11 h-11 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-400 shrink-0">
                                            <FileText className="w-6 h-6" />
                                        </div>
                                        <div className="min-w-0">
                                            <h4 className="font-semibold text-white group-hover:text-indigo-300 transition-colors truncate">{tt.title}</h4>
                                            <p className="text-xs text-slate-400 mt-0.5">Uploaded: {new Date(tt.created_at).toLocaleDateString()}</p>
                                        </div>
                                    </div>
                                    <a
                                        href={`http://localhost:8000/${tt.file_path}`}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-full bg-white/5 flex items-center justify-center hover:bg-indigo-500 hover:text-white transition-all text-slate-400 shrink-0"
                                        title="Download"
                                        aria-label="Download timetable"
                                    >
                                        <Download className="w-5 h-5" />
                                    </a>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </motion.div>
        </Layout>
    );
}
