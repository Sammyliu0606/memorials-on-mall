# National Mall memorials: rebuilt from raw NCPC data

## Getting started

1. After unzipping, open `NCPC_pipeline.ipynb` in this folder (Jupyter or VS Code both work).
2. Install the packages: `pip install pandas geopandas shapely pyogrio scipy matplotlib openpyxl jupyter`
3. Run from top to bottom. PASS/FAIL at each step tells you whether the result matches the version used in the story.

To see the results without running any code, open `NCPC_pipeline.html`.

## Step 0 (optional): scrape NCPC again

```
pip install requests beautifulsoup4 pandas
python 00_scrape_ncpc.py
```

- Opens `ncpc.gov/memorials/detail/1/` through `/260/` one page at a time; takes about 3–5 minutes.
- The raw HTML of each page is saved in `data/raw/ncpc_pages/`, so you can re-parse later without a connection using `--offline`.
- When it finishes, it compares the results with `01_ncpc_scrape.csv` and writes the differences to `outputs/rescrape_diff.csv`.
- After scraping, set `USE_RESCRAPE` to `True` in step 1 of the notebook to rerun it with the new data.
- If the script says "most fields are empty", the NCPC page layout differs from what the script expects. Send `data/raw/ncpc_pages/21.html` to Claude to fix it.

## Folder contents

| Path | Contents |
|---|---|
| `data/raw/01_ncpc_scrape.csv` | The NCPC data from your second scraper run (238 rows), unmodified |
| `data/manual/added_rows.csv` | The 4 memorials added from CRS and the NCPC email reply, with a source for each row |
| `data/manual/manual_edits.csv` | **Every manual judgment**, each with a source; to change a judgment, edit it here |
| `data/gis/` | NPS park boundaries (2025/02/18), MALL.gdb, and NCPC's Reserve/Area I map (`ncpc_reserve_area1.geojson`, converted from https://www.ncpc.gov/kml/reserve_area.kml; save the original KML as `data/gis/reserve_area.kml` and the notebook will read it first) |
| `data/reference/` | The master table and fact-check spreadsheet used in the story, for comparison only |
| `outputs/` | Files the notebook produces |
