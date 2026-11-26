import React, { createContext, useContext, useState, useEffect } from 'react';
import { authService } from '../services';
import { getOrCreateDeviceId } from '../utils/device';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // Ensure device ID exists
        getOrCreateDeviceId();

        // Check if user is logged in on mount
        const loadUser = async () => {
            if (authService.isAuthenticated()) {
                try {
                    const userData = await authService.getCurrentUser();
                    setUser(userData);
                } catch (error) {
                    console.error('Failed to load user:', error);
                    authService.logout();
                }
            }
            setLoading(false);
        };

        loadUser();
    }, []);

    const login = async (credentials) => {
        const data = await authService.login(credentials);
        const userData = await authService.getCurrentUser();
        if (data.must_change_password) {
            userData.must_change_password = true;
        }
        setUser(userData);
        return data;
    };

    const register = async (userData) => {
        const data = await authService.register(userData);
        const currentUser = await authService.getCurrentUser();
        setUser(currentUser);
        return data;
    };

    const logout = async () => {
        await authService.logout();
        setUser(null);
    };

    const setInitialPassword = async (newPassword) => {
        const data = await authService.setInitialPassword(newPassword);
        setUser(prev => prev ? { ...prev, must_change_password: false } : prev);
        return data;
    };

    const value = {
        user,
        loading,
        login,
        register,
        logout,
        setInitialPassword,
        isAuthenticated: !!user,
    };

    return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used within AuthProvider');
    }
    return context;
};
