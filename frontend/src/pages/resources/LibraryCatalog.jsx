import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, BookOpen, ArrowUpRight, ScanLine, X } from 'lucide-react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import toast from 'react-hot-toast';
import Layout from '../../components/Layout';
import EmptyState from '../../components/EmptyState';
import { CardSkeleton } from '../../components/LoadingSkeleton';
import { resourceService } from '../../services';

const coverColors = [
    'from-indigo-700 to-blue-900',
    'from-emerald-700 to-teal-900',
    'from-purple-700 to-pink-900',
    'from-amber-700 to-orange-900',
    'from-red-700 to-rose-900',
    'from-cyan-700 to-sky-900',
];

export default function LibraryCatalog() {
    const [books, setBooks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [typeFilter, setTypeFilter] = useState('All');
    const [isScanning, setIsScanning] = useState(false);
    const [borrowingId, setBorrowingId] = useState(null);

    const loadResources = async () => {
        setLoading(true);
        try {
            const data = await resourceService.listResources({ limit: 100 });
            setBooks(data || []);
        } catch (err) {
            console.error('Failed to load library catalog:', err);
            toast.error('Could not load library catalog.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadResources();
    }, []);

    useEffect(() => {
        if (!isScanning) return;

        const scanner = new Html5QrcodeScanner(
            'reader',
            { fps: 10, qrbox: { width: 250, height: 250 } },
            false
        );

        scanner.render((decodedText) => {
            setSearch(decodedText);
            setIsScanning(false);
            scanner.clear();
        }, () => {});

        return () => {
            scanner.clear().catch(e => console.error(e));
        };
    }, [isScanning]);

    const handleBorrow = async (book) => {
        setBorrowingId(book.id);
        try {
            await resourceService.borrowResource(book.id);
            toast.success(`Successfully borrowed "${book.name}"! Due in 14 days.`);
            await loadResources();
        } catch (err) {
            toast.error(err.response?.data?.detail || 'Failed to borrow book.');
        } finally {
            setBorrowingId(null);
        }
    };

    const filtered = books.filter(b => {
        const q = search.toLowerCase();
        const matchesSearch =
            (b.name || '').toLowerCase().includes(q) ||
            (b.author || '').toLowerCase().includes(q) ||
            (b.isbn || '').toLowerCase().includes(q);
        const matchesType = typeFilter === 'All' || b.type === typeFilter;
        return matchesSearch && matchesType;
    });

    const totalCopies = books.reduce((a, b) => a + (b.quantity || 0), 0);
    const availCopies = books.reduce((a, b) => a + (b.available_qty || 0), 0);

    return (
        <Layout>
            <div className="mb-6">
                <h1 className="page-title">Library Catalog</h1>
                <p className="page-subtitle">Browse and borrow books from the campus library</p>
            </div>

            {/* Stats */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                {[
                    { label: 'Total Copies', value: totalCopies, color: 'text-indigo-400' },
                    { label: 'Available', value: availCopies, color: 'text-emerald-400' },
                    { label: 'Currently Borrowed', value: Math.max(0, totalCopies - availCopies), color: 'text-amber-400' },
                ].map(s => (
                    <div key={s.label} className="glass-card p-4 text-center">
                        <p className={`text-2xl font-bold ${s.color}`}>{s.value}</p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">{s.label}</p>
                    </div>
                ))}
            </div>

            {/* Filters */}
            <div className="glass-card p-4 mb-5 flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1 flex gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)]" />
                        <input
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                            className="input-field pl-9 py-2.5 text-sm min-h-[44px]"
                            placeholder="Search books, authors, or ISBN..."
                        />
                    </div>
                    <button
                        onClick={() => setIsScanning(true)}
                        className="btn-secondary px-4 py-2.5 min-h-[44px] flex items-center justify-center gap-2 text-sm text-indigo-400 border-indigo-500/30 hover:bg-indigo-500/10 shrink-0"
                    >
                        <ScanLine className="w-4 h-4" /> <span className="hidden sm:block">Scan</span>
                    </button>
                </div>
                <div className="flex gap-1.5 flex-wrap">
                    {['All', 'book', 'project_tool', 'component'].map(t => (
                        <button
                            key={t}
                            onClick={() => setTypeFilter(t)}
                            className={`px-3 py-2 rounded-lg text-xs font-medium capitalize transition-all min-h-[44px] flex items-center ${
                                typeFilter === t
                                    ? 'bg-indigo-600 text-white'
                                    : 'bg-white/5 text-[var(--text-secondary)] hover:bg-white/10'
                            }`}
                        >
                            {t.replace('_', ' ')}
                        </button>
                    ))}
                </div>
            </div>

            {/* Book grid */}
            {loading ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <CardSkeleton count={4} />
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    {filtered.map((book, i) => {
                        const avail = book.available_qty > 0;
                        const cover = coverColors[i % coverColors.length];

                        return (
                            <motion.div
                                key={book.id}
                                initial={{ opacity: 0, scale: 0.96 }}
                                animate={{ opacity: 1, scale: 1 }}
                                transition={{ delay: i * 0.04 }}
                                className="glass-card glass-card-hover overflow-hidden flex flex-col"
                            >
                                <div className={`bg-gradient-to-br ${cover} h-36 flex items-center justify-center relative`}>
                                    <BookOpen className="w-14 h-14 text-white/25" />
                                    <div className="absolute bottom-2 right-2">
                                        <span className="badge border text-xs bg-black/40 text-white border-white/20 capitalize">
                                            {(book.type || 'book').replace('_', ' ')}
                                        </span>
                                    </div>
                                </div>

                                <div className="p-4 flex flex-col gap-2 flex-1">
                                    <div>
                                        <p className="font-semibold text-[var(--text-primary)] text-sm leading-tight">{book.name}</p>
                                        <p className="text-xs text-[var(--text-muted)] mt-0.5">{book.author || 'Campus Library'}</p>
                                    </div>

                                    {book.isbn && (
                                        <p className="text-[11px] font-mono text-[var(--text-muted)]">ISBN: {book.isbn}</p>
                                    )}

                                    <div className="flex items-center justify-between text-xs mt-auto pt-2">
                                        <span className="text-[var(--text-secondary)]">{book.available_qty}/{book.quantity} copies</span>
                                        <span className={`badge ${avail ? 'badge-success' : 'badge-gray'}`}>
                                            {avail ? 'Available' : 'All taken'}
                                        </span>
                                    </div>

                                    <button
                                        disabled={!avail || borrowingId === book.id}
                                        onClick={() => handleBorrow(book)}
                                        className={`w-full py-2.5 min-h-[44px] rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
                                            avail ? 'btn-primary' : 'bg-white/5 text-slate-500 cursor-not-allowed'
                                        }`}
                                    >
                                        {borrowingId === book.id
                                            ? 'Borrowing...'
                                            : avail
                                            ? <><ArrowUpRight className="w-3.5 h-3.5" /> Borrow</>
                                            : 'Unavailable'}
                                    </button>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            )}

            {!loading && filtered.length === 0 && (
                <EmptyState
                    icon={BookOpen}
                    title="No books found"
                    description={search ? `No books in the campus library matched "${search}".` : 'The library catalog is currently empty.'}
                />
            )}

            {/* Scanning Modal */}
            <AnimatePresence>
                {isScanning && (
                    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
                        <motion.div
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.95 }}
                            className="bg-white dark:bg-slate-900 border border-[var(--border-card)] rounded-2xl w-full max-w-md overflow-hidden shadow-2xl"
                        >
                            <div className="flex items-center justify-between p-4 border-b border-[var(--border-card)]">
                                <div>
                                    <h3 className="font-semibold text-[var(--text-primary)]">Scan Barcode / QR</h3>
                                    <p className="text-xs text-[var(--text-secondary)]">Point camera at the book's ISBN barcode</p>
                                </div>
                                <button
                                    onClick={() => setIsScanning(false)}
                                    className="p-2 text-[var(--text-secondary)] hover:text-red-400 bg-white/5 rounded-xl transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="p-4 bg-black/20">
                                <div id="reader" className="w-full rounded-xl overflow-hidden [&>video]:rounded-xl [&>video]:w-full [&_button]:btn-primary [&_button]:mt-2 [&_button]:py-1" />
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>
        </Layout>
    );
}
