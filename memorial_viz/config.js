// ============================================================
// 你要改的設定都在這個檔案
// ============================================================
window.CONFIG = {
  // 1. Mapbox public token（pk. 開頭）。到 account.mapbox.com → Tokens 複製。
  //    記得在 token 設定裡把 URL restrictions 限定成 CNS 的網域。
  MAPBOX_TOKEN: 'pk.eyJ1Ijoic2FtbXkwNjYiLCJhIjoiY214ZjExMGM3MDFhZzJ6cTZ0bXoweWp6cyJ9.xbwno9BOda6b6tMMKdUhdg',

  // 2. 你在 Studio 做的 style。Studio → Share → Style URL。
  STYLE_URL: 'mapbox://styles/sammy066/cmxcm5cp8017901s5c2bz3z7e',

  // 3. 兩個鎖定的視角。用 ?debug 打開頁面，拖到想要的位置，
  //    右上角會顯示目前的 center / zoom / bearing，複製貼到這裡。
  VIEWS: {
    mall: { center: [-77.0365, 38.8895], zoom: 14.2, bearing: 0, pitch: 0 },
    dc:   { center: [-77.0200, 38.9000], zoom: 11.6, bearing: 0, pitch: 0 },
  },
  // 手機（寬度 < 700px）用的視角；不填就用上面的
  VIEWS_MOBILE: {
    mall: { center: [-77.0400, 38.8895], zoom: 13.0 },
    dc:   { center: [-77.0200, 38.9000], zoom: 10.4 },
  },

  // 4. 顏色
  COLORS: {
    memorialFill:   '#ebbaa2',   // 已經發生的紀念物（你的 mockup）
    memorialStroke: '#e2662a',
    areaOpacity: 1,
    inactive:       '#d4d4d4',   // 類別段落中，還沒講到的類別
    zoneLine:       '#8a8a8a',
    reserveLine:    '#f2b705',   // Reserve 的邊線：黃色、較粗
    reserveLineWidth: 3,
    zoneFill: { 'Reserve': '#6f6f6f', 'Area I': '#a8a8a8', 'Area II': '#dcdcdc' },
    // 主題顏色：取自你附的都市設計圖（藍綠色調高了彩度），已用色盲檢查（validate_palette.js）驗過相鄰配對。
    // 注意：紅褐和綠色對紅綠色盲不易區分，所以建議一次只亮一個主題（目前 steps.csv 就是這樣）。
    subject: {
      war:             '#bd5e38',
      statesmen:       '#00809a',
      international:   '#c8962e',   // 黃色（赭黃）
      arts_sciences:   '#9c6bb3',   // 原本的赭黃讓給「其他國家」，改成紫色
      society_culture: '#4f8a35',
    },
    text:      '#1a1a1a',
    textMuted: '#6b6b6b',
  },

  // 主題在圖表與圖例上的名稱（一座紀念物可以同時和多個主題有關）
  SUBJECT_LABELS: {
    war: 'War',
    statesmen: 'Statesmen',
    international: 'Ties with other countries',
    arts_sciences: 'Arts and sciences',
    society_culture: 'Society and culture',
  },
  // 每個主題包含哪些 NCPC 標籤（顯示在長條圖下方的註解）
  SUBJECT_THEMES: {
    war: 'Military, Civil War, World War I, World War II, War of 1812, Spanish-American War, American Revolution and Military Leaders',
    statesmen: 'Statesmanship and American Presidents',
    international: 'The World and Foreign Gifts',
  },
  ZONE_LABELS: { 'Reserve': 'Reserve', 'Area I': 'Area I', 'Area II': 'Area II (rest of the city)' },

  // 時間軸「跑」的速度：每一年幾毫秒（上下限見 main.js）
  MS_PER_YEAR: 45,

  // Mapbox Standard 底圖的設定（會覆蓋 Studio 的設定）。要恢復某一項就改成 true 或刪掉那行。
  BASEMAP_CONFIG: {
    theme: 'monochrome',
    showPointOfInterestLabels: false,
    showLandmarkIcons: false,
    showLandmarkIconLabels: false,
    showTransitLabels: false,
    show3dObjects: false,
    show3dBuildings: false,
    show3dTrees: false,
    show3dLandmarks: false,
  },

  // 常駐名稱：在 Mall 的步驟裡，方塊一出現名稱就跟著出現，之後不會消失（id 查 data/memorial_ids.csv）
  // 123 Washington Monument、68 Lincoln Memorial、54 Thomas Jefferson Memorial、119 Vietnam Veterans Memorial
  // 17 District of Columbia World War Memorial、57 Commodore John Paul Jones
  PERSISTENT_LABELS: ['123', '68', '54', '119', '17', '57'],

  SQUARE_PX: 9,          // 方塊邊長
  FALLBACK_IMAGE: 'fallback.png',   // 地圖無法載入時顯示的靜態圖
};
