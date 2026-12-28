import { Suspense } from "react";
import { GoExplorer } from "@/components/go-explorer";
import { GoExplorerSkeleton } from "@/components/go-explorer-skeleton";
import { getGoPage, queryGoEntries } from "@/lib/go-docs";
import type { GoDocEntry } from "@/lib/go-docs-types";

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

async function GoExplorerLoader({
  searchParams,
}: {
  searchParams: PageProps<"/">["searchParams"];
}) {
  const params = (await searchParams) ?? {};
  const rawQuery = typeof params.q === "string" ? params.q : "";
  const rawType = typeof params.type === "string" ? params.type : "all";
  const parsedPage = Number.parseInt(typeof params.page === "string" ? params.page : "1", 10);
  const requestedPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const initial = await queryGoEntries({
    q: rawQuery,
    type: rawType,
    page: requestedPage,
    limit: 80,
  });

  const requestedDoc = typeof params.doc === "string" ? params.doc : null;
  const firstPackageEntry =
    initial.entries.find((entry) => !entry.path.includes("#")) ?? initial.entries[0];
  const autoEntry =
    !requestedDoc && !rawQuery.trim() && rawType === "all" ? firstPackageEntry : undefined;
  const selectionPath = requestedDoc ?? autoEntry?.path ?? null;
  const selectionFromEntry = selectionPath ? findEntry(initial.entries, selectionPath) : undefined;
  const selection = selectionPath
    ? {
        ...splitDocPath(selectionPath),
        path: selectionPath,
        label: selectionFromEntry?.name ?? autoEntry?.name ?? null,
      }
    : null;
  const initialPageData = selection ? await getGoPage(selection.pagePath) : null;

  return (
    <GoExplorer
      initial={initial}
      initialQuery={rawQuery}
      initialType={rawType}
      initialPage={initial.page}
      initialSelection={selection}
      initialPageData={initialPageData}
    />
  );
}

export default function Home({ searchParams }: PageProps<"/">) {
  return (
    <main className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <Suspense fallback={<GoExplorerSkeleton />}>
        <GoExplorerLoader searchParams={searchParams} />
      </Suspense>
    </main>
  );
}
