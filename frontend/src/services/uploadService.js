import api, { extractErrorMessage } from './api';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

export const validateImageFile = (file) => {
  if (!file) return 'No image file selected.';
  const ext = `.${String(file.name || '').split('.').pop() || ''}`.toLowerCase();
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return 'Unsupported image format. Please choose a JPG, JPEG, PNG, or WEBP file.';
  }
  if (file.name && ext !== '.' && !ALLOWED_EXTENSIONS.includes(ext)) {
    return 'Unsupported file extension. Allowed extensions: .jpg, .jpeg, .png, .webp.';
  }
  if (file.size > MAX_IMAGE_SIZE_BYTES) {
    return 'Image exceeds the 5MB upload limit.';
  }
  return null;
};

/**
 * Upload an image directly to Cloudinary using a backend-generated signature
 * (`cloudinary.utils.api_sign_request`). Reuses exact backend-signed parameters
 * (`timestamp`, `folder`, `allowed_formats`, `api_key`, `signature`) without modification.
 *
 * Returns `{ fallbackToMultipart: true }` ONLY when backend explicitly reports
 * local/dev mode without Cloudinary configured (`CLOUDINARY_NOT_CONFIGURED`).
 */
export const uploadImageToCloudinary = async (file, folder = 'surplusguard/food') => {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  let signaturePayload;
  try {
    const res = await api.post('/uploads/signature', { folder });
    signaturePayload = res?.data;
  } catch (err) {
    const code = err?.response?.data?.code;
    if (err?.response?.status === 503 && code === 'CLOUDINARY_NOT_CONFIGURED') {
      return { fallbackToMultipart: true };
    }
    throw new Error(extractErrorMessage(err, 'Failed to obtain image upload signature from server.'));
  }

  if (!signaturePayload?.signature || !signaturePayload?.uploadUrl || !signaturePayload?.apiKey) {
    throw new Error('Server returned an incomplete Cloudinary upload signature.');
  }

  const formData = new FormData();
  formData.append('file', file);
  formData.append('api_key', String(signaturePayload.apiKey));
  formData.append('timestamp', String(signaturePayload.timestamp));
  formData.append('signature', String(signaturePayload.signature));
  formData.append('folder', String(signaturePayload.folder));
  formData.append('allowed_formats', String(signaturePayload.allowedFormats));

  let uploadRes;
  try {
    // Do NOT set Content-Type manually so browser sets proper multipart/form-data boundary
    uploadRes = await fetch(signaturePayload.uploadUrl, {
      method: 'POST',
      body: formData,
    });
  } catch {
    throw new Error('Network error while uploading image to Cloudinary. Please try again.');
  }

  const cloudData = await uploadRes.json().catch(() => ({}));
  if (!uploadRes.ok) {
    const cloudMsg = cloudData?.error?.message || `Cloudinary upload failed (HTTP ${uploadRes.status})`;
    if (uploadRes.status === 401 || /invalid signature/i.test(cloudMsg)) {
      throw new Error(
        `Cloudinary upload signature rejected (${cloudMsg}). Please verify backend Cloudinary API credentials.`
      );
    }
    throw new Error(cloudMsg);
  }

  if (!cloudData?.secure_url) {
    throw new Error('Cloudinary upload completed without returning a secure image URL.');
  }

  return {
    fallbackToMultipart: false,
    url: cloudData.secure_url,
    metadata: {
      url: cloudData.secure_url,
      publicId: cloudData.public_id || '',
      storage: 'cloudinary',
      format: cloudData.format || '',
      bytes: cloudData.bytes || file.size || 0,
      width: cloudData.width || undefined,
      height: cloudData.height || undefined,
      originalName: file.name || '',
      mimeType: file.type || '',
      uploadedAt: new Date().toISOString(),
    },
  };
};

export default {
  validateImageFile,
  uploadImageToCloudinary,
};
