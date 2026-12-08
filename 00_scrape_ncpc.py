"""
Scrape the NCPC memorial data again and compare it with data/raw/01_ncpc_scrape.csv.

Usage (run from the project folder):
    pip install requests beautifulsoup4 pandas
    python 00_scrape_ncpc.py            # scrape ids 1–260, about 3–5 minutes
    python 00_scrape_ncpc.py --offline  # no network; only re-parse pages already saved

Output:
    data/raw/ncpc_pages/<id>.html       raw HTML of each page (kept so it can be re-parsed offline)
    data/raw/00_rescrape_<date>.csv       data from this run, same columns as 01_ncpc_scrape.csv
    outputs/rescrape_diff.csv           where it differs from the original data
"""
import argparse, re, sys, time, datetime as dt
from pathlib import Path
import pandas as pd
from bs4 import BeautifulSoup

BASE = 'https://www.ncpc.gov/memorials/detail/{}/'
IDS = range(1, 261)
PAGES = Path('data/raw/ncpc_pages')
LABELS = {  # label on the page → column name
    'Latitude/Longitude': 'latlon', 'Authorized': 'authorized', 'Dedicated': 'dedicated',
    'Sponsor': 'sponsor', 'Owner': 'owner', 'Themes': 'themes', 'Description': 'description',
}
COLS = ['id', 'title', 'location', 'lat', 'lon', 'authorized', 'dedicated',
        'sponsor', 'owner', 'themes', 'description']


def fetch(i, session):
    f = PAGES / f'{i}.html'
    if f.exists():
        return f.read_text(encoding='utf-8')
    r = session.get(BASE.format(i), timeout=30)
    r.raise_for_status()
    f.write_text(r.text, encoding='utf-8')
    time.sleep(0.5)  # be polite to the server
    return r.text


def clean(s):
    return re.sub(r'\s+', ' ', s or '').strip()


def parse(i, html):
    soup = BeautifulSoup(html, 'html.parser')
    title = clean(soup.select_one('#title').get_text()) if soup.select_one('#title') else ''
    if not title or title.startswith('Warning'):
        return None  # empty page: NCPC returns a PHP warning for ids that don't exist
    loc = soup.select_one('.location')
    row = {'id': i, 'title': title, 'location': clean(loc.get_text()) if loc else ''}
    # Themes are a row of separate buttons (one per tag); collect all of them, not just the first
    buttons = soup.select('.themebutton')
    if buttons:
        row['themes'] = '; '.join(clean(b.get_text()) for b in buttons)

    # find elements that contain only a label (e.g. <label>Authorized:</label>) and take the content right after them
    label_re = re.compile(r'^(%s)\s*:?\s*$' % '|'.join(map(re.escape, LABELS)))
    inline_re = re.compile(r'^(%s)\s*:\s*(.+)$' % '|'.join(map(re.escape, LABELS)))
    for el in soup.find_all(True):
        own = clean(''.join(el.find_all(string=True, recursive=False)))
        txt = clean(el.get_text(' '))
        m = label_re.match(own) if own else None
        if m and label_re.match(txt):           # the element holds only the label itself
            field = LABELS[m.group(1)]
            if field in row:
                continue
            value, had_sibling = [], False
            for sib in el.next_siblings:          # content at the same level, before the next label
                if hasattr(sib, 'get_text'):
                    had_sibling = True
                t = clean(sib.get_text(' ') if hasattr(sib, 'get_text') else str(sib))
                if label_re.match(t) or inline_re.match(t):
                    break
                if t:
                    value.append(t)
                    break                         # take only the block right after it, so the page footer isn't swallowed
            if not had_sibling and not value and el.parent is not None:  # the label sits alone in its own wrapper, so look at the wrapper's next sibling
                nxt = el.parent.find_next_sibling()
                if nxt is not None:
                    value.append(clean(nxt.get_text(' ')))
            row[field] = clean(' '.join(value))
        elif own and inline_re.match(own):        # "Authorized: 1848" written inside a single element
            m = inline_re.match(own)
            row.setdefault(LABELS[m.group(1)], m.group(2))
    nums = re.findall(r'-?\d+\.\d+', row.pop('latlon', ''))
    if len(nums) >= 2:
        a, b = float(nums[0]), float(nums[1])
        row['lat'], row['lon'] = (a, b) if a > 0 else (b, a)
    return row


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--offline', action='store_true', help='only parse saved HTML; no network')
    args = ap.parse_args()
    PAGES.mkdir(parents=True, exist_ok=True)

    session = None
    if not args.offline:
        import requests
        session = requests.Session()
        session.headers['User-Agent'] = 'Mozilla/5.0 (journalism fact-check; contact: your-email)'

    rows, misses, errors = [], 0, []
    for i in IDS:
        try:
            if args.offline and not (PAGES / f'{i}.html').exists():
                continue
            r = parse(i, fetch(i, session))
        except Exception as e:
            errors.append((i, repr(e))); continue
        if r is None:
            misses += 1
        else:
            rows.append(r)
        if i % 20 == 0 or i == IDS[-1]:
            print(f'{i}/{IDS[-1]}  scraped {len(rows)}  empty {misses}  errors {len(errors)}')
    for e in errors:
        print('Error', e)

    new = pd.DataFrame(rows).reindex(columns=COLS)
    out = Path(f'data/raw/00_rescrape_{dt.date.today()}.csv')
    new.to_csv(out, index=False, encoding='utf-8-sig')
    print(f'Saved to {out} ({len(new)} rows)')

    # sanity check: if the fields are nearly all empty, the page layout differs from what this script expects
    filled = new[COLS[3:]].notna().mean().round(2)
    print('Share of rows with a value, by column:'); print(filled.to_string())
    if filled[['authorized', 'dedicated', 'lat']].max() < 0.3:
        print('WARNING: most fields are empty; the page layout may have changed. Send data/raw/ncpc_pages/21.html to Claude.')
        sys.exit(1)

    compare(pd.read_csv(out))   # compare the saved file, i.e. exactly what the notebook will read


def compare(new):
    old = pd.read_csv('data/raw/01_ncpc_scrape.csv').drop(columns=['dedicated year'], errors='ignore')
    print(f'\nOriginal: {len(old)} rows; this run: {len(new)} rows')
    print('New ids this run:', sorted(set(new.id) - set(old.id)))
    print('Ids missing this run:', sorted(set(old.id) - set(new.id)))

    m = old.merge(new, on='id', suffixes=('_old', '_new'))
    diffs = []
    for c in COLS[1:]:
        a, b = m[c + '_old'], m[c + '_new']
        if c in ('lat', 'lon'):
            bad = (a - b).abs() > 1e-6
        else:
            bad = a.fillna('').astype(str).map(clean) != b.fillna('').astype(str).map(clean)
        for _, r in m[bad].iterrows():
            diffs.append({'id': r.id, 'title': r.title_old, 'field': c, 'old': r[c + '_old'], 'new': r[c + '_new']})
    d = pd.DataFrame(diffs, columns=['id', 'title', 'field', 'old', 'new'])
    Path('outputs').mkdir(exist_ok=True)
    d.to_csv('outputs/rescrape_diff.csv', index=False, encoding='utf-8-sig')
    if d.empty:
        print('PASS: for every shared id, every field matches the original data')
    else:
        print('FAIL: differences found; count by field:'); print(d.field.value_counts().to_string())
        print('Details in outputs/rescrape_diff.csv')


if __name__ == '__main__':
    main()
