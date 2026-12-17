"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudLightning, CloudRain, CloudSnow, CloudSun, Loader2, Sun } from "lucide-react";
import type { WeatherCurrent } from "@/lib/weather";

type Props = { city: string; state: string };

function WeatherIcon({ icon, size = 16 }: { icon: string; size?: number }) {
  const props = { size, strokeWidth: 2 };
  switch (icon) {
    case "sun": return <Sun {...props} />;
    case "cloud-sun": return <CloudSun {...props} />;
    case "cloud-drizzle": return <CloudDrizzle {...props} />;
    case "cloud-rain": return <CloudRain {...props} />;
    case "cloud-snow": return <CloudSnow {...props} />;
    case "cloud-lightning": return <CloudLightning {...props} />;
    default: return <Cloud {...props} />;
  }
}

export default function VenueWeather({ city, state }: Props) {
  const [weather, setWeather] = useState<WeatherCurrent | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/weather?city=${encodeURIComponent(city)}&state=${encodeURIComponent(state)}`)
      .then((r) => r.json())
      .then((json: { weather: WeatherCurrent | null }) => {
        if (!cancelled) setWeather(json.weather);
      })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [city, state]);

  if (loading && !weather) {
    return (
      <div className="venue-weather venue-weather--loading">
        <Loader2 size={14} className="spin" /> <span>Checking weather…</span>
      </div>
    );
  }
  if (!weather) return null;
  return (
    <div className="venue-weather">
      <WeatherIcon icon={weather.icon} size={16} />
      <span className="venue-weather-temp">{weather.temperatureC}°C</span>
      <span className="venue-weather-desc">{weather.description}</span>
      <span className="venue-weather-wind">{weather.windKph} km/h wind</span>
    </div>
  );
}
