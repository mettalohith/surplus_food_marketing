import { useEffect, useState } from 'react';
import { resolveAssetUrl } from '../services/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const ImageUploader = ({
  label = 'Upload Image',
  currentImageUrl = '',
  onFileSelect,
  progress = 0,
  multiple = false,
}) => {
  const [previewUrls, setPreviewUrls] = useState([]);
  const [error, setError] = useState('');
  const [selectedNames, setSelectedNames] = useState([]);

  useEffect(() => {
    return () => {
      previewUrls.forEach((u) => {
        if (u.startsWith('blob:')) URL.revokeObjectURL(u);
      });
    };
  }, [previewUrls]);

  const handleFileChange = (e) => {
    const files = Array.from(e.target.files || []);
    setError('');
    if (!files.length) return;

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError('Invalid file type. Only JPEG, JPG, PNG, and WEBP images are allowed.');
        return;
      }
      if (file.size > MAX_SIZE_BYTES) {
        setError('File size exceeds the 5MB limit.');
        return;
      }
    }

    const urls = files.map((f) => URL.createObjectURL(f));
    setPreviewUrls(urls);
    setSelectedNames(files.map((f) => f.name));
    onFileSelect(multiple ? files : files[0]);
  };

  const displayPreview = previewUrls[0] || (currentImageUrl ? resolveAssetUrl(currentImageUrl) : '');

  return (
    <div className="flex flex-col gap-gutter-xs">
      <span className="font-label text-label-md text-on-surface">{label}</span>
      <label className="cursor-pointer border-2 border-dashed border-outline-variant hover:border-primary rounded-lg p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm bg-surface-container-low transition-colors">
        <div className="flex items-center gap-gutter-sm min-w-0">
          {displayPreview && (
            <img
              src={displayPreview}
              alt="Preview"
              className="w-12 h-12 rounded object-cover border border-outline-variant shrink-0"
            />
          )}
          <span className="text-body-sm text-on-surface-variant truncate">
            {selectedNames.length
              ? `Selected: ${selectedNames.join(', ')}`
              : 'JPG, PNG, or WEBP up to 5MB'}
          </span>
        </div>
        <span className="px-gutter-md py-1.5 rounded bg-surface border border-outline-variant font-label text-label-sm text-on-surface shrink-0">
          Choose {multiple ? 'Files' : 'File'}
        </span>
        <input
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          multiple={multiple}
          onChange={handleFileChange}
          className="sr-only"
        />
      </label>

      {progress > 0 && progress < 100 && (
        <div className="w-full bg-surface-container rounded-full h-1.5 overflow-hidden">
          <div className="bg-primary h-full transition-all" style={{ width: `${progress}%` }} />
        </div>
      )}

      {error && <span className="text-body-sm text-error">{error}</span>}
    </div>
  );
};

export default ImageUploader;
