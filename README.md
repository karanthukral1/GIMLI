# GIMLI Store — Full-Stack Version

A real Express backend behind the GIMLI storefront: products, cart, and checkout all
go through actual API calls, orders and stock are saved to disk, and there's a
password-protected admin panel to manage both.

## What's actually functional here

- **Storefront** (`/`) loads its products from `GET /api/products` — nothing is
  hardcoded in the HTML anymore.
- **Cart → Checkout** posts a real order to `POST /api/orders`. The server re-checks
  stock and re-calculates the price from its own catalog (never trusts numbers sent
  from the browser), decrements stock, and saves the order.
- **Admin panel** (`/admin.html`) is password-protected. From there you can:
  - See every order, with customer email, items, total, and a status dropdown
    (Pending / Fulfilled / Cancelled).
  - Add, edit, or delete products — changes show up on the storefront immediately.
- **Data persistence**: everything lives in `data/db.json`, a plain JSON file on
  disk. Orders and stock changes survive a server restart. No database server to
  install.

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
| POST   | `/api/orders`         | —     | Place an order `{ email, items: [{id, qty}] }` |
| GET    | `/api/orders`         | admin | List all orders |
| PATCH  | `/api/orders/:id`     | admin | Update order status |
| POST   | `/api/admin/login`    | —     | `{ password }` → `{ token }` |
| POST   | `/api/admin/logout`   | admin | Invalidate the token |

Admin routes check an `x-admin-token` header against a token issued at login.
Tokens live in server memory, so they reset if the server restarts — fine for a
small single-operator store, not meant as production-grade auth.

## Known limitations (being upfront about these)

- **No real payments.** Checkout creates an order record; it doesn't charge a
  card. Wiring up Stripe/Razorpay would be the next real step.
- **No real email sending.** The confirmation message is shown in the browser;
  no email actually goes out. Adding that means an email provider (Resend,
  Postmark, SendGrid, etc.) and an API key.
- **Simple auth.** Good enough for you to manage your own store; not
  suited to multiple staff accounts or public-facing user logins.
- **JSON-file storage.** Totally fine at small scale. If you outgrow it, swap
  `db.js` for a real database (Postgres via Railway/Render/Supabase are common
  free-tier options) — the route files wouldn't need to change much.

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
