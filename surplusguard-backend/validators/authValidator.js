import { body } from 'express-validator';
import { isValidFssaiFormat } from '../utils/demoMode.js';

export const registerValidator = [
  body('name').trim().notEmpty().withMessage('Name is required').isLength({ min: 2, max: 100 }),
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('phone').trim().notEmpty().withMessage('Phone number is required'),
  body('password')
    .isLength({ min: 6 })
    .withMessage('Password must be at least 6 characters long'),
  body('role')
    .optional()
    .custom((value) => {
      if (value === 'admin') {
        throw new Error('Public registration as admin is not permitted');
      }
      if (!['customer', 'restaurant', 'ngo'].includes(value)) {
        throw new Error('Role must be customer, restaurant, or ngo');
      }
      return true;
    }),
  body('address').trim().notEmpty().withMessage('Address is required'),

  // Restaurant-specific required fields
  body('restaurantName')
    .if(body('role').equals('restaurant'))
    .trim()
    .notEmpty()
    .withMessage('restaurantName is required for restaurant registration'),
  body('restaurantType')
    .if(body('role').equals('restaurant'))
    .isIn(['restaurant', 'bakery', 'hotel', 'canteen', 'cafe', 'catering', 'other'])
    .withMessage('Valid restaurantType is required'),
  body('ownerName')
    .if(body('role').equals('restaurant'))
    .trim()
    .notEmpty()
    .withMessage('ownerName is required for restaurant registration'),
  body('foodSafetyLicenseNumber')
    .if(body('role').equals('restaurant'))
    .trim()
    .notEmpty()
    .withMessage('foodSafetyLicenseNumber is required for restaurant registration')
    .custom((value) => {
      if (!isValidFssaiFormat(value)) {
        throw new Error(
          'Food safety license number must be 4-40 alphanumeric characters (standard or demo format)'
        );
      }
      return true;
    }),

  // NGO-specific required fields
  body('organizationName')
    .if(body('role').equals('ngo'))
    .trim()
    .notEmpty()
    .withMessage('organizationName is required for NGO registration'),
  body('organizationType')
    .if(body('role').equals('ngo'))
    .isIn(['ngo', 'orphanage', 'shelter', 'community_kitchen', 'charity', 'other'])
    .withMessage('Valid organizationType is required'),
  body('registrationNumber')
    .if(body('role').equals('ngo'))
    .trim()
    .notEmpty()
    .withMessage('registrationNumber is required for NGO registration'),
  body('contactPerson')
    .if(body('role').equals('ngo'))
    .trim()
    .notEmpty()
    .withMessage('contactPerson is required for NGO registration'),
];

export const loginValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
  body('password').notEmpty().withMessage('Password is required'),
];

export const updateProfileValidator = [
  body('name').optional().trim().isLength({ min: 2, max: 100 }).withMessage('Name must be 2-100 chars'),
  body('phone').optional().trim().notEmpty().withMessage('Phone cannot be empty'),
  body('address').optional().trim().notEmpty().withMessage('Address cannot be empty'),
];

export const changePasswordValidator = [
  body('currentPassword').notEmpty().withMessage('Current password is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long'),
];

export const forgotPasswordValidator = [
  body('email').trim().isEmail().withMessage('Valid email is required').normalizeEmail(),
];

export const resetPasswordValidator = [
  body('token').trim().notEmpty().withMessage('Reset token is required'),
  body('newPassword')
    .isLength({ min: 6 })
    .withMessage('New password must be at least 6 characters long'),
];
