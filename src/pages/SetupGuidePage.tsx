import { useState } from 'react';
import { Check, Copy, Database, Globe, Shield } from 'lucide-react';
import { useChando } from '../context/ChandoContext';

const STORAGE_RULES_SNIPPET = `rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /{allPaths=**} { allow read, write: if false; }

    function isVerifiedOwner(uid) {
      return request.auth != null &&
        request.auth.token.email_verified == true &&
        request.auth.uid == uid;
    }

    function isValidCompressedImage() {
      return request.resource != null &&
        request.resource.size > 0 &&
        request.resource.size <= 350 * 1024 &&
        request.resource.contentType.matches('^image/(jpeg|webp|png)$');
    }

    match /avatars/{uid}/{fileName} {
      allow read: if true;
      allow write: if isVerifiedOwner(uid) && isValidCompressedImage();
      allow delete: if isVerifiedOwner(uid);
    }

    match /hall_of_fame/{uid}/{slotFile} {
      allow read: if true;
      allow write: if isVerifiedOwner(uid) && isValidCompressedImage();
      allow delete: if isVerifiedOwner(uid);
    }

    match /proofs/{ownerUid}/{commandId}/{fileName} {
      allow read: if true;
      allow write: if isVerifiedOwner(ownerUid) && isValidCompressedImage();
      allow delete: if isVerifiedOwner(ownerUid);
    }
  }
}`;

const CONFIG_SNIPPET = `// File: src/firebase/config.ts
const USE_MANUAL_CONFIG = true;

const MANUAL_FIREBASE_CONFIG = {
  apiKey: "PASTE_YOUR_API_KEY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.firebasestorage.app",
  messagingSenderId: "1234567890",
  appId: "1:1234567890:web:abcdef",
  firestoreDatabaseId: "(default)",
};`;

const GH_PAGES_WORKFLOW = `npm run build
# Deploy dist/ to GitHub Pages via gh-pages branch or GitHub Actions
# HashRouter URLs like https://<user>.github.io/<repo>/#/pleng_draws work with zero 404s.`;

export function SetupGuidePage() {
  const { firebaseReady, isDemoMode, enterDemoMode } = useChando();
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="divide-y divide-[#2F3336]">
      <header className="px-4 py-5 space-y-2">
        <h1 className="text-xl font-display font-extrabold text-[#E7E9EA]">
          Firebase & GitHub Pages Guide
        </h1>
        <p className="text-sm text-[#71767B] leading-relaxed">
          Full setup instructions are saved in <code className="font-mono text-[#E7E9EA]">SETUP_AND_DEPLOY.md</code>, along with hardened <code className="font-mono text-[#E7E9EA]">firestore.rules</code> and <code className="font-mono text-[#E7E9EA]">storage.rules</code> in your repository root.
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-3 text-xs text-[#71767B]">
          <span>
            Connection: <strong className="text-[#E7E9EA]">{firebaseReady ? 'Firebase Connected' : 'Fallback Demo Mode'}</strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Routing: <strong className="text-[#E7E9EA]">HashRouter (#/username)</strong>
          </span>
          {!isDemoMode && (
            <>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => enterDemoMode('demo_pleng')}
                className="text-[#D4FF2A] hover:underline font-medium"
              >
                Open Sandbox Mode
              </button>
            </>
          )}
        </div>
      </header>

      <section className="px-4 py-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-display font-bold text-[#E7E9EA]">
          <Database className="w-4 h-4 text-[#D4FF2A]" />
          <h2>01. Paste Your Firebase Config</h2>
        </div>
        <p className="text-xs text-[#71767B] leading-relaxed">
          In the Firebase Console, enable <strong className="text-[#E7E9EA]">Authentication</strong> (Google & Email/Password), <strong className="text-[#E7E9EA]">Cloud Firestore</strong>, and <strong className="text-[#E7E9EA]">Storage</strong>. Then paste your web config in <code className="font-mono text-[#E7E9EA]">src/firebase/config.ts</code>:
        </p>
        <div className="relative rounded-2xl border border-[#2F3336] bg-[#0D0F12] overflow-hidden">
          <button
            type="button"
            onClick={() => copyText('config', CONFIG_SNIPPET)}
            className="absolute top-2.5 right-2.5 min-h-[34px] px-3 rounded-lg bg-[#16181C] border border-[#2F3336] text-xs text-[#E7E9EA] hover:border-[#D4FF2A] inline-flex items-center gap-1.5"
          >
            {copiedKey === 'config' ? <Check className="w-3.5 h-3.5 text-[#00BA7C]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'config' ? 'Copied' : 'Copy'}
          </button>
          <pre className="p-4 pt-12 text-xs font-mono text-[#E7E9EA] overflow-x-auto leading-relaxed">
            {CONFIG_SNIPPET}
          </pre>
        </div>
      </section>

      <section className="px-4 py-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-display font-bold text-[#E7E9EA]">
          <Shield className="w-4 h-4 text-[#D4FF2A]" />
          <h2>02. Deploy Firestore & Storage Security Rules</h2>
        </div>
        <p className="text-xs text-[#71767B] leading-relaxed">
          Copy the root <code className="font-mono text-[#E7E9EA]">firestore.rules</code> into Firestore Rules (enforces zero self-posting, proof-only replies, atomic +10/+5 EXP anti-tampering, and PII isolation) and paste <code className="font-mono text-[#E7E9EA]">storage.rules</code> into Firebase Storage Rules:
        </p>
        <div className="relative rounded-2xl border border-[#2F3336] bg-[#0D0F12] overflow-hidden">
          <button
            type="button"
            onClick={() => copyText('storage', STORAGE_RULES_SNIPPET)}
            className="absolute top-2.5 right-2.5 min-h-[34px] px-3 rounded-lg bg-[#16181C] border border-[#2F3336] text-xs text-[#E7E9EA] hover:border-[#D4FF2A] inline-flex items-center gap-1.5"
          >
            {copiedKey === 'storage' ? <Check className="w-3.5 h-3.5 text-[#00BA7C]" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedKey === 'storage' ? 'Copied' : 'Copy'}
          </button>
          <pre className="p-4 pt-12 text-xs font-mono text-[#E7E9EA] overflow-x-auto leading-relaxed">
            {STORAGE_RULES_SNIPPET}
          </pre>
        </div>
      </section>

      <section className="px-4 py-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-display font-bold text-[#E7E9EA]">
          <Globe className="w-4 h-4 text-[#D4FF2A]" />
          <h2>03. Deploy Live on GitHub Pages</h2>
        </div>
        <p className="text-xs text-[#71767B] leading-relaxed">
          Add your GitHub Pages domain (<code className="font-mono text-[#E7E9EA]">username.github.io</code>) under Firebase Auth &rarr; Settings &rarr; Authorized Domains, then push to GitHub. Vite is pre-configured with <code className="font-mono text-[#E7E9EA]">base: &apos;./&apos;</code> and <code className="font-mono text-[#E7E9EA]">HashRouter</code> so <code className="font-mono text-[#E7E9EA]">/#/username</code> links work cleanly.
        </p>
        <pre className="p-4 rounded-2xl border border-[#2F3336] bg-[#0D0F12] text-xs font-mono text-[#E7E9EA] overflow-x-auto leading-relaxed">
          {GH_PAGES_WORKFLOW}
        </pre>
      </section>
    </div>
  );
}
