/* =====================================================================
   Sinag default settings
   ---------------------------------------------------------------------
   These are the starting values. Users and installers can change all of
   them inside the app (Price list and Settings). Keep the sources up to
   date when you change a number.
   ===================================================================== */
window.SINAG_DEFAULTS = {
  updated: "13 December 2026",

  /* ---------- Electricity ---------- */
  rates: {
    // Meralco overall rate for a typical household (200 kWh), December 2026.
    // Source: Meralco advisory, 11 Dec 2026, reported by Manila Bulletin, BusinessWorld, Philstar.
    meralco: 15.5903,
    meralcoLabel: "Meralco, December 2026 (typical household)",
    // Net-metering export credit. Meralco credits exported kWh at its blended generation
    // cost, which changes every month. Default uses the published January 2026 generation
    // charge (₱7.7471/kWh) as a safe, conservative value. Check your latest net-metering bill.
    exportCredit: 7.75,
    // How much electricity prices go up each year in the savings forecast.
    escalation: 3
  },

  /* ---------- Solar system ---------- */
  system: {
    efficiency: 78,        // % of panel rating you get after heat, wiring, dust and inverter losses
    degradation: 0.5,      // % output lost per year (N-type panels lose about 0.4%; 0.5% is safer)
    panelWatt: 600,        // watts per panel
    panelArea: 2.7,        // m² per panel (about 2.38 m × 1.13 m)
    roofSpacing: 1.15,     // extra roof space for gaps and walkways
    dcAcRatio: 1.2,        // panels can be up to 20% bigger than the inverter
    batteryDoD: 90,        // % of the battery you can use
    batteryEfficiency: 90, // % of stored energy you get back
    life: 25               // years in the forecast
  },

  /* ---------- CO2 ---------- */
  // DOE National Grid Emission Factor 2019–2021, combined margin for wind and solar projects
  // (the factor DOE gives for new solar). t CO2 per MWh = kg CO2 per kWh.
  // Source: Philippine Energy Plan 2023–2050, Vol. III, Table 7.
  gridFactor: { LV: 0.7058, MIN: 0.83476 },

  /* ---------- Prices (Philippine pesos, before installer margin and VAT) ----------
     Market estimates for good-quality equipment, December 2026. The total for a typical
     grid-tie system lands near ₱60 per watt, the installed price Ember used for
     Philippine rooftop solar in May 2026. Battery price follows the ₱13,000–₱20,000 per kWh
     range for LiFePO4 batteries listed in the Philippines in July 2026 (upper end, for
     premium brands). Installers: replace these with your own supplier prices. */
  prices: {
    panelPerWatt: 12,            // Tier 1 N-type TOPCon panel, per watt
    inverterGridBase: 22000,     // grid-tie inverter: base price
    inverterGridPerKw: 7500,     //   + per kW of inverter size
    inverterHybridBase: 35000,   // hybrid inverter (works with a battery): base price
    inverterHybridPerKw: 9000,   //   + per kW
    batteryPerKwh: 19000,        // LiFePO4 battery, per kWh
    mountingPerWatt: 5,          // rails, clamps, roof hooks for a metal (GI) roof
    mountingConcrete: 1.25,      // × for a flat concrete roof (needs tilt frames)
    mountingTile: 1.4,           // × for a tile roof
    electricalBase: 12000,       // breakers, surge protection, enclosure, grounding
    electricalPerWatt: 6.5,      //   + cables, connectors and conduit per watt
    laborPerWatt: 8,             // design, installation, testing
    laborMin: 25000,
    permitsNetMetering: 25000,   // LGU permits, signed plans, net-metering application, meter
    permitsOnly: 12000,          // permits without net metering
    monitoring: 4000,            // Wi-Fi monitoring dongle / app
    deliveryBase: 5000,          // delivery, scaffolding, small items
    deliveryPct: 2,              //   + % of the subtotal
    marginPct: 10,               // installer overhead, warranty support and profit
    vatPct: 12,                  // VAT
    maintenancePerYear: 2000,    // panel cleaning and yearly check
    inverterLife: 12,            // replace the inverter after this many years
    includeInverterReplacement: true,
    includeBatteryReplacement: false,
    batteryLife: 13
  },

  /* ---------- Equipment shown on the quote ---------- */
  equipment: {
    panel: "Tier 1 N-type TOPCon panels, about 600 W each (e.g. LONGi, Jinko, JA Solar or Trina). At least 12-year product and 25–30-year power warranty.",
    inverterGrid: "Grid-tie string inverter from a top brand (e.g. Huawei SUN2000 series). About 10-year warranty, Wi-Fi monitoring app.",
    inverterHybrid: "Hybrid inverter that works with a battery (e.g. Huawei SUN2000 series with LUNA2000 battery support). Keeps power on during brownouts for chosen circuits.",
    battery: "LiFePO4 (lithium iron phosphate) battery, e.g. Huawei LUNA2000 or another top brand. Safe chemistry, 6,000+ cycles, about 10-year warranty.",
    mounting: "Anodized aluminum rails, stainless steel bolts and clamps, designed for typhoon winds.",
    electrical: "Solar DC cable, genuine MC4 connectors, DC and AC breakers and isolators, Type II surge protection on both sides, proper grounding."
  }
};
