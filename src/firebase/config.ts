import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, Auth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import appletConfig from '../../firebase-applet-config.json';

/**
 * ============================================================================
 * CHANDO FIREBASE CONFIGURATION (GitHub Pages & AI Studio Ready)
 * ============================================================================
 *
 * When deploying Chando to your own Firebase project & GitHub Pages:
 * 1. Replace the placeholder values inside `MANUAL_FIREBASE_CONFIG` below with
 *    your Firebase Console -> Project Settings -> Web App config object.
 * 2. Set `USE_MANUAL_CONFIG = true` (or update `firebase-applet-config.json`).
 *
 * If keys are left empty or contain placeholder values like "YOUR_API_KEY",
 * Chando automatically enters Interactive Demo / Fallback Mode without crashing.
 */

const USE_MANUAL_CONFIG = false;

const MANUAL_FIREBASE_CONFIG = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
  firestoreDatabaseId: '(default)',
};

const activeRawConfig = USE_MANUAL_CONFIG ? MANUAL_FIREBASE_CONFIG : appletConfig;

function hasRealFirebaseKeys(cfg: { apiKey?: string; projectId?: string; appId?: string }): boolean {
  if (!cfg || !cfg.apiKey || !cfg.projectId || !cfg.appId) return false;
  const placeholders = ['YOUR_API_KEY', 'YOUR_PROJECT_ID', 'YOUR_APP_ID', 'remixed-project-id', ''];
  return (
    !placeholders.includes(cfg.apiKey.trim()) &&
    !placeholders.includes(cfg.projectId.trim()) &&
    !placeholders.includes(cfg.appId.trim())
  );
}

export const isFirebaseConfigured = hasRealFirebaseKeys(activeRawConfig);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

if (isFirebaseConfigured) {
  app = getApps().length > 0 ? getApps()[0] : initializeApp(activeRawConfig);
  auth = getAuth(app);
  const databaseId = activeRawConfig.firestoreDatabaseId || '(default)';
  db = databaseId === '(default)' ? getFirestore(app) : getFirestore(app, databaseId);
  storage = getStorage(app);

  // Startup connection validation to catch offline or misconfigured database IDs early
  (async function testConnection() {
    if (!db) return;
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
    } catch (error) {
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.error('Please check your Firebase configuration.');
      }
    }
  })();
}

export { app, auth, db, storage, googleProvider };
