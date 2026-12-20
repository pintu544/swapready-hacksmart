# SwapReady

**Live demo:** https://swapready-hacksmart.vercel.app

SwapReady is a synthetic station operations simulator for battery swapping networks. It forecasts near-term charged-pack availability, highlights stockout risk, recommends pack transfers, and demonstrates a driver reserve or redirect flow.

## Run locally

```sh
npm install
npm test
npm run dev
```

Production build: `npm run build` and `npm start`.

## Demo controls

- **− Swap** reduces charged inventory and increases depleted inventory at a station.
- **+ Charge** completes one charging pack.
- **Simulate peak surge** increases forecast demand.
- **Driver reserve** holds one available pack for 10 minutes in the demo state, or suggests the nearest station with available inventory. Hold tokens are illustrative and not backed by a reservation service.
- **Reset simulation** restores the seeded network.

All station names, counts, distances, swaps, forecasts, reservations, and impact assumptions are synthetic. The forecast is a deterministic rule-based demo model; it does not connect to Battery Smart or any external API. Estimated avoided trip impact assumes 12 driver minutes saved per avoided failed trip and is not a measured result.
