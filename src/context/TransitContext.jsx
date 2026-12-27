import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { transitService, isValidRealId } from '../services/transitService';
import { translations } from '../data/translations';
import { isRegularAutoStand } from '../services/routeNormalizer';

const TransitContext = createContext();

export function TransitProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    return localStorage.getItem('autopath_lang') || 'en';
  });

  const [activeTab, setActiveTab] = useState('map'); // 'map' | 'search' | 'contribute'
  
  // Stands & Routes data loaded from service
  const [stands, setStands] = useState([]);
  const [selectedStandId, setSelectedStandIdState] = useState(null);
  const [selectedRouteId, setSelectedRouteIdState] = useState(null);
  const [selectedRouteDetail, setSelectedRouteDetail] = useState(null);
  const [standRoutes, setStandRoutes] = useState([]);
  const [selectedRouteStops, setSelectedRouteStops] = useState([]);
  const [isStandPanelOpen, setIsStandPanelOpen] = useState(false);
  
  // Search parameters & results
  const [searchFrom, setSearchFrom] = useState('');
  const [searchTo, setSearchTo] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [hasSearched, setHasSearched] = useState(false);
  
  // Stand Popup state (for floating information popup when clicking stand markers)
  const [standPopup, setStandPopup] = useState({
    isOpen: false,
    stand: null,
    routes: []
  });

  // Loading & Error States
  const [isLoadingStands, setIsLoadingStands] = useState(true);
  const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
  const [isLoadingRouteDetail, setIsLoadingRouteDetail] = useState(false);
  const [isLoadingStops, setIsLoadingStops] = useState(false);
  const [apiError, setApiError] = useState(null);
  const [routeError, setRouteError] = useState(null);

  // Interactive System State Switcher (Screen 7 Explorations: State A-E)
  const [systemState, setSystemState] = useState('A'); 
  
  // Map layers toggle
  const [layers, setLayers] = useState({
    stands: true,
    corridors: true
  });

  const [filterTag, setFilterTag] = useState('direct'); // 'direct' | 'frequent' | 'metro'
  const [showStandModal, setShowStandModal] = useState(false);
  const [showWelcomeModal, setShowWelcomeModal] = useState(true);
  const [showPreferencesModal, setShowPreferencesModal] = useState(false);
  const [hoveredStop, setHoveredStop] = useState(null);
  const [isOffline, setIsOffline] = useState(false);

  // Ephemeral nearby auto-discovery state (never persisted, logged, or contributed)
  const [nearbyState, setNearbyState] = useState({
    status: 'idle', // 'idle' | 'locating' | 'loading' | 'success' | 'empty' | 'error'
    userLocation: null, // { lat, lng }
    radius: 100,
    routes: [],
    stands: [],
    error: null // { code, message }
  });
  const [isNearbyPanelOpen, setIsNearbyPanelOpen] = useState(false);

  // Sync language with localStorage
  useEffect(() => {
    localStorage.setItem('autopath_lang', language);
  }, [language]);

  // Monitor network connectivity
  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const t = translations[language] || translations.en;

  // 1. Load initial regular auto stands from transitService
  const loadStands = useCallback(async () => {
    setIsLoadingStands(true);
    setApiError(null);
    try {
      const res = await transitService.getStands();
      if (res.success && res.data) {
        // Guarantee only regular auto stands appear on default map
        const regularStands = Array.isArray(res.data) ? res.data.filter(s => isRegularAutoStand(s)) : [];
        setStands(regularStands);
      } else {
        setApiError(res.error || 'Failed to load auto stands from backend database.');
      }
    } catch (err) {
      setApiError(err.message || 'Error communicating with transit service.');
    } finally {
      setIsLoadingStands(false);
    }
  }, []);

  useEffect(() => {
    loadStands();
  }, [loadStands]);

  // 2. Load routes for selected stand (skip synthetic IDs like 'nearby')
  const loadStandRoutes = useCallback(async (standId) => {
    if (!isValidRealId(standId)) {
      setStandRoutes([]);
      return;
    }
    setIsLoadingRoutes(true);
    setApiError(null);
    try {
      const res = await transitService.getRoutesByStand(standId);
      if (res.success && res.data) {
        setStandRoutes(res.data);
      } else {
        setStandRoutes([]);
        if (res.error) setApiError(res.error);
      }
    } catch (err) {
      console.error('Failed to load stand routes:', err);
      setStandRoutes([]);
      setApiError(err.message || 'Failed to retrieve routes from backend database.');
    } finally {
      setIsLoadingRoutes(false);
    }
  }, []);

  useEffect(() => {
    if (isValidRealId(selectedStandId)) {
      loadStandRoutes(selectedStandId);
    }
  }, [selectedStandId, loadStandRoutes]);

  // 3. Load full route details and road geometry when selectedRouteId changes
  const loadRouteDetail = useCallback(async (routeId) => {
    if (!routeId) {
      setSelectedRouteDetail(null);
      setSelectedRouteStops([]);
      setRouteError(null);
      return;
    }

    setIsLoadingRouteDetail(true);
    setRouteError(null);
    try {
      const res = await transitService.getRouteDetail(routeId);
      if (res.success && res.data) {
        setSelectedRouteDetail(res.data);
        if (res.data.stops?.length) {
          setSelectedRouteStops(res.data.stops);
        }
        if (!res.data.hasValidGeometry) {
          setRouteError(res.data.geometryError || 'No road network geometry available for this route from the backend.');
        }
      } else {
        setSelectedRouteDetail(null);
        setRouteError(res.error || `Failed to fetch route '${routeId}' from backend.`);
      }
    } catch (err) {
      console.error(`Failed to load route detail for '${routeId}':`, err);
      setRouteError(err.message || 'Error retrieving route data.');
    } finally {
      setIsLoadingRouteDetail(false);
    }
  }, []);

  useEffect(() => {
    if (selectedRouteId) {
      loadRouteDetail(selectedRouteId);
    } else {
      setSelectedRouteDetail(null);
      setSelectedRouteStops([]);
    }
  }, [selectedRouteId, loadRouteDetail]);

  // 4. Execute route search
  const executeSearch = useCallback(async (from, to, options = {}) => {
    setHasSearched(true);
    setIsLoadingRoutes(true);
    setApiError(null);
    try {
      const res = await transitService.findRoutes(from, to, options);
      if (res.success && res.data) {
        setSearchResults(res.data);
        if (selectedRouteId && res.data.length > 0) {
          const matchExisting = res.data.find(r => r.id === selectedRouteId);
          if (matchExisting) {
            loadRouteDetail(matchExisting.id);
          }
        }
      } else {
        setSearchResults([]);
        if (res.error) {
          setApiError(res.error);
        }
      }
    } catch (err) {
      setSearchResults([]);
      setApiError(err.message || 'Error finding routes.');
    } finally {
      setIsLoadingRoutes(false);
    }
  }, [selectedRouteId, loadRouteDetail]);

  // 5. Search locations for autocomplete (delegates to backend API)
  const searchLocations = useCallback(async (query) => {
    try {
      const res = await transitService.searchLocations(query);
      if (res.success && res.data) {
        return { success: true, data: res.data };
      }
      return { success: false, data: [], error: res.error };
    } catch (err) {
      console.error('[TransitContext] searchLocations failed:', err);
      return { success: false, data: [], error: err.message };
    }
  }, []);

  // Currently selected stand and route objects
  const selectedStand = selectedStandId
    ? (stands.find(s => s.id === selectedStandId) || null)
    : null;

  // Selected route resolves to full detail from backend
  const fallbackRoute = selectedRouteId
    ? (
      standRoutes.find(r => r.id === selectedRouteId) ||
      searchResults.find(r => r.id === selectedRouteId) ||
      nearbyState.routes.find(r => r.id === selectedRouteId) ||
      null
    )
    : null;

  const selectedRoute = (selectedRouteId && selectedRouteDetail && selectedRouteDetail.id === selectedRouteId)
    ? selectedRouteDetail
    : fallbackRoute;

  // Stand Selection Handler (called when user clicks an auto stand marker on map)
  const handleSelectStand = async (standId) => {
    if (!isValidRealId(standId)) return;
    setIsNearbyPanelOpen(false);
    setSelectedStandIdState(standId);
    setIsStandPanelOpen(true);
    setSelectedRouteIdState(null);
    setSelectedRouteDetail(null);
    setSelectedRouteStops([]);
    
    const stand = stands.find(s => s.id === standId);
    if (stand) {
      setSearchFrom(stand.name);
    }

    setIsLoadingRoutes(true);
    setApiError(null);
    try {
      const res = await transitService.getRoutesByStand(standId);
      if (res.success && res.data) {
        setStandRoutes(res.data);
      } else {
        setStandRoutes([]);
        if (res.error) setApiError(res.error);
      }
    } catch (err) {
      setStandRoutes([]);
      setApiError(err.message || 'Failed to load routes departing from this stand.');
    } finally {
      setIsLoadingRoutes(false);
    }
  };

  // Close Stand Panel Handler (dismisses panel and returns to clean map view)
  const closeStandPanel = () => {
    setIsStandPanelOpen(false);
    setSelectedStandIdState(null);
    setSelectedRouteIdState(null);
    setSelectedRouteDetail(null);
    setSelectedRouteStops([]);
    setStandRoutes([]);
  };

  // Route Selection Handler
  const handleSelectRoute = (routeId) => {
    if (!routeId) {
      setSelectedRouteIdState(null);
      setSelectedRouteDetail(null);
      setSelectedRouteStops([]);
      return;
    }
    setSelectedRouteIdState(routeId);
    setIsStandPanelOpen(true);
    const route =
      searchResults.find(r => r.id === routeId) ||
      standRoutes.find(r => r.id === routeId) ||
      nearbyState.routes.find(r => r.id === routeId);
    if (route && isValidRealId(route.originStandId)) {
      setSelectedStandIdState(route.originStandId);
    }
  };

  // Open Stand Information Popup (on clicking a stand marker)
  const openStandPopup = async (standId) => {
    handleSelectStand(standId);
  };

  const closeStandPopup = () => {
    setStandPopup(prev => ({ ...prev, isOpen: false }));
  };

  const handleSwapStands = () => {
    const newFrom = searchTo;
    const newTo = searchFrom;
    setSearchFrom(newFrom);
    setSearchTo(newTo);
    if (hasSearched && (newFrom || newTo)) {
      executeSearch(newFrom, newTo);
    }
  };

  const toggleLayer = (layerName) => {
    setLayers(prev => ({
      ...prev,
      [layerName]: !prev[layerName]
    }));
  };

  // Nearby auto-discovery (100m radius, triggered only by explicit user click)
  const findNearbyAutos = useCallback(() => {
    const currentT = translations[language] || translations.en;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      const hostname = window.location.hostname;
      if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
        setNearbyState({
          status: 'error',
          userLocation: null,
          radius: 100,
          routes: [],
          stands: [],
          error: { code: 'insecure_context', message: currentT.nearbyErrInsecure }
        });
        return;
      }
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setNearbyState({
        status: 'error',
        userLocation: null,
        radius: 100,
        routes: [],
        stands: [],
        error: { code: 'unsupported', message: currentT.nearbyErrUnsupported }
      });
      return;
    }

    setNearbyState((prev) => ({
      ...prev,
      status: 'locating',
      error: null
    }));

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        setNearbyState((prev) => ({
          ...prev,
          status: 'loading',
          userLocation: { lat, lng },
          radius: 100,
          error: null
        }));

        const res = await transitService.findNearbyAutos({ lat, lng, radius: 100 });
        if (!res.success) {
          setNearbyState((prev) => ({
            ...prev,
            status: 'error',
            routes: [],
            stands: [],
            error: {
              code: 'api_error',
              message: res.error || currentT.nearbyErrGeneric
            }
          }));
          setIsStandPanelOpen(false);
          setIsNearbyPanelOpen(true);
          return;
        }

        const routes = Array.isArray(res.routes) ? res.routes : [];
        const standsList = Array.isArray(res.stands) ? res.stands : [];

        setNearbyState({
          status: routes.length === 0 && standsList.length === 0 ? 'empty' : 'success',
          userLocation: { lat, lng },
          radius: 100,
          routes,
          stands: standsList,
          error: null
        });
        setIsStandPanelOpen(false);
        setIsNearbyPanelOpen(true);
      },
      (geoError) => {
        let code = 'unknown';
        let message = currentT.nearbyErrGeneric;

        if (geoError.code === 1) {
          code = 'permission_denied';
          message = currentT.nearbyErrPermissionDenied;
        } else if (geoError.code === 2) {
          code = 'position_unavailable';
          message = currentT.nearbyErrUnavailable;
        } else if (geoError.code === 3) {
          code = 'timeout';
          message = currentT.nearbyErrTimeout;
        }

        setNearbyState((prev) => ({
          ...prev,
          status: 'error',
          error: { code, message }
        }));
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 0
      }
    );
  }, [language]);

  const clearNearbyDiscovery = useCallback(() => {
    setNearbyState({
      status: 'idle',
      userLocation: null,
      radius: 100,
      routes: [],
      stands: [],
      error: null
    });
    setIsNearbyPanelOpen(false);
  }, []);

  const selectNearbyRoute = useCallback((route) => {
    if (!route || !isValidRealId(route.id)) return;

    // Do NOT require or look up a nearby stand ID (avoids synthetic 'nearby' lookups).
    // Keep the user marker, 100 m circle, and nearby panel visible while highlighting the corridor.
    setSelectedStandIdState(null);
    setSelectedRouteIdState(route.id);
    setIsStandPanelOpen(false);
    setIsNearbyPanelOpen(true);
  }, []);

  const selectNearbyStand = useCallback((stand) => {
    if (!isValidRealId(stand?.id)) return;
    handleSelectStand(stand.id);
  }, [handleSelectStand]);

  const effectiveOffline = isOffline || systemState === 'E';

  return (
    <TransitContext.Provider
      value={{
        language,
        setLanguage,
        t,
        activeTab,
        setActiveTab,
        stands,
        selectedStandId,
        setSelectedStandId: handleSelectStand,
        handleSelectStand,
        selectedStand,
        selectedRouteId,
        setSelectedRouteId: handleSelectRoute,
        selectedRoute,
        standRoutes,
        loadStandRoutes,
        isStandPanelOpen,
        setIsStandPanelOpen,
        closeStandPanel,
        selectedRouteStops,
        searchFrom,
        setSearchFrom,
        searchTo,
        setSearchTo,
        searchResults,
        hasSearched,
        setHasSearched,
        executeSearch,
        searchLocations,
        handleSwapStands,
        standPopup,
        openStandPopup,
        closeStandPopup,
        isLoadingStands,
        isLoadingRoutes,
        isLoadingRouteDetail,
        isLoadingStops,
        apiError,
        setApiError,
        routeError,
        setRouteError,
        retryLoad: loadStands,
        loadStands,
        refreshTransitData: async () => {
          await loadStands();
          if (selectedStandIdState) {
            await loadStandRoutes(selectedStandIdState);
          }
          if (selectedRouteIdState) {
            await loadRouteDetail(selectedRouteIdState);
          }
        },
        isMockMode: transitService.isMockMode(),
        systemState,
        setSystemState,
        layers,
        toggleLayer,
        filterTag,
        setFilterTag,
        showStandModal,
        setShowStandModal,
        showWelcomeModal,
        setShowWelcomeModal,
        showPreferencesModal,
        setShowPreferencesModal,
        hoveredStop,
        setHoveredStop,
        nearbyState,
        isNearbyPanelOpen,
        setIsNearbyPanelOpen,
        findNearbyAutos,
        clearNearbyDiscovery,
        selectNearbyRoute,
        selectNearbyStand,
        isOffline: effectiveOffline,
        setIsOffline
      }}
    >
      {children}
    </TransitContext.Provider>
  );
}

export function useTransit() {
  const context = useContext(TransitContext);
  if (!context) {
    throw new Error('useTransit must be used within a TransitProvider');
  }
  return context;
}
