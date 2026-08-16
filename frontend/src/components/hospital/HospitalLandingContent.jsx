import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import {
  Stethoscope, Users, ClipboardList, Shield, ArrowRight, Star,
  Heart, Clock, Award, Sparkles, MapPin, Phone, Mail,
  Activity, Baby, Microscope, Ambulance, Quote, Calendar,
  CheckCircle2, Megaphone, ExternalLink, Building2, Droplets,
  BedDouble, FlaskConical, Pill, UserCircle, Landmark,
} from 'lucide-react';
import { HospitalBrandMark } from '../auth/HospitalBrandingPanel';
import { Reveal, LandingImageFrame, LandingSectionImage } from './LandingMotion';
import { mergeBranding, resolveAssetUrl, brandButtonStyle } from '../../utils/branding';
import { useAuth } from '../../context/AuthContext';
import { getPatientBookDestination, getPatientSignInDestination } from '../../utils/rolePaths';

const portalIconMap = {
  patient: Users,
  doctor: Stethoscope,
  receptionist: ClipboardList,
  hospital_admin: Shield,
};

const whyIcons = [Heart, Clock, Award, Sparkles, Shield, Star];
const serviceIcons = [Heart, Activity, Ambulance, Microscope, Stethoscope, Baby, Shield, Sparkles];
const facilityIcons = [Ambulance, Droplets, BedDouble, FlaskConical, Building2, Pill, Activity, Heart];
const quickLinkIcons = {
  register: Calendar,
  login: Users,
  doctors: Stethoscope,
  contact: MapPin,
  phone: Phone,
  external: ExternalLink,
};

const navItems = [
  { id: 'about', label: 'About' },
  { id: 'facilities', label: 'Facilities' },
  { id: 'services', label: 'Departments' },
  { id: 'patient-guide', label: 'Patient Guide' },
  { id: 'doctors', label: 'Doctors' },
  { id: 'schemes', label: 'Schemes' },
  { id: 'contact', label: 'Contact' },
];

function resolveQuickLink(link, slug, emergencyPhone, scrollTo, user) {
  const phone = link.phone || emergencyPhone;
  switch (link.action) {
    case 'login':
      return { type: 'internal', to: getPatientSignInDestination(slug, user) };
    case 'doctors':
      return { type: 'scroll', onClick: () => scrollTo('doctors') };
    case 'contact':
      return { type: 'scroll', onClick: () => scrollTo('contact') };
    case 'phone':
      return phone ? { type: 'external', href: `tel:${phone.replace(/\s/g, '')}` } : { type: 'scroll', onClick: () => scrollTo('contact') };
    case 'external':
      return link.url ? { type: 'external', href: link.url } : null;
    case 'register':
    default:
      return { type: 'internal', to: getPatientBookDestination(slug, user) };
  }
}

function QuickLinkCard({ link, slug, emergencyPhone, scrollTo, preview, primary, user }) {
  const Icon = quickLinkIcons[link.action] || Calendar;
  const target = resolveQuickLink(link, slug, emergencyPhone, scrollTo, user);
  const className = 'card quick-link-card landing-feature-card p-5 h-full hover:shadow-lg transition-all group text-left block w-full';

  const content = (
    <>
      <div
        className="h-11 w-11 rounded-xl flex items-center justify-center mb-4"
        style={{ backgroundColor: `${primary}18`, color: primary }}
      >
        <Icon className="w-5 h-5" />
      </div>
      <h3 className="font-semibold mb-1 transition-colors group-hover-brand">{link.title}</h3>
      <p className="text-sm text-slate-500 leading-relaxed">{link.description}</p>
    </>
  );

  if (preview || !target) return <div className={className}>{content}</div>;
  if (target.type === 'internal') return <Link to={target.to} className={className}>{content}</Link>;
  if (target.type === 'external') return <a href={target.href} className={className}>{content}</a>;
  return <button type="button" onClick={target.onClick} className={`${className} w-full`}>{content}</button>;
}

function DoctorCard({ doctor, slug, preview, primary = '#0ea5e9', bookPath }) {
  const avatarSrc = resolveAssetUrl(doctor.avatar_url);
  const initials = `${doctor.first_name?.[0] || ''}${doctor.last_name?.[0] || ''}`.toUpperCase();
  const content = (
    <>
      <div className="flex items-start gap-4">
        <div
          className="h-16 w-16 shrink-0 rounded-2xl flex items-center justify-center overflow-hidden border-2"
          style={{ backgroundColor: `${primary}15`, borderColor: `${primary}40` }}
        >
          {avatarSrc ? (
            <img src={avatarSrc} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-lg font-bold" style={{ color: primary }}>{initials || 'DR'}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold text-lg truncate">
            Dr. {doctor.first_name} {doctor.last_name}
          </h3>
          <p className="text-sm font-medium" style={{ color: primary }}>
            {doctor.specialization || 'General Physician'}
          </p>
          {doctor.experience_years ? (
            <p className="text-slate-500 text-sm mt-1">{doctor.experience_years}+ years experience</p>
          ) : null}
          {doctor.rating ? (
            <div className="flex items-center gap-1 mt-2 text-amber-500 text-sm">
              <Star className="w-4 h-4 fill-current" />
              <span className="font-medium">{Number(doctor.rating).toFixed(1)}</span>
              {doctor.total_reviews ? (
                <span className="text-slate-400">({doctor.total_reviews} reviews)</span>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      {doctor.bio ? (
        <p className="text-slate-500 text-sm mt-4 line-clamp-3">{doctor.bio}</p>
      ) : null}
    </>
  );

  if (preview) return <div className="card p-5 h-full">{content}</div>;

  return (
    <Link to={bookPath} className="card doctor-card landing-feature-card p-5 h-full hover:shadow-lg transition-all group block w-full">
      {content}
      <p className="doctor-card-cta text-sm font-medium mt-4 inline-flex items-center gap-1" style={{ color: primary }}>
        Book appointment <ArrowRight className="w-4 h-4" />
      </p>
    </Link>
  );
}

function SectionHeading({ title, subtitle, primary }) {
  return (
    <Reveal className="text-center mb-10 max-w-3xl mx-auto">
      {primary ? (
        <div className="mx-auto mb-4 h-1 w-14 rounded-full" style={{ backgroundColor: primary }} />
      ) : null}
      <h2 className="text-2xl md:text-3xl font-bold mb-3">{title}</h2>
      {subtitle ? <p className="text-slate-500">{subtitle}</p> : null}
    </Reveal>
  );
}

export default function HospitalLandingContent({
  hospital,
  slug,
  doctors = [],
  loadingDoctors = false,
  announcements = [],
  patientReviews = [],
  preview = false,
}) {
  const { user } = useAuth();
  const branding = mergeBranding(hospital);
  const hospitalName = hospital?.name || 'Hospital';
  const coverSrc = resolveAssetUrl(branding.coverImageUrl);
  const primary = branding.primaryColor;
  const secondary = branding.secondaryColor;
  const aboutSrc = resolveAssetUrl(branding.aboutImageUrl);
  const mapUrl = branding.mapLink
    || (hospital?.address
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(hospital.address)}`
      : null);

  const featuredIds = branding.featuredDoctorIds || [];
  const displayDoctors = featuredIds.length > 0
    ? featuredIds.map((id) => doctors.find((d) => d.id === id)).filter(Boolean)
    : doctors;

  const scrollTo = (id) => {
    if (preview) return;
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  const socialEntries = branding.showSocialLinks
    ? Object.entries(branding.socialLinks || {}).filter(([, url]) => url)
    : [];
  const patientSignInPath = getPatientSignInDestination(slug, preview ? null : user);
  const patientBookPath = getPatientBookDestination(slug, preview ? null : user);
  const displayTestimonials = useMemo(() => {
    const fromPatients = (patientReviews || []).map((item) => ({
      ...item,
      isPatientReview: true,
    }));
    const staticOnes = (branding.testimonials || []).filter((item) => !item.reviewId);
    return [...fromPatients, ...staticOnes].slice(0, 6);
  }, [patientReviews, branding.testimonials]);

  return (
    <div
      className="min-h-full bg-slate-50 dark:bg-slate-950 landing-branded"
      style={{ '--brand-primary': primary, '--brand-secondary': secondary }}
    >
      {branding.showEmergencyBar && branding.emergencyPhone ? (
        <div className="bg-rose-700 text-white text-sm">
          <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-center md:justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-medium">
              <Ambulance className="w-4 h-4" />
              {branding.emergencyLabel}
            </span>
            <a href={`tel:${branding.emergencyPhone.replace(/\s/g, '')}`} className="font-semibold hover:underline">
              {branding.emergencyPhone}
            </a>
          </div>
        </div>
      ) : null}

      {branding.showQuickHelplines && branding.quickHelplines?.length > 0 && (
        <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
          <div className="max-w-7xl mx-auto px-4 py-2 overflow-x-auto">
            <div className="flex gap-2 min-w-max">
              {branding.quickHelplines.map((item) => {
                const phone = item.phone || branding.emergencyPhone || hospital?.phone;
                return (
                  <div
                    key={item.label}
                    className="landing-helpline-pill inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200"
                    style={{ backgroundColor: `${primary}12` }}
                  >
                    <Phone className="w-3.5 h-3.5" style={{ color: primary }} />
                    <span>{item.label}</span>
                    {phone && !preview ? (
                      <a href={`tel:${phone.replace(/\s/g, '')}`} className="brand-tint-link hover:underline font-semibold" style={{ color: primary }}>{phone}</a>
                    ) : phone ? (
                      <span style={{ color: primary }}>{phone}</span>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <header className="landing-header-bar sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-950/90 backdrop-blur-md shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <HospitalBrandMark hospital={hospital} size="sm" />
            <div className="min-w-0 hidden sm:block">
              <p className="font-bold text-lg truncate">{hospitalName}</p>
              {branding.landingTagline ? (
                <p className="text-xs text-slate-500 truncate">{branding.landingTagline}</p>
              ) : null}
            </div>
          </div>

          <nav className="hidden xl:flex items-center gap-4 text-sm font-medium text-slate-600 dark:text-slate-300">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => scrollTo(item.id)}
                className="nav-link whitespace-nowrap"
              >
                {item.label}
              </button>
            ))}
          </nav>

          {!preview && (
            <div className="flex items-center gap-2 shrink-0">
              <Link to={patientSignInPath} className="btn-outline hidden sm:inline-flex">Sign In</Link>
              <Link
                to={patientBookPath}
                className="inline-flex items-center gap-1.5 font-medium px-4 py-2.5 rounded-xl transition-all duration-200 hover:opacity-90"
                style={brandButtonStyle(primary)}
              >
                <Calendar className="w-4 h-4" />
                <span className="hidden sm:inline">{branding.landingCtaText}</span>
                <span className="sm:hidden">Book</span>
              </Link>
            </div>
          )}
        </div>
      </header>

      {branding.showHero !== false && (
      <section
        className="landing-hero-section relative overflow-hidden"
        style={!coverSrc ? { background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)` } : undefined}
      >
        {coverSrc && (
          <>
            <img src={coverSrc} alt="" className="landing-hero-bg absolute inset-0 h-full w-full object-cover" />
            <div
              className="absolute inset-0"
              style={{
                background: `linear-gradient(135deg, ${primary}dd 0%, ${secondary}ee 55%, rgba(15, 23, 42, 0.88) 100%)`,
              }}
            />
          </>
        )}
        <div className="landing-hero-grid" aria-hidden="true" />
        <div className="landing-hero-orb landing-hero-orb-1" aria-hidden="true" />
        <div className="landing-hero-orb landing-hero-orb-2" aria-hidden="true" />
        <div className="relative z-10 max-w-7xl mx-auto px-4 pt-16 pb-28 md:pt-20 md:pb-32">
          <div className="max-w-3xl text-white">
            <div className="animate-hero-in inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-sm backdrop-blur mb-6 border border-white/20">
              <Sparkles className="w-4 h-4" />
              {branding.landingTagline}
            </div>
            <h1 className="animate-hero-in-delay text-4xl md:text-5xl lg:text-6xl font-bold mb-5 leading-tight drop-shadow-sm">
              {branding.landingTitle}
            </h1>
            <p className="animate-hero-in-delay-2 text-lg md:text-xl text-white/85 mb-8 leading-relaxed">
              {branding.landingSubtitle}
            </p>
            {!preview && (
              <div className="animate-hero-in-delay-2 flex flex-wrap gap-3">
                <Link
                  to={patientBookPath}
                  className="landing-cta-btn inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold shadow-lg transition hover:bg-white/95"
                  style={{ color: primary }}
                >
                  {branding.landingCtaText} <ArrowRight className="w-5 h-5" />
                </Link>
                <a
                  href={branding.emergencyPhone ? `tel:${branding.emergencyPhone.replace(/\s/g, '')}` : '#contact'}
                  className="landing-cta-btn inline-flex items-center gap-2 rounded-xl border border-white/40 px-6 py-3 font-semibold text-white hover:bg-white/10 transition backdrop-blur-sm"
                >
                  <Ambulance className="w-5 h-5" />
                  {branding.landingSecondaryCtaText}
                </a>
              </div>
            )}
            {branding.showAccreditations && branding.accreditations?.length > 0 && (
              <div className="animate-hero-in-delay-2 flex flex-wrap gap-2 mt-8">
                {branding.accreditations.map((item, index) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium backdrop-blur border border-white/10"
                    style={{ animationDelay: `${0.4 + index * 0.08}s` }}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {item}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>
      )}

      {branding.showStats && branding.stats?.length > 0 && (
        <section className={`relative px-4 ${branding.showHero !== false ? '-mt-12' : 'pt-8'}`}>
          {(branding.statsTitle || branding.statsSubtitle) && (
            <SectionHeading title={branding.statsTitle || 'Hospital at a Glance'} subtitle={branding.statsSubtitle} primary={primary} />
          )}
          <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-4">
            {branding.stats.map((stat, index) => (
              <Reveal key={`${stat.value}-${stat.label}`} delay={index * 90} className="landing-stat-card card p-5 text-center shadow-lg">
                <p className="text-2xl md:text-3xl font-bold" style={{ color: primary }}>{stat.value}</p>
                <p className="text-sm text-slate-500 mt-1">{stat.label}</p>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {branding.showQuickLinks && branding.quickLinks?.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pt-12 pb-4">
          <SectionHeading
            title={branding.quickLinksTitle}
            subtitle={branding.quickLinksSubtitle}
            primary={primary}
          />
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {branding.quickLinks.map((link, index) => (
              <Reveal key={`${link.title}-${index}`} grid delay={(index % 3) * 80}>
                <QuickLinkCard
                  link={link}
                  slug={slug}
                  emergencyPhone={branding.emergencyPhone}
                  scrollTo={scrollTo}
                  preview={preview}
                  primary={primary}
                  user={preview ? null : user}
                />
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {branding.showAnnouncements && announcements.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 pt-8">
          <div className="rounded-2xl border border-amber-200 bg-amber-50 dark:bg-amber-950/20 dark:border-amber-900/40 p-4 md:p-5">
            <div className="flex items-start gap-3">
              <Megaphone className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-3 flex-1">
                <p className="font-semibold text-amber-900 dark:text-amber-200">{branding.announcementsTitle}</p>
                {announcements.map((item) => (
                  <div key={item.id}>
                    <p className="font-medium text-slate-800 dark:text-slate-100">{item.title}</p>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">{item.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {branding.showAbout && (
        <section id="about" className="max-w-7xl mx-auto px-4 py-20 scroll-mt-24 landing-section-accent">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <Reveal delay={0}>
              {aboutSrc ? (
                <LandingImageFrame src={aboutSrc} alt={`About ${hospitalName}`} />
              ) : (
                <div
                  className="rounded-3xl overflow-hidden min-h-[320px] relative landing-image-frame flex items-center justify-center"
                  style={{ background: `linear-gradient(135deg, ${primary}22 0%, ${secondary}33 100%)` }}
                >
                  <HospitalBrandMark hospital={hospital} size="md" />
                </div>
              )}
            </Reveal>
            <Reveal delay={120}>
              <h2 className="text-2xl md:text-3xl font-bold mb-4">{branding.aboutTitle}</h2>
              <p className="text-slate-600 dark:text-slate-300 leading-relaxed mb-6">{branding.aboutText}</p>
              <div
                className="rounded-2xl p-5 border-l-4 mb-5"
                style={{ borderColor: primary, backgroundColor: `${primary}10` }}
              >
                <p className="text-sm font-semibold uppercase tracking-wide mb-2" style={{ color: primary }}>
                  Our Mission
                </p>
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{branding.aboutMission}</p>
              </div>
              {branding.showVision && branding.visionText ? (
                <div
                  className="rounded-2xl p-5 border-l-4"
                  style={{ borderColor: secondary, backgroundColor: `${secondary}10` }}
                >
                  <p className="text-sm font-semibold uppercase tracking-wide mb-2" style={{ color: secondary }}>
                    {branding.visionTitle}
                  </p>
                  <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{branding.visionText}</p>
                </div>
              ) : null}
            </Reveal>
          </div>
        </section>
      )}

      {branding.showFacilities && branding.facilities?.length > 0 && (
        <section id="facilities" className="bg-white dark:bg-slate-900/50 py-20 scroll-mt-24">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading
              title={branding.facilitiesTitle}
              subtitle={branding.facilitiesSubtitle}
              primary={primary}
            />
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {branding.facilities.map((facility, index) => {
                const Icon = facilityIcons[index % facilityIcons.length];
                const imageSrc = resolveAssetUrl(facility.imageUrl);
                return (
                  <Reveal key={`${facility.title}-${index}`} grid delay={(index % 3) * 90}>
                    <div className="card landing-feature-card p-6 border border-slate-100 dark:border-slate-800 overflow-hidden h-full">
                      {imageSrc ? (
                        <LandingSectionImage src={imageSrc} alt={facility.title} />
                      ) : (
                        <div
                          className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4"
                          style={{ backgroundColor: `${primary}18`, color: primary }}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                      )}
                      <h3 className="font-semibold text-lg mb-2">{facility.title}</h3>
                      <p className="text-slate-500 text-sm leading-relaxed">{facility.description}</p>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {branding.showServices && branding.services?.length > 0 && (
        <section id="services" className="py-20 scroll-mt-24">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading
              title={branding.servicesTitle}
              subtitle={branding.servicesSubtitle}
              primary={primary}
            />
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {branding.services.map((service, index) => {
                const Icon = serviceIcons[index % serviceIcons.length];
                const imageSrc = resolveAssetUrl(service.imageUrl);
                return (
                  <Reveal key={`${service.title}-${index}`} grid delay={(index % 3) * 90}>
                    <div className="card landing-feature-card p-6 overflow-hidden h-full">
                      {imageSrc ? (
                        <LandingSectionImage src={imageSrc} alt={service.title} />
                      ) : (
                        <div
                          className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4"
                          style={{ backgroundColor: `${primary}18`, color: primary }}
                        >
                          <Icon className="w-6 h-6" />
                        </div>
                      )}
                      <h3 className="font-semibold text-lg mb-2">{service.title}</h3>
                      <p className="text-slate-500 text-sm leading-relaxed">{service.description}</p>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {branding.showPatientGuide && branding.patientGuideSteps?.length > 0 && (
        <section id="patient-guide" className="bg-slate-100 dark:bg-slate-900/60 py-20 scroll-mt-24">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading title={branding.patientGuideTitle} subtitle={branding.patientGuideSubtitle} primary={primary} />
            <div className="grid md:grid-cols-2 xl:grid-cols-5 gap-4">
              {branding.patientGuideSteps.map((step, index) => (
                <Reveal key={`${step.title}-${index}`} grid delay={index * 70}>
                  <div className="card landing-guide-step p-5 relative h-full">
                    <div
                      className="landing-step-num h-10 w-10 rounded-full flex items-center justify-center text-white font-bold mb-4"
                      style={{ backgroundColor: primary }}
                    >
                      {index + 1}
                    </div>
                    <h3 className="font-semibold mb-2">{step.title}</h3>
                    <p className="text-sm text-slate-500 leading-relaxed">{step.description}</p>
                    {index < branding.patientGuideSteps.length - 1 && (
                      <ArrowRight className="hidden xl:block absolute -right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-300" />
                    )}
                  </div>
                </Reveal>
              ))}
            </div>
          </div>
        </section>
      )}

      {branding.showWhyChoose !== false && (
      <section className="max-w-7xl mx-auto px-4 py-20">
        <SectionHeading
          title={branding.whyChooseTitle}
          subtitle={branding.whyChooseSubtitle}
          primary={primary}
        />
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
          {(branding.whyChoosePoints || []).map((point, index) => {
            const Icon = whyIcons[index % whyIcons.length];
            return (
              <Reveal key={`${point.title}-${index}`} grid delay={(index % 3) * 80}>
                <div className="card landing-feature-card p-6 h-full">
                  <div
                    className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4"
                    style={{ backgroundColor: `${primary}18`, color: primary }}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-lg mb-2">{point.title}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{point.description}</p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </section>
      )}

      {branding.showDoctorsOnLanding && (
        <section id="doctors" className="bg-white dark:bg-slate-900/50 border-y border-slate-200/80 dark:border-slate-800 py-20 scroll-mt-24">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading
              title={branding.doctorsTitle}
              subtitle={branding.doctorsSubtitle || `Meet the specialists caring for patients at ${hospitalName}.`}
              primary={primary}
            />
            {loadingDoctors ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="card p-5 h-40 animate-pulse bg-slate-100 dark:bg-slate-800" />
                ))}
              </div>
            ) : displayDoctors.length > 0 ? (
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                {displayDoctors.map((doctor, index) => (
                  <Reveal key={doctor.id} grid delay={(index % 3) * 90}>
                    <DoctorCard
                      doctor={doctor}
                      slug={slug}
                      preview={preview}
                      primary={primary}
                      bookPath={patientBookPath}
                    />
                  </Reveal>
                ))}
              </div>
            ) : (
              <p className="text-center text-slate-500">Doctor profiles will appear here once added.</p>
            )}
          </div>
        </section>
      )}

      {branding.showHealthSchemes && branding.healthSchemes?.length > 0 && (
        <section id="schemes" className="max-w-7xl mx-auto px-4 py-20 scroll-mt-24">
          <SectionHeading
            title={branding.healthSchemesTitle}
            subtitle="Government and insurance schemes accepted at our hospital help desk."
            primary={primary}
          />
          <div className="grid md:grid-cols-2 gap-6">
            {branding.healthSchemes.map((scheme, index) => (
              <div key={`${scheme.title}-${index}`} className="card p-6 flex gap-4">
                <div
                  className="h-12 w-12 shrink-0 rounded-2xl flex items-center justify-center"
                  style={{ backgroundColor: `${secondary}18`, color: secondary }}
                >
                  <Landmark className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg mb-2">{scheme.title}</h3>
                  <p className="text-slate-500 text-sm leading-relaxed">{scheme.description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {branding.showLeadership && branding.leadership?.length > 0 && (
        <section className="bg-white dark:bg-slate-900/50 py-20">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading title={branding.leadershipTitle} subtitle={branding.leadershipSubtitle} primary={primary} />
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
              {branding.leadership.map((person, index) => {
                const imageSrc = resolveAssetUrl(person.imageUrl);
                return (
                <Reveal key={`${person.name}-${index}`} grid delay={(index % 3) * 80}>
                <div className="card landing-feature-card p-6 h-full">
                  <div className="flex items-start gap-4">
                    {imageSrc ? (
                      <img src={imageSrc} alt={person.name} className="h-14 w-14 rounded-2xl object-cover shrink-0 border-2" style={{ borderColor: `${primary}40` }} />
                    ) : (
                    <div
                      className="h-14 w-14 rounded-2xl flex items-center justify-center shrink-0"
                      style={{ backgroundColor: `${primary}15`, color: primary }}
                    >
                      <UserCircle className="w-8 h-8" />
                    </div>
                    )}
                    <div>
                      <h3 className="font-semibold text-lg">{person.name}</h3>
                      <p className="text-sm font-medium mt-1" style={{ color: primary }}>{person.designation}</p>
                      {person.phone ? (
                        <p className="text-sm text-slate-500 mt-3 flex items-center gap-2">
                          <Phone className="w-4 h-4" style={{ color: primary }} /> {person.phone}
                        </p>
                      ) : null}
                      {person.email ? (
                        <p className="text-sm text-slate-500 mt-1 flex items-center gap-2">
                          <Mail className="w-4 h-4" style={{ color: primary }} /> {person.email}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </div>
                </Reveal>
              );})}
            </div>
          </div>
        </section>
      )}

      {branding.showTestimonials && displayTestimonials.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 py-20">
          <SectionHeading title={branding.testimonialsTitle} primary={primary} />
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayTestimonials.map((item, index) => (
              <Reveal key={item.reviewId || `${item.name}-${index}`} grid delay={(index % 3) * 100}>
                <div
                  className="card landing-testimonial-card p-6 relative border-t-4 h-full"
                  style={{ borderTopColor: primary }}
                >
                  <Quote className="w-8 h-8 absolute top-5 right-5" style={{ color: primary, opacity: 0.25 }} />
                  <div className="flex items-center gap-1 mb-4" style={{ color: primary }}>
                    {Array.from({ length: item.rating || 5 }).map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-current" />
                    ))}
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 text-sm leading-relaxed mb-5">&ldquo;{item.text}&rdquo;</p>
                  <p className="font-semibold">{item.name}</p>
                  <p className="text-xs mt-1" style={{ color: primary }}>
                    {item.isPatientReview ? 'Verified Patient Review' : 'Verified Patient'}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </section>
      )}

      {branding.showContactSection !== false && (branding.showHours || branding.showContact) && (
        <section id="contact" className="bg-slate-100 dark:bg-slate-900/60 py-20 scroll-mt-24">
          <div className="max-w-7xl mx-auto px-4">
            <SectionHeading title={branding.contactTitle} subtitle={branding.contactSubtitle} primary={primary} />
            <div className="grid lg:grid-cols-2 gap-6">
              {branding.showHours && (
                <div className="card p-6">
                  <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                    <Clock className="w-5 h-5" style={{ color: primary }} />
                    {branding.hoursTitle}
                  </h3>
                  <div className="space-y-3">
                    {(branding.openingHours || []).map((row, index) => (
                      <div key={`${row.label}-${index}`} className="flex items-center justify-between gap-4 text-sm border-b border-slate-100 dark:border-slate-800 pb-3 last:border-0 last:pb-0">
                        <span className="font-medium text-slate-700 dark:text-slate-200">{row.label}</span>
                        <span className="text-slate-500">{row.hours}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {branding.showContact && (
                <div className="card p-6">
                  <h3 className="font-semibold text-lg mb-4 flex items-center gap-2">
                    <MapPin className="w-5 h-5" style={{ color: primary }} />
                    Contact & Location
                  </h3>
                  <div className="space-y-4 text-sm">
                    {hospital?.address ? (
                      <p className="flex items-start gap-3 text-slate-600 dark:text-slate-300">
                        <MapPin className="w-4 h-4 shrink-0 mt-0.5" style={{ color: primary }} />
                        {hospital.address}
                      </p>
                    ) : null}
                    {hospital?.phone ? (
                      <p className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                        <Phone className="w-4 h-4 shrink-0" style={{ color: primary }} />
                        <a href={`tel:${hospital.phone.replace(/\s/g, '')}`} className="brand-tint-link hover:underline">{hospital.phone}</a>
                      </p>
                    ) : null}
                    {hospital?.email ? (
                      <p className="flex items-center gap-3 text-slate-600 dark:text-slate-300">
                        <Mail className="w-4 h-4 shrink-0" style={{ color: primary }} />
                        <a href={`mailto:${hospital.email}`} className="brand-tint-link hover:underline">{hospital.email}</a>
                      </p>
                    ) : null}
                    {mapUrl && !preview ? (
                      <a
                        href={mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="brand-tint-link inline-flex items-center gap-2 font-medium hover:underline mt-2"
                        style={{ color: primary }}
                      >
                        Open in Google Maps <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : null}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {branding.showCtaBanner && (
        <section
          className="landing-cta-banner py-14 text-white"
          style={{ background: `linear-gradient(135deg, ${primary} 0%, ${secondary} 50%, ${primary} 100%)` }}
        >
          <div className="relative z-10 max-w-7xl mx-auto px-4 flex flex-col md:flex-row items-center justify-between gap-6 text-center md:text-left">
            <Reveal>
              <h2 className="text-2xl md:text-3xl font-bold mb-2">{branding.ctaBannerTitle}</h2>
              <p className="text-white/85 max-w-2xl">{branding.ctaBannerText}</p>
            </Reveal>
            {!preview && (
              <Link
                to={patientBookPath}
                className="landing-cta-btn inline-flex items-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold shadow-lg hover:bg-white/95 shrink-0"
                style={{ color: primary }}
              >
                {branding.ctaBannerButton} <ArrowRight className="w-5 h-5" />
              </Link>
            )}
          </div>
        </section>
      )}

      {branding.showPortals !== false && (
      <section className="max-w-7xl mx-auto px-4 py-16">
        <SectionHeading title={branding.portalsTitle} subtitle={branding.portalsSubtitle} primary={primary} />
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {(branding.portalCards || []).filter((card) => card.enabled !== false).map((card) => {
            const Icon = portalIconMap[card.role] || Users;
            const CardWrapper = preview ? 'div' : Link;
            const cardProps = preview
              ? { className: 'card portal-card landing-feature-card p-6 h-full' }
              : { to: `/${slug}/login?role=${card.role}`, className: 'card portal-card landing-feature-card p-6 hover:shadow-lg transition-all duration-300 group border border-transparent h-full block w-full' };
            return (
              <Reveal key={card.role} grid delay={['patient', 'doctor', 'receptionist', 'hospital_admin'].indexOf(card.role) * 80}>
                <CardWrapper {...cardProps}>
                  <div
                    className="h-12 w-12 rounded-2xl flex items-center justify-center mb-4 group-hover:scale-110 transition-transform duration-300"
                    style={{ backgroundColor: `${primary}18`, color: primary }}
                  >
                    <Icon className="w-6 h-6" />
                  </div>
                  <h3 className="font-semibold text-lg mb-1">{card.label}</h3>
                  <p className="text-slate-500 text-sm">{card.description}</p>
                </CardWrapper>
              </Reveal>
            );
          })}
        </div>
      </section>
      )}

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 py-10">
        <div className="max-w-7xl mx-auto px-4">
          <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
            <div>
              <div className="flex items-center gap-3 mb-4">
                <HospitalBrandMark hospital={hospital} size="sm" />
                <span className="font-bold text-lg">{hospitalName}</span>
              </div>
              <p className="text-sm text-slate-500 leading-relaxed">{branding.landingTagline}</p>
              {socialEntries.length > 0 && (
                <div className="flex flex-wrap gap-3 mt-4">
                  {socialEntries.map(([network, url]) => (
                    <a
                      key={network}
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="brand-tint-link text-sm capitalize"
                      style={{ color: primary }}
                    >
                      {network}
                    </a>
                  ))}
                </div>
              )}
            </div>
            <div>
              <p className="font-semibold mb-3">Quick Links</p>
              <div className="space-y-2 text-sm text-slate-500">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollTo(item.id)}
                    className="footer-link block text-left"
                  >
                    {item.label}
                  </button>
                ))}
                {!preview && (
                  <>
                    <Link to={patientBookPath} className="footer-link block">Book Appointment</Link>
                    <Link to={patientSignInPath} className="footer-link block">Sign In</Link>
                  </>
                )}
              </div>
            </div>
            {branding.showImportantLinks && branding.importantLinks?.length > 0 && (
              <div>
                <p className="font-semibold mb-3">Important Links</p>
                <div className="space-y-2 text-sm text-slate-500">
                  {branding.importantLinks.map((item, index) => {
                    const isHash = item.url?.startsWith('#');
                    if (isHash) {
                      return (
                        <button
                          key={`${item.title}-${index}`}
                          type="button"
                          onClick={() => scrollTo(item.url.slice(1))}
                          className="footer-link block text-left"
                        >
                          {item.title}
                        </button>
                      );
                    }
                    if (item.url && !preview) {
                      return (
                        <a key={`${item.title}-${index}`} href={item.url} target="_blank" rel="noreferrer" className="footer-link block">
                          {item.title}
                        </a>
                      );
                    }
                    return <span key={`${item.title}-${index}`} className="block">{item.title}</span>;
                  })}
                </div>
              </div>
            )}
            <div>
              <p className="font-semibold mb-3">Contact</p>
              <div className="space-y-2 text-sm text-slate-500">
                {hospital?.address ? <p>{hospital.address}</p> : null}
                {hospital?.phone ? <p>{hospital.phone}</p> : null}
                {hospital?.email ? <p>{hospital.email}</p> : null}
              </div>
            </div>
          </div>
          <div className="border-t border-slate-200 dark:border-slate-800 pt-6 text-sm text-slate-500 flex flex-col md:flex-row items-center justify-between gap-3">
            <p>&copy; 2026 {hospitalName}. Powered by MediCare HMS.</p>
            {branding.landingFooterText ? <p>{branding.landingFooterText}</p> : null}
          </div>
        </div>
      </footer>
    </div>
  );
}
