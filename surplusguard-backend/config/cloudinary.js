import { v2 as cloudinary } from 'cloudinary';
import fs from 'fs';
import path from 'path';

/**
 * Check whether Cloudinary credentials are configured.
 */
export const isCloudinaryConfigured = () => {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
};

/**
 * Configure Cloudinary SDK if credentials exist.
 */
export const configureCloudinary = () => {
  if (isCloudinaryConfigured()) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }
};

/**
 * Upload an image buffer or local file to Cloudinary when configured,
 * or store it in the local `uploads/` directory as a development fallback.
 *
 * @param {object} file - Multer file object (memoryStorage buffer or disk path)
 * @param {string} folder - Subfolder name (e.g. 'food', 'profiles', 'complaints')
 * @returns {Promise<{url: string, publicId: string, storage: 'cloudinary' | 'local'}>}
 */
export const uploadImage = async (file, folder = 'general') => {
  if (!file) {
    return null;
  }

  if (isCloudinaryConfigured()) {
    configureCloudinary();
    const base64 = file.buffer
      ? `data:${file.mimetype};base64,${file.buffer.toString('base64')}`
      : file.path;

    const result = await cloudinary.uploader.upload(base64, {
      folder: `surplusguard/${folder}`,
      resource_type: 'image',
    });

    return {
      url: result.secure_url,
      publicId: result.public_id,
      storage: 'cloudinary',
    };
  }

  // Local development fallback when Cloudinary credentials are not configured
  const uploadsRoot = process.env.VERCEL ? path.join('/tmp', 'uploads') : path.resolve(process.cwd(), 'uploads');
  const uploadsDir = path.join(uploadsRoot, folder);
  await fs.promises.mkdir(uploadsDir, { recursive: true });

  const ext = path.extname(file.originalname || '') || '.jpg';
  const safeBase = `${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
  const targetPath = path.join(uploadsDir, safeBase);

  if (file.buffer) {
    await fs.promises.writeFile(targetPath, file.buffer);
  } else if (file.path) {
    await fs.promises.copyFile(file.path, targetPath);
  }

  return {
    url: `/uploads/${folder}/${safeBase}`,
    publicId: `local/${folder}/${safeBase}`,
    storage: 'local',
  };
};

export default cloudinary;
