import api from './api';

export const authService = {
    async register(userData) {
        const response = await api.post('auth/register', userData);
        const { access_token, refresh_token } = response.data;

        // Save tokens just like login does
        localStorage.setItem('access_token', access_token);
        localStorage.setItem('refresh_token', refresh_token);

        return response.data;
    },

    async login(credentials) {
        const response = await api.post('auth/login', credentials);
        const { access_token, refresh_token } = response.data;

        localStorage.setItem('access_token', access_token);
        localStorage.setItem('refresh_token', refresh_token);

        return response.data;
    },

    async logout() {
        try {
            const refresh_token = localStorage.getItem('refresh_token');
            if (refresh_token) {
                await api.post('auth/logout', { refresh_token });
            }
        } catch (e) {
            console.error('Logout error:', e);
        } finally {
            localStorage.removeItem('access_token');
            localStorage.removeItem('refresh_token');
        }
    },

    async setInitialPassword(new_password) {
        const response = await api.post('auth/set-initial-password', { new_password });
        return response.data;
    },

    async getCurrentUser() {
        const response = await api.get('users/me');
        return response.data;
    },

    isAuthenticated() {
        return !!localStorage.getItem('access_token');
    },

    async changePassword(old_password, new_password) {
        const response = await api.post('auth/change-password', { old_password, new_password });
        return response.data;
    },
};

export const userService = {
    async list(params = {}) {
        const response = await api.get('users/', { params });
        return response.data;
    },

    async delete(userId) {
        const response = await api.delete(`users/${userId}`);
        return response.data;
    },

    async generateCredentials(batchId = null, section_id = null) {
        const params = {};
        if (batchId) params.batch_id = batchId;
        if (section_id) params.section_id = section_id;
        const response = await api.post('users/generate-credentials', null, { params });
        return response.data;
    },

    async resetPasscode(userId) {
        const response = await api.post(`users/${userId}/reset-passcode`);
        return response.data;
    },

    async bulkImport(file) {
        const formData = new FormData();
        formData.append('file', file);
        const response = await api.post('users/bulk-import', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },

    async updateProfile(profileData) {
        const response = await api.put('users/me', profileData);
        return response.data;
    }
};

export const attendanceService = {
    async createSession(sessionData) {
        const response = await api.post('/attendance/sessions', sessionData);
        return response.data;
    },

    async getSession(sessionId) {
        const response = await api.get(`attendance/sessions/${sessionId}`);
        return response.data;
    },

    async getSessionQR(sessionId) {
        const response = await api.get(`attendance/sessions/${sessionId}/qr`);
        return response.data;
    },

    async getNeedsReview(sessionId) {
        const response = await api.get(`attendance/sessions/${sessionId}/needs-review`);
        return response.data;
    },

    async reviewAttendance(attendanceId, action, reason = null) {
        const response = await api.post(`attendance/records/${attendanceId}/review`, { action, reason });
        return response.data;
    },

    async manualMark(sessionId, markData) {
        const response = await api.post(`attendance/sessions/${sessionId}/manual-mark`, markData);
        return response.data;
    },

    async markAttendanceQR(qrData) {
        const response = await api.post('attendance/mark-qr', qrData);
        return response.data;
    },

    async markAttendanceFace(sessionId, faceImage) {
        const formData = new FormData();
        formData.append('face_image', faceImage);

        const response = await api.post(`attendance/mark-face?session_id=${sessionId}`, formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    async getSessionAttendances(sessionId) {
        const response = await api.get(`/attendance/sessions/${sessionId}/attendances`);
        return response.data;
    },

    async updateRecord(attendanceId, status) {
        const response = await api.put(`attendance/records/${attendanceId}`, { status });
        return response.data;
    },

    async getStudentSummary(studentId, subjectId = null) {
        const params = subjectId ? { subject_id: subjectId } : {};
        const response = await api.get(`attendance/student/${studentId}/summary`, { params });
        return response.data;
    },

    async enrollFace(faceImage) {
        const formData = new FormData();
        formData.append('face_image', faceImage);

        const response = await api.post('attendance/enroll-face', formData, {
            headers: {
                'Content-Type': 'multipart/form-data',
            },
        });
        return response.data;
    },

    async getAttendanceReports(subjectId = null) {
        const params = subjectId ? { subject_id: subjectId } : {};
        const response = await api.get('attendance/reports/summary', { params });
        return response.data;
    },

    async listSessions(params = {}) {
        const response = await api.get('attendance/sessions', { params });
        return response.data;
    },

    async getStudentAttendanceSummary(studentId, subjectId = null) {
        const params = subjectId ? { subject_id: subjectId } : {};
        const response = await api.get(`attendance/student/${studentId}/summary`, { params });
        return response.data;
    }
};

export const equipmentService = {
    async listEquipment(params = {}) {
        const response = await api.get('equipment/', { params });
        return response.data;
    },

    async getEquipment(id) {
        const response = await api.get(`equipment/${id}`);
        return response.data;
    },

    async createEquipment(equipmentData) {
        const response = await api.post('equipment/', equipmentData);
        return response.data;
    },

    async createBooking(equipmentId, bookingData) {
        const response = await api.post(`equipment/${equipmentId}/book`, bookingData);
        return response.data;
    },

    async listBookings(params = {}) {
        const response = await api.get('equipment/bookings/', { params });
        return response.data;
    },

    async approveBooking(bookingId, updateData) {
        const response = await api.patch(`equipment/bookings/${bookingId}/approve`, updateData);
        return response.data;
    },

    async returnEquipment(bookingId) {
        const response = await api.post(`equipment/bookings/${bookingId}/return`);
        return response.data;
    },
};

export const resourceService = {
    async listResources(params = {}) {
        const response = await api.get('resources/', { params });
        return response.data;
    },

    async createResource(resourceData) {
        const response = await api.post('resources/', resourceData);
        return response.data;
    },

    async issueResource(resourceId, loanData) {
        const response = await api.post(`resources/${resourceId}/issue`, loanData);
        return response.data;
    },

    async borrowResource(resourceId) {
        const response = await api.post(`resources/${resourceId}/borrow`);
        return response.data;
    },

    async returnResource(loanId, returnData) {
        const response = await api.post(`resources/loans/${loanId}/return`, returnData);
        return response.data;
    },

    async listAllLoans(params = {}) {
        const response = await api.get('resources/loans/all', { params });
        return response.data;
    },

    async getOverdueLoans() {
        const response = await api.get('resources/loans/overdue');
        return response.data;
    },

    async getStudentLoans(studentId) {
        const response = await api.get(`resources/loans/student/${studentId}`);
        return response.data;
    },
};

export const academicService = {
    // Subjects
    async getSubjects(deptId = null) {
        const params = deptId ? { department_id: deptId } : {};
        const response = await api.get('academic/subjects', { params });
        return response.data;
    },

    // Depts
    async getDepartments() {
        const response = await api.get('academic/departments');
        return response.data;
    },
    async createDepartment(deptData) {
        const response = await api.post('academic/departments', deptData);
        return response.data;
    },
    async deleteDepartment(deptId) {
        const response = await api.delete(`academic/departments/${deptId}`);
        return response.data;
    },

    // Batches
    async createBatch(batchData) {
        const response = await api.post('academic/batches', batchData);
        return response.data;
    },
    async getBatches(params = {}) {
        const response = await api.get('academic/batches', { params });
        return response.data;
    },
    async deleteBatch(batchId) {
        const response = await api.delete(`academic/batches/${batchId}`);
        return response.data;
    },

    // Sections
    async createSection(sectionData) {
        const response = await api.post('academic/sections', sectionData);
        return response.data;
    },
    async getSections(batchId = null) {
        const params = batchId ? { batch_id: batchId } : {};
        const response = await api.get('academic/sections', { params });
        return response.data;
    },
    async deleteSection(sectionId) {
        const response = await api.delete(`academic/sections/${sectionId}`);
        return response.data;
    },

    // Timetables
    async uploadTimetable(sectionId, title, file) {
        const formData = new FormData();
        formData.append('section_id', sectionId);
        formData.append('title', title);
        formData.append('file', file);
        const response = await api.post('academic/timetables', formData, {
            headers: { 'Content-Type': 'multipart/form-data' }
        });
        return response.data;
    },
    async getMyTimetable() {
        const response = await api.get('academic/my-timetable');
        return response.data;
    },

    // Subjects
    async getSubjects(deptId = null) {
        const params = deptId ? { department_id: deptId } : {};
        const response = await api.get('academic/subjects', { params });
        return response.data;
    },
    async createSubject(subjectData) {
        const response = await api.post('academic/subjects', subjectData);
        return response.data;
    },
    async deleteSubject(subjectId) {
        const response = await api.delete(`academic/subjects/${subjectId}`);
        return response.data;
    }
};

export const auditService = {
    async getLogs(params = {}) {
        const response = await api.get('audit-logs', { params });
        return response.data;
    }
};

export const notificationService = {
    async list(params = {}) {
        const response = await api.get('notifications', { params });
        return response.data;
    },
    async getUnreadCount() {
        const response = await api.get('notifications/unread-count');
        return response.data;
    },
    async markAsRead(notificationId) {
        const response = await api.patch(`notifications/${notificationId}/read`);
        return response.data;
    },
    async markAllAsRead() {
        const response = await api.patch('notifications/mark-all-read');
        return response.data;
    }
};

export const systemSettingsService = {
    async getAttendanceThreshold() {
        const response = await api.get('system-settings/attendance-threshold');
        return response.data;
    },
    async updateAttendanceThreshold(threshold) {
        const response = await api.put('system-settings/attendance-threshold', { threshold });
        return response.data;
    },
    async runDailyCheck() {
        const response = await api.post('system-settings/run-daily-check');
        return response.data;
    }
};

function triggerBlobDownload(blobData, fallbackFilename, contentType) {
    const blob = new Blob([blobData], { type: contentType });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', fallbackFilename);
    document.body.appendChild(link);
    link.click();
    link.parentNode.removeChild(link);
    window.URL.revokeObjectURL(url);
}

function parseFilenameFromHeader(header, fallback) {
    if (!header) return fallback;
    const match = header.match(/filename="?([^";]+)"?/i);
    return (match && match[1]) ? match[1].trim() : fallback;
}

export const reportService = {
    async getAttendanceReport(params = {}) {
        const response = await api.get('reports/attendance', { params });
        return response.data;
    },
    async downloadAttendanceExcel(params = {}) {
        const response = await api.get('reports/attendance/export/excel', {
            params,
            responseType: 'blob',
        });
        const filename = parseFilenameFromHeader(
            response.headers['content-disposition'],
            `attendance_report_${new Date().toISOString().slice(0, 10)}.xlsx`
        );
        triggerBlobDownload(
            response.data,
            filename,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
    },
    async downloadAttendancePDF(params = {}) {
        const response = await api.get('reports/attendance/export/pdf', {
            params,
            responseType: 'blob',
        });
        const filename = parseFilenameFromHeader(
            response.headers['content-disposition'],
            `attendance_report_${new Date().toISOString().slice(0, 10)}.pdf`
        );
        triggerBlobDownload(
            response.data,
            filename,
            'application/pdf'
        );
    },
    async getHODSummary(params = {}) {
        const response = await api.get('reports/hod-summary', { params });
        return response.data;
    },
    async downloadHODSummaryExcel(params = {}) {
        const response = await api.get('reports/hod-summary/export/excel', {
            params,
            responseType: 'blob',
        });
        const filename = parseFilenameFromHeader(
            response.headers['content-disposition'],
            `hod_executive_summary_${new Date().toISOString().slice(0, 10)}.xlsx`
        );
        triggerBlobDownload(
            response.data,
            filename,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
    },
    async downloadHODSummaryPDF(params = {}) {
        const response = await api.get('reports/hod-summary/export/pdf', {
            params,
            responseType: 'blob',
        });
        const filename = parseFilenameFromHeader(
            response.headers['content-disposition'],
            `hod_executive_summary_${new Date().toISOString().slice(0, 10)}.pdf`
        );
        triggerBlobDownload(
            response.data,
            filename,
            'application/pdf'
        );
    },
};
