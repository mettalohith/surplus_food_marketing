import multer from 'multer';
import path from 'path';
import { AppError } from '../utils/apiResponse.js';

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const storage = multer.memoryStorage();

/**
 * Verify image binary magic bytes so spoofed Content-Type headers cannot bypass upload filtering.
 */
export const hasValidImageSignature = (buffer) => {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) return false;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return true;
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return true;
  }
  // WEBP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return true;
  }

  return false;
};

const fileFilter = (_req, file, cb) => {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!ALLOWED_MIME_TYPES.includes(file.mimetype)) {
    return cb(new AppError('Invalid file type. Only JPEG, JPG, PNG, and WEBP images are allowed.', 400));
  }
  if (ext && !ALLOWED_EXTENSIONS.includes(ext)) {
    return cb(new AppError('Invalid image file extension. Only .jpg, .jpeg, .png, and .webp are allowed.', 400));
  }
  return cb(null, true);
};

const upload = multer({
  storage,
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter,
});

const verifyUploadedImageBuffers = (req, _res, next) => {
  const files = [];
  if (req.file) files.push(req.file);
  if (Array.isArray(req.files)) files.push(...req.files);

  for (const file of files) {
    if (!hasValidImageSignature(file.buffer)) {
      return next(
        new AppError(
          'Uploaded file content does not match a valid JPEG, PNG, or WEBP image signature.',
          400
        )
      );
    }
  }
  return next();
};

export const uploadSingleImage = (fieldName = 'image') => [
  upload.single(fieldName),
  verifyUploadedImageBuffers,
];

export const uploadMultipleImages = (fieldName = 'images', maxCount = 5) => [
  upload.array(fieldName, maxCount),
  verifyUploadedImageBuffers,
];

export default upload;
