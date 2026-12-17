import Constants from 'expo-constants';

// ---------------------------------------------------------------------------
// BASE_URL: the ONLY place the server address is written.
//
// On a phone, "localhost" means the phone itself, so the app must use the
// laptop's Wi-Fi IP address. Expo already knows that IP (it is the address
// in the QR code), so we read it from there automatically.
//
// If it ever does not work, type your laptop's IP here instead, e.g.
//   const MANUAL_BASE_URL = 'http://192.168.1.15:5000/api';
// (Android emulator: 'http://10.0.2.2:5000/api')
// ---------------------------------------------------------------------------
// Development uses the server on this machine (or the Expo host on a phone).
// Production builds use the deployed API.
const PRODUCTION_BASE_URL = 'https://dastarkhwan-sikander-9315.netlify.app/api';

const SERVER_PORT = 5000;
const expoHost = Constants.expoConfig?.hostUri?.split(':')[0]; // e.g. "192.168.1.15"
const localBaseUrl = `http://${expoHost || 'localhost'}:${SERVER_PORT}/api`;
export const BASE_URL = __DEV__ ? localBaseUrl : PRODUCTION_BASE_URL;

// The JWT token of the logged-in user. AuthContext sets it after login.
let authToken = null;
export function setAuthToken(token) {
  authToken = token;
}

// Called when the server says our token is no longer valid (401), e.g. after
// the demo server restarted. AuthContext uses it to log the user out.
let onUnauthorized = null;
export function setUnauthorizedHandler(handler) {
  onUnauthorized = handler;
}

// Sends a request to the server and returns the JSON answer.
//   api('/menu')
//   api('/orders', { method: 'POST', body: { ... } })
// Adds the JSON header and the token, and throws an Error with the
// server's own message when the request fails.
export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;

  let response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (networkError) {
    // fetch only throws when the server could not be reached at all.
    throw new Error(
      `Cannot reach the server at ${BASE_URL}. Is it running (npm run dev) and are the phone and laptop on the same Wi-Fi?`
    );
  }

  const data = await response.json().catch(() => null);
  if (!response.ok) {
    if (response.status === 401 && authToken && onUnauthorized) {
      onUnauthorized(); // session is dead -> back to the login screen
    }
    const error = new Error((data && data.message) || `Request failed (${response.status})`);
    error.status = response.status;
    throw error;
  }
  return data;
}

export default api;
