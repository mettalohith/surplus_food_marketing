import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';
import { AppError } from '../utils/apiResponse.js';

export const ALLOWED_IMAGE_FORMATS = ['jpg', 'jpeg', 'png', 'webp'];
export const ALLOWED_FORMATS_PARAM = ALLOWED_IMAGE_FORMATS.join(',');
export const DEFAULT_CLOUDINARY_FOLDER = 'surplusguard/food';

const FOLDER_ALIASES = {
  food: 'surplusguard/food',
  'surplusguard/food': 'surplusguard/food',
  profiles: 'surplusguard/profiles',
  'surplusguard/profiles': 'surplusguard/profiles',
  restaurants: 'surplusguard/restaurants',
  'surplusguard/restaurants': 'surplusguard/restaurants',
  complaints: 'surplusguard/complaints',
  'surplusguard/complaints': 'surplusguard/complaints',
  'ngo-docs': 'surplusguard/ngo-docs',
  'surplusguard/ngo-docs': 'surplusguard/ngo-docs',
  general: 'surplusguard/general',
  'surplusguard/general': 'surplusguard/general',
};

export const getCloudinaryCredentials = () => ({
  cloudName: String(process.env.CLOUDINARY_CLOUD_NAME || '')
    .trim()
    .replace(/^['"]|['"]$/g, ''),
  apiKey: String(process.env.CLOUDINARY_API_KEY || '')
    .trim()
    .replace(/^['"]|['"]$/g, ''),
  apiSecret: String(process.env.CLOUDINARY_API_SECRET || '')
    .trim()
    .replace(/^['"]|['"]$/g, ''),
});

export const normalizeCloudinaryFolder = (folder = DEFAULT_CLOUDINARY_FOLDER) => {
  const key = String(folder || DEFAULT_CLOUDINARY_FOLDER).trim().toLowerCase();
  const normalized = FOLDER_ALIASES[key];
  if (!normalized) {
    throw new AppError(
      'Invalid upload folder requested. Allowed folders include surplusguard/food and surplusguard/profiles.',
      400,
      null,
      'INVALID_UPLOAD_FOLDER'
    );
  }
  return normalized;
};

/**
 * Check whether Cloudinary credentials are configured.
 */
export const isCloudinaryConfigured = () => {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return Boolean(cloudName && apiKey && apiSecret);
};

/**
 * Configure Cloudinary SDK with trimmed credentials if present.
 */
export const configureCloudinary = () => {
  if (isCloudinaryConfigured()) {
    const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }
};

/**
 * Generate a signed direct-upload payload strictly on the backend using
 * cloudinary.utils.api_sign_request(). Returned parameters match the exact
 * multipart form-data fields the client must send to Cloudinary.
 */
export const createSignedUploadPayload = ({ folder = DEFAULT_CLOUDINARY_FOLDER } = {}) => {
  if (!isCloudinaryConfigured()) {
    throw new AppError(
      'Persistent cloud image storage (Cloudinary) is not configured on the server.',
      503,
      null,
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }

  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  configureCloudinary();

  const targetFolder = normalizeCloudinaryFolder(folder);
  const timestamp = Math.floor(Date.now() / 1000);

  // Exact parameter set signed and required identically during multipart POST
  const paramsToSign = {
    allowed_formats: ALLOWED_FORMATS_PARAM,
    folder: targetFolder,
    timestamp,
  };

  const signature = cloudinary.utils.api_sign_request(paramsToSign, apiSecret);

  return {
    signature,
    timestamp,
    cloudName,
    apiKey,
    folder: targetFolder,
    allowedFormats: ALLOWED_FORMATS_PARAM,
    uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
    signedParams: paramsToSign,
  };
};

/**
 * Validate pre-uploaded image URL + optional metadata submitted after signed upload.
 */
export const parseUploadedImagePayload = (rawUrl, rawMeta) => {
  const cleanUrl = String(rawUrl || '').trim();
  if (!cleanUrl) return null;

  const isAllowedUrl =
    /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i.test(cleanUrl) ||
    /^\/uploads\/[a-z0-9_/-]+\.[a-z0-9]+$/i.test(cleanUrl) ||
    /^\/demo-food\/[a-z0-9_/-]+\.(jpg|jpeg|png|webp|svg)$/i.test(cleanUrl);

  if (!isAllowedUrl) {
    throw new AppError(
      'Invalid image URL. Please upload a JPG, JPEG, PNG, or WEBP image via SurplusGuard uploader.',
      400,
      null,
      'INVALID_IMAGE_URL'
    );
  }

  let parsedMeta = rawMeta;
  if (typeof rawMeta === 'string') {
    try {
      parsedMeta = JSON.parse(rawMeta);
    } catch {
      parsedMeta = null;
    }
  }

  const isCloudinary = /^https:\/\/res\.cloudinary\.com\//i.test(cleanUrl);
  return {
    url: cleanUrl,
    publicId: String(parsedMeta?.publicId || '').trim(),
    storage: isCloudinary ? 'cloudinary' : 'local',
    format: String(parsedMeta?.format || '').trim().toLowerCase(),
    bytes: Number(parsedMeta?.bytes) > 0 ? Number(parsedMeta.bytes) : undefined,
    width: Number(parsedMeta?.width) > 0 ? Number(parsedMeta.width) : undefined,
    height: Number(parsedMeta?.height) > 0 ? Number(parsedMeta.height) : undefined,
    originalName: String(parsedMeta?.originalName || '').trim(),
    mimeType: String(parsedMeta?.mimeType || '').trim(),
    uploadedAt: parsedMeta?.uploadedAt ? new Date(parsedMeta.uploadedAt) : new Date(),
  };
};

/**
 * Verify live Cloudinary credentials without exposing API Secret.
 */
export const verifyCloudinaryHealth = async () => {
  if (!isCloudinaryConfigured()) {
    return {
      configured: false,
      status: 'missing_credentials',
      message: 'Cloudinary credentials are not configured.',
    };
  }

  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  const auth = Buffer.from(`${apiKey}:${apiSecret}`).toString('base64');

  try {
    const res = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/ping`, {
      headers: { Authorization: `Basic ${auth}` },
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      return {
        configured: true,
        status: 'ok',
        cloudName,
        message: 'Cloudinary credentials verified.',
      };
    }

    const msg = String(data?.error?.message || `HTTP ${res.status}`);
    return {
      configured: true,
      status: res.status === 401 ? 'invalid_signature_or_secret' : 'error',
      cloudName,
      message:
        res.status === 401
          ? `Cloudinary rejected credentials (${msg}). Verify CLOUDINARY_API_SECRET and CLOUDINARY_API_KEY in backend environment.`
          : msg,
    };
  } catch (err) {
    return {
      configured: true,
      status: 'network_error',
      cloudName,
      message: `Unable to reach Cloudinary API: ${err.message}`,
    };
  }
};

/**
 * Upload an image buffer or local file to Cloudinary (required in Vercel/production),
 * or store it in the local `uploads/` directory strictly during local development/test.
 */
export const uploadImage = async (file, folder = DEFAULT_CLOUDINARY_FOLDER) => {
  if (!file) {
    return null;
  }

  const targetFolder = normalizeCloudinaryFolder(folder);
  const localFolderName = targetFolder.replace(/^surplusguard\//, '');

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const base64 = file.buffer
      ? `data:${file.mimetype};base64,${file.buffer.toString('base64')}`
      : file.path;

    try {
      const result = await cloudinary.uploader.upload(base64, {
        folder: targetFolder,
        resource_type: 'image',
        allowed_formats: ALLOWED_IMAGE_FORMATS,
        unique_filename: true,
      });

      return {
        url: result.secure_url,
        publicId: result.public_id,
        storage: 'cloudinary',
        format: result.format || '',
        bytes: result.bytes || file.size || 0,
        width: result.width || undefined,
        height: result.height || undefined,
        originalName: file.originalname || '',
        mimeType: file.mimetype || '',
        uploadedAt: new Date(),
      };
    } catch (err) {
      const errMsg = String(err?.message || 'Cloudinary upload error');
      const isSignatureError =
        err?.http_code === 401 || /invalid signature|api_secret mismatch/i.test(errMsg);
      if (isSignatureError) {
        throw new AppError(
          'Cloudinary authentication failed (Invalid Signature). Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET match your Cloudinary dashboard.',
          502,
          null,
          'CLOUDINARY_INVALID_SIGNATURE'
        );
      }
      throw new AppError(`Persistent image upload failed: ${errMsg}`, 502, null, 'CLOUDINARY_UPLOAD_FAILED');
    }
  }

  // Never depend on ephemeral serverless local filesystem storage in Vercel or production
  if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
    throw new AppError(
      'Persistent cloud image storage (Cloudinary) is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.',
      503,
      null,
      'CLOUDINARY_NOT_CONFIGURED'
    );
  }

  // Local development/test fallback when Cloudinary credentials are not configured
  const uploadsRoot = path.resolve(process.cwd(), 'uploads');
  const uploadsDir = path.join(uploadsRoot, localFolderName);
  await fs.promises.mkdir(uploadsDir, { recursive: true });

  const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
  const safeBase = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  const targetPath = path.join(uploadsDir, safeBase);

  if (file.buffer) {
    await fs.promises.writeFile(targetPath, file.buffer);
  } else if (file.path) {
    await fs.promises.copyFile(file.path, targetPath);
  }

  return {
    url: `/uploads/${localFolderName}/${safeBase}`,
    publicId: `local/${localFolderName}/${safeBase}`,
    storage: 'local',
    format: ext.replace(/^\./, ''),
    bytes: file.size || file.buffer?.length || 0,
    originalName: file.originalname || '',
    mimeType: file.mimetype || '',
    uploadedAt: new Date(),
  };
};

/**
 * Delete a previously uploaded image from Cloudinary or local uploads/ storage.
 */
export const deleteImage = async (publicId) => {
  if (!publicId) return false;

  if (String(publicId).startsWith('local/')) {
    const relPath = String(publicId).replace(/^local\//, '');
    const uploadsRoot = path.resolve(process.cwd(), 'uploads');
    const fullPath = path.resolve(uploadsRoot, relPath);
    if (fullPath.startsWith(uploadsRoot)) {
      await fs.promises.unlink(fullPath).catch(() => {});
      return true;
    }
    return false;
  }

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    try {
      await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
      return true;
    } catch {
      return false;
    }
  }
  return false;
};

export default cloudinary;
