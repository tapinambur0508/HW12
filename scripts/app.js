(function () {
  "use strict";

  var app = {
    isLoading: true,
    visibleCards: {},
    selectedCities: [],
    spinner: document.querySelector(".loader"),
    cardTemplate: document.querySelector(".cardTemplate"),
    container: document.querySelector(".main"),
    addDialog: document.querySelector(".dialog-container"),
    daysOfWeek: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    hasRequestPending: false,
  };

  /*****************************************************************************
   *
   * Event listeners for UI elements
   *
   ****************************************************************************/

  document.getElementById("butRefresh").addEventListener("click", function () {
    app.updateForecasts();
  });

  document.getElementById("butAdd").addEventListener("click", function () {
    app.toggleAddDialog(true);
  });

  document.getElementById("butAddCity").addEventListener("click", function () {
    var select = document.getElementById("selectCityToAdd");
    var selected = select.options[select.selectedIndex];
    var key = selected.value;
    var label = selected.textContent;
    if (!app.selectedCities) {
      app.selectedCities = [];
    }
    app.getForecast(key, label);
    app.selectedCities.push({ key: key, label: label });
    app.saveSelectedCities();
    app.toggleAddDialog(false);
  });

  document
    .getElementById("butAddCancel")
    .addEventListener("click", function () {
      app.toggleAddDialog(false);
    });

  /*****************************************************************************
   *
   * Methods to update/refresh the UI
   *
   ****************************************************************************/

  app.toggleAddDialog = function (visible) {
    if (visible) {
      app.addDialog.classList.add("dialog-container--visible");
    } else {
      app.addDialog.classList.remove("dialog-container--visible");
    }
  };

  app.updateForecastCard = function (data) {
    var dataLastUpdated = new Date(data.created);
    var sunrise = data.channel.astronomy.sunrise;
    var sunset = data.channel.astronomy.sunset;
    var current = data.channel.item.condition;
    var humidity = data.channel.atmosphere.humidity;
    var wind = data.channel.wind;

    var card = app.visibleCards[data.key];
    if (!card) {
      card = app.cardTemplate.cloneNode(true);
      card.classList.remove("cardTemplate");
      card.querySelector(".location").textContent = data.label;
      card.removeAttribute("hidden");
      app.container.appendChild(card);
      app.visibleCards[data.key] = card;
    }

    var cardLastUpdatedElem = card.querySelector(".card-last-updated");
    var cardLastUpdated = cardLastUpdatedElem.textContent;
    if (cardLastUpdated) {
      cardLastUpdated = new Date(cardLastUpdated);
      if (dataLastUpdated.getTime() < cardLastUpdated.getTime()) {
        return;
      }
    }
    cardLastUpdatedElem.textContent = data.created;

    card.querySelector(".description").textContent = current.text;
    card.querySelector(".date").textContent = current.date;
    card
      .querySelector(".current .icon")
      .classList.add(app.getIconClass(current.code));
    card.querySelector(".current .temperature .value").textContent = Math.round(
      current.temp,
    );
    card.querySelector(".current .sunrise").textContent = sunrise;
    card.querySelector(".current .sunset").textContent = sunset;
    card.querySelector(".current .humidity").textContent =
      Math.round(humidity) + "%";
    card.querySelector(".current .wind .value").textContent = Math.round(
      wind.speed,
    );
    card.querySelector(".current .wind .direction").textContent =
      wind.direction;
    var nextDays = card.querySelectorAll(".future .oneday");
    var today = new Date();
    today = today.getDay();
    for (var i = 0; i < 7; i++) {
      var nextDay = nextDays[i];
      var daily = data.channel.item.forecast[i];
      if (daily && nextDay) {
        nextDay.querySelector(".date").textContent =
          app.daysOfWeek[(i + today) % 7];
        nextDay
          .querySelector(".icon")
          .classList.add(app.getIconClass(daily.code));
        nextDay.querySelector(".temp-high .value").textContent = Math.round(
          daily.high,
        );
        nextDay.querySelector(".temp-low .value").textContent = Math.round(
          daily.low,
        );
      }
    }
    if (app.isLoading) {
      app.spinner.setAttribute("hidden", true);
      app.container.removeAttribute("hidden");
      app.isLoading = false;
    }
  };

  /*****************************************************************************
   *
   * Methods for dealing with the model
   *
   ****************************************************************************/

  app.getForecast = function (key, label) {
    var statement = "select * from weather.forecast where woeid=" + key;
    var url =
      "https://query.yahooapis.com/v1/public/yql?format=json&q=" + statement;

    // Cache-then-network strategy.
    if ("caches" in window) {
      caches.match(url).then(function (response) {
        if (response) {
          response.json().then(function updateFromCache(json) {
            if (app.hasRequestPending) {
              console.log("updated from cache");
              var results = json.query.results;
              results.key = key;
              results.label = label;
              results.created = json.query.created;
              app.updateForecastCard(results);
            }
          });
        }
      });
    }

    // Fetch the latest data.
    app.hasRequestPending = true;
    var request = new XMLHttpRequest();
    request.onreadystatechange = function () {
      if (request.readyState === XMLHttpRequest.DONE) {
        app.hasRequestPending = false;
        if (request.status === 200) {
          var response = JSON.parse(request.response);
          var results = response.query.results;
          results.key = key;
          results.label = label;
          results.created = response.query.created;
          app.updateForecastCard(results);
        } else {
          // The Yahoo Weather API is no longer available, so the XHR will
          // fail. Fall back to the initial fake forecast so the card still
          // shows useful data for this city.
          console.log(
            "Network request failed (status " +
              request.status +
              ") - using initial forecast data.",
          );
          app.updateForecastCard(buildFallbackForecast(key, label));
        }
      }
    };
    request.onerror = function () {
      app.hasRequestPending = false;
      console.log("Network error - using initial forecast data.");
      app.updateForecastCard(buildFallbackForecast(key, label));
    };
    request.open("GET", url);
    try {
      request.send();
    } catch (e) {
      app.hasRequestPending = false;
      console.log("Exception sending request - using initial forecast data.");
      app.updateForecastCard(buildFallbackForecast(key, label));
    }
  };

  // Builds a forecast object matching the shape expected by
  // updateForecastCard(), using the initial fake data as a template.
  function buildFallbackForecast(key, label) {
    var fallback = JSON.parse(JSON.stringify(initialWeatherForecast));
    fallback.key = key;
    fallback.label = label || initialWeatherForecast.label;
    fallback.created = new Date().toISOString();
    return fallback;
  }

  app.updateForecasts = function () {
    var keys = Object.keys(app.visibleCards);
    keys.forEach(function (key) {
      var label = app.visibleCards[key].querySelector(".location").textContent;
      app.getForecast(key, label);
    });
  };

  app.saveSelectedCities = function () {
    var selectedCities = JSON.stringify(app.selectedCities);
    localStorage.selectedCities = selectedCities;
  };

  app.getIconClass = function (weatherCode) {
    weatherCode = parseInt(weatherCode);
    switch (weatherCode) {
      case 25:
      case 32:
      case 33:
      case 34:
      case 36:
      case 3200:
        return "clear-day";
      case 0:
      case 1:
      case 2:
      case 6:
      case 8:
      case 9:
      case 10:
      case 11:
      case 12:
      case 17:
      case 35:
      case 40:
        return "rain";
      case 3:
      case 4:
      case 37:
      case 38:
      case 39:
      case 45:
      case 47:
        return "thunderstorms";
      case 5:
      case 7:
      case 13:
      case 14:
      case 16:
      case 18:
      case 41:
      case 42:
      case 43:
      case 46:
        return "snow";
      case 15:
      case 19:
      case 20:
      case 21:
      case 22:
        return "fog";
      case 24:
      case 23:
        return "windy";
      case 26:
      case 27:
      case 28:
      case 31:
        return "cloudy";
      case 29:
      case 30:
      case 44:
        return "partly-cloudy-day";
    }
  };

  /*
   * Fake weather data presented on first run.
   */
  var initialWeatherForecast = {
    key: "2459115",
    label: "New York, NY",
    created: "2016-07-22T01:00:00Z",
    channel: {
      astronomy: { sunrise: "5:43 am", sunset: "8:21 pm" },
      item: {
        condition: {
          text: "Windy",
          date: "Thu, 21 Jul 2016 09:00 PM EDT",
          temp: 56,
          code: 24,
        },
        forecast: [
          { code: 44, high: 86, low: 70 },
          { code: 44, high: 94, low: 73 },
          { code: 4, high: 95, low: 78 },
          { code: 24, high: 75, low: 89 },
          { code: 24, high: 89, low: 77 },
          { code: 44, high: 92, low: 79 },
          { code: 44, high: 89, low: 77 },
        ],
      },
      atmosphere: { humidity: 56 },
      wind: { speed: 25, direction: 195 },
    },
  };

  /************************************************************************
   *
   * Code required to start the app
   *
   ************************************************************************/

  app.selectedCities = localStorage.selectedCities;
  if (app.selectedCities) {
    app.selectedCities = JSON.parse(app.selectedCities);
    app.selectedCities.forEach(function (city) {
      app.getForecast(city.key, city.label);
    });
  } else {
    // First run: show initial fake data immediately.
    app.updateForecastCard(initialWeatherForecast);
    app.selectedCities = [
      { key: initialWeatherForecast.key, label: initialWeatherForecast.label },
    ];
    app.saveSelectedCities();
  }

  // Register the service worker for offline support.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./service-worker.js").then(function () {
      console.log("Service Worker Registered");
    });
  }
})();
