import React from 'react';

export function TableSkeleton({ rows = 5, cols = 5 }) {
    return (
        <div className="w-full space-y-3 p-4 animate-pulse">
            {/* Header skeleton */}
            <div className="flex gap-4 pb-3 border-b border-[var(--border-card)]">
                {Array.from({ length: cols }).map((_, i) => (
                    <div
                        key={i}
                        className="h-4 bg-white/10 rounded-md"
                        style={{ width: `${100 / cols}%` }}
                    />
                ))}
            </div>

            {/* Row skeletons */}
            {Array.from({ length: rows }).map((_, rIdx) => (
                <div key={rIdx} className="flex gap-4 py-3 border-b border-white/5 items-center">
                    {Array.from({ length: cols }).map((_, cIdx) => (
                        <div
                            key={cIdx}
                            className={`h-4 rounded-md ${
                                cIdx === 0
                                    ? 'bg-indigo-500/20 w-1/4'
                                    : cIdx === cols - 1
                                    ? 'bg-white/10 w-1/6'
                                    : 'bg-white/5 w-1/4'
                            }`}
                        />
                    ))}
                </div>
            ))}
        </div>
    );
}

export function CardSkeleton({ count = 4 }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="glass-card p-5 space-y-3">
                    <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-white/10" />
                        <div className="w-12 h-4 rounded-md bg-white/5" />
                    </div>
                    <div className="w-20 h-7 rounded-md bg-white/15" />
                    <div className="w-28 h-3 rounded-md bg-white/5" />
                </div>
            ))}
        </div>
    );
}

export function StatSkeleton({ count = 3 }) {
    return (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-pulse mb-6">
            {Array.from({ length: count }).map((_, i) => (
                <div key={i} className="glass-card p-4 text-center space-y-2">
                    <div className="w-16 h-8 mx-auto rounded-md bg-white/15" />
                    <div className="w-24 h-3 mx-auto rounded-md bg-white/5" />
                </div>
            ))}
        </div>
    );
}

export default {
    TableSkeleton,
    CardSkeleton,
    StatSkeleton
};
