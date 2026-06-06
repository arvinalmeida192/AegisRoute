import { existsSync, readFileSync } from 'fs';
import { resolve } from 'path';

import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getAuth, type Auth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';

import { isTest, requiresStrictSecurity } from './env.js';

export interface FirebaseConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

let firebaseApp: App | null = null;
let firebaseAuth: Auth | null = null;
let firestore: Firestore | null = null;

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

function resolveServiceAccountPath(): string | null {
  const raw = process.env['FIREBASE_SERVICE_ACCOUNT_PATH']?.trim();
  if (!raw) return null;

  const candidates = [
    resolve(process.cwd(), raw),
    resolve(process.cwd(), '../../', raw),
    resolve(process.cwd(), '../../../', raw),
  ];

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function getFirebaseConfigFromServiceAccountFile(): FirebaseConfig | null {
  const filePath = resolveServiceAccountPath();
  if (!filePath) return null;

  const parsed = JSON.parse(readFileSync(filePath, 'utf8')) as ServiceAccountJson;
  const projectId = parsed.project_id?.trim();
  const clientEmail = parsed.client_email?.trim();
  const privateKey = parsed.private_key;

  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey };
}

export function getFirebaseConfigFromEnv(): FirebaseConfig | null {
  const fromFile = getFirebaseConfigFromServiceAccountFile();
  if (fromFile) return fromFile;

  const projectId = process.env['FIREBASE_PROJECT_ID']?.trim();
  const clientEmail = process.env['FIREBASE_CLIENT_EMAIL']?.trim();
  const privateKeyRaw = process.env['FIREBASE_PRIVATE_KEY'];

  if (!projectId || !clientEmail || !privateKeyRaw) return null;

  const privateKey = privateKeyRaw.replace(/\\n/g, '\n');
  if (!privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new Error('FIREBASE_PRIVATE_KEY is invalid — expected PEM format');
  }

  return { projectId, clientEmail, privateKey };
}

export function isFirebaseConfigured(): boolean {
  try {
    return getFirebaseConfigFromEnv() !== null;
  } catch {
    return false;
  }
}

export function initFirebaseAdmin(): App {
  if (firebaseApp) return firebaseApp;

  const config = getFirebaseConfigFromEnv();
  if (!config) {
    throw new Error(
      'Firebase Admin is not configured — set FIREBASE_SERVICE_ACCOUNT_PATH or FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY',
    );
  }

  firebaseApp = getApps().length > 0
    ? getApps()[0]!
    : initializeApp({
        credential: cert({
          projectId: config.projectId,
          clientEmail: config.clientEmail,
          privateKey: config.privateKey,
        }),
        projectId: config.projectId,
      });

  firebaseAuth = getAuth(firebaseApp);
  firestore = getFirestore(firebaseApp);
  return firebaseApp;
}

export function getFirebaseAuth(): Auth {
  if (!firebaseAuth) initFirebaseAdmin();
  return firebaseAuth!;
}

export function getFirestoreDb(): Firestore {
  if (!firestore) initFirebaseAdmin();
  return firestore!;
}

export function assertFirebaseProductionConfig(): void {
  if (!requiresStrictSecurity() || isTest()) return;
  if (!isFirebaseConfigured()) {
    throw new Error('Firebase Admin configuration is required in production/staging');
  }
  initFirebaseAdmin();
}
