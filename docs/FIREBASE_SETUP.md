# Firebase Setup — AegisRoute

## 1. Create Firebase project

1. Open [Firebase Console](https://console.firebase.google.com/)
2. Create a project (enable Google Analytics optional)
3. Enable **Authentication** providers:
   - Google
   - Email link / passwordless (Email OTP if using Identity Platform)

## 2. Register web app

1. Project settings → General → Add app → Web
2. Copy config into frontend env:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_APP_ID=
```

## 3. Service account (API)

1. Project settings → Service accounts → Generate new private key
2. Set backend env (never commit):

```env
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n...\n-----END PRIVATE KEY-----\n"
```

## 4. Firestore

1. Create Firestore database (production mode)
2. Deploy rules and indexes from repo root:

```bash
firebase deploy --only firestore:rules,firestore:indexes
```

Collections used:

- `users` — server-managed via Admin SDK (client read-only)
- `saved_places`
- `recent_searches`

## 5. Email sign-in

1. Authentication → Sign-in method → Email/Password → enable **Email link (passwordless)**
2. Add authorized domains: `localhost`, your production domain
3. Action URL for email links: `https://your-domain/auth/finish`

## 6. Docker

Rebuild API and frontend after setting env vars. Frontend volume mounts source but `node_modules` is image-bound — rebuild when adding `firebase` packages:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml build api frontend
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

## 7. Security checklist

- Firestore rules deployed — `users` collection is **read-only** for clients (prevents role escalation)
- Firebase Admin key only on API server
- `CORS_ORIGIN` set to explicit frontend URL in production/staging (wildcard forbidden)
- General API rate-limited (60 / min / IP) with `Retry-After` headers
- Firebase sign-in rate limiting handled by Firebase Auth (client-side)
- Production/staging startup fails without Firebase env vars
- WebSocket auth uses Firebase ID tokens (not legacy JWT)
- Roles enforced from Firebase custom claims — never from client-writable Firestore fields
- Request body size capped at 256 KB

## 8. Role management

User roles (`user`, `municipal_admin`, `system_admin`) are set via Firebase custom claims using the Admin SDK. Clients cannot self-assign roles. Firestore `users` documents are written only by the API server.
