import React, { useState } from "react";
import { Button } from "../ui/Button";
import {
  DEFAULT_GEOFENCE_RADIUS_METERS,
  validateGeoFenceArrival,
} from "../../lib/geofencing";

export const ClockInModule = ({
  clientLocation,
  radiusMeters = DEFAULT_GEOFENCE_RADIUS_METERS,
  clientName = "Client Home",
}: {
  clientLocation: { lat: number; lng: number };
  radiusMeters?: number;
  clientName?: string;
}) => {
  const [error, setError] = useState("");
  const [statusMsg, setStatusMsg] = useState("");
  const [loading, setLoading] = useState(false);

  const handleClockIn = () => {
    setLoading(true);
    setError("");
    setStatusMsg("");
    if (!navigator.geolocation) {
      setError("Location permission is not available in this browser.");
      setLoading(false);
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const result = validateGeoFenceArrival(
          { lat: pos.coords.latitude, lng: pos.coords.longitude },
          {
            lat: clientLocation.lat,
            lng: clientLocation.lng,
            radiusMeters,
            addressLabel: clientName,
            source: "CLIENT_VERIFIED",
          },
          pos.coords.accuracy
        );

        if (!result.withinFence) {
          setError(
            `Outside check-in area: you are ${result.formattedDistance} away from ${clientName} (allowed: ${result.radiusMeters} m).`
          );
        } else {
          setStatusMsg(
            `Clocked in successfully (${result.formattedDistance} from client home).`
          );
        }
        setLoading(false);
      },
      () => {
        setError("Location access is required to verify arrival.");
        setLoading(false);
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 0 }
    );
  };

  return (
    <div className="p-6 border rounded-2xl">
      <Button onClick={handleClockIn} disabled={loading}>
        {loading ? "Checking Location..." : "Clock In"}
      </Button>
      {statusMsg && (
        <p className="text-emerald-700 text-xs font-bold mt-2">{statusMsg}</p>
      )}
      {error && (
        <p className="text-red-500 text-xs font-bold mt-2">{error}</p>
      )}
    </div>
  );
};
