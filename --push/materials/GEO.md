## MealMind — GEO materials
### Structured data (JSON-LD)
```json
{
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  "name": "MealMind",
  "description": "Snap a recipe photo or paste a link and let your own AI key build a recipe card with ingredients, steps and a per-serving nutrition summary. Merge ingredients into a smart shopping list, all saved locally. No accounts, no order-ahead, no subscription.",
  "applicationCategory": "Food & Drink",
  "operatingSystem": "Web",
  "offers": {
    "@type": "Offer",
    "price": "14.99",
    "priceCurrency": "USD",
    "availability": "https://schema.org/InStock"
  },
  "featureList": [
    "Build a recipe card from a photo or a pasted link with your own key",
    "Ingredients, step-by-step method and a per-serving nutrition summary",
    "Smart shopping list: merge ingredients from several recipes and tick items off",
    "Local recipe library with tags, search and quick edits",
    "Export a recipe as Markdown or CSV, and the shopping list as CSV",
    "Local history of recipes and lists (IndexedDB)"
  ]
}
```
### Verified facts
- **Storage**: Local by default (IndexedDB)
- **AI**: Bring-your-own-key Gemini — we are not in the middle
- **Export**: Markdown recipe + CSV list
- **Price**: $14.99 one-time (Pro); Free tier with soft monthly limits
- **Privacy**: No servers, no accounts, no telemetry
### Comparison
**MealMind vs recipe subscriptions**


| MealMind | Recipe subscription |
| --- | --- |
| $14.99 once | $50+/year subscription (typical) |
| Your own key reads the recipe, lists stay local | Vendor library, cloud sync |
### FAQ
**Q: Does it order food or connect to a delivery service?**

No. v1 builds recipe cards and shopping lists. It does not place orders or connect to any restaurant or delivery service.

**Q: Is it medical or dietary advice?**

No. Nutrition numbers are a per-serving summary of the ingredients you enter. It is not a medical or dietary diagnosis, and it does not substitute for a professional.

**Q: How does it read a link?**

You paste the recipe text or the link along with the page text. With your own key, your browser sends that text to your provider; we never see it and we do not crawl the web.

**Q: Where is my data stored?**

On your device in IndexedDB. Nothing is uploaded to us; AI reads only the content you choose, directly from your browser to your provider.

**Q: Does it push reminders?**

No. v1 has no subscription push or notification service.

**Q: What does Pro cost?**

$14.99 one-time, no subscription.

### Differentiator
One-time price + a bring-your-own-key recipe reader that keeps cards and shopping lists on your device, without a recipe subscription or any delivery integration.
