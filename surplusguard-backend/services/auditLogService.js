import AuditLog from '../models/AuditLog.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'newPassword',
  'currentPassword',
  'pickupCode',
  'codeHash',
  'token',
  'refreshToken',
  'resetPasswordToken',
  'secret',
]);

export const redactSensitiveFields = (input) => {
  if (!input || typeof input !== 'object') return input;
  if (Array.isArray(input)) return input.map(redactSensitiveFields);

  const sanitized = {};
  for (const [k, v] of Object.entries(input)) {
    if (SENSITIVE_KEYS.has(k)) {
      sanitized[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      sanitized[k] = redactSensitiveFields(v);
    } else {
      sanitized[k] = v;
    }
  }
  return sanitized;
};

export const recordAuditLog = async ({
  actorId,
  actorRole = 'system',
  action,
  entityType,
  entityId,
  summary,
  metadata = {},
  ipAddress,
}) => {
  try {
    await AuditLog.create({
      actorId: actorId || undefined,
      actorRole: actorRole || 'system',
      action,
      entityType,
      entityId: entityId ? String(entityId) : undefined,
      summary,
      metadata: redactSensitiveFields(metadata),
      ipAddress,
    });
  } catch {
    // Audit persistence failure must not crash primary marketplace transactions
  }
};
