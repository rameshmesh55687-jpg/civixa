// script.js — CIVIXA: location-driven updates for all 8 service cards
// Final, robust version: 12-hour times, .active toggling, graceful fallback, full locations included.

/* ===== Helpers: 12-hour formatting ===== */
function format12Hour(time24) {
  if (!time24) return "—";

  // Find all HH:MM occurrences (24-hour-ish). Return original string if none.
  const matches = time24.match(/(\d{1,2}:\d{2})/g);
  if (!matches) return time24;

  // Convert each HH:MM -> h:mm AM/PM
  const converted = matches.map(t => {
    const [hStr, mStr] = t.split(":");
    let h = parseInt(hStr, 10);
    const minutes = mStr;
    const ampm = h >= 12 ? "PM" : "AM";
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${minutes} ${ampm}`;
  });

  // Replace occurrences in original string (one-by-one)
  let out = time24;
  matches.forEach((orig, i) => {
    // Replace only the first occurrence to handle duplicate times safely
    out = out.replace(orig, converted[i]);
  });
  return out;
}

function formatTimeRange12Hour(rangeStr) {
  // Handles single times or ranges with en-dash or hyphen, or strings containing times
  if (!rangeStr) return "—";
  return format12Hour(rangeStr);
}

/* ===== DOM / visual helpers ===== */
const removeStatusClasses = (el) => {
  if (!el) return;
  el.classList.remove("status-success", "status-warning", "status-danger", "status-info");
};

const applyStatusClass = (el, level) => {
  removeStatusClasses(el);
  if (!level) return;
  el.classList.add(`status-${level}`);
};

// Subtle pulse on change
const pulseCard = (el) => {
  if (!el) return;
  el.style.transition = "transform 180ms ease, opacity 180ms ease";
  el.style.transform = "translateY(-6px)";
  el.style.opacity = "0.95";
  setTimeout(() => {
    if (!el) return;
    el.style.transform = "";
    el.style.opacity = "";
  }, 180);
};

/* ===== Data: full CITY_DATA for listed locations =====
   Make sure keys are lowercase and match <option value="..."> in the HTML.
   Replace messages here if you need other text / timings. */
const CITY_DATA = {
  erode: {
    power: {
      status: "Scheduled Shutdown",
      level: "warning",
      impact: "Short outage for main radial areas",
      time: "Tomorrow, 09:00–13:00",
      reason: "Transformer maintenance",
      advice: "Charge essentials and avoid heavy loads."
    },
    water: {
      status: "Temporary Interruption",
      level: "danger",
      impact: "Low/no supply in low-lying areas",
      time: "Restoration expected by evening",
      reason: "Pipeline repair",
      advice: "Store drinking water; avoid non-essential use."
    },
    traffic: {
      status: "Slow Moving Traffic",
      level: "info",
      impact: "Delays on Perundurai road",
      time: "Next 48 hours",
      reason: "Resurfacing work",
      advice: "Use alternate routes during peak."
    },
    bank: {
      status: "Operational",
      level: "success",
      impact: "All services available",
      time: "Normal hours",
      reason: "No reported issues",
      advice: "Use online banking for faster transactions."
    },
    office: {
      status: "Limited Hours",
      level: "warning",
      impact: "Some counters closed; longer waits",
      time: "Today 10:00–15:00",
      reason: "Staff training",
      advice: "Schedule non-urgent visits later in the day."
    },
    hospital: {
      status: "24x7 Emergency",
      level: "success",
      impact: "Emergency services fully available",
      time: "Ongoing",
      reason: "Normal operations",
      advice: "Non-critical OPD may face delays."
    },
    transport: {
      status: "Delayed",
      level: "warning",
      impact: "Bus arrival delays on routes 12/24",
      time: "Today, peak hours",
      reason: "Traffic congestion",
      advice: "Allow extra travel time; check live ETAs."
    },
    sanitation: {
      status: "Collection in Progress",
      level: "info",
      impact: "Partial delays in some wards",
      time: "This morning",
      reason: "Vehicle maintenance",
      advice: "Keep waste sealed until collection."
    }
  },

  pallipalayam: {
    power: { status: "Fully Operational", level: "success", impact: "No outages", time: "24×7", reason: "Stable grid", advice: "Normal use ok." },
    water: { status: "Low Pressure", level: "warning", impact: "Lower flow in higher areas", time: "Evenings", reason: "Peak demand", advice: "Avoid heavy use in evening." },
    traffic: { status: "Heavy Traffic", level: "danger", impact: "Major delays near market", time: "18:00–21:00", reason: "Market + diversion", advice: "Postpone travel." },
    bank: { status: "Closed", level: "danger", impact: "Limited services", time: "Today (holiday)", reason: "Bank holiday", advice: "Use ATM/online." },
    office: { status: "Limited Hours", level: "warning", impact: "Reduced counters", time: "09:30–13:30", reason: "System upgrade", advice: "Check online." },
    hospital: { status: "24x7 Emergency", level: "success", impact: "Emergency care active", time: "Ongoing", reason: "Operational", advice: "Call ahead for OPD." },
    transport: { status: "Diversion Active", level: "warning", impact: "Alternate routes", time: "Next 48h", reason: "Roadworks", advice: "Follow signs." },
    sanitation: { status: "Partial Cleaning", level: "info", impact: "Some areas later", time: "Today afternoon", reason: "Operational constraint", advice: "Keep bins closed." }
  },

  mamatathupalayam: {
    power: { status: "Operational", level: "success", impact: "Stable supply", time: "24×7", reason: "No faults", advice: "Normal use." },
    water: { status: "Scheduled Maintenance", level: "warning", impact: "Planned interruption", time: "Tomorrow 06:00–09:00", reason: "Valve work", advice: "Store water." },
    traffic: { status: "Normal Flow", level: "info", impact: "Traffic normal", time: "—", reason: "No works", advice: "No action needed."},
// continued from above...
    bank: { status: "Operational", level: "success", impact: "Branches open", time: "Normal hours", reason: "No issues", advice: "Use online for speed." },
    office: { status: "Open", level: "success", impact: "Full operations", time: "09:30–17:30", reason: "Working day", advice: "Walk-ins accepted." },
    hospital: { status: "OPD Limited", level: "warning", impact: "Longer OPD waits", time: "Today", reason: "High patient load", advice: "Prefer emergency for urgent care." },
    transport: { status: "Limited Service", level: "warning", impact: "Reduced frequency", time: "Today", reason: "Vehicle allocation", advice: "Check timings." },
    sanitation: { status: "Completed", level: "success", impact: "Collections done", time: "This morning", reason: "Scheduled pickup", advice: "No action needed." }
  },

  metukadai: {
    power: { status: "Temporary Shutdown", level: "danger", impact: "Market area off", time: "Today 14:00–16:00", reason: "Line fault repair", advice: "Secure perishable goods." },
    water: { status: "Operational", level: "success", impact: "Normal supply", time: "As scheduled", reason: "Sufficient storage", advice: "Normal use ok." },
    traffic: { status: "Moderate Traffic", level: "info", impact: "Slower near bus-stand", time: "Daytime", reason: "Commercial activity", advice: "Plan extra time." },
    bank: { status: "Operational", level: "success", impact: "Branches open", time: "Normal hours", reason: "No issues", advice: "Use online if possible." },
    office: { status: "Open", level: "success", impact: "Regular ops", time: "09:30–17:30", reason: "Working day", advice: "Walk-ins accepted." },
    hospital: { status: "Emergency Active", level: "success", impact: "ER functional", time: "24×7", reason: "Normal ops", advice: "Call ahead for OPD." },
    transport: { status: "Running", level: "success", impact: "Transport on schedule", time: "All day", reason: "Normal ops", advice: "No action required." },
    sanitation: { status: "Scheduled", level: "info", impact: "Regular pickup", time: "Morning", reason: "Routine", advice: "Place bins out." }
  },

  thindal: {
    power: { status: "Scheduled Shutdown", level: "warning", impact: "Outage near college road", time: "Tomorrow 10:00–12:00", reason: "Line upgrade", advice: "Avoid heavy device use." },
    water: { status: "Low Pressure", level: "warning", impact: "Lower flow in elevated areas", time: "Evenings", reason: "Tank refill delay", advice: "Conserve water in evening." },
    traffic: { status: "Slow Traffic", level: "info", impact: "Peak hour slowdowns", time: "Peak hours", reason: "School movement", advice: "Leave earlier." },
    bank: { status: "Operational", level: "success", impact: "Services available", time: "Normal hours", reason: "No issues", advice: "Prefer digital." },
    office: { status: "Open", level: "success", impact: "Regular ops", time: "09:30–17:30", reason: "Working day", advice: "Standard timings." },
    hospital: { status: "24x7 Emergency", level: "success", impact: "Full emergency coverage", time: "Ongoing", reason: "Operational", advice: "Emergency prioritized." },
    transport: { status: "Running", level: "success", impact: "Buses on schedule", time: "All day", reason: "Normal routing", advice: "Check apps for ETAs." },
    sanitation: { status: "Completed", level: "success", impact: "Collections finished", time: "Early morning", reason: "Routine", advice: "No action needed." }
  },

  soolai: {
    power: { status: "Fully Operational", level: "success", impact: "Stable supply", time: "24×7", reason: "Normal ops", advice: "No action needed." },
    water: { status: "Operational", level: "success", impact: "Normal distribution", time: "As scheduled", reason: "Sufficient storage", advice: "Normal use ok." },
    traffic: { status: "Normal Flow", level: "info", impact: "Smooth traffic", time: "—", reason: "No disruptions", advice: "No special action." },
    bank: { status: "Open", level: "success", impact: "Branches functioning", time: "Normal hours", reason: "No issues", advice: "Use online for speed." },
    office: { status: "Open", level: "success", impact: "Full working hours", time: "09:30–17:30", reason: "Regular day", advice: "In-person services available." },
    hospital: { status: "Emergency Active", level: "success", impact: "ER running normally", time: "24×7", reason: "Operational", advice: "Call ahead for appointments." },
    transport: { status: "Running", level: "success", impact: "Public transport regular", time: "All day", reason: "No disruptions", advice: "No action required." },
    sanitation: { status: "Scheduled", level: "info", impact: "Routine pickup today", time: "Morning", reason: "Planned collection", advice: "Place bins out." }
  }
};

/* ===== Card id -> service key mapping ===== */
const CARD_MAP = {
  powerCard: "power",
  waterCard: "water",
  trafficCard: "traffic",
  bankCard: "bank",
  govtCard: "office",
  hospitalCard: "hospital",
  transportCard: "transport",
  sanitationCard: "sanitation"
};

/* ===== Utility: no-data object ===== */
function noDataObject() {
  return { status: "No data", level: null, impact: "—", time: "—", reason: "", advice: "No information available." };
}

/* ===== Update a single card with data ===== */
function updateCardElement(cardId, serviceData) {
  const card = document.getElementById(cardId);
  if (!card) {
    console.warn("Missing card element for", cardId);
    return;
  }

  // Toggle active: consider card active when we have a 'level' (success/warning/info/danger)
  if (serviceData && serviceData.level) card.classList.add("active");
  else card.classList.remove("active");

  // Apply theme color classes
  applyStatusClass(card, serviceData.level);

  const safeText = (v) => (v === undefined || v === null ? "—" : v);

  // Select DOM nodes
  const statusEl = card.querySelector(".status-text");
  const impactEl = card.querySelector(".impact");
  const timeEl = card.querySelector(".time");
  const adviceEl = card.querySelector(".advice");
  const reasonEl = card.querySelector(".reason");

  // Write values (use formatted times)
  if (statusEl) statusEl.textContent = safeText(serviceData.status);
  if (impactEl) impactEl.textContent = safeText(serviceData.impact);
  if (timeEl) {
    const t = serviceData.time;
    timeEl.textContent = safeText(typeof t === "string" ? formatTimeRange12Hour(t) : t);
  }
  if (adviceEl) adviceEl.textContent = safeText(serviceData.advice);
  if (reasonEl) reasonEl.textContent = serviceData.reason ? `Reason: ${serviceData.reason}` : "—";

  pulseCard(card);
}

/* ===== Update all cards for a chosen location ===== */
function updateAllForLocation(locationKey) {
  if (!locationKey) return;
  const key = String(locationKey).toLowerCase();
  console.log("CIVIXA: updateAllForLocation ->", key);

  const city = CITY_DATA[key];

  // Clear active on all cards first
  Object.keys(CARD_MAP).forEach(cardId => {
    const el = document.getElementById(cardId);
    if (el) el.classList.remove("active");
    removeStatusClasses(el);
  });

  if (!city) {
    console.warn("CIVIXA: No data object for", key, "— showing fallback placeholders.");
  }

  // Update each card; if data missing for a service, show noDataObject()
  Object.entries(CARD_MAP).forEach(([cardId, serviceKey]) => {
    const svc = city && city[serviceKey] ? city[serviceKey] : null;
    updateCardElement(cardId, svc ? svc : noDataObject());
  });
}

/* ===== Hook dropdown & default load ===== */
document.addEventListener("DOMContentLoaded", () => {
  const select = document.getElementById("locationSelect");
  if (!select) {
    console.error("CIVIXA: #locationSelect not found in DOM.");
    return;
  }

  console.log("CIVIXA: script ready — wiring dropdown.");

  // Add change handler
  select.addEventListener("change", () => {
    console.log("CIVIXA: location selected ->", select.value);
    updateAllForLocation(select.value);
  });

  // Default load (ensure a valid default)
  if (!select.value) select.value = "erode";
  // Do initial update
  updateAllForLocation(select.value || "erode");
});