const express = require('express');
const crypto = require('crypto');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'gimli-admin';

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------------------------------------------------------------------------
// Admin auth: a simple in-memory session token (resets on server restart).
// Good enough for a small single-operator store; swap for real auth
// (hashed passwords, persistent sessions/JWT) before handling real customers.
// ---------------------------------------------------------------------------
let activeAdminTokens = new Set();

function requireAdmin(req, res, next) {
  const token = req.headers['x-admin-token'];
  if (token && activeAdminTokens.has(token)) return next();
  return res.status(401).json({ error: 'Not authenticated as admin.' });
}

app.post('/api/admin/login', (req, res) => {
  const { password } = req.body || {};
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: 'Incorrect password.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  activeAdminTokens.add(token);
  res.json({ token });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  activeAdminTokens.delete(req.headers['x-admin-token']);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Products
// ---------------------------------------------------------------------------
app.get('/api/products', (req, res) => {
  const data = db.read();
  res.json(data.products);
});

app.get('/api/products/:id', (req, res) => {
  const data = db.read();
  const product = data.products.find(p => p.id === req.params.id);
  if (!product) return res.status(404).json({ error: 'Product not found.' });
  res.json(product);
});

app.post('/api/products', requireAdmin, (req, res) => {
  const data = db.read();
  const { name, description, meta, price, tags, image, imagePosition, stock } = req.body || {};

  if (!name || typeof price !== 'number') {
    return res.status(400).json({ error: 'name and numeric price are required.' });
  }

  const id = name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || crypto.randomUUID();
  if (data.products.some(p => p.id === id)) {
    return res.status(409).json({ error: 'A product with a similar name already exists.' });
  }

  const product = {
    id,
    name,
    description: description || '',
    meta: meta || '',
    price,
    tags: Array.isArray(tags) ? tags : [],
    image: image || null,
    imagePosition: imagePosition || 'center',
    stock: typeof stock === 'number' ? stock : 0
  };

  data.products.push(product);
  db.write(data);
  res.status(201).json(product);
});

app.put('/api/products/:id', requireAdmin, (req, res) => {
  const data = db.read();
  const idx = data.products.findIndex(p => p.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Product not found.' });

  const allowed = ['name', 'description', 'meta', 'price', 'tags', 'image', 'imagePosition', 'stock'];
  for (const key of allowed) {
    if (key in (req.body || {})) data.products[idx][key] = req.body[key];
  }

  db.write(data);
  res.json(data.products[idx]);
});

app.delete('/api/products/:id', requireAdmin, (req, res) => {
  const data = db.read();
  const before = data.products.length;
  data.products = data.products.filter(p => p.id !== req.params.id);
  if (data.products.length === before) return res.status(404).json({ error: 'Product not found.' });
  db.write(data);
  res.json({ ok: true });
});

// ---------------------------------------------------------------------------
// Orders (created by the storefront checkout, managed from the admin panel)
// ---------------------------------------------------------------------------
app.post('/api/orders', (req, res) => {
  const data = db.read();
  const { items, email, name } = req.body || {};

  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'Order must include at least one item.' });
  }
  if (!email) {
    return res.status(400).json({ error: 'Email is required to place an order.' });
  }

  // Re-price server-side from the product catalog — never trust client-sent prices.
  let total = 0;
  const lineItems = [];
  for (const line of items) {
    const product = data.products.find(p => p.id === line.id);
    if (!product) return res.status(400).json({ error: `Unknown product: ${line.id}` });
    const qty = Math.max(1, Number(line.qty) || 1);
    if (product.stock !== undefined && product.stock < qty) {
      return res.status(400).json({ error: `${product.name} is out of stock.` });
    }
    total += product.price * qty;
    lineItems.push({ id: product.id, name: product.name, price: product.price, qty });
    product.stock = Math.max(0, (product.stock || 0) - qty);
  }

  const order = {
    id: data.nextOrderId++,
    items: lineItems,
    total,
    email,
    name: name || '',
    status: 'pending',
    createdAt: new Date().toISOString()
  };

  data.orders.push(order);
  db.write(data);
  res.status(201).json(order);
});

app.get('/api/orders', requireAdmin, (req, res) => {
  const data = db.read();
  res.json([...data.orders].reverse());
});

app.patch('/api/orders/:id', requireAdmin, (req, res) => {
  const data = db.read();
  const order = data.orders.find(o => o.id === Number(req.params.id));
  if (!order) return res.status(404).json({ error: 'Order not found.' });
  if (req.body && req.body.status) order.status = req.body.status;
  db.write(data);
  res.json(order);
});

app.listen(PORT, () => {
  console.log(`\nGIMLI store running at http://localhost:${PORT}`);
  console.log(`Admin panel at      http://localhost:${PORT}/admin.html`);
  console.log(`Admin password:     ${ADMIN_PASSWORD}${process.env.ADMIN_PASSWORD ? '' : '  (default — set ADMIN_PASSWORD env var to change it)'}\n`);
});
