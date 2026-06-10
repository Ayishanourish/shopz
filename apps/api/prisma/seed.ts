// Seed script. Populates the DB with realistic sample data so the app is
// usable from the moment you boot it.
//
// Idempotent: running it twice produces the same state. We use upsert on
// natural keys (email, slug) instead of insert. Safe to run on every dev
// machine + on CI ephemeral databases.
//
// Run with: `pnpm db:seed`. Wired in package.json.

import { PrismaClient, UserRole } from '@prisma/client';
import bcrypt from 'bcrypt';

const prisma = new PrismaClient();

// ---- helpers ----------------------------------------------------------------

const slugify = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

// Stable image URLs so re-seeding gives the same images. picsum.photos with a
// `seed` param returns the same picture for the same seed.
const img = (seed: string, w = 800, h = 600) => `https://picsum.photos/seed/${seed}/${w}/${h}`;

// ---- data -------------------------------------------------------------------

// Top-level categories. We keep it flat for the seed; nested categories work
// in the schema but aren't necessary for the demo catalog.
const CATEGORIES = [
  { name: 'Electronics', description: 'Gadgets, audio, and accessories.' },
  { name: 'Apparel', description: 'Everyday clothing and footwear.' },
  { name: 'Home & Kitchen', description: 'Cookware, decor, and small appliances.' },
  { name: 'Books', description: 'Fiction, non-fiction, and reference.' },
  { name: 'Sports & Outdoors', description: 'Gear for the trail, the gym, and the field.' },
  { name: 'Toys & Games', description: 'For curious kids and bored adults.' },
];

// Products per category. Prices in USD cents (1999 = $19.99).
interface SeedProduct {
  name: string;
  priceCents: number;
  stock: number;
  description: string;
}

const PRODUCTS: Record<string, SeedProduct[]> = {
  Electronics: [
    {
      name: 'Wireless Earbuds Pro',
      priceCents: 12999,
      stock: 80,
      description: 'Active noise cancelling earbuds with 30-hour battery life.',
    },
    {
      name: 'Mechanical Keyboard',
      priceCents: 14999,
      stock: 40,
      description: 'Hot-swappable mechanical keyboard with RGB lighting.',
    },
    {
      name: '4K Webcam',
      priceCents: 9999,
      stock: 60,
      description: '4K UHD webcam with auto-framing and dual mics.',
    },
    {
      name: 'USB-C Hub 8-in-1',
      priceCents: 4999,
      stock: 200,
      description: 'HDMI, Ethernet, SD, and 100W passthrough.',
    },
    {
      name: 'Smart LED Bulb',
      priceCents: 1499,
      stock: 500,
      description: '16M colors, voice assistant compatible.',
    },
  ],
  Apparel: [
    {
      name: 'Cotton Crew T-Shirt',
      priceCents: 1999,
      stock: 300,
      description: 'Heavyweight 100% cotton, runs true to size.',
    },
    {
      name: 'Slim-Fit Chinos',
      priceCents: 4999,
      stock: 120,
      description: 'Stretch-cotton chinos in five colors.',
    },
    {
      name: 'Wool Beanie',
      priceCents: 2499,
      stock: 220,
      description: 'Merino wool beanie, packable.',
    },
    {
      name: 'Trail Running Sneakers',
      priceCents: 8999,
      stock: 70,
      description: 'Aggressive lugs for muddy trails.',
    },
    {
      name: 'Down Puffer Jacket',
      priceCents: 17999,
      stock: 45,
      description: '650-fill down jacket with packable hood.',
    },
  ],
  'Home & Kitchen': [
    {
      name: 'Cast Iron Skillet 12"',
      priceCents: 3999,
      stock: 90,
      description: 'Pre-seasoned cast iron skillet, lasts a lifetime.',
    },
    {
      name: 'Espresso Machine',
      priceCents: 39999,
      stock: 25,
      description: '15-bar pump, milk frother, single & double shots.',
    },
    {
      name: 'Knife Block Set',
      priceCents: 12999,
      stock: 60,
      description: '8-piece German stainless steel knife set.',
    },
    {
      name: 'Linen Throw Blanket',
      priceCents: 6999,
      stock: 110,
      description: 'Stonewashed linen throw, queen size.',
    },
    {
      name: 'Ceramic Mug Set',
      priceCents: 2999,
      stock: 240,
      description: 'Set of four 12oz mugs, dishwasher safe.',
    },
  ],
  Books: [
    {
      name: 'The Pragmatic Programmer',
      priceCents: 3499,
      stock: 100,
      description: 'Classic guide to software craftsmanship.',
    },
    {
      name: 'Designing Data-Intensive Applications',
      priceCents: 4499,
      stock: 80,
      description: 'Foundations of distributed systems.',
    },
    {
      name: 'Atomic Habits',
      priceCents: 1999,
      stock: 200,
      description: 'Build good habits and break bad ones.',
    },
    {
      name: 'Cooking for Geeks',
      priceCents: 2999,
      stock: 70,
      description: 'Real science, great hacks, and good food.',
    },
    { name: 'Sapiens', priceCents: 2299, stock: 150, description: 'A brief history of humankind.' },
  ],
  'Sports & Outdoors': [
    {
      name: 'Yoga Mat 6mm',
      priceCents: 3499,
      stock: 180,
      description: 'Non-slip TPE yoga mat with carry strap.',
    },
    {
      name: 'Resistance Bands Set',
      priceCents: 2499,
      stock: 220,
      description: 'Five tension levels, door anchor included.',
    },
    {
      name: 'Hydration Backpack',
      priceCents: 6999,
      stock: 60,
      description: '2L bladder, fits trail running and biking.',
    },
    {
      name: 'Camping Tent (2-person)',
      priceCents: 14999,
      stock: 35,
      description: 'Three-season tent with rainfly.',
    },
    {
      name: 'Insulated Water Bottle',
      priceCents: 2999,
      stock: 400,
      description: '24oz vacuum-insulated, keeps cold for 24h.',
    },
  ],
  'Toys & Games': [
    {
      name: 'Wooden Building Blocks',
      priceCents: 3999,
      stock: 90,
      description: '100-piece set of natural beech blocks.',
    },
    {
      name: 'Strategy Board Game',
      priceCents: 4999,
      stock: 60,
      description: 'Two-to-four player strategy game, 60-90 min.',
    },
    {
      name: 'Plush Bear (Large)',
      priceCents: 2999,
      stock: 120,
      description: '24-inch plush bear, hypoallergenic stuffing.',
    },
    {
      name: 'Remote Control Car',
      priceCents: 5999,
      stock: 50,
      description: '1:14 scale, 30km/h, rechargeable battery.',
    },
    {
      name: 'Jigsaw Puzzle 1000pc',
      priceCents: 1999,
      stock: 200,
      description: 'Vintage map of the world, 1000 pieces.',
    },
  ],
};

// ---- runner -----------------------------------------------------------------

async function main() {
  console.log('Seeding database...');

  // 1. Users — one admin, one customer. Idempotent via upsert on email.
  // bcrypt cost 10 (vs 12 in prod) — seed runs faster, identical security model in prod.
  const adminPassword = await bcrypt.hash('AdminChangeMe1!', 10);
  const customerPassword = await bcrypt.hash('CustomerDemo1!', 10);

  const admin = await prisma.user.upsert({
    where: { email: 'admin@example.com' },
    update: {},
    create: {
      email: 'admin@example.com',
      passwordHash: adminPassword,
      name: 'Admin User',
      role: UserRole.ADMIN,
      emailVerifiedAt: new Date(),
    },
  });

  const customer = await prisma.user.upsert({
    where: { email: 'customer@example.com' },
    update: {},
    create: {
      email: 'customer@example.com',
      passwordHash: customerPassword,
      name: 'Demo Customer',
      role: UserRole.CUSTOMER,
      emailVerifiedAt: new Date(),
    },
  });

  console.log(`  users: admin=${admin.email}, customer=${customer.email}`);

  // 2. Categories. Upsert keyed on slug.
  const categoryBySlug = new Map<string, string>();
  for (const c of CATEGORIES) {
    const slug = slugify(c.name);
    const cat = await prisma.category.upsert({
      where: { slug },
      update: { name: c.name, description: c.description },
      create: { name: c.name, slug, description: c.description },
    });
    categoryBySlug.set(c.name, cat.id);
  }
  console.log(`  categories: ${CATEGORIES.length}`);

  // 3. Products. Upsert keyed on slug. Each gets two images.
  let total = 0;
  for (const [categoryName, items] of Object.entries(PRODUCTS)) {
    const categoryId = categoryBySlug.get(categoryName);
    if (!categoryId) throw new Error(`Missing category: ${categoryName}`);

    for (const p of items) {
      const slug = slugify(p.name);

      // Upsert product
      const product = await prisma.product.upsert({
        where: { slug },
        update: {
          name: p.name,
          priceCents: p.priceCents,
          stock: p.stock,
          description: p.description,
          categoryId,
        },
        create: {
          name: p.name,
          slug,
          description: p.description,
          priceCents: p.priceCents,
          stock: p.stock,
          categoryId,
        },
      });

      // Replace images: delete then create. Simpler than diffing for the seed.
      await prisma.productImage.deleteMany({ where: { productId: product.id } });
      await prisma.productImage.createMany({
        data: [
          { productId: product.id, url: img(`${slug}-1`), altText: p.name, position: 0 },
          {
            productId: product.id,
            url: img(`${slug}-2`, 800, 600),
            altText: `${p.name} alt`,
            position: 1,
          },
        ],
      });
      total++;
    }
  }
  console.log(`  products: ${total}`);

  console.log('Done.');
}

main()
  .catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
