# Chando — Setup & Deployment Guide (Vercel + Cloudflare R2 + Firebase)

**Chando** (ฉัน + Do) is a photo-proof social command platform built with **React + Vite + Tailwind CSS + HashRouter**, backed by **Firebase (Auth & Cloud Firestore)** and **Cloudflare R2** for image storage via `/api/upload-image`.

---

## Step 1: Create Your Firebase Project (Auth + Firestore)

1. Go to the [Firebase Console](https://console.firebase.google.com/) and click **Add project**.
2. Register a **Web App** (`</>`) and copy the `firebaseConfig` object if you are using your own Firebase project.
3. **Enable Firebase Authentication:**
   - Navigate to **Build → Authentication → Get started**.
   - Under **Sign-in method**, enable **Google** and **Email/Password**.
   - Under **Settings → Authorized domains**, add your Vercel domain (e.g. `chando-me.vercel.app`) and `localhost`.
4. **Create Cloud Firestore Database & Publish Rules:**
   - Navigate to **Build → Firestore Database → Create database**.
   - Copy `/firestore.rules` into **Firestore Database → Rules** and click **Publish**.

*(Note: Firebase Storage is no longer required—all avatars and proof photos upload to Cloudflare R2.)*

---

## Step 2: Set Up Cloudflare R2 (10 GB Free, $0 Egress)

1. Log into the [Cloudflare Dashboard](https://dash.cloudflare.com/) and open **R2 Object Storage**.
2. Click **Create bucket** (e.g., name it `chando-media`, Location: Automatic).
3. **Enable Public Read Access:**
   - Open your bucket → **Settings → Public Development URL** (or **Custom Domains**).
   - Enable the **Public Development URL** (it looks like `https://pub-xxxxxxxxxxxxxxxx.r2.dev`) and copy it—this is your `R2_PUBLIC_URL`.
4. **Add CORS Policy (Required for Story Share Cards):**
   - Inside your bucket → **Settings → CORS Policy**, click **Edit CORS policy** and paste:
     ```json
     [
       {
         "AllowedOrigins": ["*"],
         "AllowedMethods": ["GET", "HEAD"],
         "AllowedHeaders": ["*"],
         "MaxAgeSeconds": 86400
       }
     ]
     ```
   - Save the CORS policy so `<canvas>` Story Share Card exports can read public R2 images cleanly.
5. **Create an R2 API Token:**
   - Go back to **R2 Object Storage → Manage R2 API Tokens → Create API token**.
   - Permissions: **Object Read & Write**.
   - Scope: **Apply to specific buckets only** → select `chando-media` (recommended).
   - Copy your **Account ID**, **Access Key ID**, and **Secret Access Key**.

---

## Step 3: Add Environment Variables in Vercel (or `.env` Locally)

In your **Vercel Dashboard → Project → Settings → Environment Variables**, add:

| Variable | Example Value |
| --- | --- |
| `R2_ACCOUNT_ID` | `your_cloudflare_account_id` |
| `R2_ACCESS_KEY_ID` | `your_r2_access_key_id` |
| `R2_SECRET_ACCESS_KEY` | `your_r2_secret_access_key` |
| `R2_BUCKET_NAME` | `chando-media` |
| `R2_PUBLIC_URL` | `https://pub-xxxxxxxxxxxxxxxx.r2.dev` |
| `FIREBASE_PROJECT_ID` | `gen-lang-client-0490679108` *(match your Firebase projectId)* |

> **Important:** After saving environment variables in Vercel, trigger a **Redeploy** so the `/api/upload-image` serverless function picks them up.

---

## How Uploads & Security Work

- Client-side compression resizes photos up to **1800px** (`< 800 KB` WebP/JPEG) before uploading.
- The browser sends the compressed image plus the user's Firebase ID token (`Authorization: Bearer <token>`) to `/api/upload-image`.
- `/api/upload-image` cryptographically verifies the Firebase JWT (`RS256`, audience, issuer, expiry, and `email_verified === true`), checks image magic bytes (JPEG/PNG/WebP) and size (`<= 1 MB`), constructs a safe object key server-side from the verified `uid`, and signs an AWS SigV4 `PUT` directly to your private R2 bucket.
- Your R2 credentials stay strictly on the server and are never bundled into client JavaScript.
