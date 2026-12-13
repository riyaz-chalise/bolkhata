# Deploying BolKhata to Firebase Hosting

BolKhata is pre-configured for Firebase project `pristine-gecko-klhpf` (`firebase.json` + `.firebaserc`).

## Deploy in 3 Commands
1. Authenticate Firebase CLI with your Google account:
   ```bash
   firebase login
   ```
2. Build the production frontend bundle:
   ```bash
   npm run build
   ```
3. Deploy to Firebase Hosting (`https://pristine-gecko-klhpf.web.app`):
   ```bash
   firebase deploy --only hosting
   ```

## Backend API & Authentication Notes
- `src/lib/firebase.ts` automatically routes `/api/*` calls to the hosted BolKhata backend when accessed from `*.web.app` or `*.firebaseapp.com`.
- Make sure your AI Studio app is **Published** so the shared backend URL stays live, and ensure `pristine-gecko-klhpf.web.app` and `pristine-gecko-klhpf.firebaseapp.com` remain listed under **Firebase Console -> Authentication -> Settings -> Authorized domains**.
