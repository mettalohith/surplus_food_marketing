import { body } from 'express-validator';

export const createOrderValidator = [
  body('items')
    .isArray({ min: 1 })
    .withMessage('Order must contain at least one item'),
  body('items.*.foodListingId')
    .isMongoId()
    .withMessage('Each item must specify a valid foodListingId'),
  body('items.*.quantity')
    .isInt({ min: 1 })
    .withMessage('Each item quantity must be at least 1'),
  body('pickupTime')
    .optional()
    .isISO8601()
    .withMessage('pickupTime must be a valid ISO date'),
  body('idempotencyKey')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 4, max: 100 })
    .withMessage('idempotencyKey must be between 4 and 100 characters'),
];

export const rejectOrCancelOrderValidator = [
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
];

export const verifyPickupValidator = [
  body('pickupCode')
    .trim()
    .notEmpty()
    .withMessage('pickupCode is required to verify pickup'),
];
