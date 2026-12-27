import React, { useState, useCallback } from 'react';
import { useTransit } from '../context/TransitContext';
import { transitService, isValidRealId } from '../services/transitService';
import { formatRouteTitle } from '../services/routeNormalizer';
import {
  X,
  MapPin,
  Clock,
  Car,
  ShieldCheck,
  Navigation,
  Train,
  AlertCircle,
  RefreshCw,
  Loader2,
  ChevronRight,
  ChevronUp,
  Check,
  LocateFixed,
  Compass,
  Info
} from 'lucide-react';

export default function InteractiveMapPanel() {
  const {
    t,
    language,
    isStandPanelOpen,
    closeStandPanel,
    selectedStand,
    standRoutes,
    loadStandRoutes,
    selectedRoute,
    setSelectedRouteId,
    selectedRouteStops,
    isLoadingRoutes,
    apiError,
    hoveredStop,
    setHoveredStop,
    nearbyState,
    isNearbyPanelOpen,
    findNearbyAutos,
    clearNearbyDiscovery,
    selectNearbyRoute,
    selectNearbyStand,
    setActiveTab
  } = useTransit();

  // Inline expandable Details state for nearby route cards
  const [expandedNearbyRouteId, setExpandedNearbyRouteId] = useState(null);
  const [routeDetailsCache, setRouteDetailsCache] = useState({});
  const [loadingDetailRouteId, setLoadingDetailRouteId] = useState(null);
  const [detailErrors, setDetailErrors] = useState({});

  const fetchNearbyRouteDetails = useCallback(async (routeId) => {
    if (!isValidRealId(routeId)) return;

    setLoadingDetailRouteId(routeId);
    setDetailErrors((prev) => ({ ...prev, [routeId]: null }));

    const res = await transitService.getRouteDetail(routeId);
    if (res.success && res.data) {
      setRouteDetailsCache((prev) => ({ ...prev, [routeId]: res.data }));
    } else {
      setDetailErrors((prev) => ({
        ...prev,
        [routeId]: res.error || t.nearbyDetailsError
      }));
    }
    setLoadingDetailRouteId((curr) => (curr === routeId ? null : curr));
  }, [t.nearbyDetailsError]);

  const handleToggleNearbyDetails = useCallback((route) => {
    const routeId = route?.id;
    if (!routeId) return;

    if (expandedNearbyRouteId === routeId) {
      setExpandedNearbyRouteId(null);
      return;
    }

    setExpandedNearbyRouteId(routeId);

    const hasCachedStops = Boolean(routeDetailsCache[routeId]?.stops?.length);
    const hasInlineStops = Boolean(route?.stops?.length);
    const hasSelectedStops = selectedRoute?.id === routeId && Boolean(selectedRoute?.stops?.length);

    if (!hasCachedStops && !hasInlineStops && !hasSelectedStops && isValidRealId(routeId)) {
      fetchNearbyRouteDetails(routeId);
    }
  }, [expandedNearbyRouteId, routeDetailsCache, selectedRoute, fetchNearbyRouteDetails]);

  // Render Nearby Auto Discovery panel when active (and stand details panel is not open)
  if (isNearbyPanelOpen && !isStandPanelOpen) {
    const isBusy = nearbyState?.status === 'locating' || nearbyState?.status === 'loading';
    const routes = nearbyState?.routes || [];
    const nearbyStands = nearbyState?.stands || [];

    return (
      <aside className="map-sidebar-overlay" aria-label={t.nearbyRoutesTitle} id="nearby-routes-panel">
        <div className="stand-hub-panel-card">
          <div className="stand-panel-top-row">
            <div className="stand-panel-badges">
              <span className="hub-tier-badge">
                <LocateFixed size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                100 m
              </span>
              {nearbyState?.status === 'success' && (
                <>
                  {routes.length > 0 && (
                    <span className="hub-lines-badge">
                      {routes.length} {routes.length === 1 ? 'Route' : 'Routes'}
                    </span>
                  )}
                  {nearbyStands.length > 0 && (
                    <span className="hub-lines-badge">
                      {nearbyStands.length} {nearbyStands.length === 1 ? 'Stand' : 'Stands'}
                    </span>
                  )}
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                className="nearby-panel-refresh-btn"
                onClick={findNearbyAutos}
                disabled={isBusy}
                title={t.nearbySearchAgainBtn}
                id="btn-nearby-search-again"
              >
                <RefreshCw size={13} className={isBusy ? 'animate-spin' : ''} />
                <span>{t.nearbySearchAgainBtn}</span>
              </button>
              <button
                type="button"
                className="stand-panel-close-btn"
                onClick={clearNearbyDiscovery}
                title={t.nearbyClearBtn}
                aria-label={t.nearbyClearBtn}
                id="btn-nearby-panel-close"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          <div className="stand-panel-title-area">
            <h2 className="stand-panel-title">{t.nearbyRoutesTitle}</h2>
            <p className="stand-panel-tagline">{t.nearbyRoutesSubtitle}</p>
          </div>
        </div>

        {/* Loading state */}
        {isBusy && (
          <div className="routes-loading-card">
            <Loader2 size={24} className="animate-spin" color="var(--brand-green)" />
            <span>{nearbyState.status === 'locating' ? t.nearbyLocating : t.nearbySearching}</span>
          </div>
        )}

        {/* Error state */}
        {!isBusy && nearbyState?.status === 'error' && (
          <div className="stand-panel-error-banner">
            <AlertCircle size={18} color="#DC2626" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: '12px', fontWeight: 800, color: '#991B1B' }}>
                {t.nearbyRoutesTitle}
              </div>
              <div style={{ fontSize: '11px', color: '#B91C1C', marginTop: '2px' }}>
                {nearbyState.error?.message || t.nearbyErrGeneric}
              </div>
              <button type="button" onClick={findNearbyAutos} className="btn-retry-api">
                <RefreshCw size={12} />
                {t.nearbyRetryBtn}
              </button>
            </div>
          </div>
        )}

        {/* Empty state: nothing within 100m */}
        {!isBusy && nearbyState?.status === 'empty' && (
          <div className="routes-empty-card" id="nearby-empty-state">
            <Compass size={32} color="#94A3B8" />
            <div className="empty-title">{t.nearbyEmptyTitle}</div>
            <p className="empty-desc">{t.nearbyEmptyDesc}</p>
            <div className="nearby-empty-actions">
              <button type="button" className="btn-select-view-route" onClick={findNearbyAutos}>
                <RefreshCw size={13} />
                <span>{t.nearbySearchAgainBtn}</span>
              </button>
              <button
                type="button"
                className="nearby-contribute-link-btn"
                onClick={() => {
                  clearNearbyDiscovery();
                  setActiveTab('contribute');
                }}
              >
                <span>{t.nearbyContributeCta}</span>
              </button>
            </div>
          </div>
        )}

        {/* Success: Nearby routes list (renders independently of nearbyStands, including corridor_intersection) */}
        {!isBusy && nearbyState?.status === 'success' && routes.length > 0 && (
          <div className="departing-routes-list">
            {routes.map((route, idx) => {
              const isSelected = selectedRoute?.id === route.id;
              const standNames = (route.linkedStands || [])
                .map((s) => (language === 'bn' ? (s.bengaliName || s.name) : s.name))
                .filter(Boolean)
                .join(', ');
              const isCorridorMatch = Boolean(route.matchedByCorridor || route.matchType === 'corridor_intersection' || route.matchType === 'both');
              const isStandMatch = Boolean(route.matchedByStand || standNames || route.matchType === 'both');
              const corridorDistValue = route.corridorDistanceMeters ?? route.distanceMeters;
              const corridorDistLabel = typeof corridorDistValue === 'number' && !Number.isNaN(corridorDistValue)
                ? `${Math.round(corridorDistValue)} m`
                : '';
              const corridorInfoText = isCorridorMatch
                ? (corridorDistLabel
                  ? t.nearbyCorridorPassesWithin.replace('{distance}', corridorDistLabel)
                  : t.nearbyCorridorEntersArea)
                : '';
              const matchBadgeText = isStandMatch && isCorridorMatch
                ? t.nearbyMatchedBothBadge
                : isCorridorMatch
                  ? t.nearbyMatchedCorridorBadge
                  : t.nearbyMatchedStandBadge;

              return (
                <div
                  key={route.id || idx}
                  className={`hub-route-card ${isSelected ? 'active-selected-route' : ''}`}
                >
                  <div className="hub-route-header">
                    <div className="hub-route-left">
                      <span className="nearby-result-number" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="hub-route-title">
                          {language === 'bn' ? (route.bengaliName || route.name) : route.name}
                        </div>
                        <div className="nearby-match-badge-row">
                          <span className={`nearby-match-badge ${isCorridorMatch ? 'corridor' : 'stand'}`}>
                            {matchBadgeText}
                          </span>
                        </div>
                        {isCorridorMatch && (
                          <div className="nearby-corridor-meta">
                            <Navigation size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                            <span>{corridorInfoText}</span>
                          </div>
                        )}
                        {standNames && (
                          <div className="hub-route-bengali">
                            <MapPin size={11} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '3px' }} />
                            {standNames}
                          </div>
                        )}
                      </div>
                    </div>
                    {route.distanceText && (
                      <span className="hub-freq-badge">{route.distanceText}</span>
                    )}
                  </div>

                  <div className="hub-card-footer nearby-card-footer">
                    <span className="hub-card-category">
                      {route.code ? `${route.code} • ` : ''}
                      {route.fareFixed || route.fareRange || t.nearbyDetailsNotAvailable}
                    </span>
                    <div className="nearby-card-actions-row">
                      <button
                        type="button"
                        className={`btn-nearby-details ${expandedNearbyRouteId === route.id ? 'expanded' : ''}`}
                        onClick={() => handleToggleNearbyDetails(route)}
                        aria-expanded={expandedNearbyRouteId === route.id}
                        id={`btn-nearby-details-${route.id || idx}`}
                      >
                        {expandedNearbyRouteId === route.id ? (
                          <>
                            <ChevronUp size={14} />
                            <span>{t.nearbyHideDetailsBtn}</span>
                          </>
                        ) : (
                          <>
                            <Info size={14} />
                            <span>{t.nearbyDetailsBtn}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        className={`btn-select-view-route ${isSelected ? 'btn-route-selected' : ''}`}
                        onClick={() => selectNearbyRoute(route)}
                      >
                        {isSelected ? (
                          <>
                            <Check size={14} />
                            <span>{t.nearbyViewingRouteBtn}</span>
                          </>
                        ) : (
                          <>
                            <span>{t.nearbyViewRouteBtn}</span>
                            <ChevronRight size={14} />
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {/* Expandable inline route details accordion */}
                  {expandedNearbyRouteId === route.id && (() => {
                    const cached = routeDetailsCache[route.id];
                    const selectedMatch = selectedRoute?.id === route.id ? selectedRoute : null;
                    const detail = cached || (selectedMatch?.stops?.length ? selectedMatch : null) || route;
                    const isLoadingDetail = loadingDetailRouteId === route.id;
                    const detailError = detailErrors[route.id];
                    const orderedStops = Array.isArray(detail?.stops) ? detail.stops : [];

                    const farePrimary = detail?.fareFixed || detail?.fareRange || '';
                    const fareTypeText = detail?.fareType || '';
                    const fareDisplay = farePrimary
                      ? (fareTypeText ? `${farePrimary} • ${fareTypeText}` : farePrimary)
                      : t.nearbyDetailsNotAvailable;

                    const distanceDisplay = detail?.distance || (typeof detail?.distanceKm === 'number' ? `~${detail.distanceKm} km` : '');
                    const timeDisplay = detail?.estTravel || (typeof detail?.estTravelMin === 'number' ? `~${detail.estTravelMin} mins` : '');
                    const freqDisplay = detail?.queueFreq || '';
                    const spanDisplay = detail?.serviceSpan || '';
                    const directionNames = orderedStops
                      .map((st) => (language === 'bn' ? (st.bengaliName || st.name) : st.name))
                      .filter(Boolean);

                    return (
                      <div className="nearby-details-accordion" id={`nearby-details-panel-${route.id || idx}`}>
                        {isLoadingDetail && (
                          <div className="nearby-details-loading">
                            <Loader2 size={15} className="animate-spin" />
                            <span>{t.nearbyDetailsLoading}</span>
                          </div>
                        )}

                        {!isLoadingDetail && detailError && (
                          <div className="nearby-details-error" role="alert">
                            <AlertCircle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                            <span style={{ flex: 1 }}>{detailError}</span>
                            {isValidRealId(route.id) && (
                              <button
                                type="button"
                                className="nearby-details-retry-btn"
                                onClick={() => fetchNearbyRouteDetails(route.id)}
                              >
                                <RefreshCw size={11} />
                                <span>{t.nearbyRetryBtn}</span>
                              </button>
                            )}
                          </div>
                        )}

                        {!isLoadingDetail && (
                          <>
                            <div className="nearby-details-meta-grid">
                              {detail?.code && (
                                <div className="nearby-details-meta-item">
                                  <span className="nearby-details-meta-label">{t.nearbyDetailsRouteCode}</span>
                                  <span className="nearby-details-meta-value">{detail.code}</span>
                                </div>
                              )}
                              <div className="nearby-details-meta-item">
                                <span className="nearby-details-meta-label">{t.nearbyDetailsFare}</span>
                                <span className="nearby-details-meta-value">{fareDisplay}</span>
                              </div>
                              {distanceDisplay && (
                                <div className="nearby-details-meta-item">
                                  <span className="nearby-details-meta-label">{t.nearbyDetailsDistance}</span>
                                  <span className="nearby-details-meta-value">{distanceDisplay}</span>
                                </div>
                              )}
                              {timeDisplay && (
                                <div className="nearby-details-meta-item">
                                  <span className="nearby-details-meta-label">{t.nearbyDetailsTime}</span>
                                  <span className="nearby-details-meta-value">{timeDisplay}</span>
                                </div>
                              )}
                              {freqDisplay && (
                                <div className="nearby-details-meta-item">
                                  <span className="nearby-details-meta-label">{t.nearbyDetailsFrequency}</span>
                                  <span className="nearby-details-meta-value">{freqDisplay}</span>
                                </div>
                              )}
                              {spanDisplay && (
                                <div className="nearby-details-meta-item">
                                  <span className="nearby-details-meta-label">{t.nearbyDetailsServiceSpan}</span>
                                  <span className="nearby-details-meta-value">{spanDisplay}</span>
                                </div>
                              )}
                            </div>

                            {directionNames.length >= 2 && (
                              <div className="nearby-details-direction">
                                <span className="nearby-details-section-label">{t.nearbyDetailsDirection}</span>
                                <div className="nearby-details-direction-chain">
                                  {directionNames.join(' → ')}
                                </div>
                              </div>
                            )}

                            <div className="nearby-details-stops-section">
                              <span className="nearby-details-section-label">
                                {t.nearbyDetailsStopsTitle}
                                {orderedStops.length > 0 ? ` (${orderedStops.length})` : ''}
                              </span>

                              {orderedStops.length > 0 ? (
                                <div className="nearby-stops-timeline">
                                  {orderedStops.map((stop, sIdx) => {
                                    const isOrigin = sIdx === 0;
                                    const isDest = sIdx === orderedStops.length - 1;
                                    return (
                                      <div key={stop.id || sIdx} className="nearby-stop-row">
                                        <span className={`nearby-stop-dot ${isOrigin ? 'origin' : isDest ? 'dest' : ''}`} />
                                        <span className="nearby-stop-index">{sIdx + 1}.</span>
                                        <span className={`nearby-stop-name ${isOrigin || isDest ? 'endpoint' : ''}`}>
                                          {language === 'bn' ? (stop.bengaliName || stop.name) : stop.name}
                                        </span>
                                        {stop.distance && (
                                          <span className="nearby-stop-dist">{stop.distance}</span>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <div className="nearby-details-empty">{t.nearbyDetailsNoStops}</div>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        )}

        {/* Nearby stands section (shown separately whenever stands exist, with notice if no routes exist) */}
        {!isBusy && nearbyState?.status === 'success' && nearbyStands.length > 0 && (
          <div className="departing-routes-section">
            {routes.length > 0 && (
              <div className="nearby-section-heading">{t.nearbyStandsHeading}</div>
            )}
            {routes.length === 0 && (
              <div className="nearby-stands-notice">
                <AlertCircle size={15} style={{ flexShrink: 0, marginTop: '1px' }} />
                <span>{t.nearbyStandsNoRoutesNote}</span>
              </div>
            )}

            <div className="departing-routes-list">
              {nearbyStands.map((stand, idx) => (
                <div key={stand.id || idx} className="hub-route-card">
                  <div className="hub-route-header">
                    <div className="hub-route-left">
                      <span className="nearby-result-number" aria-hidden="true">
                        {idx + 1}
                      </span>
                      <div>
                        <div className="hub-route-title">
                          {language === 'bn' ? (stand.bengaliName || stand.name) : stand.name}
                        </div>
                        <div className="hub-route-bengali">
                          {stand.coordsDescription || t.nearbyStandsHeading}
                        </div>
                      </div>
                    </div>
                    {stand.distanceText && (
                      <span className="hub-freq-badge">{stand.distanceText}</span>
                    )}
                  </div>

                  <div className="hub-card-footer">
                    <span className="hub-card-category">{t.nearbyStandsHeading}</span>
                    <button
                      type="button"
                      className="btn-select-view-route"
                      onClick={() => selectNearbyStand(stand)}
                      disabled={!stand.id}
                    >
                      <span>{t.nearbyViewOnMapBtn}</span>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </aside>
    );
  }

  // If panel is not open or no stand is selected, do NOT render any panel
  // Initial map view stays clean with all auto stand markers visible
  if (!isStandPanelOpen || !selectedStand) {
    return null;
  }

  const stopsToRender = selectedRouteStops?.length > 0 ? selectedRouteStops : selectedRoute?.stops;

  return (
    <aside className="map-sidebar-overlay" aria-label="Auto Stand Details & Departing Routes">
      {/* 1. AUTO STAND INFORMATION HEADER CARD */}
      <div className="stand-hub-panel-card">
        {/* Top Badges & Close Button */}
        <div className="stand-panel-top-row">
          <div className="stand-panel-badges">
            <span className="hub-tier-badge">{selectedStand.tier || 'AUTO STAND HUB'}</span>
            <span className="hub-lines-badge">
              {standRoutes.length || selectedStand.activeLinesCount || 0} Lines
            </span>
            <span className="live-dispatch-badge">
              <span className="status-pulse-dot" />
              Live Dispatch Active
            </span>
          </div>

          <button
            className="stand-panel-close-btn"
            onClick={closeStandPanel}
            title="Close Panel & Return to Map"
            aria-label="Close Stand Details Panel"
          >
            <X size={18} />
          </button>
        </div>

        {/* Stand Name in English & Bengali */}
        <div className="stand-panel-title-area">
          <h2 className="stand-panel-title">
            {selectedStand.fullName || selectedStand.name}
            {selectedStand.bengaliName && selectedStand.bengaliName.trim().toLowerCase() !== (selectedStand.name || '').trim().toLowerCase() && (
              <span className="stand-panel-bengali-name">
                {' '}({selectedStand.bengaliName} অটো স্ট্যান্ড)
              </span>
            )}
          </h2>
          <p className="stand-panel-tagline">
            {language === 'bn' && selectedStand.taglineBengali
              ? selectedStand.taglineBengali
              : (selectedStand.tagline || selectedStand.coordsDescription || 'Major Kolkata Auto-Rickshaw Corridor Hub')}
          </p>
        </div>

        {/* Stand Metadata Grid */}
        <div className="stand-panel-meta-grid">
          <div className="stand-panel-meta-item">
            <span className="stand-meta-label">
              <MapPin size={11} /> {t.coordinates || 'COORDINATES'}
            </span>
            <span className="stand-meta-value" title={selectedStand.coordsDescription}>
              {selectedStand.coordsDescription ||
                (selectedStand.coordinates ? `${selectedStand.coordinates[0].toFixed(4)}°N, ${selectedStand.coordinates[1].toFixed(4)}°E` : 'Kolkata, WB')}
            </span>
          </div>
          <div className="stand-panel-meta-item">
            <span className="stand-meta-label">
              <Clock size={11} /> {t.serviceSpan || 'OPERATING HOURS'}
            </span>
            <span className="stand-meta-value">{selectedStand.serviceSpan || '06:00 - 23:30'}</span>
          </div>
          <div className="stand-panel-meta-item">
            <span className="stand-meta-label">
              <Car size={11} /> {t.standFormat || 'STAND TYPE'}
            </span>
            <span className="stand-meta-value">{selectedStand.standFormat || 'Dedicated Bay Hub'}</span>
          </div>
          <div className="stand-panel-meta-item">
            <span className="stand-meta-label">
              <ShieldCheck size={11} /> {t.queueSystem || 'QUEUE SYSTEM'}
            </span>
            <span className="stand-meta-value">{selectedStand.queueSystem || 'Union Regulated Queue'}</span>
          </div>
        </div>
      </div>

      {/* 2. BACKEND API ERROR NOTIFICATION BANNER */}
      {apiError && (
        <div className="stand-panel-error-banner">
          <AlertCircle size={18} color="#DC2626" style={{ flexShrink: 0, marginTop: '2px' }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '12px', fontWeight: 800, color: '#991B1B' }}>
              Backend API Notice
            </div>
            <div style={{ fontSize: '11px', color: '#B91C1C', marginTop: '2px' }}>
              {apiError}
            </div>
            <button
              onClick={() => loadStandRoutes(selectedStand.id)}
              className="btn-retry-api"
            >
              <RefreshCw size={12} />
              Retry Fetching Routes
            </button>
          </div>
        </div>
      )}

      {/* 3. AVAILABLE AUTO ROUTES DEPARTING FROM THIS STAND */}
      <div className="departing-routes-section">
        <div className="departing-routes-header">
          <div className="departing-routes-title-group">
            <h3 className="departing-routes-title">
              Available Auto Routes Departing From Stand
            </h3>
            <span className="departing-routes-count">
              {standRoutes.length} Corridors
            </span>
          </div>
          <span className="shared-fare-tag">
            Standard Shared Fares
          </span>
        </div>

        {/* Loading State */}
        {isLoadingRoutes && (
          <div className="routes-loading-card">
            <Loader2 size={24} className="animate-spin" color="var(--brand-green)" />
            <span>Fetching routes departing from {selectedStand.name} from backend...</span>
          </div>
        )}

        {/* Empty State */}
        {!isLoadingRoutes && (!standRoutes || standRoutes.length === 0) && !apiError && (
          <div className="routes-empty-card">
            <Car size={32} color="#94A3B8" />
            <div className="empty-title">No Routes Registered</div>
            <p className="empty-desc">
              No auto routes currently registered from this stand.
            </p>
          </div>
        )}

        {/* Route Cards */}
        {!isLoadingRoutes && standRoutes && standRoutes.length > 0 && (
          <div className="departing-routes-list">
            {standRoutes.map((route) => {
              const isSelected = selectedRoute?.id === route.id;
              const routeTitle = formatRouteTitle(route, selectedStand.name);

              return (
                <div
                  key={route.id}
                  className={`hub-route-card ${isSelected ? 'active-selected-route' : ''}`}
                >
                  {/* Route Header */}
                  <div className="hub-route-header">
                    <div className="hub-route-left">
                      <span className="route-index-badge">{route.code || 'ROUTE'}</span>
                      <div>
                        <div className="hub-route-title">
                          {routeTitle}
                        </div>
                        <div className="hub-route-bengali">
                          {language === 'bn'
                            ? (route.bengaliSubtitle || route.bengaliName || route.name)
                            : (route.bengaliSubtitle || route.subtitle || 'Kolkata Shared Auto Corridor')}
                        </div>
                      </div>
                    </div>
                    <span className="hub-freq-badge">{route.queueFreq || '3-5 min'}</span>
                  </div>

                  {/* Route Meta Information */}
                  <div className="hub-route-meta">
                    <span title="Route Distance">
                      <Navigation size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                      {route.distance || '–'}
                    </span>
                    <span>•</span>
                    <span title="Estimated Travel Time">
                      <Clock size={12} style={{ display: 'inline', verticalAlign: 'middle', marginRight: '4px' }} />
                      {route.estTravel || (route.estTravelMin ? `Est. ${route.estTravelMin} mins` : '–')}
                    </span>
                    <span>•</span>
                    <span className="meta-fixed-fare" title="Fixed Standard Fare">
                      {route.fareFixed || route.fareRange || '₹15 - ₹20'}
                    </span>
                  </div>

                  {/* Intermediate Stops or Corridor Sequence */}
                  {route.stops && route.stops.length > 0 && (
                    <div className="corridor-sequence-box">
                      <div className="corridor-sequence-title">
                        Corridor Sequence ({route.stops.length} Stops)
                      </div>
                      <div className="sequence-tags-chain">
                        {route.stops.map((stop, sIdx) => (
                          <React.Fragment key={stop.id || sIdx}>
                            <span className="sequence-stop-pill" title={stop.name}>
                              {language === 'bn'
                                ? (stop.bengaliName || stop.name)
                                : (stop.name?.split('(')[0]?.trim() || stop.name)}
                            </span>
                            {sIdx < route.stops.length - 1 && (
                              <span style={{ color: '#94A3B8', fontWeight: 800 }}>&gt;</span>
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Card Footer: Category & Select & View Route Button */}
                  <div className="hub-card-footer">
                    <span className="hub-card-category">
                      {route.category || 'Direct Corridor'}
                    </span>
                    <button
                      className={`btn-select-view-route ${isSelected ? 'btn-route-selected' : ''}`}
                      onClick={() => setSelectedRouteId(isSelected ? null : route.id)}
                      title={isSelected ? 'Route is currently drawn on map. Click to close/clear route view.' : 'Click to draw and inspect route on map'}
                    >
                      {isSelected ? (
                        <>
                          <Check size={14} />
                          <span>Viewing on Map</span>
                        </>
                      ) : (
                        <>
                          <span>Select &amp; View Route</span>
                          <ChevronRight size={14} />
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 4. SELECTED ROUTE PROGRESSION TIMELINE (When a route is actively selected) */}
      {selectedRoute && (
        <div className="route-details-card" style={{ marginTop: '4px' }}>
          <div className="timeline-section">
            <div className="timeline-section-header">
              <span className="timeline-title">
                {t.stoppageProgression || 'Stoppage Progression'} ({stopsToRender ? stopsToRender.length : 0} STOPS)
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className="live-corridor-link">{t.liveCorridor || 'Live Corridor'}</span>
                <button
                  onClick={() => setSelectedRouteId(null)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    background: '#F1F5F9',
                    border: '1px solid #CBD5E1',
                    borderRadius: '4px',
                    padding: '2px 8px',
                    fontSize: '11px',
                    fontWeight: 700,
                    color: '#475569',
                    cursor: 'pointer'
                  }}
                  title="Close Route View & Return to Default Map"
                  aria-label="Close Route View"
                >
                  <X size={12} />
                  <span>Close View</span>
                </button>
              </div>
            </div>

            <div className="timeline-list">
              <div className="timeline-line" />
              {stopsToRender &&
                stopsToRender.map((stop, index) => {
                  const isOrigin = index === 0;
                  const isTerminus = index === stopsToRender.length - 1;
                  const isHighlighted = hoveredStop === stop.id;

                  return (
                    <div
                      key={stop.id || index}
                      className="timeline-item"
                      onMouseEnter={() => setHoveredStop(stop.id)}
                      onMouseLeave={() => setHoveredStop(null)}
                    >
                      <span
                        className={`timeline-dot ${isOrigin ? 'origin' : ''} ${isTerminus ? 'terminus' : ''
                          } ${isHighlighted ? 'highlighted' : ''}`}
                      />
                      <div className="timeline-content">
                        <div className="timeline-stop-name">
                          {language === 'bn' ? (stop.bengaliName || stop.name) : stop.name}
                        </div>
                        <div className="timeline-badges-row">
                          {stop.badge && (
                            <span className="stop-pill-badge">
                              {stop.badgeIcon === 'train' && <Train size={10} />}
                              {stop.badge}
                            </span>
                          )}
                          {stop.subtext && (
                            <span className="stop-pill-subtext">{stop.subtext}</span>
                          )}
                        </div>
                      </div>
                      <div className="timeline-dist">{stop.distance}</div>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
