const express = require('express');
const api = require('../controllers/apiController');
const { authenticate, authorize, optionalAuthenticate } = require('../middleware/auth');
const { resolveTenant, verifyTenantAccess } = require('../middleware/tenant');
const { uploadSignature } = require('../middleware/uploadSignature');
const { uploadHospitalLogo, uploadHospitalCover, uploadBrandingAsset } = require('../middleware/uploadHospitalBranding');

const router = express.Router();

// Public
router.get('/hospitals', api.getHospitals);
router.get('/hospitals/by-slug/:slug', api.getHospitalBySlug);
router.get('/hospitals/by-slug/:slug/announcements', api.getPublicAnnouncements);
router.get('/hospitals/by-slug/:slug/reviews', api.getPublicReviews);
router.get('/specializations', resolveTenant, optionalAuthenticate, api.getSpecializations);
router.get('/doctors', resolveTenant, optionalAuthenticate, api.getDoctors);
router.get('/doctors/:id', resolveTenant, optionalAuthenticate, api.getDoctorById);
router.get('/doctors/:doctorId/slots', resolveTenant, optionalAuthenticate, api.getAvailableSlots);

// Authenticated — tenant users must send X-Hospital-Slug matching their hospital
router.use(authenticate);
router.use(resolveTenant);
router.use((req, res, next) => {
  if (req.user?.role === 'super_admin') return next();
  if (req.path.startsWith('/platform')) return next();
  return verifyTenantAccess(req, res, next);
});

router.get('/search', api.globalSearch);
router.get('/notifications', api.getNotifications);
router.get('/announcements', api.getActiveAnnouncements);
router.patch('/notifications/read-all', api.markAllNotificationsRead);
router.patch('/notifications/:id/read', api.markNotificationRead);
router.get('/calendar', api.getCalendar);

// Platform routes (super admin)
router.get('/platform/dashboard', authorize('super_admin'), api.getPlatformDashboard);
router.get('/platform/hospitals', authorize('super_admin'), api.platformListHospitals);
router.post('/platform/hospitals', authorize('super_admin'), api.platformCreateHospital);
router.get('/platform/hospital-admins', authorize('super_admin'), api.platformListHospitalAdmins);
router.post('/platform/hospital-admins', authorize('super_admin'), api.platformCreateHospitalAdmin);

// Patient routes
router.post('/appointments', authorize('patient'), api.bookAppointment);
router.get('/appointments/my', authorize('patient'), api.getMyAppointments);
router.get('/appointments/cancellation-stats', authorize('patient'), api.getCancellationStats);
router.get('/appointments/recent-completion', authorize('patient'), api.getRecentCompletion);
router.patch('/appointments/:id/cancel', authorize('patient'), api.cancelAppointment);
router.patch('/appointments/:id/reschedule', authorize('patient'), api.rescheduleAppointment);
router.get('/queue/live', authorize('patient'), api.getLiveQueue);
router.get('/favorites/doctors', authorize('patient'), api.getFavoriteDoctors);
router.post('/favorites/doctors/:doctorId', authorize('patient'), api.addFavoriteDoctor);
router.delete('/favorites/doctors/:doctorId', authorize('patient'), api.removeFavoriteDoctor);
router.get('/prescriptions', authorize('patient', 'doctor'), api.getPrescriptions);
router.get('/prescriptions/:id/pdf', authorize('patient', 'doctor', 'receptionist'), api.downloadPrescriptionPdf);
router.patch('/doctor/prescriptions/:id', authorize('doctor'), api.updatePrescription);
router.get('/invoices', authorize('patient'), api.getInvoices);
router.patch('/profile', authorize('patient'), api.updatePatientProfile);
router.patch('/doctor/profile', authorize('doctor'), api.updateDoctorProfile);
router.post('/doctor/signature', authorize('doctor'), uploadSignature, api.uploadDoctorSignature);
router.get('/doctor/signature', authorize('doctor'), api.getDoctorSignature);
router.delete('/doctor/signature', authorize('doctor'), api.deleteDoctorSignature);
router.post('/reviews', authorize('patient'), api.submitReview);

// Doctor routes
router.get('/doctor/dashboard', authorize('doctor'), api.getDoctorDashboard);
router.get('/doctor/analytics', authorize('doctor'), api.getDoctorAnalytics);
router.get('/doctor/queue', authorize('doctor'), api.getDoctorQueue);
router.get('/doctor/queue/current-patient', authorize('doctor'), api.getDoctorCurrentPatient);
router.post('/doctor/queue/call-next', authorize('doctor'), api.callNextPatient);
router.post('/doctor/queue/complete', authorize('doctor'), api.completePatient);
router.post('/doctor/queue/skip', authorize('doctor'), api.skipPatient);
router.post('/doctor/queue/pause', authorize('doctor'), api.pauseQueue);
router.post('/doctor/queue/resume', authorize('doctor'), api.resumeQueue);
router.get('/doctor/schedule', authorize('doctor'), api.getDoctorSchedule);
router.put('/doctor/schedule', authorize('doctor'), api.updateSchedule);
router.get('/doctor/breaks', authorize('doctor'), api.getDoctorBreaks);
router.post('/doctor/breaks', authorize('doctor'), api.createDoctorBreak);
router.delete('/doctor/breaks/:id', authorize('doctor'), api.deleteDoctorBreak);
router.get('/doctor/patients', authorize('doctor'), api.doctorListPatients);
router.get('/doctor/patients/:patientId/history', authorize('doctor'), api.getPatientHistory);
router.post('/doctor/prescriptions', authorize('doctor'), api.createPrescription);
router.get('/doctor/appointments/:appointmentId/prescription', authorize('doctor'), api.getAppointmentPrescription);
router.get('/doctor/receptionists', authorize('doctor'), api.doctorListReceptionists);
router.post('/doctor/receptionists', authorize('doctor'), api.doctorCreateReceptionist);
router.patch('/doctor/receptionists/:id/activate', authorize('doctor'), api.doctorActivateReceptionist);
router.patch('/doctor/receptionists/:id/deactivate', authorize('doctor'), api.doctorDeactivateReceptionist);
router.delete('/doctor/receptionists/:id', authorize('doctor'), api.doctorDeleteReceptionist);
router.get('/doctor/invoices', authorize('doctor'), api.getDoctorInvoices);
router.get('/doctor/patients/:patientId/bill', authorize('doctor'), api.getPatientBill);
router.post('/doctor/payments', authorize('doctor'), api.collectPayment);
router.post('/doctor/payments/collect', authorize('doctor'), api.collectPatientPayment);

// Receptionist routes
router.get('/reception/dashboard', authorize('receptionist'), api.getReceptionDashboard);
router.get('/reception/appointments', authorize('receptionist'), api.getReceptionAppointments);
router.get('/reception/queue', authorize('receptionist'), api.getReceptionQueue);
router.get('/reception/queue/current-patient', authorize('receptionist'), api.getReceptionCurrentPatient);
router.get('/reception/patients/search', authorize('receptionist'), api.searchPatients);
router.get('/reception/patients/:patientId/bill', authorize('receptionist'), api.getPatientBill);
router.get('/reception/patients/:patientId', authorize('receptionist'), api.getReceptionPatient);
router.get('/reception/invoices', authorize('receptionist'), api.getReceptionInvoices);
router.post('/reception/walk-in', authorize('receptionist'), api.createWalkIn);
router.post('/reception/patients', authorize('receptionist'), api.receptionRegisterPatient);
router.post('/reception/payments', authorize('receptionist'), api.collectPayment);
router.post('/reception/payments/collect', authorize('receptionist'), api.collectPatientPayment);
router.patch('/reception/appointments/:id/cancel', authorize('receptionist'), api.receptionCancelAppointment);
router.post('/reception/queue/call-next', authorize('receptionist'), api.receptionCallNext);
router.post('/reception/queue/complete', authorize('receptionist'), api.receptionCompletePatient);
router.post('/reception/queue/skip', authorize('receptionist'), api.receptionSkipPatient);

// Hospital admin routes
router.get('/admin/dashboard', authorize('hospital_admin'), api.getAdminDashboard);
router.get('/admin/doctors', authorize('hospital_admin'), api.adminListDoctors);
router.post('/admin/doctors', authorize('hospital_admin'), api.adminCreateDoctor);
router.patch('/admin/doctors/:id/activate', authorize('hospital_admin'), api.adminActivateDoctor);
router.patch('/admin/doctors/:id/deactivate', authorize('hospital_admin'), api.adminDeactivateDoctor);
router.delete('/admin/doctors/:id', authorize('hospital_admin'), api.adminDeleteDoctor);
router.get('/admin/patients', authorize('hospital_admin'), api.adminListPatients);
router.get('/admin/receptionists', authorize('hospital_admin'), api.adminListReceptionists);
router.post('/admin/receptionists', authorize('hospital_admin'), api.adminCreateReceptionist);
router.patch('/admin/receptionists/:id', authorize('hospital_admin'), api.adminUpdateReceptionist);
router.patch('/admin/receptionists/:id/activate', authorize('hospital_admin'), api.adminActivateReceptionist);
router.patch('/admin/receptionists/:id/deactivate', authorize('hospital_admin'), api.adminDeactivateReceptionist);
router.delete('/admin/receptionists/:id', authorize('hospital_admin'), api.adminDeleteReceptionist);
router.get('/admin/hospital', authorize('hospital_admin'), api.adminGetHospital);
router.patch('/admin/hospital', authorize('hospital_admin'), api.adminUpdateHospital);
router.patch('/admin/hospital/branding', authorize('hospital_admin'), api.adminUpdateHospitalBranding);
router.post('/admin/hospital/branding/logo', authorize('hospital_admin'), uploadHospitalLogo, api.adminUploadHospitalLogo);
router.post('/admin/hospital/branding/cover', authorize('hospital_admin'), uploadHospitalCover, api.adminUploadHospitalCover);
router.delete('/admin/hospital/branding/logo', authorize('hospital_admin'), api.adminRemoveHospitalLogo);
router.delete('/admin/hospital/branding/cover', authorize('hospital_admin'), api.adminRemoveHospitalCover);
router.post('/admin/hospital/branding/asset', authorize('hospital_admin'), uploadBrandingAsset, api.adminUploadBrandingAsset);
router.delete('/admin/hospital/branding/about-image', authorize('hospital_admin'), api.adminRemoveAboutImage);
router.get('/admin/departments', authorize('hospital_admin'), api.adminListDepartments);
router.post('/admin/departments', authorize('hospital_admin'), api.adminCreateDepartment);
router.patch('/admin/departments/:id', authorize('hospital_admin'), api.adminUpdateDepartment);
router.delete('/admin/departments/:id', authorize('hospital_admin'), api.adminDeleteDepartment);
router.get('/admin/loyalty-rules', authorize('hospital_admin'), api.adminListLoyaltyRules);
router.post('/admin/loyalty-rules', authorize('hospital_admin'), api.adminCreateLoyaltyRule);
router.delete('/admin/loyalty-rules/:id', authorize('hospital_admin'), api.adminDeleteLoyaltyRule);
router.get('/admin/announcements', authorize('hospital_admin'), api.adminListAnnouncements);
router.post('/admin/announcements', authorize('hospital_admin'), api.adminCreateAnnouncement);
router.patch('/admin/announcements/:id', authorize('hospital_admin'), api.adminUpdateAnnouncement);
router.delete('/admin/announcements/:id', authorize('hospital_admin'), api.adminDeleteAnnouncement);
router.get('/admin/audit-logs', authorize('hospital_admin'), api.adminListAuditLogs);

module.exports = router;
