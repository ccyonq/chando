# Chando — Setup & GitHub Pages Deployment Guide

**Chando** (ฉัน + Do) is a photo-proof social command platform built with **React + Vite + Tailwind CSS + HashRouter** and backed by **Firebase v10+ (Auth, Cloud Firestore, and Storage)**.

---

## Step 1: Create Your Firebase Project & Enable Services

1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Name your project (for example, `chando-app`) and finish creation.
3. **Register a Web App:**
   - Click the Web icon (`</>`) on the Project Overview page.
   - Register the app (e.g., `chando-web`) and copy the generated `firebaseConfig` object.
4. **Enable Firebase Authentication:**
   - Navigate to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable:
     - **Google** (choose a support email and save).
     - **Email/Password** (enable the first toggle and save).
   - Under **Settings → Authorized domains**, click **Add domain** and add `<your-github-username>.github.io` (plus `localhost` for local dev).
5. **Create Cloud Firestore Database:**
   - Navigate to **Build → Firestore Database → Create database**.
   - Choose your preferred region and start in **Production mode**.
6. **Enable Firebase Storage:**
   - Navigate to **Build → Storage → Get started**.
   - Choose the same region and finish setup.

---

## Step 2: Paste Your `firebaseConfig`

Open `src/firebase/config.ts` and update the `MANUAL_FIREBASE_CONFIG` block:

```ts
const USE_MANUAL_CONFIG = true;

const MANUAL_FIREBASE_CONFIG = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
  messagingSenderId: "YOUR_MESSAGING_SENDER_ID",
  appId: "YOUR_APP_ID",
  firestoreDatabaseId: "(default)",
};
```

> **Safe Fallback Mode:** If you leave placeholder values in `MANUAL_FIREBASE_CONFIG`, Chando detects it automatically and runs cleanly in **Interactive Sandbox Mode** without crashing.

---

## Step 3: Deploy Security Rules (Firestore + Storage)

### A. Firestore Security Rules (`firestore.rules`)
Copy the entire contents of `/firestore.rules` from this repository into **Firebase Console → Firestore Database → Rules** and click **Publish**.

Key protections enforced server-side:
- **Zero Self-Posting:** `commanderUid != ownerUid` blocks profile owners from creating commands on their own feed.
- **Proof-Only Replies:** Only `proofImageUrl` is permitted when completing a command (`in_progress → completed`); text reply fields are rejected by strict `hasOnly()` key checks.
- **Anti-EXP Manipulation:** Users cannot edit `ownerExp`, `commanderExp`, or completion counters directly. `+10 Owner EXP` and `+5 Commander EXP` are only accepted when verified atomically (`existsAfter`) alongside a unique `commands/{id}/likes/{likerUid}` document where `likerUid != ownerUid`.
- **PII Isolation:** User email addresses live exclusively in `users_private/{uid}` with strict owner-only reads.

*(Please review and audit `firestore.rules` for your specific production requirements before opening broadly to public traffic.)*

### B. Firebase Storage Rules (`storage.rules`)
Copy `/storage.rules` into **Firebase Console → Storage → Rules** and click **Publish**. It restricts uploads to verified owners only, image MIME types (`jpeg`, `webp`, `png`), and strictly `<= 650KB` (matching our client-side HTML5 Canvas compressor targeting `< 600KB`).

---

## Step 4: Push to GitHub & Deploy Live on GitHub Pages

Chando uses **`HashRouter`** (`/#/username`) and Vite `base: './'`, so every profile URL (`https://<user>.github.io/<repo>/#/pleng_draws`) resolves cleanly with zero 404 errors on refresh.

1. Initialize Git and push your repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Chando app"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

2. Create `.github/workflows/deploy.yml` in your repo to build and deploy automatically on every push to `main`:
   ```yaml
   name: Deploy Chando to GitHub Pages

   on:
     push:
       branches: ["main"]
     workflow_dispatch:

   permissions:
     contents: read
     pages: write
     id-token: write

   concurrency:
     group: "pages"
     cancel-in-progress: false

   jobs:
     build:
       runs-on: ubuntu-latest
       steps:
         - name: Checkout
           uses: actions/checkout@v5
         - name: Setup Node.js
           uses: actions/setup-node@v5
           with:
             node-version: "24"
         - name: Setup Pages
           uses: actions/configure-pages@v5
         - name: Install dependencies
           run: |
             if [ -f package-lock.json ]; then
               npm ci --legacy-peer-deps
             else
               npm install --legacy-peer-deps
             fi
         - name: Build production bundle
           run: npm run build
         - name: Upload artifact
           uses: actions/upload-pages-artifact@v3
           with:
             path: ./dist

     deploy:
       environment:
         name: github-pages
         url: ${{ steps.deployment.outputs.page_url }}
       runs-on: ubuntu-latest
       needs: build
       steps:
         - name: Deploy to GitHub Pages
           id: deployment
           uses: actions/deploy-pages@v4
   ```

3. In your GitHub repository, go to **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**, and wait ~1 minute for your live site URL!
