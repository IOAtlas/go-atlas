import { Suspense } from "react";
import { GoExplorer } from "@/components/go-explorer";
import { GoExplorerSkeleton } from "@/components/go-explorer-skeleton";
import { getGoIndex, getGoPage, getGoLibraries, queryGoEntries } from "@/lib/go-docs";
import type { GoDocEntry, GoExplorerMode } from "@/lib/go-docs-types";

const PAGE_SIZE = 20;
const FEATURED_ENTRY_NAMES = [
  "http.ListenAndServe()",
  "json.Marshal()",
  "context.WithCancel()",
  "sync.Mutex",
  "os.ReadFile()",
  "fmt.Println()",
];

function splitDocPath(path: string): { pagePath: string; fragment: string | null } {
  const hashIndex = path.indexOf("#");
  if (hashIndex < 0) return { pagePath: path || "index", fragment: null };
  return {
    pagePath: path.slice(0, hashIndex) || "index",
    fragment: path.slice(hashIndex + 1) || null,
  };
}

function findEntry(entries: GoDocEntry[], path: string): GoDocEntry | undefined {
  return entries.find((entry) => entry.path === path);
}

function definedEntries(entries: Array<GoDocEntry | undefined>): GoDocEntry[] {
  return entries.filter((entry): entry is GoDocEntry => Boolean(entry));
}

async function GoExplorerLoader({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const params = (await searchParams) ?? {};
  const rawView = typeof params.view === "string" ? params.view : "";
  const rawQuery = typeof params.q === "string" ? params.q : "";
  const rawType = typeof params.type === "string" ? params.type : "all";
  const rawKind = typeof params.kind === "string" ? params.kind : "all";
  const parsedPage = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const requestedDoc = typeof params.doc === "string" ? params.doc : null;
  const initialMode: GoExplorerMode = requestedDoc
    ? "doc"
    : rawView === "patterns"
      ? "patterns"
      : rawView === "libraries"
        ? "libraries"
        : rawView === "index" ||
            rawQuery.trim() ||
            rawType !== "all" ||
            rawKind !== "all" ||
            requestedPage > 1
          ? "index"
          : "home";
  const [initial, index] = await Promise.all([
    queryGoEntries({
      q: rawQuery,
      type: rawType,
      kind: rawKind,
      page: requestedPage,
      limit: PAGE_SIZE,
    }),
    getGoIndex(),
  ]);

  const selection = requestedDoc
    ? {
        ...splitDocPath(requestedDoc),
        path: requestedDoc,
        label:
          findEntry(index?.entries ?? initial.entries, requestedDoc)?.name ??
          findEntry(
            index?.entries ?? initial.entries,
            `${splitDocPath(requestedDoc).pagePath}/index`,
          )?.name ??
          null,
      }
    : null;
  const initialPageData = selection ? await getGoPage(selection.pagePath) : null;
  const featuredEntries = definedEntries(
    FEATURED_ENTRY_NAMES.map((name) => index?.entries.find((entry) => entry.name === name)),
  );
  const libraries = await getGoLibraries(index?.entries ?? []);

  return (
    <GoExplorer
      initial={initial}
      initialMode={initialMode}
      initialCategory={typeof params.category === "string" ? params.category : undefined}
      initialPattern={typeof params.pattern === "string" ? params.pattern : undefined}
      initialQuery={rawQuery}
      initialType={rawType}
      initialKind={rawKind}
      initialPage={initial.page}
      initialSelection={selection}
      initialPageData={initialPageData}
      featuredEntries={featuredEntries}
      libraries={libraries}
    />
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <div className="min-h-dvh">
      <Suspense fallback={<GoExplorerSkeleton />}>
        <GoExplorerLoader searchParams={searchParams} />
      </Suspense>
    </div>
  );
}
