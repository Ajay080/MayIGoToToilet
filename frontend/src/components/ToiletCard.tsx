import type { Toilet } from "../types";
import { Navigation, Accessibility, Clock, MapPin, X } from "lucide-react";
import { parseGenderInfo } from "../utils/toiletHelpers";

interface ToiletCardProps {
  toilet: Toilet;
  isSelected: boolean;
  isRouting: boolean;
  onSelect: (toilet: Toilet) => void;
  onGetDirections: (toilet: Toilet) => void;
  onCancelRoute: () => void;
}

export default function ToiletCard({
  toilet,
  isSelected,
  isRouting,
  onSelect,
  onGetDirections,
  onCancelRoute,
}: ToiletCardProps) {
  const formatDistance = (meters: number | null) => {
    if (!meters) return null;
    if (meters < 1000) return `${Math.round(meters)}m away`;
    return `${(meters / 1000).toFixed(1)}km away`;
  };

  const { male, female, unisex } = parseGenderInfo(toilet.tags);

  return (
    <div
      className={`toilet-card ${isSelected ? "toilet-card--selected" : ""}`}
      onClick={() => onSelect(toilet)}
    >
      <div className="toilet-card__header">
        <div className="toilet-card__icon">
          <MapPin size={18} />
        </div>
        <div className="toilet-card__info">
          <div className="toilet-card__title-row">
            <h3 className="toilet-card__name">
              {toilet.name || "Public Toilet"}
            </h3>
          </div>
          {toilet.distance_meters != null && (
            <span className="toilet-card__distance">
              {formatDistance(toilet.distance_meters)}
            </span>
          )}
        </div>
      </div>

      <div className="toilet-card__tags">
        {/* Gender Badge */}
        {unisex && <span className="tag tag--gender">🚻 Unisex</span>}
        {!unisex && female && male && <span className="tag tag--gender">🚻 Men & Women</span>}
        {!unisex && female && !male && <span className="tag tag--gender">👩 Women Only</span>}
        {!unisex && !female && male && <span className="tag tag--gender">👨 Men Only</span>}

        {/* Physical Attributes Badge */}
        {toilet.wheelchair === true && (
          <span className="tag tag--green">
            <Accessibility size={12} /> Accessible
          </span>
        )}
        {toilet.fee === false && (
          <span className="tag tag--blue">Free</span>
        )}
        {toilet.fee === true && (
          <span className="tag tag--amber">Paid</span>
        )}
        {toilet.opening_hours && (
          <span className="tag tag--slate">
            <Clock size={12} /> {toilet.opening_hours}
          </span>
        )}
      </div>

      {isSelected && (
        <div className="toilet-card__actions">
          {isRouting ? (
            <button
              className="btn btn--cancel"
              onClick={(e) => {
                e.stopPropagation();
                onCancelRoute();
              }}
            >
              <X size={16} /> Cancel Route
            </button>
          ) : (
            <button
              className="btn btn--primary"
              onClick={(e) => {
                e.stopPropagation();
                onGetDirections(toilet);
              }}
            >
              <Navigation size={16} /> Get Directions
            </button>
          )}
        </div>
      )}
    </div>
  );
}
