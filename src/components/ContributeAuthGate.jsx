import React from 'react';
import { ShieldCheck, Lock, ArrowLeft, Loader2, AlertCircle, X, MapPin } from 'lucide-react';
import { useTransit } from '../context/TransitContext';
import { useAuth } from '../context/AuthContext';
import GoogleLogo from './GoogleLogo';

export default function ContributeAuthGate() {
  const { t, setActiveTab } = useTransit();
  const {
    isSigningIn,
    googleAuthEnabled,
    authNotice,
    clearAuthNotice,
    signInWithGoogle,
  } = useAuth();

  const getNoticeText = () => {
    if (!authNotice) return null;
    if (authNotice.type === 'cancelled') return t.authSignInCancelled;
    if (authNotice.type === 'expired') return t.authSessionExpired;
    if (authNotice.type === 'unavailable') return t.authGoogleUnavailable;
    return authNotice.message || t.authErrorGeneric;
  };

  const noticeText = getNoticeText();

  return (
    <section
      className="contribute-auth-gate"
      aria-labelledby="contribute-auth-gate-title"
      id="contribute-auth-gate"
    >
      <div className="contribute-auth-gate-card">
        {/* Top badge */}
        <div className="contribute-auth-gate-badge">
          <MapPin size={13} />
          <span>{t.authContributeGateBadge}</span>
        </div>

        {/* Shield + Lock icon */}
        <div className="contribute-auth-gate-icon-wrap" aria-hidden="true">
          <ShieldCheck size={34} />
          <span className="contribute-auth-gate-lock-dot">
            <Lock size={13} />
          </span>
        </div>

        {/* Heading & explanation */}
        <h2 id="contribute-auth-gate-title" className="contribute-auth-gate-title">
          {t.authContributeGateTitle}
        </h2>
        <p className="contribute-auth-gate-desc">
          {t.authContributeGateDesc}
        </p>

        {/* Auth error / cancelled / expired notice */}
        {noticeText && (
          <div
            className={`account-notice-banner ${authNotice?.type === 'cancelled' ? 'warning' : 'error'}`}
            role="alert"
            style={{ width: '100%', textAlign: 'left' }}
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

        {/* Primary CTA: Continue with Google */}
        <div className="contribute-auth-gate-actions">
          <button
            type="button"
            className="btn-continue-google contribute-auth-gate-google-btn"
            onClick={() => signInWithGoogle({ returnTab: 'contribute' })}
            disabled={isSigningIn || !googleAuthEnabled}
            id="btn-contribute-continue-google"
          >
            {isSigningIn ? (
              <>
                <Loader2 size={17} className="animate-spin" />
                <span>{t.authRedirectingGoogle}</span>
              </>
            ) : (
              <>
                <GoogleLogo size={19} />
                <span>{t.authContinueGoogle}</span>
              </>
            )}
          </button>

          {/* Secondary CTA: Back to Map */}
          <button
            type="button"
            className="contribute-auth-gate-back-btn"
            onClick={() => setActiveTab('map')}
            id="btn-contribute-back-to-map"
          >
            <ArrowLeft size={15} />
            <span>{t.authBackToMap}</span>
          </button>
        </div>
      </div>
    </section>
  );
}
