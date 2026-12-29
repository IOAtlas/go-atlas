"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type RefObject,
} from "react";
import {
  BookOpenIcon,
  LibraryIcon,
  FolderIcon,
  PackageIcon,
  ChevronDownIcon,
  ArrowUpRightIcon,
  ArrowLeftIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import type { Item } from "fumadocs-core/page-tree";
import { DocsLayout } from "fumadocs-ui/layouts/docs";
import { DocsBody, DocsPage, DocsTitle } from "fumadocs-ui/layouts/docs/page";
import { useSidebar } from "fumadocs-ui/layouts/docs/slots/sidebar";
import { RootProvider } from "fumadocs-ui/provider/next";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { GoKindIcon } from "@/components/go-kind-icon";
import { GoDocSkeleton, GoListSkeleton } from "@/components/go-explorer-skeleton";
import { SearchDialog } from "@/components/search-dialog";
import { SiteHeader } from "@/components/site-header";
import {
  entryKind,
  entrySubtitle,
  GO_ENTRY_KIND_LABELS,
  GO_ENTRY_KIND_PLURALS,
  packagePathFromPage,
  packageTitleFromPath,
  pkgGoDevUrlForEntry,
  pkgGoDevUrlForSelection,
} from "@/lib/go-docs-utils";
import type {
  GoDocEntry,
  GoEntriesResponse,
  GoExplorerMode,
  GoLibrary,
  GoPageResponse,
} from "@/lib/go-docs-types";
import { resolvePattern } from "@/lib/go-patterns";
import type { ExampleTopic } from "@/lib/go-examples";
import { HomeTopics, ExampleDialog } from "@/components/home-topics";

const PatternWorkspace = dynamic(
  () => import("@/components/pattern-workspace").then((module) => module.PatternWorkspace),
  { loading: () => <Spinner className="mx-auto my-12" /> },
);

const PAGE_SIZE = 20;
const THEME_STORAGE_KEY = "go-atlas-theme";
const THEME_CHANGE_EVENT = "go-atlas-theme-change";

function subscribeTheme(onStoreChange: () => void) {
  const handleStorage = (event: StorageEvent) => {
    if (event.key !== THEME_STORAGE_KEY) return;
    document.documentElement.classList.toggle("light", event.newValue === "light");
    onStoreChange();
  };
  window.addEventListener(THEME_CHANGE_EVENT, onStoreChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(THEME_CHANGE_EVENT, onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

function getThemeSnapshot(): "dark" | "light" {
  return document.documentElement.classList.contains("light") ? "light" : "dark";
}

function getServerThemeSnapshot(): "dark" | "light" {
  return "dark";
}

interface GoExplorerProps {
  initial: GoEntriesResponse;
  initialMode: GoExplorerMode;
  initialCategory?: string;
  initialPattern?: string;
  initialQuery: string;
  initialType: string;
  initialKind: string;
  initialPage: number;
  initialSelection: DocSelection | null;
  initialPageData: GoPageResponse | null;
  featuredEntries: GoDocEntry[];
  libraries: GoLibrary[];
}

interface DocSelection {
  path: string;
  pagePath: string;
  fragment: string | null;
  label: string | null;
}

interface TocItem {
  id: string;
  title: string;
}

function splitDocPath(path: string): { pagePath: string; fragment: string | null } {
  const hashIndex = path.indexOf("#");
  if (hashIndex < 0) {
    return { pagePath: path || "index", fragment: null };
  }
  return {
    pagePath: path.slice(0, hashIndex) || "index",
    fragment: path.slice(hashIndex + 1) || null,
  };
}

function decodeFragment(fragment: string | null): string | null {
  if (!fragment) return null;
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

function packageTitle(selection: DocSelection): string {
  if (selection.label) return selection.label;
  const name = packageTitleFromPath(selection.pagePath);
  return selection.fragment ? `${name}.${selection.fragment}` : name;
}

function resolveDocPagePath(currentPagePath: string, href: string): string {
  const withoutHash = href.split("#")[0] ?? "";
  const cleanedHref = withoutHash.split("?")[0] ?? "";
  if (!cleanedHref) return currentPagePath;

  const baseDir = currentPagePath.includes("/")
    ? currentPagePath.slice(0, currentPagePath.lastIndexOf("/"))
    : "";
  const combined = cleanedHref.startsWith("/")
    ? cleanedHref.slice(1)
    : baseDir
      ? `${baseDir}/${cleanedHref}`
      : cleanedHref;

  const parts: string[] = [];
  for (const part of combined.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      parts.pop();
      continue;
    }
    parts.push(part);
  }

  let resolved = parts.join("/");
  if (resolved.endsWith("/")) resolved = `${resolved}index`;
  return resolved || "index";
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&#x27;/g, "'")
    .replace(/&nbsp;/g, " ");
}

function extractToc(html: string): TocItem[] {
  const collect = (tag: "h2" | "h3"): TocItem[] => {
    const items: TocItem[] = [];
    const pattern = new RegExp(
      `<${tag}\\b[^>]*\\bid=["']([^"']+)["'][^>]*>([\\s\\S]*?)<\\/${tag}>`,
      "gi",
    );
    for (const match of html.matchAll(pattern)) {
      const title = decodeEntities(match[2].replace(/<[^>]*>/g, " "))
        .replace(/\s+/g, " ")
        .trim();
      if (title) items.push({ id: match[1], title });
    }
    return items;
  };
  const headings = collect("h2");
  const sections = headings.filter((item) => item.id.startsWith("pkg-"));
  const functions = headings.find((item) => item.title.startsWith("func "));
  const types = headings.find((item) => item.title.startsWith("type "));
  if (functions) sections.push({ id: functions.id, title: "Functions" });
  if (types) sections.push({ id: types.id, title: "Types" });
  if (sections.length >= 3) return sections;
  if (headings.length > 0) return headings.slice(0, 12);
  return collect("h3").slice(0, 12);
}

function stripLeadingHeading(html: string): string {
  return html.replace(/^\s*<h1\b[^>]*>[\s\S]*?<\/h1>\s*/i, "");
}

function ApiRow({ entry, onOpen }: { entry: GoDocEntry; onOpen: (entry: GoDocEntry) => void }) {
  const kind = entryKind(entry);
  return (
    <div className="api-row">
      <button type="button" className="row-link" onClick={() => onOpen(entry)}>
        <GoKindIcon kind={kind} className="category-icon" />
        <span className="row-info">
          <strong>{entry.name}</strong>
          <span>{entrySubtitle(entry)}</span>
        </span>
      </button>
      <span className="row-meta">
        {GO_ENTRY_KIND_LABELS[kind]} · {entry.type}
      </span>
      <a
        href={pkgGoDevUrlForEntry(entry)}
        target="_blank"
        rel="noreferrer"
        className="row-action"
        aria-label={`Open ${entry.name} on pkg.go.dev`}
        title="Open on pkg.go.dev"
      >
        <ExternalLinkIcon className="size-4" />
      </a>
    </div>
  );
}

function HomeView({
  data,
  featuredEntries,
  onOpenSearch,
  onOpenEntry,
  onOpenIndex,
  onOpenPatterns,
  onOpenExample,
}: {
  data: GoEntriesResponse;
  featuredEntries: GoDocEntry[];
  onOpenSearch: () => void;
  onOpenEntry: (entry: GoDocEntry) => void;
  onOpenIndex: (kind: string) => void;
  onOpenPatterns: (category: string) => void;
  onOpenExample: (topic: ExampleTopic) => void;
}) {
  const popular = featuredEntries.length > 0 ? featuredEntries : data.entries.slice(0, 6);
  return (
    <>
      <section className="hero">
        <div className="frame hero-inner">
          <h1>
            Go Standard Library <span>API Reference</span>
          </h1>
          <p>
            Search packages, types, functions, and methods from Go{" "}
            {data.meta.release !== "unavailable" ? data.meta.release : "standard library"} — fast,
            focused, and always at hand.
          </p>
          <button
            type="button"
            className="hero-search"
            onClick={onOpenSearch}
            aria-label="Search Go APIs"
          >
            <SearchIcon className="size-[21px]" />
            <span className="hero-search-placeholder">Search packages, types, functions…</span>
            <kbd>⌘ K</kbd>
          </button>
          <div className="hot">
            <span>Popular searches</span>
            {popular.slice(0, 4).map((entry) => (
              <button
                key={`${entry.path}-${entry.name}`}
                type="button"
                onClick={() => onOpenEntry(entry)}
              >
                {entry.name.replace(/\(\)$/, "")}
              </button>
            ))}
          </div>
        </div>
      </section>

      <HomeTopics
        onOpenPatterns={onOpenPatterns}
        onOpenExample={onOpenExample}
        onOpenIndex={onOpenIndex}
      />
    </>
  );
}

function LibraryCard({
  library,
  search,
  onOpenEntry,
}: {
  library: GoLibrary;
  search: string;
  onOpenEntry: (entry: GoDocEntry) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const { name, packages } = library;
  const root = packages.find((entry) => entry.name === name);
  const matches = packages.filter((entry) => entry !== root && entry.name.includes(search));
  const previewSize = 4;
  const canExpand = !search && matches.length > previewSize + 1;
  const shown = canExpand && !expanded ? matches.slice(0, previewSize) : matches;
  const linkProps = (entry: GoDocEntry) => ({
    href: `/?doc=${encodeURIComponent(entry.path)}`,
    prefetch: false,
    onNavigate(event: { preventDefault: () => void }) {
      event.preventDefault();
      onOpenEntry(entry);
    },
  });
  return (
    <article className="library-card">
      <h2>
        <Link
          {...linkProps(root ?? packages[0])}
          className="library-title"
          aria-label={`Open ${name} library`}
        >
          <span className="library-symbol">
            {packages.length > 1 || !root ? <FolderIcon /> : <PackageIcon />}
          </span>
          <span className="font-mono text-lg font-semibold">{name}</span>
          {matches.length > 0 && (
            <span className="library-count">
              {matches.length} {root ? "subpackage" : "package"}
              {matches.length > 1 && "s"}
            </span>
          )}
          <ArrowUpRightIcon className="ml-auto size-4 text-muted-foreground" />
        </Link>
      </h2>
      {library.description && <p>{library.description}</p>}
      {shown.length > 0 && (
        <div className="library-packages">
          {shown.map((entry) => (
            <Link key={entry.path} {...linkProps(entry)}>
              <span>
                <span className="text-muted-foreground">{name}/</span>
                {entry.name.slice(name.length + 1)}
              </span>
              <ChevronRightIcon aria-hidden="true" />
            </Link>
          ))}
          {canExpand && (
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
              {expanded ? "Show less" : `Show ${matches.length - previewSize} more`}
              <ChevronDownIcon aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </article>
  );
}

function LibrariesView({
  libraries,
  onOpenEntry,
  filter,
  onFilter,
}: {
  libraries: GoLibrary[];
  onOpenEntry: (entry: GoDocEntry) => void;
  filter: string;
  onFilter: (filter: string) => void;
}) {
  const search = filter.trim().toLowerCase();
  const visible = libraries.filter((library) =>
    library.packages.some((entry) => entry.name.includes(search)),
  );
  return (
    <section className="frame py-10">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-5">
        <h1 className="flex items-center gap-3 text-3xl font-semibold">
          <LibraryIcon className="text-primary" />
          Libraries
        </h1>
        <label className="flex w-full max-w-sm items-center gap-3 rounded-xl border bg-card px-4 py-3 focus-within:border-primary">
          <SearchIcon className="size-4 text-muted-foreground" />
          <input
            type="search"
            className="min-w-0 flex-1 outline-none"
            aria-label="Filter libraries and packages"
            placeholder="Filter libraries and packages…"
            value={filter}
            onChange={(event) => onFilter(event.target.value)}
          />
        </label>
      </div>
      <div className="library-grid">
        {visible.map((library) => (
          <LibraryCard
            key={library.name}
            library={library}
            search={search}
            onOpenEntry={onOpenEntry}
          />
        ))}
      </div>
      {!visible.length && <p className="empty">No matching libraries or packages.</p>}
    </section>
  );
}

function IndexView({
  data,
  query,
  typeFilter,
  kindFilter,
  loading,
  error,
  heroInputRef,
  featuredEntries,
  onQueryChange,
  onTypeChange,
  onKindChange,
  onPageChange,
  onRetry,
  onReset,
  onOpenEntry,
}: {
  data: GoEntriesResponse;
  query: string;
  typeFilter: string;
  kindFilter: string;
  loading: boolean;
  error: string | null;
  heroInputRef: RefObject<HTMLInputElement | null>;
  featuredEntries: GoDocEntry[];
  onQueryChange: (value: string) => void;
  onTypeChange: (value: string) => void;
  onKindChange: (value: string) => void;
  onPageChange: (page: number) => void;
  onRetry: () => void;
  onReset: () => void;
  onOpenEntry: (entry: GoDocEntry) => void;
}) {
  const typeItems = useMemo(
    () => [
      { value: "all", label: "All package groups" },
      ...data.types.map((type) => ({
        value: type.name,
        label: `${type.name} (${type.count})`,
      })),
    ],
    [data.types],
  );
  const kindItems = useMemo(
    () => [
      { value: "all", label: "All" },
      ...data.kinds.map((kind) => ({
        value: kind.name,
        label: GO_ENTRY_KIND_PLURALS[kind.name],
      })),
    ],
    [data.kinds],
  );
  const popular = featuredEntries.length > 0 ? featuredEntries : data.entries.slice(0, 4);
  const category = data.kinds.find((item) => item.name === kindFilter);
  const categoryLabel = category ? GO_ENTRY_KIND_PLURALS[category.name] : null;
  const hasFilters = Boolean(query.trim()) || typeFilter !== "all" || kindFilter !== "all";

  return (
    <>
      <section className="hero">
        <div className="frame hero-inner">
          <h1>
            {categoryLabel ? (
              <>
                Go <span>{categoryLabel}</span>
              </>
            ) : (
              <>
                API <span>Search</span>
              </>
            )}
          </h1>
          <p>
            {kindFilter === "package" ? (
              "Browse top-level packages or search by full import path, such as net/http."
            ) : (
              <>
                Search and filter every exported symbol in the Go{" "}
                {data.meta.release !== "unavailable" ? data.meta.release : ""} standard library.
              </>
            )}
          </p>
          <div className="hero-search">
            <SearchIcon className="size-[21px]" />
            <input
              ref={heroInputRef}
              value={query}
              onChange={(event) => onQueryChange(event.target.value)}
              placeholder={
                categoryLabel ? `Search ${categoryLabel.toLowerCase()}…` : "Search Go APIs…"
              }
              aria-label="Filter Go APIs"
              autoComplete="off"
              spellCheck={false}
              onKeyDown={(event) => {
                if (event.key === "Escape") onQueryChange("");
              }}
            />
            {query ? (
              <button
                type="button"
                className="search-clear-button"
                aria-label="Clear search"
                onClick={() => {
                  onQueryChange("");
                  heroInputRef.current?.focus();
                }}
              >
                <XIcon className="size-4" />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          <div className="hot">
            <span>Common APIs</span>
            {popular.slice(0, 4).map((entry) => (
              <button
                key={`${entry.path}-${entry.name}`}
                type="button"
                onClick={() => onOpenEntry(entry)}
              >
                {entry.name.replace(/\(\)$/, "")}
              </button>
            ))}
          </div>
        </div>
      </section>

      <div className="frame reference-body">
        <div className="browser-tools">
          <fieldset className="pills" aria-label="Filter by API kind">
            {kindItems.map((item) => (
              <button
                key={item.value}
                type="button"
                aria-pressed={kindFilter === item.value}
                onClick={() => onKindChange(item.value)}
              >
                {item.label}
              </button>
            ))}
          </fieldset>
          <div className="count-line">
            {loading ? <Spinner className="size-3.5" /> : null}
            <span aria-live="polite">
              {data.meta.release !== "unavailable" ? `go${data.meta.release} · ` : ""}
              {loading
                ? "Searching…"
                : `${data.total.toLocaleString()} ${kindFilter === "constant" ? "constant groups" : (categoryLabel?.toLowerCase() ?? "APIs")}`}
            </span>
            {hasFilters ? (
              <button type="button" className="reset-link" onClick={onReset}>
                Reset filters
              </button>
            ) : null}
            <Select
              items={typeItems}
              value={typeFilter}
              onValueChange={(value) => onTypeChange(value ?? "all")}
            >
              <SelectTrigger className="select-filter" aria-label="Filter by package group">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {typeItems.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="panel" aria-busy={loading}>
          {!data.available ? (
            <div className="empty">
              No Go docs generated. Run <code>pnpm sync:go</code> with a local godoc server to
              generate API data.
            </div>
          ) : error ? (
            <div className="empty">
              {error}{" "}
              <Button variant="link" size="sm" onClick={onRetry}>
                Retry
              </Button>
            </div>
          ) : loading && data.entries.length === 0 ? (
            <GoListSkeleton />
          ) : data.entries.length === 0 ? (
            <div className="empty">No matching APIs. Try another package, type, or symbol.</div>
          ) : (
            data.entries.map((entry) => (
              <ApiRow key={`${entry.path}-${entry.name}`} entry={entry} onOpen={onOpenEntry} />
            ))
          )}
        </div>

        {data.totalPages > 1 ? (
          <div className="pager">
            <Button
              variant="outline"
              size="sm"
              disabled={data.page <= 1 || loading}
              onClick={() => {
                onPageChange(data.page - 1);
                window.requestAnimationFrame(() => {
                  document
                    .querySelector(".reference-body")
                    ?.scrollIntoView({ block: "start", behavior: "smooth" });
                });
              }}
            >
              <ChevronLeftIcon />
              Previous
            </Button>
            <span>
              {data.page} / {data.totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={data.page >= data.totalPages || loading}
              onClick={() => {
                onPageChange(data.page + 1);
                window.requestAnimationFrame(() => {
                  document
                    .querySelector(".reference-body")
                    ?.scrollIntoView({ block: "start", behavior: "smooth" });
                });
              }}
            >
              Next
              <ChevronRightIcon />
            </Button>
          </div>
        ) : null}
      </div>
    </>
  );
}

const sidebarComponents = {
  Item({ item }: { item: Item & { active?: boolean; navigate?: () => void } }) {
    const { setOpen } = useSidebar();
    return (
      <a
        href={item.url}
        aria-current={item.active ? "page" : undefined}
        className="rounded-lg p-2 text-sm text-fd-muted-foreground hover:bg-fd-accent aria-[current=page]:bg-fd-primary/10 aria-[current=page]:text-fd-primary"
        onClick={(event) => {
          if (!item.navigate || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
            return;
          event.preventDefault();
          setOpen(false);
          item.navigate();
        }}
      >
        {item.name}
      </a>
    );
  },
};

function DocView({
  selection,
  pageData,
  docLoading,
  docError,
  libraries,
  release,
  docContentRef,
  onOpenLibraries,
  onOpenEntry,
  onRetry,
  onSectionClick,
}: {
  selection: DocSelection;
  pageData: GoPageResponse | null;
  docLoading: boolean;
  docError: string | null;
  libraries: GoLibrary[];
  release: string;
  docContentRef: RefObject<HTMLDivElement | null>;
  onOpenLibraries: () => void;
  onOpenEntry: (entry: GoDocEntry) => void;
  onRetry: () => void;
  onSectionClick: (id: string) => void;
}) {
  const toc = useMemo(() => (pageData ? extractToc(pageData.html) : []), [pageData]);
  const contentHtml = useMemo(
    () => (pageData ? stripLeadingHeading(pageData.html) : ""),
    [pageData],
  );
  const externalUrl = pkgGoDevUrlForSelection(selection.pagePath, selection.fragment);
  const currentPackage = packagePathFromPage(selection.pagePath);

  const library = libraries.find((group) => group.name === currentPackage.split("/")[0]);
  const tree = useMemo(
    () => ({
      name: library?.name ?? currentPackage,
      children: (library?.packages ?? []).map((entry) => ({
        type: "page" as const,
        name: entry.name,
        url: `/?doc=${encodeURIComponent(entry.path)}`,
        active: entry.name === currentPackage,
        navigate: () => onOpenEntry(entry),
      })),
    }),
    [library, currentPackage, onOpenEntry],
  );

  const headings = useMemo(
    () => toc.map(({ id, title }) => ({ url: `#${id}`, title, depth: 2 })),
    [toc],
  );

  return (
    <RootProvider theme={{ enabled: false }} search={{ enabled: false }}>
      <DocsLayout
        tree={tree}
        nav={{
          title: ({ className }) => (
            <Link
              className={className}
              href="/?view=libraries"
              prefetch={false}
              title="Back to libraries"
              onNavigate={(event) => {
                event.preventDefault();
                onOpenLibraries();
              }}
            >
              <ArrowLeftIcon className="size-4" aria-hidden="true" />
              <span className="font-mono">{tree.name || "Libraries"}</span>
            </Link>
          ),
        }}
        sidebar={{ components: sidebarComponents }}
        themeSwitch={{ enabled: false }}
        searchToggle={{ enabled: false }}
        containerProps={{
          onClick(event) {
            const anchor =
              event.target instanceof Element
                ? event.target.closest<HTMLAnchorElement>(
                    '#nd-toc a[href^="#"], [data-toc-popover] a[href^="#"]',
                  )
                : null;
            if (!anchor || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onSectionClick(anchor.hash.slice(1));
          },
        }}
      >
        <DocsPage
          toc={headings}
          breadcrumb={{ enabled: false }}
          footer={{ enabled: false }}
          tableOfContent={{ style: "clerk" }}
        >
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <button type="button" onClick={onOpenLibraries}>
              Libraries
            </button>
            <ChevronRightIcon />
            <span>{packageTitleFromPath(selection.pagePath)}</span>
          </nav>

          <header className="doc-heading">
            <DocsTitle>{packageTitle(selection)}</DocsTitle>
            <a
              href={externalUrl}
              target="_blank"
              rel="noreferrer"
              className="doc-external"
              aria-label="Open on pkg.go.dev"
            >
              pkg.go.dev
              <ExternalLinkIcon className="size-3.5" />
            </a>
          </header>

          <div className="tags">
            <Badge variant="secondary">{selection.fragment ? "Symbol" : "Package"}</Badge>
            {selection.fragment ? (
              <Badge variant="outline" className="font-mono">
                #{selection.fragment}
              </Badge>
            ) : null}
            {release !== "unavailable" ? <Badge variant="outline">go{release}</Badge> : null}
          </div>

          <p className="qualified">
            {currentPackage || "std"}
            {selection.fragment ? `#${selection.fragment}` : ""}
          </p>

          <div className="doc-content" ref={docContentRef}>
            {docLoading ? (
              <div className="doc-state">
                <GoDocSkeleton />
              </div>
            ) : null}
            {docError && !docLoading ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BookOpenIcon />
                  </EmptyMedia>
                  <EmptyTitle>Unable to load documentation</EmptyTitle>
                  <EmptyDescription>{docError}</EmptyDescription>
                </EmptyHeader>
                <EmptyContent>
                  <Button variant="outline" size="sm" onClick={onRetry}>
                    <RefreshCwIcon />
                    Retry
                  </Button>
                </EmptyContent>
              </Empty>
            ) : null}
            {pageData && !docLoading ? (
              <DocsBody className="go-doc" dangerouslySetInnerHTML={{ __html: contentHtml }} />
            ) : null}
          </div>
        </DocsPage>
      </DocsLayout>
    </RootProvider>
  );
}

export function GoExplorer({
  initial,
  initialMode,
  initialCategory,
  initialPattern,
  initialQuery,
  initialType,
  initialKind,
  initialPage,
  initialSelection,
  initialPageData,
  featuredEntries,
  libraries,
}: GoExplorerProps) {
  const [{ category, selected }, setPattern] = useState(() =>
    resolvePattern(initialCategory, initialPattern),
  );
  const [mode, setMode] = useState<GoExplorerMode>(initialMode);
  const [data, setData] = useState<GoEntriesResponse>(initial);
  const [query, setQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState(initialType || "all");
  const [kindFilter, setKindFilter] = useState(initialKind || "all");
  const [page, setPage] = useState(initialPage);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [entriesReloadKey, setEntriesReloadKey] = useState(0);
  const [selection, setSelection] = useState<DocSelection | null>(initialSelection);
  const [pageData, setPageData] = useState<GoPageResponse | null>(initialPageData);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docReloadKey, setDocReloadKey] = useState(0);
  const [exampleTopic, setExampleTopic] = useState<ExampleTopic | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);

  const skipFirstEntriesFetch = useRef(true);
  const entriesRequestId = useRef(0);
  const loadedPagePath = useRef<string | null>(initialPageData?.pagePath ?? null);
  const heroInputRef = useRef<HTMLInputElement>(null);
  const docContentRef = useRef<HTMLDivElement>(null);
  const skipNextScrollRef = useRef(false);

  const closeSearch = useCallback(() => setSearchOpen(false), []);
  const openSearch = useCallback(() => setSearchOpen(true), []);

  const openEntry = useCallback((entry: GoDocEntry) => {
    const { pagePath, fragment } = splitDocPath(entry.path);
    setSelection({ path: entry.path, pagePath, fragment, label: entry.name });
    setMode("doc");
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const openPath = useCallback((path: string, label: string | null) => {
    const { pagePath, fragment } = splitDocPath(path);
    setSelection({
      path: fragment ? `${pagePath}#${fragment}` : pagePath,
      pagePath,
      fragment,
      label,
    });
    setMode("doc");
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const openOverview = useCallback((view: "home" | "libraries" | "patterns") => {
    setMode(view);
    setSelection(null);
    setPageData(null);
    setDocError(null);
    setQuery("");
    setTypeFilter("all");
    setKindFilter("all");
    setPage(1);
    setSearchOpen(false);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  const openPatterns = (categoryId: string) => {
    setPattern(resolvePattern(categoryId));
    openOverview("patterns");
  };

  const openLibraries = useCallback(() => openOverview("libraries"), [openOverview]);

  const openIndex = useCallback(
    (kind?: string, reset = false) => {
      setMode("index");
      setSelection(null);
      setPageData(null);
      setDocError(null);
      setSearchOpen(false);
      if (reset) {
        setQuery("");
        setTypeFilter("all");
        setKindFilter(kind ?? "all");
        setPage(1);
      } else if (kind && kind !== kindFilter) {
        setKindFilter(kind);
        setPage(1);
      }
      window.scrollTo({ top: 0, behavior: "auto" });
    },
    [kindFilter],
  );

  const handleSearchViewAll = useCallback((value: string) => {
    setMode("index");
    setSelection(null);
    setPageData(null);
    setDocError(null);
    setQuery(value);
    setTypeFilter("all");
    setKindFilter("all");
    setPage(1);
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    if (skipFirstEntriesFetch.current) {
      skipFirstEntriesFetch.current = false;
      return;
    }
    if (mode !== "index") return;

    const controller = new AbortController();
    const requestId = entriesRequestId.current + 1;
    entriesRequestId.current = requestId;
    const trimmedQuery = query.trim();

    const timer = window.setTimeout(
      async () => {
        setEntriesLoading(true);
        setEntriesError(null);
        try {
          const params = new URLSearchParams({
            page: String(page),
            limit: String(PAGE_SIZE),
          });
          if (trimmedQuery) params.set("q", trimmedQuery);
          if (typeFilter !== "all") params.set("type", typeFilter);
          if (kindFilter !== "all") params.set("kind", kindFilter);

          const response = await fetch(`/api/go/entries?${params.toString()}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`Request failed (${response.status})`);
          const result = (await response.json()) as GoEntriesResponse;
          if (requestId !== entriesRequestId.current) return;
          setData(result);
          if (result.page !== page) setPage(result.page);
        } catch (caught) {
          if (controller.signal.aborted) return;
          if (requestId === entriesRequestId.current) {
            setEntriesError(caught instanceof Error ? caught.message : "Search failed");
          }
        } finally {
          if (!controller.signal.aborted && requestId === entriesRequestId.current) {
            setEntriesLoading(false);
          }
        }
      },
      trimmedQuery ? 220 : 0,
    );

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [mode, query, typeFilter, kindFilter, page, entriesReloadKey]);

  const activePagePath = mode === "doc" ? (selection?.pagePath ?? null) : null;
  useEffect(() => {
    if (!activePagePath) {
      loadedPagePath.current = null;
      return;
    }
    if (loadedPagePath.current === activePagePath) return;

    loadedPagePath.current = null;
    const controller = new AbortController();
    setDocLoading(true);
    setDocError(null);
    setPageData(null);

    fetch(`/api/go/page?path=${encodeURIComponent(activePagePath)}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            response.status === 404 ? "Page not found" : `Request failed (${response.status})`,
          );
        }
        return (await response.json()) as GoPageResponse;
      })
      .then((result) => {
        if (controller.signal.aborted) return;
        loadedPagePath.current = result.pagePath;
        setPageData(result);
      })
      .catch((caught: unknown) => {
        if (controller.signal.aborted) return;
        setDocError(caught instanceof Error ? caught.message : "Unable to load page");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDocLoading(false);
      });

    return () => controller.abort();
  }, [activePagePath, docReloadKey]);

  useEffect(() => {
    if (mode !== "doc" || !pageData) return;
    if (selection?.fragment) {
      if (skipNextScrollRef.current) {
        skipNextScrollRef.current = false;
        return;
      }
      const frame = window.requestAnimationFrame(() => {
        document
          .getElementById(selection.fragment ?? "")
          ?.scrollIntoView({ behavior: "auto", block: "start" });
      });
      return () => window.cancelAnimationFrame(frame);
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [mode, pageData, selection?.fragment]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.delete("doc");
    url.searchParams.delete("view");
    url.searchParams.delete("q");
    url.searchParams.delete("type");
    url.searchParams.delete("kind");
    url.searchParams.delete("page");
    url.searchParams.delete("category");
    url.searchParams.delete("pattern");

    if (mode === "doc" && selection) {
      url.searchParams.set("doc", selection.path);
    } else if (mode === "patterns") {
      url.searchParams.set("view", "patterns");
      url.searchParams.set("category", category.id);
      url.searchParams.set("pattern", selected.id);
    } else if (mode === "libraries") {
      url.searchParams.set("view", "libraries");
      if (query.trim()) url.searchParams.set("q", query.trim());
    } else if (mode === "index") {
      url.searchParams.set("view", "index");
      if (query.trim()) url.searchParams.set("q", query.trim());
      if (typeFilter !== "all") url.searchParams.set("type", typeFilter);
      if (kindFilter !== "all") url.searchParams.set("kind", kindFilter);
      if (page > 1) url.searchParams.set("page", String(page));
    }
    const route = {
      mode,
      selection,
      query,
      typeFilter,
      kindFilter,
      page,
      category: category.id,
      pattern: selected.id,
    };
    const previous: typeof route | undefined = window.history.state?.goAtlas;
    const destination = `${url.pathname}${url.search}`;
    if (
      previous &&
      (previous.mode !== mode ||
        (mode === "patterns" &&
          (previous.category !== category.id || previous.pattern !== selected.id)) ||
        previous.selection?.path !== selection?.path ||
        previous.kindFilter !== kindFilter ||
        previous.typeFilter !== typeFilter ||
        (previous.page !== page && previous.query === query))
    ) {
      window.history.pushState({ goAtlas: route }, "", destination);
    } else {
      window.history.replaceState({ goAtlas: route }, "", destination);
    }
  }, [mode, selection, query, typeFilter, kindFilter, page, category.id, selected.id]);

  useEffect(() => {
    function restoreRoute(event: PopStateEvent) {
      const route = event.state?.goAtlas;
      if (!route) return;
      setSearchOpen(false);
      setMode(route.mode);
      setPattern(resolvePattern(route.category, route.pattern));
      setSelection(route.selection);
      setQuery(route.query);
      setTypeFilter(route.typeFilter);
      setKindFilter(route.kindFilter);
      setPage(route.page);
    }
    window.addEventListener("popstate", restoreRoute);
    return () => window.removeEventListener("popstate", restoreRoute);
  }, []);

  const handleDocClick = useCallback(
    (event: globalThis.MouseEvent) => {
      const element = event.target as HTMLElement;
      const anchor = element.closest("a");
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href) return;

      event.preventDefault();

      if (href.startsWith("#")) {
        const fragment = decodeFragment(href.slice(1));
        if (!fragment || !selection) return;
        skipNextScrollRef.current = true;
        setSelection({
          ...selection,
          fragment,
          path: `${selection.pagePath}#${fragment}`,
        });
        document.getElementById(fragment)?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }

      if (/^[a-z][a-z0-9+.-]*:/i.test(href)) {
        window.open(href, "_blank", "noopener,noreferrer");
        return;
      }

      const [rawPath, rawFragment] = href.split("#");
      if (!selection || !rawPath) return;
      const nextPagePath = resolveDocPagePath(selection.pagePath, rawPath);
      const fragment = decodeFragment(rawFragment ?? null);
      openPath(fragment ? `${nextPagePath}#${fragment}` : nextPagePath, null);
    },
    [openPath, selection],
  );

  useEffect(() => {
    const node = docContentRef.current;
    if (!node) return;
    node.addEventListener("click", handleDocClick);
    return () => node.removeEventListener("click", handleDocClick);
  }, [handleDocClick, pageData]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (document.querySelector(".example-dialog[open]")) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen((open) => !open);
        return;
      }
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (
        document.querySelector("dialog, [role='dialog']") ||
        target?.closest("input, textarea, select, [contenteditable='true']")
      ) {
        return;
      }
      if (event.key === "/" && mode === "index") {
        event.preventDefault();
        heroInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mode]);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(THEME_STORAGE_KEY) === "light") {
        document.documentElement.classList.add("light");
        window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
      }
    } catch {
      // Keep the dark default when storage is unavailable.
    }
  }, []);

  const toggleTheme = useCallback(() => {
    const next = document.documentElement.classList.contains("light") ? "dark" : "light";
    document.documentElement.classList.toggle("light", next === "light");
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Preferences still apply for the current session.
    }
    window.dispatchEvent(new Event(THEME_CHANGE_EVENT));
  }, []);

  const handleQueryChange = useCallback((value: string) => {
    setQuery(value);
    setPage(1);
  }, []);

  const handleTypeChange = useCallback((value: string) => {
    setTypeFilter(value);
    setPage(1);
  }, []);

  const handleKindChange = useCallback((value: string) => {
    setKindFilter(value);
    setPage(1);
  }, []);

  const handleResetFilters = useCallback(() => {
    setQuery("");
    setTypeFilter("all");
    setKindFilter("all");
    setPage(1);
  }, []);

  const handleEntriesRetry = useCallback(() => {
    setEntriesError(null);
    setEntriesReloadKey((key) => key + 1);
  }, []);

  const handleDocRetry = useCallback(() => {
    loadedPagePath.current = null;
    setDocError(null);
    setDocReloadKey((key) => key + 1);
  }, []);

  const handleSectionClick = useCallback((id: string) => {
    skipNextScrollRef.current = true;
    setSelection((current) =>
      current ? { ...current, fragment: id, path: `${current.pagePath}#${id}` } : current,
    );
    document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  const searchPopularEntries = useMemo(
    () => (featuredEntries.length > 0 ? featuredEntries : data.entries.slice(0, 8)),
    [featuredEntries, data.entries],
  );
  const MainContainer = mode === "doc" ? "div" : "main";

  return (
    <>
      <SiteHeader
        activeCategory={mode === "patterns" ? category.id : undefined}
        onOpenPatterns={openPatterns}
        release={data.meta.release}
        theme={theme}
        onHome={() => openOverview("home")}
        onOpenLibraries={openLibraries}
        librariesActive={mode === "libraries"}
        activeKind={mode === "index" ? kindFilter : undefined}
        onOpenIndex={(kind) => openIndex(kind, true)}
        onOpenSearch={openSearch}
        onToggleTheme={toggleTheme}
      />

      <MainContainer className="site-main">
        {mode === "patterns" ? (
          <PatternWorkspace
            category={category}
            selected={selected}
            onSelect={(id) => setPattern(resolvePattern(category.id, id))}
          />
        ) : mode === "home" ? (
          <HomeView
            onOpenPatterns={openPatterns}
            onOpenExample={setExampleTopic}
            data={data}
            featuredEntries={featuredEntries}
            onOpenSearch={openSearch}
            onOpenEntry={openEntry}
            onOpenIndex={(kind) => openIndex(kind, true)}
          />
        ) : mode === "libraries" ? (
          <LibrariesView
            filter={query}
            onFilter={setQuery}
            libraries={libraries}
            onOpenEntry={openEntry}
          />
        ) : mode === "index" ? (
          <IndexView
            data={data}
            query={query}
            typeFilter={typeFilter}
            kindFilter={kindFilter}
            loading={entriesLoading}
            error={entriesError}
            heroInputRef={heroInputRef}
            featuredEntries={featuredEntries}
            onQueryChange={handleQueryChange}
            onTypeChange={handleTypeChange}
            onKindChange={handleKindChange}
            onPageChange={setPage}
            onRetry={handleEntriesRetry}
            onReset={handleResetFilters}
            onOpenEntry={openEntry}
          />
        ) : selection ? (
          <DocView
            selection={selection}
            pageData={pageData}
            docLoading={docLoading}
            docError={docError}
            libraries={libraries}
            release={data.meta.release}
            docContentRef={docContentRef}
            onOpenLibraries={openLibraries}
            onOpenEntry={openEntry}
            onRetry={handleDocRetry}
            onSectionClick={handleSectionClick}
          />
        ) : (
          <HomeView
            onOpenPatterns={openPatterns}
            onOpenExample={setExampleTopic}
            data={data}
            featuredEntries={featuredEntries}
            onOpenSearch={openSearch}
            onOpenEntry={openEntry}
            onOpenIndex={(kind) => openIndex(kind, true)}
          />
        )}
      </MainContainer>

      {mode !== "patterns" && (
        <footer className="frame site-footer">
          <span>
            Go Atlas
            {data.meta.release !== "unavailable" ? ` · go${data.meta.release}` : ""}
          </span>
          <a href="https://go.dev/doc/" target="_blank" rel="noreferrer">
            Go official documentation ↗
          </a>
        </footer>
      )}

      {exampleTopic && <ExampleDialog topic={exampleTopic} onClose={() => setExampleTopic(null)} />}
      {searchOpen ? (
        <SearchDialog
          popularEntries={searchPopularEntries}
          onClose={closeSearch}
          onSelect={openEntry}
          onViewAll={handleSearchViewAll}
        />
      ) : null}
    </>
  );
}
