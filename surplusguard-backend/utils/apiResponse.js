/**
 * Standard API response helpers ensuring consistent JSON structure:
 * { success: boolean, message: string, data: any }
 */
export class AppError extends Error {
  constructor(message, statusCode = 500, data = null, code = null) {
    super(message);
    this.statusCode = statusCode;
    this.data = data;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const sendSuccess = (res, statusCode = 200, message = 'Operation successful', data = {}) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

export const sendError = (
  res,
  statusCode = 500,
  message = 'Internal server error',
  data = null,
  code = null
) => {
  return res.status(statusCode).json({
    success: false,
    ...(code ? { code } : {}),
    message,
    data,
  });
};

export const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

export const escapeRegex = (value) => String(value || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
