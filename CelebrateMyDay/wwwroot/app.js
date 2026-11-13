const categorySubcategories = {
  Venues: ["Mandap", "Party Hall"],
  Catering: ["Live stations", "Regional menus", "Vegetarian & Jain", "North Indian", "South Indian"],
  Decoration: ["Floral mandap", "Lighting & stage", "Traditional decor", "Minimal decor"],
  Music: ["Live band", "DJ & sound", "Dhol & baraat"],
  Photography: ["Wedding photography", "Candid photography"],
  Planning: ["Full-service planner", "Day-of coordination"]
};
const state = {
  category: "All",
  subcategory: "",
  location: "Jaipur",
  guests: "",
  maxPrice: 0,
  verifiedOnly: false,
  sort: "Guest favourites",
  visible: 8,
  listings: [],
  favorites: new Set(JSON.parse(localStorage.getItem("celebratemyday-favorites") || localStorage.getItem("mandap-favorites") || "[]")),
  account: null,
  authMode: "login",
  pendingBookingId: null
};
const grid = document.querySelector("#listingGrid");
const toast = document.querySelector("#toast");
let toastTimer;

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[character]);
}

function formatPrice(value) {
  return `₹${Number(value).toLocaleString("en-IN")}`;
}

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {})
    }
  });
  if (response.status === 204) return null;
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("json") ? await response.json() : null;
  if (!response.ok) {
    const errors = body?.errors ? Object.values(body.errors).flat().join(" ") : "";
    const error = new Error(errors || body?.detail || body?.message || `Request failed (${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 3200);
}

function getVisibleListings() {
  let rows = [...state.listings];
  if (state.sort === "Price: low to high") rows.sort((a, b) => a.price - b.price);
  else if (state.sort === "Top rated") rows.sort((a, b) => b.rating - a.rating);
  return rows;
}

async function loadListings() {
  const query = new URLSearchParams();
  if (state.category !== "All") query.set("category", state.category);
  if (state.subcategory) query.set("subcategory", state.subcategory);
  if (state.location) query.set("city", state.location);
  if (state.guests) query.set("guests", state.guests);
  if (state.maxPrice) query.set("maxPrice", state.maxPrice);
  if (state.verifiedOnly) query.set("verifiedOnly", "true");
  try {
    state.listings = await api(`/api/listings?${query.toString()}`);
    renderListings();
  } catch (error) {
    grid.innerHTML = `<p class="load-error">${escapeHtml(error.message)} Refresh the page to try again.</p>`;
    document.querySelector("#resultsCount").textContent = "Listings could not be loaded";
  }
}

function listingCard(listing) {
  const saved = state.favorites.has(listing.id);
  const photo = listing.imageUrl
    ? `<img src="${escapeHtml(listing.imageUrl)}" alt="${escapeHtml(listing.title)}" loading="lazy">`
    : `<div class="photo-placeholder" aria-hidden="true">✳</div>`;
  return `<article class="listing-card">
    <div class="card-photo" role="button" tabindex="0" data-open="${listing.id}" aria-label="View ${escapeHtml(listing.title)}">
      ${photo}<span class="listing-tag">${escapeHtml(listing.subcategory.toUpperCase())}</span>
      <button class="heart ${saved ? "saved" : ""}" data-heart="${listing.id}" aria-label="${saved ? "Remove from" : "Save to"} favourites">${saved ? "♥" : "♡"}</button>
      <button class="image-next" data-open="${listing.id}" aria-label="View listing">↗</button>
    </div>
    <div class="card-body">    <div class="card-title-row"><div><span class="card-subtitle">${escapeHtml(listing.category)} · ${escapeHtml(listing.city)}</span><h3>${escapeHtml(listing.title)}</h3></div><span class="rating">${listing.rating > 0 ? `★ ${Number(listing.rating).toFixed(2)}` : "New"}</span></div>
    <div class="card-meta">${listing.capacity ? `Up to ${Number(listing.capacity).toLocaleString("en-IN")} guests` : "Capacity confirmed by provider"} <span>·</span> ${listing.isVerified ? "✓ Verified" : "Local provider"}</div>
    <div class="card-bottom"><span><b>${formatPrice(listing.price)}</b> ${escapeHtml(listing.priceUnit)}</span><span class="review-count">${listing.reviewCount ? `(${listing.reviewCount})` : "No reviews yet"}</span></div>
      <button class="card-details" data-open="${listing.id}">See details &amp; request booking <span>→</span></button>
    </div>
  </article>`;
}

function renderListings() {
  const rows = getVisibleListings();
  grid.innerHTML = rows.slice(0, state.visible).map(listingCard).join("");
  document.querySelector("#resultsCount").textContent = `${rows.length} ${rows.length === 1 ? "service" : "services"} for your celebration`;
  const categoryName = document.querySelector(`[data-category="${CSS.escape(state.category)}"]`)?.textContent.trim().replace(/^\S+\s*/, "") || state.category;
  document.querySelector("#resultsTitle").textContent = state.category === "All"
    ? `Loved in ${state.location || "your city"}`
    : `${categoryName} in ${state.location || "your city"}`;
  document.querySelector("#emptyState").hidden = rows.length > 0;
  document.querySelector("#loadMore").hidden = rows.length <= state.visible;
  const chips = [];
  if (state.guests) chips.push({ text: `${state.guests}+ guests`, key: "guests" });
  if (state.maxPrice) chips.push({ text: `Under ${formatPrice(state.maxPrice)}`, key: "price" });
  if (state.subcategory) chips.push({ text: state.subcategory, key: "subcategory" });
  if (state.verifiedOnly) chips.push({ text: "Verified only", key: "verified" });
  document.querySelector("#activeFilters").innerHTML = chips.map(chip =>
    `<button class="filter-chip" data-clear-chip="${chip.key}">${escapeHtml(chip.text)} ×</button>`).join("");
}

function openListing(id) {
  const listing = state.listings.find(item => item.id === id);
  if (!listing) return;
  const photo = listing.imageUrl
    ? `<img class="dialog-photo" src="${escapeHtml(listing.imageUrl)}" alt="${escapeHtml(listing.title)}">`
    : "";
  document.querySelector("#dialogContent").innerHTML = `${photo}<div class="dialog-body">
    <div class="eyebrow muted">${escapeHtml(listing.category.toUpperCase())} · ${escapeHtml(listing.subcategory.toUpperCase())}</div>
    <h2>${escapeHtml(listing.title)}</h2>
    <div class="dialog-rating">${listing.rating > 0 ? `★ ${Number(listing.rating).toFixed(2)} · ${listing.reviewCount} reviews · ` : ""}${escapeHtml(listing.city)}${listing.isVerified ? " · Verified provider" : ""}</div>
    <p>${escapeHtml(listing.description)}</p>
    <div class="host-row"><span class="host-avatar">${escapeHtml(listing.providerName.slice(0, 1).toUpperCase())}</span><span>Provided by <b>${escapeHtml(listing.providerName)}</b><br><small>${listing.isVerified ? "Verified partner" : "Independent local professional"}</small></span></div>
    <div class="dialog-footer"><span><b>${formatPrice(listing.price)}</b> ${escapeHtml(listing.priceUnit)}</span><button class="search-button enquiry" data-enquire="${listing.id}">Request booking →</button></div>
  </div>`;
  document.querySelector("#listingDialog").showModal();
}

function openBooking(id) {
  if (!state.account) {
    state.pendingBookingId = id;
    openAuth("login");
    showToast("Sign in or create a client account to request a booking.");
    return;
  }
  if (state.account.role !== "Client") {
    showToast("Booking requests are available from a client account.");
    return;
  }
  const listing = state.listings.find(item => item.id === id);
  if (!listing) return;
  const form = document.querySelector("#bookingForm");
  form.elements.listingId.value = String(id);
  form.elements.eventDate.min = new Date().toISOString().slice(0, 10);
  form.elements.eventDate.value = document.querySelector("#dateInput").value || "";
  form.elements.guestCount.max = String(listing.capacity || 10000);
  document.querySelector("#bookingListingName").textContent = `${listing.title} · ${formatPrice(listing.price)} ${listing.priceUnit}. The provider will confirm availability and final terms.`;
  document.querySelector("#bookingError").textContent = "";
  document.querySelector("#bookingDialog").showModal();
}

function openAuth(mode = "login", accountType = "Client") {
  state.authMode = mode;
  document.querySelector("#authForm").reset();
  document.querySelector("#authError").textContent = "";
  document.querySelector("#accountTypeField select").value = accountType;
  updateAuthForm();
  document.querySelector("#authDialog").showModal();
}

function updateAuthForm() {
  const isRegister = state.authMode === "register";
  document.querySelectorAll(".auth-mode").forEach(button =>
    button.classList.toggle("active", button.dataset.authMode === state.authMode));
  document.querySelector("#displayNameField").hidden = !isRegister;
  document.querySelector("#displayNameField input").required = isRegister;
  document.querySelector("#accountTypeField").hidden = !isRegister;
  document.querySelector("#authTitle").textContent = isRegister ? "Join the CelebrateMyDay community" : "Welcome back";
  document.querySelector("#authIntro").textContent = isRegister
    ? "Choose a client account to plan your event, or a provider account to list your services."
    : "Sign in to manage your celebration or provider business.";
  document.querySelector("#authForm [name=password]").autocomplete = isRegister ? "new-password" : "current-password";
}

async function renderDashboard() {
  if (!state.account) return;
  document.querySelectorAll(".hero, .marketplace, .service-banner, .how-section").forEach(section => section.hidden = true);
  const dashboard = document.querySelector("#dashboard");
  dashboard.hidden = false;
  dashboard.innerHTML = `<div class="dashboard-inner"><div class="dashboard-heading"><div><div class="eyebrow muted">${state.account.role === "Provider" ? "PROVIDER WORKSPACE" : "YOUR CELEBRATION"}</div><h2>${state.account.role === "Provider" ? "Business dashboard" : `Hello, ${escapeHtml(state.account.name)}`}</h2><p>${state.account.role === "Provider" ? "Manage your listings and respond to event requests." : "Keep your booking requests and plans in one place."}</p></div><div class="dashboard-heading-actions"><button id="backToBrowse" class="outline-button">← Back to discovery</button><button id="logoutButton" class="outline-button">Sign out</button></div></div><div id="dashboardBody"><p>Loading your account...</p></div></div>`;
  document.querySelector("#backToBrowse").addEventListener("click", closeDashboard);
  document.querySelector("#logoutButton").addEventListener("click", logout);
  try {
    const [bookings, listings] = await Promise.all([
      api("/api/bookings"),
      state.account.role === "Provider" ? api("/api/provider/listings") : Promise.resolve([])
    ]);
    const body = document.querySelector("#dashboardBody");
    if (state.account.role === "Provider") {
      body.innerHTML = providerDashboard(listings, bookings);
      wireListingForm();
    } else {
      body.innerHTML = clientDashboard(bookings);
      body.querySelectorAll("[data-cancel-booking]").forEach(button => button.addEventListener("click", () => cancelBooking(Number(button.dataset.cancelBooking))));
    }
    body.querySelectorAll("[data-booking-status]").forEach(button =>
      button.addEventListener("click", () => updateBookingStatus(Number(button.dataset.bookingId), button.dataset.bookingStatus)));
    body.querySelectorAll("[data-edit-listing]").forEach(button =>
      button.addEventListener("click", () => editListing(Number(button.dataset.editListing))));
    body.querySelectorAll("[data-deactivate-listing]").forEach(button =>
      button.addEventListener("click", () => deactivateListing(Number(button.dataset.deactivateListing))));
    body.querySelectorAll("[data-activate-listing]").forEach(button =>
      button.addEventListener("click", () => activateListing(Number(button.dataset.activateListing))));
  } catch (error) {
    document.querySelector("#dashboardBody").innerHTML = `<p class="form-error">${escapeHtml(error.message)}</p>`;
  }
}

function bookingMarkup(booking, providerView) {
  const date = new Date(`${booking.eventDate}T00:00:00`).toLocaleDateString("en-IN", { dateStyle: "long" });
  const controls = providerView && booking.status === "Requested"
    ? `<div class="booking-actions"><button class="outline-button" data-booking-id="${booking.id}" data-booking-status="Accepted">Accept</button><button class="outline-button danger" data-booking-id="${booking.id}" data-booking-status="Declined">Decline</button></div>`
    : !providerView && ["Requested", "Accepted"].includes(booking.status)
      ? `<div class="booking-actions"><button class="outline-button danger" data-cancel-booking="${booking.id}">Cancel request</button></div>`
      : "";
  return `<article class="booking-card"><div class="booking-title"><div><h3>${escapeHtml(booking.listingTitle)}</h3><span>${escapeHtml(booking.category)} · ${escapeHtml(booking.city)}</span></div><span class="status-badge status-${escapeHtml(booking.status.toLowerCase())}">${escapeHtml(booking.status)}</span></div>
    <div class="booking-meta"><span><b>Event date</b>${escapeHtml(date)}</span><span><b>Guests</b>${Number(booking.guestCount).toLocaleString("en-IN")}</span><span><b>Rate</b>${formatPrice(booking.price)} ${escapeHtml(booking.priceUnit)}</span></div>
    ${providerView ? `<p class="booking-contact">Client: <b>${escapeHtml(booking.clientName)}</b> · <a href="mailto:${escapeHtml(booking.clientEmail)}">${escapeHtml(booking.clientEmail)}</a></p>` : ""}
    ${booking.message ? `<p class="booking-message">${escapeHtml(booking.message)}</p>` : ""}
    ${controls}</article>`;
}

function clientDashboard(bookings) {
  return `<div class="dashboard-section"><div class="dashboard-section-title"><div><h3>Your booking requests</h3><p>Requests are confirmed only after the provider accepts and you agree on the final terms.</p></div><button id="browseListings" class="search-button">Find services →</button></div>
    ${bookings.length ? `<div class="booking-list">${bookings.map(booking => bookingMarkup(booking, false)).join("")}</div>` : `<div class="empty-dashboard"><h3>No bookings yet</h3><p>Find a mandap, hall, caterer, or decorator to start planning.</p></div>`}</div>`;
}

function providerDashboard(listings, bookings) {
  const categoryOptions = ["Venues", "Catering", "Decoration", "Music", "Photography", "Planning"];
  return `<div class="provider-columns"><div class="dashboard-section provider-listing-section"><div class="dashboard-section-title"><div><h3>Your services</h3><p>Add or update what you offer. Prices are starting rates in Indian rupees.</p></div></div>
    <form id="listingForm" class="listing-form"><input name="id" type="hidden"><label>Business or service name<input name="title" maxlength="120" required></label><div class="form-grid"><label>Category<select name="category" id="listingCategory" required>${categoryOptions.map(item => `<option value="${item}">${item}</option>`).join("")}</select></label><label>Subcategory<select name="subcategory" id="listingSubcategory" required></select></label></div>
    <div class="form-grid"><label>City<input name="city" maxlength="100" placeholder="Jaipur, Rajasthan" required></label><label>Starting rate (₹)<input name="price" type="number" min="1" max="100000000" step="1" required></label></div>
    <div class="form-grid"><label>Rate unit<select name="priceUnit"><option value="event onwards">Per event onwards</option><option value="per guest">Per guest</option><option value="package onwards">Per package onwards</option><option value="day onwards">Per day onwards</option></select></label><label>Maximum guests<input name="capacity" type="number" min="1" max="100000" placeholder="Optional"></label></div>
    <label>Photo URL (optional)<input name="imageUrl" type="url" placeholder="https://..."></label><label>About this service<textarea name="description" rows="4" maxlength="2000" required></textarea></label>
    <p class="form-error" id="listingError" role="alert"></p><div class="form-actions"><button class="search-button" type="submit">Save service →</button><button class="outline-button" type="button" id="resetListingForm">Clear</button></div></form>
    <div class="provider-listings">${listings.length ? listings.map(listing => `<article class="provider-listing"><div><b>${escapeHtml(listing.title)}</b><span>${escapeHtml(listing.category)} · ${escapeHtml(listing.subcategory)} · ${formatPrice(listing.price)} ${escapeHtml(listing.priceUnit)} · ${listing.isActive ? "Live" : "Paused"}</span></div><div class="provider-listing-actions"><button class="outline-button" data-edit-listing="${listing.id}">Edit</button>${listing.isActive ? `<button class="outline-button danger" data-deactivate-listing="${listing.id}">Pause</button>` : `<button class="outline-button" data-activate-listing="${listing.id}">Publish</button>`}</div></article>`).join("") : `<div class="empty-dashboard"><p>Your services will appear here after you add your first listing.</p></div>`}</div>
    </div><div class="dashboard-section provider-bookings"><div class="dashboard-section-title"><div><h3>Booking requests</h3><p>Review dates and respond to prospective clients.</p></div><span class="request-count">${bookings.filter(item => item.status === "Requested").length} awaiting response</span></div>
      ${bookings.length ? `<div class="booking-list">${bookings.map(booking => bookingMarkup(booking, true)).join("")}</div>` : `<div class="empty-dashboard"><p>New booking requests will appear here.</p></div>`}</div></div>`;
}

function updateSubcategoryOptions(select, category, selected = "") {
  const values = categorySubcategories[category] || [];
  select.innerHTML = `<option value="">Choose a subcategory</option>${values.map(value =>
    `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`).join("")}`;
  if (selected && values.includes(selected)) select.value = selected;
}

function wireListingForm() {
  const form = document.querySelector("#listingForm");
  const category = form.elements.category;
  const subcategory = form.elements.subcategory;
  updateSubcategoryOptions(subcategory, category.value);
  category.addEventListener("change", () => updateSubcategoryOptions(subcategory, category.value));
  document.querySelector("#resetListingForm").addEventListener("click", resetListingForm);
  form.addEventListener("submit", saveListing);
}

function resetListingForm() {
  const form = document.querySelector("#listingForm");
  if (!form) return;
  form.reset();
  form.elements.id.value = "";
  updateSubcategoryOptions(form.elements.subcategory, form.elements.category.value);
  document.querySelector("#listingError").textContent = "";
  form.querySelector('[type="submit"]').textContent = "Save service →";
}

async function saveListing(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const error = document.querySelector("#listingError");
  error.textContent = "";
  const data = new FormData(form);
  const capacity = data.get("capacity");
  const payload = {
    title: data.get("title"),
    category: data.get("category"),
    subcategory: data.get("subcategory"),
    city: data.get("city"),
    price: Number(data.get("price")),
    priceUnit: data.get("priceUnit"),
    capacity: capacity ? Number(capacity) : null,
    imageUrl: data.get("imageUrl") || null,
    description: data.get("description")
  };
  try {
    const id = data.get("id");
    await api(id ? `/api/listings/${encodeURIComponent(id)}` : "/api/listings", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(payload)
    });
    showToast(id ? "Service listing updated." : "Service listing published.");
    await renderDashboard();
    await loadListings();
  } catch (error) {
    document.querySelector("#listingError").textContent = error.message;
  }
}

async function editListing(id) {
  try {
    const listings = await api("/api/provider/listings");
    const listing = listings.find(item => item.id === id);
    const form = document.querySelector("#listingForm");
    if (!listing || !form) return;
    form.elements.id.value = listing.id;
    form.elements.title.value = listing.title;
    form.elements.category.value = listing.category;
    updateSubcategoryOptions(form.elements.subcategory, listing.category, listing.subcategory);
    form.elements.city.value = listing.city;
    form.elements.price.value = listing.price;
    form.elements.priceUnit.value = listing.priceUnit;
    form.elements.capacity.value = listing.capacity || "";
    form.elements.imageUrl.value = listing.imageUrl || "";
    form.elements.description.value = listing.description;
    form.querySelector('[type="submit"]').textContent = "Update service →";
    form.scrollIntoView({ behavior: "smooth", block: "start" });
  } catch (error) {
    showToast(error.message);
  }
}

async function deactivateListing(id) {
  if (!window.confirm("Pause this listing? It will no longer appear in client searches.")) return;
  try {
    await api(`/api/listings/${id}`, { method: "DELETE" });
    showToast("Listing paused.");
    await renderDashboard();
    await loadListings();
  } catch (error) {
    showToast(error.message);
  }
}

async function activateListing(id) {
  try {
    await api(`/api/listings/${id}/activate`, { method: "POST" });
    showToast("Listing published.");
    await renderDashboard();
    await loadListings();
  } catch (error) {
    showToast(error.message);
  }
}

async function logout() {
  try {
    await api("/api/account/logout", { method: "POST" });
    state.account = null;
    state.pendingBookingId = null;
    document.querySelector("#profileButton .avatar").textContent = "M";
    closeDashboard();
    showToast("You have signed out.");
  } catch (error) {
    showToast(error.message);
  }
}

async function updateBookingStatus(id, status) {
  try {
    await api(`/api/bookings/${id}/status`, { method: "PUT", body: JSON.stringify({ status }) });
    showToast(`Booking request ${status.toLowerCase()}.`);
    await renderDashboard();
  } catch (error) {
    showToast(error.message);
  }
}

async function cancelBooking(id) {
  if (!window.confirm("Cancel this booking request?")) return;
  try {
    await api(`/api/bookings/${id}/cancel`, { method: "POST" });
    showToast("Booking request cancelled.");
    await renderDashboard();
  } catch (error) {
    showToast(error.message);
  }
}

function closeDashboard() {
  document.querySelector("#dashboard").hidden = true;
  document.querySelectorAll(".hero, .marketplace, .service-banner, .how-section").forEach(section => section.hidden = false);
  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelector("#searchForm").addEventListener("submit", event => {
  event.preventDefault();
  state.location = document.querySelector("#locationInput").value.trim();
  state.guests = document.querySelector("#guestInput").value;
  state.visible = 8;
  loadListings();
  document.querySelector("#discover").scrollIntoView({ behavior: "smooth" });
});
document.querySelector("#categories").addEventListener("click", event => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  document.querySelectorAll(".category").forEach(item => item.classList.toggle("active", item === button));
  state.category = button.dataset.category;
  state.subcategory = "";
  document.querySelector("#subcategoryFilter").value = "";
  updateSubcategoryOptions(document.querySelector("#subcategoryFilter"), state.category);
  state.visible = 8;
  loadListings();
});
grid.addEventListener("click", event => {
  const heart = event.target.closest("[data-heart]");
  if (heart) {
    const id = Number(heart.dataset.heart);
    state.favorites.has(id) ? state.favorites.delete(id) : state.favorites.add(id);
    localStorage.setItem("celebratemyday-favorites", JSON.stringify([...state.favorites]));
    renderListings();
    showToast(state.favorites.has(id) ? "Saved to your celebration shortlist." : "Removed from your shortlist.");
    return;
  }
  const open = event.target.closest("[data-open]");
  if (open) openListing(Number(open.dataset.open));
});
grid.addEventListener("keydown", event => {
  if ((event.key === "Enter" || event.key === " ") && event.target.matches("[data-open]")) {
    event.preventDefault();
    openListing(Number(event.target.dataset.open));
  }
});
document.querySelector("#dialogContent").addEventListener("click", event => {
  const button = event.target.closest("[data-enquire]");
  if (!button) return;
  const id = Number(button.dataset.enquire);
  document.querySelector("#listingDialog").close();
  openBooking(id);
});
document.querySelector("#filterButton").addEventListener("click", () => {
  updateSubcategoryOptions(document.querySelector("#subcategoryFilter"), state.category, state.subcategory);
  document.querySelector("#filterDialog").showModal();
});
document.querySelector("#applyFilters").addEventListener("click", () => {
  state.maxPrice = Number(document.querySelector("#priceFilter").value);
  state.subcategory = document.querySelector("#subcategoryFilter").value;
  state.verifiedOnly = document.querySelector("#typeFilter").value === "Verified only";
  state.visible = 8;
  document.querySelector("#filterDialog").close();
  loadListings();
});
document.querySelector("#clearFilters").addEventListener("click", () => {
  state.maxPrice = 0;
  state.subcategory = "";
  state.verifiedOnly = false;
  state.guests = "";
  document.querySelector("#priceFilter").value = "0";
  document.querySelector("#subcategoryFilter").value = "";
  document.querySelector("#typeFilter").value = "";
  document.querySelector("#guestInput").value = "";
  loadListings();
});
document.querySelector("#resetButton").addEventListener("click", () => {
  state.category = "All";
  state.subcategory = "";
  state.guests = "";
  state.maxPrice = 0;
  state.verifiedOnly = false;
  document.querySelector("#guestInput").value = "";
  document.querySelector("#priceFilter").value = "0";
  document.querySelector("#subcategoryFilter").value = "";
  document.querySelector("#typeFilter").value = "";
  document.querySelectorAll(".category").forEach(button => button.classList.toggle("active", button.dataset.category === "All"));
  loadListings();
});
document.querySelector("#activeFilters").addEventListener("click", event => {
  const chip = event.target.closest("[data-clear-chip]");
  if (!chip) return;
  if (chip.dataset.clearChip === "guests") {
    state.guests = "";
    document.querySelector("#guestInput").value = "";
  } else if (chip.dataset.clearChip === "price") {
    state.maxPrice = 0;
    document.querySelector("#priceFilter").value = "0";
  } else if (chip.dataset.clearChip === "subcategory") {
    state.subcategory = "";
    document.querySelector("#subcategoryFilter").value = "";
  } else {
    state.verifiedOnly = false;
    document.querySelector("#typeFilter").value = "";
  }
  loadListings();
});
document.querySelector("#loadMore").addEventListener("click", () => {
  state.visible += 4;
  renderListings();
});
document.querySelector("#sortButton").addEventListener("click", () => {
  const options = ["Guest favourites", "Top rated", "Price: low to high"];
  state.sort = options[(options.indexOf(state.sort) + 1) % options.length];
  document.querySelector("#sortButton").innerHTML = `✦ <span>${escapeHtml(state.sort)}</span>⌄`;
  renderListings();
});
document.querySelector("#hostLink").addEventListener("click", () => {
  if (state.account?.role === "Provider") renderDashboard();
  else if (state.account) showToast("A provider workspace needs a provider account. Sign out to create one.");
  else openAuth("register", "Provider");
});
document.querySelector("#profileButton").addEventListener("click", () => {
  if (state.account) renderDashboard();
  else openAuth("login");
});
document.querySelectorAll(".auth-mode").forEach(button => button.addEventListener("click", () => {
  state.authMode = button.dataset.authMode;
  updateAuthForm();
}));
document.querySelector("#authForm").addEventListener("submit", async event => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  const isRegister = state.authMode === "register";
  const payload = isRegister
    ? { displayName: data.get("displayName"), email: data.get("email"), password: data.get("password"), accountType: data.get("accountType") }
    : { email: data.get("email"), password: data.get("password") };
  try {
    state.account = await api(isRegister ? "/api/account/register" : "/api/account/login", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    document.querySelector("#authDialog").close();
    document.querySelector("#profileButton .avatar").textContent = state.account.name.slice(0, 1).toUpperCase();
    showToast(isRegister ? `Welcome to Mandap, ${state.account.name}.` : `Welcome back, ${state.account.name}.`);
    if (state.pendingBookingId !== null && state.account.role === "Client") {
      const listingId = state.pendingBookingId;
      state.pendingBookingId = null;
      openBooking(listingId);
    } else {
      state.pendingBookingId = null;
      await renderDashboard();
    }
  } catch (error) {
    document.querySelector("#authError").textContent = error.message;
  }
});
document.querySelector("#bookingForm").addEventListener("submit", async event => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  try {
    await api("/api/bookings", {
      method: "POST",
      body: JSON.stringify({
        listingId: Number(data.get("listingId")),
        eventDate: data.get("eventDate"),
        guestCount: Number(data.get("guestCount")),
        message: data.get("message")
      })
    });
    document.querySelector("#bookingDialog").close();
    showToast("Request sent. It will appear in your client dashboard.");
    await renderDashboard();
  } catch (error) {
    document.querySelector("#bookingError").textContent = error.message;
  }
});
document.querySelectorAll(".dialog-close").forEach(button => button.addEventListener("click", () => button.closest("dialog").close()));
document.addEventListener("click", event => {
  if (event.target.id === "browseListings") closeDashboard();
});
document.querySelector("#authForm [name=password]").title = "Use at least 8 characters and include an uppercase letter, a lowercase letter, and a number.";

(async function initialize() {
  await loadListings();
  try {
    const account = await api("/api/account");
    state.account = account.authenticated === false ? null : account;
    if (state.account) {
      document.querySelector("#profileButton .avatar").textContent = state.account.name.slice(0, 1).toUpperCase();
    }
  } catch (error) {
    if (error.status === 401) {
      state.account = null;
    } else {
      console.error("Could not restore the CelebrateMyDay session.", error);
      showToast("Your account status could not be loaded. Refresh the page to retry.");
    }
  }
})();
