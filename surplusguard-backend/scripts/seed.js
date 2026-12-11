import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';
import Restaurant from '../models/Restaurant.js';
import FoodListing from '../models/FoodListing.js';
import Order from '../models/Order.js';
import DonationRequest from '../models/DonationRequest.js';
import Payment from '../models/Payment.js';
import Notification from '../models/Notification.js';
import Review from '../models/Review.js';
import Complaint from '../models/Complaint.js';
import { generateBusinessId, generatePickupCode } from '../utils/generatePickupCode.js';

const DEMO_PASSWORD = 'DemoPass@123';

const hoursFromNow = (h) => new Date(Date.now() + h * 60 * 60 * 1000);
const hoursAgo = (h) => new Date(Date.now() - h * 60 * 60 * 1000);

const seedDatabase = async () => {
  const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/surplusguard';
  await connectDB(mongoUri);
  console.log('Connected to MongoDB for seeding...');

  // Clear existing data
  await Promise.all([
    User.deleteMany({}),
    Restaurant.deleteMany({}),
    FoodListing.deleteMany({}),
    Order.deleteMany({}),
    DonationRequest.deleteMany({}),
    Payment.deleteMany({}),
    Notification.deleteMany({}),
    Review.deleteMany({}),
    Complaint.deleteMany({}),
  ]);

  // 1. Admin Account
  const admin = await User.create({
    name: 'SurplusGuard Admin',
    email: 'admin@surplusguard.in',
    phone: '+91-9848000001',
    password: DEMO_PASSWORD,
    role: 'admin',
    address: 'MG Road, Labbipet, Vijayawada, Andhra Pradesh',
    location: { type: 'Point', coordinates: [80.648, 16.5062] },
    isVerified: true,
    verificationStatus: 'verified',
  });

  // 2. Restaurant Owners (2 Verified, 1 Pending)
  const restUser1 = await User.create({
    name: 'Srinivas Rao',
    email: 'sweetmagic@surplusguard.in',
    phone: '+91-9848011111',
    password: DEMO_PASSWORD,
    role: 'restaurant',
    address: 'MG Road, Benz Circle, Vijayawada, AP',
    location: { type: 'Point', coordinates: [80.6518, 16.4998] },
    isVerified: true,
    verificationStatus: 'verified',
  });

  const restUser2 = await User.create({
    name: 'Lakshmi Narayana',
    email: 'minervabakery@surplusguard.in',
    phone: '+91-9848022222',
    password: DEMO_PASSWORD,
    role: 'restaurant',
    address: 'Eluru Road, Governorpet, Vijayawada, AP',
    location: { type: 'Point', coordinates: [80.6299, 16.5131] },
    isVerified: true,
    verificationStatus: 'verified',
  });

  const restUser3 = await User.create({
    name: 'Karthik Reddy',
    email: 'pendinghotel@surplusguard.in',
    phone: '+91-9848033333',
    password: DEMO_PASSWORD,
    role: 'restaurant',
    address: 'Bhavanipuram Main Road, Vijayawada, AP',
    location: { type: 'Point', coordinates: [80.6021, 16.5264] },
    isVerified: false,
    verificationStatus: 'pending',
  });

  const [restaurant1, restaurant2, restaurant3] = await Restaurant.create([
    {
      userId: restUser1._id,
      restaurantName: 'Andhra Spice & Thali House',
      description: 'Traditional South Indian meals, biryanis, and tiffins in Vijayawada.',
      restaurantType: 'restaurant',
      ownerName: 'Srinivas Rao',
      address: 'MG Road, Benz Circle, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6518, 16.4998] },
      phone: '+91-9848011111',
      openingHours: '07:00 AM - 10:30 PM',
      foodSafetyLicenseNumber: 'FSSAI-AP-10124001',
      verificationStatus: 'verified',
      rating: 4.5,
      totalReviews: 1,
    },
    {
      userId: restUser2._id,
      restaurantName: 'Krishna Bakers & Snacks',
      description: 'Freshly baked cakes, vegetable puffs, samosas, and evening snacks.',
      restaurantType: 'bakery',
      ownerName: 'Lakshmi Narayana',
      address: 'Eluru Road, Governorpet, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6299, 16.5131] },
      phone: '+91-9848022222',
      openingHours: '08:00 AM - 10:00 PM',
      foodSafetyLicenseNumber: 'FSSAI-AP-10124002',
      verificationStatus: 'verified',
      rating: 0,
      totalReviews: 0,
    },
    {
      userId: restUser3._id,
      restaurantName: 'Godavari Grand Canteen',
      description: 'Newly registered hotel canteen awaiting admin verification.',
      restaurantType: 'canteen',
      ownerName: 'Karthik Reddy',
      address: 'Bhavanipuram Main Road, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6021, 16.5264] },
      phone: '+91-9848033333',
      openingHours: '07:30 AM - 09:30 PM',
      foodSafetyLicenseNumber: 'FSSAI-AP-10124099',
      verificationStatus: 'pending',
    },
  ]);

  // 3. NGOs (2 Verified, 1 Pending)
  const [ngo1, ngo2, ngo3] = await User.create([
    {
      name: 'Annapurna Seva Trust',
      email: 'annapurna@surplusguard.in',
      phone: '+91-9848044441',
      password: DEMO_PASSWORD,
      role: 'ngo',
      address: 'Patamata Lanka, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6645, 16.4945] },
      isVerified: true,
      verificationStatus: 'verified',
      ngoDetails: {
        organizationName: 'Annapurna Seva Trust',
        organizationType: 'ngo',
        registrationNumber: 'AP-NGO-2021-451',
        contactPerson: 'Madhavi Devi',
      },
    },
    {
      name: 'Vijayawada Balala Ashram',
      email: 'balalaashram@surplusguard.in',
      phone: '+91-9848044442',
      password: DEMO_PASSWORD,
      role: 'ngo',
      address: 'Suryaraopet, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6412, 16.5112] },
      isVerified: true,
      verificationStatus: 'verified',
      ngoDetails: {
        organizationName: 'Vijayawada Balala Ashram',
        organizationType: 'orphanage',
        registrationNumber: 'AP-ORP-2019-118',
        contactPerson: 'Ramesh Babu',
      },
    },
    {
      name: 'Hope Shelter Foundation',
      email: 'pendingngo@surplusguard.in',
      phone: '+91-9848044443',
      password: DEMO_PASSWORD,
      role: 'ngo',
      address: 'Auto Nagar, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.6791, 16.4932] },
      isVerified: false,
      verificationStatus: 'pending',
      ngoDetails: {
        organizationName: 'Hope Shelter Foundation',
        organizationType: 'shelter',
        registrationNumber: 'AP-SHL-2025-882',
        contactPerson: 'Prakash Varma',
      },
    },
  ]);

  // 4. Five Customer Accounts
  const customers = await User.create([
    {
      name: 'Ananya Sharma',
      email: 'customer1@surplusguard.in',
      phone: '+91-9848055551',
      password: DEMO_PASSWORD,
      role: 'customer',
      address: 'Labbipet, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.647, 16.504] },
      isVerified: true,
      verificationStatus: 'verified',
    },
    {
      name: 'Vikram Sai',
      email: 'customer2@surplusguard.in',
      phone: '+91-9848055552',
      password: DEMO_PASSWORD,
      role: 'customer',
      address: 'Patamata, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.662, 16.497] },
      isVerified: true,
      verificationStatus: 'verified',
    },
    {
      name: 'Divya Teja',
      email: 'customer3@surplusguard.in',
      phone: '+91-9848055553',
      password: DEMO_PASSWORD,
      role: 'customer',
      address: 'Governorpet, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.631, 16.512] },
      isVerified: true,
      verificationStatus: 'verified',
    },
    {
      name: 'Manoj Kumar',
      email: 'customer4@surplusguard.in',
      phone: '+91-9848055554',
      password: DEMO_PASSWORD,
      role: 'customer',
      address: 'Moghalrajpuram, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.646, 16.515] },
      isVerified: true,
      verificationStatus: 'verified',
    },
    {
      name: 'Sneha Reddy',
      email: 'customer5@surplusguard.in',
      phone: '+91-9848055555',
      password: DEMO_PASSWORD,
      role: 'customer',
      address: 'Poranki, Vijayawada, AP',
      location: { type: 'Point', coordinates: [80.692, 16.484] },
      isVerified: true,
      verificationStatus: 'verified',
    },
  ]);

  // 5. Ten Discounted Food Listings
  const safetyDecl = {
    declaredByRestaurant: true,
    declarationText:
      'Freshly prepared today and stored under hygienic temperature-controlled conditions.',
    declaredAt: new Date(),
  };

  const discountedListings = await FoodListing.create([
    {
      restaurantId: restaurant1._id,
      foodName: 'Veg Thali',
      description: 'Complete Andhra Veg Thali with rice, sambar, rasam, two curries, and curd.',
      category: 'meals',
      listingType: 'discounted',
      originalPrice: 180,
      discountedPrice: 90,
      quantityAvailable: 12,
      quantityUnit: 'plates',
      preparationDateTime: hoursAgo(2),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4),
      storageInstructions: 'Keep warm; consume within 2 hours of pickup.',
      ingredients: ['Rice', 'Toor Dal', 'Seasonal Vegetables', 'Curd'],
      allergens: ['Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Chicken Biryani',
      description: 'Hyderabadi-style Vijayawada Chicken Dum Biryani served with mirchi ka salan and raita.',
      category: 'biryani',
      listingType: 'discounted',
      originalPrice: 260,
      discountedPrice: 130,
      quantityAvailable: 15,
      quantityUnit: 'boxes',
      preparationDateTime: hoursAgo(1.5),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(5),
      storageInstructions: 'Store refrigerated if not consumed immediately.',
      ingredients: ['Basmati Rice', 'Chicken', 'Spices', 'Yogurt'],
      allergens: ['Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Idli',
      description: 'Soft steamed Idli (4 pcs per plate) with peanut chutney and hot sambar.',
      category: 'breakfast',
      listingType: 'discounted',
      originalPrice: 70,
      discountedPrice: 35,
      quantityAvailable: 20,
      quantityUnit: 'plates',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(3),
      storageInstructions: 'Best consumed warm.',
      ingredients: ['Rice', 'Urad Dal', 'Peanuts'],
      allergens: ['Peanuts'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Dosa',
      description: 'Crispy Masala Dosa packed with spiced potato filling and coconut chutney.',
      category: 'breakfast',
      listingType: 'discounted',
      originalPrice: 95,
      discountedPrice: 45,
      quantityAvailable: 14,
      quantityUnit: 'plates',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(3.5),
      storageInstructions: 'Consume fresh for crispness.',
      ingredients: ['Rice', 'Urad Dal', 'Potato', 'Coconut'],
      allergens: [],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Vegetable Puffs',
      description: 'Flaky oven-baked Vegetable Puffs (pack of 2) stuffed with spiced mixed veggies.',
      category: 'bakery',
      listingType: 'discounted',
      originalPrice: 60,
      discountedPrice: 30,
      quantityAvailable: 24,
      quantityUnit: 'packs',
      preparationDateTime: hoursAgo(2),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(6),
      storageInstructions: 'Store in airtight container at room temperature.',
      ingredients: ['Wheat Flour', 'Butter', 'Potato', 'Carrots', 'Peas'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Samosa',
      description: 'Crispy Punjabi-style Aloo Samosa (pack of 3) with tamarind and mint chutney.',
      category: 'snacks',
      listingType: 'discounted',
      originalPrice: 65,
      discountedPrice: 30,
      quantityAvailable: 18,
      quantityUnit: 'packs',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4),
      storageInstructions: 'Keep dry; reheat before serving.',
      ingredients: ['Refined Flour', 'Potato', 'Green Peas', 'Spices'],
      allergens: ['Gluten'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Bakery Cake',
      description: 'Freshly frosted Chocolate Truffle Pastry Cake slice box (2 slices).',
      category: 'desserts',
      listingType: 'discounted',
      originalPrice: 160,
      discountedPrice: 75,
      quantityAvailable: 10,
      quantityUnit: 'boxes',
      preparationDateTime: hoursAgo(3),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(7),
      storageInstructions: 'Keep refrigerated below 5°C.',
      ingredients: ['Flour', 'Cocoa', 'Sugar', 'Cream'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Chapati and Curry',
      description: '3 Whole-wheat Chapatis with Paneer Butter Masala curry.',
      category: 'meals',
      listingType: 'discounted',
      originalPrice: 140,
      discountedPrice: 70,
      quantityAvailable: 16,
      quantityUnit: 'portions',
      preparationDateTime: hoursAgo(1.5),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4.5),
      storageInstructions: 'Keep warm or refrigerate immediately.',
      ingredients: ['Whole Wheat', 'Paneer', 'Tomato', 'Butter'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Curd Rice Bowl',
      description: 'Tempered South Indian Curd Rice with pomegranate and mango pickle.',
      category: 'meals',
      listingType: 'discounted',
      originalPrice: 90,
      discountedPrice: 40,
      quantityAvailable: 10,
      quantityUnit: 'portions',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4),
      storageInstructions: 'Keep refrigerated.',
      ingredients: ['Rice', 'Curd', 'Mustard Seeds', 'Curry Leaves'],
      allergens: ['Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Masala Bun & Croissant Box',
      description: 'Assorted evening bakery buns and butter croissants.',
      category: 'bakery',
      listingType: 'discounted',
      originalPrice: 120,
      discountedPrice: 55,
      quantityAvailable: 8,
      quantityUnit: 'boxes',
      preparationDateTime: hoursAgo(2.5),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(5),
      storageInstructions: 'Store in cool dry place.',
      ingredients: ['Wheat Flour', 'Butter', 'Yeast'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
  ]);

  // 6. Five Free Food Donation Listings
  const donationListings = await FoodListing.create([
    {
      restaurantId: restaurant1._id,
      foodName: 'Veg Thali (Donation Pack)',
      description: 'Freshly packed Vegetarian Meals for community kitchens and shelters.',
      category: 'meals',
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: 30,
      quantityUnit: 'plates',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(5),
      storageInstructions: 'Packed in insulated food-grade containers.',
      ingredients: ['Rice', 'Dal', 'Vegetables'],
      allergens: [],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Chapati and Curry (Bulk Donation)',
      description: 'Bulk Chapati and Mixed Veg Curry trays suitable for orphanages.',
      category: 'meals',
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: 40,
      quantityUnit: 'portions',
      preparationDateTime: hoursAgo(1.5),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4.5),
      storageInstructions: 'Keep covered and serve warm.',
      ingredients: ['Wheat Flour', 'Mixed Vegetables', 'Spices'],
      allergens: ['Gluten'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Vegetable Puffs (NGO Batch)',
      description: 'Surplus afternoon batch of freshly baked Vegetable Puffs.',
      category: 'bakery',
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: 35,
      quantityUnit: 'pieces',
      preparationDateTime: hoursAgo(2),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(6),
      storageInstructions: 'Store in clean sealed trays.',
      ingredients: ['Flour', 'Vegetables', 'Butter'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
    {
      restaurantId: restaurant2._id,
      foodName: 'Bakery Cake & Bread Loaves',
      description: 'Fresh milk bread loaves and plain sponge cakes for shelter breakfast.',
      category: 'bakery',
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: 20,
      quantityUnit: 'packs',
      preparationDateTime: hoursAgo(2),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(8),
      storageInstructions: 'Store in cool dry area.',
      ingredients: ['Wheat Flour', 'Milk', 'Sugar'],
      allergens: ['Gluten', 'Dairy'],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant2.location,
      status: 'available',
    },
    {
      restaurantId: restaurant1._id,
      foodName: 'Idli & Sambar Bulk Tray',
      description: 'Steamed Idlis with sambar packed for evening shelter distribution.',
      category: 'breakfast',
      listingType: 'donation',
      originalPrice: 0,
      discountedPrice: 0,
      quantityAvailable: 25,
      quantityUnit: 'plates',
      preparationDateTime: hoursAgo(1),
      pickupStartTime: new Date(),
      pickupDeadline: hoursFromNow(4),
      storageInstructions: 'Consume within 3 hours.',
      ingredients: ['Rice', 'Urad Dal', 'Toor Dal'],
      allergens: [],
      foodSafetyDeclaration: safetyDecl,
      location: restaurant1.location,
      status: 'available',
    },
  ]);

  // 7. Sample Orders (one completed, one confirmed)
  const completedOrder = await Order.create({
    orderId: generateBusinessId('ORD'),
    customerId: customers[0]._id,
    restaurantId: restaurant1._id,
    items: [
      {
        foodListingId: discountedListings[0]._id,
        foodNameSnapshot: discountedListings[0].foodName,
        quantity: 2,
        unitPrice: discountedListings[0].discountedPrice,
        originalUnitPrice: discountedListings[0].originalPrice,
        subtotal: 180,
      },
    ],
    totalAmount: 180,
    pickupCode: generatePickupCode(),
    paymentStatus: 'paid',
    orderStatus: 'completed',
    completedAt: new Date(),
  });

  await FoodListing.findByIdAndUpdate(discountedListings[0]._id, {
    $inc: { quantityAvailable: -2, quantityCompleted: 2 },
    status: 'partially_reserved',
  });

  const pendingOrder = await Order.create({
    orderId: generateBusinessId('ORD'),
    customerId: customers[1]._id,
    restaurantId: restaurant2._id,
    items: [
      {
        foodListingId: discountedListings[4]._id,
        foodNameSnapshot: discountedListings[4].foodName,
        quantity: 2,
        unitPrice: discountedListings[4].discountedPrice,
        originalUnitPrice: discountedListings[4].originalPrice,
        subtotal: 60,
      },
    ],
    totalAmount: 60,
    pickupCode: generatePickupCode(),
    paymentStatus: 'pending',
    orderStatus: 'confirmed',
  });

  await FoodListing.findByIdAndUpdate(discountedListings[4]._id, {
    $inc: { quantityAvailable: -2, quantityReserved: 2 },
    status: 'partially_reserved',
  });

  await Review.create({
    customerId: customers[0]._id,
    restaurantId: restaurant1._id,
    orderId: completedOrder._id,
    rating: 4.5,
    comment: 'Fresh Veg Thali at half price! Quick pickup near Benz Circle.',
  });

  // 8. Sample Donation Requests (one completed, one pending)
  const completedDonation = await DonationRequest.create({
    donationId: generateBusinessId('DON'),
    foodListingId: donationListings[0]._id,
    restaurantId: restaurant1._id,
    ngoId: ngo1._id,
    requestedQuantity: 10,
    numberOfBeneficiaries: 10,
    pickupPreference: 'ngo_pickup',
    contactPerson: 'Madhavi Devi',
    contactPhone: ngo1.phone,
    specialInstructions: 'Bringing insulated food carriers.',
    pickupCode: generatePickupCode(),
    status: 'completed',
    completedAt: new Date(),
  });

  await FoodListing.findByIdAndUpdate(donationListings[0]._id, {
    $inc: { quantityAvailable: -10, quantityCompleted: 10 },
    status: 'partially_reserved',
  });

  const pendingDonation = await DonationRequest.create({
    donationId: generateBusinessId('DON'),
    foodListingId: donationListings[2]._id,
    restaurantId: restaurant2._id,
    ngoId: ngo2._id,
    requestedQuantity: 10,
    numberOfBeneficiaries: 10,
    pickupPreference: 'ngo_pickup',
    contactPerson: 'Ramesh Babu',
    contactPhone: ngo2.phone,
    specialInstructions: 'Pickup for evening children snacks.',
    pickupCode: generatePickupCode(),
    status: 'pending',
  });

  await FoodListing.findByIdAndUpdate(donationListings[2]._id, {
    $inc: { quantityAvailable: -10, quantityReserved: 10 },
    status: 'partially_reserved',
  });

  // 9. Sample Notifications
  await Notification.create([
    {
      userId: restUser1._id,
      title: 'Order Completed',
      message: `Order ${completedOrder.orderId} has been picked up and completed.`,
      type: 'order_completed',
      relatedId: completedOrder._id,
      relatedModel: 'Order',
      isRead: true,
    },
    {
      userId: restUser2._id,
      title: 'New Donation Request Received',
      message: `Vijayawada Balala Ashram requested 10 pieces of Vegetable Puffs (${pendingDonation.donationId}).`,
      type: 'donation_new',
      relatedId: pendingDonation._id,
      relatedModel: 'DonationRequest',
      isRead: false,
    },
    {
      userId: ngo1._id,
      title: 'Donation Collection Completed',
      message: `Collection for donation ${completedDonation.donationId} has been verified.`,
      type: 'donation_completed',
      relatedId: completedDonation._id,
      relatedModel: 'DonationRequest',
      isRead: false,
    },
    {
      userId: customers[1]._id,
      title: 'Order Accepted',
      message: `Your order ${pendingOrder.orderId} has been accepted by Krishna Bakers & Snacks.`,
      type: 'order_accepted',
      relatedId: pendingOrder._id,
      relatedModel: 'Order',
      isRead: false,
    },
  ]);

  console.log('Seed data inserted successfully for Vijayawada SurplusGuard demo!');
  console.log(`Admin: ${admin.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Verified Restaurant 1: ${restUser1.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Verified Restaurant 2: ${restUser2.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Pending Restaurant 3: ${restUser3.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Verified NGO 1: ${ngo1.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Verified NGO 2: ${ngo2.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Pending NGO 3: ${ngo3.email} | Password: ${DEMO_PASSWORD}`);
  console.log(`Customers: customer1@surplusguard.in .. customer5@surplusguard.in | Password: ${DEMO_PASSWORD}`);

  await mongoose.disconnect();
};

seedDatabase().catch((err) => {
  console.error('Error seeding database:', err);
  process.exit(1);
});
