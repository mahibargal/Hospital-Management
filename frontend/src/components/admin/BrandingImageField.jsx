import { useState } from 'react';
import toast from 'react-hot-toast';
import { ImageIcon, Upload, Trash2 } from 'lucide-react';
import { resolveAssetUrl } from '../../utils/branding';

export default function BrandingImageField({
  label,
  imageUrl,
  onUploaded,
  onRemoved,
  uploadFn,
  removeFn,
  hint,
  previewClassName = 'h-28 w-full',
}) {
  const [uploading, setUploading] = useState(false);
  const src = resolveAssetUrl(imageUrl);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { data } = await uploadFn(file);
      onUploaded(data.data?.url || data.data?.imageUrl || data.data?.coverImageUrl || data.data?.logoUrl);
      toast.success('Image uploaded');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to upload image');
    } finally {
      setUploading(false);
    }
  };

  const handleRemove = async () => {
    if (!removeFn) {
      onRemoved?.();
      return;
    }
    try {
      await removeFn();
      onRemoved?.();
      toast.success('Image removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to remove image');
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium mb-2">{label}</label>
      <div className={`rounded-2xl border border-dashed border-slate-300 bg-slate-50 dark:bg-slate-900 overflow-hidden flex items-center justify-center ${previewClassName}`}>
        {src ? (
          <img src={src} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="text-center px-4 py-6 text-slate-400">
            <ImageIcon className="w-8 h-8 mx-auto mb-2" />
            <p className="text-sm">{hint || 'Upload an image'}</p>
          </div>
        )}
      </div>
      <div className="flex flex-wrap gap-3 mt-3">
        <label className="btn-secondary cursor-pointer inline-flex items-center gap-2">
          <Upload className="w-4 h-4" />
          {uploading ? 'Uploading...' : 'Upload Image'}
          <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" disabled={uploading} onChange={handleUpload} />
        </label>
        {src && (removeFn || onRemoved) ? (
          <button type="button" className="text-sm text-rose-500 hover:underline inline-flex items-center gap-1" onClick={handleRemove}>
            <Trash2 className="w-4 h-4" /> Remove
          </button>
        ) : null}
      </div>
    </div>
  );
}
