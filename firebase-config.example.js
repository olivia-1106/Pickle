/**
 * Reference shape for a fork's Firebase Web configuration.
 *
 * The production site does not load this file. Its public configuration lives
 * in `src/firebaseConfig.js`, and `src/firebaseLoader.js` loads the modular
 * Firebase SDK from Google's CDN.
 *
 * To run an isolated copy:
 * 1. Create your own Firebase project and Web app.
 * 2. Enable Anonymous Authentication.
 * 3. Create Cloud Firestore in production/locked mode.
 * 4. Deploy `firestore.rules`.
 * 5. Replace the object in `src/firebaseConfig.js` with your Web config.
 * 6. Add your hostname to Authentication authorized domains.
 *
 * Never commit service-account keys or other private credentials.
 */

window.__PICKLE_FIREBASE_CONFIG_EXAMPLE__ = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
};
