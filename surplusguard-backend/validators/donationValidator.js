import { body } from 'express-validator';

export const createDonationValidator = [
  body('foodListingId')
    .isMongoId()
    .withMessage('Valid foodListingId is required'),
  body('requestedQuantity')
    .isInt({ min: 1 })
    .withMessage('requestedQuantity must be at least 1'),
  body('numberOfBeneficiaries')
    .isInt({ min: 1 })
    .withMessage('numberOfBeneficiaries must be at least 1'),
  body('pickupPreference')
    .optional()
    .isIn(['ngo_pickup', 'restaurant_dropoff', 'flexible'])
    .withMessage('Invalid pickupPreference'),
  body('requestedPickupTime')
    .optional()
    .isISO8601()
    .withMessage('requestedPickupTime must be a valid ISO date'),
  body('contactPerson')
    .trim()
    .notEmpty()
    .withMessage('contactPerson is required'),
  body('contactPhone')
    .trim()
    .notEmpty()
    .withMessage('contactPhone is required'),
  body('idempotencyKey')
    .optional()
    .isString()
    .trim()
    .isLength({ min: 4, max: 100 })
    .withMessage('idempotencyKey must be between 4 and 100 characters'),
];

export const rejectOrCancelDonationValidator = [
  body('reason')
    .optional()
    .trim()
    .isLength({ max: 500 })
    .withMessage('Reason cannot exceed 500 characters'),
];

export const verifyDonationPickupValidator = [
  body('pickupCode')
    .trim()
    .notEmpty()
    .withMessage('pickupCode is required to verify donation collection'),
];
