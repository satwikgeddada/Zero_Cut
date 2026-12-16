export default function CustomerLoading() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <div className="animate-pulse space-y-4">
        <div className="h-5 w-28 rounded-full bg-ink/[0.07]" />
        <div className="h-10 w-64 rounded-xl bg-ink/[0.07]" />
        <div className="h-56 rounded-2xl bg-ink/[0.07]" />
      </div>
    </main>
  );
}
