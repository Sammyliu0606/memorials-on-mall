# Scrollytelling：How did the Mall get here?

## 資料夾內容
| 檔案 | 用途 | 要不要改 |
|---|---|---|
| `config.js` | token、style、兩個視角、顏色 | **要改** |
| `data/steps.csv` | 每一步的文字與設定（一列一步） | **要改** |
| `data/memorial_ids.csv` | 每座紀念物的 id，填 `labels` 時查 | 只看 |
| `data/memorials.geojson`、`data/zones.geojson` | 由 pipeline 的 `build_viz_data.py` 產生 | 不要手改 |
| `index.html`、`main.js`、`style.css` | 頁面本身 | 通常不用改 |
| `fallback.png` | 地圖載入失敗時顯示的靜態圖（你自己放） | 你提供 |

## 一、做出「鎖住的即時地圖」
1. **拿 style URL**：Mapbox Studio → 你的 Monochrome style → Share → 複製 Style URL（`mapbox://styles/帳號/一串id`），貼到 `config.js` 的 `STYLE_URL`。
   - 在 Studio 關掉 Points of interest、Landmark icons、3D buildings 之後，記得按 **Publish**，網頁才會看到新版。
2. **拿 token**：account.mapbox.com → Tokens → Create a token（只要預設的 public scopes）→ 在 **URL restrictions** 加上 CNS 的網域和 `http://localhost:8000`（本機測試用）→ 複製 `pk.` 開頭的 token，貼到 `MAPBOX_TOKEN`。
3. **本機打開頁面**：不能直接雙擊 index.html（瀏覽器會擋住讀取資料檔）。在這個資料夾開終端機：
   ```
   python -m http.server 8000
   ```
   然後瀏覽器開 `http://localhost:8000`。
4. **設定兩個視角**：開 `http://localhost:8000/?debug`。debug 模式下地圖可以拖動、縮放，右上角會顯示 center / zoom / bearing。
   - 捲到第 1 步，把地圖拖到你要的 Mall 畫面，把數字抄進 `VIEWS.mall`。
   - 捲到全市那一步，同樣抄進 `VIEWS.dc`。
   - 把瀏覽器視窗縮到手機寬度（或用開發者工具的手機模式），重複一次，填進 `VIEWS_MOBILE`。
   - 注意文字卡會蓋住右側約 400px，構圖時把重點放在左半邊。
5. 拿掉 `?debug`，地圖就鎖住了：不能拖、不能縮放，但滑鼠移到方塊上仍會顯示名稱和揭幕年（手機是點一下）。

## 二、steps.csv 各欄
| 欄位 | 值 | 說明 |
|---|---|---|
| `view` | `mall` / `dc` | 用哪個視角 |
| `year` | 例如 `1986` | Mall 視角下顯示到哪一年揭幕的紀念物。比上一步大時，時間軸會「跑」過去（地圖和折線一起長）；和上一步一樣就是「停住」。`dc` 不用填 |
| `zones` | 空白 / `Area I` / `Area I;Reserve` / `fill` | 畫哪些分區的灰色邊線；`fill` 是全市那步的灰色深淺填色（含 Area II） |
| `labels` | 分號隔開的 id，例如 `185;123` | 已揭幕、要加名稱的紀念物。id 查 `memorial_ids.csv` |
| `sites` | 分號隔開的 id | 「還沒揭幕或還沒蓋」的位置：畫成虛線空心方塊加斜體名稱。可以用 `memorial_ids.csv` 的 id，或 `sites.csv` 的 id |
| `chart` | `cumulative` / `zones` / `subjects` / `share_by_zone` | 底部的圖 |
| `categories` | 例如 `war` 或 `war;statesmen` | 要上色的主題：`war`、`statesmen`、`arts_sciences`、`society_culture`。和多個上色主題都有關的紀念物，方塊會直條分色 |
| `text` | | 文字卡內容 |

`sites.csv`：還沒蓋的紀念物（GWOT、婦女投票權、榮譽勳章）的位置。座標留空就不畫，請填官方公布的選址。

改完存檔、重新整理頁面即可。用 Excel 編輯時請存成 **CSV UTF-8**。

## 三、資料更新
在 pipeline 資料夾跑完 notebook 後執行 `python build_viz_data.py`，會重新產生 `data/` 裡的 geojson 和 `memorial_ids.csv`（不會動到 steps.csv）。
