import { Navigation, Clock, Car, Bike } from "lucide-react";

interface RouteInfoBarProps {
  distance: number; // meters
  time: number; // seconds
  mode: "driving" | "walking" | "cycling";
  onCancel: () => void;
}

export default function RouteInfoBar({ distance, time, mode, onCancel }: RouteInfoBarProps) {
  const formatDistance = (m: number) => {
    if (m < 1000) return `${Math.round(m)} m`;
    return `${(m / 1000).toFixed(1)} km`;
  };

  const formatTime = (s: number) => {
    const minutes = Math.round(s / 60);
    if (minutes < 60) return `${minutes} min`;
    const hours = Math.floor(minutes / 60);
    const remainingMin = minutes % 60;
    return `${hours}h ${remainingMin}m`;
  };

  const getModeLabel = () => {
    switch (mode) {
      case "driving":
        return "Driving";
      case "cycling":
        return "Cycling";
      case "walking":
      default:
        return "Walking";
    }
  };

  const getModeIcon = () => {
    switch (mode) {
      case "driving":
        return <Car size={20} className="route-info-bar__icon" />;
      case "cycling":
        return <Bike size={20} className="route-info-bar__icon" />;
      case "walking":
      default:
        return <Navigation size={20} className="route-info-bar__icon route-info-bar__icon--walking" />;
    }
  };

  return (
    <div className={`route-info-bar route-info-bar--${mode}`}>
      <div className="route-info-bar__content">
        <div className="route-info-bar__stat">
          {getModeIcon()}
          <div>
            <div className="route-info-bar__value">{formatDistance(distance)}</div>
            <div className="route-info-bar__label">Distance</div>
          </div>
        </div>
        <div className="route-info-bar__divider" />
        <div className="route-info-bar__stat">
          <Clock size={20} className="route-info-bar__icon route-info-bar__icon--time" />
          <div>
            <div className="route-info-bar__value">{formatTime(time)}</div>
            <div className="route-info-bar__label">{getModeLabel()} Time</div>
          </div>
        </div>
      </div>
      <button className="route-info-bar__close" onClick={onCancel} title="Clear Route">
        ✕
      </button>
    </div>
  );
}
