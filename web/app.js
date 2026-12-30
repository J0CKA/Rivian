const API_URL = new URLSearchParams(location.search)
  .get("api")
  ?.replace(/\/$/, "");

const SERBIA_CENTER = [44.0165, 21.0059];
const COLORS = {
  verified: "#16a36a",
  unverified: "#f59e0b",
  unknown: "#94a3b8",
};

const status = document.querySelector("#status");
const map = L.map("map", { zoomControl: false }).setView(SERBIA_CENTER, 7);
L.control.zoom({ position: "topleft" }).addTo(map);

L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 19,
  attribution: "&copy; OpenStreetMap contributors",
}).addTo(map);

const markerLayer = L.layerGroup().addTo(map);
let allChargers = [];
let visibleChargers = [];
let markerById = new Map();
let radiusCircle = null;
let centerMarker = null;
let nearbyCenter = null;
let currentTown = null;

const $ = (selector) => document.querySelector(selector);
const clean = (value, fallback = "Nije dostupno") =>
  value === null || value === undefined || value === "" ? fallback : value;

function chargerId(charger) {
  return String(charger.charger_id ?? charger.chargerId ?? charger.ID ?? "");
}

function markerColor(charger) {
  if (charger.isRecentlyVerified === true) return COLORS.verified;
  if (charger.isRecentlyVerified === false) return COLORS.unverified;
  return COLORS.unknown;
}

function popupFor(charger) {
  const popup = document.createElement("div");
  popup.className = "charger-popup";

  const title = document.createElement("strong");
  title.textContent = clean(charger.title, "EV punjač");
  popup.appendChild(title);

  const rows = [
    ["Adresa", clean(charger.addressLine1)],
    ["Grad", clean(charger.townRaw || charger.town)],
    ["Poštanski broj", clean(charger.postcode)],
    ["Broj priključaka", clean(charger.numberOfPoints)],
    [
      "Verifikovan",
      charger.isRecentlyVerified === true
        ? "Da"
        : charger.isRecentlyVerified === false
          ? "Ne"
          : "Nepoznato",
    ],
    ["ID", clean(chargerId(charger))],
  ];

  for (const [label, value] of rows) {
    const row = document.createElement("div");
    row.className = "popup-row";
    const key = document.createElement("span");
    key.textContent = `${label}:`;
    const val = document.createElement("span");
    val.textContent = String(value);
    row.append(key, val);
    popup.appendChild(row);
  }

  return popup;
}

function validCoordinates(charger) {
  const lat = Number(charger.latitude);
  const lon = Number(charger.longitude);
  return Number.isFinite(lat) && Number.isFinite(lon)
    && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

function renderMarkers(chargers, fitBounds = false) {
  markerLayer.clearLayers();
  markerById = new Map();

  const valid = chargers.filter(validCoordinates);

  for (const charger of valid) {
    const point = [Number(charger.latitude), Number(charger.longitude)];
    const marker = L.circleMarker(point, {
      radius: 8,
      color: "#ffffff",
      weight: 2,
      fillColor: markerColor(charger),
      fillOpacity: 0.95,
    })
      .bindPopup(popupFor(charger), { maxWidth: 280 })
      .addTo(markerLayer);

    markerById.set(chargerId(charger), marker);
  }

  if (fitBounds && valid.length) {
    map.fitBounds(
      valid.map((charger) => [
        Number(charger.latitude),
        Number(charger.longitude),
      ]),
      { padding: [35, 35], maxZoom: 13 }
    );
  }
}

function clearNearbyCircle() {
  if (radiusCircle) map.removeLayer(radiusCircle);
  if (centerMarker) map.removeLayer(centerMarker);
  radiusCircle = null;
  centerMarker = null;
  nearbyCenter = null;
  $("#nearby-list").replaceChildren();
  $("#nearby-count").textContent = "Izaberite tačku na mapi";
  $("#nearby-help").textContent =
    "Kliknite na mapu ili upotrebite svoju trenutnu lokaciju.";
}

function distanceKm(from, to) {
  return map.distance(from, to) / 1000;
}

function formatDistance(distance) {
  return distance < 10
    ? `${distance.toFixed(1)} km`
    : `${Math.round(distance)} km`;
}

function renderNearbyList(results) {
  const list = $("#nearby-list");
  list.replaceChildren();

  $("#nearby-count").textContent =
    `${results.length} ${results.length === 1 ? "punjač" : "punjača"} u izabranom krugu`;
  $("#nearby-help").textContent = results.length
    ? "Izaberite punjač da biste ga pronašli na mapi."
    : "U ovom krugu nema pronađenih punjača. Pokušajte veći poluprečnik.";

  for (const { charger, distance } of results) {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "nearby-item";

    const main = document.createElement("span");
    main.className = "nearby-main";
    const name = document.createElement("strong");
    name.textContent = clean(charger.title, "EV punjač");
    const address = document.createElement("small");
    address.textContent = clean(
      charger.addressLine1,
      clean(charger.townRaw || charger.town)
    );
    main.append(name, address);

    const distanceLabel = document.createElement("span");
    distanceLabel.className = "distance";
    distanceLabel.textContent = formatDistance(distance);

    item.append(main, distanceLabel);
    item.addEventListener("click", () => {
      const marker = markerById.get(chargerId(charger));
      if (!marker) return;
      map.setView(marker.getLatLng(), Math.max(map.getZoom(), 14));
      marker.openPopup();
    });
    list.appendChild(item);
  }
}

async function updateNearbyResults() {
  if (!nearbyCenter) return [];

  const radius = Number($("#radius").value);
  const minPoints = $("#min-points").value;
  const query = `?lat=${encodeURIComponent(nearbyCenter.lat)}`
    + `&lon=${encodeURIComponent(nearbyCenter.lng)}`
    + `&radius=${radius}&minPoints=${minPoints}`;

  const data = await fetchChargers(query);
  const results = (data.chargers ?? []).map((charger) => ({
    charger,
    distance: Number(charger.distanceKm),
  }));

  renderMarkers(results.map((entry) => entry.charger));
  renderNearbyList(results);
  $("#result-count").textContent = `${data.count} rezultata`;
  return results;
}

async function setNearbyCenter(latlng, label = "Izabrana tačka") {
  nearbyCenter = L.latLng(latlng.lat, latlng.lng);
  currentTown = null;

  if (radiusCircle) map.removeLayer(radiusCircle);
  if (centerMarker) map.removeLayer(centerMarker);

  const radius = Number($("#radius").value);
  radiusCircle = L.circle(nearbyCenter, {
    radius: radius * 1000,
    color: "#2563eb",
    weight: 2,
    fillColor: "#60a5fa",
    fillOpacity: 0.12,
  }).addTo(map);

  centerMarker = L.circleMarker(nearbyCenter, {
    radius: 7,
    color: "#ffffff",
    weight: 2,
    fillColor: "#2563eb",
    fillOpacity: 1,
  }).bindPopup(label).addTo(map);

  $("#nearby-help").textContent =
    `${label}: ${nearbyCenter.lat.toFixed(4)}, ${nearbyCenter.lng.toFixed(4)}`;
  status.textContent = "Pretraga punjača u izabranom krugu…";

  try {
    const results = await updateNearbyResults();
    status.textContent =
      `Prikazano ${results.length} punjača u krugu od ${radius} km`;
  } catch (error) {
    status.textContent = `Greška pri pretrazi okoline: ${error.message}`;
    console.error(error);
  }
}

async function fetchChargers(query = "") {
  if (!API_URL) {
    throw new Error(
      "Nedostaje API adresa. Otvorite stranicu preko linka koji ispisuje npm run upload."
    );
  }

  const response = await fetch(`${API_URL}${query}`);
  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error ?? `HTTP greška ${response.status}`);
  }
  return data;
}

async function searchTown(town) {
  const value = town.trim();

  if (!value) {
    status.textContent = "Unesite naziv grada.";
    return;
  }

  status.textContent = `Pretraga grada: ${value}…`;

  const minPoints = $("#min-points").value;

  const data = await fetchChargers(
    `?town=${encodeURIComponent(value)}&minPoints=${minPoints}`
  );

  // Pamtimo trenutno izabrani grad.
  currentTown = value;

  // Prekidamo prethodnu pretragu obližnjih punjača.
  clearNearbyCircle();

  visibleChargers = data.chargers ?? [];

  renderMarkers(visibleChargers, true);

  status.textContent =
    `Prikazano ${data.count} punjača za: ${value}`;

  $("#result-count").textContent = `${data.count} rezultata`;
}

async function loadAllChargers() {
  status.textContent = "Učitavanje punjača iz baze…";

  const minPoints = $("#min-points").value;
  const data = await fetchChargers(`?all=true&minPoints=${minPoints}`);

  // Resetujemo prethodnu pretragu grada i okoline.
  currentTown = null;
  nearbyCenter = null;
  clearNearbyCircle();

  // Prikazujemo sve punjače koji zadovoljavaju filter.
  allChargers = data.chargers ?? [];
  visibleChargers = allChargers;

  // Brišemo prethodni naziv grada iz polja za pretragu.
  $("#town").value = "";

  renderMarkers(visibleChargers, true);

  status.textContent = `Učitano ${data.count} punjača iz Srbije`;
  $("#result-count").textContent = `${data.count} ukupno`;
}
async function updateMinPointsFilter() {
  const minPoints = $("#min-points").value;

  status.textContent = "Ažuriranje rezultata…";

  // Učitavamo sve punjače za Srbiju zbog pretrage okoline.
  const allData = await fetchChargers(
    `?all=true&minPoints=${minPoints}`
  );

  allChargers = allData.chargers ?? [];

  // 1. Ako je aktivna pretraga obližnjih punjača.
  if (nearbyCenter) {
    const nearbyResults = await updateNearbyResults();

    status.textContent =
      `Prikazano ${nearbyResults.length} punjača u izabranom krugu`;

    return;
  }

  // 2. Ako je aktivna pretraga grada.
  if (currentTown) {
    const townData = await fetchChargers(
      `?town=${encodeURIComponent(currentTown)}&minPoints=${minPoints}`
    );

    visibleChargers = townData.chargers ?? [];

    renderMarkers(visibleChargers, true);

    status.textContent =
      `Prikazano ${townData.count} punjača za: ${currentTown}`;

    $("#result-count").textContent =
      `${townData.count} rezultata`;

    return;
  }

  // 3. Ako nije izabran grad niti lokacija, prikazujemo celu Srbiju.
  visibleChargers = allChargers;

  renderMarkers(visibleChargers, true);

  status.textContent =
    `Učitano ${allData.count} punjača iz Srbije`;

  $("#result-count").textContent =
    `${allData.count} ukupno`;
}

$("#search").addEventListener("submit", (event) => {
  event.preventDefault();
  searchTown($("#town").value).catch((error) => {
    status.textContent = `Greška: ${error.message}`;
    console.error(error);
  });
});

map.on("click", (event) => {
  setNearbyCenter(event.latlng, "Izabrana tačka");
});

$("#radius").addEventListener("change", () => {
  if (!nearbyCenter) return;
  setNearbyCenter(nearbyCenter, "Izabrana tačka");
});

$("#locate").addEventListener("click", () => {
  if (!navigator.geolocation) {
    status.textContent = "Pregledač ne podržava određivanje lokacije.";
    return;
  }

  status.textContent = "Određivanje trenutne lokacije…";
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const point = L.latLng(coords.latitude, coords.longitude);
      map.setView(point, 12);
      setNearbyCenter(point, "Moja lokacija");
    },
    (error) => {
      const messages = {
        1: "Nije odobren pristup lokaciji.",
        2: "Trenutna lokacija nije dostupna.",
        3: "Isteklo je vreme za određivanje lokacije.",
      };
      status.textContent = messages[error.code] ?? "Lokacija nije dostupna.";
    },
    { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
  );
});

$("#min-points").addEventListener("change", () => {
  updateMinPointsFilter().catch((error) => {
    status.textContent = `Greška: ${error.message}`;
    console.error(error);
  });
});

$("#show-serbia").addEventListener("click", () => {
  loadAllChargers().catch((error) => {
    status.textContent = `Greška: ${error.message}`;
  });
});

// Početno stanje prilikom učitavanja stranice.
$("#town").value = "";
$("#min-points").value = "0";

loadAllChargers().catch((error) => {
  status.textContent = `Greška pri učitavanju: ${error.message}`;
  console.error(error);
});