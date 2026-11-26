import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { useParams, useNavigate } from 'react-router-dom';
import { Calendar, Clock, ArrowLeft, FlaskConical, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import { equipmentService } from '../../services';

const timeSlots = ['08:00-10:00', '10:00-12:00', '12:00-14:00', '14:00-16:00', '16:00-18:00'];

export default function BookingPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const [equipment, setEquipment] = useState(null);
    const [loadingItem, setLoadingItem] = useState(true);
    const [date, setDate] = useState('');
    const [slot, setSlot] = useState('');
    const [purpose, setPurpose] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    useEffect(() => {
        const loadItem = async () => {
            setLoadingItem(true);
            try {
                const data = await equipmentService.getEquipment(id);
                setEquipment(data);
            } catch (err) {
                console.error('Failed to load equipment:', err);
                toast.error('Equipment not found.');
                navigate('/equipment');
            } finally {
                setLoadingItem(false);
            }
        };
        loadItem();
    }, [id, navigate]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!date || !slot) return;
        const [startStr, endStr] = slot.split('-');
        const start_time = new Date(`${date}T${startStr}:00`).toISOString();
        const end_time = new Date(`${date}T${endStr}:00`).toISOString();

        setSubmitting(true);
        try {
            await equipmentService.createBooking(id, {
                equipment_id: Number(id),
                start_time,
                end_time,
                purpose,
            });
            setSubmitted(true);
            toast.success('Booking request submitted!');
        } catch (err) {
            toast.error(err.response?.data?.detail || 'Failed to submit booking request.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loadingItem) {
        return (
            <Layout>
                <div className="max-w-lg mx-auto mt-12 glass-card p-8 text-center">
                    <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-sm text-[var(--text-secondary)]">Loading equipment details...</p>
                </div>
            </Layout>
        );
    }

    if (submitted) return (
        <Layout>
            <div className="max-w-md mx-auto mt-12 text-center glass-card p-10">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200 }}>
                    <CheckCircle2 className="w-20 h-20 text-emerald-400 mx-auto mb-4" />
                </motion.div>
                <h2 className="text-xl font-bold text-[var(--text-primary)] mb-2">Booking Submitted!</h2>
                <p className="text-[var(--text-secondary)] text-sm mb-6">
                    Your booking request for <span className="text-indigo-400 font-medium">{equipment?.name}</span> is pending lab technician approval.
                </p>
                <button onClick={() => navigate('/equipment/bookings')} className="btn-primary">View My Bookings</button>
            </div>
        </Layout>
    );

    return (
        <Layout>
            <div className="mb-6">
                <button onClick={() => navigate('/equipment')} className="btn-ghost flex items-center gap-2 text-sm mb-4">
                    <ArrowLeft className="w-4 h-4" /> Back to Catalog
                </button>
                <h1 className="page-title">Book Equipment</h1>
                <p className="page-subtitle">Reserve {equipment?.name} for your session</p>
            </div>

            <div className="max-w-lg mx-auto">
                {/* Equipment info card */}
                <div className="glass-card p-5 mb-5 flex items-center gap-4">
                    <div className="w-14 h-14 rounded-xl bg-gradient-to-br from-indigo-600 to-purple-600 flex items-center justify-center shrink-0">
                        <FlaskConical className="w-7 h-7 text-white" />
                    </div>
                    <div>
                        <p className="font-semibold text-[var(--text-primary)]">{equipment?.name}</p>
                        <p className="text-xs text-[var(--text-muted)]">{equipment?.category || 'Lab Equipment'} · {equipment?.condition}</p>
                        <span className="badge badge-success text-xs mt-1">{equipment?.available_qty} of {equipment?.quantity} available</span>
                    </div>
                </div>

                {/* Booking form */}
                <div className="glass-card p-5">
                    <form onSubmit={handleSubmit} className="space-y-4">
                        <div>
                            <label className="input-label flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5" /> Date</label>
                            <input
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                className="input-field"
                                required
                                min={new Date().toISOString().split('T')[0]}
                            />
                        </div>

                        <div>
                            <label className="input-label flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" /> Time Slot</label>
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                {timeSlots.map(t => (
                                    <button
                                        key={t}
                                        type="button"
                                        onClick={() => setSlot(t)}
                                        className={`px-3 py-2.5 rounded-xl border text-xs font-medium transition-all min-h-[44px] ${
                                            slot === t
                                                ? 'border-indigo-500 bg-indigo-500/10 text-indigo-400'
                                                : 'border-[var(--border-card)] bg-white/5 text-[var(--text-secondary)] hover:border-white/20'
                                        }`}
                                    >
                                        {t}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label className="input-label">Purpose / Reason</label>
                            <textarea
                                value={purpose}
                                onChange={e => setPurpose(e.target.value)}
                                rows={3}
                                className="input-field resize-none"
                                placeholder="Briefly describe why you need this equipment..."
                                required
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={!date || !slot || submitting}
                            className="btn-primary w-full py-3 disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {submitting ? 'Submitting...' : 'Submit Booking Request'}
                        </button>
                    </form>
                </div>
            </div>
        </Layout>
    );
}
