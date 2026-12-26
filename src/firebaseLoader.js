/**
 * Loads the modular Firebase Web SDK from Google's CDN.
 *
 * The version is pinned so a future SDK release cannot silently change the
 * production site's behavior. Only App, Authentication, and Firestore are
 * loaded; Analytics and other Firebase products are intentionally omitted.
 */

const FIREBASE_SDK_VERSION = '13.4.0';
const FIREBASE_CDN_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let modulesPromise = null;

export function loadFirebaseModules() {
  if (!modulesPromise) {
    modulesPromise = Promise.all([
      import(`${FIREBASE_CDN_BASE}/firebase-app.js`),
      import(`${FIREBASE_CDN_BASE}/firebase-auth.js`),
      import(`${FIREBASE_CDN_BASE}/firebase-firestore.js`),
    ])
      .then(([app, auth, firestore]) => ({ app, auth, firestore }))
      .catch((error) => {
        // Allow a later retry after a transient CDN/network failure.
        modulesPromise = null;
        throw error;
      });
  }

  return modulesPromise;
}
