export type WeatherCurrent = {
  temperatureC: number;
  weatherCode: number;
  windKph: number;
  description: string;
  icon: string;
};

const WMO: Record<number, { desc: string; icon: string }> = {
  0: { desc: "Clear sky", icon: "sun" },
  1: { desc: "Mainly clear", icon: "sun" },
  2: { desc: "Partly cloudy", icon: "cloud-sun" },
  3: { desc: "Overcast", icon: "cloud" },
  45: { desc: "Fog", icon: "cloud" },
  48: { desc: "Depositing rime fog", icon: "cloud" },
  51: { desc: "Light drizzle", icon: "cloud-drizzle" },
  53: { desc: "Moderate drizzle", icon: "cloud-drizzle" },
  55: { desc: "Dense drizzle", icon: "cloud-drizzle" },
  56: { desc: "Light freezing drizzle", icon: "cloud-drizzle" },
  57: { desc: "Dense freezing drizzle", icon: "cloud-drizzle" },
  61: { desc: "Slight rain", icon: "cloud-rain" },
  63: { desc: "Moderate rain", icon: "cloud-rain" },
  65: { desc: "Heavy rain", icon: "cloud-rain" },
  66: { desc: "Light freezing rain", icon: "cloud-rain" },
  67: { desc: "Heavy freezing rain", icon: "cloud-rain" },
  71: { desc: "Slight snow", icon: "cloud-snow" },
  73: { desc: "Moderate snow", icon: "cloud-snow" },
  75: { desc: "Heavy snow", icon: "cloud-snow" },
  77: { desc: "Snow grains", icon: "cloud-snow" },
  80: { desc: "Slight rain showers", icon: "cloud-rain" },
  81: { desc: "Moderate rain showers", icon: "cloud-rain" },
  82: { desc: "Violent rain showers", icon: "cloud-rain" },
  85: { desc: "Slight snow showers", icon: "cloud-snow" },
  86: { desc: "Heavy snow showers", icon: "cloud-snow" },
  95: { desc: "Thunderstorm", icon: "cloud-lightning" },
  96: { desc: "Thunderstorm with hail", icon: "cloud-lightning" },
  99: { desc: "Thunderstorm with heavy hail", icon: "cloud-lightning" },
};

export async function geocodeCity(city: string, state?: string): Promise<{ lat: number; lng: number; name: string } | null> {
  const query = [city, state].filter(Boolean).join(", ");
  if (!query.trim()) return null;
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`,
      { next: { revalidate: 86400 } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as { results?: { latitude: number; longitude: number; name: string }[] };
    const r = json.results?.[0];
    if (!r) return null;
    return { lat: r.latitude, lng: r.longitude, name: r.name };
  } catch {
    return null;
  }
}

export async function getCurrentWeather(lat: number, lng: number): Promise<WeatherCurrent | null> {
  try {
    const res = await fetch(
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,wind_speed_10m&timezone=auto`,
      { next: { revalidate: 600 } },
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m: number; weather_code: number; wind_speed_10m: number };
    };
    const c = json.current;
    if (!c) return null;
    const info = WMO[c.weather_code] ?? { desc: "Unknown", icon: "cloud" };
    return {
      temperatureC: Math.round(c.temperature_2m),
      weatherCode: c.weather_code,
      windKph: Math.round(c.wind_speed_10m),
      description: info.desc,
      icon: info.icon,
    };
  } catch {
    return null;
  }
}
