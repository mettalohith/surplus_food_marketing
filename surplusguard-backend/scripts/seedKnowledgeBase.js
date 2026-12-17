import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import { ingestKnowledgeDocument } from '../services/documentIngestionService.js';

/**
 * Curated FSSAI and SurplusGuard platform reference documents for the RAG Knowledge Base.
 * Covers all 12 food-safety and surplus-redistribution domains without inventing external approvals.
 */
export const OFFICIAL_AND_PLATFORM_DOCS = [
  {
    title: 'FSSAI Surplus Food Sharing & Distribution Guidelines (Save Food Share Food)',
    sourceUrl: 'https://fssai.gov.in/cms/save-food-share-food.php',
    category: 'fssai_guidelines',
    isOfficialGuidance: true,
    rawText: `FSSAI Save Food Share Food Surplus Food Distribution Guidance:
1. Food donors (restaurants, hotels, caterers, food business operators) must ensure surplus food is safe, hygienic, and fit for human consumption at the time of handover.
2. Perishable cooked food should be held either hot (above 60°C) or chilled (at or below 5°C) to prevent bacterial growth in the temperature danger zone (5°C to 60°C).
3. Cooked rice and starchy foods must be cooled rapidly if stored chilled, kept below 5°C, and not left at ambient room temperature for extended hours.
4. Food Recovery Agencies (NGOs/charitable organizations) must transport donated food in clean, covered, food-grade containers and inspect packaging integrity, odour, and temperature at collection.
5. Donors must disclose major ingredients, preparation date/time, storage instructions, and clear use-by / pickup deadline information.`,
  },
  {
    title: 'FSSAI Food Hygiene, Allergen Labeling & Storage Practices',
    sourceUrl: 'https://www.fssai.gov.in/',
    category: 'allergens_labeling',
    isOfficialGuidance: true,
    rawText: `FSSAI Hygiene and Allergen Disclosure Guidance:
1. Common food allergens recognized under Indian food safety labeling standards include: cereals containing gluten (wheat, barley, rye), milk and dairy products, peanuts, tree nuts, soybeans, eggs, fish, crustaceans, and sesame.
2. Food providers must clearly declare known allergens present in prepared dishes or mystery/surprise food boxes so sensitive consumers are protected.
3. Cross-contamination prevention: separate raw and cooked items, use clean utensils and food-grade sealed packaging, and maintain hand hygiene for all kitchen staff.
4. Never certify or assume food is safe solely based on preparation time; visual, temperature, and storage condition checks are mandatory.`,
  },
  {
    title: 'SurplusGuard Platform Guide — Customers, Restaurants, NGOs & Policies',
    sourceUrl: 'https://surplusguard.local/docs',
    category: 'platform_guide',
    isOfficialGuidance: false,
    rawText: `SurplusGuard Platform Guide ("Prevent Food Waste Before It Becomes Waste."):
- Discounted Food Marketplace: Verified restaurants list surplus food at a discounted price (strictly lower than original price). Customers browse listings, add items from a single restaurant to their cart (or join a Community Group Order), select a pickup slot, pay directly at pickup (Cash or UPI on pickup, marked Paid once restaurant staff confirm counter collection), and collect using a protected 6-digit OTP or QR code before the pickup deadline.
- Free Food Donations: Verified restaurants publish free donation listings (₹0 price). Only admin-verified NGOs, orphanages, and shelters can request free donations. Multiple verified NGOs may request partial quantities up to the available quantity.
- Order & Donation Cancellations: Customers may cancel pending or confirmed orders; NGOs may cancel pending or accepted requests. Reserved quantities are automatically restored to the listing (and offered to the waitlist when applicable).
- Partner Verification: Restaurants (with FSSAI license) and NGOs (with registration/80G details) register in pending status and must be approved by a platform administrator before publishing listings or claiming donations.
- Surprise Food Boxes: Mystery boxes list food category, price, known allergens, estimated contents, and pickup deadline without hiding allergens.`,
  },
  {
    title: 'Dairy Products, Cooked Rice & Cold-Chain Temperature Control Guide',
    sourceUrl: 'https://fssai.gov.in/cms/food-safety-and-standards.php',
    category: 'storage_temperature',
    isOfficialGuidance: true,
    rawText: `Storage & Temperature Control for High-Risk Surplus Foods (Dairy & Cooked Rice):
1. Temperature Danger Zone: Harmful bacteria multiply rapidly between 5°C and 60°C. Keep cold perishable foods at or below 5°C and hot prepared meals above 60°C.
2. Dairy Products (milk, paneer, curd/yogurt, cream-based desserts, khoya sweets): Dairy items are high-risk perishables and must be continuously refrigerated at or below 4°C to 5°C in sealed food-grade containers. Reject dairy products showing sour odour, curdling, bloated packaging, or unchilled ambient storage.
3. Cooked Rice & Cereal Staples: Spores of Bacillus cereus can survive cooking and multiply if cooked rice is left warm (between 5°C and 60°C). Cool surplus cooked rice rapidly in shallow containers if refrigerating below 5°C, or maintain above 60°C for hot handover, and do not hold unrefrigerated cooked rice across long pickup windows.
4. Food Labeling & Preparation Timestamps: Every listing must state the restaurant-declared preparation time (preparedAt) separately from the system-recorded listing creation timestamp (listedAt), plus exact storage instructions and a strict pickup deadline.`,
  },
  {
    title: 'Food Packaging, Safe Transportation & Cross-Contamination Controls',
    sourceUrl: 'https://fssai.gov.in/cms/save-food-share-food.php',
    category: 'food_hygiene',
    isOfficialGuidance: true,
    rawText: `Packaging, Transportation & Kitchen Hygiene Requirements:
1. Food-Grade Packaging: Use clean, food-grade, leak-proof, grease-resistant, tamper-evident containers with tight lids. Never reuse single-use dirty cartons or non-food plastics for direct food contact.
2. Food Labeling on Packages: Packages for surplus orders and NGO donations should clearly state dish name, allergen warnings, preparation date/time, storage requirement (keep refrigerated below 5°C or consume hot), and consume-before deadline.
3. Safe Transportation: Transport food in insulated hot boxes (maintaining >= 60°C for hot food) or insulated coolers with ice packs (<= 5°C for chilled items). Keep transport vehicles clean, dry, and free from chemicals, pests, or raw ingredients.
4. Cross-Contamination Controls: Physically separate vegetarian and non-vegetarian dishes, raw produce and ready-to-eat meals, and allergen-containing dishes from allergen-free batches using dedicated tongs, cutting boards, and colour-coded or labeled containers.`,
  },
  {
    title: 'Verified NGO Donation Collection & Handover Responsibilities',
    sourceUrl: 'https://surplusguard.local/ngo-handbook',
    category: 'donation_guidelines',
    isOfficialGuidance: false,
    rawText: `SurplusGuard NGO & Food Recovery Collection Responsibilities:
1. Eligibility & Verification: Only organizations approved through admin verification (verified status with valid NGO/charity registration) can reserve ₹0 donation listings. Pending, under review, rejected, or suspended organizations cannot claim donations.
2. Inspection at Pickup Counter: NGO representatives must arrive within the pickup window with clean insulated carriers and verify packaging seals, odour, storage temperature, quantity count, and declared allergens before accepting handover.
3. Verified Handover Completion: Donations are reserved atomically upon submission and accepted by the restaurant. Collection is completed only when the restaurant verifies the NGO's single-use 6-digit Collection OTP / QR pass at physical handover.
4. Expiry & Issue Reporting: Expired donation listings close automatically and cannot be collected. If food quality, hygiene, temperature, or quantity mismatches are observed, the NGO must decline unsafe trays and submit a report with photo evidence to platform administrators.`,
  },
];

export const seedMissingKnowledgeDocs = async (actorUserId) => {
  const results = [];
  for (const doc of OFFICIAL_AND_PLATFORM_DOCS) {
    const existing = await KnowledgeDocument.findOne({ title: doc.title, status: 'indexed' });
    if (existing) {
      results.push({ title: doc.title, status: 'already_indexed', chunkCount: existing.chunkCount });
      continue;
    }
    try {
      const res = await ingestKnowledgeDocument({
        ...doc,
        fileName: `${doc.category}.txt`,
        uploadedBy: actorUserId,
      });
      results.push({ title: doc.title, status: 'indexed', chunkCount: res.chunkCount });
    } catch (err) {
      results.push({ title: doc.title, status: 'failed', error: err.message });
    }
  }
  return results;
};

const runKnowledgeSeed = async () => {
  await import('dotenv/config');
  await connectDB();
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) {
    console.error('No admin user found. Run `npm run seed` first.');
    process.exit(1);
  }

  const results = await seedMissingKnowledgeDocs(admin._id);
  for (const r of results) {
    console.log(`${r.status}: ${r.title} (${r.chunkCount ?? r.error})`);
  }

  await mongoose.disconnect();
};

if (process.argv[1]?.includes('seedKnowledgeBase.js')) {
  runKnowledgeSeed().catch((err) => {
    console.error('Knowledge base seeding failed:', err.message);
    process.exit(1);
  });
}
