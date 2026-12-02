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

/* Storage keys for user preferences and recent cities */
const UNIT_STORAGE_KEY = "weather_unit_preference";
const RECENT_CITIES_STORAGE_KEY = "weather_recent_cities";
const MAX_RECENT_CITIES = 5;

/* Active temperature unit ("C" or "F") and last rendered weather state */
let currentUnit = "C";
let lastLoadedCity = null;
let lastLoadedWeather = null;

/* Cache time-to-live: 30 minutes in milliseconds */
const CACHE_TTL_MS = 30 * 60 * 1000;

/* DOM element references */
const unitToggleBtn = document.getElementById("unit-toggle");
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
const recentCitiesSection = document.getElementById("recent-cities-section");
const recentCitiesList = document.getElementById("recent-cities-list");
const statusMessage = document.getElementById("status-message");
const citySelectionSection = document.getElementById("city-selection-section");
const cityList = document.getElementById("city-list");
const currentWeatherCard = document.getElementById("current-weather-card");
const currentCityName = document.getElementById("current-city-name");
const currentCountry = document.getElementById("current-country");
const cacheBadge = document.getElementById("cache-badge");
const currentIcon = document.getElementById("current-icon");
const currentTemp = document.getElementById("current-temp");
const currentCondition = document.getElementById("current-condition");
const apparentTemp = document.getElementById("apparent-temp");
const currentHumidity = document.getElementById("current-humidity");
const currentWind = document.getElementById("current-wind");
const forecastSection = document.getElementById("forecast-section");
const forecastGrid = document.getElementById("forecast-grid");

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

/* Show a status, warning, or error message in the dedicated page banner */
function showStatusMessage(text, type = "info") {
  statusMessage.textContent = text;
  statusMessage.classList.remove("is-error", "is-warning");
  if (type === "error") {
    statusMessage.classList.add("is-error");
  } else if (type === "warning") {
    statusMessage.classList.add("is-warning");
  }
  statusMessage.hidden = false;
}

/* Hide and clear the dedicated status message banner */
function clearStatusMessage() {
  statusMessage.textContent = "";
  statusMessage.classList.remove("is-error", "is-warning");
  statusMessage.hidden = true;
}

/* Toggle loading state by disabling or enabling the search submit button */
function setLoadingState(isLoading) {
  searchBtn.disabled = isLoading;
}

/* Fetch matching cities from the Open-Meteo geocoding API */
async function searchCities(cityName) {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(cityName)}&count=5&language=fa`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Geocoding request failed with status ${response.status}`);
  }
  const data = await response.json();
  // Open-Meteo omits the results key with HTTP 200 when no cities match
  if (!Array.isArray(data.results) || data.results.length === 0) {
    return [];
  }
  return data.results;
}

/* Fetch current weather and 7-day forecast from Open-Meteo for coordinates */
async function fetchWeather(latitude, longitude) {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}&current=temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=7`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Forecast request failed with status ${response.status}`);
  }
  return response.json();
}

/* Render multiple city search results so the user can choose one */
function renderCityOptions(cities) {
  cityList.innerHTML = "";
  cities.forEach((city) => {
    const listItem = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "city-option-btn";

    const nameSpan = document.createElement("span");
    nameSpan.textContent = city.name;

    const regionSpan = document.createElement("span");
    regionSpan.textContent = [city.admin1, city.country].filter(Boolean).join("، ");

    button.append(nameSpan, regionSpan);
    button.addEventListener("click", () => handleCitySelection(city));
    listItem.appendChild(button);
    cityList.appendChild(listItem);
  });
  citySelectionSection.hidden = false;
}

/* Hide the city selection list when a single city is chosen or a new search starts */
function hideCitySelection() {
  cityList.innerHTML = "";
  citySelectionSection.hidden = true;
}

/* Populate the current weather card and toggle its day/night CSS class */
function renderCurrentWeather(city, weatherData) {
  const current = weatherData.current;
  const units = weatherData.current_units || {};
  const weatherInfo = getWeatherInfo(current.weather_code);

  currentCityName.textContent = city.name;
  currentCountry.textContent = city.country || "";

  currentIcon.textContent = weatherInfo.icon;
  currentTemp.textContent = formatTemperature(current.temperature_2m, currentUnit);
  currentCondition.textContent = weatherInfo.description;

  apparentTemp.textContent = formatTemperature(current.apparent_temperature, currentUnit);
  const humidityUnit = units.relative_humidity_2m || "%";
  const windUnit = units.wind_speed_10m || "km/h";
  currentHumidity.textContent = `${current.relative_humidity_2m}${humidityUnit}`;
  currentWind.textContent = `${current.wind_speed_10m} ${windUnit}`;

  // Apply day or night theme strictly via CSS class toggling
  currentWeatherCard.classList.toggle("is-day", current.is_day === 1);
  currentWeatherCard.classList.toggle("is-night", current.is_day !== 1);
  currentWeatherCard.hidden = false;
}

/* Populate the seven daily forecast cards from Open-Meteo parallel arrays */
function renderForecast(dailyData) {
  forecastGrid.innerHTML = "";
  const daysCount = Array.isArray(dailyData.time) ? dailyData.time.length : 0;

  for (let i = 0; i < daysCount; i += 1) {
    const card = document.createElement("article");
    card.className = "forecast-card";

    const dayTitle = document.createElement("h3");
    dayTitle.className = "forecast-day";
    dayTitle.textContent = formatForecastDay(dailyData.time[i], i);

    const weatherInfo = getWeatherInfo(dailyData.weather_code[i]);
    const iconSpan = document.createElement("span");
    iconSpan.className = "forecast-icon";
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.textContent = weatherInfo.icon;
    iconSpan.title = weatherInfo.description;

    const tempsDiv = document.createElement("div");
    tempsDiv.className = "forecast-temps";

    const maxSpan = document.createElement("span");
    maxSpan.className = "forecast-max";
    maxSpan.textContent = formatTemperature(dailyData.temperature_2m_max[i], currentUnit);

    const minSpan = document.createElement("span");
    minSpan.className = "forecast-min";
    minSpan.textContent = formatTemperature(dailyData.temperature_2m_min[i], currentUnit);

    tempsDiv.append(maxSpan, minSpan);

    const rainText = document.createElement("p");
    rainText.className = "forecast-rain";
    const rainProb = dailyData.precipitation_probability_max[i];
    rainText.textContent = `بارش: ${rainProb ?? 0}%`;

    card.append(dayTitle, iconSpan, tempsDiv, rainText);
    forecastGrid.appendChild(card);
  }

  forecastSection.hidden = daysCount === 0;
}

/* Build a localStorage cache key from city coordinates (not search text) */
function getWeatherCacheKey(latitude, longitude) {
  return `weather_${Number(latitude).toFixed(4)}_${Number(longitude).toFixed(4)}`;
}

/* Read cached weather data and timestamp from localStorage safely */
function readWeatherCache(latitude, longitude) {
  try {
    const raw = localStorage.getItem(getWeatherCacheKey(latitude, longitude));
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.timestamp !== "number" || !parsed.data) {
      return null;
    }
    return parsed;
  } catch (error) {
    return null;
  }
}

/* Save weather response and fetch timestamp into localStorage */
function writeWeatherCache(latitude, longitude, data) {
  try {
    const payload = {
      timestamp: Date.now(),
      data,
    };
    localStorage.setItem(getWeatherCacheKey(latitude, longitude), JSON.stringify(payload));
  } catch (error) {
    // Ignore storage quota or private-mode errors
  }
}

/* Read the persisted temperature unit ("C" or "F") from localStorage */
function loadSavedUnit() {
  try {
    const saved = localStorage.getItem(UNIT_STORAGE_KEY);
    if (saved === "F" || saved === "C") {
      currentUnit = saved;
    }
  } catch (error) {
    currentUnit = "C";
  }
  updateUnitToggleButton();
}

/* Update the unit toggle button label and accessible title */
function updateUnitToggleButton() {
  unitToggleBtn.textContent = currentUnit === "F" ? "°F" : "°C";
  unitToggleBtn.title = currentUnit === "F" ? "تغییر به سلسیوس" : "تغییر به فارنهایت";
}

/* Toggle between Celsius and Fahrenheit without re-fetching API data */
function handleUnitToggle() {
  currentUnit = currentUnit === "C" ? "F" : "C";
  updateUnitToggleButton();
  try {
    localStorage.setItem(UNIT_STORAGE_KEY, currentUnit);
  } catch (error) {
    // Ignore storage errors
  }

  if (lastLoadedCity && lastLoadedWeather) {
    renderCurrentWeather(lastLoadedCity, lastLoadedWeather);
    renderForecast(lastLoadedWeather.daily);
  }
  hideMapCityPopup();
}

/* Read the list of up to 5 recently viewed cities from localStorage */
function readRecentCities() {
  try {
    const raw = localStorage.getItem(RECENT_CITIES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

/* Add a viewed city to the top of the recent 5 cities list and persist it */
function saveRecentCity(city) {
  const normalized = {
    name: city.name,
    country: city.country || "",
    admin1: city.admin1 || "",
    latitude: city.latitude,
    longitude: city.longitude,
  };
  const targetKey = getWeatherCacheKey(normalized.latitude, normalized.longitude);
  const existing = readRecentCities().filter(
    (item) => getWeatherCacheKey(item.latitude, item.longitude) !== targetKey
  );
  const updated = [normalized, ...existing].slice(0, MAX_RECENT_CITIES);
  try {
    localStorage.setItem(RECENT_CITIES_STORAGE_KEY, JSON.stringify(updated));
  } catch (error) {
    // Ignore storage errors
  }
  renderRecentCities();
}

/* Render recent 5 city quick-select buttons below the search form */
function renderRecentCities() {
  const cities = readRecentCities();
  recentCitiesList.innerHTML = "";

  if (cities.length === 0) {
    recentCitiesSection.hidden = true;
    return;
  }

  cities.forEach((city) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "recent-city-btn";
    button.textContent = city.name;
    button.title = [city.name, city.admin1, city.country].filter(Boolean).join("، ");
    button.addEventListener("click", () => {
      hideCitySelection();
      loadWeatherForCity(city);
    });
    recentCitiesList.appendChild(button);
  });

  recentCitiesSection.hidden = false;
}

/* Render weather data into the main card, 7-day forecast, map, and recent cities */
function displayWeatherResult(city, weatherData, options = { focusMap: true }) {
  lastLoadedCity = city;
  lastLoadedWeather = weatherData;
  renderCurrentWeather(city, weatherData);
  renderForecast(weatherData.daily);
  saveRecentCity(city);
  if (options.focusMap !== false) {
    focusCityOnMap(city, weatherData);
  }
}

/* Load and render weather and 7-day forecast for a chosen city */
async function loadWeatherForCity(city, options = { focusMap: true }) {
  const cached = readWeatherCache(city.latitude, city.longitude);
  if (cached) {
    const ageMs = Date.now() - cached.timestamp;
    if (ageMs < CACHE_TTL_MS) {
      const minutesAgo = Math.floor(ageMs / 60000);
      displayWeatherResult(city, cached.data, options);
      cacheBadge.textContent = "حافظه موقت";
      cacheBadge.hidden = false;
      showStatusMessage(
        `داده از حافظه موقت نمایش داده شد (دریافت‌شده در ${minutesAgo} دقیقه پیش).`,
        "info"
      );
      return;
    }
  }

  setLoadingState(true);
  showStatusMessage("در حال دریافت وضعیت هوا...", "info");
  try {
    const weatherData = await fetchWeather(city.latitude, city.longitude);
    writeWeatherCache(city.latitude, city.longitude, weatherData);
    cacheBadge.hidden = true;
    displayWeatherResult(city, weatherData, options);
    clearStatusMessage();
  } catch (error) {
    if (cached) {
      displayWeatherResult(city, cached.data, options);
      cacheBadge.textContent = "داده‌ی قدیمی";
      cacheBadge.hidden = false;
      showStatusMessage(
        "خطا در دریافت داده جدید از سرور؛ داده‌ی قدیمی از حافظه موقت نمایش داده شد.",
        "warning"
      );
    } else {
      showStatusMessage("دریافت وضعیت هوا با خطا مواجه شد. لطفاً دوباره تلاش کنید.", "error");
    }
  } finally {
    setLoadingState(false);
  }
}

/* Handle clicking a city option from the disambiguation list */
async function handleCitySelection(city) {
  hideCitySelection();
  await loadWeatherForCity(city);
}

/* Handle search form submission without reloading the page */
async function handleSearchSubmit(event) {
  event.preventDefault();
  const query = cityInput.value.trim();

  if (!query) {
    hideCitySelection();
    showStatusMessage("لطفاً نام یک شهر را وارد کنید.", "error");
    return;
  }

  hideCitySelection();
  setLoadingState(true);
  showStatusMessage("در حال جستجوی شهر...", "info");

  try {
    const results = await searchCities(query);
    if (results.length === 0) {
      showStatusMessage("شهری با این نام پیدا نشد", "error");
      return;
    }

    if (results.length === 1) {
      await loadWeatherForCity(results[0]);
      return;
    }

    clearStatusMessage();
    renderCityOptions(results);
  } catch (error) {
    showStatusMessage("خطا در ارتباط با سرویس جستجوی شهر. لطفاً دوباره تلاش کنید.", "error");
  } finally {
    setLoadingState(false);
  }
}

/* Attach event listeners and restore persisted unit & recent cities on startup */
unitToggleBtn.addEventListener("click", handleUnitToggle);
searchForm.addEventListener("submit", handleSearchSubmit);
loadSavedUnit();
renderRecentCities();

/* ============================================================================
   Phase 6: Interactive Flat World Map (No External Libraries)
   ============================================================================ */

/* World map SVG dimensions matching the 2:1 equirectangular viewBox */
const MAP_WIDTH = 1000;
const MAP_HEIGHT = 500;
const SVG_NS = "http://www.w3.org/2000/svg";

/* DOM references for the interactive flat world map */
const mapTitle = document.getElementById("map-title");
const mapSubtitle = document.getElementById("map-subtitle");
const mapResetBtn = document.getElementById("map-reset-btn");
const mapViewport = document.getElementById("map-viewport");
const mapStage = document.getElementById("map-stage");
const mapGraticulesLayer = document.getElementById("map-graticules-layer");
const mapCountriesLayer = document.getElementById("map-countries-layer");
const mapCitiesLayer = document.getElementById("map-cities-layer");
const mapCityPopup = document.getElementById("map-city-popup");

/* Active map zoom transform state */
let activeMapTransform = { scale: 1, txPct: 0, tyPct: 0 };
let activeCountryId = null;

/* Curated flat-map country polygons ([lon, lat]) and major cities */
const WORLD_COUNTRIES = [
  {
    id: "IR",
    nameFa: "ایران",
    polygons: [
      [[44.2, 39.4], [48.5, 38.4], [50.2, 36.8], [54.0, 37.3], [57.2, 37.9], [60.6, 36.5], [61.2, 33.8], [60.9, 30.8], [63.3, 27.1], [61.5, 25.1], [57.1, 25.8], [54.5, 26.6], [51.6, 27.9], [48.7, 30.0], [47.7, 31.8], [45.5, 33.9], [46.0, 36.0], [44.2, 37.5]]
    ],
    cities: [
      { name: "تهران", latitude: 35.6892, longitude: 51.3890 },
      { name: "تبریز", latitude: 38.0800, longitude: 46.2919 },
      { name: "مشهد", latitude: 36.2605, longitude: 59.6168 },
      { name: "اصفهان", latitude: 32.6546, longitude: 51.6680 },
      { name: "شیراز", latitude: 29.5918, longitude: 52.5837 }
    ]
  },
  {
    id: "TR",
    nameFa: "ترکیه",
    polygons: [
      [[26.1, 41.9], [29.0, 41.3], [35.0, 42.0], [41.5, 41.5], [44.6, 39.7], [44.2, 37.3], [40.0, 36.8], [36.1, 36.1], [33.0, 36.2], [29.2, 36.6], [26.8, 38.4], [26.1, 40.3]]
    ],
    cities: [
      { name: "استانبول", latitude: 41.0082, longitude: 28.9784 },
      { name: "آنکارا", latitude: 39.9334, longitude: 32.8597 },
      { name: "ازمیر", latitude: 38.4237, longitude: 27.1428 },
      { name: "آنتالیا", latitude: 36.8969, longitude: 30.7133 }
    ]
  },
  {
    id: "IQ",
    nameFa: "عراق",
    polygons: [
      [[42.4, 37.3], [45.6, 36.0], [46.0, 33.8], [48.5, 30.0], [46.5, 29.1], [42.0, 31.2], [38.8, 33.4], [40.5, 36.2]]
    ],
    cities: [
      { name: "بغداد", latitude: 33.3152, longitude: 44.3661 },
      { name: "بصره", latitude: 30.5085, longitude: 47.7804 },
      { name: "اربیل", latitude: 36.1911, longitude: 44.0092 }
    ]
  },
  {
    id: "SA",
    nameFa: "عربستان سعودی",
    polygons: [
      [[34.9, 29.5], [38.8, 32.1], [42.0, 31.0], [46.5, 29.0], [50.2, 26.2], [51.6, 24.1], [55.4, 22.8], [52.0, 19.0], [47.0, 17.3], [43.0, 16.4], [41.5, 19.0], [39.1, 21.6], [36.5, 25.5]]
    ],
    cities: [
      { name: "ریاض", latitude: 24.7136, longitude: 46.6753 },
      { name: "جده", latitude: 21.4858, longitude: 39.1925 },
      { name: "دمام", latitude: 26.4207, longitude: 50.0888 }
    ]
  },
  {
    id: "AE",
    nameFa: "امارات متحده عربی",
    polygons: [
      [[51.6, 24.2], [54.4, 24.5], [56.3, 25.6], [56.1, 24.1], [55.2, 22.7], [52.4, 22.9]]
    ],
    cities: [
      { name: "دبی", latitude: 25.2048, longitude: 55.2708 },
      { name: "ابوظبی", latitude: 24.4539, longitude: 54.3773 }
    ]
  },
  {
    id: "EG",
    nameFa: "مصر",
    polygons: [
      [[25.0, 31.6], [29.8, 31.2], [34.2, 31.2], [34.6, 29.5], [33.8, 27.8], [35.6, 24.0], [36.8, 22.0], [25.0, 22.0]]
    ],
    cities: [
      { name: "قاهره", latitude: 30.0444, longitude: 31.2357 },
      { name: "اسکندریه", latitude: 31.2001, longitude: 29.9187 }
    ]
  },
  {
    id: "GB",
    nameFa: "بریتانیا",
    polygons: [
      [[-5.5, 58.6], [-2.0, 57.7], [-1.5, 55.2], [1.7, 52.8], [1.3, 51.1], [-5.2, 50.1], [-4.8, 53.3], [-5.1, 55.5]]
    ],
    cities: [
      { name: "لندن", latitude: 51.5072, longitude: -0.1276 },
      { name: "منچستر", latitude: 53.4808, longitude: -2.2426 },
      { name: "ادینبرو", latitude: 55.9533, longitude: -3.1883 }
    ]
  },
  {
    id: "FR",
    nameFa: "فرانسه",
    polygons: [
      [[-4.7, 48.5], [2.5, 51.1], [8.2, 49.0], [7.5, 47.5], [6.8, 45.0], [7.4, 43.7], [3.1, 42.4], [-1.8, 43.3], [-2.2, 47.2]]
    ],
    cities: [
      { name: "پاریس", latitude: 48.8566, longitude: 2.3522 },
      { name: "لیون", latitude: 45.7640, longitude: 4.8357 },
      { name: "مارسی", latitude: 43.2965, longitude: 5.3698 }
    ]
  },
  {
    id: "ES",
    nameFa: "اسپانیا",
    polygons: [
      [[-9.2, 43.0], [-1.8, 43.4], [3.3, 42.4], [0.2, 38.7], [-5.6, 36.0], [-7.4, 37.2], [-7.0, 41.8]]
    ],
    cities: [
      { name: "مادرید", latitude: 40.4168, longitude: -3.7038 },
      { name: "بارسلون", latitude: 41.3874, longitude: 2.1686 },
      { name: "سویل", latitude: 37.3891, longitude: -5.9845 }
    ]
  },
  {
    id: "DE",
    nameFa: "آلمان",
    polygons: [
      [[6.0, 51.0], [8.5, 54.8], [14.2, 54.0], [14.9, 51.2], [13.8, 48.5], [10.2, 47.4], [7.5, 47.6], [6.2, 49.5]]
    ],
    cities: [
      { name: "برلین", latitude: 52.5200, longitude: 13.4050 },
      { name: "مونیخ", latitude: 48.1351, longitude: 11.5820 },
      { name: "هامبورگ", latitude: 53.5511, longitude: 9.9937 }
    ]
  },
  {
    id: "IT",
    nameFa: "ایتالیا",
    polygons: [
      [[6.7, 45.9], [12.3, 47.0], [13.8, 45.7], [13.5, 43.5], [16.2, 41.9], [18.4, 40.1], [15.7, 38.0], [12.5, 41.5], [9.0, 44.3]]
    ],
    cities: [
      { name: "رم", latitude: 41.9028, longitude: 12.4964 },
      { name: "میلان", latitude: 45.4642, longitude: 9.1900 },
      { name: "ناپل", latitude: 40.8518, longitude: 14.2681 }
    ]
  },
  {
    id: "RU",
    nameFa: "روسیه",
    polygons: [
      [[28.0, 60.0], [33.0, 69.0], [60.0, 70.0], [104.0, 77.0], [150.0, 71.0], [178.0, 66.5], [162.0, 59.5], [142.0, 54.0], [135.0, 43.5], [120.0, 53.0], [95.0, 51.0], [80.0, 54.5], [60.0, 51.0], [47.0, 46.0], [38.0, 47.0], [32.0, 54.0]]
    ],
    cities: [
      { name: "مسکو", latitude: 55.7558, longitude: 37.6173 },
      { name: "سن پترزبورگ", latitude: 59.9311, longitude: 30.3609 },
      { name: "نووسیبیرسک", latitude: 55.0084, longitude: 82.9357 },
      { name: "ولادی‌وستوک", latitude: 43.1155, longitude: 131.8855 }
    ]
  },
  {
    id: "IN",
    nameFa: "هند",
    polygons: [
      [[68.5, 23.7], [74.0, 32.5], [78.5, 35.4], [81.0, 30.2], [88.2, 27.5], [96.5, 28.0], [93.0, 22.0], [88.5, 21.6], [82.0, 16.5], [77.5, 8.1], [73.0, 15.5], [72.5, 20.5]]
    ],
    cities: [
      { name: "دهلی نو", latitude: 28.6139, longitude: 77.2090 },
      { name: "بمبئی", latitude: 19.0760, longitude: 72.8777 },
      { name: "بنگلور", latitude: 12.9716, longitude: 77.5946 },
      { name: "کلکته", latitude: 22.5726, longitude: 88.3639 }
    ]
  },
  {
    id: "CN",
    nameFa: "چین",
    polygons: [
      [[73.6, 39.5], [87.5, 49.0], [119.0, 50.0], [134.5, 48.4], [130.5, 42.5], [122.0, 39.0], [122.0, 31.0], [117.0, 23.5], [108.0, 21.5], [98.0, 24.0], [92.0, 27.8], [80.0, 32.0]]
    ],
    cities: [
      { name: "پکن", latitude: 39.9042, longitude: 116.4074 },
      { name: "شانگهای", latitude: 31.2304, longitude: 121.4737 },
      { name: "گوانگژو", latitude: 23.1291, longitude: 113.2644 },
      { name: "چنگدو", latitude: 30.5728, longitude: 104.0668 }
    ]
  },
  {
    id: "KR",
    nameFa: "کره جنوبی",
    polygons: [
      [[126.1, 37.9], [128.4, 38.6], [129.5, 36.0], [128.6, 34.8], [126.2, 34.5]]
    ],
    cities: [
      { name: "سئول", latitude: 37.5665, longitude: 126.9780 },
      { name: "بوسان", latitude: 35.1796, longitude: 129.0756 }
    ]
  },
  {
    id: "JP",
    nameFa: "ژاپن",
    polygons: [
      [[140.0, 45.4], [145.5, 43.3], [141.5, 41.4], [140.8, 37.5], [139.8, 35.0], [135.0, 33.5], [130.5, 31.3], [129.8, 33.5], [136.5, 36.8], [139.8, 40.5]]
    ],
    cities: [
      { name: "توکیو", latitude: 35.6762, longitude: 139.6503 },
      { name: "اوساکا", latitude: 34.6937, longitude: 135.5023 },
      { name: "ساپورو", latitude: 43.0618, longitude: 141.3545 }
    ]
  },
  {
    id: "NG",
    nameFa: "نیجریه",
    polygons: [
      [[2.7, 11.8], [7.8, 13.5], [14.2, 13.0], [12.8, 8.5], [9.5, 4.7], [3.0, 6.4]]
    ],
    cities: [
      { name: "لاگوس", latitude: 6.5244, longitude: 3.3792 },
      { name: "ابوجا", latitude: 9.0765, longitude: 7.3986 }
    ]
  },
  {
    id: "ZA",
    nameFa: "آفریقای جنوبی",
    polygons: [
      [[16.5, -28.6], [22.0, -24.5], [31.5, -22.3], [32.9, -26.8], [28.0, -33.0], [18.4, -34.4]]
    ],
    cities: [
      { name: "ژوهانسبورگ", latitude: -26.2041, longitude: 28.0473 },
      { name: "کیپ‌تاون", latitude: -33.9249, longitude: 18.4241 }
    ]
  },
  {
    id: "CA",
    nameFa: "کانادا",
    polygons: [
      [[-141.0, 69.6], [-110.0, 74.0], [-75.0, 72.0], [-55.6, 52.0], [-65.0, 45.0], [-79.0, 43.6], [-95.0, 49.0], [-123.0, 49.0], [-133.0, 54.5], [-141.0, 60.2]]
    ],
    cities: [
      { name: "تورنتو", latitude: 43.6532, longitude: -79.3832 },
      { name: "ونکوور", latitude: 49.2827, longitude: -123.1207 },
      { name: "مونترال", latitude: 45.5017, longitude: -73.5673 }
    ]
  },
  {
    id: "US",
    nameFa: "ایالات متحده آمریکا",
    polygons: [
      [[-124.7, 48.4], [-95.0, 49.0], [-82.5, 45.5], [-67.0, 45.0], [-70.5, 41.5], [-76.0, 35.2], [-80.2, 25.8], [-82.6, 27.9], [-97.2, 26.0], [-106.5, 31.8], [-117.1, 32.5], [-124.4, 40.4]],
      [[-168.0, 65.5], [-141.0, 69.6], [-141.0, 60.2], [-152.0, 59.5], [-162.0, 55.2]]
    ],
    cities: [
      { name: "نیویورک", latitude: 40.7128, longitude: -74.0060 },
      { name: "لس‌آنجلس", latitude: 34.0522, longitude: -118.2437 },
      { name: "شیکاگو", latitude: 41.8781, longitude: -87.6298 },
      { name: "میامی", latitude: 25.7617, longitude: -80.1918 },
      { name: "سیاتل", latitude: 47.6062, longitude: -122.3321 }
    ]
  },
  {
    id: "BR",
    nameFa: "برزیل",
    polygons: [
      [[-69.5, 2.0], [-51.0, 4.2], [-35.0, -5.8], [-38.5, -13.0], [-41.0, -22.0], [-53.4, -33.7], [-57.6, -27.5], [-58.0, -20.0], [-66.5, -10.0], [-73.5, -7.2]]
    ],
    cities: [
      { name: "سائوپائولو", latitude: -23.5505, longitude: -46.6333 },
      { name: "ریو دو ژانیرو", latitude: -22.9068, longitude: -43.1729 },
      { name: "برازیلیا", latitude: -15.7975, longitude: -47.8919 }
    ]
  },
  {
    id: "AR",
    nameFa: "آرژانتین",
    polygons: [
      [[-67.0, -22.0], [-54.0, -25.8], [-57.5, -34.5], [-62.0, -40.5], [-68.0, -54.8], [-72.0, -51.0], [-70.0, -34.0]]
    ],
    cities: [
      { name: "بوئنوس آیرس", latitude: -34.6037, longitude: -58.3816 },
      { name: "کوردوبا", latitude: -31.4201, longitude: -64.1888 }
    ]
  },
  {
    id: "AU",
    nameFa: "استرالیا",
    polygons: [
      [[114.0, -22.0], [130.5, -12.3], [142.5, -10.8], [153.5, -27.5], [149.8, -37.5], [140.0, -38.0], [129.0, -31.7], [115.2, -34.2]]
    ],
    cities: [
      { name: "سیدنی", latitude: -33.8688, longitude: 151.2093 },
      { name: "ملبورن", latitude: -37.8136, longitude: 144.9631 },
      { name: "پرت", latitude: -31.9505, longitude: 115.8605 },
      { name: "بریزبن", latitude: -27.4705, longitude: 153.0260 }
    ]
  }
];

/* Project geographic coordinates [lon, lat] onto the 1000x500 equirectangular SVG */
function projectLonLat(longitude, latitude) {
  const x = ((longitude + 180) / 360) * MAP_WIDTH;
  const y = ((90 - latitude) / 180) * MAP_HEIGHT;
  return { x, y };
}

/* Convert a country's coordinate polygons into an SVG path d string and bounding box */
function buildCountryGeometry(polygons) {
  let minX = MAP_WIDTH;
  let minY = MAP_HEIGHT;
  let maxX = 0;
  let maxY = 0;
  const pathParts = [];

  polygons.forEach((ring) => {
    const ringCommands = ring.map(([lon, lat], idx) => {
      const { x, y } = projectLonLat(lon, lat);
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
      const prefix = idx === 0 ? "M" : "L";
      return `${prefix}${x.toFixed(1)},${y.toFixed(1)}`;
    });
    pathParts.push(`${ringCommands.join(" ")} Z`);
  });

  return {
    d: pathParts.join(" "),
    bbox: { minX, minY, maxX, maxY },
  };
}

/* Draw subtle latitude and longitude grid lines on the flat world map */
function renderMapGraticules() {
  mapGraticulesLayer.innerHTML = "";
  for (let lon = -150; lon <= 150; lon += 30) {
    const { x } = projectLonLat(lon, 0);
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", x.toFixed(1));
    line.setAttribute("y1", "0");
    line.setAttribute("x2", x.toFixed(1));
    line.setAttribute("y2", String(MAP_HEIGHT));
    line.setAttribute("class", "map-graticule-line");
    mapGraticulesLayer.appendChild(line);
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const { y } = projectLonLat(0, lat);
    const line = document.createElementNS(SVG_NS, "line");
    line.setAttribute("x1", "0");
    line.setAttribute("y1", y.toFixed(1));
    line.setAttribute("x2", String(MAP_WIDTH));
    line.setAttribute("y2", y.toFixed(1));
    line.setAttribute("class", "map-graticule-line");
    mapGraticulesLayer.appendChild(line);
  }
}

/* Render clickable SVG country shapes onto the flat world map */
function renderWorldCountries() {
  mapCountriesLayer.innerHTML = "";
  WORLD_COUNTRIES.forEach((country) => {
    const geometry = buildCountryGeometry(country.polygons);
    country.bbox = geometry.bbox;

    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", geometry.d);
    path.setAttribute("class", "map-country");
    path.setAttribute("tabindex", "0");
    path.setAttribute("role", "button");
    path.setAttribute("aria-label", country.nameFa);
    path.dataset.countryId = country.id;

    path.addEventListener("click", () => handleCountryClick(country));
    path.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        handleCountryClick(country);
      }
    });

    mapCountriesLayer.appendChild(path);
  });
}

/* Apply a smooth CSS transform centered on SVG coordinates (centerX, centerY) */
function applyMapTransform(centerX, centerY, scale) {
  const nx = centerX / MAP_WIDTH;
  const ny = centerY / MAP_HEIGHT;

  const minTxPct = -(scale - 1) * 100;
  const minTyPct = -(scale - 1) * 100;
  const txPct = Math.max(minTxPct, Math.min(0, (0.5 - nx * scale) * 100));
  const tyPct = Math.max(minTyPct, Math.min(0, (0.5 - ny * scale) * 100));

  activeMapTransform = { scale, txPct, tyPct };
  mapStage.style.setProperty("--map-scale", String(scale));
  mapStage.style.transform = `translate(${txPct}%, ${tyPct}%) scale(${scale})`;
}

/* Apply a smooth CSS transform zoom to fit the given country bounding box */
function zoomMapToCountry(country) {
  const { minX, minY, maxX, maxY } = country.bbox;
  const boxWidth = Math.max(maxX - minX, 24);
  const boxHeight = Math.max(maxY - minY, 18);

  const scaleX = MAP_WIDTH / (boxWidth * 1.65);
  const scaleY = MAP_HEIGHT / (boxHeight * 1.65);
  const scale = Math.max(1.8, Math.min(8, Math.min(scaleX, scaleY)));

  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  applyMapTransform(centerX, centerY, scale);
}

/* Highlight matching country if found and smoothly zoom the map to a searched city */
function focusCityOnMap(city, weatherData) {
  hideMapCityPopup();
  mapCitiesLayer.innerHTML = "";

  const matchedCountry = WORLD_COUNTRIES.find((c) => c.nameFa === city.country);
  activeCountryId = matchedCountry ? matchedCountry.id : null;

  const countryPaths = mapCountriesLayer.querySelectorAll(".map-country");
  countryPaths.forEach((el) => {
    el.classList.toggle("is-active", matchedCountry && el.dataset.countryId === matchedCountry.id);
  });

  const { x, y } = projectLonLat(city.longitude, city.latitude);
  applyMapTransform(x, y, 5);

  mapResetBtn.hidden = false;
  mapTitle.textContent = `موقعیت ${city.name} روی نقشه`;
  mapSubtitle.textContent = "برای مشاهده جزئیات کامل، نشانگر را روی شهر ببرید.";

  const countryLabel = city.country || (matchedCountry ? matchedCountry.nameFa : "");
  const pin = createCityPin(countryLabel, city, weatherData, true);
  mapCitiesLayer.appendChild(pin);
}

/* Reset map zoom smoothly back to the full flat world view */
function resetMapZoom() {
  activeCountryId = null;
  activeMapTransform = { scale: 1, txPct: 0, tyPct: 0 };
  mapStage.style.setProperty("--map-scale", "1");
  mapStage.style.transform = "translate(0%, 0%) scale(1)";

  mapCitiesLayer.innerHTML = "";
  hideMapCityPopup();
  mapResetBtn.hidden = true;
  mapTitle.textContent = "نقشه جهان — روی یک کشور کلیک کنید";
  mapSubtitle.textContent = "برای مشاهده وضعیت شهرها و بزرگ‌نمایی، کشور مورد نظر را انتخاب کنید.";

  const countryPaths = mapCountriesLayer.querySelectorAll(".map-country");
  countryPaths.forEach((el) => el.classList.remove("is-active"));
}

/* Fetch current weather for a city using the 30-minute coordinate cache when fresh */
async function getCityWeatherCached(latitude, longitude) {
  const cached = readWeatherCache(latitude, longitude);
  if (cached && Date.now() - cached.timestamp < CACHE_TTL_MS) {
    return cached.data;
  }
  const freshData = await fetchWeather(latitude, longitude);
  writeWeatherCache(latitude, longitude, freshData);
  return freshData;
}

/* Position and display the detailed hover popup next to a city pin */
function showMapCityPopup(countryLabel, city, weatherData) {
  const current = weatherData.current;
  const units = weatherData.current_units || {};
  const weatherInfo = getWeatherInfo(current.weather_code);

  mapCityPopup.innerHTML = "";

  const title = document.createElement("p");
  title.className = "map-popup-title";
  title.textContent = countryLabel ? `${city.name} (${countryLabel})` : city.name;

  const condition = document.createElement("p");
  condition.className = "map-popup-condition";
  condition.textContent = `${weatherInfo.icon} ${weatherInfo.description}`;

  const tempRow = document.createElement("p");
  tempRow.className = "map-popup-row";
  tempRow.innerHTML = `<span>دما:</span><strong>${formatTemperature(current.temperature_2m, currentUnit)}</strong>`;

  const apparentRow = document.createElement("p");
  apparentRow.className = "map-popup-row";
  apparentRow.innerHTML = `<span>دمای احساسی:</span><strong>${formatTemperature(current.apparent_temperature, currentUnit)}</strong>`;

  const humidityRow = document.createElement("p");
  humidityRow.className = "map-popup-row";
  humidityRow.innerHTML = `<span>رطوبت:</span><strong>${current.relative_humidity_2m}${units.relative_humidity_2m || "%"}</strong>`;

  const windRow = document.createElement("p");
  windRow.className = "map-popup-row";
  windRow.innerHTML = `<span>باد:</span><strong>${current.wind_speed_10m} ${units.wind_speed_10m || "km/h"}</strong>`;

  mapCityPopup.append(title, condition, tempRow, apparentRow, humidityRow, windRow);
  mapCityPopup.hidden = false;

  // Compute screen coordinates inside mapViewport and clamp inside edges
  const { x, y } = projectLonLat(city.longitude, city.latitude);
  const nx = x / MAP_WIDTH;
  const ny = y / MAP_HEIGHT;
  const vx = nx * activeMapTransform.scale + activeMapTransform.txPct / 100;
  const vy = ny * activeMapTransform.scale + activeMapTransform.tyPct / 100;

  const viewportRect = mapViewport.getBoundingClientRect();
  const popupWidth = mapCityPopup.offsetWidth || 200;
  const popupHeight = mapCityPopup.offsetHeight || 130;

  let left = vx * viewportRect.width + 14;
  if (left + popupWidth > viewportRect.width - 8) {
    left = vx * viewportRect.width - popupWidth - 14;
  }
  left = Math.max(8, Math.min(left, viewportRect.width - popupWidth - 8));

  let top = vy * viewportRect.height - popupHeight / 2;
  top = Math.max(8, Math.min(top, viewportRect.height - popupHeight - 8));

  mapCityPopup.style.left = `${left}px`;
  mapCityPopup.style.top = `${top}px`;
}

/* Hide the floating map city detail popup */
function hideMapCityPopup() {
  mapCityPopup.hidden = true;
  mapCityPopup.innerHTML = "";
}

/* Create a map city pin element with hover popup and click-to-load behavior */
function createCityPin(countryLabel, city, weatherData, isHighlighted = false) {
  const { x, y } = projectLonLat(city.longitude, city.latitude);
  const weatherInfo = getWeatherInfo(weatherData.current.weather_code);

  const pin = document.createElement("button");
  pin.type = "button";
  pin.className = isHighlighted ? "map-city-pin is-highlighted" : "map-city-pin";
  pin.style.left = `${(x / MAP_WIDTH) * 100}%`;
  pin.style.top = `${(y / MAP_HEIGHT) * 100}%`;

  const iconSpan = document.createElement("span");
  iconSpan.setAttribute("aria-hidden", "true");
  iconSpan.textContent = weatherInfo.icon;

  const labelSpan = document.createElement("span");
  labelSpan.textContent = `${city.name} • ${weatherInfo.description}`;

  pin.append(iconSpan, labelSpan);
  pin.addEventListener("mouseenter", () => showMapCityPopup(countryLabel, city, weatherData));
  pin.addEventListener("focus", () => showMapCityPopup(countryLabel, city, weatherData));
  pin.addEventListener("mouseleave", hideMapCityPopup);
  pin.addEventListener("blur", hideMapCityPopup);
  pin.addEventListener("click", (event) => {
    event.stopPropagation();
    loadWeatherForCity(
      {
        name: city.name,
        country: countryLabel,
        latitude: city.latitude,
        longitude: city.longitude,
      },
      { focusMap: false }
    );
  });

  return pin;
}

/* Render city weather pins over the selected country */
function renderCountryCities(country, cityWeatherPairs) {
  mapCitiesLayer.innerHTML = "";

  cityWeatherPairs.forEach(({ city, weatherData }) => {
    const pin = createCityPin(country.nameFa, city, weatherData, false);
    mapCitiesLayer.appendChild(pin);
  });
}

/* Handle clicking a country on the flat world map: zoom in and load city statuses */
async function handleCountryClick(country) {
  activeCountryId = country.id;
  hideMapCityPopup();
  mapCitiesLayer.innerHTML = "";

  const countryPaths = mapCountriesLayer.querySelectorAll(".map-country");
  countryPaths.forEach((el) => {
    el.classList.toggle("is-active", el.dataset.countryId === country.id);
  });

  zoomMapToCountry(country);
  mapResetBtn.hidden = false;
  mapTitle.textContent = `وضعیت هوای شهرهای ${country.nameFa}`;
  mapSubtitle.textContent = "در حال دریافت وضعیت شهرها... (برای جزئیات بیشتر نشانگر را روی هر شهر ببرید)";

  try {
    const results = await Promise.all(
      country.cities.map(async (city) => ({
        city,
        weatherData: await getCityWeatherCached(city.latitude, city.longitude),
      }))
    );

    if (activeCountryId !== country.id) {
      return;
    }

    renderCountryCities(country, results);
    mapSubtitle.textContent = "برای جزئیات بیشتر نشانگر را روی هر شهر ببرید یا برای پیش‌بینی هفت‌روزه روی آن کلیک کنید.";
  } catch (error) {
    if (activeCountryId === country.id) {
      mapSubtitle.textContent = "دریافت وضعیت شهرهای این کشور با خطا مواجه شد.";
    }
  }
}

/* Initialize the interactive flat world map on page load */
function initWorldMap() {
  renderMapGraticules();
  renderWorldCountries();
  mapResetBtn.addEventListener("click", resetMapZoom);
}

initWorldMap();

