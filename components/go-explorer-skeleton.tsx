import { Skeleton } from "@/components/ui/skeleton";

export function GoListSkeleton() {
  return (
    <div className="flex flex-col gap-2 p-1">
      {Array.from({ length: 7 }).map((_, index) => (
        <div key={index} className="flex flex-col gap-1.5 px-1.5 py-1.5">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function GoDocSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-8 w-56" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <Skeleton className="h-36 w-full" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-10/12" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <Skeleton className="h-28 w-full" />
    </div>
  );
}

export function GoExplorerSkeleton() {
  return (
    <div className="flex h-dvh min-h-0 flex-col overflow-hidden">
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b px-4">
        <div className="flex items-center gap-3">
          <Skeleton className="size-8 rounded-lg" />
          <div className="flex flex-col gap-1">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-3 w-40" />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-5 w-16 rounded-full" />
          <Skeleton className="h-5 w-20 rounded-full" />
        </div>
      </header>
      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,45%)_minmax(0,1fr)] md:grid-cols-[360px_1fr] md:grid-rows-1">
        <aside className="flex min-h-0 flex-col border-b md:border-r md:border-b-0">
          <div className="flex shrink-0 flex-col gap-2 border-b p-3">
            <Skeleton className="h-8 w-full rounded-lg" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
          <div className="min-h-0 flex-1 p-2">
            <GoListSkeleton />
          </div>
        </aside>
        <section className="flex min-h-0 min-w-0 flex-col">
          <div className="flex h-14 shrink-0 items-center border-b px-4">
            <Skeleton className="h-5 w-40" />
          </div>
          <div className="mx-auto w-full max-w-4xl px-5 py-6 md:px-8">
            <GoDocSkeleton />
          </div>
        </section>
      </div>
    </div>
  );
}
