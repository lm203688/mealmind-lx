# MealMind — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **MealMind**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | MealMind — Recipe cards and shopping lists from a photo or a link |
| Publisher | LxStudio |
| Category | Food & Drink |
| Age rating | Everyone (E) — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($14.99 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/mealmind-lx/ |
| Web manifest URL | https://lm203688.github.io/mealmind-lx/manifest.webmanifest |
| Package name | com.lxstudio.mealmind |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/mealmind-lx/ |

## Short description (54 chars, limit 100)

> Recipe cards and shopping lists from a photo or a link

## Long description

Snap a recipe photo or paste a link and let your own AI key build a recipe card with ingredients, steps and a per-serving nutrition summary. Merge ingredients into a smart shopping list, all saved locally. No accounts, no order-ahead, no subscription.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up:
- 3 recipes per month
- up to 15 AI extractions per month

**Pro (one-time, via Paddle)**: Everything in Free, no monthly limits ($14.99 once).

**FAQ**

- **Does it order food or connect to a delivery service?** No. v1 builds recipe cards and shopping lists. It does not place orders or connect to any restaurant or delivery service.
- **Is it medical or dietary advice?** No. Nutrition numbers are a per-serving summary of the ingredients you enter. It is not a medical or dietary diagnosis, and it does not substitute for a professional.
- **How does it read a link?** You paste the recipe text or the link along with the page text. With your own key, your browser sends that text to your provider; we never see it and we do not crawl the web.
- **Where is my data stored?** On your device in IndexedDB. Nothing is uploaded to us; AI reads only the content you choose, directly from your browser to your provider.
- **Does it push reminders?** No. v1 has no subscription push or notification service.
- **What does Pro cost?** $14.99 one-time, no subscription.

## Keywords (8)

recipe, recipe card, nutrition, shopping list, meal planning, photo recipe, cooking, meal prep

## Screenshots (1920×1080, English captions — CAPTURE ON A REAL DEVICE BEFORE SUBMITTING)

| File | Caption |
|---|---|
| `screenshots/01-shot1.png` | Build a recipe card from a photo or a pasted link |
| `screenshots/02-shot2.png` | Ingredients, step-by-step method and a per-serving nutrition summary |
| `screenshots/03-shot3.png` | Smart shopping list: merge ingredients from several recipes and tick items off |
| `screenshots/04-shot4.png` | Local recipe library with tags, search and quick edits |
| `screenshots/05-shot5.png` | Export a recipe as Markdown or CSV, and the shopping list as CSV |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo `icons/`, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/mealmind-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/mealmind-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/mealmind-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
