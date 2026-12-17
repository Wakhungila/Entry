"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudLightning, CloudRain, CloudSnow, CloudSun, Loader2, MapPin, Sun } from "lucide-react";

type Weather = {
  temperatureC: number;
  weatherCode: number;
  windKph: number;
  description: string;
  icon: string;
};

function WeatherIcon({ icon, size = 16 }: { icon: string; size?: number }) {
  const props = { size, strokeWidth: 2 };
  switch (icon) {
    case "sun":
      return <Sun {...props} />;
    case "cloud-sun":
      return <CloudSun {...props} />;
    case "cloud-drizzle":
      return <CloudDrizzle {...props} />;
    case "cloud-rain":
      return <CloudRain {...props} />;
    case "cloud-snow":
      return <CloudSnow {...props} />;
    case "cloud-lightning":
      return <CloudLightning {...props} />;
    case "cloud":
    default:
      return <Cloud {...props} />;
  }
}

export default function WeatherWidget() {
  const [weather, setWeather] = useState<Weather | null>(null);
  const [place, setPlace] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;

    async function load(lat: number, lng: number) {
      try {
        const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}`);
        const json = (await res.json()) as { weather: Weather | null; place: string | null };
        if (cancelled) return;
        if (json.weather) {
          setWeather(json.weather);
          setPlace(json.place);
          setError(null);
        } else {
          setError("No data");
        }
      } catch {
        if (!cancelled) setError("Offline");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    function requestPosition() {
      if (!("geolocation" in navigator)) {
        setError("No geo");
        setLoading(false);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          load(latitude, longitude);
          interval = setInterval(() => load(latitude, longitude), 10 * 60 * 1000);
        },
        () => {
          setError("Location off");
          setLoading(false);
        },
        { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 },
      );
    }

    requestPosition();
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
    };
  }, []);

  if (error && !weather) {
    return (
      <div className="weather-widget weather-widget--muted" title={error}>
        <MapPin size={14} />
        <span>{error}</span>
      </div>
    );
  }

  return (
    <div className="weather-widget" aria-live="polite" aria-label="Current weather at your location">
      {loading && !weather ? (
        <Loader2 size={14} className="spin" />
      ) : weather ? (
        <>
          <WeatherIcon icon={weather.icon} size={15} />
          <span className="weather-temp">{weather.temperatureC}°</span>
          <span className="weather-desc">{weather.description}</span>
          {place ? <span className="weather-place">{place}</span> : null}
        </>
      ) : null}
    </div>
  );
}
