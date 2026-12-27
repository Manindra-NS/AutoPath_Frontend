import { USE_MOCK_DATA, ENDPOINTS } from './apiConfig';
import { apiClient } from './apiClient';
import { mockTransitService } from './mockTransitService';
import { normalizeRouteData, normalizeStop, normalizeSingleCoordinate, isRegularAutoStand } from './routeNormalizer';

const SYNTHETIC_IDS = new Set(['nearby', 'user', 'current', 'none', 'null', 'undefined', 'unknown', 'placeholder']);

export function isValidRealId(id) {
  if (id === null || id === undefined) return false;
  const normalized = String(id).trim().toLowerCase();
  if (!normalized) return false;
  return !SYNTHETIC_IDS.has(normalized);
}

function formatDistanceMeters(meters) {
  if (typeof meters !== 'number' || Number.isNaN(meters)) return '';
  if (meters < 1000) return `${Math.round(meters)} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}

function parseDistanceMeters(rawMeters) {
  if (typeof rawMeters === 'number' && Number.isFinite(rawMeters)) return rawMeters;
  if (typeof rawMeters === 'string') {
    const trimmed = rawMeters.trim();
    if (!trimmed) return null;
    const numeric = Number(trimmed);
    if (Number.isFinite(numeric)) return numeric;
    const match = trimmed.match(/(\d+(?:\.\d+)?)\s*(km|m)?/i);
    if (match) {
      const value = Number(match[1]);
      if (Number.isFinite(value)) {
        return match[2]?.toLowerCase() === 'km' ? value * 1000 : value;
      }
    }
  }
  return null;
}

function extractNearestPoint(rawRoute) {
  if (!rawRoute || typeof rawRoute !== 'object') return null;
  const candidate =
    rawRoute.nearestPoint ||
    rawRoute.nearest_point ||
    rawRoute.closestPoint ||
    rawRoute.closest_point ||
    rawRoute.nearestCorridorPoint ||
    rawRoute.nearest_corridor_point ||
    rawRoute.intersectionPoint ||
    rawRoute.intersection_point ||
    null;

  if (!candidate) return null;
  return normalizeSingleCoordinate(
    candidate.coordinates || candidate.coords || [candidate.latitude ?? candidate.lat, candidate.longitude ?? candidate.lng]
  );
}

function normalizeNearbyStand(rawStand) {
  if (!rawStand || typeof rawStand !== 'object') return null;
  const coords = normalizeSingleCoordinate(
    rawStand.coordinates || rawStand.coords || [rawStand.latitude ?? rawStand.lat, rawStand.longitude ?? rawStand.lng]
  );
  const rawMeters = rawStand.distanceMeters ?? rawStand.distance_meters ?? rawStand.distance_m ?? rawStand.distance;
  const distanceMeters = parseDistanceMeters(rawMeters);
  const rawId = rawStand.id ?? rawStand.standId ?? rawStand.stand_id ?? null;

  return {
    ...rawStand,
    id: isValidRealId(rawId) ? rawId : null,
    name: rawStand.name || rawStand.standName || rawStand.stand_name || 'Auto Stand',
    bengaliName: rawStand.bengaliName || rawStand.bengali_name || '',
    coordinates: coords,
    distanceMeters,
    distanceText: rawStand.distanceText || (distanceMeters !== null ? formatDistanceMeters(distanceMeters) : (typeof rawStand.distance === 'string' ? rawStand.distance : '')),
  };
}

function isRouteLikeItem(item) {
  if (!item || typeof item !== 'object') return false;
  return Boolean(
    item.matchType === 'corridor_intersection' ||
    item.match_type === 'corridor_intersection' ||
    item.routeId ||
    item.route_id ||
    item.routeType ||
    item.stops ||
    item.pathCoordinates ||
    item.originStandId ||
    item.nearestPoint ||
    item.nearest_point ||
    item.corridorDistanceMeters !== undefined ||
    item.corridor_distance_meters !== undefined
  );
}

function normalizeNearbyResponse(response, lat, lng, radius) {
  const root = (response && typeof response === 'object' && response.data && !Array.isArray(response.data))
    ? response.data
    : response;

  // Read nearbyRoutes and nearbyStands independently from the backend response
  const rawRoutes = Array.isArray(root?.nearbyRoutes)
    ? root.nearbyRoutes
    : Array.isArray(root?.routes)
      ? root.routes
      : Array.isArray(root?.nearbyCorridors)
        ? root.nearbyCorridors
        : Array.isArray(root?.corridors)
          ? root.corridors
          : Array.isArray(root?.results)
            ? root.results.filter(isRouteLikeItem)
            : Array.isArray(response?.data)
              ? response.data.filter(isRouteLikeItem)
              : [];

  const rawStands = Array.isArray(root?.nearbyStands)
    ? root.nearbyStands
    : Array.isArray(root?.stands)
      ? root.stands
      : Array.isArray(root?.nearbyStops)
        ? root.nearbyStops
        : Array.isArray(root?.results)
          ? root.results.filter((item) => !isRouteLikeItem(item))
          : Array.isArray(response?.data)
            ? response.data.filter((item) => !isRouteLikeItem(item))
            : [];

  const stands = rawStands.map(normalizeNearbyStand).filter(Boolean);
  const standsById = new Map(
    stands.filter((s) => isValidRealId(s.id)).map((s) => [String(s.id), s])
  );

  // Deduplicate routes by real ID and merge stand + corridor match metadata
  const routeMap = new Map();

  rawRoutes.forEach((rawRoute, idx) => {
    if (!rawRoute || typeof rawRoute !== 'object') return;

    const normalized = normalizeRouteData(
      !rawRoute.pathCoordinates && Array.isArray(rawRoute.geometry)
        ? { ...rawRoute, pathCoordinates: rawRoute.geometry }
        : rawRoute
    );
    const rawRouteId = rawRoute.routeId ?? rawRoute.route_id ?? rawRoute.id ?? normalized.id;
    const realRouteId = isValidRealId(rawRouteId) ? rawRouteId : null;
    const dedupeKey = realRouteId ? String(realRouteId) : `route-${normalized.name || idx}-${idx}`;

    const rawMatchType = String(rawRoute.matchType ?? rawRoute.match_type ?? '').trim().toLowerCase();
    const isCorridorMatch =
      rawRoute.matchedViaCorridor === true ||
      rawMatchType === 'corridor_intersection' ||
      rawMatchType === 'corridor' ||
      rawMatchType === 'both' ||
      rawMatchType === 'stand_and_corridor' ||
      rawRoute.corridorDistanceMeters !== undefined ||
      rawRoute.corridor_distance_meters !== undefined ||
      rawRoute.nearestPoint !== undefined ||
      rawRoute.nearest_point !== undefined;

    const linkedStands = Array.isArray(rawRoute.stands)
      ? rawRoute.stands.map(normalizeNearbyStand).filter(Boolean)
      : Array.isArray(rawRoute.nearbyStands)
        ? rawRoute.nearbyStands.map(normalizeNearbyStand).filter(Boolean)
        : Array.isArray(rawRoute.linkedStands)
          ? rawRoute.linkedStands.map(normalizeNearbyStand).filter(Boolean)
          : [];

    // Resolve only real IDs from rawRoute.nearbyStandIds against returned nearbyStands
    if (Array.isArray(rawRoute.nearbyStandIds)) {
      const seenLinked = new Set(linkedStands.filter((s) => s.id).map((s) => String(s.id)));
      rawRoute.nearbyStandIds.forEach((sid) => {
        if (!isValidRealId(sid)) return;
        const key = String(sid);
        if (seenLinked.has(key)) return;
        const matchedStand = standsById.get(key);
        if (matchedStand) {
          linkedStands.push(matchedStand);
          seenLinked.add(key);
        }
      });
    }

    const rawStandId = rawRoute.standId ?? rawRoute.stand_id ?? null;
    const fallbackStandName = rawRoute.standName || rawRoute.stand_name || '';
    if (linkedStands.length === 0 && (isValidRealId(rawStandId) || fallbackStandName)) {
      const standDistMeters = parseDistanceMeters(rawRoute.standDistanceMeters ?? rawRoute.stand_distance_meters);
      linkedStands.push({
        id: isValidRealId(rawStandId) ? rawStandId : null,
        name: fallbackStandName || 'Auto Stand',
        bengaliName: '',
        distanceMeters: standDistMeters,
        distanceText: standDistMeters !== null ? formatDistanceMeters(standDistMeters) : '',
      });
    }

    const isStandMatch =
      rawRoute.matchedViaStand === true ||
      rawMatchType === 'stand' ||
      rawMatchType === 'stop' ||
      rawMatchType === 'nearby_stand' ||
      rawMatchType === 'both' ||
      rawMatchType === 'stand_and_corridor' ||
      linkedStands.length > 0;

    const corridorDistanceMeters = parseDistanceMeters(
      rawRoute.corridorDistanceMeters ??
      rawRoute.corridor_distance_meters ??
      (isCorridorMatch ? (rawRoute.distanceMeters ?? rawRoute.distance_meters ?? rawRoute.distance_m ?? rawRoute.distance) : null)
    );

    const distanceMeters = parseDistanceMeters(
      rawRoute.distanceMeters ??
      rawRoute.distance_meters ??
      rawRoute.distance_m ??
      corridorDistanceMeters ??
      rawRoute.standDistanceMeters
    );

    const nearestPoint = extractNearestPoint(rawRoute);

    // Ensure originStandId never carries a synthetic ID like 'nearby'
    const safeOriginStandId = isValidRealId(normalized.originStandId) ? normalized.originStandId : null;
    const safeDestStandId = isValidRealId(normalized.destinationStandId) ? normalized.destinationStandId : null;

    const existing = routeMap.get(dedupeKey);
    if (existing) {
      // Merge linked stands without duplicating
      const seenStandKeys = new Set(existing.linkedStands.map((s) => s.id ? `id:${s.id}` : `name:${s.name.toLowerCase()}`));
      linkedStands.forEach((st) => {
        const key = st.id ? `id:${st.id}` : `name:${st.name.toLowerCase()}`;
        if (!seenStandKeys.has(key)) {
          existing.linkedStands.push(st);
          seenStandKeys.add(key);
        }
      });

      existing.matchedByStand = existing.matchedByStand || isStandMatch;
      existing.matchedByCorridor = existing.matchedByCorridor || isCorridorMatch;
      existing.matchType = existing.matchedByStand && existing.matchedByCorridor
        ? 'both'
        : existing.matchedByCorridor
          ? 'corridor_intersection'
          : 'stand';

      if (corridorDistanceMeters !== null && (existing.corridorDistanceMeters === null || corridorDistanceMeters < existing.corridorDistanceMeters)) {
        existing.corridorDistanceMeters = corridorDistanceMeters;
      }
      if (distanceMeters !== null && (existing.distanceMeters === null || distanceMeters < existing.distanceMeters)) {
        existing.distanceMeters = distanceMeters;
        existing.distanceText = formatDistanceMeters(distanceMeters);
      }
      if (!existing.nearestPoint && nearestPoint) {
        existing.nearestPoint = nearestPoint;
      }
      if (!existing.hasValidGeometry && normalized.hasValidGeometry) {
        existing.hasValidGeometry = true;
        existing.pathCoordinates = normalized.pathCoordinates;
      }
      return;
    }

    const matchType = isStandMatch && isCorridorMatch
      ? 'both'
      : isCorridorMatch
        ? 'corridor_intersection'
        : 'stand';

    routeMap.set(dedupeKey, {
      ...normalized,
      id: realRouteId || normalized.id,
      originStandId: safeOriginStandId,
      destinationStandId: safeDestStandId,
      matchType,
      matchedByStand: isStandMatch,
      matchedByCorridor: isCorridorMatch,
      corridorDistanceMeters,
      distanceMeters,
      distanceText: rawRoute.distanceText || (distanceMeters !== null ? formatDistanceMeters(distanceMeters) : ''),
      linkedStands,
      nearestPoint,
    });
  });

  const routes = Array.from(routeMap.values());

  return {
    success: true,
    radius,
    location: { lat, lng },
    routes,
    stands,
    nearbyRoutes: routes,
    nearbyStands: stands,
  };
}

/**
 * Unified Transit Service Layer
 * 
 * Provides an abstraction for all transit operations.
 * - When VITE_USE_MOCK_DATA is 'true' (or by default in development), delegates to the mock adapter.
 * - When VITE_USE_MOCK_DATA is 'false', issues HTTP requests to the live backend.
 * - In live mode, failures are reported honestly and never silently replaced with fabricated mock data.
 * - Data normalization and coordinate conversion are handled here to keep presentation components pure.
 */
export const transitService = {
  /**
   * Check whether the app is currently in mock mode or live API mode.
   */
  isMockMode() {
    return USE_MOCK_DATA;
  },

  /**
   * Retrieves all regular auto stands and their terminal coordinates.
   * Backend endpoint: GET /api/stands
   *
   * Filters out intermediate route stoppages so that only true auto stands
   * appear as independent markers in the default map view.
   */
  async getStands() {
    if (USE_MOCK_DATA) {
      return mockTransitService.getStands();
    }

    try {
      const response = await apiClient.get(ENDPOINTS.stands);
      const rawList = response.data || response;
      const list = Array.isArray(rawList) ? rawList : [];

      const normalizedStands = list
        .map((stand) => {
          const coords = normalizeSingleCoordinate(
            stand.coordinates || stand.coords || [stand.latitude || stand.lat, stand.longitude || stand.lng]
          );
          return {
            ...stand,
            coordinates: coords
          };
        })
        .filter((stand) => stand.coordinates && isRegularAutoStand(stand));

      return {
        success: true,
        data: normalizedStands,
        count: normalizedStands.length
      };
    } catch (err) {
      console.error('[transitService] getStands failed against live backend:', err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Retrieves a specific auto stand by ID.
   * Backend endpoint: GET /api/stands/:id
   */
  async getStandById(standId) {
    if (USE_MOCK_DATA) {
      return mockTransitService.getStandById(standId);
    }

    try {
      const response = await apiClient.get(ENDPOINTS.standDetail(standId));
      return {
        success: true,
        data: response.data || response
      };
    } catch (err) {
      console.error(`[transitService] getStandById(${standId}) failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Searches locations and auto stands for autocompletion.
   * Backend endpoint: GET /api/locations/search?q=query
   */
  async searchLocations(query = '') {
    if (USE_MOCK_DATA) {
      return mockTransitService.searchLocations(query);
    }

    try {
      const response = await apiClient.get(ENDPOINTS.searchLocations, { q: query });
      const rawList = response.data || response;
      return {
        success: true,
        data: Array.isArray(rawList) ? rawList : [],
        count: Array.isArray(rawList) ? rawList.length : 0
      };
    } catch (err) {
      console.error(`[transitService] searchLocations('${query}') failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Finds auto routes between two locations.
   * Backend endpoint: GET /api/routes/search?from=...&to=...
   * Returns normalized routes with road network coordinates and ordered stops.
   */
  async findRoutes(from = '', to = '', options = {}) {
    if (USE_MOCK_DATA) {
      const res = await mockTransitService.findRoutes(from, to, options);
      if (res.success && Array.isArray(res.data)) {
        return {
          ...res,
          data: res.data.map(normalizeRouteData)
        };
      }
      return res;
    }

    try {
      const params = { from, to, ...options };
      const response = await apiClient.get(ENDPOINTS.findRoutes, params);
      const rawList = Array.isArray(response.data) ? response.data : (Array.isArray(response) ? response : []);
      const normalizedRoutes = rawList.map(normalizeRouteData);

      return {
        success: true,
        data: normalizedRoutes,
        count: normalizedRoutes.length,
        query: { from, to, options }
      };
    } catch (err) {
      console.error(`[transitService] findRoutes('${from}', '${to}') failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Retrieves all routes available from a particular auto stand.
   * Backend endpoint: GET /api/stands/:id/routes
   */
  async getRoutesByStand(standId) {
    if (USE_MOCK_DATA) {
      const res = await mockTransitService.getRoutesByStand(standId);
      if (res.success && Array.isArray(res.data)) {
        return {
          ...res,
          data: res.data.map(normalizeRouteData)
        };
      }
      return res;
    }

    try {
      const response = await apiClient.get(ENDPOINTS.standRoutes(standId));
      const rawList = Array.isArray(response.data) ? response.data : (Array.isArray(response) ? response : []);
      const normalizedRoutes = rawList.map(normalizeRouteData);

      return {
        success: true,
        data: normalizedRoutes,
        count: normalizedRoutes.length
      };
    } catch (err) {
      console.error(`[transitService] getRoutesByStand('${standId}') failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Retrieves complete route details and road-following geometry for a specific route.
   * Backend endpoint: GET /api/routes/:id
   * 
   * Returns:
   * - route ID
   * - start stop
   * - destination stop
   * - ordered intermediate stops
   * - complete ordered path coordinates along the actual road network
   */
  async getRouteDetail(routeId) {
    if (USE_MOCK_DATA) {
      const res = await mockTransitService.getRouteDetail(routeId);
      if (res.success && res.data) {
        return {
          success: true,
          data: normalizeRouteData(res.data)
        };
      }
      return res;
    }

    try {
      const response = await apiClient.get(ENDPOINTS.routeDetail(routeId));
      const rawRoute = response.data || response;
      if (!rawRoute || typeof rawRoute !== 'object') {
        throw new Error(`Route payload for '${routeId}' is invalid or empty.`);
      }

      const normalized = normalizeRouteData(rawRoute);
      return {
        success: true,
        data: normalized
      };
    } catch (err) {
      console.error(`[transitService] getRouteDetail('${routeId}') failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Retrieves ordered intermediate stops for a specific route.
   * Backend endpoint: GET /api/routes/:id/stops
   */
  async getRouteStops(routeId) {
    if (USE_MOCK_DATA) {
      const res = await mockTransitService.getRouteStops(routeId);
      if (res.success && Array.isArray(res.data)) {
        return {
          ...res,
          data: res.data.map((s, idx) => normalizeStop(s, idx + 1))
        };
      }
      return res;
    }

    try {
      const response = await apiClient.get(ENDPOINTS.routeStops(routeId));
      const rawList = Array.isArray(response.data) ? response.data : (Array.isArray(response) ? response : []);
      const normalized = rawList.map((s, idx) => normalizeStop(s, idx + 1));

      return {
        success: true,
        data: normalized,
        count: normalized.length
      };
    } catch (err) {
      console.error(`[transitService] getRouteStops('${routeId}') failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  },

  /**
   * Finds auto stands and routes within `radius` metres of a user's coordinates.
   * Backend endpoint: GET /api/discovery/nearby?lat=...&lng=...&radius=100
   * Never returns fabricated default/mock data when nothing is found.
   */
  async findNearbyAutos({ lat, lng, radius = 100 }) {
    if (USE_MOCK_DATA) {
      return {
        success: true,
        radius,
        location: { lat, lng },
        routes: [],
        stands: []
      };
    }

    try {
      const response = await apiClient.get(ENDPOINTS.nearbyAutos, {
        lat,
        lng,
        radius
      });
      return normalizeNearbyResponse(response, lat, lng, radius);
    } catch (err) {
      console.error(`[transitService] findNearbyAutos(${lat}, ${lng}, ${radius}) failed:`, err);
      return {
        success: false,
        error: err.message,
        status: err.status || 500
      };
    }
  }
};
