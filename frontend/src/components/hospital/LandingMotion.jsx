import { useScrollReveal } from '../../hooks/useScrollReveal';

export function Reveal({
  children,
  className = '',
  delay = 0,
  grid = false,
  as: Component = 'div',
  ...props
}) {
  const { ref, visible } = useScrollReveal();

  return (
    <Component
      ref={ref}
      className={[
        'landing-reveal',
        visible ? 'landing-reveal-visible' : '',
        grid ? 'landing-reveal-grid' : '',
        className,
      ].filter(Boolean).join(' ')}
      style={{ transitionDelay: `${delay}ms` }}
      {...props}
    >
      {children}
    </Component>
  );
}

export function LandingImageFrame({ src, alt = '', className = '', imgClassName = '', children }) {
  if (!src) return children || null;

  return (
    <div className={`landing-image-frame ${className}`.trim()}>
      <img src={src} alt={alt} className={imgClassName || 'h-full w-full object-cover min-h-[320px]'} />
      <div className="landing-image-shine" aria-hidden="true" />
      <div className="landing-image-corner" aria-hidden="true" />
    </div>
  );
}

export function LandingSectionImage({ src, alt = '', className = '' }) {
  if (!src) return null;

  return (
    <div className={`landing-image-zoom-wrap ${className}`.trim()}>
      <img src={src} alt={alt} />
    </div>
  );
}
