export default function PricesLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="animate-pulse space-y-6">
        <div className="h-5 w-36 rounded-full bg-ink/[0.07]" />
        <div className="h-10 w-72 rounded-xl bg-ink/[0.07]" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-44 rounded-2xl bg-ink/[0.07]" />
          ))}
        </div>
      </div>
    </main>
  );
}
