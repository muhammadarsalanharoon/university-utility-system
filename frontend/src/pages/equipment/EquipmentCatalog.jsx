import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Search, FlaskConical, Cpu, Camera, BookOpen, ArrowUpRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import { CardSkeleton } from '../../components/LoadingSkeleton';
import { equipmentService } from '../../services';

const iconMap = {
    Electronics: FlaskConical,
    Computing: Cpu,
    Optics: Camera,
    Measurement: FlaskConical,
};

export default function EquipmentCatalog() {
    const [equipment, setEquipment] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [cat, setCat] = useState('All');
    const navigate = useNavigate();

    useEffect(() => {
        const loadEquipment = async () => {
            setLoading(true);
            try {
                const data = await equipmentService.listEquipment({ limit: 100 });
                setEquipment(data || []);
            } catch (err) {
                console.error('Failed to load equipment:', err);
                toast.error('Could not load equipment catalog.');
            } finally {
                setLoading(false);
            }
        };
        loadEquipment();
    }, []);

    const categories = ['All', ...Array.from(new Set(equipment.map(e => e.category).filter(Boolean)))];

    const filtered = equipment.filter(e =>
        (e.name?.toLowerCase().includes(search.toLowerCase()) ||
            e.description?.toLowerCase().includes(search.toLowerCase())) &&
        (cat === 'All' || e.category === cat)
    );

    const availableCount = equipment.filter(e => e.available_qty > 0).length;
    const unavailableCount = equipment.filter(e => e.available_qty <= 0).length;

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Equipment Catalog</h1>
                <p className="page-subtitle">Browse and book lab equipment for your sessions</p>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                {[
                    { label: 'Total Items', value: equipment.length, color: 'text-indigo-400' },
                    { label: 'Available', value: availableCount, color: 'text-emerald-400' },
                    { label: 'Unavailable', value: unavailableCount, color: 'text-red-400' },
                ].map(s => (
                    <div key={s.label} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.label}</p>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className="glass-card p-4 mb-5 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                    <input
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                        className="input-field pl-9 py-2.5 text-sm min-h-[44px]"
                        placeholder="Search equipment..."
                    />
                </div>
                <div className="flex gap-1.5 flex-wrap">
                    {categories.map(c => (
                        <button
                            key={c}
                            onClick={() => setCat(c)}
                            className={`px-3 py-2 rounded-lg text-xs font-medium transition-all min-h-[44px] flex items-center ${
                                cat === c
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/10'
                            }`}
                        >
                            {c}
                        </button>
                    ))}
                </div>
            </div>

            {/* Equipment grid */}
            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <CardSkeleton count={4} />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
                    {filtered.map((item, i) => {
                        const Icon = iconMap[item.category] || BookOpen;
                        const avail = item.available_qty > 0;
                        const total = item.quantity || 1;
                        const pct = Math.min(100, (item.available_qty / total) * 100);

                        return (
                            <motion.div
                                key={item.id}
                                initial={{ opacity: 0, scale: 0.96 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: i * 0.04 }}
                                className="glass-card glass-card-hover p-5 flex flex-col gap-4"
                            >
                                <div className="flex items-start justify-between">
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${avail ? 'bg-indigo-500/15 text-indigo-400' : 'bg-slate-700/50 text-slate-500'}`}>
                                        <Icon className="w-5 h-5" />
                                    </div>
                                    <span className={`badge ${avail ? 'badge-success' : 'badge-danger'}`}>
                                        {avail ? 'Available' : 'Unavailable'}
                                    </span>
                                </div>

                                <div className="flex-1">
                                    <p className="font-semibold text-[var(--text-primary)] text-sm">{item.name}</p>
                                    <p className="text-xs text-[var(--text-muted)] mt-0.5 line-clamp-2">{item.description || item.condition}</p>
                                    {item.category && (
                                        <span className="badge badge-purple text-xs mt-2">{item.category}</span>
                                    )}
                                </div>

                                <div>
                                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1.5">
                                        <span>Availability</span>
                                        <span>{item.available_qty} / {item.quantity}</span>
                                    </div>
                                    <div className="w-full bg-white/5 rounded-full h-1.5">
                                        <div className={`h-full rounded-full transition-all ${avail ? 'bg-indigo-500' : 'bg-red-500'}`} style={{ width: `${pct}%` }} />
                                    </div>
                                </div>

                                <button
                                    disabled={!avail}
                                    onClick={() => navigate(`/equipment/book/${item.id}`)}
                                    className={`w-full py-2.5 min-h-[44px] rounded-xl text-xs font-semibold transition-all flex items-center justify-center gap-1.5 ${
                                        avail ? 'btn-primary' : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                    }`}
                                >
                                    {avail ? <><ArrowUpRight className="w-4 h-4" /> Book Now</> : 'Out of Stock'}
                                </button>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {!loading && filtered.length === 0 && (
                <EmptyState
                    icon={FlaskConical}
                    title="No equipment found"
                    description="No laboratory equipment matches your search or category filter."
                />
            )}
        </Layout>
    );
}
