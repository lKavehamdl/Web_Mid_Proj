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

/* Active temperature unit ("C" or "F") */
let currentUnit = "C";

/* Cache time-to-live: 30 minutes in milliseconds */
const CACHE_TTL_MS = 30 * 60 * 1000;

/* DOM element references */
const searchForm = document.getElementById("search-form");
const cityInput = document.getElementById("city-input");
const searchBtn = document.getElementById("search-btn");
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
  cacheBadge.hidden = true;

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

/* Load and render weather and 7-day forecast for a chosen city */
async function loadWeatherForCity(city) {
  const cached = readWeatherCache(city.latitude, city.longitude);
  if (cached) {
    const ageMs = Date.now() - cached.timestamp;
    if (ageMs < CACHE_TTL_MS) {
      const minutesAgo = Math.floor(ageMs / 60000);
      renderCurrentWeather(city, cached.data);
      renderForecast(cached.data.daily);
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
    renderCurrentWeather(city, weatherData);
    renderForecast(weatherData.daily);
    clearStatusMessage();
  } catch (error) {
    showStatusMessage("دریافت وضعیت هوا با خطا مواجه شد. لطفاً دوباره تلاش کنید.", "error");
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

/* Attach event listener to the search form */
searchForm.addEventListener("submit", handleSearchSubmit);
