import React, { useState } from 'react';
import { Button } from '../ui/Button';

export const ClockInModule = ({ clientLocation }: { clientLocation: { lat: number, lng: number } }) => {
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [loading, setLoading] = useState(false);

  const handleClockIn = () => {
    setLoading(true);
    setError('');
    setStatusMsg('');
    navigator.geolocation.getCurrentPosition(
        (pos) => {
            const { latitude, longitude } = pos.coords;
            const dist = Math.sqrt(Math.pow(latitude - clientLocation.lat, 2) + Math.pow(longitude - clientLocation.lng, 2)) * 111000;
            if (dist > 50) {
                setError('Location check notice: You are outside the client check-in area.');
            } else {
                setStatusMsg('Clocked in successfully.');
            }
            setLoading(false);
        },
        () => { setError('Location permission required.'); setLoading(false); }
    );
  };

  return (
    <div className="p-6 border rounded-2xl">
        <Button onClick={handleClockIn} disabled={loading}>Clock In</Button>
        {statusMsg && <p className="text-emerald-700 text-xs font-bold mt-2">{statusMsg}</p>}
        {error && <p className="text-red-500 text-xs font-bold mt-2">{error}</p>}
    </div>
  );
};
