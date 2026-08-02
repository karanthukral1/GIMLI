// Resets data/db.json to the default GIMLI catalog.
// Run with: npm run seed
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'data', 'db.json');

const seedData = {
  products: [
    {
      id: 'void-track-pant',
      name: 'Void Track Pant',
      description: 'Tapered ripstop track pant with reflective side stripe.',
      meta: 'Tapered / Ripstop',
      price: 4200,
      tags: ['New', 'Unisex'],
      image: '/images/hero-black-tee.jpg',
      imagePosition: 'bottom center',
      stock: 24
    },
    {
      id: 'basalt-hoodie',
      name: 'Basalt Hoodie',
      description: 'Heavyweight brushed-back fleece hoodie, boxy fit.',
      meta: 'Heavyweight / 420gsm',
      price: 5600,
      tags: ['Best Seller'],
      image: null,
      imagePosition: 'center',
      stock: 12
    },
    {
      id: 'bone-logo-tee',
      name: 'Bone Logo Tee',
      description: 'Relaxed fit tee in bone with tonal GIMLI wordmark.',
      meta: 'Relaxed Fit / 240gsm',
      price: 2100,
      tags: ['Restocked'],
      image: '/images/lifestyle-cream-tee.jpg',
      imagePosition: '20% 15%',
      stock: 40
    }
  ],
  orders: [],
  nextOrderId: 1
};

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
fs.writeFileSync(DB_PATH, JSON.stringify(seedData, null, 2));
console.log('Seeded', DB_PATH, 'with', seedData.products.length, 'products.');
