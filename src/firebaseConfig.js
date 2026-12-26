/**
 * Public Firebase Web configuration for the production Pickle Invite Relay
 * Pool. Firebase Web API keys identify the project; they are not private
 * credentials. Access is controlled by Firebase Authentication, Firestore
 * Security Rules, API restrictions, and App Check where enabled.
 *
 * Forks should replace this object with their own Firebase project config.
 */
export const FIREBASE_CONFIG = Object.freeze({
  apiKey: 'AIzaSyAZ2nc0QV88YzdchSmDszPbYLxk6xxwego',
  authDomain: 'pickle-invite-relay.firebaseapp.com',
  projectId: 'pickle-invite-relay',
  storageBucket: 'pickle-invite-relay.firebasestorage.app',
  messagingSenderId: '668853164491',
  appId: '1:668853164491:web:4a0a104d033cf5290f3e4e',
});
