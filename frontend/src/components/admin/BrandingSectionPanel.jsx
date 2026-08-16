import { ChevronDown } from 'lucide-react';
import { useState } from 'react';

export function BrandingToggle({ checked, onChange, label }) {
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

export default function BrandingSectionPanel({
  title,
  description,
  show,
  onShowChange,
  showToggleLabel = 'Show this section on landing page',
  defaultOpen = false,
  children,
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`rounded-2xl border ${show ? 'border-slate-200 dark:border-slate-700' : 'border-dashed border-slate-300 dark:border-slate-700 opacity-80'} overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-slate-50/80 dark:bg-slate-900/40">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 text-left"
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
          <span>
            <span className="font-semibold block">{title}</span>
            {description ? <span className="text-xs text-slate-500">{description}</span> : null}
          </span>
        </button>
        {onShowChange ? (
          <BrandingToggle checked={show !== false} onChange={onShowChange} label={showToggleLabel} />
        ) : null}
      </div>
      {open && (
        <div className={`space-y-4 p-4 border-t border-slate-200 dark:border-slate-700 ${show === false ? 'pointer-events-none opacity-50' : ''}`}>
          {children}
        </div>
      )}
    </div>
  );
}
