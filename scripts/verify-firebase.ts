import { isFirebaseConfigured, initFirebaseAdmin } from '../apps/api/src/config/firebase.js';

console.log('Firebase configured:', isFirebaseConfigured());
initFirebaseAdmin();
console.log('Firebase Admin initialized successfully');
