/** Instant skeleton for the public catalog while products stream in. */
export default function CatalogLoading() {
  return (
    <div className="animate-pulse">
      <div className="h-14 bg-white/80 border-b border-black/[0.06]" />
      <main className="max-w-[1180px] mx-auto px-4 sm:px-6">
        <div className="pt-8 sm:pt-12 pb-6 sm:pb-8 space-y-3">
          <div className="h-9 sm:h-11 w-72 max-w-full rounded-full bg-black/[0.06]" />
          <div className="h-5 w-56 rounded-full bg-black/[0.04]" />
        </div>
        <div className="flex gap-2.5">
          <div className="h-11 flex-1 rounded-full bg-white" />
          <div className="h-11 w-40 rounded-full bg-white hidden sm:block" />
          <div className="h-11 w-24 rounded-full bg-black/[0.08]" />
        </div>
        <div className="pt-6 pb-4">
          <div className="h-4 w-24 rounded-full bg-black/[0.05]" />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="rounded-[18px] bg-white overflow-hidden">
              <div className="aspect-square p-8">
                <div className="h-full w-full rounded-2xl bg-store-bg" />
              </div>
              <div className="px-4 sm:px-5 pb-5 space-y-2.5">
                <div className="h-4 rounded-full bg-store-bg w-5/6" />
                <div className="h-3 rounded-full bg-store-bg w-1/2" />
                <div className="h-4 rounded-full bg-store-bg w-1/3 mt-4" />
                <div className="h-9 rounded-full bg-store-bg" />
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
