import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { LinkButton } from "@/components/ui/Button";

export default function HomePage() {
  const howItWorks = [
    {
      step: "01",
      title: "Diagnose & price upfront",
      agents: "Diagnosis agent → Pricing agent",
      text: "Describe or photograph the problem, pick a common issue chip, and see AI estimates alongside our 40+ item Indian price guide.",
    },
    {
      step: "02",
      title: "Match & schedule nearby",
      agents: "Matching agent → Scheduling agent",
      text: "View verified nearby providers on the map by trust badge and distance, pick a time slot, and track live status.",
    },
    {
      step: "03",
      title: "Pay direct & 7-day follow-up",
      agents: "Follow-up agent",
      text: "Providers pay a ₹2,000 flat monthly fee with zero job commission. Automatic 7-day check-ins keep quality accountable.",
    },
  ];

  return (
    <main>
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <Badge>AI-powered home help</Badge>
            <h1 className="mt-5 max-w-3xl text-4xl font-black leading-[1.05] tracking-tight sm:text-6xl">
              Zero commission.
              <br />
              Fair prices.
              <br />
              <span className="text-green">Smart agent.</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-ink/65 sm:text-lg">
              Describe or photograph any home problem. ZeroCut diagnoses it,
              benchmarks against our Indian price guide, and matches you with
              nearby verified providers.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <LinkButton href="/customer/new" className="px-6">
                Describe your problem
              </LinkButton>
              <LinkButton href="/prices" variant="secondary">
                Price guide
              </LinkButton>
              <LinkButton href="/roadmap" variant="secondary">
                Roadmap
              </LinkButton>
            </div>
          </div>

          <Card className="p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold">₹2,000 flat fee</p>
              <Badge tone="green">First month free for providers</Badge>
            </div>
            <div className="space-y-3">
              <div className="rounded-xl bg-mint p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-green">
                  ZeroCut
                </p>
                <p className="mt-1 text-2xl font-black">You keep 100%</p>
                <p className="mt-1 text-sm text-ink/65">
                  30-day free trial, then ₹2,000/month — no job commission
                </p>
              </div>
              <div className="rounded-xl border border-ink/[0.08] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-ink/50">
                  Typical platform
                </p>
                <p className="mt-1 text-2xl font-black">They take 25%</p>
                <p className="mt-1 text-sm text-ink/60">
                  Deducted from every completed job
                </p>
              </div>
            </div>
            <div className="mt-4">
              <LinkButton href="/signup" variant="secondary" className="w-full">
                Join as a provider — first month free
              </LinkButton>
            </div>
          </Card>
        </div>
      </section>

      <section className="border-t border-ink/[0.07] bg-white">
        <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <Badge tone="gray">How it works</Badge>
              <h2 className="mt-3 text-2xl font-black sm:text-3xl">
                Five specialized agents, one transparent flow
              </h2>
            </div>
            <div className="flex gap-4 text-sm font-bold">
              <a href="/prices" className="text-green hover:underline">
                Browse prices →
              </a>
              <a href="/roadmap" className="text-ink/70 hover:text-ink">
                View roadmap →
              </a>
            </div>
          </div>

          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {howItWorks.map((item) => (
              <Card key={item.step} className="p-5">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="gray">{item.step}</Badge>
                  <span className="text-xs font-bold text-green">
                    {item.agents}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold">{item.title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink/65">{item.text}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
