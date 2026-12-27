import { API_BASE_URL, ENDPOINTS, USE_MOCK_DATA } from './apiConfig';
import { apiClient, ApiError } from './apiClient';

/**
 * Normalizes a user object returned by GET /api/auth/me into a consistent shape.
 * Supports common backend envelopes: { user }, { data: { user } }, { data }, or flat user.
 * Never fabricates identity or reads client-side secrets.
 */
function normalizeUser(payload) {
  if (!payload || typeof payload !== 'object') return null;

  const candidate =
    payload.user ??
    payload.data?.user ??
    payload.data ??
    payload;

  if (!candidate || typeof candidate !== 'object') return null;

  // Treat { authenticated: false } as signed out
  if (candidate.authenticated === false || payload.authenticated === false) {
    return null;
  }

  const email = candidate.email || candidate.emailAddress || null;
  const name =
    candidate.name ||
    candidate.displayName ||
    candidate.display_name ||
    candidate.fullName ||
    candidate.full_name ||
    (email ? email.split('@')[0] : null);
  const id = candidate.id || candidate.user_id || candidate.sub || null;
  const avatarUrl =
    candidate.avatarUrl ||
    candidate.avatar_url ||
    candidate.picture ||
    candidate.photoURL ||
    candidate.photo_url ||
    candidate.avatar ||
    null;

  if (!id && !email && !name) {
    return null;
  }

  return {
    id,
    name: name || 'AutoPath User',
    email: email || '',
    avatarUrl: typeof avatarUrl === 'string' && avatarUrl.trim() ? avatarUrl.trim() : null,
  };
}

/**
 * Normalizes the backend auth configuration / feature-flag response.
 * Defaults to requireContributionAuth = false so anonymous contributions stay enabled
 * unless the backend explicitly reports authentication is required.
 */
function normalizeAuthConfig(payload) {
  if (!payload || typeof payload !== 'object') {
    return { requireContributionAuth: false, googleAuthEnabled: true };
  }

  const source = payload.data && typeof payload.data === 'object' ? payload.data : payload;

  const rawRequireFlag =
    source.requireAuthForContributions ??
    source.requireContributionAuth ??
    source.contributionAuthRequired ??
    source.require_auth_for_contributions ??
    source.contribution_auth_required ??
    source.auth_required_for_contributions ??
    source.contributions?.requireAuth ??
    source.features?.requireAuthForContributions ??
    source.features?.contributionAuthRequired ??
    source.features?.requireContributionAuth;

  const rawGoogleFlag =
    source.googleAuthEnabled ??
    source.google_auth_enabled ??
    source.googleEnabled ??
    source.features?.googleAuthEnabled;

  return {
    requireContributionAuth: rawRequireFlag === true || rawRequireFlag === 'true',
    googleAuthEnabled: rawGoogleFlag !== false,
  };
}

/**
 * Builds the backend Google OAuth initiation URL for full-page redirect.
 * The backend owns Google OAuth credentials, state validation, and HttpOnly session cookies.
 */
export function buildGoogleSignInUrl(returnUrl) {
  const base = API_BASE_URL.replace(/\/+$/, '');
  const path = ENDPOINTS.authGoogle.startsWith('/') ? ENDPOINTS.authGoogle : `/${ENDPOINTS.authGoogle}`;
  const target = new URL(`${base}${path}`, window.location.origin);

  if (returnUrl) {
    target.searchParams.set('redirect', returnUrl);
  }

  return target.toString();
}

/**
 * Returns a clean version of the current URL without temporary auth callback params.
 */
export function getCleanReturnUrl(returnTab = null) {
  const url = new URL(window.location.href);
  ['auth', 'auth_status', 'auth_error', 'error', 'error_description'].forEach((param) => {
    url.searchParams.delete(param);
  });
  if (returnTab) {
    url.searchParams.set('tab', returnTab);
  }
  return url.toString();
}

/**
 * Reads and clears any OAuth callback status/error query parameters placed by the backend redirect.
 * Returns null if no callback signal is present.
 */
export function consumeAuthCallbackParams() {
  if (typeof window === 'undefined') return null;

  const url = new URL(window.location.href);
  const auth = url.searchParams.get('auth') || url.searchParams.get('auth_status');
  const error = url.searchParams.get('auth_error') || url.searchParams.get('error');
  const errorDescription = url.searchParams.get('error_description');

  if (!auth && !error) return null;

  // Strip temporary callback parameters so reloads don't replay the notice
  ['auth', 'auth_status', 'auth_error', 'error', 'error_description'].forEach((param) => {
    url.searchParams.delete(param);
  });
  window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);

  const normalizedError = (error || '').toLowerCase();
  const normalizedAuth = (auth || '').toLowerCase();

  if (
    normalizedError === 'access_denied' ||
    normalizedError === 'cancelled' ||
    normalizedError === 'canceled' ||
    normalizedAuth === 'cancelled' ||
    normalizedAuth === 'canceled'
  ) {
    return { type: 'cancelled', message: errorDescription || null };
  }

  if (
    normalizedError === 'session_expired' ||
    normalizedAuth === 'expired'
  ) {
    return { type: 'expired', message: errorDescription || null };
  }

  if (error || normalizedAuth === 'error' || normalizedAuth === 'failed') {
    return { type: 'error', message: errorDescription || null };
  }

  if (normalizedAuth === 'success' || normalizedAuth === 'signed_in') {
    return { type: 'success', message: null };
  }

  return null;
}

/**
 * Public frontend authentication service.
 * Communicates strictly with the external AutoPath backend using HttpOnly session cookies.
 */
export const authService = {
  /**
   * Restores current signed-in user from GET /api/auth/me.
   * Returns { user, error, unauthenticated, status }.
   */
  async getCurrentUser() {
    if (USE_MOCK_DATA) {
      return { user: null, error: null, unauthenticated: true, status: 200 };
    }

    try {
      const response = await apiClient.get(ENDPOINTS.authMe);
      const user = normalizeUser(response);
      return { user, error: null, unauthenticated: !user, status: 200 };
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
        return {
          user: null,
          error: null,
          unauthenticated: true,
          status: err.status,
        };
      }

      return {
        user: null,
        error: err.message || 'Unable to verify sign-in status.',
        unauthenticated: true,
        status: err.status || 0,
      };
    }
  },

  /**
   * Reads backend auth configuration / feature flags from GET /api/auth/config.
   * Safely defaults to anonymous contribution enabled when endpoint is absent or unreachable.
   */
  async getAuthConfig() {
    if (USE_MOCK_DATA) {
      return {
        requireContributionAuth: false,
        googleAuthEnabled: true,
        loaded: true,
      };
    }

    try {
      const response = await apiClient.get(ENDPOINTS.authConfig);
      return {
        ...normalizeAuthConfig(response),
        loaded: true,
      };
    } catch {
      return {
        requireContributionAuth: false,
        googleAuthEnabled: true,
        loaded: false,
      };
    }
  },

  /**
   * Starts Google OAuth via full-page redirect to the backend endpoint.
   */
  startGoogleSignIn(returnUrl = getCleanReturnUrl()) {
    const url = buildGoogleSignInUrl(returnUrl);
    window.location.assign(url);
  },

  /**
   * Ends the backend-managed HttpOnly session via POST /api/auth/logout.
   */
  async signOut() {
    if (USE_MOCK_DATA) {
      return { success: true };
    }

    try {
      await apiClient.post(ENDPOINTS.authLogout, {});
      return { success: true };
    } catch (err) {
      // If session is already gone/expired, treat sign-out locally as completed
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        return { success: true, alreadySignedOut: true };
      }
      return {
        success: false,
        error: err.message || 'Unable to sign out right now. Please try again.',
        status: err.status || 0,
      };
    }
  },
};
