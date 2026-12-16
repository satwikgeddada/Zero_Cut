export default function CustomerJobLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="animate-pulse space-y-5">
        <div className="h-5 w-28 rounded-full bg-ink/[0.07]" />
        <div className="h-10 w-52 rounded-xl bg-ink/[0.07]" />
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="space-y-4">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-24 rounded-2xl bg-ink/[0.07]" />
            ))}
          </div>
          <div className="h-72 rounded-2xl bg-ink/[0.07]" />
        </div>
      </div>
    </main>
  );
}
