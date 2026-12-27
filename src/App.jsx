import React, { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { TransitProvider, useTransit } from './context/TransitContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import Header from './components/Header';
import Footer from './components/Footer';
import MapView from './components/MapView';
import InteractiveMapPanel from './components/InteractiveMapPanel';
import RouteSearchPanel from './components/RouteSearchPanel';
import AutoStandsModal from './components/AutoStandsModal';
import LanguageModal from './components/LanguageModal';
import PreferencesModal from './components/PreferencesModal';
import ContributePanel from './components/ContributePanel';
import ContributeAuthGate from './components/ContributeAuthGate';

function MainApp() {
  const { activeTab, setActiveTab, t } = useTransit();
  const {
    isAuthenticated,
    isAuthLoading,
    requireContributionAuth,
    postAuthTab,
    clearPostAuthTab,
  } = useAuth();

  // Restore intended tab (e.g. 'contribute') after returning from Google OAuth redirect
  useEffect(() => {
    if (!isAuthLoading && postAuthTab) {
      setActiveTab(postAuthTab);
      clearPostAuthTab();
    }
  }, [isAuthLoading, postAuthTab, setActiveTab, clearPostAuthTab]);

  return (
    <div className="app-container">
      {/* Top Navigation Header */}
      <Header />

      {/* Main View Area */}
      <main className="main-content">
        {/* If Interactive Map mode (Image 1) */}
        {activeTab === 'map' && (
          <>
            <InteractiveMapPanel />
            <div style={{ flex: 1, position: 'relative', height: '100%' }}>
              <MapView />
            </div>
          </>
        )}

        {/* If Route Search mode */}
        {activeTab === 'search' && (
          <>
            <RouteSearchPanel />
            <div style={{ flex: 1, position: 'relative', height: '100%' }}>
              <MapView />
            </div>
          </>
        )}

        {/* If Contribute mode */}
        {activeTab === 'contribute' && (
          isAuthLoading ? (
            <section className="contribute-auth-gate" aria-live="polite">
              <div className="contribute-auth-gate-loading">
                <Loader2 size={24} className="animate-spin" />
                <span>{t.authCheckingSession}</span>
              </div>
            </section>
          ) : (requireContributionAuth && !isAuthenticated) ? (
            <ContributeAuthGate />
          ) : (
            <ContributePanel />
          )
        )}
      </main>

      {/* Global Modals */}
      <AutoStandsModal />
      <LanguageModal />
      <PreferencesModal />

      {/* Bottom Legal & Data Source Footer */}
      <Footer />
    </div>
  );
}

export default function App() {
  return (
    <TransitProvider>
      <AuthProvider>
        <MainApp />
      </AuthProvider>
    </TransitProvider>
  );
}
