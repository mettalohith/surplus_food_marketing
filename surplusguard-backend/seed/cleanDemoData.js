import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import Payment from '../models/Payment.js';
import Review from '../models/Review.js';
import Notification from '../models/Notification.js';
import Complaint from '../models/Complaint.js';
import PickupSlot from '../models/PickupSlot.js';
import GroupOrder from '../models/GroupOrder.js';
import UserFoodPreference from '../models/UserFoodPreference.js';
import Conversation from '../models/Conversation.js';
import ChatMessage from '../models/ChatMessage.js';

export const DEMO_MODELS = [
  ['ChatMessage', ChatMessage],
  ['Conversation', Conversation],
  ['Review', Review],
  ['Payment', Payment],
  ['Order', Order],
  ['DonationRequest', DonationRequest],
  ['Notification', Notification],
  ['Complaint', Complaint],
  ['GroupOrder', GroupOrder],
  ['PickupSlot', PickupSlot],
  ['FoodListing', FoodListing],
  ['UserFoodPreference', UserFoodPreference],
  ['Restaurant', Restaurant],
  ['User', User],
];

/**
 * Safely remove ONLY records tagged with `isDemo: true`.
 * Never touches real user accounts or real marketplace records.
 */
export const cleanDemoData = async () => {
  if (process.env.DEMO_DATA_ONLY === 'false') {
    throw new Error('Refusing cleanup because DEMO_DATA_ONLY=false.');
  }

  const summary = {};
  for (const [label, Model] of DEMO_MODELS) {
    // Preserve admin accounts cleanly even when tagged isDemo: true
    const filter = Model === User ? { isDemo: true, role: { $ne: 'admin' } } : { isDemo: true };
    const res = await Model.deleteMany(filter);
    summary[label] = res.deletedCount || 0;
  }
  return summary;
};

const runCli = async () => {
  await import('dotenv/config');
  await connectDB();
  console.log('Cleaning SurplusGuard demo records (isDemo: true only)...');
  const summary = await cleanDemoData();
  console.table(summary);
  await mongoose.disconnect();
};

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/seed/cleanDemoData.js')) {
  runCli().catch((err) => {
    console.error('Demo cleanup failed:', err.message);
    process.exit(1);
  });
}
