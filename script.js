/* Main application script for "My City's Weather" */

/* Single source of truth mapping WMO weather codes to Persian labels and icons */
const WEATHER_CODE_MAP = {
  0: { description: "صاف", icon: "☀️" },
  1: { description: "کمی ابری", icon: "⛅" },
  2: { description: "کمی ابری", icon: "⛅" },
  3: { description: "ابری", icon: "☁️" },
  45: { description: "مه", icon: "🌫️" },
  48: { description: "مه", icon: "🌫️" },
  51: { description: "نم‌نم باران", icon: "🌦️" },
  53: { description: "نم‌نم باران", icon: "🌦️" },
  55: { description: "نم‌نم باران", icon: "🌦️" },
  56: { description: "نم‌نم باران", icon: "🌦️" },
  57: { description: "نم‌نم باران", icon: "🌦️" },
  61: { description: "باران", icon: "🌧️" },
  63: { description: "باران", icon: "🌧️" },
  65: { description: "باران", icon: "🌧️" },
  66: { description: "باران", icon: "🌧️" },
  67: { description: "باران", icon: "🌧️" },
  71: { description: "برف", icon: "❄️" },
  73: { description: "برف", icon: "❄️" },
  75: { description: "برف", icon: "❄️" },
  77: { description: "برف", icon: "❄️" },
  80: { description: "رگبار باران", icon: "🌧️" },
  81: { description: "رگبار باران", icon: "🌧️" },
  82: { description: "رگبار باران", icon: "🌧️" },
  85: { description: "رگبار برف", icon: "🌨️" },
  86: { description: "رگبار برف", icon: "🌨️" },
  95: { description: "رعد و برق", icon: "⛈️" },
  96: { description: "رعد و برق", icon: "⛈️" },
  99: { description: "رعد و برق", icon: "⛈️" },
};

/* Return Persian weather description and icon for a WMO weather code */
function getWeatherInfo(weatherCode) {
  return WEATHER_CODE_MAP[weatherCode] || { description: "نامشخص", icon: "❓" };
}

/* Format an ISO date string into a Persian weekday label ("امروز" for day 0) */
function formatForecastDay(dateString, index) {
  if (index === 0) {
    return "امروز";
  }
  // Use local noon to avoid UTC midnight shifting weekdays in negative timezones
  const date = new Date(`${dateString}T12:00:00`);
  return date.toLocaleDateString("fa-IR", { weekday: "long" });
}

/* Convert a Celsius temperature value to the target unit ("C" or "F") */
function convertTemperature(celsiusValue, unit) {
  if (unit === "F") {
    return (celsiusValue * 9) / 5 + 32;
  }
  return celsiusValue;
}

/* Format a Celsius temperature value into a rounded display string with unit */
function formatTemperature(celsiusValue, unit) {
  const converted = convertTemperature(celsiusValue, unit);
  const rounded = Math.round(converted * 10) / 10;
  const suffix = unit === "F" ? "°F" : "°C";
  return `${rounded}${suffix}`;
}
