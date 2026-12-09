# PumpWatch · Plant dashboard (static web)

Responsive dashboard for the plant manager, with filters for the year (all, 2024, 2025) and for how catches are counted (confirmed by the technician only, or all alerts). It reads `data/pumps.csv` and `data/maintenance_log.csv`,
cleans them in the browser and draws the charts. Plain HTML, CSS and JavaScript: no build step, no libraries.

## Run locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. (Opening `index.html` directly from disk will not work: the browser blocks loading the CSVs.)

## Publish on GitHub Pages

1. Put the contents of this folder in the root of a GitHub repository.
2. In the repository go to **Settings → Pages**.
3. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`.
4. After a minute the page is live at `https://<user>.github.io/<repository>/`.

## Files

| File | What it does |
|---|---|
| `index.html` | Page structure |
| `css/style.css` | Responsive layout |
| `js/analysis.js` | CSV reading, cleaning and the "My numbers" calculations |
| `js/charts.js` | Small SVG chart helpers |
| `js/app.js` | Loads the data and draws the page |
| `data/` | The two CSV files |
