function parseSettings(settings) {
  if (!settings) return {};
  if (typeof settings === 'string') {
    try {
      return JSON.parse(settings);
    } catch {
      return {};
    }
  }
  return settings;
}

function normalizeOptionalUrl(value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim();
  if (!str || str === 'null' || str === 'undefined') return null;
  return str;
}

const defaultWhyChoosePoints = [
  { title: 'Expert Doctors', description: 'Experienced specialists across multiple departments.' },
  { title: 'Easy Online Booking', description: 'Book appointments and track your queue from anywhere.' },
  { title: 'Trusted Care', description: 'Patient-first approach with transparent billing and support.' },
];

const defaultStats = [
  { value: '15+', label: 'Years of Excellence' },
  { value: '25+', label: 'Specialist Doctors' },
  { value: '1L+', label: 'Happy Patients' },
  { value: '24/7', label: 'Emergency Support' },
];

const defaultServices = [
  { title: 'Cardiology', description: 'Advanced heart care, diagnostics, and preventive screening.' },
  { title: 'Dermatology', description: 'Skin treatments, allergy care, and cosmetic dermatology.' },
  { title: 'Emergency Care', description: 'Round-the-clock emergency and trauma support.' },
  { title: 'Diagnostics', description: 'Lab tests, imaging, and health checkup packages.' },
  { title: 'General Medicine', description: 'Primary care, chronic disease management, and follow-ups.' },
  { title: 'Pediatrics', description: 'Compassionate care for infants, children, and teens.' },
];

const defaultOpeningHours = [
  { label: 'Outpatient (Mon–Sat)', hours: '8:00 AM – 8:00 PM' },
  { label: 'Sunday OPD', hours: '9:00 AM – 2:00 PM' },
  { label: 'Emergency', hours: 'Open 24 Hours' },
];

const defaultTestimonials = [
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

const defaultAccreditations = ['NABH Accredited', 'ISO 9001 Certified', 'Digital Health Ready'];

const defaultQuickHelplines = [
  { label: 'Main Hospital', phone: '' },
  { label: 'Blood Bank', phone: '+91-9000000101' },
  { label: 'Ambulance', phone: '+91-9000000102' },
  { label: 'Appointment Desk', phone: '+91-9000000103' },
];

const defaultQuickLinks = [
  { title: 'Online Appointment', description: 'Book OPD slots from home', action: 'register', phone: '', url: '' },
  { title: 'Emergency / Trauma', description: '24/7 emergency care helpline', action: 'phone', phone: '', url: '' },
  { title: 'Find Doctors', description: 'Browse specialists and profiles', action: 'doctors', phone: '', url: '' },
  { title: 'Blood Bank', description: 'Donation and transfusion services', action: 'phone', phone: '+91-9000000101', url: '' },
  { title: 'Patient Portal', description: 'Queue, records and prescriptions', action: 'login', phone: '', url: '' },
  { title: 'Contact Directory', description: 'Address, phone and visiting hours', action: 'contact', phone: '', url: '' },
];

const defaultFacilities = [
  { title: '24/7 Trauma Center', description: 'Dedicated emergency and trauma care with rapid response teams.' },
  { title: 'Blood Bank', description: 'Safe blood transfusion and voluntary donation support.' },
  { title: 'Advanced ICU', description: 'Critical care units with round-the-clock monitoring.' },
  { title: 'Diagnostic Center', description: 'Laboratory, imaging, and preventive health screening.' },
  { title: 'Inpatient Wards', description: 'General, specialty, and post-operative inpatient care.' },
  { title: 'Pharmacy & Scheme Desk', description: 'Medicines plus Ayushman Bharat and insurance assistance.' },
];

const defaultPatientGuideSteps = [
  { title: 'Register / Login', description: 'Create a patient account or sign in with your registered mobile number.' },
  { title: 'Book OPD Appointment', description: 'Choose department, doctor, date, and available slot online.' },
  { title: 'Visit Reception', description: 'Arrive on time with ID proof for registration and queue check-in.' },
  { title: 'Consultation & Care', description: 'Meet your doctor for diagnosis, treatment, or admission advice.' },
  { title: 'Reports & Follow-up', description: 'Download prescriptions and reports from the patient portal.' },
];

const defaultHealthSchemes = [
  { title: 'Ayushman Bharat (PM-JAY)', description: 'Cashless treatment for eligible beneficiaries under the national health mission.' },
  { title: 'Maa Card / Maternal Care', description: 'Support for high-risk pregnancy and maternal health services.' },
  { title: 'ESIC & Government Schemes', description: 'Approved coverage for insured workers and scheme card holders.' },
  { title: 'Corporate & Insurance', description: 'Cashless and reimbursement support for approved insurers.' },
];

const defaultLeadership = [
  { name: 'Hospital Administrator', designation: 'Medical Superintendent', phone: '', email: '' },
  { name: 'Head of Medicine', designation: 'Chief of Medical Services', phone: '', email: '' },
];

const defaultImportantLinks = [
  { title: 'Patient Registration Guide', url: '#patient-guide' },
  { title: 'Health Schemes', url: '#schemes' },
  { title: 'Hospital Facilities', url: '#facilities' },
];

const defaultPortalCards = [
  { role: 'patient', label: 'Patient Portal', description: 'Book appointments & track queue', enabled: true },
  { role: 'doctor', label: 'Doctor Portal', description: 'Manage patients & prescriptions', enabled: true },
  { role: 'receptionist', label: 'Reception Portal', description: 'Walk-ins, billing & queue', enabled: true },
  { role: 'hospital_admin', label: 'Admin Portal', description: 'Hospital analytics & doctors', enabled: true },
];

function normalizeList(items, defaults, max, mapFn) {
  if (!Array.isArray(items) || items.length === 0) return defaults;
  return items.slice(0, max).map(mapFn).filter(Boolean);
}

function normalizeWhyChoosePoints(points) {
  return normalizeList(
    points,
    defaultWhyChoosePoints,
    6,
    (point) => ({
      title: String(point?.title || '').trim(),
      description: String(point?.description || '').trim(),
    })
  ).filter((point) => point.title || point.description);
}

function normalizeStats(stats) {
  return normalizeList(
    stats,
    defaultStats,
    4,
    (item) => ({
      value: String(item?.value || '').trim(),
      label: String(item?.label || '').trim(),
    })
  ).filter((item) => item.value || item.label);
}

function normalizeServices(services) {
  return normalizeList(
    services,
    defaultServices,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      description: String(item?.description || '').trim(),
      imageUrl: String(item?.imageUrl || '').trim() || null,
    })
  ).filter((item) => item.title || item.description);
}

function normalizeOpeningHours(hours) {
  return normalizeList(
    hours,
    defaultOpeningHours,
    6,
    (item) => ({
      label: String(item?.label || '').trim(),
      hours: String(item?.hours || '').trim(),
    })
  ).filter((item) => item.label || item.hours);
}

function normalizeTestimonials(testimonials) {
  return normalizeList(
    testimonials,
    defaultTestimonials,
    6,
    (item) => ({
      name: String(item?.name || '').trim(),
      text: String(item?.text || '').trim(),
      rating: Math.min(5, Math.max(1, parseInt(item?.rating, 10) || 5)),
    })
  ).filter((item) => item.name || item.text);
}

function normalizeAccreditations(accreditations) {
  if (!Array.isArray(accreditations) || accreditations.length === 0) return defaultAccreditations;
  return accreditations
    .slice(0, 8)
    .map((item) => String(item || '').trim())
    .filter(Boolean);
}

function normalizeQuickHelplines(items, fallbackPhone = '') {
  return normalizeList(
    items,
    defaultQuickHelplines.map((item) => ({
      ...item,
      phone: item.phone || (item.label === 'Main Hospital' ? fallbackPhone : item.phone),
    })),
    8,
    (item) => ({
      label: String(item?.label || '').trim(),
      phone: String(item?.phone || '').trim(),
    })
  ).filter((item) => item.label);
}

function normalizeQuickLinks(items) {
  return normalizeList(
    items,
    defaultQuickLinks,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      description: String(item?.description || '').trim(),
      action: String(item?.action || 'register').trim(),
      phone: String(item?.phone || '').trim(),
      url: String(item?.url || '').trim(),
    })
  ).filter((item) => item.title);
}

function normalizeFacilities(items) {
  return normalizeList(
    items,
    defaultFacilities,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      description: String(item?.description || '').trim(),
      imageUrl: String(item?.imageUrl || '').trim() || null,
    })
  ).filter((item) => item.title || item.description);
}

function normalizePatientGuideSteps(items) {
  return normalizeList(
    items,
    defaultPatientGuideSteps,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      description: String(item?.description || '').trim(),
    })
  ).filter((item) => item.title || item.description);
}

function normalizeHealthSchemes(items) {
  return normalizeList(
    items,
    defaultHealthSchemes,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      description: String(item?.description || '').trim(),
    })
  ).filter((item) => item.title || item.description);
}

function normalizeLeadership(items) {
  return normalizeList(
    items,
    defaultLeadership,
    6,
    (item) => ({
      name: String(item?.name || '').trim(),
      designation: String(item?.designation || '').trim(),
      phone: String(item?.phone || '').trim(),
      email: String(item?.email || '').trim(),
      imageUrl: String(item?.imageUrl || '').trim() || null,
    })
  ).filter((item) => item.name || item.designation);
}

function normalizePortalCards(items) {
  return normalizeList(
    items,
    defaultPortalCards,
    6,
    (item) => ({
      role: String(item?.role || '').trim(),
      label: String(item?.label || '').trim(),
      description: String(item?.description || '').trim(),
      enabled: item?.enabled !== false,
    })
  ).filter((item) => item.role && item.label);
}

function normalizeImportantLinks(items) {
  return normalizeList(
    items,
    defaultImportantLinks,
    8,
    (item) => ({
      title: String(item?.title || '').trim(),
      url: String(item?.url || '').trim(),
    })
  ).filter((item) => item.title);
}

function normalizeSocialLinks(links) {
  const source = links && typeof links === 'object' ? links : {};
  return {
    facebook: String(source.facebook || '').trim(),
    twitter: String(source.twitter || '').trim(),
    instagram: String(source.instagram || '').trim(),
    youtube: String(source.youtube || '').trim(),
  };
}

function getBranding(hospital) {
  const settings = parseSettings(hospital?.settings);
  const branding = settings.branding || {};
  const hospitalName = hospital?.name || 'Our Hospital';

  return {
    logoUrl: normalizeOptionalUrl(hospital?.logo_url || branding.logoUrl),
    coverImageUrl: normalizeOptionalUrl(branding.coverImageUrl),
    aboutImageUrl: normalizeOptionalUrl(branding.aboutImageUrl),
    welcomeTitle: branding.welcomeTitle || 'Welcome Back',
    welcomeSubtitle: branding.welcomeSubtitle || 'Access your personalized healthcare dashboard.',
    tagline: branding.tagline || 'Compassionate care, advanced medicine.',
    primaryColor: branding.primaryColor || '#0ea5e9',
    secondaryColor: branding.secondaryColor || '#0369a1',
    landingTitle: branding.landingTitle || `Welcome to ${hospitalName}`,
    landingSubtitle:
      branding.landingSubtitle
      || 'Quality healthcare with online appointments, live queue tracking, and digital prescriptions.',
    landingTagline: branding.landingTagline || branding.tagline || 'Compassionate care, advanced medicine.',
    whyChooseTitle: branding.whyChooseTitle || 'Why Choose Us',
    whyChooseSubtitle:
      branding.whyChooseSubtitle
      || 'Everything you need for a smooth healthcare experience, from booking to follow-up care.',
    whyChoosePoints: normalizeWhyChoosePoints(branding.whyChoosePoints),
    showWhyChoose: branding.showWhyChoose !== false,
    showDoctorsOnLanding: branding.showDoctorsOnLanding !== false,
    doctorsTitle: branding.doctorsTitle || 'Our Doctors & OPD Consultants',
    doctorsSubtitle: branding.doctorsSubtitle || '',
    featuredDoctorIds: Array.isArray(branding.featuredDoctorIds)
      ? branding.featuredDoctorIds.filter(Boolean)
      : [],
    landingCtaText: branding.landingCtaText || 'Book Appointment',
    landingSecondaryCtaText: branding.landingSecondaryCtaText || 'Emergency Care',
    landingFooterText: branding.landingFooterText || '',
    showEmergencyBar: branding.showEmergencyBar !== false,
    showHero: branding.showHero !== false,
    emergencyLabel: branding.emergencyLabel || '24/7 Emergency Helpline',
    emergencyPhone: branding.emergencyPhone || hospital?.phone || '',
    showStats: branding.showStats !== false,
    statsTitle: branding.statsTitle || '',
    statsSubtitle: branding.statsSubtitle || '',
    stats: normalizeStats(branding.stats),
    showAbout: branding.showAbout !== false,
    aboutTitle: branding.aboutTitle || `About ${hospitalName}`,
    aboutText:
      branding.aboutText
      || `${hospitalName} is a trusted multi-specialty hospital committed to accessible, compassionate, and technology-enabled healthcare for every patient and family we serve.`,
    aboutMission:
      branding.aboutMission
      || 'Our mission is to deliver safe, affordable, and patient-centered care through skilled doctors, modern facilities, and seamless digital services.',
    showServices: branding.showServices !== false,
    servicesTitle: branding.servicesTitle || 'Services & Departments',
    servicesSubtitle:
      branding.servicesSubtitle
      || 'Specialist departments and outpatient services for comprehensive treatment.',
    services: normalizeServices(branding.services),
    showHours: branding.showHours !== false,
    hoursTitle: branding.hoursTitle || 'Visiting Hours',
    openingHours: normalizeOpeningHours(branding.openingHours),
    showTestimonials: branding.showTestimonials !== false,
    testimonialsTitle: branding.testimonialsTitle || 'What Our Patients Say',
    testimonials: normalizeTestimonials(branding.testimonials),
    showAccreditations: branding.showAccreditations !== false,
    accreditations: normalizeAccreditations(branding.accreditations),
    showAnnouncements: branding.showAnnouncements !== false,
    announcementsTitle: branding.announcementsTitle || 'Hospital Updates & Notices',
    showContactSection: branding.showContactSection !== false,
    showContact: branding.showContact !== false,
    contactTitle: branding.contactTitle || 'Visit Us',
    contactSubtitle:
      branding.contactSubtitle
      || 'Walk in during OPD hours or book an appointment online. Our team is ready to help.',
    mapLink: branding.mapLink || '',
    showCtaBanner: branding.showCtaBanner !== false,
    ctaBannerTitle: branding.ctaBannerTitle || 'Need medical care today?',
    ctaBannerText: branding.ctaBannerText || 'Book an appointment online in minutes or visit our emergency department.',
    ctaBannerButton: branding.ctaBannerButton || 'Book Appointment',
    showQuickHelplines: branding.showQuickHelplines !== false,
    quickHelplines: normalizeQuickHelplines(branding.quickHelplines, hospital?.phone || ''),
    showQuickLinks: branding.showQuickLinks !== false,
    quickLinksTitle: branding.quickLinksTitle || 'Patient Services',
    quickLinks: normalizeQuickLinks(branding.quickLinks),
    showFacilities: branding.showFacilities !== false,
    facilitiesTitle: branding.facilitiesTitle || 'Hospital Facilities',
    facilitiesSubtitle:
      branding.facilitiesSubtitle
      || 'Modern infrastructure and essential services for outpatient, inpatient, and emergency care.',
    facilities: normalizeFacilities(branding.facilities),
    showPatientGuide: branding.showPatientGuide !== false,
    patientGuideTitle: branding.patientGuideTitle || 'Patient Care Guide',
    patientGuideSubtitle:
      branding.patientGuideSubtitle
      || 'Step-by-step guidance for outpatient visits, registration, and follow-up care.',
    patientGuideSteps: normalizePatientGuideSteps(branding.patientGuideSteps),
    showHealthSchemes: branding.showHealthSchemes !== false,
    healthSchemesTitle: branding.healthSchemesTitle || 'Health Schemes & Insurance',
    healthSchemes: normalizeHealthSchemes(branding.healthSchemes),
    showLeadership: branding.showLeadership !== false,
    leadershipTitle: branding.leadershipTitle || 'Hospital Leadership',
    leadershipSubtitle:
      branding.leadershipSubtitle || 'Hospital administration and key medical leadership.',
    leadership: normalizeLeadership(branding.leadership),
    showVision: branding.showVision !== false,
    visionTitle: branding.visionTitle || 'Our Vision',
    visionText:
      branding.visionText
      || 'To be a leading center of excellence in affordable, ethical, and compassionate healthcare for all.',
    showImportantLinks: branding.showImportantLinks !== false,
    importantLinks: normalizeImportantLinks(branding.importantLinks),
    showSocialLinks: branding.showSocialLinks !== false,
    socialLinks: normalizeSocialLinks(branding.socialLinks),
    showPortals: branding.showPortals !== false,
    portalsTitle: branding.portalsTitle || 'Staff & Patient Portals',
    portalsSubtitle:
      branding.portalsSubtitle || 'Secure access for hospital staff and registered patients.',
    portalCards: normalizePortalCards(branding.portalCards),
    quickLinksSubtitle:
      branding.quickLinksSubtitle
      || 'Quick access to appointments, emergency services, and patient resources.',
  };
}

function getPublicHospitalPayload(hospital) {
  const branding = getBranding(hospital);
  return {
    id: hospital.id,
    name: hospital.name,
    slug: hospital.slug,
    address: hospital.address,
    phone: hospital.phone,
    email: hospital.email || null,
    branding,
  };
}

module.exports = {
  parseSettings,
  normalizeOptionalUrl,
  getBranding,
  getPublicHospitalPayload,
  defaultWhyChoosePoints,
  defaultStats,
  defaultServices,
  defaultOpeningHours,
  defaultTestimonials,
  defaultAccreditations,
  defaultQuickHelplines,
  defaultQuickLinks,
  defaultFacilities,
  defaultPatientGuideSteps,
  defaultHealthSchemes,
  defaultLeadership,
  defaultImportantLinks,
  normalizeWhyChoosePoints,
  normalizeStats,
  normalizeServices,
  normalizeOpeningHours,
  normalizeTestimonials,
  normalizeAccreditations,
  normalizeQuickHelplines,
  normalizeQuickLinks,
  normalizeFacilities,
  normalizePatientGuideSteps,
  normalizeHealthSchemes,
  normalizeLeadership,
  normalizeImportantLinks,
  normalizeSocialLinks,
  normalizePortalCards,
};
