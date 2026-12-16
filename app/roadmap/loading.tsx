export default function RoadmapLoading() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <div className="animate-pulse">
        <div className="h-5 w-36 rounded-full bg-ink/[0.07]" />
        <div className="mt-4 h-12 w-3/4 rounded-xl bg-ink/[0.07]" />
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((item) => (
            <div key={item} className="h-32 rounded-2xl bg-ink/[0.07]" />
          ))}
        </div>
      </div>
    </main>
  );
}
