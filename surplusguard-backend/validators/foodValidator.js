import { body } from 'express-validator';

export const createFoodValidator = [
  body('foodName').trim().notEmpty().withMessage('Food name is required'),
  body('description').trim().notEmpty().withMessage('Description is required'),
  body('category')
    .trim()
    .toLowerCase()
    .isIn([
      'meals',
      'biryani',
      'breakfast',
      'bakery',
      'snacks',
      'desserts',
      'beverages',
      'groceries',
      'other',
    ])
    .withMessage('Valid food category is required'),
  body('listingType')
    .isIn(['discounted', 'donation'])
    .withMessage('listingType must be discounted or donation'),
  body('quantityAvailable')
    .isFloat({ gt: 0 })
    .withMessage('quantityAvailable must be greater than zero'),
  body('quantityUnit')
    .optional()
    .isIn(['portions', 'plates', 'boxes', 'packs', 'kg', 'liters', 'pieces'])
    .withMessage('Invalid quantityUnit'),
  body('preparationDateTime')
    .isISO8601()
    .withMessage('Valid preparationDateTime is required')
    .custom((value, { req }) => {
      if (req.body.pickupDeadline && new Date(value).getTime() >= new Date(req.body.pickupDeadline).getTime()) {
        throw new Error('preparationDateTime must be earlier than pickupDeadline');
      }
      return true;
    }),
  body('pickupStartTime')
    .isISO8601()
    .withMessage('Valid pickupStartTime is required'),
  body('pickupDeadline')
    .isISO8601()
    .withMessage('Valid pickupDeadline is required')
    .custom((value) => {
      if (new Date(value).getTime() <= Date.now()) {
        throw new Error('pickupDeadline must be in the future');
      }
      return true;
    }),
  body('storageInstructions')
    .optional()
    .trim()
    .notEmpty()
    .withMessage('storageInstructions cannot be empty when provided'),
  body('originalPrice').custom((value, { req }) => {
    if (req.body.listingType === 'discounted') {
      const num = Number(value);
      if (Number.isNaN(num) || num <= 0) {
        throw new Error('Discounted listings require originalPrice greater than 0');
      }
    }
    return true;
  }),
  body('discountedPrice').custom((value, { req }) => {
    if (req.body.listingType === 'donation') {
      if (value !== undefined && Number(value) !== 0) {
        throw new Error('Donation listings must have zero selling price (discountedPrice = 0)');
      }
      return true;
    }
    if (req.body.listingType === 'discounted') {
      const disc = Number(value);
      const orig = Number(req.body.originalPrice);
      if (Number.isNaN(disc) || disc < 0) {
        throw new Error('discountedPrice must be a non-negative number');
      }
      if (disc >= orig) {
        throw new Error('discountedPrice must be less than originalPrice');
      }
    }
    return true;
  }),
  body('foodSafetyDeclaration').custom((value) => {
    let parsed = value;
    if (typeof value === 'string') {
      try {
        parsed = JSON.parse(value);
      } catch {
        throw new Error('foodSafetyDeclaration must be valid JSON or object');
      }
    }
    if (!parsed || parsed.declaredByRestaurant !== true) {
      throw new Error(
        'Restaurant must explicitly confirm foodSafetyDeclaration.declaredByRestaurant = true'
      );
    }
    return true;
  }),
];

export const updateFoodValidator = [
  body('foodName').optional().trim().notEmpty().withMessage('Food name cannot be empty'),
  body('description').optional().trim().notEmpty().withMessage('Description cannot be empty'),
  body('quantityAvailable')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('quantityAvailable cannot be negative'),
  body('originalPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('originalPrice must be a non-negative number'),
  body('discountedPrice')
    .optional()
    .isFloat({ min: 0 })
    .withMessage('discountedPrice must be a non-negative number'),
  body('pickupDeadline')
    .optional()
    .isISO8601()
    .withMessage('pickupDeadline must be a valid ISO date'),
];
