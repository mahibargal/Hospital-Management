import { Plus, Trash2 } from 'lucide-react';
import { adminAPI } from '../../services/api';
import BrandingSectionPanel from './BrandingSectionPanel';
import BrandingImageField from './BrandingImageField';
import {
  mergeBranding,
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
  defaultPortalCards,
  updateBrandingList,
  addBrandingListItem,
  removeBrandingListItem,
} from '../../utils/branding';

function TextField({ label, value, onChange, textarea = false }) {
  return (
    <div>
      <label className="block text-sm font-medium mb-1.5">{label}</label>
      {textarea ? (
        <textarea value={value || ''} onChange={(e) => onChange(e.target.value)} className="input-field min-h-[80px]" />
      ) : (
        <input value={value || ''} onChange={(e) => onChange(e.target.value)} className="input-field" />
      )}
    </div>
  );
}

function ItemImageUpload({ label, imageUrl, assetName, onChange, onRefresh }) {
  return (
    <BrandingImageField
      label={label}
      imageUrl={imageUrl}
      hint="Optional section image"
      previewClassName="h-24 w-full"
      uploadFn={(file) => adminAPI.uploadBrandingAsset(file, assetName)}
      onUploaded={(url) => {
        onChange(url);
        onRefresh?.();
      }}
      onRemoved={() => onChange('')}
    />
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-slate-300"
      />
      <span className="text-sm font-medium">{label}</span>
    </label>
  );
}

function ListEditor({
  title,
  items,
  listKey,
  branding,
  setBranding,
  max,
  min = 1,
  emptyItem,
  renderItem,
  onAddLabel = 'Add item',
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <label className="block text-sm font-medium">{title}</label>
        <button
          type="button"
          onClick={() => addBrandingListItem(setBranding, branding, listKey, emptyItem, max)}
          className="text-sm text-primary-600 hover:underline inline-flex items-center gap-1"
          disabled={items.length >= max}
        >
          <Plus className="w-4 h-4" /> {onAddLabel}
        </button>
      </div>
      <div className="space-y-3">
        {items.map((item, index) => (
          <div key={index} className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium uppercase tracking-wide text-slate-400">
                Item {index + 1}
              </span>
              {items.length > min && (
                <button
                  type="button"
                  onClick={() => removeBrandingListItem(setBranding, branding, listKey, index, min)}
                  className="text-rose-500 hover:underline text-sm inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </div>
            {renderItem(item, index)}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LandingPageSettingsForm({
  branding,
  setBranding,
  doctors,
  saving,
  onSubmit,
  onRefresh,
}) {
  const merged = mergeBranding({ branding });

  const sectionToggles = [
    ['showHero', 'Hero banner'],
    ['showEmergencyBar', 'Emergency bar'],
    ['showQuickHelplines', 'Helpline directory'],
    ['showStats', 'Stats strip'],
    ['showQuickLinks', 'Patient services'],
    ['showAnnouncements', 'Announcements'],
    ['showAbout', 'About us'],
    ['showFacilities', 'Facilities'],
    ['showServices', 'Departments'],
    ['showPatientGuide', 'Patient guide'],
    ['showWhyChoose', 'Why choose us'],
    ['showDoctorsOnLanding', 'Doctors'],
    ['showHealthSchemes', 'Health schemes'],
    ['showLeadership', 'Leadership'],
    ['showTestimonials', 'Testimonials'],
    ['showContactSection', 'Contact & hours'],
    ['showCtaBanner', 'CTA banner'],
    ['showPortals', 'Staff portals'],
    ['showAccreditations', 'Accreditation badges'],
    ['showImportantLinks', 'Footer links'],
    ['showSocialLinks', 'Social links'],
  ];

  return (
    <form onSubmit={onSubmit} className="card p-6 space-y-6">
      <div>
        <h3 className="font-semibold">Main Landing Page</h3>
        <p className="text-sm text-slate-500 mt-1">
          Edit every landing section — text, images, and visibility. Use Login Branding above for logo, cover, and colors.
        </p>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-4">
        <p className="text-sm font-semibold">Global Images</p>
        <div className="grid md:grid-cols-3 gap-4">
          <BrandingImageField
            label="Hospital Logo"
            imageUrl={branding.logoUrl}
            hint="Shown in header and footer"
            previewClassName="h-24 w-24"
            uploadFn={(file) => adminAPI.uploadHospitalLogo(file)}
            removeFn={() => adminAPI.removeHospitalLogo()}
            onUploaded={() => onRefresh?.()}
            onRemoved={() => onRefresh?.()}
          />
          <BrandingImageField
            label="Hero Cover Image"
            imageUrl={branding.coverImageUrl}
            hint="Large banner background"
            uploadFn={(file) => adminAPI.uploadHospitalCover(file)}
            removeFn={() => adminAPI.removeHospitalCover()}
            onUploaded={() => onRefresh?.()}
            onRemoved={() => {
              setBranding({ ...branding, coverImageUrl: null });
              onRefresh?.();
            }}
          />
          <BrandingImageField
            label="About Section Image"
            imageUrl={branding.aboutImageUrl}
            hint="About us photo"
            uploadFn={(file) => adminAPI.uploadBrandingAsset(file, 'about-image')}
            removeFn={() => adminAPI.removeAboutImage()}
            onUploaded={(url) => {
              setBranding({ ...branding, aboutImageUrl: url });
              onRefresh?.();
            }}
            onRemoved={() => {
              setBranding({ ...branding, aboutImageUrl: null });
              onRefresh?.();
            }}
          />
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
        <p className="text-sm font-semibold mb-3">Section Visibility</p>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {sectionToggles.map(([key, label]) => (
            <Toggle
              key={key}
              checked={branding[key] !== false}
              onChange={(v) => setBranding({ ...branding, [key]: v })}
              label={label}
            />
          ))}
        </div>
      </div>

      <BrandingSectionPanel
        title="Hero & Emergency"
        description="Banner text, buttons, emergency helpline"
        show={branding.showHero !== false}
        onShowChange={(v) => setBranding({ ...branding, showHero: v })}
      >
      <div className="space-y-4">
        {[
          ['landingTitle', 'Hero Title'],
          ['landingSubtitle', 'Hero Subtitle'],
          ['landingTagline', 'Hero Tagline'],
          ['landingCtaText', 'Primary Button'],
          ['landingSecondaryCtaText', 'Secondary Button'],
          ['emergencyLabel', 'Emergency Bar Label'],
          ['emergencyPhone', 'Emergency Phone'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="block text-sm font-medium mb-1.5">{label}</label>
            <input
              value={branding[key] || ''}
              onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
              className="input-field"
            />
          </div>
        ))}
        <Toggle
          checked={branding.showEmergencyBar !== false}
          onChange={(v) => setBranding({ ...branding, showEmergencyBar: v })}
          label="Show emergency helpline bar"
        />
        <Toggle
          checked={branding.showQuickHelplines !== false}
          onChange={(v) => setBranding({ ...branding, showQuickHelplines: v })}
          label="Show helpline directory bar (Blood Bank, Ambulance, etc.)"
        />
        <ListEditor
          title="Helpline Directory"
          items={branding.quickHelplines || defaultQuickHelplines}
          listKey="quickHelplines"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ label: '', phone: '' }}
          onAddLabel="Add helpline"
          renderItem={(item, index) => (
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={item.label || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'quickHelplines', index, 'label', e.target.value)}
                className="input-field"
                placeholder="Blood Bank"
              />
              <input
                value={item.phone || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'quickHelplines', index, 'phone', e.target.value)}
                className="input-field"
                placeholder="+91-9000000000"
              />
            </div>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel
        title="Patient Services Grid"
        show={branding.showQuickLinks !== false}
        onShowChange={(v) => setBranding({ ...branding, showQuickLinks: v })}
      >
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.quickLinksTitle} onChange={(v) => setBranding({ ...branding, quickLinksTitle: v })} />
        <TextField label="Section Subtitle" value={branding.quickLinksSubtitle} onChange={(v) => setBranding({ ...branding, quickLinksSubtitle: v })} textarea />
        <ListEditor
          title="Quick Service Cards"
          items={branding.quickLinks || defaultQuickLinks}
          listKey="quickLinks"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', description: '', action: 'register', phone: '', url: '' }}
          onAddLabel="Add service card"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'quickLinks', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Online Appointment"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'quickLinks', index, 'description', e.target.value)}
                className="input-field min-h-[60px]"
                placeholder="Short description"
              />
              <div className="grid sm:grid-cols-3 gap-3">
                <select
                  value={item.action || 'register'}
                  onChange={(e) => updateBrandingList(setBranding, branding, 'quickLinks', index, 'action', e.target.value)}
                  className="input-field"
                >
                  <option value="register">Book appointment</option>
                  <option value="login">Patient login</option>
                  <option value="doctors">Scroll to doctors</option>
                  <option value="contact">Scroll to contact</option>
                  <option value="phone">Call phone</option>
                  <option value="external">External link</option>
                </select>
                <input
                  value={item.phone || ''}
                  onChange={(e) => updateBrandingList(setBranding, branding, 'quickLinks', index, 'phone', e.target.value)}
                  className="input-field"
                  placeholder="Phone (if action=phone)"
                />
                <input
                  value={item.url || ''}
                  onChange={(e) => updateBrandingList(setBranding, branding, 'quickLinks', index, 'url', e.target.value)}
                  className="input-field"
                  placeholder="URL (if external)"
                />
              </div>
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel
        title="About Us"
        show={branding.showAbout !== false}
        onShowChange={(v) => setBranding({ ...branding, showAbout: v })}
      >
      <div className="space-y-4">
        {[
          ['aboutTitle', 'Section Title'],
          ['aboutText', 'About Text'],
          ['aboutMission', 'Mission Statement'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="block text-sm font-medium mb-1.5">{label}</label>
            {key === 'aboutText' || key === 'aboutMission' ? (
              <textarea
                value={branding[key] || ''}
                onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
                className="input-field min-h-[90px]"
              />
            ) : (
              <input
                value={branding[key] || ''}
                onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
                className="input-field"
              />
            )}
          </div>
        ))}
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Vision Statement" show={branding.showVision !== false} onShowChange={(v) => setBranding({ ...branding, showVision: v })}>
      <div className="space-y-4">
        {[
          ['visionTitle', 'Vision Title'],
          ['visionText', 'Vision Text'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="block text-sm font-medium mb-1.5">{label}</label>
            {key === 'visionText' ? (
              <textarea
                value={branding[key] || ''}
                onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
                className="input-field min-h-[80px]"
              />
            ) : (
              <input
                value={branding[key] || ''}
                onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
                className="input-field"
              />
            )}
          </div>
        ))}
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Hospital Facilities" show={branding.showFacilities !== false} onShowChange={(v) => setBranding({ ...branding, showFacilities: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.facilitiesTitle} onChange={(v) => setBranding({ ...branding, facilitiesTitle: v })} />
        <TextField label="Section Subtitle" value={branding.facilitiesSubtitle} onChange={(v) => setBranding({ ...branding, facilitiesSubtitle: v })} textarea />
        <ListEditor
          title="Facilities"
          items={branding.facilities || defaultFacilities}
          listKey="facilities"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', description: '' }}
          onAddLabel="Add facility"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'facilities', index, 'title', e.target.value)}
                className="input-field"
                placeholder="24/7 Trauma Center"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'facilities', index, 'description', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Facility description"
              />
              <ItemImageUpload
                label="Facility image"
                imageUrl={item.imageUrl}
                assetName={`facility-${index}`}
                onChange={(url) => updateBrandingList(setBranding, branding, 'facilities', index, 'imageUrl', url)}
                onRefresh={onRefresh}
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Stats Strip" show={branding.showStats !== false} onShowChange={(v) => setBranding({ ...branding, showStats: v })}>
      <div className="space-y-4">
        <TextField label="Section Title (optional)" value={branding.statsTitle} onChange={(v) => setBranding({ ...branding, statsTitle: v })} />
        <TextField label="Section Subtitle (optional)" value={branding.statsSubtitle} onChange={(v) => setBranding({ ...branding, statsSubtitle: v })} />
        <ListEditor
          title="Hospital Stats"
          items={branding.stats || defaultStats}
          listKey="stats"
          branding={branding}
          setBranding={setBranding}
          max={4}
          emptyItem={{ value: '', label: '' }}
          onAddLabel="Add stat"
          renderItem={(item, index) => (
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={item.value || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'stats', index, 'value', e.target.value)}
                className="input-field"
                placeholder="15+"
              />
              <input
                value={item.label || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'stats', index, 'label', e.target.value)}
                className="input-field"
                placeholder="Years of Excellence"
              />
            </div>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Services & Departments" show={branding.showServices !== false} onShowChange={(v) => setBranding({ ...branding, showServices: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.servicesTitle} onChange={(v) => setBranding({ ...branding, servicesTitle: v })} />
        <TextField label="Section Subtitle" value={branding.servicesSubtitle} onChange={(v) => setBranding({ ...branding, servicesSubtitle: v })} textarea />
        <ListEditor
          title="Services & Departments"
          items={branding.services || defaultServices}
          listKey="services"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', description: '', imageUrl: '' }}
          onAddLabel="Add service"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'services', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Cardiology"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'services', index, 'description', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Service description"
              />
              <ItemImageUpload
                label="Department image"
                imageUrl={item.imageUrl}
                assetName={`service-${index}`}
                onChange={(url) => updateBrandingList(setBranding, branding, 'services', index, 'imageUrl', url)}
                onRefresh={onRefresh}
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Patient Care Guide" show={branding.showPatientGuide !== false} onShowChange={(v) => setBranding({ ...branding, showPatientGuide: v })}>
      <div className="space-y-4">
        {[
          ['patientGuideTitle', 'Guide Section Title'],
          ['patientGuideSubtitle', 'Guide Section Subtitle'],
        ].map(([key, label]) => (
          <div key={key}>
            <label className="block text-sm font-medium mb-1.5">{label}</label>
            <input
              value={branding[key] || ''}
              onChange={(e) => setBranding({ ...branding, [key]: e.target.value })}
              className="input-field"
            />
          </div>
        ))}
        <ListEditor
          title="Patient Guide Steps"
          items={branding.patientGuideSteps || defaultPatientGuideSteps}
          listKey="patientGuideSteps"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', description: '' }}
          onAddLabel="Add step"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'patientGuideSteps', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Register / Login"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'patientGuideSteps', index, 'description', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Step description"
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Why Choose Us" show={branding.showWhyChoose !== false} onShowChange={(v) => setBranding({ ...branding, showWhyChoose: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.whyChooseTitle} onChange={(v) => setBranding({ ...branding, whyChooseTitle: v })} />
        <TextField label="Section Subtitle" value={branding.whyChooseSubtitle} onChange={(v) => setBranding({ ...branding, whyChooseSubtitle: v })} textarea />
        <ListEditor
          title="Why Choose Us — Points"
          items={branding.whyChoosePoints || defaultWhyChoosePoints}
          listKey="whyChoosePoints"
          branding={branding}
          setBranding={setBranding}
          max={6}
          emptyItem={{ title: '', description: '' }}
          onAddLabel="Add point"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'whyChoosePoints', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Title"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'whyChoosePoints', index, 'description', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Description"
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Doctors" show={branding.showDoctorsOnLanding !== false} onShowChange={(v) => setBranding({ ...branding, showDoctorsOnLanding: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.doctorsTitle} onChange={(v) => setBranding({ ...branding, doctorsTitle: v })} />
        <TextField label="Section Subtitle" value={branding.doctorsSubtitle} onChange={(v) => setBranding({ ...branding, doctorsSubtitle: v })} textarea />
        {branding.showDoctorsOnLanding !== false && doctors.length > 0 && (
          <div>
            <label className="block text-sm font-medium mb-2">
              Featured doctors (leave empty to show all top-rated)
            </label>
            <div className="space-y-2 max-h-48 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-700 p-3">
              {doctors.map((d) => (
                <label key={d.id} className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={(branding.featuredDoctorIds || []).includes(d.id)}
                    onChange={() => {
                      const current = branding.featuredDoctorIds || [];
                      const next = current.includes(d.id)
                        ? current.filter((id) => id !== d.id)
                        : [...current, d.id];
                      setBranding({ ...branding, featuredDoctorIds: next });
                    }}
                    className="rounded border-slate-300"
                  />
                  <span>Dr. {d.first_name} {d.last_name} — {d.specialization}</span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Announcements" show={branding.showAnnouncements !== false} onShowChange={(v) => setBranding({ ...branding, showAnnouncements: v })}>
        <TextField label="Announcements Section Title" value={branding.announcementsTitle} onChange={(v) => setBranding({ ...branding, announcementsTitle: v })} />
        <p className="text-sm text-slate-500">Announcement content is managed under Settings → Announcements.</p>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Health Schemes" show={branding.showHealthSchemes !== false} onShowChange={(v) => setBranding({ ...branding, showHealthSchemes: v })}>
      <div className="space-y-4">
        <div>
          <label className="block text-sm font-medium mb-1.5">Schemes Section Title</label>
          <input
            value={branding.healthSchemesTitle || ''}
            onChange={(e) => setBranding({ ...branding, healthSchemesTitle: e.target.value })}
            className="input-field"
          />
        </div>
        <ListEditor
          title="Health Schemes"
          items={branding.healthSchemes || defaultHealthSchemes}
          listKey="healthSchemes"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', description: '' }}
          onAddLabel="Add scheme"
          renderItem={(item, index) => (
            <>
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'healthSchemes', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Ayushman Bharat (PM-JAY)"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'healthSchemes', index, 'description', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Scheme description"
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Leadership" show={branding.showLeadership !== false} onShowChange={(v) => setBranding({ ...branding, showLeadership: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.leadershipTitle} onChange={(v) => setBranding({ ...branding, leadershipTitle: v })} />
        <TextField label="Section Subtitle" value={branding.leadershipSubtitle} onChange={(v) => setBranding({ ...branding, leadershipSubtitle: v })} textarea />
        <ListEditor
          title="Leadership Team"
          items={branding.leadership || defaultLeadership}
          listKey="leadership"
          branding={branding}
          setBranding={setBranding}
          max={6}
          emptyItem={{ name: '', designation: '', phone: '', email: '', imageUrl: '' }}
          onAddLabel="Add leader"
          renderItem={(item, index) => (
            <>
              <input
                value={item.name || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'leadership', index, 'name', e.target.value)}
                className="input-field"
                placeholder="Name"
              />
              <input
                value={item.designation || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'leadership', index, 'designation', e.target.value)}
                className="input-field"
                placeholder="Medical Superintendent"
              />
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  value={item.phone || ''}
                  onChange={(e) => updateBrandingList(setBranding, branding, 'leadership', index, 'phone', e.target.value)}
                  className="input-field"
                  placeholder="Phone"
                />
                <input
                  value={item.email || ''}
                  onChange={(e) => updateBrandingList(setBranding, branding, 'leadership', index, 'email', e.target.value)}
                  className="input-field"
                  placeholder="Email"
                />
              </div>
              <ItemImageUpload
                label="Photo"
                imageUrl={item.imageUrl}
                assetName={`leader-${index}`}
                onChange={(url) => updateBrandingList(setBranding, branding, 'leadership', index, 'imageUrl', url)}
                onRefresh={onRefresh}
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Testimonials" show={branding.showTestimonials !== false} onShowChange={(v) => setBranding({ ...branding, showTestimonials: v })}>
      <div className="space-y-4">
        <ListEditor
          title="Patient Testimonials"
          items={branding.testimonials || defaultTestimonials}
          listKey="testimonials"
          branding={branding}
          setBranding={setBranding}
          max={6}
          emptyItem={{ name: '', text: '', rating: 5 }}
          onAddLabel="Add testimonial"
          renderItem={(item, index) => (
            <>
              <input
                value={item.name || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'testimonials', index, 'name', e.target.value)}
                className="input-field"
                placeholder="Patient name"
              />
              <textarea
                value={item.text || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'testimonials', index, 'text', e.target.value)}
                className="input-field min-h-[70px]"
                placeholder="Testimonial text"
              />
              <input
                type="number"
                min="1"
                max="5"
                value={item.rating || 5}
                onChange={(e) => updateBrandingList(setBranding, branding, 'testimonials', index, 'rating', e.target.value)}
                className="input-field"
                placeholder="Rating 1-5"
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Contact & Visiting Hours" show={branding.showContactSection !== false} onShowChange={(v) => setBranding({ ...branding, showContactSection: v })}>
      <div className="space-y-4">
        <Toggle checked={branding.showHours !== false} onChange={(v) => setBranding({ ...branding, showHours: v })} label="Show visiting hours block" />
        <Toggle checked={branding.showContact !== false} onChange={(v) => setBranding({ ...branding, showContact: v })} label="Show contact details block" />
        <TextField label="Section Title" value={branding.contactTitle} onChange={(v) => setBranding({ ...branding, contactTitle: v })} />
        <TextField label="Section Subtitle" value={branding.contactSubtitle} onChange={(v) => setBranding({ ...branding, contactSubtitle: v })} textarea />
        <TextField label="Hours Block Title" value={branding.hoursTitle} onChange={(v) => setBranding({ ...branding, hoursTitle: v })} />
        <ListEditor
          title="Visiting Hours"
          items={branding.openingHours || defaultOpeningHours}
          listKey="openingHours"
          branding={branding}
          setBranding={setBranding}
          max={6}
          emptyItem={{ label: '', hours: '' }}
          onAddLabel="Add hours row"
          renderItem={(item, index) => (
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={item.label || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'openingHours', index, 'label', e.target.value)}
                className="input-field"
                placeholder="Mon–Sat OPD"
              />
              <input
                value={item.hours || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'openingHours', index, 'hours', e.target.value)}
                className="input-field"
                placeholder="8:00 AM – 8:00 PM"
              />
            </div>
          )}
        />
        <TextField label="Google Maps Link (optional)" value={branding.mapLink} onChange={(v) => setBranding({ ...branding, mapLink: v })} />
        <TextField label="Footer Note (optional)" value={branding.landingFooterText} onChange={(v) => setBranding({ ...branding, landingFooterText: v })} />
        <p className="text-sm text-slate-500">Hospital address, phone, and email come from Settings → Hospital Info.</p>
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Appointment CTA Banner" show={branding.showCtaBanner !== false} onShowChange={(v) => setBranding({ ...branding, showCtaBanner: v })}>
      <div className="space-y-4">
        {[
          ['ctaBannerTitle', 'Banner Title'],
          ['ctaBannerText', 'Banner Text'],
          ['ctaBannerButton', 'Banner Button'],
        ].map(([key, label]) => (
          <TextField key={key} label={label} value={branding[key]} onChange={(v) => setBranding({ ...branding, [key]: v })} />
        ))}
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Staff & Patient Portals" show={branding.showPortals !== false} onShowChange={(v) => setBranding({ ...branding, showPortals: v })}>
      <div className="space-y-4">
        <TextField label="Section Title" value={branding.portalsTitle} onChange={(v) => setBranding({ ...branding, portalsTitle: v })} />
        <TextField label="Section Subtitle" value={branding.portalsSubtitle} onChange={(v) => setBranding({ ...branding, portalsSubtitle: v })} textarea />
        <ListEditor
          title="Portal Cards"
          items={branding.portalCards || defaultPortalCards}
          listKey="portalCards"
          branding={branding}
          setBranding={setBranding}
          max={6}
          min={1}
          emptyItem={{ role: 'patient', label: '', description: '', enabled: true }}
          onAddLabel="Add portal card"
          renderItem={(item, index) => (
            <>
              <select
                value={item.role || 'patient'}
                onChange={(e) => updateBrandingList(setBranding, branding, 'portalCards', index, 'role', e.target.value)}
                className="input-field"
              >
                <option value="patient">Patient</option>
                <option value="doctor">Doctor</option>
                <option value="receptionist">Receptionist</option>
                <option value="hospital_admin">Admin</option>
              </select>
              <input
                value={item.label || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'portalCards', index, 'label', e.target.value)}
                className="input-field"
                placeholder="Portal label"
              />
              <textarea
                value={item.description || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'portalCards', index, 'description', e.target.value)}
                className="input-field min-h-[60px]"
                placeholder="Short description"
              />
              <Toggle
                checked={item.enabled !== false}
                onChange={(v) => updateBrandingList(setBranding, branding, 'portalCards', index, 'enabled', v)}
                label="Show this portal card"
              />
            </>
          )}
        />
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Footer & Social" show onShowChange={null}>
      <div className="space-y-4">
        <Toggle
          checked={branding.showImportantLinks !== false}
          onChange={(v) => setBranding({ ...branding, showImportantLinks: v })}
          label="Show important links in footer"
        />
        <ListEditor
          title="Important Links"
          items={branding.importantLinks || defaultImportantLinks}
          listKey="importantLinks"
          branding={branding}
          setBranding={setBranding}
          max={8}
          emptyItem={{ title: '', url: '' }}
          onAddLabel="Add link"
          renderItem={(item, index) => (
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                value={item.title || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'importantLinks', index, 'title', e.target.value)}
                className="input-field"
                placeholder="Organ Donation"
              />
              <input
                value={item.url || ''}
                onChange={(e) => updateBrandingList(setBranding, branding, 'importantLinks', index, 'url', e.target.value)}
                className="input-field"
                placeholder="#schemes or https://..."
              />
            </div>
          )}
        />
        <Toggle
          checked={branding.showSocialLinks !== false}
          onChange={(v) => setBranding({ ...branding, showSocialLinks: v })}
          label="Show social media links in footer"
        />
        {['facebook', 'twitter', 'instagram', 'youtube'].map((network) => (
          <div key={network}>
            <label className="block text-sm font-medium mb-1.5 capitalize">{network} URL</label>
            <input
              value={branding.socialLinks?.[network] || ''}
              onChange={(e) => setBranding({
                ...branding,
                socialLinks: { ...(branding.socialLinks || {}), [network]: e.target.value },
              })}
              className="input-field"
              placeholder={`https://${network}.com/...`}
            />
          </div>
        ))}
      </div>
      </BrandingSectionPanel>

      <BrandingSectionPanel title="Accreditation Badges" show={branding.showAccreditations !== false} onShowChange={(v) => setBranding({ ...branding, showAccreditations: v })}>
        <div>
          <label className="block text-sm font-medium mb-1.5">Accreditations (one per line)</label>
          <textarea
            value={(branding.accreditations || merged.accreditations || defaultAccreditations).join('\n')}
            onChange={(e) => setBranding({
              ...branding,
              accreditations: e.target.value.split('\n').map((line) => line.trim()).filter(Boolean),
            })}
            className="input-field min-h-[90px]"
          />
        </div>
      </BrandingSectionPanel>

      <button type="submit" disabled={saving} className="btn-primary">
        {saving ? 'Saving...' : 'Save Landing Page'}
      </button>
    </form>
  );
}
