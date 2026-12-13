# Atlanta Native Plant Picker

A small, static website that recommends native plants for the Atlanta area (Georgia Piedmont, roughly USDA zones 7b to 8a). You answer three questions about your yard, optionally pick some goals, and get ranked plants plus a bloom calendar showing what flowers when. There is no backend and no build step.

## Run it locally

Browsers block `fetch()` on `file://` pages, so serve the folder instead of double-clicking `index.html`:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

## Put it on GitHub and host it free

1. Create an empty repository on GitHub (for example `atlanta-native-plants`).
2. From this folder:

```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/atlanta-native-plants.git
git push -u origin main
```

3. On GitHub, go to **Settings → Pages**, set the source to **Deploy from a branch**, choose `main` and `/ (root)`, and save.
4. After a minute your site will be live at `https://YOUR-USERNAME.github.io/atlanta-native-plants/`.

## How it works

| File | Purpose |
|---|---|
| `index.html` | Page structure and the yard questionnaire |
| `style.css` | Styling, including dark mode and print styles |
| `app.js` | Loads `plants.json`, filters and ranks plants, draws cards and the bloom calendar, saves your list in `localStorage` |
| `plants.json` | The plant dataset (the part that matters most) |

**Ranking:** a plant must match the chosen sun, moisture, and space. "Tidy" (tidiness 4 or 5), "Evergreen", and "Winter interest" are strict filters. The other goals add points. Ties are broken by `wildlife_value`.

## Plant data format

Each entry in `plants.json` looks like this:

```json
{
  "id": "echinacea-purpurea",
  "common": "Purple coneflower",
  "scientific": "Echinacea purpurea",
  "type": "perennial",
  "evergreen": false,
  "sun": ["full", "part"],
  "moisture": ["dry", "average"],
  "height_ft": 3.5,
  "width_ft": 2,
  "bloom_months": [6, 7, 8, 9],
  "wildlife": ["bees", "butterflies", "birds"],
  "host_for": [],
  "winter_interest": ["seed heads"],
  "wildlife_value": 4,
  "tidy": 4,
  "notes": "Leave the seedheads for finches. Tolerates clay and drought."
}
```

- `type`: `tree`, `shrub`, `perennial`, `grass`, `groundcover`, `fern`, or `vine`
- `sun`: any of `full`, `part`, `shade`
- `moisture`: any of `dry`, `average`, `wet`
- `bloom_months`: numbers 1 to 12 (use `[]` for foliage plants)
- `wildlife`: tags used by the goals: `bees`, `butterflies`, `hummingbirds`, `birds`
- `host_for`: caterpillar or butterfly species the plant hosts (empty if none)
- `winter_interest`: short labels for what a plant offers in winter, such as `evergreen foliage`, `berries`, `peeling bark`, or `seed heads` (empty if nothing)
- `wildlife_value` and `tidy`: 1 to 5 editorial ratings, not measurements
- Optional: `photo` (URL) and `photo_credit`. Only use images whose license allows it, such as Creative Commons photos from iNaturalist or Wikimedia Commons, and credit them.

## Important caveats

- The starter list of about 40 plants was compiled quickly and **has not been reviewed by a botanist or local expert**. Verify every entry before relying on it, ideally with the Georgia Native Plant Society, UGA Extension, or a local native nursery.
- Wildlife and tidiness ratings are rough judgments. Replace them with sourced data as you improve the dataset.
- Cultivars of native plants can behave differently from the straight species.
- Before copying data from any outside source, check its terms of use. Writing your own entries informed by several sources is safer than copying.

## Ideas for next steps

- Grow the dataset to 100+ plants and have a local expert review it
- Add photos with proper credit
- Add "where to buy" links for local native plant sales and nurseries
- Add a flag for plants that deer tend to avoid
- Add an "avoid" list of invasive plants with native swaps
- Extend to other Georgia regions

## License

MIT (see `LICENSE`).
