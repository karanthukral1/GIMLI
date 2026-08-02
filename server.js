const express = require('express');
const crypto = require('crypto');
const path = require('path');
const Razorpay = require('razorpay');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 4000;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'gimli-admin';

const RAZORPAY_KEY_ID = process.env.RAZORPAY_KEY_ID || '';
const RAZORPAY_KEY_SECRET = process.env.RAZORPAY_KEY_SECRET || '';
const razorpay = RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET
  ? new Razorpay({ key_id: RAZORPAY_KEY_ID, key_secret: RAZORPAY_KEY_SECRET })
  : null;

// Orders that have a Razorpay order created but payment not yet confirmed.
// Keyed by Razorpay's order_id. Cleared once payment is verified (or left to
// expire naturally — nothing here is written to disk until payment succeeds).
const pendingPayments = new Map();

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

// Re-prices and validates a cart against the live catalog. Never trust
// prices/qty sent from the browser — always recompute from data/db.json.
function priceCart(data, items) {
  if (!Array.isArray(items) || items.length === 0) {
    return { error: 'Order must include at least one item.' };
  }
  let total = 0;
  const lineItems = [];
  for (const line of items) {
    const product = data.products.find(p => p.id === line.id);
    if (!product) return { error: `Unknown product: ${line.id}` };
    const qty = Math.max(1, Number(line.qty) || 1);
    if (product.stock !== undefined && product.stock < qty) {
      return { error: `${product.name} is out of stock.` };
    }
    total += product.price * qty;
    lineItems.push({ id: product.id, name: product.name, price: product.price, qty });
  }
  return { total, lineItems };
}

function commitStock(data, lineItems) {
  for (const line of lineItems) {
    const product = data.products.find(p => p.id === line.id);
    if (product) product.stock = Math.max(0, (product.stock || 0) - line.qty);
  }
}

// ---------------------------------------------------------------------------
// Orders (created directly — used as a "pay on delivery / manual" path)
// ---------------------------------------------------------------------------
app.post('/api/orders', (req, res) => {
  const data = db.read();
  const { items, email, name } = req.body || {};

  if (!email) {
    return res.status(400).json({ error: 'Email is required to place an order.' });
  }

  const priced = priceCart(data, items);
  if (priced.error) return res.status(400).json({ error: priced.error });

  commitStock(data, priced.lineItems);

  const order = {
    id: data.nextOrderId++,
    items: priced.lineItems,
    total: priced.total,
    email,
    name: name || '',
    status: 'pending',
    paymentMethod: 'manual',
    createdAt: new Date().toISOString()
  };

  data.orders.push(order);
  db.write(data);
  res.status(201).json(order);
});

// ---------------------------------------------------------------------------
// Razorpay payments — real online checkout
// ---------------------------------------------------------------------------
app.get('/api/payments/config', (req, res) => {
  res.json({ enabled: !!razorpay, keyId: RAZORPAY_KEY_ID || null });
});

app.post('/api/payments/create-order', async (req, res) => {
  if (!razorpay) {
    return res.status(503).json({ error: 'Payments are not configured on this server yet (missing Razorpay keys).' });
  }

  const data = db.read();
  const { items, email } = req.body || {};

  if (!email) return res.status(400).json({ error: 'Email is required to place an order.' });

  const priced = priceCart(data, items);
  if (priced.error) return res.status(400).json({ error: priced.error });

  try {
    const rpOrder = await razorpay.orders.create({
      amount: Math.round(priced.total * 100), // paise
      currency: 'INR',
      receipt: `gimli_${Date.now()}`
    });

    pendingPayments.set(rpOrder.id, {
      lineItems: priced.lineItems,
      total: priced.total,
      email,
      createdAt: Date.now()
    });

    res.json({
      keyId: RAZORPAY_KEY_ID,
      razorpayOrderId: rpOrder.id,
      amount: rpOrder.amount,
      currency: rpOrder.currency
    });
  } catch (err) {
    console.error('Razorpay order creation failed:', err);
    res.status(502).json({ error: 'Could not start payment. Try again in a moment.' });
  }
});

app.post('/api/payments/verify', (req, res) => {
  const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body || {};

  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
    return res.status(400).json({ error: 'Missing payment details.' });
  }

  const pending = pendingPayments.get(razorpay_order_id);
  if (!pending) {
    return res.status(400).json({ error: 'No matching pending order — it may have already been processed or expired.' });
  }

  const expectedSignature = crypto
    .createHmac('sha256', RAZORPAY_KEY_SECRET)
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');

  if (expectedSignature !== razorpay_signature) {
    return res.status(400).json({ error: 'Payment verification failed. If money was deducted, contact support with your payment ID: ' + razorpay_payment_id });
  }

  // Signature is valid — the payment is real. Now finalize the order.
  const data = db.read();
  // Re-check stock in case it changed since the payment flow started.
  const revalidated = priceCart(data, pending.lineItems.map(i => ({ id: i.id, qty: i.qty })));
  if (revalidated.error) {
    pendingPayments.delete(razorpay_order_id);
    return res.status(409).json({ error: `Payment succeeded but ${revalidated.error} Contact support with payment ID: ${razorpay_payment_id}` });
  }

  commitStock(data, pending.lineItems);

  const order = {
    id: data.nextOrderId++,
    items: pending.lineItems,
    total: pending.total,
    email: pending.email,
    name: '',
    status: 'paid',
    paymentMethod: 'razorpay',
    razorpayOrderId: razorpay_order_id,
    razorpayPaymentId: razorpay_payment_id,
    createdAt: new Date().toISOString()
  };

  data.orders.push(order);
  db.write(data);
  pendingPayments.delete(razorpay_order_id);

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
