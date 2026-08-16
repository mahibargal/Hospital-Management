import axios from 'axios';
import { getSlugFromPathname, getTenantLoginPath } from '../utils/rolePaths';

const api = axios.create({
  baseURL: '/api',
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) config.headers.Authorization = `Bearer ${token}`;

  const slug = getSlugFromPathname(window.location.pathname);
  if (slug) config.headers['X-Hospital-Slug'] = slug;

  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const pathname = window.location.pathname;
      const isPublicAuthPage = pathname.includes('/login')
        || pathname.includes('/register')
        || pathname.includes('/forgot-password');
      if (!isPublicAuthPage) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        const slug = getSlugFromPathname(pathname);
        const loginPath = slug ? getTenantLoginPath(slug) : '/platform/login';
        window.location.href = loginPath;
      }
    }
    return Promise.reject(error);
  }
);

export default api;

export const authAPI = {
  login: (data) => api.post('/auth/login', data),
  register: (data) => api.post('/auth/register', data),
  me: () => api.get('/auth/me'),
  changePassword: (data) => api.post('/auth/change-password', data),
  resetPassword: (data) => api.post('/auth/reset-password', data),
  sendOtp: (data) => api.post('/auth/otp/send', data),
  loginWithOtp: (data) => api.post('/auth/otp/login', data),
  resetPasswordWithOtp: (data) => api.post('/auth/otp/reset-password', data),
};

export const doctorsAPI = {
  list: (params) => api.get('/doctors', { params }),
  get: (id) => api.get(`/doctors/${id}`),
  slots: (doctorId, date) => api.get(`/doctors/${doctorId}/slots`, { params: { date } }),
};

export const appointmentsAPI = {
  book: (data) => api.post('/appointments', data),
  my: (params) => api.get('/appointments/my', { params }),
  cancellationStats: () => api.get('/appointments/cancellation-stats'),
  recentCompletion: () => api.get('/appointments/recent-completion'),
  cancel: (id, reason, confirmed) => api.patch(`/appointments/${id}/cancel`, { reason, confirmed }),
  reschedule: (id, data) => api.patch(`/appointments/${id}/reschedule`, data),
  favoriteDoctors: () => api.get('/favorites/doctors'),
  addFavorite: (doctorId) => api.post(`/favorites/doctors/${doctorId}`),
  removeFavorite: (doctorId) => api.delete(`/favorites/doctors/${doctorId}`),
};

const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const queueAPI = {
  live: (date) => api.get('/queue/live', { params: { date: date || localToday() } }),
  doctorQueue: (date) => api.get('/doctor/queue', { params: { date: date || localToday() } }),
  currentPatient: (date) => api.get('/doctor/queue/current-patient', { params: { date: date || localToday() } }),
  callNext: (date) => api.post('/doctor/queue/call-next', {}, { params: { date: date || localToday() } }),
  complete: (appointmentId, date) => api.post('/doctor/queue/complete', { appointmentId }, { params: { date: date || localToday() } }),
  skip: (appointmentId, date) => api.post('/doctor/queue/skip', { appointmentId }, { params: { date: date || localToday() } }),
  pause: (reason, date) => api.post('/doctor/queue/pause', { reason }, { params: { date: date || localToday() } }),
  resume: (date) => api.post('/doctor/queue/resume', {}, { params: { date: date || localToday() } }),
};

export const dashboardAPI = {
  doctor: () => api.get('/doctor/dashboard'),
  admin: () => api.get('/admin/dashboard'),
  platform: () => api.get('/platform/dashboard'),
};

export const adminAPI = {
  doctors: () => api.get('/admin/doctors'),
  createDoctor: (data) => api.post('/admin/doctors', data),
  activateDoctor: (id) => api.patch(`/admin/doctors/${id}/activate`),
  deactivateDoctor: (id) => api.patch(`/admin/doctors/${id}/deactivate`),
  deleteDoctor: (id) => api.delete(`/admin/doctors/${id}`),
  patients: (params) => api.get('/admin/patients', { params }),
  receptionists: (params) => api.get('/admin/receptionists', { params }),
  createReceptionist: (data) => api.post('/admin/receptionists', data),
  updateReceptionist: (id, data) => api.patch(`/admin/receptionists/${id}`, data),
  activateReceptionist: (id) => api.patch(`/admin/receptionists/${id}/activate`),
  deactivateReceptionist: (id) => api.patch(`/admin/receptionists/${id}/deactivate`),
  deleteReceptionist: (id) => api.delete(`/admin/receptionists/${id}`),
  hospital: () => api.get('/admin/hospital'),
  updateHospital: (data) => api.patch('/admin/hospital', data),
  updateHospitalBranding: (data) => api.patch('/admin/hospital/branding', data),
  uploadHospitalLogo: (file) => {
    const formData = new FormData();
    formData.append('logo', file);
    return api.post('/admin/hospital/branding/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  uploadHospitalCover: (file) => {
    const formData = new FormData();
    formData.append('cover', file);
    return api.post('/admin/hospital/branding/cover', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  removeHospitalLogo: () => api.delete('/admin/hospital/branding/logo'),
  removeHospitalCover: () => api.delete('/admin/hospital/branding/cover'),
  uploadBrandingAsset: (file, assetName) => {
    const formData = new FormData();
    formData.append('image', file);
    formData.append('assetName', assetName);
    return api.post('/admin/hospital/branding/asset', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  removeAboutImage: () => api.delete('/admin/hospital/branding/about-image'),
  departments: () => api.get('/admin/departments'),
  createDepartment: (data) => api.post('/admin/departments', data),
  updateDepartment: (id, data) => api.patch(`/admin/departments/${id}`, data),
  deleteDepartment: (id) => api.delete(`/admin/departments/${id}`),
  loyaltyRules: () => api.get('/admin/loyalty-rules'),
  createLoyaltyRule: (data) => api.post('/admin/loyalty-rules', data),
  deleteLoyaltyRule: (id) => api.delete(`/admin/loyalty-rules/${id}`),
  announcements: () => api.get('/admin/announcements'),
  createAnnouncement: (data) => api.post('/admin/announcements', data),
  updateAnnouncement: (id, data) => api.patch(`/admin/announcements/${id}`, data),
  deleteAnnouncement: (id) => api.delete(`/admin/announcements/${id}`),
  auditLogs: (limit) => api.get('/admin/audit-logs', { params: limit ? { limit } : {} }),
};

export const platformAPI = {
  dashboard: () => api.get('/platform/dashboard'),
  hospitals: () => api.get('/platform/hospitals'),
  createHospital: (data) => api.post('/platform/hospitals', data),
  hospitalAdmins: () => api.get('/platform/hospital-admins'),
  createHospitalAdmin: (data) => api.post('/platform/hospital-admins', data),
};

export const miscAPI = {
  specializations: () => api.get('/specializations'),
  hospitals: () => api.get('/hospitals'),
  hospitalBySlug: (slug) => api.get(`/hospitals/by-slug/${slug}`),
  publicAnnouncements: (slug) => api.get(`/hospitals/by-slug/${slug}/announcements`),
  publicReviews: (slug) => api.get(`/hospitals/by-slug/${slug}/reviews`),
  notifications: (params) => api.get('/notifications', { params }),
  announcements: () => api.get('/announcements'),
  markNotificationRead: (id) => api.patch(`/notifications/${id}/read`),
  markAllNotificationsRead: () => api.patch('/notifications/read-all'),
  calendar: (params) => api.get('/calendar', { params }),
  search: (q) => api.get('/search', { params: { q } }),
  prescriptions: () => api.get('/prescriptions'),
  downloadPrescriptionPdf: (id) => api.get(`/prescriptions/${id}/pdf`, { responseType: 'blob' }),
  invoices: () => api.get('/invoices'),
  updateProfile: (data) => api.patch('/profile', data),
  submitReview: (data) => api.post('/reviews', data),
};

export const receptionAPI = {
  dashboard: (date) => api.get('/reception/dashboard', { params: date ? { date } : {} }),
  appointments: (params) => api.get('/reception/appointments', { params }),
  queue: (date) => api.get('/reception/queue', { params: { date } }),
  currentPatient: (date) => api.get('/reception/queue/current-patient', { params: { date } }),
  getPatient: (patientId) => api.get(`/reception/patients/${patientId}`),
  invoices: (params) => api.get('/reception/invoices', { params }),
  walkIn: (data) => api.post('/reception/walk-in', data),
  registerPatient: (data) => api.post('/reception/patients', data),
  searchPatients: (q) => api.get('/reception/patients/search', { params: { q } }),
  collectPayment: (data) => api.post('/reception/payments', data),
  collectForPatient: (data) => api.post('/reception/payments/collect', data),
  patientBill: (patientId, appointmentId) => api.get(`/reception/patients/${patientId}/bill`, {
    params: appointmentId ? { appointmentId } : {},
  }),
  cancelAppointment: (id, reason) => api.patch(`/reception/appointments/${id}/cancel`, { reason }),
  callNext: (date) => api.post('/reception/queue/call-next', {}, { params: { date: date || localToday() } }),
  completePatient: (appointmentId, date) => api.post('/reception/queue/complete', { appointmentId }, { params: { date: date || localToday() } }),
  skipPatient: (appointmentId, date) => api.post('/reception/queue/skip', { appointmentId }, { params: { date: date || localToday() } }),
  search: (q) => api.get('/search', { params: { q } }),
};

export const doctorAPI = {
  updateProfile: (data) => api.patch('/doctor/profile', data),
  uploadSignature: (file) => {
    const formData = new FormData();
    formData.append('signature', file);
    return api.post('/doctor/signature', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  getSignatureFile: (config) => api.get('/doctor/signature', config),
  deleteSignature: () => api.delete('/doctor/signature'),
  analytics: (days) => api.get('/doctor/analytics', { params: days ? { days } : {} }),
  getSchedule: () => api.get('/doctor/schedule'),
  updateSchedule: (schedules) => api.put('/doctor/schedule', { schedules }),
  getBreaks: (params) => api.get('/doctor/breaks', { params }),
  createBreak: (data) => api.post('/doctor/breaks', data),
  deleteBreak: (id) => api.delete(`/doctor/breaks/${id}`),
  patientHistory: (patientId) => api.get(`/doctor/patients/${patientId}/history`),
  patients: (params) => api.get('/doctor/patients', { params }),
  createPrescription: (data) => api.post('/doctor/prescriptions', data),
  updatePrescription: (id, data) => api.patch(`/doctor/prescriptions/${id}`, data),
  getAppointmentPrescription: (appointmentId) => api.get(`/doctor/appointments/${appointmentId}/prescription`),
  prescriptions: () => api.get('/prescriptions'),
  receptionists: (params) => api.get('/doctor/receptionists', { params }),
  createReceptionist: (data) => api.post('/doctor/receptionists', data),
  activateReceptionist: (id) => api.patch(`/doctor/receptionists/${id}/activate`),
  deactivateReceptionist: (id) => api.patch(`/doctor/receptionists/${id}/deactivate`),
  deleteReceptionist: (id) => api.delete(`/doctor/receptionists/${id}`),
  invoices: (params) => api.get('/doctor/invoices', { params }),
  patientBill: (patientId, appointmentId) => api.get(`/doctor/patients/${patientId}/bill`, {
    params: appointmentId ? { appointmentId } : {},
  }),
  collectPayment: (data) => api.post('/doctor/payments', data),
  collectForPatient: (data) => api.post('/doctor/payments/collect', data),
};

export const billingAPI = {
  patientBill: (patientId, appointmentId, role = 'doctor') => (
    role === 'reception'
      ? receptionAPI.patientBill(patientId, appointmentId)
      : doctorAPI.patientBill(patientId, appointmentId)
  ),
  collectForPatient: (data, role = 'doctor') => (
    role === 'reception'
      ? receptionAPI.collectForPatient(data)
      : doctorAPI.collectForPatient(data)
  ),
  collectInvoice: (data, role = 'doctor') => (
    role === 'reception'
      ? receptionAPI.collectPayment(data)
      : doctorAPI.collectPayment(data)
  ),
};
