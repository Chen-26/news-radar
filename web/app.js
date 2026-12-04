const icons = {
  signal: '<path d="M4 17l5-6 4 3 6-8"/><path d="M15 6h4v4"/><path d="M5 20h14" opacity=".45"/>',
  flag: '<path d="M5 21V4m0 1c5-4 9 4 14 0v11c-5 4-9-4-14 0"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  history: '<path d="M3 12a9 9 0 1 1 2.6 6.4M3 12V7m0 5h5m4-5v5l3 2"/>',
  timer: '<circle cx="12" cy="13" r="8"/><path d="M9 2h6m-3 7v4m6-7 2-2"/>',
  refresh: '<path d="M20 8a8 8 0 0 0-14-2L3 9m0-5v5h5m-4 7a8 8 0 0 0 14 2l3-3m0 5v-5h-5"/>',
  rss: '<path d="M4 5a15 15 0 0 1 15 15M4 11a9 9 0 0 1 9 9"/><circle cx="5.5" cy="18.5" r="1.5" fill="currentColor" stroke="none"/>',
  sort: '<path d="M4 6h10M4 11h7m-7 5h4m8-8v11m-3-3 3 3 3-3"/>',
  link: '<path d="M13 5h6v6m0-6-8 8m7 0v6H5V6h6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  file: '<rect x="5" y="4" width="14" height="16" rx="2"/><path d="M8 8h8m-8 4h8m-8 4h5"/>',
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true">' + icons[name] + '</svg>';
document.querySelectorAll("[data-icon]").forEach(element => { element.innerHTML = icon(element.dataset.icon); });
const get = id => document.getElementById(id);
const snapshotBase = document.querySelector('meta[name="news-snapshot-base"]')?.content;
const updateInterval = 5 * 60 * 1000;
const pageSize = 10;
const recordsKey = "news-radar-v1-";
const config = {
  domestic: {
    title: "国内消息",
    subtitle: "追踪中国时政、财经动态与社会要闻。",
    tags: ["全部", "时政", "财经", "社会"],
    sources: [
      ["policy", "中国新闻网 · 时政", "https://www.chinanews.com.cn/"],
      ["finance", "中国新闻网 · 财经", "https://www.chinanews.com.cn/"],
      ["society", "中国新闻网 · 社会", "https://www.chinanews.com.cn/"],
    ],
  },
  global: {
    title: "全球消息",
    subtitle: "关注国际要闻、全球财经与联合国动态。",
    tags: ["全部", "国际", "财经", "联合国"],
    sources: [
      ["world", "中国新闻网 · 国际", "https://www.chinanews.com.cn/"],
      ["un", "联合国新闻", "https://news.un.org/zh/"],
      ["bbc", "BBC News · World", "https://www.bbc.com/news/world"],
      ["bbc-business", "BBC News · Business", "https://www.bbc.com/news/business"],
    ],
  },
};

function createState(regionName) {
  let snapshot = null;
  try {
    snapshot = JSON.parse(localStorage.getItem(recordsKey + regionName));
  } catch {}
  return {
    items: Array.isArray(snapshot?.items) ? snapshot.items : [],
    sources: config[regionName].sources.map(([id, name, home]) => ({ id, name, home, ok: null, count: 0 })),
    events: [],
    updatedAt: snapshot?.updatedAt ?? null,
    tag: "全部", limit: pageSize, pending: false, checked: false, notice: "", deadline: Date.now() + updateInterval,
  };
}

const regions = Object.fromEntries(Object.keys(config).map(name => [name, createState(name)]));
let region = location.hash === "#global" ? "global" : "domestic";
const shanghai = { timeZone: "Asia/Shanghai" };
const secondFormat = new Intl.DateTimeFormat("en-GB", { ...shanghai, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
const minuteFormat = new Intl.DateTimeFormat("en-GB", { ...shanghai, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dateFormat = new Intl.DateTimeFormat("zh-CN", { ...shanghai, year: "numeric", month: "long", day: "numeric" });
const prettyTime = (value, formatter = secondFormat) => value && Number.isFinite(new Date(value).getTime()) ? formatter.format(new Date(value)) : "—";

function element(name, className, text) {
  const node = document.createElement(name);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function linkTo(url, text, className) {
  const link = element("a", className, text);
  try {
    const safeUrl = new URL(url);
    if (["http:", "https:"].includes(safeUrl.protocol)) link.href = safeUrl.href;
  } catch {}
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function updateClock() {
  const now = Date.now();
  const state = regions[region];
  get("clock").dateTime = new Date(now).toISOString();
  get("clock").textContent = prettyTime(now);
  const remaining = Math.max(0, Math.ceil((state.deadline - now) / 1000));
  const countdown = String(Math.floor(remaining / 60)).padStart(2, "0") + ":" + String(remaining % 60).padStart(2, "0");
  get("countdown").textContent = countdown;
  const status = get("network");
  status.textContent = navigator.onLine ? "已联网" : "网络离线";
  status.parentElement.classList.toggle("offline", !navigator.onLine);
}

function renderFilters() {
  const state = regions[region];
  get("filters").replaceChildren(...config[region].tags.map(tag => {
    const button = element("button", "", tag);
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.tag === tag));
    button.onclick = () => {
      state.tag = tag;
      state.limit = pageSize;
      for (const filter of get("filters").children) filter.setAttribute("aria-pressed", String(filter === button));
      renderFeed();
    };
    return button;
  }));
}

function renderFeed() {
  const state = regions[region];
  const items = state.tag === "全部" ? state.items : state.items.filter(item => item.tag === state.tag);
  const feed = get("feed");
  feed.replaceChildren();
  get("feed-count").textContent = state.items.length || state.checked ? items.length + " 条新闻" : "";
  get("more-wrap").hidden = items.length <= state.limit;
  if (!items.length) {
    if (!state.items.length && !state.checked) {
      const skeleton = Array.from({ length: 5 }, () => {
        const row = element("div", "skeleton");
        row.setAttribute("aria-hidden", "true");
        row.innerHTML = '<span style="--size:65%"></span><span style="--size:27%"></span>';
        return row;
      });
      feed.append(...skeleton);
      return;
    }
    const empty = element("div", "empty");
    const symbol = element("span");
    symbol.dataset.icon = "file";
    symbol.innerHTML = icon("file");
    empty.append(symbol, element("h3", "", state.notice && !state.items.length ? "暂时无法获取新闻" : "暂无该分类新闻"),
      element("p", "", !state.items.length ? "可以点击「立即刷新」重新连接新闻源。" : "切换其他分类查看，或等待下次自动刷新。"));
    feed.append(empty);
    return;
  }

  let group = null;
  let previousDate = null;
  for (const [index, item] of items.slice(0, state.limit).entries()) {
    const date = item.publishedAt ? prettyTime(item.publishedAt, dateFormat) : "时间未标注";
    if (date !== previousDate) {
      group = element("ul", "news-list");
      feed.append(element("div", "feed-date", date), group);
      previousDate = date;
    }
    const row = element("li", index === 0 ? "news-row lead" : "news-row");
    const time = element("time", "", prettyTime(item.publishedAt, minuteFormat));
    if (item.publishedAt) time.dateTime = item.publishedAt;
    const timeBox = element("div", "news-time");
    timeBox.append(element("span", "dot"), time);
    const block = element("div");
    const title = linkTo(item.url, item.title, "news-title");
    const meta = element("div", "news-meta");
    const tones = { 财经: " finance", 社会: " society", 联合国: " un" };
    meta.append(element("span", "tag" + (tones[item.tag] ?? ""), item.tag), element("span", "", item.source));
    block.append(title, meta);
    const external = element("span", "external");
    external.innerHTML = icon("link");
    row.append(timeBox, block, external);
    group.append(row);
  }
}

function renderSidebar() {
  const state = regions[region];
  const count = state.sources.filter(source => source.ok === true).length;
  get("source-total").textContent = count + " / " + state.sources.length;
  get("sources").replaceChildren(...state.sources.map(source => {
    const row = element("li", "source-row");
    const type = source.id.startsWith("bbc") ? "bbc" : source.id === "un" ? "un" : "";
    const mark = element("span", "source-mark " + type, type === "bbc" ? "BBC" : type === "un" ? "UN" : "中新");
    mark.setAttribute("aria-hidden", "true");
    const status = element("span", "source-state " + (source.ok === true ? "good" : source.ok === false ? "bad" : ""));
    status.append(element("span", "dot"), element("span", "", source.ok === true ? "正常" : source.ok === false ? "暂不可用" : "待检测"));
    row.append(mark, linkTo(source.home, source.name), status);
    return row;
  }));
  get("history").replaceChildren(...(state.events.length ? state.events.map(event => {
    const row = element("li", "event");
    const details = element("div");
    details.append(element("strong", "", event.title), element("small", "", event.detail));
    const time = element("time", "", prettyTime(event.at));
    time.dateTime = event.at;
    row.append(element("span", "dot" + (event.warning ? " warning" : "")), details, time);
    return row;
  }) : [element("li", "pending-record", "等待首次更新")]));
}

function renderState() {
  const state = regions[region];
  get("last-update").textContent = state.updatedAt ? prettyTime(state.updatedAt) : "--:--:--";
  if (state.updatedAt) {
    get("last-update").dateTime = state.updatedAt;
    get("last-update").title = prettyTime(state.updatedAt, dateFormat) + " " + prettyTime(state.updatedAt);
  } else {
    get("last-update").removeAttribute("datetime");
    get("last-update").removeAttribute("title");
  }
  get("refresh").disabled = state.pending;
  get("refresh-label").textContent = state.pending ? "刷新中" : "立即刷新";
  document.querySelector(".feed-panel").setAttribute("aria-busy", String(state.pending));
  get("notice").hidden = !state.notice;
  get("notice").textContent = state.notice;
  updateClock();
  renderSidebar();
}

async function refresh(name, reason) {
  const state = regions[name];
  if (state.pending) return;
  state.pending = true;
  state.deadline = Date.now() + updateInterval;
  if (name === region) renderState();
  const reasonLabel = { initial: "首次同步", manual: "手动刷新", auto: "自动刷新" }[reason];
  try {
    const url = snapshotBase
      ? snapshotBase + name + ".json?check=" + Date.now()
      : "/api/news?region=" + name + (reason === "manual" ? "&refresh=1" : "");
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(16000) });
    const data = await response.json();
    if (Array.isArray(data.sources)) state.sources = data.sources;
    if (!response.ok || !Array.isArray(data.items) || !data.items.length) throw new Error("No news available");
    const available = state.sources.filter(source => source.ok).length;
    const partial = available < state.sources.length;
    state.items = data.items;
    state.updatedAt = data.checkedAt || new Date().toISOString();
    state.notice = data.stale ? "本次新闻抓取失败，当前显示上次成功获取的新闻。" : partial ? "部分新闻源暂不可用，已显示其余渠道的最新内容。" : "";
    state.events.unshift({
      title: reasonLabel + (data.stale ? " · 保留缓存" : partial ? " · 部分成功" : "成功"), detail: "取得 " + data.items.length + " 条新闻",
      at: state.updatedAt, warning: partial,
    });
    try {
      localStorage.setItem(recordsKey + name, JSON.stringify({ items: state.items, updatedAt: state.updatedAt }));
    } catch {}
  } catch {
    if (state.sources.every(source => source.ok !== false)) {
      state.sources = state.sources.map(source => ({ ...source, ok: null }));
    }
    state.notice = state.items.length ? "本次刷新失败，当前显示上次成功获取的新闻。" : "当前无法连接新闻源，系统将在下次自动刷新时重试。";
    state.events.unshift({
      title: reasonLabel + "失败", detail: state.items.length ? "保留上次新闻" : "等待重试",
      at: new Date().toISOString(), warning: true,
    });
  } finally {
    state.pending = false;
    state.checked = true;
    state.events.length = Math.min(state.events.length, 4);
    if (name === region) {
      renderState();
      renderFeed();
      get("announcement").textContent = state.notice || "已更新 " + state.items.length + " 条新闻";
    }
  }
}

function switchRegion() {
  region = location.hash === "#global" ? "global" : "domestic";
  for (const button of document.querySelectorAll("[data-region]")) {
    if (button.dataset.region === region) button.setAttribute("aria-current", "page");
    else button.removeAttribute("aria-current");
  }
  get("region-title").textContent = config[region].title;
  get("region-desc").textContent = config[region].subtitle;
  document.title = config[region].title + " · 新闻雷达";
  renderFilters();
  renderState();
  renderFeed();
  drawMap();
  const state = regions[region];
  if (!state.checked && !state.pending) refresh(region, "initial");
  else if (Date.now() >= state.deadline) refresh(region, "auto");
}

const land = [
  [[-165,62],[-145,72],[-109,72],[-89,82],[-60,70],[-62,54],[-80,50],[-65,45],[-79,31],[-96,19],[-88,15],[-83,9],[-92,15],[-111,22],[-127,48],[-150,60],[-165,54]],
  [[-81,10],[-62,12],[-48,5],[-34,-6],[-45,-22],[-54,-29],[-64,-53],[-72,-49],[-73,-31],[-81,-8]],
  [[-72,60],[-57,79],[-34,83],[-17,73],[-41,62]],
  [[-10,37],[-10,49],[2,51],[7,59],[16,71],[28,72],[40,62],[61,69],[83,75],[111,76],[140,71],[176,65],[165,57],[145,58],[138,48],[125,43],[117,33],[121,23],[106,9],[102,19],[97,9],[92,24],[79,9],[72,20],[69,25],[56,25],[52,16],[45,12],[38,22],[36,33],[40,39],[29,35],[17,41],[9,39],[4,42],[-5,36]],
  [[-17,26],[-8,35],[12,37],[31,31],[42,15],[51,11],[42,-1],[35,-15],[28,-32],[18,-35],[11,-27],[8,-13],[-6,3],[-16,10]],
  [[43,-13],[50,-12],[49,-23],[44,-26]],
  [[96,5],[105,5],[112,-2],[121,-4],[132,-7],[139,-5],[150,-9],[146,-11],[113,-9],[102,-5]],
  [[114,-22],[125,-15],[137,-12],[145,-16],[153,-26],[152,-36],[141,-40],[133,-33],[116,-34]],
  [[136,34],[142,42],[145,44],[143,36],[139,32]],
  [[169,-36],[178,-36],[175,-44],[166,-47]],
  [[-10,51],[-6,59],[0,56],[-2,50]],
];
const canvas = get("map");
function drawMap() {
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(rect.width * ratio);
  canvas.height = Math.round(rect.height * ratio);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(ratio, ratio);
  const w = rect.width;
  const h = rect.height;
  const worldW = Math.max(w * .95, h * 2.56);
  const worldH = h * 1.11;
  const startX = w - worldW - 15;
  const startY = -h * .06;
  const project = ([lon, lat]) => [startX + (lon + 180) / 360 * worldW, startY + (85 - lat) / 145 * worldH];
  const shape = new Path2D();
  for (const polygon of land) {
    const [first, ...rest] = polygon.map(project);
    shape.moveTo(...first);
    rest.forEach(point => shape.lineTo(...point));
    shape.closePath();
  }
  for (let y = 2; y < h; y += 4.8) {
    for (let x = 0; x < w; x += 4.8) {
      // Path hit testing uses canvas pixels, including the high-DPI transform.
      if (!ctx.isPointInPath(shape, x * ratio, y * ratio)) continue;
      ctx.fillStyle = x > w * .63 ? "rgba(117,149,179,.43)" : "rgba(117,149,179,.30)";
      ctx.fillRect(x, y, 1.7, 1.7);
    }
  }
  const points = region === "domestic" ? [[116.4,39.9],[121.5,31.2],[113.3,23.1],[104.1,30.6]] : [[116.4,39.9],[-74,40.7],[-.13,51.5],[139.7,35.7],[151.2,-33.9]];
  const [primary, ...others] = points.map(project);
  for (const point of others) {
    ctx.beginPath();
    ctx.moveTo(...primary);
    ctx.quadraticCurveTo((primary[0] + point[0]) / 2, Math.min(primary[1], point[1]) - (region === "global" ? 32 : 15), ...point);
    ctx.strokeStyle = "rgba(245,190,98,.27)";
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  points.map(project).forEach(([x, y], index) => {
    for (const radius of index === 0 ? [7, 14, 23] : [6]) {
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(245,190,98," + (radius > 15 ? ".21" : ".42") + ")";
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.fillStyle = "#f5be62";
    ctx.arc(x, y, index === 0 ? 3.5 : 2, 0, Math.PI * 2);
    ctx.fill();
  });
}

document.querySelectorAll("[data-region]").forEach(button => {
  button.addEventListener("click", () => {
    if (region !== button.dataset.region) location.hash = "#" + button.dataset.region;
  });
});
get("refresh").addEventListener("click", () => refresh(region, "manual"));
get("more").addEventListener("click", () => {
  const state = regions[region];
  const previousLimit = state.limit;
  state.limit += pageSize;
  renderFeed();
  get("feed").querySelectorAll(".news-title")[previousLimit]?.focus();
});
window.addEventListener("hashchange", switchRegion);
window.addEventListener("online", () => {
  updateClock();
  if (regions[region].notice) refresh(region, "auto");
});
window.addEventListener("offline", updateClock);
const tick = () => {
  updateClock();
  for (const [name, state] of Object.entries(regions)) {
    if (state.checked && Date.now() >= state.deadline) refresh(name, "auto");
  }
};
document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
setInterval(tick, 1000);
new ResizeObserver(drawMap).observe(canvas);
switchRegion();
for (const name of Object.keys(regions)) {
  if (name !== region) refresh(name, 'initial');
}
