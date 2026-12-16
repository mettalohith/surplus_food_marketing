import 'dotenv/config';
import mongoose from 'mongoose';
import connectDB from '../config/db.js';
import User from '../models/User.js';
import KnowledgeDocument from '../models/KnowledgeDocument.js';
import { ingestKnowledgeDocument } from '../services/documentIngestionService.js';

/**
 * Authoritative food safety & platform reference documents for the SurplusGuard RAG Knowledge Base.
 * Note: Requires GEMINI_API_KEY or OPENAI_API_KEY in .env to generate vector embeddings.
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
    rawText: `SurplusGuard Platform Guide ("Buy for Less. Donate for Free. Waste Nothing."):
- Discounted Food Marketplace: Verified restaurants list surplus food at a discounted price (strictly lower than original price). Customers browse listings, add items from a single restaurant to their cart (or join a Community Group Order), select a pickup slot, pay online or at pickup, and collect using a 6-digit OTP or QR code before the pickup deadline.
- Free Food Donations: Verified restaurants publish free donation listings (zero selling price). Only admin-verified NGOs, orphanages, and shelters can request free donations. Multiple verified NGOs may request partial quantities (Split Donation Allocation) up to the available quantity.
- Order & Donation Cancellations: Customers may cancel pending or confirmed orders; NGOs may cancel pending or accepted requests. Reserved quantities are automatically restored to the listing (and offered to the waitlist when applicable).
- Partner Verification: Restaurants (with FSSAI license) and NGOs (with registration/80G details) register in pending status and must be approved by a platform administrator before publishing listings or claiming donations.
- Surprise Food Boxes: Mystery boxes list food category, price, known allergens, estimated contents, and pickup deadline without hiding allergens.`,
  },
];

const runKnowledgeSeed = async () => {
  await connectDB();
  const admin = await User.findOne({ role: 'admin' });
  if (!admin) {
    console.error('No admin user found. Run `npm run seed` first.');
    process.exit(1);
  }

  for (const doc of OFFICIAL_AND_PLATFORM_DOCS) {
    const existing = await KnowledgeDocument.findOne({ title: doc.title, status: 'indexed' });
    if (existing) {
      console.log(`Already indexed: ${doc.title}`);
      continue;
    }
    const result = await ingestKnowledgeDocument({
      ...doc,
      fileName: `${doc.category}.txt`,
      uploadedBy: admin._id,
    });
    console.log(`Indexed "${doc.title}" (${result.chunkCount} chunks)`);
  }

  await mongoose.disconnect();
};

if (process.argv[1]?.includes('seedKnowledgeBase.js')) {
  runKnowledgeSeed().catch((err) => {
    console.error('Knowledge base seeding failed:', err.message);
    process.exit(1);
  });
}
