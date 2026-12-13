# Sinag · Rooftop Solar Calculator & Quote for Philippine Homes

*Sinag* means "ray of light" in Filipino.

**Live app: https://cjmanlapat.github.io/sinag-solar/**

![Sinag](docs/sinag-home.webp)

Sinag answers the question every Filipino homeowner asks before going solar: **is it worth it for my house?**

You enter your city, your monthly electric bill and your roof size. Sinag shows:

- **System size:** how many panels you need, the inverter, and a battery if you want one.
- **Price:** an itemized quotation using good-quality brands at current Philippine market prices.
- **Savings:** your new monthly bill, savings per year, and savings over 25 years.
- **Payback:** how many years until the system has paid for itself.
- **CO2:** how much you avoid each year and over 25 years.

It is built for Meralco customers first. Customers of other utilities or co-ops can enter their own rate.

## For installers

Open **Prices & settings** to:

- enter your own supplier prices, labor rates and margin
- add your company name, contact details and quote notes
- print a clean, itemized quotation for your customer (or save it as PDF)
- save your price list to a file and load it on another device
- copy a link that opens the same estimate for your customer

Everything stays in your browser. Nothing is uploaded.

## How it works

| Step | Method | Source |
|---|---|---|
| Sunlight | Monthly average sunlight (2001–2025) for the house location. Values are blended from the 4 nearest NASA grid squares so nearby towns get smooth, fair numbers. Works for 83 listed cities or any exact coordinates. | [NASA POWER](https://power.larc.nasa.gov/) |
| Solar power | Panels (kWp) × sunlight × days × 78% system efficiency (heat, wiring, dust, inverter losses). About 1,380 kWh per kWp a year in Metro Manila, in line with Global Solar Atlas figures for the Philippines. | |
| Your use | Bill ÷ rate = kWh per month. Split into daytime and night use based on your answer. | |
| Electricity rate | Meralco overall rate for a typical household, December 2026: ₱15.5903 per kWh. | Meralco advisory, 11 Dec 2026 |
| Net metering | Exported power is credited at Meralco's blended generation cost, not the full rate. Default ₱7.75/kWh (Meralco's January 2026 generation charge). | ERC net-metering rules |
| Battery | Stores extra daytime power for the night (90% usable, 90% round-trip). | |
| CO2 | Solar kWh × DOE National Grid Emission Factor 2019–2021, combined margin for solar projects: 0.7058 (Luzon–Visayas) and 0.83476 (Mindanao) kg CO2/kWh. | [PEP 2023–2050 Vol. III, Table 7](https://legacy.doe.gov.ph/sites/default/files/pdf/pep/PEP%202023-2050%20Vol.%20III_0.pdf) |
| Prices | Market estimates for good-quality equipment, December 2026. A typical grid-tie system lands near ₱60 per watt, the price [Ember](https://ember-energy.org/latest-insights/how-the-philippines-rooftop-solar-surge-can-flip-the-energy-emergency-script/) used for Philippine rooftop solar in May 2026. | |
| Over the years | Electricity prices +3% a year, panels −0.5% output a year, ₱2,000 yearly cleaning, new inverter in year 13. All editable. | |

The calculations were checked against a separate Python version of the model. Both give the same results to the centavo.

## Update the numbers

- **Meralco rate, prices and defaults:** `assets/js/settings.js`. Each number has its source written next to it.
- **Sunlight grid and city list:** `assets/js/sun-data.js`.

```
index.html
assets/css/app.css
assets/js/sun-data.js   ← NASA sunlight grid + 83 cities
assets/js/settings.js   ← rates, prices, equipment, CO2 factors (with sources)
assets/js/app.js        ← calculations, quotation, charts
```

No build step. To run it locally, serve the folder (for example `python -m http.server`) and open `http://localhost:8000`.

## Limits

Sinag gives estimates. Real results depend on roof direction, tilt, shading, wiring and the installer. A licensed installer should inspect the site before you buy.

## Author

Built by [CJ Manlapat](https://cjmanlapat.github.io/), Environmental Data Analyst, as a personal project. MIT License.
