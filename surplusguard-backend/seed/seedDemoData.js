import fs from 'fs';
import path from 'path';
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
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';
import { cleanDemoData } from './cleanDemoData.js';
import { seedMultiCityDemo } from './seedMultiCityDemo.js';
import { bootstrapAdmin } from '../scripts/bootstrapAdmin.js';
import { buildDemoFoodSchedule } from '../utils/demoTimestamps.js';
import ActivityHistory from '../models/ActivityHistory.js';

const DEMO_PASSWORD = () => process.env.DEMO_SEED_PASSWORD || 'DemoPass@123';

const hoursFromNow = (h) => new Date(Date.now() + h * 60 * 60 * 1000);
const hoursAgo = (h) => new Date(Date.now() - h * 60 * 60 * 1000);

const slugify = (text) =>
  String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const ensureRestaurantEmblem = (restaurantName, accentColor = '#16834A') => {
  const slug = slugify(restaurantName);
  const initials = restaurantName
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
  <rect width="240" height="240" rx="32" fill="#F0F7F2"/>
  <circle cx="120" cy="108" r="56" fill="${accentColor}" opacity="0.14"/>
  <circle cx="120" cy="108" r="46" fill="${accentColor}"/>
  <text x="120" y="122" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="36" font-weight="700" fill="#FFFFFF">${initials}</text>
  <text x="120" y="198" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="600" fill="#0F291A">SurplusGuard Partner</text>
</svg>`;

  try {
    const dir = path.resolve(process.cwd(), '../frontend/public/demo-food/restaurants');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${slug}.svg`), svg, 'utf8');
  } catch {
    // Non-fatal if frontend public directory is not writable from current cwd
  }
  return `/demo-food/restaurants/${slug}.svg`;
};

const VIJAYAWADA_AREAS = {
  benzCircle: { area: 'Benz Circle, Vijayawada, AP', coords: [80.6518, 16.4998] },
  kanuru: { area: 'Kanuru, Vijayawada, AP', coords: [80.6924, 16.4981] },
  patamata: { area: 'Patamata, Vijayawada, AP', coords: [80.6645, 16.4945] },
  moghalrajpuram: { area: 'Moghalrajpuram, Vijayawada, AP', coords: [80.6462, 16.5152] },
  poranki: { area: 'Poranki, Vijayawada, AP', coords: [80.7031, 16.4842] },
  autoNagar: { area: 'Auto Nagar, Vijayawada, AP', coords: [80.6791, 16.4932] },
  governorpet: { area: 'Governorpet, Vijayawada, AP', coords: [80.6299, 16.5131] },
  bhavanipuram: { area: 'Bhavanipuram, Vijayawada, AP', coords: [80.5945, 16.5262] },
  labbipet: { area: 'Labbipet, Vijayawada, AP', coords: [80.647, 16.504] },
  suryaraopet: { area: 'Suryaraopet, Vijayawada, AP', coords: [80.6412, 16.5112] },
  guntur: { area: 'Brodipet, Guntur, AP', coords: [80.4365, 16.3067] },
  mangalagiri: { area: 'Main Road, Mangalagiri, AP', coords: [80.568, 16.4307] },
  tenali: { area: 'Morrispet, Tenali, AP', coords: [80.6444, 16.243] },
};

const RESTAURANT_SPECS = [
  {
    name: 'Spice Garden Restaurant',
    owner: 'Raghavendra Rao',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.benzCircle,
    address: 'Plot 14, Near Benz Circle Flyover, Vijayawada, AP',
    phone: '+91-9000020001',
    license: 'FSSAI-AP-1012400101',
    hours: '11:00 AM - 11:00 PM',
    desc: 'Authentic South Indian and Hyderabadi dining kitchen sharing fresh evening surplus meals and biryanis.',
    color: '#16834A',
  },
  {
    name: 'Andhra Ruchulu',
    owner: 'Venkata Subbaiah',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.moghalrajpuram,
    address: '28-4-19, Moghalrajpuram Main Rd, Vijayawada, AP',
    phone: '+91-9000020002',
    license: 'FSSAI-AP-1012400102',
    hours: '11:30 AM - 10:30 PM',
    desc: 'Traditional Guntur and Coastal Andhra homestyle thalis, pulihora, gongura specialties, and curries.',
    color: '#15803D',
  },
  {
    name: 'Green Leaf Family Restaurant',
    owner: 'Srinivasulu Naidu',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.kanuru,
    address: '100 Feet Road, Kanuru, Vijayawada, AP',
    phone: '+91-9000020003',
    license: 'FSSAI-AP-1012400103',
    hours: '11:00 AM - 10:45 PM',
    desc: 'Vegetarian & family multi-cuisine restaurant serving North Indian curries, pulao, and tiffin platters.',
    color: '#166534',
  },
  {
    name: 'Royal Biryani House',
    owner: 'Mohammed Irfan',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.patamata,
    address: 'High School Rd, Patamata, Vijayawada, AP',
    phone: '+91-9000020004',
    license: 'FSSAI-AP-1012400104',
    hours: '12:00 PM - 11:30 PM',
    desc: 'Slow-cooked dum biryanis, fried rice bowls, and tandoori accompaniments in Patamata.',
    color: '#0F766E',
  },
  {
    name: 'South Indian Tiffins',
    owner: 'Annapurna Devi',
    type: 'canteen',
    loc: VIJAYAWADA_AREAS.governorpet,
    address: 'Eluru Road, Governorpet, Vijayawada, AP',
    phone: '+91-9000020005',
    license: 'FSSAI-AP-1012400105',
    hours: '07:00 AM - 09:30 PM',
    desc: 'Classic breakfast and evening tiffins including steamed idli, crispy dosa, pesarattu, pongal, and vada.',
    color: '#047857',
  },
  {
    name: 'Urban Kitchen',
    owner: 'Karthik Varma',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.benzCircle,
    address: 'MG Road Junction, Benz Circle, Vijayawada, AP',
    phone: '+91-9000020006',
    license: 'FSSAI-AP-1012400106',
    hours: '11:00 AM - 11:00 PM',
    desc: 'Contemporary dining spot offering North Indian gravies, noodles, snacks, and balanced meal bowls.',
    color: '#1D4ED8',
  },
  {
    name: 'Sri Lakshmi Mess',
    owner: 'Lakshmi Narayana',
    type: 'canteen',
    loc: VIJAYAWADA_AREAS.bhavanipuram,
    address: 'Gollapudi Link Rd, Bhavanipuram, Vijayawada, AP',
    phone: '+91-9000020007',
    license: 'FSSAI-AP-1012400107',
    hours: '11:30 AM - 09:30 PM',
    desc: 'Wholesome daily meals, pappu, sambar rice, curd rice, and homestyle chapati combos.',
    color: '#B45309',
  },
  {
    name: 'Food Junction',
    owner: 'Prasad Babu',
    type: 'catering',
    loc: VIJAYAWADA_AREAS.autoNagar,
    address: 'Phase II Main Rd, Auto Nagar, Vijayawada, AP',
    phone: '+91-9000020008',
    license: 'FSSAI-AP-1012400108',
    hours: '08:00 AM - 10:00 PM',
    desc: 'Industrial catering hub sharing surplus meal packs, evening snacks, and community meal trays.',
    color: '#0369A1',
  },
  {
    name: 'The Curry House',
    owner: 'Harish Reddy',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.poranki,
    address: 'Bandar Road, Poranki, Vijayawada, AP',
    phone: '+91-9000020009',
    license: 'FSSAI-AP-1012400109',
    hours: '11:30 AM - 10:30 PM',
    desc: 'Rich paneer gravies, dal tadka, jeera rice, and rotis prepared fresh for lunch and dinner.',
    color: '#7C2D12',
  },
  {
    name: 'Tasty Treats Bakery',
    owner: 'Christina Joseph',
    type: 'bakery',
    loc: VIJAYAWADA_AREAS.patamata,
    address: 'Nirmala Convent Rd, Patamata, Vijayawada, AP',
    phone: '+91-9000020010',
    license: 'FSSAI-AP-1012400110',
    hours: '08:30 AM - 10:00 PM',
    desc: 'Fresh artisan breads, veg puffs, pastries, celebration cakes, brownies, cookies, and donuts.',
    color: '#BE185D',
  },
  {
    name: 'Fresh Bowl Cafe',
    owner: 'Niharika Chowdary',
    type: 'cafe',
    loc: VIJAYAWADA_AREAS.labbipet,
    address: 'Tikkle Road, Labbipet, Vijayawada, AP',
    phone: '+91-9000020011',
    license: 'FSSAI-AP-1012400111',
    hours: '09:00 AM - 10:00 PM',
    desc: 'Grilled sandwiches, light cafe bites, crispy spring rolls, and fresh bakery desserts.',
    color: '#0D9488',
  },
  {
    name: 'Vijayawada Spice Hub',
    owner: 'Suresh Gupta',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.governorpet,
    address: 'Besant Road, Governorpet, Vijayawada, AP',
    phone: '+91-9000020012',
    license: 'FSSAI-AP-1012400112',
    hours: '11:00 AM - 11:00 PM',
    desc: 'Popular central kitchen known for Guntur chicken biryani, chole bhature, and evening mirchi bajji.',
    color: '#C2410C',
  },
  {
    name: 'Millet Magic Kitchen',
    owner: 'Padmavathi K',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.kanuru,
    address: 'Siddhartha College Rd, Kanuru, Vijayawada, AP',
    phone: '+91-9000020013',
    license: 'FSSAI-AP-1012400113',
    hours: '08:00 AM - 09:30 PM',
    desc: 'Nutritious South Indian breakfasts, pesarattu upma, pongal, and balanced millet & rice meals.',
    color: '#4D7C0F',
  },
  {
    name: 'Coastal Flavours',
    owner: 'Satyanarayana Raju',
    type: 'hotel',
    loc: VIJAYAWADA_AREAS.bhavanipuram,
    address: 'NH-65 Service Rd, Bhavanipuram, Vijayawada, AP',
    phone: '+91-9000020014',
    license: 'FSSAI-AP-1012400114',
    hours: '07:30 AM - 11:00 PM',
    desc: 'Hotel banquet & coastal kitchen redistributing surplus buffet meals, curries, and sweets.',
    color: '#1E40AF',
  },
  {
    name: 'Daily Delight Restaurant',
    owner: 'Mahesh Babu T',
    type: 'restaurant',
    loc: VIJAYAWADA_AREAS.autoNagar,
    address: '100ft Ring Rd, Auto Nagar, Vijayawada, AP',
    phone: '+91-9000020015',
    license: 'FSSAI-AP-1012400115',
    hours: '11:00 AM - 10:30 PM',
    desc: 'Everyday Indian combo meals, gulab jamun, rasmalai, fried rice, and snacks.',
    color: '#6D28D9',
  },
  {
    name: 'NTR Colony Tiffins',
    owner: 'Ravi Teja P',
    type: 'canteen',
    loc: VIJAYAWADA_AREAS.suryaraopet,
    address: '2nd Lane, Suryaraopet, Vijayawada, AP',
    phone: '+91-9000020016',
    license: 'FSSAI-AP-1012400116',
    hours: '07:00 AM - 09:00 PM',
    desc: 'Neighborhood tiffin kitchen awaiting admin FSSAI verification.',
    color: '#475569',
    verificationStatus: 'pending',
  },
];

// 52 realistic discounted food listings across all requested Indian & bakery categories
const DISCOUNTED_DISH_SPECS = [
  // South Indian (11)
  { foodName: 'Idli', slug: 'idli', category: 'breakfast', restIdx: 4, orig: 70, disc: 35, qty: 18, unit: 'plates', allergens: ['Peanuts'], ingredients: ['Rice', 'Urad Dal', 'Sambar', 'Peanut Chutney'], desc: '4 steamed rice idlis served hot with sambar and peanut-coconut chutney.' },
  { foodName: 'Masala Dosa', slug: 'masala-dosa', category: 'breakfast', restIdx: 4, orig: 100, disc: 55, qty: 14, unit: 'plates', allergens: [], ingredients: ['Rice Batter', 'Potato Masala', 'Mustard Seeds', 'Coconut Chutney'], desc: 'Golden crispy masala dosa stuffed with spiced potato palya and two chutneys.' },
  { foodName: 'Plain Dosa', slug: 'plain-dosa', category: 'breakfast', restIdx: 12, orig: 80, disc: 40, qty: 15, unit: 'plates', allergens: [], ingredients: ['Rice', 'Urad Dal', 'Sesame Oil', 'Ginger Chutney'], desc: 'Crisp roasted plain dosa paired with tangy ginger chutney and hot tiffin sambar.' },
  { foodName: 'Pesarattu', slug: 'pesarattu', category: 'breakfast', restIdx: 12, orig: 90, disc: 45, qty: 12, unit: 'plates', allergens: [], ingredients: ['Whole Green Gram', 'Ginger', 'Green Chilli', 'Onions'], desc: 'Traditional Andhra protein-rich moong dal pesarattu topped with fine onions.' },
  { foodName: 'Upma', slug: 'upma', category: 'breakfast', restIdx: 4, orig: 60, disc: 30, qty: 16, unit: 'plates', allergens: ['Cashews'], ingredients: ['Bombay Rava', 'Ghee', 'Cashews', 'Curry Leaves'], desc: 'Fluffy ghee-roasted rava upma seasoned with cashews, curry leaves, and chutney.' },
  { foodName: 'Pongal', slug: 'pongal', category: 'breakfast', restIdx: 12, orig: 85, disc: 45, qty: 14, unit: 'boxes', allergens: ['Dairy', 'Cashews'], ingredients: ['Rice', 'Moong Dal', 'Ghee', 'Black Pepper', 'Cashews'], desc: 'Warm temple-style Ven Pongal tempered with whole pepper, cumin, and ghee.' },
  { foodName: 'Vada', slug: 'vada', category: 'breakfast', restIdx: 4, orig: 75, disc: 40, qty: 20, unit: 'plates', allergens: [], ingredients: ['Urad Dal', 'Peppercorns', 'Onion', 'Curry Leaves'], desc: '3 crispy medu vadas served with hot vegetable sambar and coconut chutney.' },
  { foodName: 'Veg Meals', slug: 'veg-meals', category: 'meals', restIdx: 2, orig: 170, disc: 85, qty: 16, unit: 'plates', allergens: ['Dairy'], ingredients: ['Steamed Rice', 'Dal', 'Two Veg Curries', 'Sambar', 'Curd'], desc: 'Complete South Indian vegetarian meal platter packed neatly in meal trays.' },
  { foodName: 'Curd Rice', slug: 'curd-rice', category: 'meals', restIdx: 6, orig: 90, disc: 45, qty: 15, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Cooked Rice', 'Fresh Curd', 'Pomegranate', 'Mustard Tempering'], desc: 'Cooling tempered curd rice topped with pomegranate pearls and mango pickle.' },
  { foodName: 'Lemon Rice', slug: 'lemon-rice', category: 'meals', restIdx: 6, orig: 85, disc: 50, qty: 18, unit: 'boxes', allergens: ['Peanuts'], ingredients: ['Rice', 'Fresh Lemon', 'Peanuts', 'Turmeric', 'Curry Leaves'], desc: 'Zesty South Indian chitranna tossed with roasted peanuts and turmeric tempering.' },
  { foodName: 'Sambar Rice', slug: 'sambar-rice', category: 'meals', restIdx: 6, orig: 110, disc: 55, qty: 14, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Rice', 'Toor Dal', 'Drumstick', 'Tamarind', 'Ghee'], desc: 'Comforting hot sambar sadam cooked with vegetables and finished with cow ghee.' },

  // Andhra (7 + extra variations)
  { foodName: 'Andhra Veg Meals', slug: 'andhra-veg-meals', category: 'meals', restIdx: 1, orig: 190, disc: 95, qty: 15, unit: 'plates', allergens: ['Dairy', 'Peanuts'], ingredients: ['Rice', 'Avakai', 'Pappu', 'Fry Curry', 'Sambar', 'Curd'], desc: 'Full traditional Andhra bhojanam with pappu, vepudu curry, rasam, and curd.' },
  { foodName: 'Pulihora', slug: 'pulihora', category: 'meals', restIdx: 1, orig: 95, disc: 45, qty: 20, unit: 'boxes', allergens: ['Peanuts'], ingredients: ['Rice', 'Tamarind Pulp', 'Peanuts', 'Dry Red Chilli', 'Asafoetida'], desc: 'Authentic Vijayawada temple-style tamarind pulihora with crunchy peanuts.' },
  { foodName: 'Gongura Rice', slug: 'gongura-rice', category: 'meals', restIdx: 1, orig: 130, disc: 70, qty: 12, unit: 'boxes', allergens: ['Peanuts'], ingredients: ['Rice', 'Red Sorrel Leaves', 'Garlic', 'Red Chillies', 'Peanuts'], desc: 'Tangy and spicy Andhra gongura pachadi rice tempered with garlic and chillies.' },
  { foodName: 'Tomato Pappu Meals', slug: 'tomato-pappu-meals', category: 'meals', restIdx: 6, orig: 125, disc: 60, qty: 14, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Rice', 'Tomato Dal', 'Ghee', 'Papad', 'Pickle'], desc: 'Homestyle Andhra tomato pappu served with steamed rice, crispy papad, and pickle.' },
  { foodName: 'Pesarattu Upma', slug: 'pesarattu-upma', category: 'breakfast', restIdx: 1, orig: 120, disc: 65, qty: 10, unit: 'plates', allergens: ['Cashews'], ingredients: ['Green Gram Dosa', 'Rava Upma', 'Allam Chutney'], desc: 'Signature Vijayawada crisp pesarattu folded over hot ghee upma with ginger chutney.' },
  { foodName: 'Andhra Chicken Curry', slug: 'andhra-chicken-curry', category: 'meals', restIdx: 13, orig: 240, disc: 130, qty: 10, unit: 'boxes', allergens: [], ingredients: ['Chicken', 'Guntur Chilli', 'Coriander', 'Curry Leaves', 'Onions'], desc: 'Rich homestyle Andhra kodi kura cooked with freshly ground spices (500 ml pack).' },
  { foodName: 'Guntur Chicken Biryani', slug: 'guntur-chicken-biryani', category: 'biryani', restIdx: 11, orig: 280, disc: 155, qty: 14, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Basmati Rice', 'Chicken', 'Guntur Spice Mix', 'Raita'], desc: 'Spicy Guntur-style dum chicken biryani served with cooling onion raita.' },

  // North Indian (7)
  { foodName: 'Paneer Butter Masala', slug: 'paneer-butter-masala', category: 'meals', restIdx: 8, orig: 230, disc: 115, qty: 12, unit: 'boxes', allergens: ['Dairy', 'Cashews'], ingredients: ['Paneer', 'Tomato Puree', 'Butter', 'Cream', 'Kasuri Methi'], desc: 'Velvety tomato-cashew gravy simmered with soft paneer cubes and butter.' },
  { foodName: 'Veg Pulao', slug: 'veg-pulao', category: 'biryani', restIdx: 2, orig: 150, disc: 75, qty: 15, unit: 'boxes', allergens: ['Cashews'], ingredients: ['Basmati Rice', 'Carrots', 'Peas', 'Beans', 'Whole Spices'], desc: 'Fragrant vegetable pulao cooked with whole garam masala and mint.' },
  { foodName: 'Jeera Rice', slug: 'jeera-rice', category: 'meals', restIdx: 8, orig: 130, disc: 60, qty: 14, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Basmati Rice', 'Cumin Seeds', 'Ghee', 'Coriander'], desc: 'Aromatic long-grain jeera rice tempered with roasted cumin and ghee.' },
  { foodName: 'Chapati with Curry', slug: 'chapati-curry', category: 'meals', restIdx: 8, orig: 120, disc: 60, qty: 18, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Whole Wheat Chapati', 'Mixed Veg Kurma', 'Onion Salad'], desc: '4 soft phulka chapatis packed warm with spiced mixed vegetable curry.' },
  { foodName: 'Dal Tadka', slug: 'dal-tadka', category: 'meals', restIdx: 5, orig: 145, disc: 70, qty: 12, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Toor Dal', 'Moong Dal', 'Garlic', 'Ghee', 'Cumin'], desc: 'Smoky dhaba-style yellow dal tadka finished with garlic-chilli ghee tempering.' },
  { foodName: 'Chole Bhature', slug: 'chole-bhature', category: 'meals', restIdx: 11, orig: 160, disc: 85, qty: 11, unit: 'plates', allergens: ['Gluten'], ingredients: ['Chickpeas', 'Refined Flour', 'Amchur', 'Pickled Onions'], desc: '2 fluffy bhaturas served with rich Amritsari chole and tangy pickled onions.' },
  { foodName: 'Veg Fried Rice', slug: 'veg-fried-rice', category: 'meals', restIdx: 5, orig: 150, disc: 80, qty: 14, unit: 'boxes', allergens: ['Soy'], ingredients: ['Rice', 'Cabbage', 'Carrot', 'Beans', 'Soy Sauce'], desc: 'Wok-tossed Indo-Chinese vegetable fried rice with crunchy garden veggies.' },

  // Biryani & Rice (5)
  { foodName: 'Chicken Biryani', slug: 'chicken-biryani', category: 'biryani', restIdx: 3, orig: 260, disc: 135, qty: 16, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Basmati Rice', 'Chicken', 'Saffron', 'Mirchi Ka Salan', 'Raita'], desc: 'Royal aromatic chicken dum biryani served with salan and onion raita.' },
  { foodName: 'Veg Biryani', slug: 'veg-biryani', category: 'biryani', restIdx: 0, orig: 150, disc: 75, qty: 12, unit: 'boxes', allergens: ['Dairy', 'Cashews'], ingredients: ['Basmati Rice', 'Paneer', 'Mixed Veggies', 'Mint', 'Raita'], desc: 'Fragrant saffron-layered vegetable dum biryani packed fresh with raita.' },
  { foodName: 'Egg Biryani', slug: 'egg-biryani', category: 'biryani', restIdx: 3, orig: 190, disc: 105, qty: 13, unit: 'boxes', allergens: ['Eggs', 'Dairy'], ingredients: ['Basmati Rice', 'Boiled Eggs', 'Biryani Spices', 'Raita'], desc: 'Spiced masala eggs layered inside fragrant biryani rice with raita.' },
  { foodName: 'Mushroom Biryani', slug: 'mushroom-biryani', category: 'biryani', restIdx: 0, orig: 200, disc: 110, qty: 10, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Basmati Rice', 'Button Mushrooms', 'Mint', 'Whole Spices'], desc: 'Earthy button mushrooms slow-cooked with basmati rice and fragrant herbs.' },
  { foodName: 'Chicken Fried Rice', slug: 'chicken-fried-rice', category: 'biryani', restIdx: 5, orig: 190, disc: 100, qty: 12, unit: 'boxes', allergens: ['Eggs', 'Soy'], ingredients: ['Rice', 'Chicken Strips', 'Egg', 'Spring Onions', 'Soy Sauce'], desc: 'High-flame street-style chicken fried rice garnished with spring onions.' },

  // Snacks (7)
  { foodName: 'Samosa', slug: 'samosa', category: 'snacks', restIdx: 7, orig: 60, disc: 30, qty: 24, unit: 'packs', allergens: ['Gluten'], ingredients: ['Maida Crust', 'Spiced Potato', 'Green Peas', 'Tamarind Chutney'], desc: 'Pack of 3 crisp Punjabi potato-pea samosas with mint and tamarind dips.' },
  { foodName: 'Punugulu', slug: 'punugulu', category: 'snacks', restIdx: 7, orig: 60, disc: 35, qty: 22, unit: 'plates', allergens: ['Peanuts'], ingredients: ['Fermented Dosa Batter', 'Onions', 'Cumin', 'Tomato Chutney'], desc: 'Vijayawada-style crispy golden punugulu served with fiery tomato-peanut chutney.' },
  { foodName: 'Mirchi Bajji', slug: 'mirchi-bajji', category: 'snacks', restIdx: 11, orig: 70, disc: 35, qty: 20, unit: 'plates', allergens: [], ingredients: ['Bhavnagri Chillies', 'Besan', 'Ajwain', 'Chopped Onion & Lemon'], desc: '4 stuffed Andhra-style mirchi bajjis topped with spiced onions and lemon.' },
  { foodName: 'Onion Pakoda', slug: 'onion-pakoda', category: 'snacks', restIdx: 7, orig: 65, disc: 35, qty: 18, unit: 'packs', allergens: [], ingredients: ['Sliced Onions', 'Gram Flour', 'Rice Flour', 'Curry Leaves'], desc: 'Crunchy evening onion pakoda (250g pack) fried in fresh groundnut oil.' },
  { foodName: 'Veg Puff', slug: 'veg-puff', category: 'snacks', restIdx: 9, orig: 50, disc: 25, qty: 25, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Puff Pastry', 'Spiced Mixed Veggies', 'Butter'], desc: 'Pack of 2 flaky golden bakery vegetable puffs baked earlier today.' },
  { foodName: 'Sandwich', slug: 'sandwich', category: 'snacks', restIdx: 10, orig: 110, disc: 55, qty: 12, unit: 'boxes', allergens: ['Gluten', 'Dairy'], ingredients: ['Multigrain Bread', 'Cucumber', 'Tomato', 'Cheese', 'Mint Chutney'], desc: 'Grilled Bombay-style vegetable cheese sandwich served with tomato ketchup.' },
  { foodName: 'Spring Rolls', slug: 'spring-rolls', category: 'snacks', restIdx: 10, orig: 130, disc: 70, qty: 14, unit: 'plates', allergens: ['Gluten', 'Soy'], ingredients: ['Roll Wrapper', 'Cabbage', 'Carrot', 'Noodles', 'Sweet Chilli Dip'], desc: '4 crispy golden vegetable spring rolls packed with sweet chilli dipping sauce.' },

  // Bakery & Desserts (12 + 3 Surprise Boxes = 52 total!)
  { foodName: 'Chocolate Cake', slug: 'chocolate-cake', category: 'bakery', restIdx: 9, orig: 380, disc: 190, qty: 6, unit: 'boxes', allergens: ['Gluten', 'Dairy', 'Eggs'], ingredients: ['Dark Cocoa', 'Cream', 'Flour', 'Sugar'], desc: 'Half-kg moist Dutch chocolate truffle pastry cake freshly frosted today.' },
  { foodName: 'Black Forest Cake', slug: 'black-forest-cake', category: 'bakery', restIdx: 9, orig: 420, disc: 220, qty: 5, unit: 'boxes', allergens: ['Gluten', 'Dairy', 'Eggs'], ingredients: ['Chocolate Sponge', 'Whipped Cream', 'Cherries', 'Chocolate Shavings'], desc: 'Classic layered Black Forest cake (500g) topped with cherries and chocolate flakes.' },
  { foodName: 'Veg Puffs Family Pack', slug: 'veg-puff', category: 'bakery', restIdx: 9, orig: 100, disc: 50, qty: 15, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Puff Pastry', 'Potato', 'Carrot', 'Garam Masala'], desc: 'Value pack of 4 fresh oven-baked crispy vegetable puffs.' },
  { foodName: 'Cream Buns', slug: 'cream-buns', category: 'bakery', restIdx: 9, orig: 80, disc: 40, qty: 18, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Milk Bread', 'Whipped Vanilla Cream', 'Tutti Frutti'], desc: 'Pack of 2 soft bakery milk buns generously filled with sweet vanilla cream.' },
  { foodName: 'Donuts', slug: 'donuts', category: 'bakery', restIdx: 10, orig: 140, disc: 75, qty: 12, unit: 'boxes', allergens: ['Gluten', 'Dairy', 'Eggs'], ingredients: ['Brioche Dough', 'Dark Chocolate Glaze', 'Sprinkles'], desc: 'Box of 2 chocolate-glazed and sugar-dusted artisan yeast donuts.' },
  { foodName: 'Cookies', slug: 'cookies', category: 'bakery', restIdx: 10, orig: 120, disc: 60, qty: 16, unit: 'packs', allergens: ['Gluten', 'Dairy', 'Nuts'], ingredients: ['Butter', 'Choco Chips', 'Oats', 'Brown Sugar'], desc: 'Crisp oven-baked butter choco-chip cookies (200g bakery box).' },
  { foodName: 'Brownies', slug: 'brownies', category: 'desserts', restIdx: 10, orig: 160, disc: 85, qty: 12, unit: 'boxes', allergens: ['Gluten', 'Dairy', 'Eggs', 'Nuts'], ingredients: ['Dark Chocolate', 'Butter', 'Walnuts', 'Cocoa'], desc: '2 rich fudgy walnut chocolate brownies baked in small batches.' },
  { foodName: 'Gulab Jamun', slug: 'gulab-jamun', category: 'desserts', restIdx: 14, orig: 90, disc: 45, qty: 18, unit: 'boxes', allergens: ['Dairy', 'Gluten', 'Cashews'], ingredients: ['Khoya', 'Sugar Syrup', 'Cardamom', 'Pistachios'], desc: '4 warm soft khoya gulab jamuns soaked in fragrant cardamom-rose syrup.' },
  { foodName: 'Rasmalai', slug: 'rasmalai', category: 'desserts', restIdx: 14, orig: 120, disc: 65, qty: 14, unit: 'boxes', allergens: ['Dairy', 'Nuts'], ingredients: ['Chhena', 'Saffron Milk', 'Cardamom', 'Pistachio Slivers'], desc: '2 chilled saffron-infused rasmalai discs topped with pistachio slivers.' },
  { foodName: 'Coastal Chicken Meal Combo', slug: 'andhra-chicken-curry', category: 'meals', restIdx: 13, orig: 250, disc: 135, qty: 10, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Steamed Rice', 'Andhra Chicken Curry', 'Rasam', 'Curd'], desc: 'Complete coastal non-veg combo meal packed hygienically for evening pickup.' },
  { foodName: 'Family Veg Pulao & Dal Box', slug: 'veg-pulao', category: 'meals', restIdx: 2, orig: 220, disc: 110, qty: 9, unit: 'boxes', allergens: ['Dairy', 'Cashews'], ingredients: ['Veg Pulao', 'Dal Tadka', 'Raita'], desc: 'Generous two-person Veg Pulao and Dal Tadka combo box.' },
  { foodName: 'Evening Tiffin Combo', slug: 'idli', category: 'breakfast', restIdx: 12, orig: 110, disc: 55, qty: 14, unit: 'plates', allergens: ['Peanuts'], ingredients: ['2 Idli', '1 Vada', 'Mini Upma', 'Chutney', 'Sambar'], desc: 'Balanced evening tiffin platter combining idli, crispy vada, and upma.' },

  // 3 Surprise Food Boxes (isMysteryBox: true) -> total 52 discounted listings!
  {
    foodName: 'Andhra Meals Surprise Box',
    slug: 'surprise-box-meals',
    category: 'meals',
    restIdx: 0,
    orig: 240,
    disc: 99,
    qty: 8,
    unit: 'boxes',
    allergens: ['Dairy', 'Peanuts'],
    ingredients: ['Rice', 'Seasonal Curries', 'Dal', 'Sambar'],
    isMysteryBox: true,
    estimatedContents: ['Steamed Rice or Pulao', '2 Vegetarian Curries', 'Dal & Sambar', 'Curd or Sweet'],
    desc: 'Curated vegetarian evening surplus box from Spice Garden Restaurant with fresh meals at 58% off.',
  },
  {
    foodName: 'Tasty Treats Bakery Surprise Box',
    slug: 'surprise-box-bakery',
    category: 'bakery',
    restIdx: 9,
    orig: 220,
    disc: 90,
    qty: 10,
    unit: 'boxes',
    allergens: ['Gluten', 'Dairy', 'Eggs'],
    ingredients: ['Assorted Puffs', 'Cake Slices', 'Cream Buns', 'Cookies'],
    isMysteryBox: true,
    estimatedContents: ['2 Veg Puffs', '1 Pastry Slice', 'Cream Bun or Cookies Pack'],
    desc: 'Assorted freshly baked puffs, pastry slices, and sweet buns packed daily before closing.',
  },
  {
    foodName: 'Royal Kitchen Biryani & Curry Surprise Box',
    slug: 'chicken-biryani',
    category: 'biryani',
    restIdx: 3,
    orig: 300,
    disc: 135,
    qty: 7,
    unit: 'boxes',
    allergens: ['Dairy'],
    ingredients: ['Biryani Rice', 'Gravy Curry', 'Raita'],
    isMysteryBox: true,
    estimatedContents: ['Chef Choice Biryani Portion', 'Accompanying Gravy or Raita', 'Sweet Treat'],
    desc: 'Surplus chef-curated evening biryani & side platter sealed fresh for pickup.',
  },
];

// 16 Free Food Donation Listings (listingType: 'donation', price: 0)
const DONATION_DISH_SPECS = [
  { foodName: '20 Veg Meals', slug: 'veg-meals', category: 'meals', restIdx: 2, qty: 20, unit: 'plates', allergens: ['Dairy'], ingredients: ['Rice', 'Sambar', 'Dal', 'Seasonal Veg Curry'], desc: 'Freshly packed vegetarian lunch meal trays donated for NGO distribution.', recipient: 'Verified NGOs & Orphanages' },
  { foodName: '15 Idli Packs', slug: 'idli', category: 'breakfast', restIdx: 4, qty: 15, unit: 'packs', allergens: ['Peanuts'], ingredients: ['Rice Idli', 'Sambar', 'Chutney'], desc: '15 hygienic breakfast packs (4 idlis each) with sambar and chutney.', recipient: 'Children Homes & Shelters' },
  { foodName: '25 Lemon Rice Packs', slug: 'lemon-rice', category: 'meals', restIdx: 6, qty: 25, unit: 'packs', allergens: ['Peanuts'], ingredients: ['Rice', 'Lemon', 'Turmeric', 'Peanuts'], desc: '25 sealed food-grade containers of warm lemon chitranna.', recipient: 'All Verified NGOs & Shelters' },
  { foodName: '10 Chapati Meal Packs', slug: 'chapati-curry', category: 'meals', restIdx: 8, qty: 10, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Whole Wheat Chapati', 'Veg Curry'], desc: '10 nutritious chapati and mixed veg curry dinner boxes.', recipient: 'Night Shelters & Senior Homes' },
  { foodName: '30 Pulihora Packs', slug: 'pulihora', category: 'meals', restIdx: 1, qty: 30, unit: 'packs', allergens: ['Peanuts'], ingredients: ['Rice', 'Tamarind', 'Peanuts', 'Curry Leaves'], desc: '30 Andhra tamarind pulihora packs prepared cleanly in stainless vessels.', recipient: 'Community Shelters & NGOs' },
  { foodName: '12 Vegetable Pulao Packs', slug: 'veg-pulao', category: 'biryani', restIdx: 0, qty: 12, unit: 'packs', allergens: ['Cashews'], ingredients: ['Basmati Rice', 'Mixed Vegetables', 'Whole Spices'], desc: '12 aromatic vegetable pulao meal packs with raita cups.', recipient: 'Verified Orphanages & NGOs' },
  { foodName: '20 Sambar Rice Packs', slug: 'sambar-rice', category: 'meals', restIdx: 6, qty: 20, unit: 'packs', allergens: ['Dairy'], ingredients: ['Rice', 'Toor Dal', 'Vegetables', 'Tamarind'], desc: '20 hot sambar rice packs ready in insulated bulk containers.', recipient: 'All Verified NGOs & Shelters' },
  { foodName: '15 Fresh Bread Packs', slug: 'fresh-bread-packs', category: 'bakery', restIdx: 9, qty: 15, unit: 'packs', allergens: ['Gluten', 'Dairy'], ingredients: ['Wheat Flour', 'Yeast', 'Milk', 'Salt'], desc: '15 sliced sandwich bread loaves baked today, ideal for morning breakfast.', recipient: 'Children Homes & Shelters' },
  { foodName: '18 Curd Rice Meal Boxes', slug: 'curd-rice', category: 'meals', restIdx: 14, qty: 18, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Rice', 'Fresh Curd', 'Mustard Tempering'], desc: '18 chilled curd rice containers stored below 5°C until collection.', recipient: 'Verified NGOs & Shelters' },
  { foodName: '16 Tomato Pappu Meal Packs', slug: 'tomato-pappu-meals', category: 'meals', restIdx: 1, qty: 16, unit: 'packs', allergens: ['Dairy'], ingredients: ['Rice', 'Tomato Dal', 'Pickle'], desc: '16 homestyle Andhra dal and rice dinner boxes.', recipient: 'Orphanages & Community Kitchens' },
  { foodName: '14 Upma Breakfast Packs', slug: 'upma', category: 'breakfast', restIdx: 12, qty: 14, unit: 'packs', allergens: ['Cashews'], ingredients: ['Rava', 'Vegetables', 'Curry Leaves'], desc: '14 warm vegetable rava upma portions packed in biodegradable boxes.', recipient: 'All Verified NGOs' },
  { foodName: '20 Samosa & Snack Boxes', slug: 'samosa', category: 'snacks', restIdx: 7, qty: 20, unit: 'boxes', allergens: ['Gluten'], ingredients: ['Potato Samosa', 'Onion Pakoda', 'Chutney'], desc: '20 evening snack boxes prepared for community event surplus.', recipient: 'Youth & Children Shelters' },
  { foodName: '15 Gongura Rice Packs', slug: 'gongura-rice', category: 'meals', restIdx: 13, qty: 15, unit: 'packs', allergens: ['Peanuts'], ingredients: ['Rice', 'Gongura', 'Garlic', 'Chillies'], desc: '15 Andhra gongura rice packs ready for verified NGO collection.', recipient: 'Verified NGOs & Shelters' },
  { foodName: '12 Dal Tadka & Jeera Rice Combos', slug: 'dal-tadka', category: 'meals', restIdx: 5, qty: 12, unit: 'boxes', allergens: ['Dairy'], ingredients: ['Toor Dal', 'Jeera Rice', 'Ghee'], desc: '12 comforting dal tadka and jeera rice combo boxes.', recipient: 'Night Shelters' },
  { foodName: '16 Veg Biryani Donation Packs', slug: 'veg-biryani', category: 'biryani', restIdx: 11, qty: 16, unit: 'packs', allergens: ['Dairy', 'Cashews'], ingredients: ['Basmati Rice', 'Vegetables', 'Mint', 'Raita'], desc: '16 veg biryani surplus containers from afternoon catering.', recipient: 'Orphanages & Old Age Homes' },
  { foodName: '14 Pesarattu Breakfast Packs', slug: 'pesarattu', category: 'breakfast', restIdx: 12, qty: 14, unit: 'packs', allergens: [], ingredients: ['Green Gram', 'Ginger', 'Chutney'], desc: '14 high-protein green gram pesarattu tiffin packs.', recipient: 'All Verified NGOs & Shelters' },
];

const CUSTOMER_SPECS = [
  { name: 'Rohan Kulkarni', email: 'demo.customer1@surplusguard.in', phone: '+91-9000010001', loc: VIJAYAWADA_AREAS.labbipet, diet: 'veg', budget: 100, cats: ['meals', 'breakfast', 'biryani'] },
  { name: 'Priya Menon', email: 'demo.customer2@surplusguard.in', phone: '+91-9000010002', loc: VIJAYAWADA_AREAS.benzCircle, diet: 'non_veg', budget: 180, cats: ['biryani', 'meals', 'snacks'] },
  { name: 'Aditya Varma', email: 'demo.customer3@surplusguard.in', phone: '+91-9000010003', loc: VIJAYAWADA_AREAS.patamata, diet: 'all', budget: 150, cats: ['bakery', 'snacks', 'desserts'] },
  { name: 'Kavya Nalluri', email: 'demo.customer4@surplusguard.in', phone: '+91-9000010004', loc: VIJAYAWADA_AREAS.governorpet, diet: 'veg', budget: 90, cats: ['breakfast', 'meals'] },
  { name: 'Siddharth Rao', email: 'demo.customer5@surplusguard.in', phone: '+91-9000010005', loc: VIJAYAWADA_AREAS.kanuru, diet: 'non_veg', budget: 200, cats: ['biryani', 'meals'] },
  { name: 'Meghana Reddy', email: 'demo.customer6@surplusguard.in', phone: '+91-9000010006', loc: VIJAYAWADA_AREAS.moghalrajpuram, diet: 'veg', budget: 120, cats: ['meals', 'desserts', 'bakery'] },
  { name: 'Arjun Prasad', email: 'demo.customer7@surplusguard.in', phone: '+91-9000010007', loc: VIJAYAWADA_AREAS.poranki, diet: 'all', budget: 160, cats: ['biryani', 'snacks'] },
  { name: 'Swathi Chowdary', email: 'demo.customer8@surplusguard.in', phone: '+91-9000010008', loc: VIJAYAWADA_AREAS.bhavanipuram, diet: 'veg', budget: 110, cats: ['meals', 'breakfast', 'snacks'] },
  { name: 'Nikhil Sharma', email: 'demo.customer9@surplusguard.in', phone: '+91-9000010009', loc: VIJAYAWADA_AREAS.autoNagar, diet: 'non_veg', budget: 175, cats: ['biryani', 'snacks'] },
  { name: 'Deepika Vemuri', email: 'demo.customer10@surplusguard.in', phone: '+91-9000010010', loc: VIJAYAWADA_AREAS.suryaraopet, diet: 'all', budget: 130, cats: ['bakery', 'desserts', 'meals'] },
];

const NGO_SPECS = [
  {
    name: "Hope Children's Home",
    email: 'hope@surplusguard.in',
    phone: '+91-9000030001',
    loc: VIJAYAWADA_AREAS.suryaraopet,
    address: 'Suryaraopet West, Vijayawada, AP',
    description:
      'Residential care and nutritious daily dining support for 120+ orphaned and vulnerable children in Vijayawada.',
    orgType: 'orphanage',
    reg: 'AP-ORP-DEMO-2020-01',
    contact: 'Ramesh Babu',
    color: '#16865A',
    verified: true,
  },
  {
    name: 'Akshaya Foundation',
    email: 'akshaya@surplusguard.in',
    phone: '+91-9000030002',
    loc: VIJAYAWADA_AREAS.guntur,
    address: '3rd Line Brodipet, Guntur, AP',
    description:
      'Daily hunger-relief organization redistributing hygienic surplus meals to low-income families across Guntur.',
    orgType: 'ngo',
    reg: 'AP-NGO-DEMO-2021-02',
    contact: 'Latha Kumari',
    color: '#123B2A',
    verified: true,
  },
  {
    name: 'Care & Share Trust',
    email: 'careshare@surplusguard.in',
    phone: '+91-9000030003',
    loc: VIJAYAWADA_AREAS.benzCircle,
    address: 'Lane 3, Benz Circle, Vijayawada, AP',
    description:
      'Non-profit charitable trust coordinating surplus food rescue vans for senior shelters and street outreach.',
    orgType: 'charity',
    reg: 'AP-CHR-DEMO-2022-03',
    contact: 'Joseph Kiran',
    color: '#15803D',
    verified: true,
  },
  {
    name: 'Food For Everyone',
    email: 'foodforeveryone@surplusguard.in',
    phone: '+91-9000030004',
    loc: VIJAYAWADA_AREAS.mangalagiri,
    address: 'Main Bazaar Road, Mangalagiri, AP',
    description:
      'Community kitchen collecting fresh hotel and catering surplus to serve daily-wage earners in Mangalagiri.',
    orgType: 'community_kitchen',
    reg: 'AP-KIT-DEMO-2023-04',
    contact: 'Madhavi Devi',
    color: '#0F766E',
    verified: true,
  },
  {
    name: 'Annapurna Seva Trust',
    email: 'annapurna@surplusguard.in',
    phone: '+91-9000030005',
    loc: VIJAYAWADA_AREAS.tenali,
    address: 'Temple Street, Morrispet, Tenali, AP',
    description:
      'Volunteer-led seva trust delivering wholesome hot meals to elderly homes and hospitals in Tenali.',
    orgType: 'ngo',
    reg: 'AP-TRU-DEMO-2019-05',
    contact: 'Saraswati Amma',
    color: '#B45309',
    verified: true,
  },
  {
    name: 'Navajeevan Care Shelter',
    email: 'pending.ngo@surplusguard.in',
    phone: '+91-9000030006',
    loc: VIJAYAWADA_AREAS.autoNagar,
    address: 'Block C, Auto Nagar, Vijayawada, AP',
    description: 'Night shelter undergoing administrative document verification.',
    orgType: 'shelter',
    reg: 'AP-SHL-DEMO-2026-06',
    contact: 'Prakash Varma',
    color: '#475569',
    verified: false,
  },
];

const REVIEW_POOL = [
  { rating: 5, comment: 'Food quality was good and the price was very affordable.' },
  { rating: 4, comment: 'Easy pickup process. Helped me save money on dinner.' },
  { rating: 5, comment: 'The restaurant packed the food properly and kept it warm.' },
  { rating: 4, comment: 'Good portion size and tasty curries. Pickup code verified in seconds.' },
  { rating: 3, comment: 'Decent taste for the discounted price, slight wait at the counter.' },
  { rating: 5, comment: 'Fresh biryani with raita and salan, unbeatable surplus deal!' },
  { rating: 4, comment: 'Very clean packaging and polite staff during evening pickup.' },
  { rating: 2, comment: 'Food was lukewarm by collection time, though quantity was generous.' },
  { rating: 5, comment: 'Loved the bakery puffs and pastries — super fresh and zero waste!' },
  { rating: 4, comment: 'Authentic Andhra spice levels and timely ready-for-pickup alert.' },
  { rating: 3, comment: 'Good value overall, would appreciate slightly clearer counter signage.' },
  { rating: 5, comment: 'Saved almost half the original bill on family dinner meals.' },
  { rating: 4, comment: 'Surprise box had generous curries and rice, clearly labeled allergens.' },
];

export const seedDemoData = async ({ refresh = false } = {}) => {
  if (process.env.DEMO_DATA_ONLY === 'false') {
    throw new Error('DEMO_DATA_ONLY=false blocks running demo seeder.');
  }
  if (process.env.NODE_ENV === 'production' && process.env.ALLOW_DEMO_SEED_IN_PROD !== 'true') {
    throw new Error('Refusing demo seeding in production without ALLOW_DEMO_SEED_IN_PROD=true.');
  }

  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }

  // Always preserve / ensure the dedicated Admin account cleanly
  const adminBootstrap = await bootstrapAdmin();
  const adminUser =
    (await User.findOne({ email: adminBootstrap.email, role: 'admin' })) ||
    (await User.findOne({ role: 'admin' }));

  const existingDemoRestaurants = await Restaurant.countDocuments({ isDemo: true });
  const existingDemoNgos = await User.countDocuments({ role: 'ngo', isDemo: true });
  const existingDemoListings = await FoodListing.countDocuments({ isDemo: true });

  if (existingDemoRestaurants >= 8 && existingDemoNgos >= 5 && existingDemoListings > 0 && !refresh) {
    console.log(
      `Demo data already present (${existingDemoRestaurants} demo restaurants, ${existingDemoNgos} demo NGOs, ${existingDemoListings} demo listings). Skipping duplicate creation.`
    );
    return { skipped: true, adminBootstrap };
  }

  if (refresh) {
    console.log('Refreshing existing demo records (only non-admin isDemo: true)...');
    await cleanDemoData();
  }

  // Re-fetch or create demo restaurants idempotently (tagged demo_verified for Demo Mode transparency)
  const restaurantOwners = [];
  const restaurants = [];

  for (let i = 0; i < RESTAURANT_SPECS.length; i += 1) {
    const spec = RESTAURANT_SPECS[i];
    const isEnabledDemo = spec.verificationStatus !== 'pending';
    const ownerEmail = `demo.rest${i + 1}@surplusguard.in`;
    const existingOwner = await User.findOne({ email: ownerEmail });
    if (existingOwner) {
      restaurantOwners.push(existingOwner);
      const existingRest = await Restaurant.findOne({ userId: existingOwner._id });
      if (existingRest) {
        restaurants.push(existingRest);
        continue;
      }
    }

    const ownerUser =
      existingOwner ||
      (await User.create({
        name: spec.owner,
        email: ownerEmail,
        phone: spec.phone,
        password: DEMO_PASSWORD(),
        role: 'restaurant',
        address: spec.address,
        location: { type: 'Point', coordinates: spec.loc.coords },
        profileImage: ensureRestaurantEmblem(spec.name, spec.color),
        isVerified: isEnabledDemo,
        verificationStatus: isEnabledDemo ? 'demo_verified' : 'pending',
        isDemo: true,
      }));
    if (!existingOwner) restaurantOwners.push(ownerUser);

    const restaurantDoc = await Restaurant.create({
      userId: ownerUser._id,
      restaurantName: spec.name,
      description: spec.desc,
      restaurantType: spec.type,
      ownerName: spec.owner,
      address: spec.address,
      location: { type: 'Point', coordinates: spec.loc.coords },
      phone: spec.phone,
      openingHours: spec.hours,
      foodSafetyLicenseNumber: spec.license,
      verificationStatus: isEnabledDemo ? 'demo_verified' : 'pending',
      verificationNotes: isEnabledDemo
        ? 'Seeded prototype demo restaurant (Demo Mode enabled).'
        : 'Awaiting administrator verification.',
      profileImage: ensureRestaurantEmblem(spec.name, spec.color),
      documents: [`${spec.license}.pdf`],
      rating: 0,
      totalReviews: 0,
      isDemo: true,
    });
    restaurants.push(restaurantDoc);
  }

  const verifiedRestaurants = restaurants.filter((r) =>
    ['verified', 'demo_verified'].includes(r.verificationStatus)
  );

  // 3. Create 10 Demo Customers + Food Preferences (idempotent by email)
  const customers = [];
  for (const spec of CUSTOMER_SPECS) {
    const existingCust = await User.findOne({ email: spec.email });
    const cust =
      existingCust ||
      (await User.create({
        name: spec.name,
        email: spec.email,
        phone: spec.phone,
        password: DEMO_PASSWORD(),
        role: 'customer',
        address: spec.loc.area,
        location: { type: 'Point', coordinates: spec.loc.coords },
        isVerified: true,
        verificationStatus: 'verified',
        isDemo: true,
      }));
    customers.push(cust);

    if (!existingCust) {
      await UserFoodPreference.create({
        userId: cust._id,
        dietaryPreference: spec.diet,
        maxBudget: spec.budget,
        preferredCategories: spec.cats,
        maxDistanceKm: 15,
        preferredLanguage: 'en',
        isDemo: true,
      });
    }
  }

  // 4. Create 6 Realistic NGO Accounts (5 active demo_verified across Vijayawada/Guntur/Mangalagiri/Tenali + 1 pending)
  const ngos = [];
  for (const spec of NGO_SPECS) {
    const existingNgo = await User.findOne({ email: spec.email });
    const ngo =
      existingNgo ||
      (await User.create({
        name: spec.name,
        email: spec.email,
        phone: spec.phone,
        password: DEMO_PASSWORD(),
        role: 'ngo',
        address: spec.address,
        location: { type: 'Point', coordinates: spec.loc.coords },
        profileImage: ensureRestaurantEmblem(spec.name, spec.color || '#16865A'),
        isVerified: spec.verified,
        verificationStatus: spec.verified ? 'demo_verified' : 'pending',
        ngoDetails: {
          organizationName: spec.name,
          organizationType: spec.orgType,
          registrationNumber: spec.reg,
          contactPerson: spec.contact,
          description: spec.description,
          documents: [`${spec.reg}.pdf`],
        },
        isDemo: true,
      }));
    ngos.push(ngo);
  }
  const verifiedNgos = ngos.filter((n) => ['verified', 'demo_verified'].includes(n.verificationStatus));

  // 5. Pickup Slots for verified restaurants (2 slots per verified restaurant = 30 slots)
  const pickupSlotsByRest = new Map();
  for (const rest of verifiedRestaurants) {
    const slot1 = await PickupSlot.create({
      restaurantId: rest._id,
      slotLabel: 'Evening Batch 1 (06:00 PM - 08:00 PM)',
      startTime: hoursFromNow(1),
      endTime: hoursFromNow(72),
      maxCapacity: 20,
      bookedCount: 2,
      isActive: true,
      isDemo: true,
    });
    const slot2 = await PickupSlot.create({
      restaurantId: rest._id,
      slotLabel: 'Late Evening Batch (08:00 PM - 10:30 PM)',
      startTime: hoursFromNow(4),
      endTime: hoursFromNow(96),
      maxCapacity: 25,
      bookedCount: 1,
      isActive: true,
      isDemo: true,
    });
    pickupSlotsByRest.set(rest._id.toString(), [slot1, slot2]);
  }

  // 6. Create 52 Discounted Food Listings + 16 Donation Listings (68 listings)
  const safetyDecl = {
    declaredByRestaurant: true,
    declarationText:
      'Prepared fresh today under hygienic kitchen standards and held at safe serving temperatures.',
    declaredAt: new Date(),
  };

  const discountedListings = [];
  for (let i = 0; i < DISCOUNTED_DISH_SPECS.length; i += 1) {
    const item = DISCOUNTED_DISH_SPECS[i];
    const rest = verifiedRestaurants[item.restIdx % verifiedRestaurants.length];
    const schedule = buildDemoFoodSchedule({
      foodName: item.foodName,
      category: item.category,
      index: i,
      isExpiredSample: false,
    });
    const listing = await FoodListing.create({
      restaurantId: rest._id,
      foodName: item.foodName,
      description: item.desc,
      foodImage: `/demo-food/${item.slug}.jpg`,
      category: item.category,
      listingType: 'discounted',
      originalPrice: item.orig,
      discountedPrice: item.disc,
      quantityAvailable: item.qty,
      quantityReserved: 0,
      quantityCompleted: 0,
      quantityUnit: item.unit,
      ...schedule,
      storageInstructions:
        item.category === 'bakery' || item.category === 'snacks'
          ? 'Store in a cool dry container and consume within pickup window.'
          : 'Keep warm above 60°C or refrigerate below 5°C immediately after pickup.',
      ingredients: item.ingredients,
      allergens: item.allergens,
      foodSafetyDeclaration: { ...safetyDecl, declaredAt: schedule.listedAt },
      isMysteryBox: Boolean(item.isMysteryBox),
      estimatedContents: item.estimatedContents || [],
      location: rest.location,
      status: 'available',
      isDemo: true,
    });
    discountedListings.push(listing);
  }

  // Add 2 clearly marked expired demo listings so UI Expired badges & purchase blocks are demonstrable
  for (let eIdx = 0; eIdx < 2; eIdx += 1) {
    const spec = DISCOUNTED_DISH_SPECS[eIdx];
    const rest = verifiedRestaurants[(eIdx + 2) % verifiedRestaurants.length];
    const expiredSchedule = buildDemoFoodSchedule({
      foodName: spec.foodName,
      category: spec.category,
      index: 100 + eIdx,
      isExpiredSample: true,
    });
    await FoodListing.create({
      restaurantId: rest._id,
      foodName: `${spec.foodName} (Earlier Batch)`,
      description: spec.desc,
      foodImage: `/demo-food/${spec.slug}.jpg`,
      category: spec.category,
      listingType: 'discounted',
      originalPrice: spec.orig,
      discountedPrice: spec.disc,
      quantityAvailable: 4,
      quantityReserved: 0,
      quantityCompleted: 0,
      quantityUnit: spec.unit,
      ...expiredSchedule,
      storageInstructions: 'Pickup window ended for this earlier batch.',
      ingredients: spec.ingredients,
      allergens: spec.allergens,
      foodSafetyDeclaration: { ...safetyDecl, declaredAt: expiredSchedule.listedAt },
      location: rest.location,
      status: 'expired',
      isDemo: true,
    });
  }

  const donationListings = [];
  for (let i = 0; i < DONATION_DISH_SPECS.length; i += 1) {
    const item = DONATION_DISH_SPECS[i];
    const rest = verifiedRestaurants[item.restIdx % verifiedRestaurants.length];
    const schedule = buildDemoFoodSchedule({
      foodName: item.foodName,
      category: item.category,
      index: 40 + i,
      isExpiredSample: false,
    });
    const listing = await FoodListing.create({
      restaurantId: rest._id,
      foodName: item.foodName,
      description: item.desc,
      foodImage: `/demo-food/${item.slug}.jpg`,
      category: item.category,
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: item.qty,
      quantityReserved: 0,
      quantityCompleted: 0,
      quantityUnit: item.unit,
      ...schedule,
      storageInstructions: 'Transport in covered food-grade containers and inspect before serving.',
      ingredients: item.ingredients,
      allergens: item.allergens,
      foodSafetyDeclaration: { ...safetyDecl, declaredAt: schedule.listedAt },
      intendedRecipientType: item.recipient,
      pickupDeliveryOption: i % 3 === 0 ? 'flexible' : 'ngo_pickup',
      location: rest.location,
      status: 'available',
      isDemo: true,
    });
    donationListings.push(listing);
  }

  // 7. Create 32 Customer Orders (26 completed + 6 active/cancelled) + Payments + 26 Reviews
  const orderPlan = [
    { idx: 0, listIdx: 26, status: 'completed' }, // Spice Garden Restaurant
    { idx: 1, listIdx: 28, status: 'completed' }, // Spice Garden Restaurant
    { idx: 2, listIdx: 49, status: 'completed' }, // Spice Garden Restaurant
    ...Array.from({ length: 23 }, (_, k) => ({
      idx: k + 3,
      listIdx: ((k + 3) * 3) % discountedListings.length,
      status: 'completed',
    })),
    { idx: 26, listIdx: 26, status: 'ready_for_pickup' },
    { idx: 27, listIdx: 11, status: 'ready_for_pickup' },
    { idx: 28, listIdx: 18, status: 'confirmed' },
    { idx: 29, listIdx: 25, status: 'confirmed' },
    { idx: 30, listIdx: 28, status: 'pending' },
    { idx: 31, listIdx: 30, status: 'cancelled' },
  ];

  const orders = [];
  const reviews = [];
  const restRatingAcc = new Map();

  for (const plan of orderPlan) {
    const listing = discountedListings[plan.listIdx % discountedListings.length];
    const customer = customers[plan.idx % customers.length];
    const qty = (plan.idx % 3) + 1;
    const subtotal = listing.discountedPrice * qty;
    const restSlots = pickupSlotsByRest.get(listing.restaurantId.toString()) || [];
    const slot = restSlots[0];
    const pickupCode = generatePickupCode();

    let paymentStatus = 'pending';
    let completedAt;
    let cancellationReason;

    if (plan.status === 'completed') {
      paymentStatus = 'paid';
      completedAt = hoursAgo(1 + (plan.idx % 6));
      listing.quantityCompleted += qty;
    } else if (['ready_for_pickup', 'confirmed', 'pending'].includes(plan.status)) {
      paymentStatus = plan.status === 'pending' ? 'pending' : 'paid';
      listing.quantityReserved += qty;
    } else if (plan.status === 'cancelled') {
      paymentStatus = 'refunded';
      cancellationReason = 'Customer could not make the evening pickup slot.';
    }

    // Keep available >= qty without ever dropping below 1 for active showcase listings
    if (plan.status !== 'cancelled') {
      listing.quantityAvailable = Math.max(2, listing.quantityAvailable - qty);
    }
    listing.syncStatus();
    await listing.save();

    const requestedAt = hoursAgo(2 + (plan.idx % 8));
    const order = await Order.create({
      orderId: generateBusinessId('ORD'),
      customerId: customer._id,
      restaurantId: listing.restaurantId,
      items: [
        {
          foodListingId: listing._id,
          foodNameSnapshot: listing.foodName,
          quantity: qty,
          unitPrice: listing.discountedPrice,
          originalUnitPrice: listing.originalPrice,
          subtotal,
        },
      ],
      totalAmount: subtotal,
      pickupTime: hoursFromNow(2),
      pickupSlotId: slot?._id,
      pickupCode,
      paymentStatus,
      orderStatus: plan.status,
      cancellationReason,
      orderedAt: requestedAt,
      requestedAt,
      scheduledAt: hoursFromNow(2),
      approvedAt: ['confirmed', 'ready_for_pickup', 'completed'].includes(plan.status)
        ? new Date(requestedAt.getTime() + 12 * 60000)
        : undefined,
      pickedUpAt: plan.status === 'completed' ? completedAt : undefined,
      completedAt,
      cancelledAt: plan.status === 'cancelled' ? hoursAgo(1) : undefined,
      createdAt: requestedAt,
      isDemo: true,
    });
    orders.push(order);

    await ActivityHistory.create({
      entityType: 'order',
      entityId: order._id,
      actorId: customer._id,
      actorRole: 'customer',
      action: `order.${plan.status}`,
      description: `Demo order ${order.orderId} (${listing.foodName} x${qty})`,
      newStatus: plan.status,
      isDemo: true,
    });

    await Payment.create({
      orderId: order._id,
      customerId: customer._id,
      restaurantId: listing.restaurantId,
      amount: subtotal,
      currency: 'INR',
      paymentMethod: 'pay_at_pickup',
      collectionReference:
        paymentStatus === 'paid' || paymentStatus === 'refunded'
          ? `PICKUP-DEMO-${10000 + plan.idx}`
          : undefined,
      paymentStatus:
        paymentStatus === 'paid' ? 'paid' : paymentStatus === 'refunded' ? 'refunded' : 'pending',
      isDemo: true,
    });

    if (plan.status === 'completed') {
      const revSample = REVIEW_POOL[reviews.length % REVIEW_POOL.length];
      const review = await Review.create({
        customerId: customer._id,
        restaurantId: listing.restaurantId,
        orderId: order._id,
        rating: revSample.rating,
        comment: revSample.comment,
        isDemo: true,
      });
      reviews.push(review);

      const rid = listing.restaurantId.toString();
      const prev = restRatingAcc.get(rid) || { sum: 0, count: 0 };
      prev.sum += revSample.rating;
      prev.count += 1;
      restRatingAcc.set(rid, prev);
    }
  }

  // Recompute real average ratings on restaurants from created Review documents
  for (const rest of verifiedRestaurants) {
    const stats = restRatingAcc.get(rest._id.toString());
    if (stats && stats.count > 0) {
      rest.rating = Number((stats.sum / stats.count).toFixed(2));
      rest.totalReviews = stats.count;
      await rest.save();
    }
  }

  // 8. Create 18 NGO Donation Requests (with consistent split-allocation quantities)
  const donationPlan = [
    // Split allocation on donationListings[0] (20 Veg Meals) & donationListings[4] (30 Pulihora Packs)
    { listIdx: 0, ngoIdx: 0, qty: 6, ben: 18, status: 'completed' },
    { listIdx: 0, ngoIdx: 1, qty: 6, ben: 18, status: 'ready_for_pickup' },
    { listIdx: 4, ngoIdx: 2, qty: 10, ben: 30, status: 'completed' },
    { listIdx: 4, ngoIdx: 3, qty: 8, ben: 24, status: 'accepted' },
    { listIdx: 1, ngoIdx: 1, qty: 5, ben: 20, status: 'completed' },
    { listIdx: 2, ngoIdx: 0, qty: 8, ben: 24, status: 'completed' },
    { listIdx: 3, ngoIdx: 2, qty: 4, ben: 12, status: 'completed' },
    { listIdx: 5, ngoIdx: 4, qty: 5, ben: 15, status: 'completed' },
    { listIdx: 6, ngoIdx: 3, qty: 8, ben: 25, status: 'completed' },
    { listIdx: 7, ngoIdx: 1, qty: 6, ben: 30, status: 'completed' },
    { listIdx: 8, ngoIdx: 4, qty: 6, ben: 18, status: 'handed_over' },
    { listIdx: 9, ngoIdx: 0, qty: 5, ben: 15, status: 'ready_for_pickup' },
    { listIdx: 10, ngoIdx: 2, qty: 4, ben: 12, status: 'accepted' },
    { listIdx: 11, ngoIdx: 3, qty: 6, ben: 18, status: 'accepted' },
    { listIdx: 12, ngoIdx: 4, qty: 5, ben: 15, status: 'pending' },
    { listIdx: 13, ngoIdx: 0, qty: 4, ben: 12, status: 'pending' },
    { listIdx: 14, ngoIdx: 1, qty: 5, ben: 15, status: 'rejected' },
    { listIdx: 15, ngoIdx: 2, qty: 4, ben: 12, status: 'cancelled' },
  ];

  const donationRequests = [];
  for (let i = 0; i < donationPlan.length; i += 1) {
    const plan = donationPlan[i];
    const listing = donationListings[plan.listIdx];
    const ngo = verifiedNgos[plan.ngoIdx % verifiedNgos.length];
    const qty = Math.min(plan.qty, Math.max(1, listing.quantityAvailable - 1));
    const trackingMap = {
      completed: 'collected',
      handed_over: 'arrived',
      ready_for_pickup: i % 2 === 0 ? 'en_route' : 'ready',
      accepted: 'awaiting_ready',
      pending: 'awaiting_ready',
      rejected: 'awaiting_ready',
      cancelled: 'awaiting_ready',
    };

    if (plan.status === 'completed') {
      listing.quantityAvailable -= qty;
      listing.quantityCompleted += qty;
    } else if (['accepted', 'ready_for_pickup', 'handed_over'].includes(plan.status)) {
      listing.quantityAvailable -= qty;
      listing.quantityReserved += qty;
    }
    listing.syncStatus();
    await listing.save();

    const reqDoc = await DonationRequest.create({
      donationId: generateBusinessId('DON'),
      foodListingId: listing._id,
      restaurantId: listing.restaurantId,
      ngoId: ngo._id,
      requestedQuantity: qty,
      numberOfBeneficiaries: plan.ben,
      pickupPreference: 'ngo_pickup',
      requestedPickupTime: hoursFromNow(2.5),
      trackingStatus: trackingMap[plan.status],
      trackingEvents: [
        { status: plan.status, note: `Demo donation request status: ${plan.status}`, timestamp: new Date() },
      ],
      contactPerson: ngo.ngoDetails?.contactPerson || ngo.name,
      contactPhone: ngo.phone,
      specialInstructions: 'Bringing insulated food containers for safe transport.',
      pickupCode: generatePickupCode(),
      status: plan.status,
      rejectionReason: plan.status === 'rejected' ? 'Collection window overlapped with another NGO pickup.' : undefined,
      cancellationReason: plan.status === 'cancelled' ? 'NGO volunteer transport delayed.' : undefined,
      completedAt: plan.status === 'completed' ? hoursAgo(1 + (i % 4)) : undefined,
      isDemo: true,
    });
    donationRequests.push(reqDoc);
  }

  // 9. Community Group Orders (2 sample group orders)
  await GroupOrder.create([
    {
      groupCode: 'GRP-VJA-DEMO1',
      creatorId: customers[0]._id,
      restaurantId: discountedListings[26].restaurantId,
      foodListingId: discountedListings[26]._id,
      foodNameSnapshot: discountedListings[26].foodName,
      unitPrice: discountedListings[26].discountedPrice,
      members: [
        {
          userId: customers[0]._id,
          name: customers[0].name,
          quantity: 2,
          subtotal: discountedListings[26].discountedPrice * 2,
          paymentStatus: 'paid',
        },
        {
          userId: customers[2]._id,
          name: customers[2].name,
          quantity: 1,
          subtotal: discountedListings[26].discountedPrice,
          paymentStatus: 'pending',
        },
      ],
      totalQuantity: 3,
      totalAmount: discountedListings[26].discountedPrice * 3,
      pickupTime: hoursFromNow(3),
      pickupCode: generatePickupCode(),
      status: 'open',
      isDemo: true,
    },
  ]);

  // 10. Notifications across roles
  await Notification.create([
    {
      userId: customers[0]._id,
      title: 'Order Ready for Pickup',
      message: `Your order at Spice Garden Restaurant is ready! Show pickup code ${orders[26]?.pickupCode || '482910'}.`,
      type: 'order_ready',
      relatedId: orders[26]?._id,
      relatedModel: 'Order',
      isDemo: true,
    },
    {
      userId: customers[0]._id,
      title: 'Order Accepted',
      message: 'Your Veg Biryani order has been confirmed by Spice Garden Restaurant.',
      type: 'order_accepted',
      relatedId: orders[0]?._id,
      relatedModel: 'Order',
      isRead: true,
      isDemo: true,
    },
    {
      userId: customers[1]._id,
      title: 'New Surplus Meals Near Benz Circle',
      message: 'Royal Biryani House just listed Chicken Biryani at 48% off!',
      type: 'system',
      isDemo: true,
    },
    {
      userId: restaurantOwners[0]._id,
      title: 'New Customer Order Received',
      message: `Order ${orders[30]?.orderId} has been placed and awaits confirmation.`,
      type: 'order_new',
      relatedId: orders[30]?._id,
      relatedModel: 'Order',
      isDemo: true,
    },
    {
      userId: restaurantOwners[0]._id,
      title: 'Listing Deadline Approaching',
      message: 'Reminder: Pickup window for Veg Biryani ends within the next few hours.',
      type: 'listing_nearing_deadline',
      relatedId: discountedListings[26]?._id,
      relatedModel: 'FoodListing',
      isDemo: true,
    },
    {
      userId: restaurantOwners[1]._id,
      title: 'New NGO Donation Request',
      message: 'Annapurna Seva Trust requested 10 Pulihora Packs for 30 beneficiaries.',
      type: 'donation_new',
      relatedId: donationRequests[2]?._id,
      relatedModel: 'DonationRequest',
      isDemo: true,
    },
    {
      userId: verifiedNgos[0]._id,
      title: 'Donation Ready for Collection',
      message: 'Tomato Pappu Meal Packs from Andhra Ruchulu are ready for pickup.',
      type: 'donation_ready',
      relatedId: donationRequests[11]?._id,
      relatedModel: 'DonationRequest',
      isDemo: true,
    },
    {
      userId: verifiedNgos[2]._id,
      title: 'Donation Request Accepted',
      message: 'Andhra Ruchulu accepted your request for Pulihora Packs.',
      type: 'donation_accepted',
      relatedId: donationRequests[2]?._id,
      relatedModel: 'DonationRequest',
      isRead: true,
      isDemo: true,
    },
    {
      userId: verifiedNgos[1]._id,
      title: 'Pickup Reminder',
      message: 'Please collect reserved Veg Meals packs before pickup deadline.',
      type: 'donation_ready',
      relatedId: donationRequests[1]?._id,
      relatedModel: 'DonationRequest',
      isDemo: true,
    },
  ]);

  // 11. Sample Complaints (3 records for Admin Moderation view)
  await Complaint.create([
    {
      reportedBy: customers[3]._id,
      relatedOrderId: orders[7]._id,
      category: 'pickup_issue',
      description: 'Pickup counter had a short 15-minute delay during peak evening hours.',
      status: 'resolved',
      adminResponse: 'Restaurant reminded to keep surplus orders segregated at dedicated counter.',
      resolvedBy: adminUser._id,
      resolvedAt: hoursAgo(2),
      isDemo: true,
    },
    {
      reportedBy: customers[4]._id,
      relatedOrderId: orders[10]._id,
      category: 'incorrect_quantity',
      description: 'Side chutney container was missing from one tiffin box.',
      status: 'under_review',
      adminResponse: 'Reviewing packaging checklist with kitchen partner.',
      isDemo: true,
    },
    {
      reportedBy: customers[5]._id,
      relatedListingId: discountedListings[5]._id,
      category: 'food_quality',
      description: 'Requesting packaging seal check on late-evening snack packs.',
      status: 'open',
      isDemo: true,
    },
  ]);

  // 12. Sample SurplusGuard AI Demo Conversations (explicitly no fake RAG citations)
  const demoChats = [
    {
      userId: customers[0]._id,
      role: 'customer',
      title: 'Budget Vegetarian Meals',
      q: 'Can I find vegetarian food below ₹100?',
      a: 'I can help you find available vegetarian meals within your budget. Check the Explore Food page with the price filter under ₹100 — dishes like Veg Biryani (₹75), Veg Meals (₹85), Idli (₹35), and Pulihora (₹45) are currently available.',
    },
    {
      userId: restaurantOwners[0]._id,
      role: 'restaurant',
      title: 'How to Donate Surplus Food',
      q: 'How do I list extra food for donation?',
      a: 'Open your Restaurant Dashboard, select Add Food Listing, choose Free Food Donation, enter the available quantity, allergens, storage instructions, and pickup deadline, then publish after verifying the food safety declaration.',
    },
    {
      userId: verifiedNgos[0]._id,
      role: 'ngo',
      title: 'Requesting Free Food Donations',
      q: 'How can I request free food?',
      a: 'Open Find Free Food from your NGO Dashboard, select a suitable verified donation listing, enter the quantity needed and number of beneficiaries, and submit your request for restaurant approval.',
    },
  ];

  for (const chat of demoChats) {
    const conv = await Conversation.create({
      userId: chat.userId,
      roleContext: chat.role,
      mode: 'assistant',
      title: chat.title,
      language: 'en',
      isDemo: true,
    });
    await ChatMessage.create([
      {
        conversationId: conv._id,
        userId: chat.userId,
        sender: 'user',
        content: chat.q,
        language: 'en',
        citations: [],
        groundedInKnowledgeBase: false,
        isDemo: true,
      },
      {
        conversationId: conv._id,
        userId: chat.userId,
        sender: 'assistant',
        content: chat.a,
        language: 'en',
        citations: [],
        groundedInKnowledgeBase: false,
        isDemo: true,
      },
    ]);
  }

  const summary = {
    admin: 1,
    restaurants: restaurants.length,
    verifiedRestaurants: verifiedRestaurants.length,
    customers: customers.length,
    ngos: ngos.length,
    verifiedNgos: verifiedNgos.length,
    discountedListings: discountedListings.length,
    donationListings: donationListings.length,
    totalListings: discountedListings.length + donationListings.length,
    orders: orders.length,
    donationRequests: donationRequests.length,
    reviews: reviews.length,
    aiDemoConversations: demoChats.length,
  };

  console.log('SurplusGuard realistic demo dataset seeded successfully:');
  console.table(summary);
  console.log('\nDemo login emails configured cleanly (use passwords from .env ADMIN_PASSWORD / DEMO_SEED_PASSWORD):');
  console.log(`  Admin:      ${adminUser?.email || 'admin@surplusguard.ai'} (status: ${adminBootstrap.status})`);
  console.log('  Restaurant: demo.rest1@surplusguard.in  (Spice Garden Restaurant)');
  console.log('  Customer:   demo.customer1@surplusguard.in (Rohan Kulkarni)');
  console.log("  NGOs:       hope@surplusguard.in (Hope Children's Home), akshaya@surplusguard.in, careshare@surplusguard.in, foodforeveryone@surplusguard.in, annapurna@surplusguard.in");

  const multiCity = await seedMultiCityDemo();
  console.log('Multi-city partner listings ensured:', multiCity);

  return summary;
};

const runCli = async () => {
  await import('dotenv/config');
  const refresh = process.argv.includes('--refresh') || process.argv.includes('--force');
  await seedDemoData({ refresh });
  await mongoose.disconnect();
};

if (process.argv[1]?.replace(/\\/g, '/').endsWith('/seed/seedDemoData.js')) {
  runCli().catch((err) => {
    console.error('Demo seeding failed:', err);
    process.exit(1);
  });
}
