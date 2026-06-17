import { useState, useEffect, useRef } from "react";
import { MapContainer, TileLayer, Marker, Popup, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import L from "leaflet";
import { Locate, Search, Loader2, ArrowLeft, Navigation, X, Filter } from "lucide-react";

import type { Toilet } from "./types";
import { fetchNearbyToilets, searchAddress } from "./services/api";
import type { GeocodingResult } from "./services/api";
import { useGeolocation } from "./hooks/useGeolocation";
import ToiletCard from "./components/ToiletCard";
import RoutingMachine from "./components/RoutingMachine";
import RouteInfoBar from "./components/RouteInfoBar";
import { getToiletAmenities, parseGenderInfo } from "./utils/toiletHelpers";
import "./App.css";

// ─── Fix Leaflet default icons ───────────────────────────────────
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Custom toilet marker
const toiletIcon = new L.DivIcon({
  html: `<div class="toilet-marker"><svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14"/><path d="M2 20h20"/><path d="M14 12v.01"/></svg></div>`,
  className: "toilet-div-icon",
  iconSize: [40, 40],
  iconAnchor: [20, 40],
  popupAnchor: [0, -40],
});

// User location marker
const userIcon = new L.DivIcon({
  html: `<div class="user-marker"><div class="user-marker__pulse"></div><div class="user-marker__dot"></div></div>`,
  className: "user-div-icon",
  iconSize: [24, 24],
  iconAnchor: [12, 12],
});

// ─── Map Controller (flies to position) ──────────────────────────
function MapController({ position }: { position: L.LatLng | null }) {
  const map = useMap();
  useEffect(() => {
    if (position) {
      map.flyTo(position, 15, { duration: 1.5 });
    }
  }, [position, map]);
  return null;
}

// ─── Main App ────────────────────────────────────────────────────
export default function App() {
  const { position, loading: locLoading, locate } = useGeolocation();
  const [toilets, setToilets] = useState<Toilet[]>([]);
  const [fetching, setFetching] = useState(false);
  const [selectedToilet, setSelectedToilet] = useState<Toilet | null>(null);
  const [routeTo, setRouteTo] = useState<Toilet | null>(null);
  const [routingMode, setRoutingMode] = useState<"driving" | "walking" | "cycling">("walking");
  const [routeInfo, setRouteInfo] = useState<{
    totalDistance: number;
    totalTime: number;
  } | null>(null);


  // Address search & geocoding states
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<GeocodingResult[]>([]);
  const [searchOrigin, setSearchOrigin] = useState<L.LatLng | null>(null);
  const [searchRadius, setSearchRadius] = useState<number>(5000); // 5km default
  const [searchBbox, setSearchBbox] = useState<[number, number, number, number] | null>(null);

  // Filter settings panel states
  const [showFilters, setShowFilters] = useState(false);
  const [filterAccessible, setFilterAccessible] = useState(false);
  const [filterFree, setFilterFree] = useState(false);
  const [filterUnisex, setFilterUnisex] = useState(false);

  // Mobile sliding drawer states
  const [sidebarState, setSidebarState] = useState<"collapsed" | "half" | "expanded">("half");

  // Sync geolocated position to searchOrigin initially
  useEffect(() => {
    if (position) {
      setSearchOrigin(position);
    }
  }, [position]);

  // Fetch toilets when searchOrigin, searchRadius, or searchBbox changes
  useEffect(() => {
    if (searchOrigin) {
      loadToilets(searchOrigin.lat, searchOrigin.lng, searchRadius, searchBbox);
    }
  }, [searchOrigin, searchRadius, searchBbox]);

  // Address suggestions debouncer
  useEffect(() => {
    if (searchQuery.trim().length < 3) {
      setSuggestions([]);
      return;
    }
    const delay = setTimeout(async () => {
      const results = await searchAddress(searchQuery);
      setSuggestions(results);
    }, 600);
    return () => clearTimeout(delay);
  }, [searchQuery]);

  const loadToilets = async (
    lat: number,
    lon: number,
    radius: number,
    bbox: [number, number, number, number] | null
  ) => {
    setFetching(true);
    try {
      const data = await fetchNearbyToilets(lat, lon, radius, bbox);
      setToilets(data);
    } catch (err) {
      console.error(err);
    } finally {
      setFetching(false);
    }
  };

  const handleGetDirections = (toilet: Toilet) => {
    setRouteTo(toilet);
    setRouteInfo(null);
    // Expand drawer on mobile when get directions is clicked so they can see cancellation options
    setSidebarState("half");
  };

  const handleCancelRoute = () => {
    setRouteTo(null);
    setRouteInfo(null);
  };

  const handleSelectSuggestion = (s: GeocodingResult) => {
    const coords = L.latLng(parseFloat(s.lat), parseFloat(s.lon));
    
    // Parse suggestion boundingbox if available
    if (s.boundingbox && s.boundingbox.length === 4) {
      let minLat = parseFloat(s.boundingbox[0]);
      let maxLat = parseFloat(s.boundingbox[1]);
      let minLon = parseFloat(s.boundingbox[2]);
      let maxLon = parseFloat(s.boundingbox[3]);

      const latSpan = maxLat - minLat;
      const lonSpan = maxLon - minLon;

      // Safeguard: If boundingbox covers too massive an area (e.g. >50km highway length),
      // clip it to a ~20km segment centered around the suggestion's main point.
      if (latSpan > 0.5 || lonSpan > 0.5) {
        minLat = coords.lat - 0.1;
        maxLat = coords.lat + 0.1;
        minLon = coords.lng - 0.1;
        maxLon = coords.lng + 0.1;
      }

      setSearchBbox([minLat, minLon, maxLat, maxLon]);
    } else {
      setSearchBbox(null);
    }

    setSearchOrigin(coords);
    setSearchQuery(s.display_name);
    setSuggestions([]);
    // Collapse suggestions and focus map
    setSidebarState("half");
  };

  const handleLocateClick = () => {
    setSearchBbox(null);
    setSearchQuery("");
    setSuggestions([]);
    locate();
  };

  const touchStartY = useRef<number>(0);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const touchEndY = e.changedTouches[0].clientY;
    const deltaY = touchStartY.current - touchEndY; // Positive = drag up, Negative = drag down

    if (Math.abs(deltaY) < 40) return;

    setSidebarState((prev) => {
      if (deltaY > 0) {
        // Swiped up -> Expand
        if (prev === "collapsed") return "half";
        if (prev === "half") return "expanded";
        return "expanded";
      } else {
        // Swiped down -> Collapse
        if (prev === "expanded") return "half";
        if (prev === "half") return "collapsed";
        return "collapsed";
      }
    });
  };

  // Mobile sheet height cyclist
  const handleDragHandleClick = () => {
    setSidebarState((prev) => {
      if (prev === "collapsed") return "half";
      if (prev === "half") return "expanded";
      return "collapsed";
    });
  };

  // Filter toilets based on inputs
  const filteredToilets = toilets.filter((t) => {
    if (filterAccessible && !t.wheelchair) return false;
    if (filterFree && t.fee !== false) return false;
    if (filterUnisex) {
      const { unisex } = parseGenderInfo(t.tags);
      if (!unisex) return false;
    }
    return true;
  });

  return (
    <div className="app">
      {/* ── Sidebar ── */}
      <aside className={`sidebar sidebar--${sidebarState}`}>
        {/* Mobile Drag Handle */}
        <div 
          className="sidebar__drag-handle-wrapper" 
          onClick={handleDragHandleClick}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <div className="sidebar__drag-handle"></div>
        </div>

        <div className="sidebar__inner">
          {selectedToilet ? (
            /* ── Detailed Toilet View (Sourced strictly from verified map ID) ── */
            <div className="toilet-detail-panel">
              {/* Back Button and Vector Header */}
              <div className="toilet-detail-panel__vector-header">
                <button
                  className="btn-back"
                  onClick={() => {
                    setSelectedToilet(null);
                    handleCancelRoute();
                  }}
                  title="Back to list"
                >
                  <ArrowLeft size={20} />
                </button>
                <div className="toilet-detail-panel__graphic">
                  <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="graphic-svg">
                    <path d="M18 20V6a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v14" />
                    <path d="M2 20h20" />
                    <path d="M14 12v.01" />
                  </svg>
                  <span>Verified Restroom Listing</span>
                </div>
              </div>

              <div className="toilet-detail-panel__content">
                {/* Title Section */}
                <div className="toilet-detail-panel__title-section">
                  <h2 className="toilet-detail-panel__title">
                    {selectedToilet.name || "Public Toilet"}
                  </h2>
                  {selectedToilet.distance_meters != null && (
                    <span className="toilet-detail-panel__distance">
                      {selectedToilet.distance_meters < 1000
                        ? `${Math.round(selectedToilet.distance_meters)}m away`
                        : `${(selectedToilet.distance_meters / 1000).toFixed(1)}km away`}
                    </span>
                  )}
                </div>

                {/* Gender and other Badges */}
                <div className="toilet-detail-panel__badges">
                  {(() => {
                    const { male, female, unisex } = parseGenderInfo(selectedToilet.tags);
                    return (
                      <>
                        {unisex && <span className="badge-tag badge-tag--gender">🚻 Unisex Restroom</span>}
                        {!unisex && female && male && <span className="badge-tag badge-tag--gender">🚻 Men &amp; Women</span>}
                        {!unisex && female && !male && <span className="badge-tag badge-tag--gender">👩 Women Only</span>}
                        {!unisex && !female && male && <span className="badge-tag badge-tag--gender">👨 Men Only</span>}
                      </>
                    );
                  })()}
                  {selectedToilet.wheelchair === true && (
                    <span className="badge-tag badge-tag--green">♿ Wheelchair Accessible</span>
                  )}
                  {selectedToilet.wheelchair === false && (
                    <span className="badge-tag badge-tag--red">🚷 Not Accessible</span>
                  )}
                  {selectedToilet.fee === false && (
                    <span className="badge-tag badge-tag--blue">Free Facility</span>
                  )}
                  {selectedToilet.fee === true && (
                    <span className="badge-tag badge-tag--amber">Paid Facility</span>
                  )}
                  {selectedToilet.opening_hours && (
                    <span className="badge-tag badge-tag--slate">🕒 Hours: {selectedToilet.opening_hours}</span>
                  )}
                </div>

                {/* Travel Mode Selection */}
                <div className="travel-mode-selector">
                  <span className="travel-mode-selector__title">Choose Route Travel Mode</span>
                  <div className="travel-mode-selector__chips">
                    <button
                      className={`mode-chip ${routingMode === "walking" ? "mode-chip--active" : ""}`}
                      onClick={() => setRoutingMode("walking")}
                    >
                      🚶 Walk
                    </button>
                    <button
                      className={`mode-chip ${routingMode === "cycling" ? "mode-chip--active" : ""}`}
                      onClick={() => setRoutingMode("cycling")}
                    >
                      🚴 Cycle
                    </button>
                    <button
                      className={`mode-chip ${routingMode === "driving" ? "mode-chip--active" : ""}`}
                      onClick={() => setRoutingMode("driving")}
                    >
                      🚗 Drive
                    </button>
                  </div>
                </div>

                {/* Actions */}
                <div className="toilet-detail-panel__actions">
                  {routeTo?.id === selectedToilet.id ? (
                    <button
                      className="btn btn--cancel"
                      onClick={handleCancelRoute}
                    >
                      <X size={16} /> Cancel Directions
                    </button>
                  ) : (
                    <button
                      className="btn btn--primary"
                      onClick={() => handleGetDirections(selectedToilet)}
                    >
                      <Navigation size={16} /> Get Directions
                    </button>
                  )}
                </div>

                {/* Real Specifications / Amenities List */}
                <div className="toilet-detail-panel__specs">
                  <h3>Amenities &amp; Technical Specifications</h3>
                  {getToiletAmenities(selectedToilet.tags).length > 0 ? (
                    <div className="specs-grid">
                      {getToiletAmenities(selectedToilet.tags).map((spec, index) => (
                        <div key={index} className="spec-card">
                          <span className="spec-card__icon">{spec.icon}</span>
                          <div className="spec-card__info">
                            <span className="spec-card__label">{spec.label}</span>
                            <span className="spec-card__value">{spec.value}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="no-specs-text">
                      No additional amenity details have been reported for this location.
                    </p>
                  )}
                </div>

                {/* Trust and Feedback Section */}
                <div className="toilet-detail-panel__source">
                  <h3>Listing Verification</h3>
                  <p>
                    This restroom listing is verified by community contributors. If you find any discrepancies, you can report it to help keep the data updated.
                  </p>
                  <button
                    className="btn-suggest-edit"
                    onClick={() => alert("Thank you for your report! Our team will verify this listing shortly.")}
                  >
                    Report Incorrect Info / Suggest Edits
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* ── Default Toilet List View ── */
            <>
              {/* Brand */}
              <div className="sidebar__brand">
                <h1 className="brand__title">MayIGoToToilet</h1>
                <p className="brand__subtitle">
                  Find clean &amp; accessible restrooms near you
                </p>
              </div>

              {/* Search Bar & Geocoding suggestions */}
              <div className="search-container-box">
                <div className="search-bar">
                  <Search size={18} className="search-bar__icon" />
                  <input
                    type="text"
                    placeholder="Search address, city, lane, or highway (e.g. NH-48)..."
                    className="search-bar__input"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                  {searchQuery && (
                    <button
                      className="search-bar__clear"
                      onClick={() => {
                        setSearchQuery("");
                        setSuggestions([]);
                      }}
                      title="Clear search"
                    >
                      <X size={16} />
                    </button>
                  )}
                </div>

                {/* Autocomplete Geocode Dropdown */}
                {suggestions.length > 0 && (
                  <div className="suggestions-dropdown">
                    {suggestions.map((suggestion) => (
                      <div
                        key={suggestion.place_id}
                        className="suggestion-item"
                        onClick={() => handleSelectSuggestion(suggestion)}
                      >
                        <span className="suggestion-item__pin">📍</span>
                        <span className="suggestion-item__text">{suggestion.display_name}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Search Controls (Radius & Filter Toggle) */}
              <div className="search-controls">
                {/* Range / Radius Selector */}
                <div className="range-selector">
                  <label htmlFor="radius-select">Search Range:</label>
                  <select
                    id="radius-select"
                    value={searchRadius}
                    onChange={(e) => setSearchRadius(parseInt(e.target.value))}
                    className="select-input"
                  >
                    <option value={1000}>1 km</option>
                    <option value={2000}>2 km</option>
                    <option value={5000}>5 km</option>
                    <option value={10000}>10 km</option>
                    <option value={20000}>20 km</option>
                  </select>
                </div>

                {/* Filter Trigger Button */}
                <button
                  className={`btn-filter-toggle ${showFilters ? "btn-filter-toggle--active" : ""}`}
                  onClick={() => setShowFilters(!showFilters)}
                >
                  <Filter size={14} /> Filters
                </button>
              </div>

              {/* Collapsible Local Filters Row */}
              {showFilters && (
                <div className="collapsible-filters">
                  <label className="checkbox-filter">
                    <input
                      type="checkbox"
                      checked={filterAccessible}
                      onChange={(e) => setFilterAccessible(e.target.checked)}
                    />
                    <span>♿ Accessible</span>
                  </label>
                  <label className="checkbox-filter">
                    <input
                      type="checkbox"
                      checked={filterFree}
                      onChange={(e) => setFilterFree(e.target.checked)}
                    />
                    <span>Free only</span>
                  </label>
                  <label className="checkbox-filter">
                    <input
                      type="checkbox"
                      checked={filterUnisex}
                      onChange={(e) => setFilterUnisex(e.target.checked)}
                    />
                    <span>🚻 Unisex</span>
                  </label>
                </div>
              )}

              {/* Locate button */}
              <button
                className="btn btn--locate"
                onClick={handleLocateClick}
                disabled={locLoading}
              >
                {locLoading ? (
                  <Loader2 size={20} className="spin" />
                ) : (
                  <Locate size={20} />
                )}
                {locLoading ? "Locating My GPS..." : "Find Restrooms Near Me"}
              </button>

              {/* Status Bar */}
              {fetching && (
                <div className="status-bar">
                  <Loader2 size={16} className="spin" />
                  <span>Searching restrooms...</span>
                </div>
              )}
              {!fetching && filteredToilets.length > 0 && (
                <div className="status-bar status-bar--success">
                  Found {filteredToilets.length} restrooms matching criteria
                </div>
              )}
              {!fetching && filteredToilets.length === 0 && (
                <div className="status-bar status-bar--empty">
                  No restrooms match filters in this range
                </div>
              )}

              {/* Toilet list */}
              <div className="toilet-list">
                {filteredToilets.map((toilet) => (
                  <ToiletCard
                    key={toilet.id}
                    toilet={toilet}
                    isSelected={false}
                    isRouting={routeTo?.id === toilet.id}
                    onSelect={(t) => setSelectedToilet(t)}
                    onGetDirections={handleGetDirections}
                    onCancelRoute={handleCancelRoute}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </aside>

      {/* ── Map ── */}
      <main className="map-container">
        <MapContainer
          center={[20.5937, 78.9629]} // India center as default
          zoom={5}
          zoomControl={false}
          className="map"
        >
          <TileLayer
            attribution='&copy; Map Data &copy; CARTO'
            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
          />

          <MapController position={searchOrigin} />

          {/* User location */}
          {position && (
            <Marker position={position} icon={userIcon}>
              <Popup>
                <strong>You are here</strong>
              </Popup>
            </Marker>
          )}

          {/* Toilet markers */}
          {filteredToilets.map((toilet) => (
            <Marker
              key={toilet.id}
              position={[toilet.lat, toilet.lon]}
              icon={toiletIcon}
              eventHandlers={{
                click: () => {
                  setSelectedToilet(toilet);
                  // Expand sheet automatically when marker is selected
                  setSidebarState("half");
                },
              }}
            >
              <Popup>
                <div className="map-popup">
                  <strong>{toilet.name || "Public Toilet"}</strong>
                  {toilet.distance_meters != null && (
                    <div className="map-popup__distance">
                      {toilet.distance_meters < 1000
                        ? `${Math.round(toilet.distance_meters)}m`
                        : `${(toilet.distance_meters / 1000).toFixed(1)}km`}{" "}
                      away
                    </div>
                  )}
                  {toilet.fee === false && (
                    <span className="map-popup__tag">Free</span>
                  )}
                  {toilet.wheelchair && (
                    <span className="map-popup__tag">♿ Accessible</span>
                  )}
                </div>
              </Popup>
            </Marker>
          ))}

          {/* Routing */}
          {searchOrigin && routeTo && (
            <RoutingMachine
              from={searchOrigin}
              to={[routeTo.lat, routeTo.lon]}
              mode={routingMode}
              onRoutingEnd={(summary) => {
                setRouteInfo(summary);
              }}
            />
          )}
        </MapContainer>

        {/* Route info overlay */}
        {routeInfo && routeInfo.totalDistance > 0 && (
          <RouteInfoBar
            distance={routeInfo.totalDistance}
            time={routeInfo.totalTime}
            mode={routingMode}
            onCancel={handleCancelRoute}
          />
        )}

        {/* Floating locate button for mobile */}
        <button
          className="fab-locate"
          onClick={handleLocateClick}
          title="Find my location"
        >
          <Locate size={22} />
        </button>
      </main>
    </div>
  );
}
