export function resolveAssetUrl(url) {
  if (url === null || url === undefined) return null;
  const str = String(url).trim();
  if (!str || str === 'null' || str === 'undefined') return null;
  if (str.startsWith('http://') || str.startsWith('https://') || str.startsWith('data:')) return str;
  return str.startsWith('/') ? str : `/${str}`;
}

export function brandButtonStyle(primary) {
  return { backgroundColor: primary, color: '#ffffff' };
}

export function brandLinkStyle(primary) {
  return { color: primary };
}

export function brandAuthVars(primary, secondary) {
  return {
    '--brand-primary': primary,
    '--brand-secondary': secondary,
  };
}

export const defaultWhyChoosePoints = [
  { title: 'Expert Doctors', description: 'Experienced specialists across multiple departments.' },
  { title: 'Easy Online Booking', description: 'Book appointments and track your queue from anywhere.' },
  { title: 'Trusted Care', description: 'Patient-first approach with transparent billing and support.' },
];

export const defaultStats = [
  { value: '15+', label: 'Years of Excellence' },
  { value: '25+', label: 'Specialist Doctors' },
  { value: '1L+', label: 'Happy Patients' },
  { value: '24/7', label: 'Emergency Support' },
];

export const defaultServices = [
  { title: 'Cardiology', description: 'Advanced heart care, diagnostics, and preventive screening.' },
  { title: 'Dermatology', description: 'Skin treatments, allergy care, and cosmetic dermatology.' },
  { title: 'Emergency Care', description: 'Round-the-clock emergency and trauma support.' },
  { title: 'Diagnostics', description: 'Lab tests, imaging, and health checkup packages.' },
  { title: 'General Medicine', description: 'Primary care, chronic disease management, and follow-ups.' },
  { title: 'Pediatrics', description: 'Compassionate care for infants, children, and teens.' },
];

export const defaultOpeningHours = [
  { label: 'Outpatient (Mon–Sat)', hours: '8:00 AM – 8:00 PM' },
  { label: 'Sunday OPD', hours: '9:00 AM – 2:00 PM' },
  { label: 'Emergency', hours: 'Open 24 Hours' },
];

export const defaultTestimonials = [
  {
    name: 'Raj Kumar',
    text: 'Smooth online booking and very caring staff. The doctor explained everything clearly.',
    rating: 5,
  },
  {
    name: 'Anita Mehta',
    text: 'Short wait times and excellent treatment. I highly recommend this hospital.',
    rating: 5,
  },
  {
    name: 'Rohit Patel',
    text: 'Professional reception team and easy prescription download from the patient portal.',
    rating: 5,
  },
];

export const defaultAccreditations = ['NABH Accredited', 'ISO 9001 Certified', 'Digital Health Ready'];

export const defaultQuickHelplines = [
  { label: 'Main Hospital', phone: '' },
  { label: 'Blood Bank', phone: '+91-9000000101' },
  { label: 'Ambulance', phone: '+91-9000000102' },
  { label: 'Appointment Desk', phone: '+91-9000000103' },
];

export const defaultQuickLinks = [
  { title: 'Online Appointment', description: 'Book OPD slots from home', action: 'register', phone: '', url: '' },
  { title: 'Emergency / Trauma', description: '24/7 emergency care helpline', action: 'phone', phone: '', url: '' },
  { title: 'Find Doctors', description: 'Browse specialists and profiles', action: 'doctors', phone: '', url: '' },
  { title: 'Blood Bank', description: 'Donation and transfusion services', action: 'phone', phone: '+91-9000000101', url: '' },
  { title: 'Patient Portal', description: 'Queue, records and prescriptions', action: 'login', phone: '', url: '' },
  { title: 'Contact Directory', description: 'Address, phone and visiting hours', action: 'contact', phone: '', url: '' },
];

export const defaultFacilities = [
  { title: '24/7 Trauma Center', description: 'Dedicated emergency and trauma care with rapid response teams.' },
  { title: 'Blood Bank', description: 'Safe blood transfusion and voluntary donation support.' },
  { title: 'Advanced ICU', description: 'Critical care units with round-the-clock monitoring.' },
  { title: 'Diagnostic Center', description: 'Laboratory, imaging, and preventive health screening.' },
  { title: 'Inpatient Wards', description: 'General, specialty, and post-operative inpatient care.' },
  { title: 'Pharmacy & Scheme Desk', description: 'Medicines plus Ayushman Bharat and insurance assistance.' },
];

export const defaultPatientGuideSteps = [
  { title: 'Register / Login', description: 'Create a patient account or sign in with your registered mobile number.' },
  { title: 'Book OPD Appointment', description: 'Choose department, doctor, date, and available slot online.' },
  { title: 'Visit Reception', description: 'Arrive on time with ID proof for registration and queue check-in.' },
  { title: 'Consultation & Care', description: 'Meet your doctor for diagnosis, treatment, or admission advice.' },
  { title: 'Reports & Follow-up', description: 'Download prescriptions and reports from the patient portal.' },
];

export const defaultHealthSchemes = [
  { title: 'Ayushman Bharat (PM-JAY)', description: 'Cashless treatment for eligible beneficiaries under the national health mission.' },
  { title: 'Maa Card / Maternal Care', description: 'Support for high-risk pregnancy and maternal health services.' },
  { title: 'ESIC & Government Schemes', description: 'Approved coverage for insured workers and scheme card holders.' },
  { title: 'Corporate & Insurance', description: 'Cashless and reimbursement support for approved insurers.' },
];

export const defaultLeadership = [
  { name: 'Hospital Administrator', designation: 'Medical Superintendent', phone: '', email: '' },
  { name: 'Head of Medicine', designation: 'Chief of Medical Services', phone: '', email: '' },
];

export const defaultImportantLinks = [
  { title: 'Patient Registration Guide', url: '#patient-guide' },
  { title: 'Health Schemes', url: '#schemes' },
  { title: 'Hospital Facilities', url: '#facilities' },
];

export const defaultPortalCards = [
  { role: 'patient', label: 'Patient Portal', description: 'Book appointments & track queue', enabled: true },
  { role: 'doctor', label: 'Doctor Portal', description: 'Manage patients & prescriptions', enabled: true },
  { role: 'receptionist', label: 'Reception Portal', description: 'Walk-ins, billing & queue', enabled: true },
  { role: 'hospital_admin', label: 'Admin Portal', description: 'Hospital analytics & doctors', enabled: true },
];

export const defaultBranding = {
  logoUrl: null,
  coverImageUrl: null,
  aboutImageUrl: null,
  welcomeTitle: 'Welcome Back',
  welcomeSubtitle: 'Access your personalized healthcare dashboard.',
  tagline: 'Compassionate care, advanced medicine.',
  primaryColor: '#0ea5e9',
  secondaryColor: '#0369a1',
  landingTitle: '',
  landingSubtitle: 'Quality healthcare with online appointments, live queue tracking, and digital prescriptions.',
  landingTagline: 'Compassionate care, advanced medicine.',
  whyChooseTitle: 'Why Choose Us',
  whyChooseSubtitle: 'Everything you need for a smooth healthcare experience, from booking to follow-up care.',
  whyChoosePoints: defaultWhyChoosePoints,
  showWhyChoose: true,
  showDoctorsOnLanding: true,
  doctorsTitle: 'Our Doctors & OPD Consultants',
  doctorsSubtitle: '',
  featuredDoctorIds: [],
  landingCtaText: 'Book Appointment',
  landingSecondaryCtaText: 'Emergency Care',
  landingFooterText: '',
  showEmergencyBar: true,
  showHero: true,
  emergencyLabel: '24/7 Emergency Helpline',
  emergencyPhone: '',
  showStats: true,
  statsTitle: '',
  statsSubtitle: '',
  stats: defaultStats,
  showAbout: true,
  aboutTitle: '',
  aboutText: '',
  aboutMission: '',
  showServices: true,
  servicesTitle: 'Services & Departments',
  servicesSubtitle: 'Specialist departments and outpatient services for comprehensive treatment.',
  services: defaultServices,
  showHours: true,
  hoursTitle: 'Visiting Hours',
  openingHours: defaultOpeningHours,
  showTestimonials: true,
  testimonialsTitle: 'What Our Patients Say',
  testimonials: defaultTestimonials,
  showAccreditations: true,
  accreditations: defaultAccreditations,
  showAnnouncements: true,
  announcementsTitle: 'Hospital Updates & Notices',
  showContactSection: true,
  showContact: true,
  contactTitle: 'Visit Us',
  contactSubtitle: 'Walk in during OPD hours or book an appointment online. Our team is ready to help.',
  mapLink: '',
  showCtaBanner: true,
  ctaBannerTitle: 'Need medical care today?',
  ctaBannerText: 'Book an appointment online in minutes or visit our emergency department.',
  ctaBannerButton: 'Book Appointment',
  showQuickHelplines: true,
  quickHelplines: defaultQuickHelplines,
  showQuickLinks: true,
  quickLinksTitle: 'Patient Services',
  quickLinksSubtitle: 'Quick access to appointments, emergency services, and patient resources.',
  quickLinks: defaultQuickLinks,
  showFacilities: true,
  facilitiesTitle: 'Hospital Facilities',
  facilitiesSubtitle: 'Modern infrastructure and essential services for outpatient, inpatient, and emergency care.',
  facilities: defaultFacilities,
  showPatientGuide: true,
  patientGuideTitle: 'Patient Care Guide',
  patientGuideSubtitle: 'Step-by-step guidance for outpatient visits, registration, and follow-up care.',
  patientGuideSteps: defaultPatientGuideSteps,
  showHealthSchemes: true,
  healthSchemesTitle: 'Health Schemes & Insurance',
  healthSchemes: defaultHealthSchemes,
  showLeadership: true,
  leadershipTitle: 'Hospital Leadership',
  leadershipSubtitle: 'Hospital administration and key medical leadership.',
  leadership: defaultLeadership,
  showVision: true,
  visionTitle: 'Our Vision',
  visionText: 'To be a leading center of excellence in affordable, ethical, and compassionate healthcare for all.',
  showImportantLinks: true,
  importantLinks: defaultImportantLinks,
  showSocialLinks: true,
  socialLinks: { facebook: '', twitter: '', instagram: '', youtube: '' },
  showPortals: true,
  portalsTitle: 'Staff & Patient Portals',
  portalsSubtitle: 'Secure access for hospital staff and registered patients.',
  portalCards: defaultPortalCards,
};

export function mergeBranding(hospital) {
  const merged = { ...defaultBranding, ...(hospital?.branding || {}) };
  const hospitalName = hospital?.name || 'Our Hospital';

  if (!merged.landingTitle) merged.landingTitle = `Welcome to ${hospitalName}`;
  if (!merged.landingTagline && merged.tagline) merged.landingTagline = merged.tagline;
  if (!merged.aboutTitle) merged.aboutTitle = `About ${hospitalName}`;
  if (!merged.aboutText) {
    merged.aboutText = `${hospitalName} is a trusted multi-specialty hospital committed to accessible, compassionate, and technology-enabled healthcare.`;
  }
  if (!merged.aboutMission) {
    merged.aboutMission = 'Our mission is to deliver safe, affordable, and patient-centered care through skilled doctors and modern facilities.';
  }
  if (!merged.emergencyPhone && hospital?.phone) merged.emergencyPhone = hospital.phone;
  if (!Array.isArray(merged.whyChoosePoints) || merged.whyChoosePoints.length === 0) merged.whyChoosePoints = defaultWhyChoosePoints;
  if (!Array.isArray(merged.stats) || merged.stats.length === 0) merged.stats = defaultStats;
  if (!Array.isArray(merged.services) || merged.services.length === 0) merged.services = defaultServices;
  if (!Array.isArray(merged.openingHours) || merged.openingHours.length === 0) merged.openingHours = defaultOpeningHours;
  if (!Array.isArray(merged.testimonials) || merged.testimonials.length === 0) merged.testimonials = defaultTestimonials;
  if (!Array.isArray(merged.accreditations) || merged.accreditations.length === 0) merged.accreditations = defaultAccreditations;
  if (!Array.isArray(merged.quickHelplines) || merged.quickHelplines.length === 0) merged.quickHelplines = defaultQuickHelplines;
  if (!Array.isArray(merged.quickLinks) || merged.quickLinks.length === 0) merged.quickLinks = defaultQuickLinks;
  if (!Array.isArray(merged.facilities) || merged.facilities.length === 0) merged.facilities = defaultFacilities;
  if (!Array.isArray(merged.patientGuideSteps) || merged.patientGuideSteps.length === 0) merged.patientGuideSteps = defaultPatientGuideSteps;
  if (!Array.isArray(merged.healthSchemes) || merged.healthSchemes.length === 0) merged.healthSchemes = defaultHealthSchemes;
  if (!Array.isArray(merged.leadership) || merged.leadership.length === 0) merged.leadership = defaultLeadership;
  if (!Array.isArray(merged.importantLinks) || merged.importantLinks.length === 0) merged.importantLinks = defaultImportantLinks;
  if (!Array.isArray(merged.portalCards) || merged.portalCards.length === 0) merged.portalCards = defaultPortalCards;
  merged.quickHelplines = merged.quickHelplines.map((item) => ({
    ...item,
    phone: item.phone || (item.label === 'Main Hospital' ? hospital?.phone || merged.emergencyPhone : item.phone),
  }));

  return merged;
}

export function updateBrandingList(setBranding, branding, listKey, index, field, value) {
  const items = [...(branding[listKey] || defaultBranding[listKey] || [])];
  items[index] = { ...items[index], [field]: value };
  setBranding({ ...branding, [listKey]: items });
}

export function addBrandingListItem(setBranding, branding, listKey, emptyItem, max) {
  const items = [...(branding[listKey] || defaultBranding[listKey] || [])];
  if (items.length >= max) return;
  items.push(emptyItem);
  setBranding({ ...branding, [listKey]: items });
}

export function removeBrandingListItem(setBranding, branding, listKey, index, min = 1) {
  const items = [...(branding[listKey] || defaultBranding[listKey] || [])];
  if (items.length <= min) return;
  items.splice(index, 1);
  setBranding({ ...branding, [listKey]: items });
}
