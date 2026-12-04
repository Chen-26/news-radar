const domestic = "https://www.chinanews.com.cn/rss/";
const china = (id, name, tag, file) => ({
  id, name, tag, publisher: "中国新闻网", home: "https://www.chinanews.com.cn/",
  urls: [domestic + file + ".xml", "https://www.chinanews.com/rss/" + file + ".xml"],
});

const feeds = {
  domestic: [
    china("policy", "中国新闻网 · 时政", "时政", "china"),
    china("finance", "中国新闻网 · 财经", "财经", "finance"),
    china("society", "中国新闻网 · 社会", "社会", "society"),
  ],
  global: [
    china("world", "中国新闻网 · 国际", "国际", "world"),
    { id: "un", name: "联合国新闻", publisher: "联合国新闻", tag: "联合国", home: "https://news.un.org/zh/", urls: ["https://news.un.org/feed/subscribe/zh/news/all/rss.xml"] },
    { id: "bbc", name: "BBC News · World", publisher: "BBC News", tag: "国际", home: "https://www.bbc.com/news/world", urls: ["https://feeds.bbci.co.uk/news/world/rss.xml"] },
    { id: "bbc-business", name: "BBC News · Business", publisher: "BBC News", tag: "财经", home: "https://www.bbc.com/news/business", urls: ["https://feeds.bbci.co.uk/news/business/rss.xml"] },
  ],
};

const entities = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…" };
const decodeEntities = value => value.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, code) => {
  if (!code.startsWith("#")) return entities[code] ?? match;
  const point = code[1].toLowerCase() === "x" ? Number.parseInt(code.slice(2), 16) : Number(code.slice(1));
  return point > 0 && point <= 0x10ffff ? String.fromCodePoint(point) : match;
});

function clean(value) {
  return decodeEntities(decodeEntities(value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1"))
    .replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
}

function field(block, names) {
  for (const name of names) {
    const match = block.match(new RegExp("<" + name + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + name + ">", "i"));
    if (match && clean(match[1])) return clean(match[1]);
  }
  return "";
}

function parseFeed(xml, source) {
  const articles = [];
  for (const match of xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)) {
    const item = match[2];
    const title = field(item, ["title"]);
    const atomLinks = [...item.matchAll(/<link\b[^>]*>/gi)];
    const alternate = atomLinks.find(link => /\brel=["']alternate["']/i.test(link[0])) ?? atomLinks[0];
    const href = alternate?.[0].match(/\bhref=["']([^"']+)["']/i)?.[1];
    const rawLink = field(item, ["link"]) || (href && decodeEntities(href));
    if (!title || !rawLink) continue;
    let url;
    try {
      url = new URL(rawLink, source.home);
      if (!["http:", "https:"].includes(url.protocol)) continue;
      url.hash = "";
      for (const key of [...url.searchParams.keys()]) {
        if (key.startsWith("utm_") || key === "at_medium" || key === "at_campaign") url.searchParams.delete(key);
      }
    } catch {
      continue;
    }
    const timeText = field(item, ["pubDate", "published", "dc:date", "updated"]);
    const localTime = timeText.match(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(?::\d{2})?$/)
      ? timeText.replace(" ", "T") + "+08:00" : timeText;
    const time = Date.parse(localTime);
    const description = field(item, ["description", "summary"]);
    articles.push({ title, url: url.href, publishedAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
      description: description === title ? "" : Array.from(description).slice(0, 160).join(""),
      tag: source.tag, source: source.publisher });
    if (articles.length >= 35) break;
  }
  return articles;
}

async function readSource(source) {
  for (const url of source.urls) {
    try {
      const response = await fetch(url, {
        headers: { accept: "application/rss+xml, application/atom+xml, application/xml, text/xml, */*" },
        signal: AbortSignal.timeout(4300),
      });
      if (!response.ok) continue;
      const bytes = await response.arrayBuffer();
      const opening = new TextDecoder().decode(bytes.slice(0, 250));
      const encoding = opening.match(/encoding=["']([^"']+)/i)?.[1]
        ?? response.headers.get("content-type")?.match(/charset=([^;\s]+)/i)?.[1] ?? "utf-8";
      let xml;
      try {
        xml = new TextDecoder(/gb2312|gbk|gb18030/i.test(encoding) ? "gb18030" : encoding).decode(bytes);
      } catch {
        xml = new TextDecoder().decode(bytes);
      }
      if (!/<(?:rss|feed|rdf:RDF)(?:\s|>)/i.test(xml)) continue;
      const items = parseFeed(xml, source);
      if (items.length) return { ...source, ok: true, items };
    } catch {
      // Try the next address for this channel.
    }
  }
  return { ...source, ok: false, items: [] };
}

function combine(results) {
  const seenUrls = new Set();
  const seenTitles = new Set();
  return results.flatMap(result => result.items)
    .sort((first, second) => (Date.parse(second.publishedAt) || 0) - (Date.parse(first.publishedAt) || 0))
    .filter(article => {
      const title = article.title.normalize("NFKC").toLowerCase();
      if (seenUrls.has(article.url) || seenTitles.has(title)) return false;
      seenUrls.add(article.url);
      seenTitles.add(title);
      return true;
    });
}

const contentTypes = { "/": "text/html", "/app.js": "text/javascript", "/styles.css": "text/css" };

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api/news") {
      const region = url.searchParams.get("region");
      if (!Object.hasOwn(feeds, region ?? "")) {
        return Response.json({ error: "无效的新闻板块" }, { status: 400 });
      }

      const cache = globalThis.caches?.default;
      const cacheKey = new Request(url.origin + "/api/news?region=" + region);
      const skipCache = url.searchParams.has("refresh");
      if (cache && !skipCache) {
        const cached = await cache.match(cacheKey).catch(() => null);
        if (cached) return cached;
      }

      const results = await Promise.all(feeds[region].map(readSource));
      const articles = combine(results);
      const response = Response.json({
        checkedAt: new Date().toISOString(),
        sources: results.map(({ id, name, home, ok, items }) => ({ id, name, home, ok, count: items.length })),
        items: articles,
      }, { status: articles.length ? 200 : 503, headers: { "Cache-Control": articles.length ? "public, max-age=45" : "no-store" } });

      if (cache && articles.length && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(() => {}));
      return response;
    }

    if (Object.hasOwn(contentTypes, url.pathname)) {
      return new Response(assets[url.pathname], {
        headers: { "Content-Type": contentTypes[url.pathname] + "; charset=utf-8", "Cache-Control": "no-cache",
          "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin" },
      });
    }
    return new Response("页面不存在", { status: 404 });
  },
};
