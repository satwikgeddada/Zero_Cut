export default function Loading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="animate-pulse space-y-5">
        <div className="h-5 w-32 rounded-full bg-ink/[0.07]" />
        <div className="h-12 w-3/4 rounded-xl bg-ink/[0.07]" />
        <div className="grid gap-4 sm:grid-cols-3">
          {[1, 2, 3].map((item) => (
            <div key={item} className="h-36 rounded-2xl bg-ink/[0.07]" />
          ))}
        </div>
      </div>
    </main>
  );
}
