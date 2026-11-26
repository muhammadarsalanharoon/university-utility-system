import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuth } from './context/AuthContext';

// Auth pages
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import Settings from './pages/auth/Settings';

// Role dashboards
import AdminDashboard from './pages/dashboard/AdminDashboard';
import LecturerDashboard from './pages/dashboard/LecturerDashboard';
import StudentDashboard from './pages/dashboard/StudentDashboard';
import StaffDashboard from './pages/dashboard/StaffDashboard';
import TimetableView from './pages/student/TimetableView';

// Academic
import AcademicManagement from './pages/admin/AcademicManagement';
import CredentialCards from './pages/admin/CredentialCards';
import UserManagement from './pages/admin/UserManagement';
import AuditLogs from './pages/admin/AuditLogs';
import InitialPasswordModal from './components/InitialPasswordModal';

// Attendance
import SessionManagement from './pages/attendance/SessionManagement';
import QRScanPage from './pages/attendance/QRScanPage';
import FaceEnrollment from './pages/attendance/FaceEnrollment';
import AttendanceReports from './pages/attendance/AttendanceReports';

// Equipment
import EquipmentCatalog from './pages/equipment/EquipmentCatalog';
import BookingPage from './pages/equipment/BookingPage';
import BookingManagement from './pages/equipment/BookingManagement';

// Resources
import LibraryCatalog from './pages/resources/LibraryCatalog';
import MyBorrowings from './pages/resources/MyBorrowings';
import LoanManagement from './pages/resources/LoanManagement';

// Loading screen
function LoadingScreen() {
    return (
        <div className="min-h-screen bg-[var(--bg-base)] flex items-center justify-center transition-colors duration-300">
            <div className="text-center">
                <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center mx-auto mb-4 shadow-lg shadow-indigo-500/20">
                    <div className="w-8 h-8 border-3 border-white/30 border-t-white rounded-full animate-spin" />
                </div>
                <p className="text-[var(--text-muted)] text-sm font-medium">Starting App...</p>
            </div>
        </div>
    );
}

// Protected Route Component
const ProtectedRoute = ({ children, allowedRoles = [] }) => {
    const { user, loading } = useAuth();
    if (loading) return <LoadingScreen />;
    if (!user) return <Navigate to="/login" replace />;
    if (allowedRoles.length > 0 && !allowedRoles.includes(user.role)) return <Navigate to="/" replace />;
    return children;
};

function App() {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;

    const Dashboard = () => {
        if (user?.role === 'super_admin' || user?.role === 'hod') return <AdminDashboard />;
        if (user?.role === 'lecturer') return <LecturerDashboard />;
        if (user?.role === 'lab_technician' || user?.role === 'librarian') return <StaffDashboard />;
        return <StudentDashboard />;
    };

    return (
        <>
            <Toaster
                position="top-right"
                toastOptions={{
                    style: {
                        background: 'var(--bg-card)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-card)',
                        borderRadius: '12px',
                        fontSize: '14px',
                        backdropFilter: 'blur(12px)',
                    },
                    success: { iconTheme: { primary: '#34d399', secondary: 'var(--bg-card)' } },
                    error: { iconTheme: { primary: '#f43f5e', secondary: 'var(--bg-card)' } },
                }}
            />
            <InitialPasswordModal />
            <Routes>
                {/* Public */}
                <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
                <Route path="/register" element={user ? <Navigate to="/" replace /> : <Register />} />

                {/* Dashboard & Settings */}
                <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />

                {/* Academic */}
                <Route path="/academic" element={<ProtectedRoute allowedRoles={['super_admin', 'hod']}><AcademicManagement /></ProtectedRoute>} />
                <Route path="/admin/credentials" element={<ProtectedRoute allowedRoles={['super_admin', 'hod']}><CredentialCards /></ProtectedRoute>} />
                <Route path="/admin/users" element={<ProtectedRoute allowedRoles={['super_admin']}><UserManagement /></ProtectedRoute>} />
                <Route path="/admin/audit-logs" element={<ProtectedRoute allowedRoles={['super_admin', 'hod']}><AuditLogs /></ProtectedRoute>} />
                <Route path="/timetable" element={<ProtectedRoute allowedRoles={['student']}><TimetableView /></ProtectedRoute>} />

                {/* Attendance */}
                <Route path="/sessions" element={<ProtectedRoute allowedRoles={['lecturer', 'super_admin', 'hod']}><SessionManagement /></ProtectedRoute>} />
                <Route path="/attendance/scan" element={<ProtectedRoute allowedRoles={['student']}><QRScanPage /></ProtectedRoute>} />
                <Route path="/attendance/enroll-face" element={<ProtectedRoute allowedRoles={['student']}><FaceEnrollment /></ProtectedRoute>} />
                <Route path="/attendance/reports" element={<ProtectedRoute allowedRoles={['student', 'lecturer', 'hod', 'super_admin']}><AttendanceReports /></ProtectedRoute>} />

                {/* Equipment */}
                <Route path="/equipment" element={<ProtectedRoute><EquipmentCatalog /></ProtectedRoute>} />
                <Route path="/equipment/book/:id" element={<ProtectedRoute><BookingPage /></ProtectedRoute>} />
                <Route path="/equipment/bookings" element={<ProtectedRoute><BookingManagement /></ProtectedRoute>} />

                {/* Library */}
                <Route path="/library" element={<ProtectedRoute><LibraryCatalog /></ProtectedRoute>} />
                <Route path="/library/my-borrowings" element={<ProtectedRoute allowedRoles={['student']}><MyBorrowings /></ProtectedRoute>} />
                <Route path="/library/loans" element={<ProtectedRoute allowedRoles={['librarian', 'super_admin', 'hod']}><LoanManagement /></ProtectedRoute>} />

                {/* Catch all */}
                <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
        </>
    );
}

export default App;
