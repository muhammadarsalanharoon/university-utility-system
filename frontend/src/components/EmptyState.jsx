import React from 'react';
import { motion } from 'framer-motion';
import { Inbox, Plus } from 'lucide-react';

export default function EmptyState({
    icon: Icon = Inbox,
    title = 'No items found',
    description = 'There are no records to display at this time.',
    actionLabel,
    onAction,
    className = ''
}) {
    return (
        <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className={`flex flex-col items-center justify-center p-8 sm:p-12 text-center glass-card border border-white/5 my-4 ${className}`}
        >
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mb-4 shadow-inner">
                <Icon className="w-8 h-8 sm:w-10 sm:h-10 opacity-80" />
            </div>

            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)] mb-1.5">
                {title}
            </h3>

            <p className="text-xs sm:text-sm text-[var(--text-secondary)] max-w-sm mb-5 leading-relaxed">
                {description}
            </p>

            {actionLabel && onAction && (
                <button
                    onClick={onAction}
                    className="btn-primary text-xs sm:text-sm px-4 py-2.5 flex items-center gap-2 min-h-[44px]"
                >
                    <Plus className="w-4 h-4" />
                    <span>{actionLabel}</span>
                </button>
            )}
        </motion.div>
    );
}
