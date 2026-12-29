import { Skeleton } from "@/components/ui/skeleton";

export function GoListSkeleton() {
  return (
    <div className="flex flex-col">
      {Array.from({ length: 7 }).map((_, index) => (
        <div key={index} className="api-row">
          <div className="row-link">
            <Skeleton className="size-[18px] rounded-md" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-3/5" />
              <Skeleton className="h-3 w-2/5" />
            </div>
          </div>
          <Skeleton className="size-8 rounded-lg" />
        </div>
      ))}
    </div>
  );
}

export function GoDocSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
      </div>
      <Skeleton className="h-36 w-full rounded-xl" />
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-10/12" />
        <Skeleton className="h-4 w-3/4" />
      </div>
      <Skeleton className="h-28 w-full rounded-xl" />
    </div>
  );
}

export function GoExplorerSkeleton() {
  return (
    <>
      <header className="site-header">
        <div className="frame header-inner">
          <div className="flex items-center gap-3">
            <Skeleton className="size-8 rounded-full" />
            <Skeleton className="hidden h-5 w-24 min-[361px]:block" />
          </div>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
            <Skeleton className="size-8 rounded-lg" />
          </div>
        </div>
      </header>
      <main className="site-main">
        <section className="hero">
          <div className="frame hero-inner">
            <Skeleton className="h-12 w-[min(680px,78%)]" />
            <Skeleton className="mt-5 h-4 w-[min(520px,68%)]" />
            <Skeleton className="mt-8 h-14 w-[min(560px,100%)] rounded-xl" />
          </div>
        </section>
        <div className="frame home-body">
          {Array.from({ length: 3 }, (_, index) => (
            <Skeleton key={index} className="h-96 rounded-xl" />
          ))}
        </div>
      </main>
    </>
  );
}
