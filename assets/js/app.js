/* =====================================================================
   Sinag · rooftop solar calculator for Philippine homes
   Everything runs in the browser.
   ===================================================================== */
(function () {
  "use strict";

  var D = window.SINAG_DEFAULTS, GRID = window.SUN_GRID, CITIES = window.CITIES;
  var DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  var MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var INV_SIZES = [2, 3, 3.6, 4, 5, 6, 8, 10, 12, 15, 17, 20, 25, 30, 36, 40, 50, 60, 80, 100];
  var BATT_SIZES = [5, 10, 15, 20, 25, 30, 40];
  var KEY_IN = "sinag-inputs-v1", KEY_SET = "sinag-settings-v1", KEY_CO = "sinag-installer-v1", KEY_CUST = "sinag-customer-v1";

  /* ---------------- helpers ---------------- */
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function esc(v) { return String(v == null ? "" : v).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function icon(n, c) { return '<svg class="ic ' + (c || "") + '" aria-hidden="true"><use href="#i-' + n + '"/></svg>'; }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function num(v, d) { var n = parseFloat(String(v == null ? "" : v).replace(/[₱,\s]/g, "")); return isFinite(n) ? n : d; }
  var f0 = new Intl.NumberFormat("en-PH", { maximumFractionDigits: 0 });
  var f1 = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  var f2 = new Intl.NumberFormat("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  function peso(n) { return "₱" + f0.format(Math.round(n)); }
  function peso2(n) { return "₱" + f2.format(n); }
  function load(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function merge(base, over) { var o = clone(base); if (over) Object.keys(over).forEach(function (k) { if (o[k] && typeof o[k] === "object" && !Array.isArray(o[k])) o[k] = merge(o[k], over[k]); else if (over[k] !== undefined) o[k] = over[k]; }); return o; }

  /* ---------------- settings & inputs ---------------- */
  var S = merge({ rates: D.rates, system: D.system, prices: D.prices, gridFactor: D.gridFactor, equipment: D.equipment }, load(KEY_SET));
  var CO = load(KEY_CO) || { company: "", contact: "", phone: "", email: "", address: "", notes: "" };
  var CUST = load(KEY_CUST) || { name: "", address: "" };
  var defaultsIn = { city: 1, exact: false, lat: null, lon: null, utility: "meralco", rate: null, billMode: "peso", bill: 5000, kwh: null, day: 0.45, roof: 40, roofType: "metal", shade: 0, type: "grid", net: true, panels: null, battery: null };
  var IN = merge(defaultsIn, load(KEY_IN));
  readQuery();
  var R = null, tab = "savings";

  function readQuery() {
    var q = new URLSearchParams(location.search); if (!q.toString()) return;
    var map = { c: "city", b: "bill", k: "kwh", u: "utility", r: "rate", d: "day", a: "roof", rt: "roofType", sh: "shade", t: "type", nm: "net", p: "panels", bt: "battery", la: "lat", lo: "lon", bm: "billMode" };
    Object.keys(map).forEach(function (k) {
      if (!q.has(k)) return; var v = q.get(k), key = map[k];
      if (["bill", "kwh", "rate", "day", "roof", "shade", "panels", "battery", "lat", "lon", "city"].indexOf(key) >= 0) v = num(v, null);
      if (key === "net") v = v !== "0";
      IN[key] = v;
    });
    if (q.has("la") && q.has("lo")) IN.exact = true;
  }

  /* ---------------- sun data ---------------- */
  // Blend the four nearest NASA grid squares by distance (bilinear), so values change smoothly.
  function sunAt(lat, lon) {
    var y = (lat - GRID.lat0) / GRID.step, x = (lon - GRID.lon0) / GRID.step;
    y = Math.max(0, Math.min(GRID.rows - 1, y)); x = Math.max(0, Math.min(GRID.cols - 1, x));
    var y0 = Math.floor(y), x0 = Math.floor(x), y1 = Math.min(y0 + 1, GRID.rows - 1), x1 = Math.min(x0 + 1, GRID.cols - 1);
    var fy = y - y0, fx = x - x0, out = [];
    for (var m = 0; m < 12; m++) {
      var v = GRID.data[y0][x0][m] * (1 - fx) * (1 - fy) + GRID.data[y0][x1][m] * fx * (1 - fy) + GRID.data[y1][x0][m] * (1 - fx) * fy + GRID.data[y1][x1][m] * fx * fy;
      out.push(v / 100);
    }
    return out;
  }
  function gridFor(lat, lon) {
    if (lat < 9.0 && lon > 121.5) return "MIN";
    if (lat < 10.1 && lon > 125.2) return "MIN";
    if (lat < 9.3 && lon > 124.4) return "MIN";
    return "LV";
  }
  function place() {
    if (IN.exact && IN.lat != null && IN.lon != null) return { name: "Your location (" + f2.format(IN.lat) + ", " + f2.format(IN.lon) + ")", lat: IN.lat, lon: IN.lon, grid: gridFor(IN.lat, IN.lon) };
    var c = CITIES[IN.city] || CITIES[1]; return { name: c.name + ", " + c.prov, lat: c.lat, lon: c.lon, grid: c.grid };
  }

  /* ---------------- core model ---------------- */
  function rateNow() { return IN.utility === "meralco" ? S.rates.meralco : (IN.rate > 0 ? IN.rate : S.rates.meralco); }
  function invSize(kwp) { var need = kwp / S.system.dcAcRatio; for (var i = 0; i < INV_SIZES.length; i++) if (INV_SIZES[i] >= need - 1e-9) return INV_SIZES[i]; return Math.ceil(need); }

  function compute() {
    var P = place(), sun = sunAt(P.lat, P.lon), sys = S.system, pr = S.prices;
    var rate = rateNow();
    var use = IN.billMode === "kwh" ? Math.max(0, IN.kwh || 0) : Math.max(0, (IN.bill || 0) / rate);
    var eff = sys.efficiency / 100 * (1 - (IN.shade || 0));
    var perKwpMonth = sun.map(function (g, m) { return g * DAYS[m] * eff; });
    var perKwpYear = perKwpMonth.reduce(function (a, b) { return a + b; }, 0);
    var panelKw = sys.panelWatt / 1000;
    var maxPanels = Math.max(0, Math.floor((IN.roof || 0) / (sys.panelArea * sys.roofSpacing)));
    var hybrid = IN.type === "hybrid", net = !!IN.net;
    var dayShare = IN.day, nightDaily = use * 12 / 365 * (1 - dayShare);
    var battEff = sys.batteryEfficiency / 100, dod = sys.batteryDoD / 100;

    // recommended battery: enough usable energy for an average night, in 5 kWh steps
    var battRec = 0;
    if (hybrid) { battRec = 5; for (var b = 0; b < BATT_SIZES.length; b++) { battRec = BATT_SIZES[b]; if (BATT_SIZES[b] * dod >= nightDaily) break; } }
    var batt = hybrid ? (IN.battery > 0 ? IN.battery : battRec) : 0;

    // recommended size
    var target = use * 12 * dayShare;
    if (hybrid) target += Math.min(nightDaily, batt * dod) / battEff * 365;
    if (net) target = Math.max(target, use * 12);
    target = Math.min(target, use * 12 / (hybrid ? battEff : 1));
    var recPanels = perKwpYear > 0 ? Math.ceil(target / (perKwpYear * panelKw) - 0.15) : 0;
    recPanels = Math.max(2, recPanels);
    var roofLimited = recPanels > maxPanels;
    if (roofLimited) recPanels = Math.max(maxPanels, 0);
    var panels = IN.panels > 0 ? IN.panels : recPanels;
    var kwp = panels * panelKw;
    var inv = invSize(kwp);

    // ---- quotation ----
    var W = kwp * 1000, lines = [];
    var roofMult = IN.roofType === "concrete" ? pr.mountingConcrete : IN.roofType === "tile" ? pr.mountingTile : 1;
    var invPrice = hybrid ? pr.inverterHybridBase + pr.inverterHybridPerKw * inv : pr.inverterGridBase + pr.inverterGridPerKw * inv;
    lines.push({ k: "panel", item: "Solar panels", spec: panels + " × " + sys.panelWatt + " W " + "(" + f2.format(kwp) + " kWp)", qty: panels, unit: sys.panelWatt * pr.panelPerWatt });
    lines.push({ k: "inverter", item: hybrid ? "Hybrid inverter" : "Grid-tie inverter", spec: inv + " kW" + (inv > 10 ? " (may need 3-phase service)" : ""), qty: 1, unit: invPrice });
    if (hybrid) lines.push({ k: "battery", item: "Battery (LiFePO4)", spec: batt + " kWh", qty: 1, unit: batt * pr.batteryPerKwh });
    lines.push({ k: "mounting", item: "Mounting system", spec: { metal: "For GI sheet / metal roof", concrete: "Tilt frames for flat concrete roof", tile: "Hooks and rails for tile roof" }[IN.roofType], qty: 1, unit: W * pr.mountingPerWatt * roofMult });
    lines.push({ k: "electrical", item: "Electrical & protection", spec: "Cables, connectors, breakers, surge protection, grounding", qty: 1, unit: pr.electricalBase + pr.electricalPerWatt * W });
    lines.push({ k: "monitoring", item: "Monitoring", spec: "Wi-Fi dongle and phone app", qty: 1, unit: pr.monitoring });
    lines.push({ k: "labor", item: "Installation & engineering", spec: "Design, installation, testing and commissioning", qty: 1, unit: Math.max(pr.laborMin, pr.laborPerWatt * W) });
    lines.push({ k: "permits", item: net ? "Permits & net metering" : "Permits", spec: net ? "LGU permits, signed plans, Meralco net-metering application and meter" : "LGU electrical and building permits, signed plans", qty: 1, unit: net ? pr.permitsNetMetering : pr.permitsOnly });
    lines.forEach(function (l) { l.amount = l.qty * l.unit; });
    var sub = lines.reduce(function (a, l) { return a + l.amount; }, 0);
    var delivery = pr.deliveryBase + sub * pr.deliveryPct / 100;
    var margin = (sub + delivery) * pr.marginPct / 100;
    var beforeVat = sub + delivery + margin;
    var vat = beforeVat * pr.vatPct / 100;
    var total = beforeVat + vat;

    // ---- energy and money, year by year ----
    var years = [], cum = -total, payback = null, life = sys.life, co2 = 0, esc = S.rates.escalation / 100, deg = sys.degradation / 100;
    var gf = S.gridFactor[P.grid] || S.gridFactor.LV, month1 = null;
    for (var y = 1; y <= life; y++) {
      var d = Math.pow(1 - deg, y - 1), rY = rate * Math.pow(1 + esc, y - 1), xY = S.rates.exportCredit * Math.pow(1 + esc, y - 1);
      var Y = { y: y, gen: 0, self: 0, exp: 0, waste: 0, before: 0, after: 0, sav: 0, cost: 0 }, bank = 0, months = [];
      for (var m = 0; m < 12; m++) {
        var gen = kwp * perKwpMonth[m] * d, U = use;
        var dayUse = U * dayShare, nightUse = U - dayUse;
        var direct = Math.min(gen, dayUse), extra = gen - direct, delivered = 0;
        if (hybrid && batt > 0) { var charge = Math.min(extra, batt * dod * DAYS[m], nightUse / battEff); delivered = charge * battEff; extra -= charge; }
        var exp = net ? extra : 0, waste = net ? 0 : extra;
        var imp = Math.max(0, U - direct - delivered);
        var before = U * rY, raw = imp * rY - exp * xY - bank, after;
        if (raw < 0) { bank = -raw; after = 0; } else { bank = 0; after = raw; }
        var row = { m: m, gen: gen, use: U, self: direct + delivered, direct: direct, batt: delivered, exp: exp, waste: waste, imp: imp, before: before, after: after, sav: before - after };
        months.push(row);
        Y.gen += gen; Y.self += direct + delivered; Y.exp += exp; Y.waste += waste; Y.before += before; Y.after += after; Y.sav += before - after;
      }
      Y.cost = pr.maintenancePerYear;
      if (pr.includeInverterReplacement && y === pr.inverterLife + 1) Y.cost += invPrice;
      if (hybrid && pr.includeBatteryReplacement && y === pr.batteryLife + 1) Y.cost += batt * pr.batteryPerKwh;
      Y.net = Y.sav - Y.cost;
      var prev = cum; cum += Y.net; Y.cum = cum;
      if (payback == null && cum >= 0 && Y.net > 0) payback = (y - 1) + (-prev) / Y.net;
      Y.co2 = (Y.self + Y.exp) * gf / 1000;
      co2 += Y.co2;
      if (y === 1) month1 = months;
      years.push(Y);
    }
    var y1 = years[0];
    return {
      place: P, sun: sun, sunAvg: sun.reduce(function (a, b) { return a + b; }, 0) / 12, rate: rate, use: use, eff: eff, perKwpYear: perKwpYear,
      maxPanels: maxPanels, recPanels: recPanels, roofLimited: roofLimited, panels: panels, kwp: kwp, inv: inv, hybrid: hybrid, net: net,
      batt: batt, battRec: battRec, nightDaily: nightDaily, lines: lines, sub: sub, delivery: delivery, margin: margin, beforeVat: beforeVat, vat: vat, total: total,
      perWatt: kwp > 0 ? total / (kwp * 1000) : 0, years: years, months: month1, y1: y1, payback: payback, cum: cum, co2: co2, co2y1: y1.co2, gf: gf,
      roofUsed: panels * S.system.panelArea * S.system.roofSpacing, invPrice: invPrice
    };
  }

  /* ---------------- input UI ---------------- */
  function buildCitySelect() {
    var byProv = {};
    CITIES.forEach(function (c, i) { (byProv[c.prov] = byProv[c.prov] || []).push([c, i]); });
    $("#city").innerHTML = Object.keys(byProv).map(function (p) {
      return '<optgroup label="' + esc(p) + '">' + byProv[p].map(function (x) { return '<option value="' + x[1] + '">' + esc(x[0].name) + "</option>"; }).join("") + "</optgroup>";
    }).join("") + '<option value="exact">Exact location (coordinates)</option>';
  }
  function syncInputs() {
    $("#city").value = IN.exact ? "exact" : String(IN.city);
    $("#exact-box").hidden = !IN.exact;
    if (IN.exact) { $("#lat").value = IN.lat != null ? IN.lat : ""; $("#lon").value = IN.lon != null ? IN.lon : ""; }
    $("#utility").value = IN.utility;
    $("#rate").value = IN.utility === "meralco" ? S.rates.meralco : (IN.rate || "");
    $("#rate").readOnly = IN.utility === "meralco";
    $("#rate-field").classList.toggle("locked", IN.utility === "meralco");
    $$("[data-bill]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-bill") === IN.billMode)); });
    $("#bill-label").textContent = IN.billMode === "kwh" ? "Average monthly use (kWh)" : "Average monthly bill (₱)";
    $("#bill").value = IN.billMode === "kwh" ? (IN.kwh || "") : (IN.bill || "");
    $$("[data-day]").forEach(function (b) { b.setAttribute("aria-pressed", String(Math.abs(num(b.getAttribute("data-day")) - IN.day) < 0.001)); });
    $("#roof").value = IN.roof || "";
    $$("[data-roof]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-roof") === IN.roofType)); });
    $$("[data-shade]").forEach(function (b) { b.setAttribute("aria-pressed", String(Math.abs(num(b.getAttribute("data-shade")) - IN.shade) < 0.001)); });
    $$("[data-type]").forEach(function (b) { b.setAttribute("aria-pressed", String(b.getAttribute("data-type") === IN.type)); });
    $("#netmeter").checked = !!IN.net;
    $("#batt-box").hidden = IN.type !== "hybrid";
  }
  function renderInputHints() {
    var r = R;
    $("#sun-hint").innerHTML = icon("sun") + "<span>About <b>" + f1.format(r.sunAvg) + " hours</b> of full sun per day on average (NASA, 2001–2025). One kWp of panels here makes about <b>" + f0.format(r.perKwpYear) + " kWh</b> a year.</span>";
    $("#rate-hint").textContent = IN.utility === "meralco" ? "Meralco's rate for a typical home in December 2026. Rates change every month; check your latest bill." : "Use the total of your bill divided by the kWh used.";
    $("#use-hint").textContent = IN.billMode === "kwh" ? "About " + peso(r.use * r.rate) + " a month at " + peso2(r.rate) + " per kWh." : "About " + f0.format(r.use) + " kWh a month at " + peso2(r.rate) + " per kWh.";
    $("#roof-hint").textContent = "Fits up to " + r.maxPanels + " panels (" + f1.format(r.maxPanels * S.system.panelWatt / 1000) + " kWp). Each " + S.system.panelWatt + " W panel needs about " + f1.format(S.system.panelArea * S.system.roofSpacing) + " m² with spacing.";
    $("#p-count").textContent = r.panels;
    $("#p-kwp").textContent = f2.format(r.kwp) + " kWp";
    var manual = IN.panels > 0 && IN.panels !== r.recPanels;
    $("#auto-tag").textContent = manual ? "Custom" : "Recommended";
    $("#auto-tag").classList.toggle("custom", manual);
    $("#p-reset").hidden = !manual;
    if (IN.type === "hybrid") {
      $("#battery").innerHTML = BATT_SIZES.map(function (b) { return '<option value="' + b + '">' + b + " kWh" + (b === r.battRec ? " (recommended)" : "") + "</option>"; }).join("");
      $("#battery").value = String(r.batt);
      $("#batt-hint").textContent = "You use about " + f1.format(r.nightDaily) + " kWh each night. A " + r.batt + " kWh battery gives about " + f1.format(r.batt * S.system.batteryDoD / 100) + " kWh you can use.";
    }
  }

  /* ---------------- results UI ---------------- */
  function renderSummary() {
    var r = R, y1 = r.y1, avgBefore = y1.before / 12, avgAfter = y1.after / 12, avgSav = y1.sav / 12;
    var warn = [];
    if (r.use <= 0) warn.push("Enter your monthly bill to see results.");
    if (r.maxPanels < 2) warn.push("Your roof area is too small for 2 panels. Check the area.");
    else if (r.roofLimited) warn.push("Your roof fits only " + r.maxPanels + " panels, so the system is smaller than what would cover your bill.");
    if (IN.panels > r.maxPanels && r.maxPanels > 0) warn.push("This many panels needs about " + f0.format(r.roofUsed) + " m² of roof, more than the " + f0.format(IN.roof) + " m² you entered.");
    if (r.kwp > 100) warn.push("Systems above 100 kW are commercial projects and need a different process.");
    var pb = r.payback == null ? "Over " + S.system.life + " yrs" : f1.format(r.payback) + " years";
    $("#summary").innerHTML =
      (warn.length ? '<div class="warn">' + icon("info") + "<div>" + warn.map(esc).map(function (w) { return "<p>" + w + "</p>"; }).join("") + "</div></div>" : "") +
      '<div class="hero card">' +
      '<div class="hero-main"><p class="k">Your bill could go from</p><p class="bill"><s>' + peso(avgBefore) + '</s><span class="arrow">→</span><b>' + peso(avgAfter) + '</b><small>a month</small></p><p class="sub">You save about <b>' + peso(avgSav) + "</b> a month in the first year (" + peso(y1.sav) + " a year).</p></div>" +
      '<div class="hero-pay"><p class="k">Pays for itself in</p><p class="big">' + pb + "</p></div></div>" +
      '<div class="cards">' +
      card("panel", "System size", f2.format(r.kwp) + " kWp", r.panels + " panels · " + r.inv + " kW inverter" + (r.hybrid ? " · " + r.batt + " kWh battery" : "")) +
      card("peso", "Estimated price", peso(r.total), (r.hybrid ? "Includes " + r.batt + " kWh battery" : "₱" + f1.format(r.perWatt) + " per watt") + ", VAT included. See quote", "quote") +
      card("bolt", "Solar power a year", f0.format(r.y1.gen) + " kWh", "Covers " + f0.format(Math.min(100, r.use > 0 ? r.y1.self / (r.use * 12) * 100 : 0)) + "% of your use directly" + (r.net && r.y1.exp > 1 ? " + " + f0.format(r.y1.exp) + " kWh credited" : "")) +
      card("leaf", "CO2 avoided", f1.format(r.co2y1) + " t/yr", f0.format(r.co2) + " t over " + S.system.life + " years") +
      "</div>";
    $("#mb-sav").textContent = peso(avgSav) + "/mo"; $("#mb-pb").textContent = r.payback == null ? "25+ yrs" : f1.format(r.payback) + " yrs";
  }
  function card(ic, k, v, s, go) {
    return '<div class="sc card' + (go ? " link" : "") + '"' + (go ? ' data-go="' + go + '" role="button" tabindex="0"' : "") + ">" + icon(ic, "sc-ic") + '<p class="k">' + k + '</p><p class="v">' + v + '</p><p class="s">' + s + "</p></div>";
  }

  function renderSavings() {
    var r = R, ys = r.years, net25 = r.cum;
    var W = 640, H = 230, pl = 54, pr = 14, pt = 14, pb = 30;
    var vals = [-r.total].concat(ys.map(function (y) { return y.cum; }));
    var mn = Math.min.apply(null, vals), mx = Math.max.apply(null, vals);
    var nice = function (v) { var p = Math.pow(10, Math.floor(Math.log10(Math.abs(v) || 1))), st = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10]; for (var i = 0; i < st.length; i++) if (st[i] * p >= v) return st[i] * p; return 10 * p; };
    mx = nice(Math.max(mx, 1)); mn = -nice(-Math.min(mn, -1));
    var X = function (i) { return pl + (W - pl - pr) * i / ys.length; }, Y = function (v) { return pt + (H - pt - pb) * (mx - v) / (mx - mn); };
    var path = vals.map(function (v, i) { return (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1); }).join(" ");
    var area = path + " L" + X(ys.length).toFixed(1) + " " + Y(0).toFixed(1) + " L" + X(0).toFixed(1) + " " + Y(0).toFixed(1) + "Z";
    var ticks = [mn, 0, mx / 2, mx].filter(function (v, i, a) { return i === 0 || Math.abs(Y(v) - Y(a[i - 1])) > 14; }).map(function (v) { return '<g><line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="' + (v === 0 ? "zero" : "gl") + '"/><text x="' + (pl - 8) + '" y="' + (Y(v) + 4) + '" class="tk" text-anchor="end">' + (Math.abs(v) >= 1e6 ? "₱" + f1.format(v / 1e6) + "M" : "₱" + f0.format(v / 1000) + "k") + "</text></g>"; }).join("");
    var xt = [0, 5, 10, 15, 20, 25].filter(function (i) { return i <= ys.length; }).map(function (i) { return '<text x="' + X(i) + '" y="' + (H - 8) + '" class="tk" text-anchor="middle">' + (i === 0 ? "Today" : "Yr " + i) + "</text>"; }).join("");
    var pbMark = r.payback != null ? '<g><line x1="' + X(r.payback) + '" x2="' + X(r.payback) + '" y1="' + pt + '" y2="' + (H - pb) + '" class="pbl"/><circle cx="' + X(r.payback) + '" cy="' + Y(0) + '" r="5" class="pbd"/><text x="' + (X(r.payback) + 8) + '" y="' + (pt + 12) + '" class="pbt">Paid back · ' + f1.format(r.payback) + " yrs</text></g>" : "";
    var svg = '<svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Money saved over time">' + ticks + '<path d="' + area + '" class="ar"/><path d="' + path + '" class="ln"/>' + pbMark + xt + "</svg>";
    var rows = ys.filter(function (y) { return y.y <= 5 || y.y % 5 === 0 || (y.cost > S.prices.maintenancePerYear); }).map(function (y) {
      return "<tr><td>Year " + y.y + '</td><td class="num">' + f0.format(y.gen) + '</td><td class="num">' + peso(y.sav) + '</td><td class="num">' + peso(y.cost) + (y.cost > S.prices.maintenancePerYear ? ' <span class="pill">' + (y.y === S.prices.inverterLife + 1 ? "new inverter" : "new battery") + "</span>" : "") + '</td><td class="num ' + (y.cum >= 0 ? "pos" : "neg") + '">' + peso(y.cum) + "</td></tr>";
    }).join("");
    $("#panel-savings").innerHTML =
      '<div class="stats3"><div><p class="k">Total saved over ' + S.system.life + ' years</p><p class="v">' + peso(ys.reduce(function (a, y) { return a + y.sav; }, 0)) + '</p></div><div><p class="k">Profit after paying for the system</p><p class="v ' + (net25 >= 0 ? "pos" : "neg") + '">' + peso(net25) + '</p></div><div><p class="k">Return on the money you spend</p><p class="v">' + f0.format(r.total > 0 ? net25 / r.total * 100 : 0) + "%</p></div></div>" +
      '<div class="card chart-card"><p class="chart-t">Money in your pocket over time</p><p class="muted small">Starts below zero (the price of the system), then climbs as you save on your bill. Includes cleaning each year' + (S.prices.includeInverterReplacement ? " and a new inverter in year " + (S.prices.inverterLife + 1) : "") + '.</p>' + svg + "</div>" +
      '<div class="table-wrap card"><table class="tbl"><thead><tr><th>Year</th><th class="num">Solar kWh</th><th class="num">Saved</th><th class="num">Costs</th><th class="num">Running total</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      '<p class="muted small">Assumes electricity prices go up ' + S.rates.escalation + "% a year and panels lose " + S.system.degradation + "% of output a year. Change these in Prices &amp; settings.</p>";
  }

  function renderMonthly() {
    var r = R, ms = r.months, W = 640, H = 220, pl = 44, pr = 10, pt = 12, pb = 28;
    var mx = Math.max.apply(null, ms.map(function (m) { return Math.max(m.gen, m.use); })) * 1.1 || 1;
    var bw = (W - pl - pr) / 12, Y = function (v) { return pt + (H - pt - pb) * (1 - v / mx); };
    var bars = ms.map(function (m, i) {
      var x = pl + i * bw;
      return '<rect x="' + (x + bw * 0.18) + '" y="' + Y(m.gen) + '" width="' + (bw * 0.64) + '" height="' + (H - pb - Y(m.gen)) + '" rx="3" class="bg"/>' +
        '<line x1="' + (x + bw * 0.08) + '" x2="' + (x + bw * 0.92) + '" y1="' + Y(m.use) + '" y2="' + Y(m.use) + '" class="use"/>' +
        '<text x="' + (x + bw / 2) + '" y="' + (H - 9) + '" text-anchor="middle" class="tk">' + MONTHS[i] + "</text>";
    }).join("");
    var gl = [0, 0.5, 1].map(function (f) { var v = mx * f; return '<line x1="' + pl + '" x2="' + (W - pr) + '" y1="' + Y(v) + '" y2="' + Y(v) + '" class="gl"/><text x="' + (pl - 6) + '" y="' + (Y(v) + 4) + '" text-anchor="end" class="tk">' + f0.format(v) + "</text>"; }).join("");
    var rows = ms.map(function (m) {
      return "<tr><td>" + MONTHS[m.m] + '</td><td class="num">' + f2.format(r.sun[m.m]) + '</td><td class="num">' + f0.format(m.gen) + '</td><td class="num">' + f0.format(m.self) + '</td><td class="num">' + f0.format(r.net ? m.exp : m.waste) + '</td><td class="num">' + peso(m.before) + '</td><td class="num strong">' + peso(m.after) + "</td></tr>";
    }).join("");
    $("#panel-monthly").innerHTML =
      '<div class="card chart-card"><p class="chart-t">Solar power vs. what you use (kWh)</p><div class="legend"><span><i class="lg-g"></i>Solar power made</span><span><i class="lg-u"></i>Your use</span></div><svg class="chart" viewBox="0 0 ' + W + " " + H + '" role="img" aria-label="Monthly solar power and use">' + gl + bars + "</svg><p class=\"muted small\">Summer months (March to May) make the most power. The rainy season makes less.</p></div>" +
      '<div class="table-wrap card"><table class="tbl"><thead><tr><th>Month</th><th class="num">Sun hrs/day</th><th class="num">Solar kWh</th><th class="num">Used by you</th><th class="num">' + (r.net ? "Sent to grid" : "Unused") + '</th><th class="num">Bill before</th><th class="num">Bill after</th></tr></thead><tbody>' + rows + "</tbody></table></div>" +
      (r.net ? '<p class="muted small">Power sent to the grid is credited at ' + peso2(S.rates.exportCredit) + " per kWh under net metering. Extra credit carries over to the next month.</p>" : '<p class="muted small">Without net metering, solar power you don\'t use at that moment is not paid for. ' + (r.y1.waste > 1 ? "About " + f0.format(r.y1.waste) + " kWh a year goes unused. Turn on net metering or add a battery to use it." : "") + "</p>");
  }

  function quoteNo() { var d = new Date(); return "SQ-" + d.getFullYear() + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + String(R.panels).padStart(2, "0") + (R.hybrid ? "B" : "G"); }
  function equipList() {
    var e = S.equipment, list = [["Solar panels", e.panel], [R.hybrid ? "Hybrid inverter" : "Inverter", R.hybrid ? e.inverterHybrid : e.inverterGrid]];
    if (R.hybrid) list.push(["Battery", e.battery]);
    list.push(["Mounting", e.mounting], ["Electrical", e.electrical]);
    return list;
  }
  function quoteTable(printing) {
    var r = R;
    var rows = r.lines.map(function (l, i) { return '<tr><td class="n">' + (i + 1) + "</td><td><b>" + esc(l.item) + '</b><span class="spec">' + esc(l.spec) + '</span></td><td class="num">' + l.qty + '</td><td class="num">' + peso(l.unit) + '</td><td class="num">' + peso(l.amount) + "</td></tr>"; }).join("");
    return '<table class="tbl qt"><thead><tr><th>#</th><th>Item</th><th class="num">Qty</th><th class="num">Unit price</th><th class="num">Amount</th></tr></thead><tbody>' + rows +
      '</tbody><tfoot><tr><td></td><td colspan="3">Subtotal</td><td class="num">' + peso(r.sub) + '</td></tr><tr><td></td><td colspan="3">Delivery, scaffolding &amp; small items</td><td class="num">' + peso(r.delivery) + '</td></tr><tr><td></td><td colspan="3">Overhead, warranty support &amp; margin (' + S.prices.marginPct + '%)</td><td class="num">' + peso(r.margin) + '</td></tr><tr><td></td><td colspan="3">VAT (' + S.prices.vatPct + '%)</td><td class="num">' + peso(r.vat) + '</td></tr><tr class="grand"><td></td><td colspan="3">Total price</td><td class="num">' + peso(r.total) + "</td></tr></tfoot></table>";
  }
  function renderQuote() {
    var r = R;
    $("#panel-quote").innerHTML =
      '<div class="q-head card"><div><p class="k">Estimated quotation</p><p class="q-total">' + peso(r.total) + '</p><p class="muted small">' + f2.format(r.kwp) + " kWp " + (r.hybrid ? "solar + " + r.batt + " kWh battery" : "solar") + (r.hybrid ? "" : " · ₱" + f1.format(r.perWatt) + " per watt") + ' · VAT included</p></div><div class="q-actions"><button type="button" class="btn btn-primary" id="print-btn">' + icon("printer") + 'Print or save as PDF</button><button type="button" class="btn btn-ghost" id="link-btn">' + icon("link") + "Copy link</button></div></div>" +
      '<div class="cust card"><p class="mini-label">Prepared for (optional, shows on the printed quote)</p><div class="two"><label class="field">Customer name<input id="c-name" value="' + esc(CUST.name) + '" /></label><label class="field">Address<input id="c-addr" value="' + esc(CUST.address) + '" /></label></div>' +
      (CO.company ? '<p class="muted small">Prepared by: <b>' + esc(CO.company) + "</b>. Change this in Prices &amp; settings.</p>" : '<p class="muted small">Installer? Add your company name and contact details in <button type="button" class="link-btn inline" data-open-prices>Prices &amp; settings</button>.</p>') + "</div>" +
      '<div class="table-wrap card">' + quoteTable(false) + "</div>" +
      '<section class="equip card"><h3>Recommended equipment (good-quality brands)</h3><ul>' + equipList().map(function (e) { return "<li><b>" + esc(e[0]) + "</b><span>" + esc(e[1]) + "</span></li>"; }).join("") + "</ul></section>" +
      '<p class="note">' + icon("info") + "<span>This is an estimate based on typical Philippine market prices in December 2026. Brands, roof work and wiring can change the final price. Ask a licensed installer to inspect the site before you sign anything.</span></p>";
  }

  function renderMethod() {
    var r = R, P = r.place;
    var items = [
      ["Sunlight", "NASA POWER, average sunlight for each month from 2001 to 2025 at " + esc(P.name) + " (blended from the 4 nearest NASA grid squares): " + f2.format(r.sunAvg) + " kWh/m² per day.", "https://power.larc.nasa.gov/"],
      ["Solar power", "Panels (kWp) × sunlight × days × " + S.system.efficiency + "% system efficiency" + (IN.shade ? " × " + (100 - IN.shade * 100) + "% for shade" : "") + ". The efficiency covers heat, wiring, dust and inverter losses. This gives " + f0.format(r.perKwpYear) + " kWh per kWp a year here.", null],
      ["Your use", (IN.billMode === "kwh" ? f0.format(r.use) + " kWh a month as entered" : "Your bill ÷ the rate = " + f0.format(r.use) + " kWh a month") + ". " + f0.format(IN.day * 100) + "% is used in the daytime.", null],
      ["Electricity rate", IN.utility === "meralco" ? "Meralco overall rate for a typical household, December 2026: " + peso2(S.rates.meralco) + " per kWh." : "Your rate: " + peso2(r.rate) + " per kWh.", "https://mb.com.ph/2026/12/11/meralco-power-rate-rises-to-155903kwh-in-december-despite-refund"],
      ["Net metering credit", "Power you send to the grid is credited at Meralco's blended generation cost, not the full rate. Default " + peso2(S.rates.exportCredit) + " per kWh (Meralco's generation charge in January 2026). It changes every month.", null],
      ["Savings", "Solar you use yourself saves the full rate. Power sent to the grid earns the net-metering credit. Without net metering, extra power is not paid for.", null],
      ["Battery", "Stores extra daytime power for the night. Usable part: " + S.system.batteryDoD + "%. Energy you get back: " + S.system.batteryEfficiency + "%.", null],
      ["CO2 avoided", "Solar kWh × " + r.gf + " kg CO2 per kWh, the DOE National Grid Emission Factor (2019–2021, combined margin for solar projects) for the " + (P.grid === "MIN" ? "Mindanao" : "Luzon–Visayas") + " grid.", "https://legacy.doe.gov.ph/sites/default/files/pdf/pep/PEP%202023-2050%20Vol.%20III_0.pdf"],
      ["Prices", "Market estimates for good-quality equipment, December 2026, tuned so a typical system lands near ₱60 per watt, the installed price Ember used for Philippine rooftop solar in May 2026. Installers can enter their own prices.", "https://ember-energy.org/latest-insights/how-the-philippines-rooftop-solar-surge-can-flip-the-energy-emergency-script/"],
      ["Over the years", "Electricity prices up " + S.rates.escalation + "% a year. Panels lose " + S.system.degradation + "% a year. Cleaning costs " + peso(S.prices.maintenancePerYear) + " a year." + (S.prices.includeInverterReplacement ? " New inverter in year " + (S.prices.inverterLife + 1) + "." : ""), null]
    ];
    $("#panel-method").innerHTML = '<ul class="method">' + items.map(function (it) { return "<li><b>" + it[0] + "</b><span>" + it[1] + (it[2] ? ' <a href="' + it[2] + '" target="_blank" rel="noopener">Source</a>' : "") + "</span></li>"; }).join("") + '</ul><p class="muted small">Want different numbers? Open <button type="button" class="link-btn inline" data-open-prices>Prices &amp; settings</button>.</p>';
  }

  function renderAll() {
    R = compute();
    renderInputHints(); renderSummary(); renderSavings(); renderQuote(); renderMonthly(); renderMethod();
    $$(".tab").forEach(function (t) { var on = t.getAttribute("data-tab") === tab; t.classList.toggle("on", on); t.setAttribute("aria-selected", String(on)); });
    $$(".panel").forEach(function (p) { p.hidden = p.id !== "panel-" + tab; });
    save(KEY_IN, IN);
  }

  /* ---------------- printing ---------------- */
  function printQuote() {
    var r = R, d = new Date(), valid = new Date(d.getTime() + 15 * 864e5);
    var fd = function (x) { return x.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" }); };
    $("#print-quote").innerHTML =
      '<div class="pq"><header><div><p class="pq-brand">' + esc(CO.company || "Solar Quotation Estimate") + "</p>" + (CO.company ? '<p class="pq-co">' + [CO.address, CO.phone, CO.email, CO.contact].filter(Boolean).map(esc).join(" · ") + "</p>" : '<p class="pq-co">Made with Sinag · cjmanlapat.github.io/sinag-solar</p>') + '</div><div class="pq-meta"><p><b>Quote no.</b> ' + quoteNo() + "</p><p><b>Date</b> " + fd(d) + "</p><p><b>Valid until</b> " + fd(valid) + "</p></div></header>" +
      '<section class="pq-to"><p><b>Prepared for:</b> ' + esc(CUST.name || "________________") + "</p><p><b>Address:</b> " + esc(CUST.address || r.place.name) + "</p></section>" +
      "<h2>System</h2><table class=\"pq-kv\"><tr><th>Size</th><td>" + f2.format(r.kwp) + " kWp (" + r.panels + " × " + S.system.panelWatt + " W panels)</td><th>Inverter</th><td>" + r.inv + " kW " + (r.hybrid ? "hybrid" : "grid-tie") + "</td></tr><tr><th>Battery</th><td>" + (r.hybrid ? r.batt + " kWh LiFePO4" : "None") + "</td><th>Net metering</th><td>" + (r.net ? "Yes" : "No") + "</td></tr><tr><th>Roof</th><td>" + { metal: "GI sheet / metal", concrete: "Flat concrete", tile: "Tile" }[IN.roofType] + ", about " + f0.format(r.roofUsed) + " m² used</td><th>Location</th><td>" + esc(r.place.name) + "</td></tr></table>" +
      "<h2>Price</h2>" + quoteTable(true) +
      "<h2>Equipment</h2><ul>" + equipList().map(function (e) { return "<li><b>" + esc(e[0]) + ":</b> " + esc(e[1]) + "</li>"; }).join("") + "</ul>" +
      '<h2>Expected results</h2><table class="pq-kv"><tr><th>Solar power, year 1</th><td>' + f0.format(r.y1.gen) + " kWh</td><th>Bill per month</th><td>" + peso(r.y1.before / 12) + " → " + peso(r.y1.after / 12) + "</td></tr><tr><th>Savings, year 1</th><td>" + peso(r.y1.sav) + "</td><th>Payback</th><td>" + (r.payback == null ? "Over " + S.system.life + " years" : f1.format(r.payback) + " years") + "</td></tr><tr><th>Savings over " + S.system.life + " years</th><td>" + peso(r.years.reduce(function (a, y) { return a + y.sav; }, 0)) + "</td><th>CO2 avoided</th><td>" + f1.format(r.co2y1) + " t a year · " + f0.format(r.co2) + " t total</td></tr></table>" +
      (CO.notes ? "<h2>Notes</h2><p>" + esc(CO.notes).replace(/\n/g, "<br>") + "</p>" : "") +
      '<footer><p>Estimate based on: NASA POWER sunlight (2001–2025), ' + (IN.utility === "meralco" ? "Meralco rate " + peso2(r.rate) + "/kWh (Dec 2026)" : "rate " + peso2(r.rate) + "/kWh") + ", " + S.system.efficiency + "% system efficiency, " + S.rates.escalation + "% yearly rate increase, DOE grid factor " + r.gf + " kg CO2/kWh. Final price is confirmed after a site inspection. Prices include " + S.prices.vatPct + "% VAT.</p></footer></div>";
    setTimeout(function () { window.print(); }, 50);
  }

  /* ---------------- prices & settings dialog ---------------- */
  var FIELDS = [
    ["Company details (for printed quotes)", [["co.company", "Company name", "text"], ["co.contact", "Contact person", "text"], ["co.phone", "Phone", "text"], ["co.email", "Email", "text"], ["co.address", "Address", "text"], ["co.notes", "Notes on the quote (payment terms, warranty)", "textarea"]]],
    ["Electricity", [["rates.meralco", "Meralco rate (₱/kWh)"], ["rates.exportCredit", "Net-metering credit (₱/kWh)"], ["rates.escalation", "Yearly price increase (%)"]]],
    ["Equipment prices (₱, before margin and VAT)", [["prices.panelPerWatt", "Panels, per watt"], ["prices.inverterGridBase", "Grid-tie inverter, base"], ["prices.inverterGridPerKw", "Grid-tie inverter, per kW"], ["prices.inverterHybridBase", "Hybrid inverter, base"], ["prices.inverterHybridPerKw", "Hybrid inverter, per kW"], ["prices.batteryPerKwh", "Battery, per kWh"], ["prices.mountingPerWatt", "Mounting, per watt (metal roof)"], ["prices.mountingConcrete", "Mounting × for concrete roof"], ["prices.mountingTile", "Mounting × for tile roof"], ["prices.electricalBase", "Electrical, base"], ["prices.electricalPerWatt", "Electrical, per watt"], ["prices.monitoring", "Monitoring"]]],
    ["Labor, permits and margin", [["prices.laborPerWatt", "Installation, per watt"], ["prices.laborMin", "Installation, minimum"], ["prices.permitsNetMetering", "Permits + net metering"], ["prices.permitsOnly", "Permits only"], ["prices.deliveryBase", "Delivery & small items, base"], ["prices.deliveryPct", "Delivery & small items, % of subtotal"], ["prices.marginPct", "Overhead & margin (%)"], ["prices.vatPct", "VAT (%)"]]],
    ["Panels and system", [["system.panelWatt", "Panel size (W)"], ["system.panelArea", "Panel area (m²)"], ["system.efficiency", "System efficiency (%)"], ["system.degradation", "Panel output loss per year (%)"], ["system.dcAcRatio", "Panel-to-inverter ratio"], ["system.life", "Years to forecast"]]],
    ["Running costs", [["prices.maintenancePerYear", "Cleaning & check-up per year"], ["prices.inverterLife", "Replace inverter after (years)"], ["prices.includeInverterReplacement", "Include new inverter", "check"], ["prices.batteryLife", "Replace battery after (years)"], ["prices.includeBatteryReplacement", "Include new battery", "check"]]]
  ];
  function getPath(path) { var p = path.split("."), o = p[0] === "co" ? CO : S[p[0]]; return o[p[1]]; }
  function openPrices() {
    $("#prices-body").innerHTML = FIELDS.map(function (g) {
      return '<section class="pg"><h3>' + g[0] + '</h3><div class="pg-grid">' + g[1].map(function (f) {
        var v = getPath(f[0]), t = f[2] || "number";
        if (t === "check") return '<label class="toggle sm"><input type="checkbox" data-path="' + f[0] + '"' + (v ? " checked" : "") + '/><span class="tg"></span><span>' + f[1] + "</span></label>";
        if (t === "textarea") return '<label class="field span2">' + f[1] + '<textarea data-path="' + f[0] + '" rows="2">' + esc(v) + "</textarea></label>";
        return '<label class="field">' + f[1] + '<input data-path="' + f[0] + '" ' + (t === "number" ? 'inputmode="decimal"' : "") + ' value="' + esc(v) + '"/></label>';
      }).join("") + "</div></section>";
    }).join("") + '<p class="muted small">Defaults updated ' + D.updated + ". Sources are listed under “How we computed”.</p>";
    $("#prices-dlg").showModal();
  }
  function savePrices(e) {
    e.preventDefault();
    var bad = [];
    $$("#prices-body [data-path]").forEach(function (el) {
      var p = el.getAttribute("data-path").split("."), tgt = p[0] === "co" ? CO : S[p[0]];
      if (el.type === "checkbox") tgt[p[1]] = el.checked;
      else if (p[0] === "co") tgt[p[1]] = el.value.trim();
      else { var n = num(el.value, NaN); if (!isFinite(n) || n < 0) bad.push(el.closest("label").firstChild.textContent); else tgt[p[1]] = n; }
    });
    if (bad.length) { toast("Check these values: " + bad.slice(0, 3).join(", ")); return; }
    var diff = {}; ["rates", "system", "prices"].forEach(function (k) { diff[k] = S[k]; });
    save(KEY_SET, diff); save(KEY_CO, CO);
    $("#prices-dlg").close(); IN.panels = IN.panels; renderAll(); toast("Saved. Results updated.");
  }

  /* ---------------- share link ---------------- */
  function shareLink() {
    var q = new URLSearchParams();
    if (IN.exact) { q.set("la", IN.lat); q.set("lo", IN.lon); } else q.set("c", IN.city);
    q.set("bm", IN.billMode); if (IN.billMode === "kwh") q.set("k", IN.kwh); else q.set("b", IN.bill);
    q.set("u", IN.utility); if (IN.utility === "other") q.set("r", IN.rate);
    q.set("d", IN.day); q.set("a", IN.roof); q.set("rt", IN.roofType); q.set("sh", IN.shade); q.set("t", IN.type); q.set("nm", IN.net ? 1 : 0);
    if (IN.panels > 0) q.set("p", IN.panels); if (IN.type === "hybrid" && IN.battery) q.set("bt", IN.battery);
    var url = location.origin + location.pathname + "?" + q.toString();
    var done = function () { toast("Link copied. Anyone who opens it sees this same estimate."); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () { prompt("Copy this link:", url); });
    else prompt("Copy this link:", url);
  }

  /* ---------------- toast ---------------- */
  var tt; function toast(m) { var t = $("#toast"); t.textContent = m; t.classList.add("show"); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove("show"); }, 3000); }

  /* ---------------- events ---------------- */
  function resetSize() { IN.panels = null; }
  function bind() {
    var form = $("#inputs");
    $("#city").addEventListener("change", function () {
      var v = this.value;
      if (v === "exact") { IN.exact = true; var c = CITIES[IN.city]; if (IN.lat == null) { IN.lat = c.lat; IN.lon = c.lon; } }
      else { IN.exact = false; IN.city = +v; }
      resetSize(); syncInputs(); renderAll();
    });
    ["lat", "lon"].forEach(function (id) {
      $("#" + id).addEventListener("input", function () {
        var v = num(this.value, null);
        var ok = id === "lat" ? v >= 4 && v <= 22 : v >= 116 && v <= 128;
        this.classList.toggle("bad", !ok);
        if (ok) { IN[id] = v; resetSize(); renderAll(); }
      });
    });
    $("#exact-btn").addEventListener("click", function () { IN.exact = true; var c = CITIES[IN.city] || CITIES[1]; if (IN.lat == null) { IN.lat = c.lat; IN.lon = c.lon; } syncInputs(); renderAll(); $("#lat").focus(); });
    $("#geo-btn").addEventListener("click", function () {
      if (!navigator.geolocation) { toast("Your browser can't share location. Enter coordinates instead."); return; }
      toast("Getting your location…");
      navigator.geolocation.getCurrentPosition(function (p) {
        var la = +p.coords.latitude.toFixed(4), lo = +p.coords.longitude.toFixed(4);
        if (la < 4 || la > 22 || lo < 116 || lo > 128) { toast("That location is outside the Philippines."); return; }
        IN.exact = true; IN.lat = la; IN.lon = lo; resetSize(); syncInputs(); renderAll(); toast("Using your location.");
      }, function () { toast("Couldn't get your location. Pick your city instead."); }, { enableHighAccuracy: false, timeout: 10000 });
    });
    $("#utility").addEventListener("change", function () { IN.utility = this.value; if (IN.utility === "other" && !IN.rate) IN.rate = S.rates.meralco; resetSize(); syncInputs(); renderAll(); });
    $("#rate").addEventListener("input", function () { if (IN.utility !== "other") return; var v = num(this.value, null); this.classList.toggle("bad", !(v > 0)); if (v > 0) { IN.rate = v; resetSize(); renderAll(); } });
    $("#bill").addEventListener("input", function () { var v = num(this.value, null); this.classList.toggle("bad", !(v >= 0)); if (v >= 0) { if (IN.billMode === "kwh") IN.kwh = v; else IN.bill = v; resetSize(); renderAll(); } });
    $("#roof").addEventListener("input", function () { var v = num(this.value, null); this.classList.toggle("bad", !(v >= 0)); if (v >= 0) { IN.roof = v; resetSize(); renderAll(); } });
    form.addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b) return;
      if (b.hasAttribute("data-bill")) { var m = b.getAttribute("data-bill"); if (m !== IN.billMode) { if (m === "kwh") IN.kwh = Math.round(R.use); else IN.bill = Math.round(R.use * R.rate); IN.billMode = m; } }
      else if (b.hasAttribute("data-day")) { IN.day = num(b.getAttribute("data-day")); resetSize(); }
      else if (b.hasAttribute("data-roof")) IN.roofType = b.getAttribute("data-roof");
      else if (b.hasAttribute("data-shade")) { IN.shade = num(b.getAttribute("data-shade")); resetSize(); }
      else if (b.hasAttribute("data-type")) { IN.type = b.getAttribute("data-type"); IN.battery = null; resetSize(); }
      else if (b.id === "p-minus") IN.panels = Math.max(1, R.panels - 1);
      else if (b.id === "p-plus") IN.panels = R.panels + 1;
      else if (b.id === "p-reset") IN.panels = null;
      else return;
      syncInputs(); renderAll();
    });
    $("#netmeter").addEventListener("change", function () { IN.net = this.checked; resetSize(); renderAll(); });
    $("#battery").addEventListener("change", function () { IN.battery = +this.value; resetSize(); renderAll(); });
    form.addEventListener("submit", function (e) { e.preventDefault(); });

    $(".tabs").addEventListener("click", function (e) { var t = e.target.closest(".tab"); if (!t) return; tab = t.getAttribute("data-tab"); renderAll(); });
    $(".tabs").addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var ts = $$(".tab"), i = ts.indexOf(document.activeElement); if (i < 0) return;
      var n = ts[(i + (e.key === "ArrowRight" ? 1 : ts.length - 1)) % ts.length]; n.focus(); n.click();
    });
    $("#summary").addEventListener("click", function (e) { var c = e.target.closest("[data-go]"); if (c) { tab = c.getAttribute("data-go"); renderAll(); $(".tabs").scrollIntoView({ behavior: "smooth", block: "start" }); } });
    $("#summary").addEventListener("keydown", function (e) { if ((e.key === "Enter" || e.key === " ") && e.target.closest("[data-go]")) { e.preventDefault(); e.target.click(); } });
    document.addEventListener("click", function (e) {
      if (e.target.closest("[data-open-prices]")) openPrices();
      if (e.target.closest("#print-btn")) printQuote();
      if (e.target.closest("#link-btn")) shareLink();
    });
    document.addEventListener("input", function (e) {
      if (e.target.id === "c-name") { CUST.name = e.target.value; save(KEY_CUST, CUST); }
      if (e.target.id === "c-addr") { CUST.address = e.target.value; save(KEY_CUST, CUST); }
    });

    $("#prices-btn").addEventListener("click", openPrices);
    $("#prices-form").addEventListener("submit", savePrices);
    $("#prices-reset").addEventListener("click", function () {
      if (!confirm("Reset all prices and settings to the defaults? Your company details stay.")) return;
      S = merge({ rates: D.rates, system: D.system, prices: D.prices, gridFactor: D.gridFactor, equipment: D.equipment }, null);
      try { localStorage.removeItem(KEY_SET); } catch (er) {}
      openPrices(); renderAll(); toast("Back to default prices.");
    });
    $("#prices-export").addEventListener("click", function () {
      var blob = new Blob([JSON.stringify({ sinagPriceList: 1, saved: new Date().toISOString(), rates: S.rates, system: S.system, prices: S.prices, company: CO }, null, 2)], { type: "application/json" });
      var a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "sinag-price-list.json"; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 400);
    });
    $("#prices-import").addEventListener("change", function () {
      var f = this.files[0]; if (!f) return; var fr = new FileReader();
      fr.onload = function () {
        try {
          var j = JSON.parse(fr.result); if (!j.sinagPriceList) throw 0;
          S = merge(S, { rates: j.rates, system: j.system, prices: j.prices }); if (j.company) CO = merge(CO, j.company);
          save(KEY_SET, { rates: S.rates, system: S.system, prices: S.prices }); save(KEY_CO, CO);
          openPrices(); renderAll(); toast("Price list loaded.");
        } catch (er) { toast("That file is not a Sinag price list."); }
      };
      fr.readAsText(f); this.value = "";
    });
    $$("dialog").forEach(function (d) { d.addEventListener("click", function (e) { if (e.target === d || e.target.closest("[data-close]")) d.close(); }); });
    $("#help-btn").addEventListener("click", function () { $("#help-dlg").showModal(); });
    $("#theme-btn").addEventListener("click", function () {
      var dark = document.documentElement.getAttribute("data-theme") !== "dark";
      document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
      try { localStorage.setItem("sinag-theme", dark ? "dark" : "light"); } catch (er) {}
      $('meta[name="theme-color"]').setAttribute("content", dark ? "#0b0e12" : "#f7f7f4");
    });
  }

  function renderHelp() {
    $("#help-body").innerHTML =
      "<p>Sinag estimates what rooftop solar would do for a home in the Philippines: the size you need, the price, your savings, when it pays for itself and the CO2 you avoid.</p>" +
      "<h3>1. Sunlight where you live</h3><p>We use NASA's satellite record of sunlight from 2001 to 2025. For your city or exact location we blend the four nearest NASA readings, so nearby towns get smooth, fair values.</p>" +
      "<h3>2. How much power the panels make</h3><p>Panels lose some power to heat, dust, wiring and the inverter. We keep " + S.system.efficiency + "% of the sunlight's potential, a common figure for hot, humid places.</p>" +
      "<h3>3. Your savings</h3><p>Solar power you use right away saves the full rate on your bill. With net metering, extra power goes to the grid and Meralco credits it at its generation cost (lower than the full rate). A battery stores extra power for the night.</p>" +
      "<h3>4. The price</h3><p>The quotation lists each part with good-quality brands at typical December 2026 market prices, plus installation, permits, margin and VAT. Installers can enter their own prices in <b>Prices &amp; settings</b> and print quotes with their company name.</p>" +
      "<h3>5. CO2</h3><p>Every kWh of solar replaces grid power. We use the Department of Energy's grid emission factor for new solar projects.</p>" +
      "<h3>Privacy</h3><p>Everything is computed on your device. Nothing you type is sent anywhere.</p>";
  }

  function initMobileBar() {
    var bar = $("#mbar"), sum = $("#summary"), visible = false;
    $("#mb-go").addEventListener("click", function () { sum.scrollIntoView({ behavior: "smooth", block: "start" }); });
    if (!("IntersectionObserver" in window)) return;
    var inForm = false, sumSeen = false;
    var upd = function () { var on = inForm && !sumSeen; if (on !== visible) { visible = on; bar.classList.toggle("show", on); } };
    new IntersectionObserver(function (es) { es.forEach(function (e) { inForm = e.isIntersecting; }); upd(); }, { threshold: 0 }).observe($("#inputs"));
    new IntersectionObserver(function (es) { es.forEach(function (e) { sumSeen = e.isIntersecting || e.boundingClientRect.top < 0; }); upd(); }, { threshold: 0 }).observe(sum);
  }

  /* ---------------- start ---------------- */
  initMobileBar();
  buildCitySelect(); renderHelp(); bind(); syncInputs(); renderAll();
  if (document.documentElement.getAttribute("data-theme") === "dark") $('meta[name="theme-color"]').setAttribute("content", "#0b0e12");
  window.SINAG = { compute: compute, get state() { return { IN: IN, S: S, R: R }; }, sunAt: sunAt };
})();
