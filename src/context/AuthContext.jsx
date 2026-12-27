import React, { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react';
import { authService, consumeAuthCallbackParams, getCleanReturnUrl } from '../services/authService';

const AuthContext = createContext(null);
const POST_AUTH_TAB_STORAGE_KEY = 'autopath_post_auth_tab';

function consumePostAuthTab() {
  if (typeof window === 'undefined') return null;
  const url = new URL(window.location.href);
  const tabFromUrl = url.searchParams.get('tab');
  if (tabFromUrl) {
    url.searchParams.delete('tab');
    window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
  }
  const tabFromStorage = sessionStorage.getItem(POST_AUTH_TAB_STORAGE_KEY);
  sessionStorage.removeItem(POST_AUTH_TAB_STORAGE_KEY);
  const target = tabFromUrl || tabFromStorage;
  return target === 'contribute' || target === 'search' || target === 'map' ? target : null;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isAuthLoading, setIsAuthLoading] = useState(true);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);

  // Backend-driven feature flag: defaults to false so anonymous contributions remain enabled
  const [requireContributionAuth, setRequireContributionAuth] = useState(false);
  const [googleAuthEnabled, setGoogleAuthEnabled] = useState(true);
  const [authConfigStatus, setAuthConfigStatus] = useState('loading'); // 'loading' | 'loaded' | 'error'

  // Structured notice: { type: 'cancelled' | 'expired' | 'error' | 'signout_error', message?: string | null }
  const [authNotice, setAuthNotice] = useState(null);
  const [postAuthTab, setPostAuthTab] = useState(null);

  const hadAuthenticatedUserRef = useRef(false);

  useEffect(() => {
    hadAuthenticatedUserRef.current = Boolean(user);
  }, [user]);

  const refreshSession = useCallback(async ({ silent = true } = {}) => {
    const result = await authService.getCurrentUser();
    setUser(result.user);

    if (!result.user && hadAuthenticatedUserRef.current && result.status === 401) {
      setAuthNotice({ type: 'expired', message: null });
    } else if (result.error && !silent) {
      setAuthNotice({ type: 'error', message: result.error });
    }

    return result;
  }, []);

  const refreshAuthConfig = useCallback(async () => {
    setAuthConfigStatus('loading');
    const config = await authService.getAuthConfig();
    setRequireContributionAuth(Boolean(config.requireContributionAuth));
    setGoogleAuthEnabled(config.googleAuthEnabled !== false);
    setAuthConfigStatus(config.loaded ? 'loaded' : 'error');
    return config;
  }, []);

  // Restore session & feature flag on app startup, and process any OAuth callback query params
  useEffect(() => {
    let isMounted = true;

    async function bootstrapAuth() {
      const callback = consumeAuthCallbackParams();
      const restoredTab = consumePostAuthTab();

      const [meResult, configResult] = await Promise.all([
        authService.getCurrentUser(),
        authService.getAuthConfig(),
      ]);

      if (!isMounted) return;

      setUser(meResult.user);
      setRequireContributionAuth(Boolean(configResult.requireContributionAuth));
      setGoogleAuthEnabled(configResult.googleAuthEnabled !== false);
      setAuthConfigStatus(configResult.loaded ? 'loaded' : 'error');

      if (restoredTab) {
        setPostAuthTab(restoredTab);
      }

      if (callback) {
        if (callback.type === 'cancelled' || callback.type === 'expired' || callback.type === 'error') {
          setAuthNotice({ type: callback.type, message: callback.message });
          if (restoredTab !== 'contribute') {
            setIsAccountMenuOpen(true);
          }
        } else if (callback.type === 'success') {
          setAuthNotice(null);
        }
      }

      setIsAuthLoading(false);
    }

    bootstrapAuth();

    // Reset redirecting state if user navigates back from Google via browser bfcache
    const handlePageShow = (event) => {
      if (event.persisted) {
        setIsSigningIn(false);
      }
    };
    window.addEventListener('pageshow', handlePageShow);

    return () => {
      isMounted = false;
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  // Initiate Google OAuth via backend redirect
  const signInWithGoogle = useCallback((optionsOrReturnUrl) => {
    const options =
      typeof optionsOrReturnUrl === 'string'
        ? { returnUrl: optionsOrReturnUrl }
        : (optionsOrReturnUrl || {});

    if (!googleAuthEnabled) {
      setAuthNotice({ type: 'unavailable', message: null });
      if (options.returnTab !== 'contribute') {
        setIsAccountMenuOpen(true);
      }
      return;
    }

    setAuthNotice(null);
    setIsSigningIn(true);

    if (options.returnTab) {
      sessionStorage.setItem(POST_AUTH_TAB_STORAGE_KEY, options.returnTab);
    } else {
      sessionStorage.removeItem(POST_AUTH_TAB_STORAGE_KEY);
    }

    try {
      const targetReturnUrl = options.returnUrl || getCleanReturnUrl(options.returnTab || null);
      authService.startGoogleSignIn(targetReturnUrl);
    } catch (err) {
      setIsSigningIn(false);
      setAuthNotice({ type: 'error', message: err?.message || null });
    }
  }, [googleAuthEnabled]);

  const clearPostAuthTab = useCallback(() => {
    setPostAuthTab(null);
  }, []);

  // Sign out via backend HttpOnly cookie clearing
  const signOut = useCallback(async () => {
    setIsSigningOut(true);
    setAuthNotice(null);

    const res = await authService.signOut();
    setIsSigningOut(false);

    if (res.success) {
      setUser(null);
      setIsAccountMenuOpen(false);
    } else {
      setAuthNotice({ type: 'signout_error', message: res.error || null });
    }

    return res;
  }, []);

  // Called when the backend authoritatively rejects an action with 401/403 auth-required
  const handleBackendAuthRequired = useCallback(async ({ wasAuthenticated = false, message = null } = {}) => {
    setRequireContributionAuth(true);

    if (wasAuthenticated || hadAuthenticatedUserRef.current) {
      setUser(null);
      setAuthNotice({ type: 'expired', message });
    } else if (message) {
      setAuthNotice({ type: 'error', message });
    }

    // Re-check /auth/me quietly in case state drifted
    await authService.getCurrentUser().then((res) => {
      if (res.user) {
        setUser(res.user);
      }
    });
  }, []);

  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
  }, []);

  const openAccountMenu = useCallback(() => {
    setIsAccountMenuOpen(true);
  }, []);

  const closeAccountMenu = useCallback(() => {
    setIsAccountMenuOpen(false);
  }, []);

  const toggleAccountMenu = useCallback(() => {
    setIsAccountMenuOpen((prev) => !prev);
  }, []);

  const value = {
    user,
    isAuthenticated: Boolean(user),
    isAuthLoading,
    isSigningIn,
    isSigningOut,
    requireContributionAuth,
    googleAuthEnabled,
    authConfigStatus,
    authNotice,
    postAuthTab,
    clearPostAuthTab,
    isAccountMenuOpen,
    openAccountMenu,
    closeAccountMenu,
    toggleAccountMenu,
    clearAuthNotice,
    signInWithGoogle,
    signOut,
    refreshSession,
    refreshAuthConfig,
    handleBackendAuthRequired,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
