import React, { useEffect, useMemo, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { Crosshair, ExternalLink, Loader2, MapPin, Navigation, Trash2 } from 'lucide-react';
import type { Cafe, PlayerLocation } from '../../types';
import {
  DEFAULT_INDIA_CENTER,
  GOOGLE_MAPS_API_KEY,
  GOOGLE_MAPS_ATTRIBUTION_ID,
  INDIA_CITY_PRESETS,
  buildGoogleMapsDirectionsUrl,
  buildGoogleMapsSearchUrl,
  extractLatLngFromMapLink,
  formatDistanceKm,
  getDistanceToCafeKm,
  getValidCoordinates,
  hasValidCoordinates,
  isGoogleMapsConfigured,
  requestCurrentGPSPosition,
} from '../../services/location';
import { formatINR, getMinCafeRate } from '../../services/integrations';

interface MapWrapperProps {
  children: React.ReactNode;
}

export const HavocMapProvider: React.FC<MapWrapperProps> = ({ children }) => {
  if (!isGoogleMapsConfigured()) {
    return <>{children}</>;
  }
  return (
    <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="IN">
      {children}
    </APIProvider>
  );
};

// --- Bounds fitter helper using primitive keys to avoid effect loops ---
const FitPointsHelper: React.FC<{ pointsKey: string; defaultZoom?: number }> = ({
  pointsKey,
  defaultZoom = 14,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !pointsKey) return;
    const coords = pointsKey
      .split('|')
      .map((pair) => {
        const [latStr, lngStr] = pair.split(',');
        const lat = Number(latStr);
        const lng = Number(lngStr);
        return hasValidCoordinates(lat, lng) ? { lat, lng } : null;
      })
      .filter((pt): pt is { lat: number; lng: number } => pt !== null);

    if (coords.length === 0) return;
    if (coords.length === 1) {
      map.setCenter(coords[0]);
      map.setZoom(defaultZoom);
      return;
    }

    let minLat = coords[0].lat;
    let maxLat = coords[0].lat;
    let minLng = coords[0].lng;
    let maxLng = coords[0].lng;
    for (const pt of coords) {
      if (pt.lat < minLat) minLat = pt.lat;
      if (pt.lat > maxLat) maxLat = pt.lat;
      if (pt.lng < minLng) minLng = pt.lng;
      if (pt.lng > maxLng) maxLng = pt.lng;
    }

    const bounds = {
      north: maxLat,
      south: minLat,
      east: maxLng,
      west: minLng,
    };
    map.fitBounds(bounds, 48);
  }, [map, pointsKey, defaultZoom]);

  return null;
};

// --- Owner Location Picker Map (Cafe Setup & Onboarding Step 1) ---
interface CafeLocationPickerProps {
  lat?: number;
  lng?: number;
  mapLink?: string;
  cityHint?: string;
  areaHint?: string;
  cafeName?: string;
  isHi?: boolean;
  onChange: (next: { lat?: number; lng?: number; mapLink?: string }) => void;
}

export const CafeLocationPicker: React.FC<CafeLocationPickerProps> = ({
  lat,
  lng,
  mapLink = '',
  cityHint = '',
  areaHint = '',
  cafeName = '',
  isHi = false,
  onChange,
}) => {
  const [detecting, setDetecting] = useState(false);
  const [linkInput, setLinkInput] = useState(mapLink);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const pinCoords = getValidCoordinates(lat, lng);
  const hasPin = pinCoords !== null;

  // Sync link input when prop updates externally
  useEffect(() => {
    setLinkInput(mapLink);
  }, [mapLink]);

  const initialCenter = useMemo(() => {
    const coords = getValidCoordinates(lat, lng);
    if (coords) return coords;
    const matchedCity = INDIA_CITY_PRESETS.find(
      (c) => cityHint && c.name.toLowerCase() === cityHint.trim().toLowerCase()
    );
    return matchedCity ? { lat: matchedCity.lat, lng: matchedCity.lng } : DEFAULT_INDIA_CENTER;
  }, [lat, lng, cityHint]);

  const previewUrl = buildGoogleMapsSearchUrl({
    name: cafeName,
    address: '',
    area: areaHint,
    city: cityHint,
    lat,
    lng,
    mapLink,
  });

  const handleUseCurrentGps = async () => {
    setDetecting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const pos = await requestCurrentGPSPosition();
      const autoLink = `https://www.google.com/maps/search/?api=1&query=${pos.lat.toFixed(6)},${pos.lng.toFixed(6)}`;
      setLinkInput(autoLink);
      onChange({ lat: pos.lat, lng: pos.lng, mapLink: autoLink });
      setInfoMsg(
        isHi
          ? 'कैफे की लाइव GPS लोकेशन पिन हो गई है!'
          : 'Cafe live GPS location pinned successfully!'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not detect GPS location.');
    } finally {
      setDetecting(false);
    }
  };

  const handleLinkPaste = (value: string) => {
    setLinkInput(value);
    setErrorMsg(null);
    setInfoMsg(null);
    const extracted = extractLatLngFromMapLink(value);
    if (extracted) {
      const normalizedLink = value.startsWith('http')
        ? value.trim()
        : `https://www.google.com/maps/search/?api=1&query=${extracted.lat.toFixed(6)},${extracted.lng.toFixed(6)}`;
      onChange({ lat: extracted.lat, lng: extracted.lng, mapLink: normalizedLink });
      setInfoMsg(
        isHi
          ? 'लिंक से लोकेशन पिन अपने आप निकाल लिया गया!'
          : 'Location coordinates extracted from link!'
      );
    } else {
      onChange({ lat, lng, mapLink: value.trim() });
    }
  };

  const handleMapClick = (ev: { detail?: { latLng?: { lat: number; lng: number } | null } }) => {
    const clicked = ev.detail?.latLng;
    if (!clicked || !hasValidCoordinates(clicked.lat, clicked.lng)) return;
    const autoLink = `https://www.google.com/maps/search/?api=1&query=${clicked.lat.toFixed(6)},${clicked.lng.toFixed(6)}`;
    setLinkInput(autoLink);
    setErrorMsg(null);
    setInfoMsg(
      isHi ? 'मैप पर कैफे का पिन अपडेट हो गया।' : 'Cafe pin updated on map.'
    );
    onChange({ lat: clicked.lat, lng: clicked.lng, mapLink: autoLink });
  };

  const handleClearPin = () => {
    setInfoMsg(null);
    setErrorMsg(null);
    setLinkInput('');
    onChange({ lat: undefined, lng: undefined, mapLink: '' });
  };

  const pointsKey = pinCoords ? `${pinCoords.lat.toFixed(6)},${pinCoords.lng.toFixed(6)}` : '';

  return (
    <div className="rounded-xl border border-[#262626] bg-[#0A0A0A] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-white flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#FF8A00]" />
            {isHi ? 'कैफे की सटीक लोकेशन (मैप पिन)' : 'Exact Cafe Location (Map Pin)'}
          </p>
          <p className="text-[11px] text-[#9CA3AF] mt-0.5">
            {isHi
              ? 'इससे पास वाले खिलाड़ियों को आपका कैफे सबसे पहले दिखेगा।'
              : 'Helps nearby players discover your cafe first and get directions.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={detecting}
            onClick={() => void handleUseCurrentGps()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] text-white text-xs font-bold hover:brightness-105 disabled:opacity-60 cursor-pointer"
          >
            {detecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crosshair className="w-3.5 h-3.5" />}
            {detecting
              ? isHi
                ? 'लोकेशन मिल रही है...'
                : 'Detecting...'
              : isHi
              ? 'कैफे की लाइव लोकेशन लें'
              : 'Use Current GPS Location'}
          </button>
          {hasPin && (
            <button
              type="button"
              onClick={handleClearPin}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#262626] text-xs text-[#9CA3AF] hover:text-[#EF4444] cursor-pointer"
              title={isHi ? 'पिन हटाएं' : 'Clear pin'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Paste Google Maps link or raw coordinates */}
      <div>
        <label className="block text-[11px] text-[#9CA3AF] mb-1">
          {isHi
            ? 'या Google Maps लिंक / निर्देशांक (lat, lng) पेस्ट करें'
            : 'Or paste a Google Maps link or coordinates (lat, lng)'}
        </label>
        <input
          type="text"
          value={linkInput}
          onChange={(e) => handleLinkPaste(e.target.value)}
          placeholder="https://www.google.com/maps/@28.6139,77.2090,17z or 28.6139, 77.2090"
          className="w-full rounded-lg border border-[#262626] bg-[#121212] px-3 py-2 text-xs text-white focus:border-[#FF8A00] focus:outline-none"
        />
      </div>

      {errorMsg && <p className="text-[11px] text-[#F59E0B]">{errorMsg}</p>}
      {infoMsg && <p className="text-[11px] text-[#10B981]">{infoMsg}</p>}

      {/* Interactive Google Map Picker */}
      {isGoogleMapsConfigured() ? (
        <div className="space-y-1.5">
          <div className="h-[250px] w-full rounded-xl overflow-hidden border border-[#262626]">
            <HavocMapProvider>
              <GoogleMap
                mapId="DEMO_MAP_ID"
                defaultCenter={initialCenter}
                defaultZoom={hasPin ? 16 : cityHint ? 11 : 5}
                gestureHandling="greedy"
                internalUsageAttributionIds={[GOOGLE_MAPS_ATTRIBUTION_ID]}
                onClick={handleMapClick}
                className="w-full h-full"
              >
                {pointsKey && <FitPointsHelper pointsKey={pointsKey} defaultZoom={16} />}
                {pinCoords && (
                  <AdvancedMarker
                    position={pinCoords}
                    title={cafeName || 'Cafe Location'}
                  >
                    <Pin background="#FF8A00" borderColor="#FFFFFF" glyphColor="#0A0A0A" />
                  </AdvancedMarker>
                )}
              </GoogleMap>
            </HavocMapProvider>
          </div>
          <p className="text-[11px] text-[#6B7280]">
            {isHi
              ? 'टिप: सही पिन लगाने के लिए मैप पर अपने कैफे की जगह क्लिक करें।'
              : 'Tip: Click directly on the map to move your cafe pin to the exact entrance.'}
          </p>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-[#262626] bg-[#121212] px-3 py-3 text-[11px] text-[#9CA3AF]">
          {pinCoords
            ? `Pinned coordinates saved: ${pinCoords.lat.toFixed(5)}, ${pinCoords.lng.toFixed(5)}.`
            : 'Click "Use Current GPS Location" or paste a Google Maps link to pin your cafe.'}
        </div>
      )}

      {/* Coordinates readout + external preview */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
        <span className="font-mono text-[#9CA3AF]">
          {pinCoords
            ? `Pinned: ${pinCoords.lat.toFixed(5)}, ${pinCoords.lng.toFixed(5)}`
            : isHi
            ? 'अभी पिन सेट नहीं है'
            : 'No GPS pin set yet'}
        </span>
        {(hasPin || mapLink || cityHint) && (
          <a
            href={previewUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#22D3EE] hover:underline font-medium"
          >
            {isHi ? 'Google Maps में देखें' : 'Preview on Google Maps'}
            <ExternalLink className="w-3 h-3" />
          </a>
        )}
      </div>
    </div>
  );
};

// --- Individual Cafe Marker + Anchored InfoWindow ---
const CafeMapMarkerItem: React.FC<{
  cafe: Cafe;
  freeSeats: number;
  totalSeats: number;
  distanceKm: number | null;
  playerLocation: PlayerLocation | null;
  isSelected: boolean;
  onSelectMarker: (cafeId: string | null) => void;
  onOpenCafe: (cafe: Cafe) => void;
}> = ({
  cafe,
  freeSeats,
  totalSeats,
  distanceKm,
  playerLocation,
  isSelected,
  onSelectMarker,
  onOpenCafe,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  if (!hasValidCoordinates(cafe.lat, cafe.lng)) return null;

  const minRate = getMinCafeRate(cafe);
  const directionsUrl = buildGoogleMapsDirectionsUrl(cafe, playerLocation);

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: cafe.lat, lng: cafe.lng }}
        title={cafe.name}
        onClick={() => onSelectMarker(isSelected ? null : cafe.id)}
      >
        <Pin
          background={isSelected ? '#22D3EE' : '#FF8A00'}
          borderColor="#FFFFFF"
          glyphColor="#0A0A0A"
          scale={isSelected ? 1.2 : 1.0}
        />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow
          anchor={marker}
          maxWidth={250}
          onCloseClick={() => onSelectMarker(null)}
        >
          <div className="p-1 text-[#0A0A0A] space-y-1.5 min-w-[200px]">
            <p className="font-bold text-sm leading-tight">{cafe.name}</p>
            <p className="text-[11px] text-[#52525B]">
              {cafe.area}, {cafe.city}
              {distanceKm !== null ? ` · ${formatDistanceKm(distanceKm)}` : ''}
            </p>
            <div className="flex items-center justify-between text-[11px] font-semibold">
              <span>{minRate.amount > 0 ? `From ${formatINR(minRate.amount)}${minRate.suffix}` : 'Rates on profile'}</span>
              <span className={freeSeats > 0 ? 'text-[#059669]' : 'text-[#DC2626]'}>
                {freeSeats}/{totalSeats} free
              </span>
            </div>
            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onOpenCafe(cafe)}
                className="flex-1 rounded-md bg-[#0A0A0A] px-2.5 py-1.5 text-[11px] font-bold text-white cursor-pointer hover:bg-[#262626]"
              >
                View & Book
              </button>
              <a
                href={directionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] px-2 py-1.5 text-[11px] font-semibold text-[#0A0A0A] hover:bg-[#F4F4F5]"
              >
                <Navigation className="w-3 h-3" /> Route
              </a>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

// --- Multi-Cafe Explore Map (Player Side) ---
interface ExploreCafesMapProps {
  cafes: Cafe[];
  getAvailability: (cafeId: string) => { free: number; total: number };
  playerLocation: PlayerLocation | null;
  onSelectCafe: (cafe: Cafe) => void;
}

export const ExploreCafesMap: React.FC<ExploreCafesMapProps> = ({
  cafes,
  getAvailability,
  playerLocation,
  onSelectCafe,
}) => {
  const [selectedCafeId, setSelectedCafeId] = useState<string | null>(null);

  const pinnedCafes = useMemo(
    () => cafes.filter((c) => hasValidCoordinates(c.lat, c.lng)),
    [cafes]
  );

  const pointsKey = useMemo(() => {
    const pts: string[] = [];
    if (playerLocation && hasValidCoordinates(playerLocation.lat, playerLocation.lng)) {
      pts.push(`${playerLocation.lat.toFixed(6)},${playerLocation.lng.toFixed(6)}`);
    }
    for (const c of pinnedCafes) {
      const coords = getValidCoordinates(c.lat, c.lng);
      if (coords) {
        pts.push(`${coords.lat.toFixed(6)},${coords.lng.toFixed(6)}`);
      }
    }
    return pts.join('|');
  }, [pinnedCafes, playerLocation]);

  const defaultCenter =
    playerLocation && hasValidCoordinates(playerLocation.lat, playerLocation.lng)
      ? { lat: playerLocation.lat, lng: playerLocation.lng }
      : pinnedCafes[0] && hasValidCoordinates(pinnedCafes[0].lat, pinnedCafes[0].lng)
      ? { lat: pinnedCafes[0].lat, lng: pinnedCafes[0].lng }
      : DEFAULT_INDIA_CENTER;

  if (!isGoogleMapsConfigured()) {
    return (
      <div className="rounded-2xl border border-[#262626] bg-[#121212] p-8 text-center space-y-2">
        <MapPin className="w-7 h-7 text-[#FF8A00] mx-auto" />
        <p className="text-sm font-semibold text-white">Interactive map unavailable right now</p>
        <p className="text-xs text-[#9CA3AF]">
          Use the List view to sort cafes by live distance and open directions in Google Maps.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="h-[420px] w-full rounded-2xl overflow-hidden border border-[#262626]">
        <HavocMapProvider>
          <GoogleMap
            mapId="DEMO_MAP_ID"
            defaultCenter={defaultCenter}
            defaultZoom={playerLocation ? 12 : 5}
            gestureHandling="greedy"
            internalUsageAttributionIds={[GOOGLE_MAPS_ATTRIBUTION_ID]}
            className="w-full h-full"
          >
            {pointsKey && <FitPointsHelper pointsKey={pointsKey} defaultZoom={12} />}

            {playerLocation && hasValidCoordinates(playerLocation.lat, playerLocation.lng) && (
              <AdvancedMarker
                position={{ lat: playerLocation.lat, lng: playerLocation.lng }}
                title={playerLocation.label || 'Your Location'}
              >
                <div className="relative flex items-center justify-center">
                  <span className="absolute w-7 h-7 rounded-full bg-[#22D3EE]/35 animate-ping" />
                  <span className="relative w-4 h-4 rounded-full bg-[#22D3EE] border-2 border-white shadow-md" />
                </div>
              </AdvancedMarker>
            )}

            {pinnedCafes.map((cafe) => {
              const avail = getAvailability(cafe.id);
              const dist = getDistanceToCafeKm(cafe, playerLocation);
              return (
                <CafeMapMarkerItem
                  key={cafe.id}
                  cafe={cafe}
                  freeSeats={avail.free}
                  totalSeats={avail.total}
                  distanceKm={dist}
                  playerLocation={playerLocation}
                  isSelected={selectedCafeId === cafe.id}
                  onSelectMarker={setSelectedCafeId}
                  onOpenCafe={onSelectCafe}
                />
              );
            })}
          </GoogleMap>
        </HavocMapProvider>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF] px-1">
        <div className="flex items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="w-2.5 h-2.5 rounded-full bg-[#FF8A00]" /> Gaming Cafe ({pinnedCafes.length} pinned)
          </span>
          {playerLocation && (
            <span className="inline-flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-[#22D3EE]" /> Your location
            </span>
          )}
        </div>
        {pinnedCafes.length < cafes.length && (
          <span>{cafes.length - pinnedCafes.length} cafe(s) without GPS pin yet</span>
        )}
      </div>
    </div>
  );
};

// --- Single Cafe Location Map (Cafe Profile Page) ---
interface CafeSingleLocationMapProps {
  cafe: Cafe;
  playerLocation: PlayerLocation | null;
}

export const CafeSingleLocationMap: React.FC<CafeSingleLocationMapProps> = ({
  cafe,
  playerLocation,
}) => {
  const cafeCoords = getValidCoordinates(cafe.lat, cafe.lng);
  const hasPin = cafeCoords !== null;
  const distanceKm = getDistanceToCafeKm(cafe, playerLocation);
  const directionsUrl = buildGoogleMapsDirectionsUrl(cafe, playerLocation);
  const searchUrl = buildGoogleMapsSearchUrl(cafe);

  const pointsKey = useMemo(() => {
    const pts: string[] = [];
    const cCoords = getValidCoordinates(cafe.lat, cafe.lng);
    if (cCoords) {
      pts.push(`${cCoords.lat.toFixed(6)},${cCoords.lng.toFixed(6)}`);
    }
    const pCoords = playerLocation ? getValidCoordinates(playerLocation.lat, playerLocation.lng) : null;
    if (pCoords) {
      pts.push(`${pCoords.lat.toFixed(6)},${pCoords.lng.toFixed(6)}`);
    }
    return pts.join('|');
  }, [cafe.lat, cafe.lng, playerLocation]);

  return (
    <div className="rounded-2xl border border-[#262626] bg-[#121212] p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-base text-white flex items-center gap-2">
            <MapPin className="w-4 h-4 text-[#FF8A00]" />
            Location & Directions
          </h2>
          <p className="text-xs text-[#9CA3AF] mt-1">
            {[cafe.address, cafe.area, cafe.city].filter(Boolean).join(', ')}
            {distanceKm !== null && (
              <span className="ml-2 font-mono font-semibold text-[#22D3EE]">
                · {formatDistanceKm(distanceKm)}
              </span>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={directionsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#FF8A00] to-[#F73B00] px-3.5 py-2 text-xs font-bold text-white hover:brightness-105"
          >
            <Navigation className="w-3.5 h-3.5" /> Get Directions
          </a>
          <a
            href={searchUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#262626] bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-white hover:border-[#22D3EE]"
          >
            Open Map <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {hasPin && isGoogleMapsConfigured() ? (
        <div className="h-[260px] w-full rounded-xl overflow-hidden border border-[#262626]">
          <HavocMapProvider>
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={{ lat: cafe.lat!, lng: cafe.lng! }}
              defaultZoom={15}
              gestureHandling="cooperative"
              internalUsageAttributionIds={[GOOGLE_MAPS_ATTRIBUTION_ID]}
              className="w-full h-full"
            >
              {pointsKey && <FitPointsHelper pointsKey={pointsKey} defaultZoom={15} />}
              <AdvancedMarker position={{ lat: cafe.lat!, lng: cafe.lng! }} title={cafe.name}>
                <Pin background="#FF8A00" borderColor="#FFFFFF" glyphColor="#0A0A0A" />
              </AdvancedMarker>
              {playerLocation && hasValidCoordinates(playerLocation.lat, playerLocation.lng) && (
                <AdvancedMarker
                  position={{ lat: playerLocation.lat, lng: playerLocation.lng }}
                  title={playerLocation.label || 'Your location'}
                >
                  <div className="relative flex items-center justify-center">
                    <span className="absolute w-6 h-6 rounded-full bg-[#22D3EE]/35 animate-ping" />
                    <span className="relative w-3.5 h-3.5 rounded-full bg-[#22D3EE] border-2 border-white shadow" />
                  </div>
                </AdvancedMarker>
              )}
            </GoogleMap>
          </HavocMapProvider>
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-[#262626] bg-[#0A0A0A] px-4 py-6 text-center text-xs text-[#9CA3AF]">
          {hasPin
            ? `Coordinates: ${cafe.lat!.toFixed(5)}, ${cafe.lng!.toFixed(5)}. Tap "Get Directions" to navigate via Google Maps.`
            : 'Exact map pin not added yet. Tap "Get Directions" to search this cafe address in Google Maps.'}
        </div>
      )}
    </div>
  );
};
