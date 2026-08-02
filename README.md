# GIMLI Store — Full-Stack Version

A real Express backend behind the GIMLI storefront: products, cart, and checkout all
go through actual API calls, orders and stock are saved to disk, and there's a
password-protected admin panel to manage both.

## What's actually functional here

- **Storefront** (`/`) loads its products from `GET /api/products` — nothing is
  hardcoded in the HTML anymore.
- **Real payments via Razorpay.** Checkout opens Razorpay's payment widget
  (cards, UPI, netbanking, wallets). The server creates the Razorpay order,
  the browser collects payment, and the server **verifies the cryptographic
  signature** before ever creating the order record or touching stock — a
  payment can't be faked by just calling the API with made-up values.
- **Cart → Checkout** re-checks stock and re-calculates the price from the
  server's own catalog at both the "create payment" and "verify payment"
  steps (never trusts numbers sent from the browser), decrements stock only
  after payment is confirmed, and saves the order.
- **Admin panel** (`/admin.html`) is password-protected. From there you can:
  - See every order, with customer email, payment method (Razorpay vs
    Manual), items, total, and a status dropdown (Pending / Paid / Fulfilled
    / Cancelled).
  - Add, edit, or delete products — changes show up on the storefront immediately.
- **Data persistence**: everything lives in `data/db.json`, a plain JSON file on
  disk. Orders and stock changes survive a server restart. No database server to
  install.

## Setting up Razorpay (required for real payments to work)

1. Sign up at **[razorpay.com](https://razorpay.com)** — no company
   registration needed to use **Test Mode**.
2. In the Razorpay dashboard, make sure you're in **Test Mode** (toggle near
   the top), then go to **Settings → API Keys → Generate Test Key**.
3. Copy the **Key Id** and **Key Secret** it gives you.
4. Run the server with those as environment variables:
   ```bash
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxx RAZORPAY_KEY_SECRET=your_secret npm start
   ```
   (On Render, add these as Environment Variables in the dashboard instead —
   see `DEPLOY.md`.)

If these aren't set, the storefront still runs — the shop and cart work
fine, but clicking Checkout will show "Payments are not configured on this
server yet" instead of opening the payment widget.

**Testing a payment without real money:** in Test Mode, Razorpay's widget
accepts a documented test card — card number `4111 1111 1111 1111`, any
future expiry date, any 3-digit CVV, and any name. UPI test flows are also
available in their docs. Nothing is actually charged in Test Mode.

**Going live:** once you're ready to accept real payments, Razorpay requires
KYC/business verification to activate Live Mode keys (this is Razorpay's
requirement, not something in this code) — swap the test keys for live ones
once that's approved, nothing else changes.

## Running it locally

You need [Node.js](https://nodejs.org) 18+ installed. Then, in this folder:

```bash
npm install
npm run seed      # (re)creates data/db.json with the starter catalog — only needed once, or to reset
npm start
```

Open:
- Storefront: **http://localhost:4000**
- Admin panel: **http://localhost:4000/admin.html**

The admin password defaults to `gimli-admin`. Change it by starting the server with:

```bash
ADMIN_PASSWORD=your-new-password npm start
```

## How it's built (so you can extend it)

```
gimli-store/
├── server.js        Express app + all API routes
├── db.js            tiny JSON-file read/write helper
├── seed.js          resets data/db.json to the starter catalog
├── data/db.json      ← the actual "database" (products, orders)
├── package.json
└── public/
    ├── index.html    storefront (fetches products, posts orders)
    ├── admin.html    admin login + product/order management
    └── images/       product photos served as static files
```

Everything is one Express server serving both the static frontend and the JSON
API, so there's nothing separate to deploy or point at each other.

### API reference

| Method | Route                | Auth  | Purpose |
|--------|-----------------------|-------|---------|
| GET    | `/api/products`       | —     | List all products |
| GET    | `/api/products/:id`   | —     | Get one product |
| POST   | `/api/products`       | admin | Create a product |
| PUT    | `/api/products/:id`   | admin | Update a product |
| DELETE | `/api/products/:id`   | admin | Delete a product |
| POST   | `/api/orders`         | —     | Place a manual/COD-style order `{ email, items: [{id, qty}] }` |
| GET    | `/api/orders`         | admin | List all orders |
| PATCH  | `/api/orders/:id`     | admin | Update order status |
| GET    | `/api/payments/config`      | —     | Check if Razorpay is configured |
| POST   | `/api/payments/create-order`| —     | Start a Razorpay payment for a cart |
| POST   | `/api/payments/verify`      | —     | Verify a completed Razorpay payment, finalize the order |
| POST   | `/api/admin/login`    | —     | `{ password }` → `{ token }` |
| POST   | `/api/admin/logout`   | admin | Invalidate the token |

Admin routes check an `x-admin-token` header against a token issued at login.
Tokens live in server memory, so they reset if the server restarts — fine for a
small single-operator store, not meant as production-grade auth.

## Known limitations (being upfront about these)

- **No real email sending.** The confirmation message is shown in the browser;
  no email actually goes out. Adding that means an email provider (Resend,
  Postmark, SendGrid, etc.) and an API key.
- **Simple auth.** Good enough for you to manage your own store; not
  suited to multiple staff accounts or public-facing user logins.
- **JSON-file storage.** Totally fine at small scale. If you outgrow it, swap
  `db.js` for a real database (Postgres via Railway/Render/Supabase are common
  free-tier options) — the route files wouldn't need to change much.
- **No refund flow.** Cancelling an order in the admin panel just changes its
  status label — it doesn't call Razorpay to actually refund the payment.
  That would need the Razorpay refunds API wired in separately.

## Putting this online (so people other than you can visit it)

Right now this only runs on your own machine. To make it a real, publicly
reachable website you need to host it somewhere. A few realistic options,
roughly easiest first:

- **Render.com** — free tier for small Node apps. Connect a GitHub repo, it
  detects `npm start`, done. Note: the free tier's disk isn't guaranteed to
  persist forever between deploys — fine while testing, but for a real store
  you'd add their persistent disk add-on or move to a proper database.
- **Railway.app** — similar to Render, also has a simple path to a persistent
  Postgres database if/when you outgrow the JSON file.
- **A basic VPS** (DigitalOcean, Hetzner, etc.) — more setup (you manage the
  server yourself), but the JSON file storage works exactly as-is since the
  disk is permanent.

Whichever you pick, you'd push this folder to a Git repository first — that's
the standard way these platforms pull in your code to run it.
