import { readFile, stat } from "node:fs/promises";
import path from "node:path";
import { decodeHTML } from "entities";
import hljs from "highlight.js/lib/core";
import go from "highlight.js/lib/languages/go";
import type {
  GoDocEntry,
  GoDocIndex,
  GoLibrary,
  GoDocKind,
  GoDocMeta,
  GoDocPages,
  GoEntriesResponse,
  GoPageResponse,
  GoEntryKind,
} from "./go-docs-types";
import { packagePathFromPage, entryKind, GO_ENTRY_KINDS } from "./go-docs-utils";

hljs.registerLanguage("go", go);

function highlightGoBlocks(html: string): string {
  return html.replace(
    /(<pre(?: class="code")? data-language="go">)([^<]*)<\/pre>/g,
    (_, opening: string, source: string) => {
      const { value } = hljs.highlight(decodeHTML(source), { language: "go" });
      return `${opening}<code class="language-go">${value}</code></pre>`;
    },
  );
}

const DATA_DIR = path.join(process.cwd(), "data", "go");
const DEFAULT_LIMIT = 80;
const MAX_LIMIT = 200;

const fileCache = new Map<string, { mtimeMs: number; value: Promise<unknown> }>();

function isErrnoException(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error && "code" in error;
}

async function readJsonFile<T>(filename: string): Promise<T | null> {
  const filePath = path.join(DATA_DIR, filename);
  try {
    const fileStat = await stat(filePath);
    const cached = fileCache.get(filePath);
    if (cached && cached.mtimeMs === fileStat.mtimeMs) {
      return (await cached.value) as T;
    }
    const value = readFile(filePath, "utf8").then((content) => JSON.parse(content) as T);
    fileCache.set(filePath, { mtimeMs: fileStat.mtimeMs, value });
    return await value;
  } catch (error) {
    if (isErrnoException(error) && error.code === "ENOENT") {
      fileCache.delete(filePath);
      return null;
    }
    throw error;
  }
}

export function getGoMeta(): Promise<GoDocMeta | null> {
  return readJsonFile<GoDocMeta>("meta.json");
}

export async function getGoIndex(): Promise<GoDocIndex | null> {
  const index = await readJsonFile<GoDocIndex>("index.json");
  if (!index) return null;
  return {
    ...index,
    entries: index.entries.map((entry) => {
      const kind = entryKind(entry);
      const name = kind === "package" ? packagePathFromPage(entry.path) : entry.name;
      return { ...entry, kind, name };
    }),
  };
}

function libraryDescription(html?: string): string | undefined {
  const paragraph = html?.match(/<p>([\s\S]*?)<\/p>/i)?.[1];
  if (!paragraph) return;
  const text = paragraph
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!/^(?:Package \w+|The \w+ package)\b/i.test(text)) return;
  return text.split(/(?<=\.)\s+/, 1)[0];
}

export async function getGoLibraries(entries: GoDocEntry[]): Promise<GoLibrary[]> {
  const pages = await getGoPages();
  const groups = new Map<string, GoDocEntry[]>();
  for (const entry of entries) {
    if (entryKind(entry) !== "package") continue;
    const library = entry.name.split("/")[0];
    if (!library) continue;
    const packages = groups.get(library) ?? [];
    packages.push(entry);
    groups.set(library, packages);
  }
  return Array.from(groups, ([name, packages]) => ({
    name,
    description: libraryDescription(pages?.[`${name}/index`]),
    packages: packages.sort((left, right) => left.name.localeCompare(right.name)),
  })).sort((left, right) => left.name.localeCompare(right.name));
}

export function getGoPages(): Promise<GoDocPages | null> {
  return readJsonFile<GoDocPages>("pages.json");
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function scoreEntry(entry: GoDocEntry, query: string): number {
  const name = entry.name.toLowerCase();
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  const lastSegment = name.split(".").at(-1) ?? name;
  if (lastSegment.startsWith(query)) return 2;
  if (name.includes(query)) return 3;
  return 4;
}

function countPackages(entries: GoDocEntry[]): number {
  const packages = new Set<string>();
  for (const entry of entries) {
    const [pagePath] = entry.path.split("#");
    if (pagePath) packages.add(pagePath);
  }
  return packages.size;
}

export interface GoEntriesQuery {
  q?: string;
  type?: string;
  kind?: string;
  page?: number;
  limit?: number;
}

const EMPTY_META: GoEntriesResponse["meta"] = {
  name: "Go",
  release: "unavailable",
  mtime: 0,
};

export async function queryGoEntries(query: GoEntriesQuery = {}): Promise<GoEntriesResponse> {
  const [meta, index] = await Promise.all([getGoMeta(), getGoIndex()]);
  const limit = clamp(
    Number.isFinite(query.limit) ? Math.floor(query.limit ?? DEFAULT_LIMIT) : DEFAULT_LIMIT,
    1,
    MAX_LIMIT,
  );

  if (!meta || !index) {
    return {
      entries: [],
      total: 0,
      page: 1,
      limit,
      totalPages: 0,
      types: [],
      kinds: [],
      meta: EMPTY_META,
      stats: { entries: 0, packages: 0, types: 0 },
      available: false,
    };
  }

  const normalizedQuery = (query.q ?? "").trim().toLowerCase();
  const normalizedType = (query.type ?? "").trim();
  const normalizedKind = (query.kind ?? "").trim();
  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);

  let filtered = index.entries;
  if (normalizedType && normalizedType !== "all") {
    filtered = filtered.filter((entry) => entry.type === normalizedType);
  }
  if (normalizedKind && normalizedKind !== "all") {
    filtered = filtered.filter((entry) => entryKind(entry) === normalizedKind);
  }
  if (
    normalizedKind === "package" &&
    !tokens.length &&
    (!normalizedType || normalizedType === "all")
  ) {
    filtered = filtered
      .filter((entry) => !entry.name.includes("/"))
      .sort((left, right) => left.name.localeCompare(right.name));
  }
  if (tokens.length > 0) {
    const scored = filtered
      .filter((entry) => {
        const haystack = `${entry.name} ${entry.path} ${entry.type}`.toLowerCase();
        return tokens.every((token) => haystack.includes(token));
      })
      .map((entry, position) => ({
        entry,
        position,
        score: scoreEntry(entry, normalizedQuery),
      }));
    scored.sort((a, b) => a.score - b.score || a.position - b.position);
    filtered = scored.map((item) => item.entry);
  }

  const total = filtered.length;
  const totalPages = total === 0 ? 0 : Math.ceil(total / limit);
  const requestedPage = Number.isFinite(query.page) ? Math.max(1, Math.floor(query.page ?? 1)) : 1;
  const page = total === 0 ? 1 : Math.min(requestedPage, totalPages);
  const start = (page - 1) * limit;
  const kindCounts = new Map<GoEntryKind, number>();
  for (const entry of index.entries) {
    const kind = entryKind(entry);
    kindCounts.set(kind, (kindCounts.get(kind) ?? 0) + 1);
  }
  const kinds: GoDocKind[] = GO_ENTRY_KINDS.map((name) => ({
    name,
    count: kindCounts.get(name) ?? 0,
  }));

  return {
    entries: filtered.slice(start, start + limit),
    total,
    page,
    limit,
    totalPages,
    types: index.types,
    kinds,
    meta: { name: meta.name, release: meta.release, mtime: meta.mtime },
    stats: {
      entries: index.entries.length,
      packages: countPackages(index.entries),
      types: index.types.length,
    },
    available: true,
  };
}

function pagePathCandidates(rawPath: string): string[] {
  let value = rawPath.trim().toLowerCase().replace(/^\/+/, "");
  if (!value) return ["index"];

  const candidates: string[] = [];
  const push = (candidate: string): void => {
    if (candidate && !candidates.includes(candidate)) candidates.push(candidate);
  };

  if (value === "." || value === "./") return ["index"];
  if (value.endsWith("/")) value = `${value}index`;

  if (value.endsWith(".html")) push(value.slice(0, -5));
  else push(value);

  if (!value.endsWith(".html") && !value.endsWith("/index")) {
    push(`${value}/index`);
  }

  return candidates;
}

function decodeFragment(rawFragment: string | undefined): string | null {
  if (!rawFragment) return null;
  try {
    return decodeURIComponent(rawFragment);
  } catch {
    return rawFragment;
  }
}

export async function getGoPage(rawPath: string): Promise<GoPageResponse | null> {
  const [pages, meta] = await Promise.all([getGoPages(), getGoMeta()]);
  if (!pages) return null;

  const [rawPagePath, rawFragment] = rawPath.split("#");
  for (const candidate of pagePathCandidates(rawPagePath ?? "")) {
    const html = pages[candidate];
    if (!html) continue;
    return {
      pagePath: candidate,
      fragment: decodeFragment(rawFragment),
      html: highlightGoBlocks(html),
      release: meta?.release ?? "unknown",
    };
  }

  return null;
}
