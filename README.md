# UC Luxury — online boutique

A 3D walk-in shop for UC Luxury (Uoemae Clothing): visitors enter through the storefront, look around the boutique, and tap a stand to see its pieces, then order on WhatsApp.

Plain HTML, CSS and JavaScript — no build step. Any static host serves it as is.

## Files

| Path | What it is |
|---|---|
| `index.html` | The site: storefront, stands, product close-up, bag and WhatsApp checkout |
| `scene3d.js` | The 3D boutique (three.js): room, textures, lighting, camera moves |
| `vendor/three.module.min.js` | three.js r170, served locally |
| `boutique-2d.html` | Drawn (non-3D) version for browsers without WebGL |
| `img/` | Logo and product cut-outs (`.webp`) |

## Products

Products are listed in the `PIECES` array near the top of the script in `index.html`.

- `p: null` shows "Price on request". Set a number in naira to show a price.
- `sample: true` marks an AI-generated placeholder: tagged as a sample, no price, no add-to-bag. Replace these with real stock before promoting the site.
- Images go in `img/` as cut-outs with transparent backgrounds.

## Before launch

- Real product photos for the sample stands
- Prices and sizes in stock
- The WhatsApp number orders go to (orders currently open WhatsApp without a set recipient)
- Paystack business account for online payment

Built by Espring Global Ventures.
