import express from 'express';
import {
  searchLocations,
  reverseGeocodeLocation,
  getRouteEta,
  detectIpLocation,
} from '../controllers/locationController.js';

const router = express.Router();

router.get('/search', searchLocations);
router.get('/reverse', reverseGeocodeLocation);
router.get('/route', getRouteEta);
router.get('/ip', detectIpLocation);

export default router;
