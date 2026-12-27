import React, { useState, useEffect, useRef } from 'react';
import { X, LogOut, Loader2, AlertCircle, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTransit } from '../context/TransitContext';
import GoogleLogo from './GoogleLogo';

function getInitials(name, email) {
  const source = (name || email || 'U').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export default function AccountMenu({ triggerRef }) {
  const { t } = useTransit();
  const {
    user,
    isAuthenticated,
    isAuthLoading,
    isSigningIn,
    isSigningOut,
    requireContributionAuth,
    googleAuthEnabled,
    authConfigStatus,
    authNotice,
    isAccountMenuOpen,
    closeAccountMenu,
    clearAuthNotice,
    signInWithGoogle,
    signOut,
  } = useAuth();

  const [failedAvatarUrl, setFailedAvatarUrl] = useState(null);
  const menuRef = useRef(null);
  const showAvatar = Boolean(user?.avatarUrl && failedAvatarUrl !== user.avatarUrl);

  // Close menu on outside click or Escape key
  useEffect(() => {
    if (!isAccountMenuOpen) return;

    const handleOutsideClick = (event) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(event.target) &&
        (!triggerRef?.current || !triggerRef.current.contains(event.target))
      ) {
        closeAccountMenu();
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        closeAccountMenu();
      }
    };

    window.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isAccountMenuOpen, closeAccountMenu, triggerRef]);

  if (!isAccountMenuOpen) return null;

  const getNoticeText = () => {
    if (!authNotice) return null;
    if (authNotice.type === 'cancelled') return t.authSignInCancelled;
    if (authNotice.type === 'expired') return t.authSessionExpired;
    if (authNotice.type === 'unavailable') return t.authGoogleUnavailable;
    if (authNotice.type === 'signout_error') return authNotice.message || t.authSignOutError;
    return authNotice.message || t.authErrorGeneric;
  };

  const noticeText = getNoticeText();
  const initials = getInitials(user?.name, user?.email);

  return (
    <>
      {/* Subtle backdrop for mobile sheet mode */}
      <div
        className="account-menu-backdrop"
        onClick={closeAccountMenu}
        aria-hidden="true"
      />

      <div
        ref={menuRef}
        className="account-menu-popover"
        role="dialog"
        aria-modal="false"
        aria-label={t.authAccount}
        id="account-menu-dialog"
      >
        <div className="account-menu-header">
          <div className="account-menu-header-title">
            <span className="account-menu-brand-dot" />
            <span>{isAuthenticated ? t.authAccount : t.authSignInTitle}</span>
          </div>
          <button
            type="button"
            className="account-menu-close-btn"
            onClick={closeAccountMenu}
            aria-label={t.authClose}
            id="btn-close-account-menu"
          >
            <X size={16} />
          </button>
        </div>

        {/* Auth error / cancelled / expired notice */}
        {noticeText && (
          <div
            className={`account-notice-banner ${authNotice?.type === 'cancelled' ? 'warning' : 'error'}`}
            role="alert"
          >
            <AlertCircle size={15} className="account-notice-icon" />
            <span className="account-notice-text">{noticeText}</span>
            <button
              type="button"
              className="account-notice-dismiss"
              onClick={clearAuthNotice}
              aria-label={t.authDismiss}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Loading initial session / config */}
        {(isAuthLoading || (!isAuthenticated && authConfigStatus === 'loading')) ? (
          <div className="account-menu-loading">
            <Loader2 size={20} className="animate-spin" />
            <span>{t.authCheckingSession}</span>
          </div>
        ) : isAuthenticated && user ? (
          /* Signed-in state */
          <div className="account-signed-in-body">
            <div className="account-profile-row">
              {showAvatar ? (
                <img
                  src={user.avatarUrl}
                  alt={user.name}
                  className="account-avatar-lg"
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarUrl(user.avatarUrl)}
                />
              ) : (
                <div className="account-avatar-fallback-lg" aria-hidden="true">
                  {initials}
                </div>
              )}

              <div className="account-profile-info">
                <div className="account-profile-name" title={user.name}>
                  {user.name}
                </div>
                {user.email && (
                  <div className="account-profile-email" title={user.email}>
                    {user.email}
                  </div>
                )}
                <div className="account-status-pill">
                  <CheckCircle2 size={11} />
                  <span>{t.authSignedInBadge}</span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="account-signout-btn"
              onClick={signOut}
              disabled={isSigningOut}
              id="btn-sign-out"
            >
              {isSigningOut ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>{t.authSigningOut}</span>
                </>
              ) : (
                <>
                  <LogOut size={15} />
                  <span>{t.authSignOut}</span>
                </>
              )}
            </button>
          </div>
        ) : (
          /* Signed-out state: Google OAuth only (no email/password) */
          <div className="account-signed-out-body">
            <p className="account-signin-subtitle">
              {authConfigStatus === 'error'
                ? t.authSignInNeutralSubtitle
                : requireContributionAuth
                  ? t.authSignInRequiredSubtitle
                  : t.authSignInSubtitle}
            </p>

            <button
              type="button"
              className="btn-continue-google"
              onClick={() => signInWithGoogle()}
              disabled={isSigningIn || !googleAuthEnabled}
              id="btn-continue-google"
            >
              {isSigningIn ? (
                <>
                  <Loader2 size={16} className="animate-spin" />
                  <span>{t.authRedirectingGoogle}</span>
                </>
              ) : (
                <>
                  <GoogleLogo size={18} />
                  <span>{t.authContinueGoogle}</span>
                </>
              )}
            </button>

            {authConfigStatus === 'loaded' && (
              <div className="account-optional-note">
                <ShieldCheck size={14} className="account-optional-icon" />
                <span>
                  {requireContributionAuth
                    ? t.authContributionRequiredNote
                    : t.authContributionOptionalNote}
                </span>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
