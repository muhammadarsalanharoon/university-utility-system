import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import Sidebar from './Sidebar';
import Topbar from './Topbar';
import PWAInstallPrompt from './PWAInstallPrompt';

export default function Layout({ children }) {
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [isDesktop, setIsDesktop] = useState(
        typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
    );

    useEffect(() => {
        const handleResize = () => {
            const desktop = window.innerWidth >= 1024;
            setIsDesktop(desktop);
            if (desktop) {
                setMobileOpen(false);
            }
        };

        window.addEventListener('resize', handleResize);
        return () => window.removeEventListener('resize', handleResize);
    }, []);

    const sidebarWidth = isDesktop ? (collapsed ? 72 : 260) : 0;

    return (
        <div className="min-h-screen bg-[var(--bg-base)] text-[var(--text-primary)] transition-colors duration-300 relative overflow-x-hidden">
            {/* Background grid pattern */}
            <div
                className="fixed inset-0 pointer-events-none opacity-20 dark:opacity-30"
                style={{
                    backgroundImage: 'linear-gradient(rgba(99,102,241,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(99,102,241,0.06) 1px, transparent 1px)',
                    backgroundSize: '40px 40px',
                }}
            />

            {/* Sidebar (Desktop Collapsible & Mobile Drawer) */}
            <Sidebar
                collapsed={collapsed}
                setCollapsed={setCollapsed}
                mobileOpen={mobileOpen}
                setMobileOpen={setMobileOpen}
                isDesktop={isDesktop}
            />

            {/* Top Bar with Mobile Hamburger */}
            <Topbar
                sidebarCollapsed={collapsed}
                sidebarWidth={sidebarWidth}
                isDesktop={isDesktop}
                onToggleMobileMenu={() => setMobileOpen(prev => !prev)}
            />

            {/* Main Content Area */}
            <main
                style={{ marginLeft: `${sidebarWidth}px` }}
                className="min-h-screen pt-16 transition-[margin-left] duration-300 ease-in-out"
            >
                <motion.div
                    key={typeof window !== 'undefined' ? window.location.pathname : 'page'}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, ease: 'easeOut' }}
                    className="p-3 sm:p-5 lg:p-6 max-w-[1600px] mx-auto w-full"
                >
                    {children}
                </motion.div>
            </main>

            {/* Progressive Web App Install Banner */}
            <PWAInstallPrompt />
        </div>
    );
}
