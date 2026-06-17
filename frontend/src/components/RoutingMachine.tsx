/**
 * RoutingMachine — Leaflet Routing Machine wrapper for react-leaflet.
 * Draws a route from user's position to the selected toilet.
 * Uses a public routing server for routing.
 */
import { useEffect, useRef } from "react";
import { useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet-routing-machine";

interface RoutingMachineProps {
  from: L.LatLng;
  to: [number, number];
  mode: "driving" | "walking" | "cycling";
  onRoutingStart?: () => void;
  onRoutingEnd?: (summary: { totalDistance: number; totalTime: number }) => void;
}

export default function RoutingMachine({
  from,
  to,
  mode,
  onRoutingStart,
  onRoutingEnd,
}: RoutingMachineProps) {
  const map = useMap();
  const routingControlRef = useRef<L.Routing.Control | null>(null);

  useEffect(() => {
    if (!map || !from || !to) return;

    // Remove existing routing control
    if (routingControlRef.current) {
      try {
        map.removeControl(routingControlRef.current);
      } catch (e) {
        // Ignore cleanup errors
      }
      routingControlRef.current = null;
    }

    onRoutingStart?.();

    // Map routing mode to public routing endpoints and profiles
    let serviceUrl = "https://routing.openstreetmap.de/routed-foot/route/v1";
    let profile = "foot";

    if (mode === "driving") {
      serviceUrl = "https://routing.openstreetmap.de/routed-car/route/v1";
      profile = "driving";
    } else if (mode === "cycling") {
      serviceUrl = "https://routing.openstreetmap.de/routed-bike/route/v1";
      profile = "bicycle";
    }

    const routingControl = (L as any).Routing.control({
      waypoints: [
        L.latLng(from.lat, from.lng),
        L.latLng(to[0], to[1]),
      ],
      routeWhileDragging: false,
      addWaypoints: false,
      draggableWaypoints: false,
      fitSelectedRoutes: true,
      show: false,            // Hide the text directions panel
      createMarker: () => null, // Don't create default markers (we have our own)
      lineOptions: {
        styles: [
          // Casing / Shadow line for premium feel
          {
            color: mode === "walking" ? "#047857" : mode === "cycling" ? "#B45309" : "#3730A3",
            weight: 8,
            opacity: 0.35,
          },
          // Foreground flowing dashed route line
          {
            color: mode === "walking" ? "#10B981" : mode === "cycling" ? "#F59E0B" : "#6366F1",
            weight: 5,
            opacity: 0.95,
            dashArray: "10, 12",
            className: "leaflet-route-line-animated"
          },
        ],
        extendToWaypoints: true,
        missingRouteTolerance: 0,
      },
      router: (L as any).Routing.osrmv1({
        serviceUrl,
        profile,
      }),
    }).addTo(map);

    routingControl.on("routesfound", (e: any) => {
      const routes = e.routes;
      if (routes && routes.length > 0) {
        const summary = routes[0].summary;
        onRoutingEnd?.({
          totalDistance: summary.totalDistance,
          totalTime: summary.totalTime,
        });
      }
    });

    routingControl.on("routingerror", (e: any) => {
      console.error("Routing error:", e);
      onRoutingEnd?.({ totalDistance: 0, totalTime: 0 });
    });

    routingControlRef.current = routingControl;

    return () => {
      if (routingControlRef.current) {
        try {
          map.removeControl(routingControlRef.current);
        } catch (e) {
          // Ignore cleanup errors
        }
        routingControlRef.current = null;
      }
    };
  }, [map, from?.lat, from?.lng, to[0], to[1], mode]);

  return null;
}
