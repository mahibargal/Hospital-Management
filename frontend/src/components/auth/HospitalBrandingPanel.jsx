import { Heart } from 'lucide-react';
import { mergeBranding, resolveAssetUrl } from '../../utils/branding';

export default function HospitalBrandingPanel({
  hospital,
  footerText,
  className = '',
  compact = false,
}) {
  const branding = mergeBranding(hospital);
  const logoSrc = resolveAssetUrl(branding.logoUrl);
  const coverSrc = resolveAssetUrl(branding.coverImageUrl);
  const primary = branding.primaryColor;
  const secondary = branding.secondaryColor;

  return (
    <div
      className={`relative overflow-hidden text-white ${compact ? 'min-h-[220px] rounded-2xl' : 'min-h-full'} ${className}`}
      style={{
        background: coverSrc
          ? undefined
          : `linear-gradient(135deg, ${primary} 0%, ${secondary} 100%)`,
      }}
    >
      {coverSrc && (
        <>
          <img src={coverSrc} alt="" className="absolute inset-0 h-full w-full object-cover" />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(135deg, ${primary}dd 0%, ${secondary}ee 55%, rgba(15, 23, 42, 0.88) 100%)`,
            }}
          />
        </>
      )}

      <div className="absolute -top-16 -right-10 h-56 w-56 rounded-full bg-white/10 blur-3xl" />
      <div className="absolute bottom-10 -left-10 h-40 w-40 rounded-full bg-white/10 blur-2xl" />
      <div className="absolute top-1/3 right-1/4 h-24 w-24 rounded-full border border-white/10" />

      <div className={`relative z-10 flex h-full flex-col ${compact ? 'p-6' : 'p-12 justify-between'}`}>
        <div className="flex items-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white/95 p-2 shadow-xl ring-1 ring-white/40 backdrop-blur">
            {logoSrc ? (
              <img src={logoSrc} alt={`${hospital?.name || 'Hospital'} logo`} className="max-h-full max-w-full object-contain" />
            ) : (
              <Heart className="h-7 w-7" style={{ color: primary }} />
            )}
          </div>
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-white/70">Healthcare Portal</p>
            <p className="text-xl font-bold leading-tight">{hospital?.name}</p>
          </div>
        </div>

        {!compact && (
          <div className="max-w-md">
            <h1 className="text-4xl font-bold leading-tight mb-4">{branding.welcomeTitle}</h1>
            <p className="text-lg text-white/85 leading-relaxed">{branding.welcomeSubtitle}</p>
          </div>
        )}

        <div className={compact ? 'mt-4' : ''}>
          {footerText ? (
            <p className="text-sm text-white/75">{footerText}</p>
          ) : (
            <p className="text-sm text-white/75">{branding.tagline}</p>
          )}
        </div>
      </div>
    </div>
  );
}

export function HospitalBrandMark({ hospital, size = 'md' }) {
  const branding = mergeBranding(hospital);
  const logoSrc = resolveAssetUrl(branding.logoUrl);
  const primary = branding.primaryColor;
  const boxClass = size === 'sm' ? 'h-10 w-10 rounded-xl' : 'h-14 w-14 rounded-2xl';

  return (
    <div className={`flex ${boxClass} items-center justify-center overflow-hidden bg-white p-1.5 shadow-md ring-1 ring-slate-200`}>
      {logoSrc ? (
        <img src={logoSrc} alt="" className="max-h-full max-w-full object-contain" />
      ) : (
        <Heart className={size === 'sm' ? 'h-5 w-5' : 'h-7 w-7'} style={{ color: primary }} />
      )}
    </div>
  );
}
