import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, posix, resolve } from "node:path";
import { load, type CheerioAPI } from "cheerio";
import type {
  GoDocEntry,
  GoDocIndex,
  GoDocMeta,
  GoDocPages,
  GoDocType,
} from "../lib/go-docs-types";

const DEFAULT_BASE_URL = "http://localhost:6060/pkg/";
const DEFAULT_OUT_DIR = "data/go";
const DEFAULT_CONCURRENCY = 6;
const DEFAULT_MAX_PAGES = 1000;
const SKIP_PATHS = new Set(["runtime/msan/"]);
const SKIP_PATTERNS = [/\/\//];
const RELEASE_RE = /\bgo(\d+\.\d+(?:\.\d+)?(?:[a-z0-9.-]+)?)/i;

interface CliOptions {
  baseUrl: string;
  outDir: string;
  release?: string;
  concurrency: number;
  maxPages: number;
  help: boolean;
}

interface ProcessedPage {
  pagePath: string;
  html: string;
  entries: GoDocEntry[];
  internalUrls: string[];
}

interface RelativeHrefParts {
  pathPart: string;
  suffix: string;
}

function usage(): string {
  return [
    "Usage: vpx ./scripts/sync-go-api.ts [options]",
    "",
    "Crawl a local godoc server and generate DevDocs-style Go API data.",
    "",
    "Options:",
    `  --base-url <url>     godoc base URL (default: ${DEFAULT_BASE_URL})`,
    `  --out <dir>          output directory (default: ${DEFAULT_OUT_DIR})`,
    "  --release <version>  Go release override (auto-detected by default)",
    `  --concurrency <n>    concurrent requests (default: ${DEFAULT_CONCURRENCY})`,
    `  --max-pages <n>      crawl limit (default: ${DEFAULT_MAX_PAGES})`,
    "  --help               show this help",
    "",
    "Environment:",
    "  GODOC_URL, GO_API_OUT, GO_API_RELEASE, GO_API_CONCURRENCY",
    "",
    "Prerequisite: run `godoc -http=127.0.0.1:6060` locally.",
  ].join("\n");
}

function parsePositiveInt(raw: string, name: string): number {
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    baseUrl: process.env.GODOC_URL ?? DEFAULT_BASE_URL,
    outDir: process.env.GO_API_OUT ?? DEFAULT_OUT_DIR,
    release: process.env.GO_API_RELEASE,
    concurrency: process.env.GO_API_CONCURRENCY
      ? parsePositiveInt(process.env.GO_API_CONCURRENCY, "GO_API_CONCURRENCY")
      : DEFAULT_CONCURRENCY,
    maxPages: DEFAULT_MAX_PAGES,
    help: false,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const next = (): string => {
      const value = argv[index + 1];
      if (!value) throw new Error(`Missing value for ${arg}`);
      index += 1;
      return value;
    };

    switch (arg) {
      case "--base-url":
        options.baseUrl = next();
        break;
      case "--out":
        options.outDir = next();
        break;
      case "--release":
        options.release = next();
        break;
      case "--concurrency":
        options.concurrency = parsePositiveInt(next(), "--concurrency");
        break;
      case "--max-pages":
        options.maxPages = parsePositiveInt(next(), "--max-pages");
        break;
      case "--help":
      case "-h":
        options.help = true;
        break;
      default:
        throw new Error(`Unknown option: ${arg}`);
    }
  }

  return options;
}

function normalizeBaseUrl(raw: string): URL {
  const url = new URL(raw);
  if (!url.pathname.endsWith("/")) url.pathname = `${url.pathname}/`;
  url.search = "";
  url.hash = "";
  return url;
}

function normalizePath(path: string): string {
  const lowered = path.toLowerCase();
  if (lowered === ".") return "index";
  if (lowered.endsWith("/")) return `${lowered}index`;
  if (lowered.endsWith(".html")) return lowered.slice(0, -5);
  if (lowered.endsWith(".md")) return lowered.slice(0, -3);
  return lowered;
}

function isRelativeUrlString(value: string): boolean {
  return !/^[^:/?#]+:/.test(value) && !value.startsWith("#") && !value.startsWith("data:");
}

function splitRelativeHref(href: string): RelativeHrefParts {
  const hashIndex = href.indexOf("#");
  const queryIndex = href.indexOf("?");
  let cut = -1;
  if (hashIndex >= 0 && queryIndex >= 0) cut = Math.min(hashIndex, queryIndex);
  else if (hashIndex >= 0) cut = hashIndex;
  else if (queryIndex >= 0) cut = queryIndex;
  if (cut < 0) return { pathPart: href, suffix: "" };
  return { pathPart: href.slice(0, cut), suffix: href.slice(cut) };
}

function normalizeHref(href: string): string {
  const { pathPart, suffix } = splitRelativeHref(href);
  if (!pathPart) return href;
  return `${normalizePath(pathPart)}${suffix}`;
}

function isLocalHost(hostname: string): boolean {
  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    hostname === "::1" ||
    hostname === "[::1]"
  );
}

function isSkippedSubpath(subpath: string): boolean {
  if (SKIP_PATHS.has(subpath.toLowerCase())) return true;
  return SKIP_PATTERNS.some((pattern) => pattern.test(subpath));
}

function relativePath(fromPath: string, toPath: string, search = "", hash = ""): string {
  const baseDir = fromPath.endsWith("/") ? fromPath : `${posix.dirname(fromPath)}/`;
  let result: string;

  if (toPath.endsWith("/")) {
    result = posix.relative(baseDir, toPath);
    if (!result) result = ".";
    else if (result !== ".") result = `${result}/`;
  } else {
    const destDir = `${posix.dirname(toPath)}/`;
    const relativeDir = posix.relative(baseDir, destDir);
    result =
      !relativeDir || relativeDir === "."
        ? posix.basename(toPath)
        : `${relativeDir}/${posix.basename(toPath)}`;
  }

  return `${result}${search}${hash}`;
}

function subpathOf(url: URL, base: URL): string | null {
  if (url.origin !== base.origin) return null;
  const basePath = base.pathname.toLowerCase();
  if (!url.pathname.toLowerCase().startsWith(basePath)) return null;
  return url.pathname.slice(base.pathname.length);
}

function replacePkgDoubleSlash(value: string): string {
  let result = value;
  while (result.includes("/pkg//")) {
    result = result.replace("/pkg//", "/pkg/");
  }
  return result;
}

function normalizeUrls($: CheerioAPI, currentUrl: string): void {
  const attributes: Array<[string, string]> = [
    ["a", "href"],
    ["img", "src"],
    ["iframe", "src"],
  ];

  for (const [tag, attribute] of attributes) {
    $(tag).each((_, node) => {
      const $node = $(node);
      const value = $node.attr(attribute);
      if (value === undefined) return;
      if (value.startsWith("#") || value.startsWith("data:")) return;

      const cleaned = value.trim().replaceAll(" ", "%20");
      try {
        const resolved = new URL(cleaned, currentUrl);
        $node.attr(attribute, replacePkgDoubleSlash(resolved.toString()));
      } catch {
        if (tag !== "iframe") $node.attr(attribute, "#");
      }
    });
  }
}

function internalizeUrls(
  $: CheerioAPI,
  currentUrl: string,
  base: URL,
  collected: Set<string>,
): void {
  const current = new URL(currentUrl);
  const effectivePath = current.pathname;

  $("a").each((_, node) => {
    const $node = $(node);
    const href = $node.attr("href");
    if (!href || !/^[^:/?#]+:/.test(href)) return;

    let url: URL;
    try {
      url = new URL(href);
    } catch {
      return;
    }

    if (url.origin !== base.origin) return;
    if (!url.pathname.toLowerCase().startsWith(base.pathname.toLowerCase())) return;

    let subpath = url.pathname.slice(base.pathname.length);
    if (!subpath.endsWith("/")) subpath = `${subpath}/`;
    if (isSkippedSubpath(subpath)) return;

    const target = new URL(url.toString());
    target.pathname = `${base.pathname}${subpath}`;

    const relative = relativePath(effectivePath, target.pathname, target.search, target.hash);
    $node.attr("href", relative);

    const crawlTarget = new URL(target.toString());
    crawlTarget.hash = "";
    collected.add(crawlTarget.toString());
  });
}

function normalizePaths($: CheerioAPI): void {
  $("a").each((_, node) => {
    const $node = $(node);
    const href = $node.attr("href");
    if (!href || !isRelativeUrlString(href)) return;
    $node.attr("href", normalizeHref(href));
  });
}

function cleanLocalUrls($: CheerioAPI, base: URL): void {
  if (!isLocalHost(base.hostname)) return;

  $("img, iframe").each((_, node) => {
    const $node = $(node);
    const src = $node.attr("src");
    if (!src || !/^[a-z][a-z0-9+.-]*:\/\//i.test(src)) return;
    try {
      const url = new URL(src);
      if (isLocalHost(url.hostname)) $node.remove();
    } catch {
      return;
    }
  });

  $("a").each((_, node) => {
    const $node = $(node);
    const href = $node.attr("href");
    if (!href || !/^[a-z][a-z0-9+.-]*:\/\//i.test(href)) return;
    try {
      const url = new URL(href);
      if (!isLocalHost(url.hostname)) return;
    } catch {
      return;
    }

    const $span = $("<span></span>");
    const attributes = $node.attr();
    if (attributes) {
      for (const [key, value] of Object.entries(attributes)) {
        if (key !== "href") $span.attr(key, value);
      }
    }
    $span.append($node.contents());
    $node.replaceWith($span);
  });
}

function renameElementTo($: CheerioAPI, element: unknown, tagName: string): void {
  const $element = $(element as never);
  const $replacement = $(`<${tagName}></${tagName}>`);
  const attributes = $element.attr();
  if (attributes) $replacement.attr(attributes);
  $replacement.append($element.contents());
  $element.replaceWith($replacement);
}

function cleanGoHtml($: CheerioAPI, rootPage: boolean): void {
  if (rootPage) {
    $("h1").first().text("Go Programming Language");
    $("tr:first-child + tr, th:first-child + th, td:first-child + td").remove();
    $("td + td:empty").each((_, node) => {
      const $node = $(node);
      const $previous = $node.prev();
      $previous.text($previous.text());
    });
  }

  $("#plusone, #nav, .pkgGopher, #footer, .collapsed, .permalink, #pkg-callgraph").remove();

  const wrappers = $("span[style], .toggleVisible, .expanded, div.toggle").toArray();
  for (const wrapper of wrappers) {
    const $wrapper = $(wrapper);
    const id = $wrapper.attr("id");
    if (id) {
      const $firstChild = $wrapper.children().first();
      if ($firstChild.length) $firstChild.attr("id", id);
    }
    $wrapper.before($wrapper.contents());
    $wrapper.remove();
  }

  $("h2 a, h3 a").each((_, node) => {
    const $node = $(node);
    const href = $node.attr("href");
    if (!href || !href.includes("/src/")) return;
    $node.after($("<a></a>").attr({ href, class: "source" }).text("Source"));
    $node.replaceWith($node.contents());
  });

  $("h2, .exampleHeading").each((_, node) => {
    const $node = $(node);
    const innerHtml = $node.html();
    if (innerHtml?.includes("\u25BE")) {
      $node.html(innerHtml.replaceAll("\u25BE", ""));
    }
    const tagName = node.tagName?.toLowerCase() ?? "";
    if (tagName !== "h2") {
      renameElementTo($, node, "h4");
    }
  });

  $("#short-nav, #manual-nav").each((_, node) => {
    const $node = $(node);
    const $ul = $("<ul></ul>");
    const ulAttributes = $node.attr();
    if (ulAttributes) $ul.attr(ulAttributes);

    $node.find("dd").each((__, dd) => {
      const $dd = $(dd);
      const $li = $("<li></li>");
      const liAttributes = $dd.attr();
      if (liAttributes) $li.attr(liAttributes);
      $li.append($dd.contents());
      $ul.append($li);
    });

    $node.replaceWith($ul);
  });

  $(".play").each((_, node) => {
    const $node = $(node);
    const $code = $node.find(".code").first();
    const $pre = $("<pre></pre>");
    const attributes = $node.attr();
    if (attributes) $pre.attr(attributes);
    if ($code.length) $pre.append($code.contents());
    $node.replaceWith($pre);
  });

  $("pre").each((_, node) => {
    const $node = $(node);
    $node.attr("data-language", "go");
    $node.text($node.text());
  });

  $("td[style], ul[style]").removeAttr("style");
  $(".toggleButton[title]").removeAttr("title");
  $(".toggleButton").removeAttr("class");
}

function extractEntries(
  $: CheerioAPI,
  pagePath: string,
  subpath: string,
  rootPage: boolean,
): GoDocEntry[] {
  if (rootPage) {
    return [{ name: "", path: "index", type: "" }];
  }

  const code = $("code").first();
  const importMatch = code.length ? code.text().match(/import "([\w/]+)"/) : null;
  const name = importMatch?.[1] ?? $("h1").first().text().replace("Package ", "").trim();

  const normalizedSubpath = subpath.replace(/^\/+/, "");
  const packageSegment = normalizedSubpath.match(/^[^/]+/)?.[0] ?? "";
  const type =
    packageSegment === "math" || packageSegment === "net"
      ? name.split("/").slice(0, 2).join("/")
      : packageSegment;

  const entries: GoDocEntry[] = [];
  const includeDefault = $("h1 + .pkg-dir").length === 0;
  if (includeDefault && name && type) {
    entries.push({ name, path: pagePath, type });
  }

  const shortPackage = name.split("/").at(-1) ?? name;
  $("#manual-nav a").each((_, node) => {
    const $node = $(node);
    const text = $node.text();
    const href = $node.attr("href");
    if (!href) return;

    let entryName: string | undefined;
    const typeMatch = text.match(/type (\w+)/);
    if (typeMatch) {
      entryName = `${shortPackage}.${typeMatch[1]}`;
    } else {
      const funcMatch = text.match(/func (?:\(.+\) )?(\w+)(?:\(|\[)/);
      if (funcMatch) {
        const functionName = funcMatch[1];
        const methodMatch = href.match(new RegExp(`#(\\w+)\\.${functionName}`));
        entryName = methodMatch
          ? `${shortPackage}.${methodMatch[1]}.${functionName}()`
          : `${shortPackage}.${functionName}()`;
      } else if (text.trim() === "Constants") {
        entryName = `${name} constants`;
      } else if (text.trim() === "Variables") {
        entryName = `${name} variables`;
      }
    }

    if (!entryName || !type) return;
    const fragment = href.startsWith("#") ? href.slice(1) : href;
    entries.push({
      name: entryName,
      path: fragment ? `${pagePath}#${fragment}` : pagePath,
      type,
    });
  });

  return entries;
}

function cleanText(html: string): string {
  const emptyNodes =
    /<(?!td|th|iframe|mspace|mtext|mtd|mrow|mphantom|rect|path|ellipse|line|polyline)(\w+)[^>]*>[ \t\r\n\f\v]*<\/\1>/g;
  let result = html.trim();
  let changed = true;
  while (changed) {
    const next = result.replace(emptyNodes, "");
    changed = next !== result;
    result = next;
  }
  return result;
}

function buildAttribution(currentUrl: string, base: URL): string {
  const publicUrl = currentUrl.replace(base.host, "golang.org");
  return [
    '<div class="_attribution">',
    '<p class="_attribution-p">',
    "&copy; Google, Inc.<br>Licensed under the Creative Commons Attribution License 3.0.<br>",
    `<a href="${publicUrl}" class="_attribution-link">${publicUrl}</a>`,
    "</p>",
    "</div>",
  ].join("");
}

function processPage(rawHtml: string, currentUrl: string, base: URL): ProcessedPage {
  const preparedHtml = rawHtml.replace(
    /<textarea class="code"[^>]*>([\W\w]+?)<\/textarea>/g,
    '<pre class="code">$1</pre>',
  );
  const document = load(preparedHtml);
  const container = document("#page .container").first();
  if (!container.length) {
    throw new Error(`Container "#page .container" not found`);
  }

  const $ = load(container.html() ?? "", null, false);

  $("*")
    .contents()
    .add($.root().contents())
    .filter((_, node) => node.type === "comment")
    .remove();
  $("script, style, link").remove();

  $("*")
    .contents()
    .filter((_, node) => node.type === "text" && !$(node).parents("pre, code, div.prism").length)
    .each((_, node) => {
      if (node.type !== "text") return;
      node.data = node.data.replace(/[ \t\r\n\f\v]+/g, " ");
    });

  normalizeUrls($, currentUrl);

  const current = new URL(currentUrl);
  const subpath = subpathOf(current, base) ?? "";
  const rootPage = subpath === "" || subpath === "/";
  const pagePath = rootPage ? "index" : normalizePath(subpath.replace(/^\/+/, ""));

  const internalUrlSet = new Set<string>();
  internalizeUrls($, currentUrl, base, internalUrlSet);
  normalizePaths($);
  cleanLocalUrls($, base);
  cleanGoHtml($, rootPage);
  const entries = extractEntries($, pagePath, subpath, rootPage);

  const html = `${cleanText($.html())}${buildAttribution(currentUrl, base)}`;

  return {
    pagePath,
    html,
    entries,
    internalUrls: [...internalUrlSet],
  };
}

const SPLIT_INTS = /(?<=\d)\.(?=[\s\d])/;

function casecmp(a: string, b: string): number {
  const lowerA = a.toLowerCase();
  const lowerB = b.toLowerCase();
  if (lowerA < lowerB) return -1;
  if (lowerA > lowerB) return 1;
  return 0;
}

function compareSortValues(a: Array<number | string>, b: Array<number | string>): number {
  for (let index = 0; index < a.length; index += 1) {
    const left = a[index];
    const right = b[index];
    if (typeof left === "number" && typeof right === "number") {
      if (left !== right) return left - right;
    } else {
      const comparison = casecmp(String(left), String(right));
      if (comparison !== 0) return comparison;
    }
  }
  return 0;
}

function sortCompare(a: string, b: string): number {
  const aDigit = a.charCodeAt(0) >= 49 && a.charCodeAt(0) <= 57;
  const bDigit = b.charCodeAt(0) >= 49 && b.charCodeAt(0) <= 57;

  if (aDigit || bDigit) {
    const aSplit = a.split(SPLIT_INTS);
    const bSplit = b.split(SPLIT_INTS);
    if (aSplit.length === 1 && bSplit.length === 1) return casecmp(a, b);
    if (aSplit.length === 1) return 1;
    if (bSplit.length === 1) return -1;

    const aValues: Array<number | string> = aSplit.map((part, index) =>
      index === aSplit.length - 1 ? part : Number.parseInt(part, 10),
    );
    const bValues: Array<number | string> = bSplit.map((part, index) =>
      index === bSplit.length - 1 ? part : Number.parseInt(part, 10),
    );

    while (aValues.length < bValues.length) {
      aValues.splice(aValues.length - 1, 0, 0);
    }
    while (bValues.length < aValues.length) {
      bValues.splice(bValues.length - 1, 0, 0);
    }
    return compareSortValues(aValues, bValues);
  }

  return casecmp(a, b);
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolveSleep) => setTimeout(resolveSleep, milliseconds));
}

function retryDelay(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
    const date = Date.parse(retryAfter);
    if (!Number.isNaN(date)) return Math.max(0, date - Date.now());
  }
  return 250 * 2 ** attempt;
}

async function fetchHtml(url: string, attempts = 3): Promise<string> {
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    try {
      const response = await fetch(url, {
        headers: {
          Accept: "text/html",
          "User-Agent": "GoAtlas/0.1 (DevDocs Go pipeline port)",
        },
        signal: AbortSignal.timeout(30_000),
      });

      if (response.status === 429 || response.status >= 500) {
        if (attempt < attempts - 1) {
          await sleep(retryDelay(attempt, response.headers.get("retry-after")));
          continue;
        }
      }

      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const contentType = response.headers.get("content-type") ?? "";
      if (contentType && !contentType.includes("text/html")) {
        throw new Error(`Unexpected content type: ${contentType}`);
      }
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < attempts - 1) {
        await sleep(250 * 2 ** attempt);
      }
    }
  }

  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

function detectRelease(html: string): string | undefined {
  const versionScript = html.match(/var goVersion = "(go[^"]+)"/);
  if (versionScript) return versionScript[1].replace(/^go/, "");
  const buildVersion = html.match(/Build version (go[^<\s]+)/);
  if (buildVersion) return buildVersion[1].replace(/^go/, "");
  const generic = html.match(RELEASE_RE);
  return generic?.[1];
}

async function writeAtomic(filePath: string, content: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const temporaryPath = `${filePath}.${process.pid}.tmp`;
  await writeFile(temporaryPath, content, "utf8");
  await rename(temporaryPath, filePath);
}

function buildIndex(pages: ProcessedPage[]): { index: GoDocIndex; entryCount: number } {
  const seen = new Set<string>();
  const entries: GoDocEntry[] = [];
  const typeCounts = new Map<string, number>();

  for (const page of pages) {
    for (const entry of page.entries) {
      if (entry.path === "index") continue;
      if (!entry.name || !entry.path || !entry.type) continue;
      const key = JSON.stringify(entry);
      if (seen.has(key)) continue;
      seen.add(key);
      entries.push(entry);
      typeCounts.set(entry.type, (typeCounts.get(entry.type) ?? 0) + 1);
    }
  }

  entries.sort((a, b) => sortCompare(a.name, b.name));
  const types: GoDocType[] = [...typeCounts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => sortCompare(a.name, b.name));

  return { index: { entries, types }, entryCount: entries.length };
}

async function main(): Promise<void> {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(usage());
    return;
  }

  const base = normalizeBaseUrl(options.baseUrl);
  const rootUrl = base.toString();
  const outDir = resolve(process.cwd(), options.outDir);
  const startedAt = Date.now();

  const queue: string[] = [rootUrl];
  const visited = new Set<string>([rootUrl.toLowerCase()]);
  const storedPages: ProcessedPage[] = [];
  const errors: string[] = [];
  let nextIndex = 0;
  let active = 0;
  let fetched = 0;
  let release = options.release;

  const enqueue = (rawUrl: string): void => {
    let url: URL;
    try {
      url = new URL(rawUrl);
    } catch {
      return;
    }
    url.hash = "";
    if (url.origin !== base.origin) return;
    if (!url.pathname.toLowerCase().startsWith(base.pathname.toLowerCase())) return;
    const key = url.toString().toLowerCase();
    if (visited.has(key)) return;
    if (visited.size >= options.maxPages) {
      errors.push(`Page limit ${options.maxPages} reached; skipping ${url.toString()}`);
      return;
    }
    visited.add(key);
    queue.push(url.toString());
  };

  const worker = async (): Promise<void> => {
    while (true) {
      const url = queue[nextIndex];
      if (!url) {
        if (active === 0) return;
        await sleep(10);
        continue;
      }
      nextIndex += 1;
      active += 1;

      try {
        const html = await fetchHtml(url);
        fetched += 1;
        const detectedRelease = detectRelease(html);
        if (detectedRelease && !release) release = detectedRelease;

        const page = processPage(html, url, base);
        if (page.entries.length > 0) storedPages.push(page);
        for (const internalUrl of page.internalUrls) enqueue(internalUrl);

        if (fetched % 25 === 0) {
          console.log(`Fetched ${fetched} pages, queued ${queue.length - nextIndex}...`);
        }
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        errors.push(`${url}: ${message}`);
      } finally {
        active -= 1;
      }
    }
  };

  console.log(`Crawling ${rootUrl} ...`);
  await Promise.all(Array.from({ length: options.concurrency }, () => worker()));

  if (storedPages.length === 0) {
    throw new Error(
      `No documentation pages were generated. Check that godoc is running at ${rootUrl}.`,
    );
  }

  storedPages.sort((a, b) => (a.pagePath < b.pagePath ? -1 : a.pagePath > b.pagePath ? 1 : 0));

  const pages: GoDocPages = {};
  for (const page of storedPages) {
    pages[page.pagePath] = page.html;
  }

  const { index, entryCount } = buildIndex(storedPages);
  const pagesJson = JSON.stringify(pages);
  const dbSize = Buffer.byteLength(pagesJson, "utf8");
  const resolvedRelease = release ?? "unknown";

  const meta: GoDocMeta = {
    name: "Go",
    slug: "go",
    type: "go",
    release: resolvedRelease,
    links: {
      home: "https://golang.org/",
      code: "https://go.googlesource.com/go",
    },
    mtime: Math.floor(Date.now() / 1000),
    db_size: dbSize,
  };

  await writeAtomic(resolve(outDir, "index.json"), JSON.stringify(index));
  await writeAtomic(resolve(outDir, "pages.json"), pagesJson);
  await writeAtomic(resolve(outDir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);

  const duration = ((Date.now() - startedAt) / 1000).toFixed(1);
  console.log(`\nGo API sync complete in ${duration}s`);
  console.log(`  godoc:   ${rootUrl}`);
  console.log(`  release: go${meta.release}`);
  console.log(`  pages:   ${storedPages.length} stored (${fetched} fetched)`);
  console.log(`  entries: ${entryCount}`);
  console.log(`  types:   ${index.types.length}`);
  console.log(`  database: ${(dbSize / 1024 / 1024).toFixed(2)} MB`);
  console.log(`  output:  ${outDir}`);

  if (errors.length > 0) {
    console.warn(`\n${errors.length} warning(s):`);
    for (const error of errors.slice(0, 20)) console.warn(`  - ${error}`);
    if (errors.length > 20) console.warn(`  ... and ${errors.length - 20} more`);
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
