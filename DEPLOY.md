# Deploying GIMLI Store Online (GitHub + Render)

This gets you a real public URL anyone can visit — no command line required
beyond what you've already done. Two parts: put the code on GitHub, then point
Render at it.

## Part A — Put the code on GitHub

1. **Create a GitHub account** at [github.com](https://github.com) if you don't
   have one (free).
2. **Download GitHub Desktop** from [desktop.github.com](https://desktop.github.com)
   and install it. This gives you a simple app instead of typing git commands.
3. Open GitHub Desktop and sign in with your GitHub account.
4. Go to **File → New Repository**.
   - Name: `gimli-store`
   - Local path: choose a folder (NOT your existing `Downloads\gimli-store` —
     pick a fresh empty location, e.g. `Documents\gimli-store`)
   - Leave "Initialize with README" checked.
   - Click **Create Repository**.
5. Now copy your project files into that new folder:
   - Open the new `Documents\gimli-store` folder in File Explorer.
   - Open your existing `Downloads\gimli-store` folder in another window.
   - Copy everything from `Downloads\gimli-store` **except** the
     `node_modules` folder (Render installs that itself — no need to upload it,
     and it's slow to upload).
   - Paste it into `Documents\gimli-store`, overwriting the README if asked.
6. Back in GitHub Desktop, you'll see a list of changed files on the left.
   Type a short summary like "Initial commit" in the box at the bottom left,
   then click **Commit to main**.
7. Click **Publish repository** at the top. Leave "Keep this code private"
   unchecked or checked, your choice — either works with Render. Click
   **Publish**.

Your code is now on GitHub. You can open [github.com](https://github.com), go
to your profile, and see the `gimli-store` repository there.

## Part B — Deploy it on Render

1. Go to [render.com](https://render.com) and sign up — easiest is "Sign up
   with GitHub" so it's already connected to your repos.
2. Click **New +** → **Web Service**.
3. Find and select your `gimli-store` repository, click **Connect**.
4. Fill in the settings:
   - **Name**: `gimli-store` (or anything — this becomes part of your URL)
   - **Region**: pick whichever is closest to you
   - **Branch**: `main`
   - **Build Command**: `npm install`
   - **Start Command**: `npm start`
   - **Instance Type**: Free
5. Scroll to **Environment Variables**, click **Add Environment Variable**:
   - Key: `ADMIN_PASSWORD`
   - Value: pick a real password (not `gimli-admin`) — this protects your
     admin panel once it's public.
6. Click **Create Web Service**.

Render will now build and start your app. This takes a couple of minutes —
you'll see a log stream. When it says something like `GIMLI store running at
http://localhost:10000`, it's live.

7. At the top of the Render page, you'll see your real public URL, something
   like `https://gimli-store.onrender.com`. That's your site — open it, and
   share it with anyone.

Your admin panel is at `https://gimli-store.onrender.com/admin.html`, using
the password you set in step 5.

## Important things to know about the free tier

- **The service sleeps after inactivity.** Render's free tier spins the app
  down after ~15 minutes with no visitors, and the first visit after that
  takes 30–60 seconds to wake back up. Fine for testing/sharing with friends;
  not ideal for a real storefront expecting instant loads — a paid tier
  removes this.
- **The product/order data can reset on redeploy.** Free tier storage isn't
  guaranteed to persist across deploys, since it's a shared, ephemeral
  filesystem. Your `data/db.json` starts with whatever was last pushed to
  GitHub. If you add/edit products or get orders in the admin panel, back
  them up occasionally, or move to Render's **paid persistent disk** add-on,
  or a proper hosted database, once this is a real store people are ordering
  from.

## Updating the site later

Whenever you change files locally: open GitHub Desktop, you'll see the
changes, commit them, and click **Push origin**. Render automatically
redeploys within a minute or two — no need to touch Render again.
