"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookOpenIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleAlertIcon,
  Code2Icon,
  ExternalLinkIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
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
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { GoDocSkeleton, GoListSkeleton } from "@/components/go-explorer-skeleton";
import { cn } from "@/lib/utils";
import type { GoDocEntry, GoEntriesResponse, GoPageResponse } from "@/lib/go-docs-types";

const PAGE_SIZE = 80;

interface GoExplorerProps {
  initial: GoEntriesResponse;
  initialQuery: string;
  initialType: string;
  initialPage: number;
  initialSelection: DocSelection | null;
  initialPageData: GoPageResponse | null;
}

interface DocSelection {
  path: string;
  pagePath: string;
  fragment: string | null;
  label: string | null;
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

function packagePath(pagePath: string): string {
  const value = pagePath.replace(/\/index$/, "");
  return value === "index" ? "" : value;
}

function packageTitle(selection: DocSelection): string {
  if (selection.label) return selection.label;
  const name = packagePath(selection.pagePath) || "Go standard library";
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

export function GoExplorer({
  initial,
  initialQuery,
  initialType,
  initialPage,
  initialSelection,
  initialPageData,
}: GoExplorerProps) {
  const [data, setData] = useState<GoEntriesResponse>(initial);
  const [query, setQuery] = useState(initialQuery);
  const [typeFilter, setTypeFilter] = useState(initialType || "all");
  const [page, setPage] = useState(initialPage);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [entriesError, setEntriesError] = useState<string | null>(null);
  const [entriesReloadKey, setEntriesReloadKey] = useState(0);
  const [selection, setSelection] = useState<DocSelection | null>(initialSelection);
  const [pageData, setPageData] = useState<GoPageResponse | null>(initialPageData);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState<string | null>(null);
  const [docReloadKey, setDocReloadKey] = useState(0);

  const skipFirstEntriesFetch = useRef(true);
  const entriesRequestId = useRef(0);
  const loadedPagePath = useRef<string | null>(initialPageData?.pagePath ?? null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const docContentRef = useRef<HTMLDivElement>(null);

  const openEntry = useCallback((entry: GoDocEntry) => {
    const { pagePath, fragment } = splitDocPath(entry.path);
    setSelection({ path: entry.path, pagePath, fragment, label: entry.name });
  }, []);

  const openPath = useCallback((path: string, label: string | null) => {
    const { pagePath, fragment } = splitDocPath(path);
    setSelection({
      path: fragment ? `${pagePath}#${fragment}` : pagePath,
      pagePath,
      fragment,
      label,
    });
  }, []);

  useEffect(() => {
    if (skipFirstEntriesFetch.current) {
      skipFirstEntriesFetch.current = false;
      return;
    }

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

          const response = await fetch(`/api/go/entries?${params.toString()}`, {
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`Request failed (${response.status})`);
          const result = (await response.json()) as GoEntriesResponse;
          if (requestId !== entriesRequestId.current) return;
          setData(result);
          if (result.page !== page) setPage(result.page);
        } catch (error) {
          if (controller.signal.aborted) return;
          if (requestId === entriesRequestId.current) {
            setEntriesError(error instanceof Error ? error.message : "Search failed");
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
  }, [query, typeFilter, page, entriesReloadKey]);

  const activePagePath = selection?.pagePath ?? null;
  useEffect(() => {
    if (!activePagePath) {
      loadedPagePath.current = null;
      return;
    }

    if (loadedPagePath.current === activePagePath) return;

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
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setDocError(error instanceof Error ? error.message : "Unable to load page");
      })
      .finally(() => {
        if (!controller.signal.aborted) setDocLoading(false);
      });

    return () => controller.abort();
  }, [activePagePath, docReloadKey]);

  useEffect(() => {
    const url = new URL(window.location.href);
    if (selection) url.searchParams.set("doc", selection.path);
    else url.searchParams.delete("doc");
    if (query.trim()) url.searchParams.set("q", query.trim());
    else url.searchParams.delete("q");
    if (typeFilter !== "all") url.searchParams.set("type", typeFilter);
    else url.searchParams.delete("type");
    if (page > 1) url.searchParams.set("page", String(page));
    else url.searchParams.delete("page");
    window.history.replaceState(null, "", `${url.pathname}${url.search}`);
  }, [selection, query, typeFilter, page]);

  useEffect(() => {
    if (!pageData) return;
    const viewport = viewerRef.current?.querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    if (!viewport) return;

    if (selection?.fragment) {
      const target = document.getElementById(selection.fragment);
      if (target) {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
    }
    viewport.scrollTop = 0;
  }, [pageData, selection?.fragment]);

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
        setSelection({ ...selection, fragment });
        const target = document.getElementById(fragment);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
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

  const typeItems = useMemo(
    () => [
      { value: "all", label: `All packages (${data.stats.entries.toLocaleString()})` },
      ...data.types.map((type) => ({
        value: type.name,
        label: `${type.name} (${type.count})`,
      })),
    ],
    [data.stats.entries, data.types],
  );

  const pkgGoDevUrl = selection
    ? `https://pkg.go.dev/${packagePath(selection.pagePath)}${selection.fragment ? `#${selection.fragment}` : ""}`
    : "https://pkg.go.dev/std";

  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b bg-background px-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Code2Icon className="size-4" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm leading-5 font-semibold">Go Atlas</h1>
            <p className="hidden truncate text-xs text-muted-foreground sm:block">
              Standard library API reference
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <Badge variant="outline" className="font-mono">
            go{data.meta.release}
          </Badge>
          <Badge variant="secondary" className="hidden sm:inline-flex">
            {data.stats.entries.toLocaleString()} APIs
          </Badge>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,45%)_minmax(0,1fr)] md:grid-cols-[360px_1fr] md:grid-rows-1">
        <aside className="flex min-h-0 flex-col border-b bg-background md:border-r md:border-b-0">
          <div className="flex shrink-0 flex-col gap-2 border-b p-3">
            <InputGroup>
              <InputGroupAddon align="inline-start">
                <SearchIcon />
              </InputGroupAddon>
              <InputGroupInput
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setPage(1);
                }}
                placeholder="Search packages, types, funcs..."
                aria-label="Search Go API"
                autoComplete="off"
                spellCheck={false}
              />
              {query ? (
                <InputGroupAddon align="inline-end">
                  <InputGroupButton
                    size="icon-xs"
                    aria-label="Clear search"
                    onClick={() => {
                      setQuery("");
                      setPage(1);
                    }}
                  >
                    <XIcon />
                  </InputGroupButton>
                </InputGroupAddon>
              ) : null}
            </InputGroup>

            <Select
              items={typeItems}
              value={typeFilter}
              onValueChange={(value) => {
                setTypeFilter(value ?? "all");
                setPage(1);
              }}
            >
              <SelectTrigger className="w-full" aria-label="Filter by package group">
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

            <div className="flex items-center justify-between gap-2 px-0.5 text-xs text-muted-foreground">
              <span>
                {entriesLoading
                  ? "Searching..."
                  : `${data.total.toLocaleString()} result${data.total === 1 ? "" : "s"}`}
              </span>
              {entriesLoading ? <Spinner /> : null}
            </div>
          </div>

          <div className="min-h-0 flex-1">
            <ScrollArea className="size-full">
              {!data.available ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <BookOpenIcon />
                    </EmptyMedia>
                    <EmptyTitle>No Go docs generated</EmptyTitle>
                    <EmptyDescription>
                      Run <code className="rounded bg-muted px-1 py-0.5">pnpm sync:go</code> with a
                      local <code className="rounded bg-muted px-1 py-0.5">godoc</code> server to
                      generate API data.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : entriesError ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <CircleAlertIcon />
                    </EmptyMedia>
                    <EmptyTitle>Search failed</EmptyTitle>
                    <EmptyDescription>{entriesError}</EmptyDescription>
                  </EmptyHeader>
                  <EmptyContent>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEntriesError(null);
                        setEntriesReloadKey((key) => key + 1);
                      }}
                    >
                      <RefreshCwIcon data-icon="inline-start" />
                      Retry
                    </Button>
                  </EmptyContent>
                </Empty>
              ) : entriesLoading && data.entries.length === 0 ? (
                <GoListSkeleton />
              ) : data.entries.length === 0 ? (
                <Empty className="py-10">
                  <EmptyHeader>
                    <EmptyMedia variant="icon">
                      <SearchIcon />
                    </EmptyMedia>
                    <EmptyTitle>No matching APIs</EmptyTitle>
                    <EmptyDescription>
                      Try a different package, type, or symbol name.
                    </EmptyDescription>
                  </EmptyHeader>
                </Empty>
              ) : (
                <div className="flex flex-col gap-0.5 p-2">
                  {data.entries.map((entry) => {
                    const selected = selection?.path === entry.path;
                    return (
                      <button
                        key={`${entry.path}-${entry.name}`}
                        type="button"
                        onClick={() => openEntry(entry)}
                        className={cn(
                          "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          selected && "bg-muted",
                        )}
                      >
                        <span className="truncate font-mono text-[13px] leading-5 text-foreground">
                          {entry.name}
                        </span>
                        <span className="flex min-w-0 items-center gap-1.5 text-xs text-muted-foreground">
                          <Badge
                            variant="outline"
                            className="h-4 max-w-32 shrink-0 truncate px-1.5 text-[10px] font-normal"
                          >
                            {entry.type}
                          </Badge>
                          <span className="truncate">{entry.path.split("#")[0]}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </ScrollArea>
          </div>

          {data.available && data.totalPages > 1 ? (
            <div className="flex shrink-0 items-center justify-between gap-1 border-t p-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={data.page <= 1 || entriesLoading}
                onClick={() => setPage(data.page - 1)}
              >
                <ChevronLeftIcon data-icon="inline-start" />
                Previous
              </Button>
              <span className="text-xs text-muted-foreground">
                {data.page} / {data.totalPages}
              </span>
              <Button
                variant="ghost"
                size="sm"
                disabled={data.page >= data.totalPages || entriesLoading}
                onClick={() => setPage(data.page + 1)}
              >
                Next
                <ChevronRightIcon data-icon="inline-end" />
              </Button>
            </div>
          ) : null}
        </aside>

        <section className="flex min-h-0 min-w-0 flex-col">
          {selection ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-3 border-b px-4 py-3">
                <div className="flex min-w-0 flex-col gap-0.5">
                  <div className="flex min-w-0 items-center gap-2">
                    <h2 className="truncate font-mono text-sm font-semibold">
                      {packageTitle(selection)}
                    </h2>
                    {selection.fragment ? (
                      <Badge variant="secondary" className="font-mono text-[11px]">
                        #{selection.fragment}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {selection.pagePath}
                  </p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <a
                      href={pkgGoDevUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open in pkg.go.dev"
                    />
                  }
                  nativeButton={false}
                >
                  pkg.go.dev
                  <ExternalLinkIcon data-icon="inline-end" />
                </Button>
              </div>

              <div ref={viewerRef} className="min-h-0 flex-1">
                <ScrollArea className="size-full">
                  <div className="mx-auto w-full max-w-4xl px-5 py-6 md:px-8">
                    {docLoading ? <GoDocSkeleton /> : null}
                    {docError && !docLoading ? (
                      <Empty className="border">
                        <EmptyHeader>
                          <EmptyMedia variant="icon">
                            <CircleAlertIcon />
                          </EmptyMedia>
                          <EmptyTitle>Unable to load documentation</EmptyTitle>
                          <EmptyDescription>{docError}</EmptyDescription>
                        </EmptyHeader>
                        <EmptyContent>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              loadedPagePath.current = null;
                              setDocReloadKey((key) => key + 1);
                            }}
                          >
                            <RefreshCwIcon data-icon="inline-start" />
                            Retry
                          </Button>
                        </EmptyContent>
                      </Empty>
                    ) : null}
                    {pageData && !docLoading ? (
                      <div ref={docContentRef}>
                        <article
                          className="go-doc"
                          dangerouslySetInnerHTML={{ __html: pageData.html }}
                        />
                      </div>
                    ) : null}
                  </div>
                </ScrollArea>
              </div>
            </>
          ) : (
            <div className="flex min-h-0 flex-1 items-center justify-center p-6">
              <Empty className="max-w-md border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BookOpenIcon />
                  </EmptyMedia>
                  <EmptyTitle>Explore the Go standard library</EmptyTitle>
                  <EmptyDescription>
                    Search by package, type, function, or method in the sidebar, or pick a result to
                    read its API documentation.
                  </EmptyDescription>
                </EmptyHeader>
                {data.available ? (
                  <EmptyContent>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Badge variant="secondary">
                        {data.stats.packages.toLocaleString()} packages
                      </Badge>
                      <Badge variant="secondary">{data.stats.entries.toLocaleString()} APIs</Badge>
                      <Badge variant="secondary">{data.stats.types.toLocaleString()} groups</Badge>
                    </div>
                  </EmptyContent>
                ) : null}
              </Empty>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
