import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";

export default function RoadmapPage() {
  const business = [
    "Depth-first category expansion",
    "City-by-city density and response SLAs",
    "Provider subscription and retention",
    "Transparent pricing and zero commission",
  ];

  const technical = [
    ["Stateless backend", "Horizontally scalable API routes"],
    ["PostGIS", "Geospatial provider and service coverage"],
    ["Job queue", "Diagnosis, matching and reminders"],
    ["Model cost routing", "Fast models for simple work; stronger models for complex work"],
    ["City config", "Prices, categories and coverage from configuration"],
    ["Channel-agnostic agent API", "Web, WhatsApp, voice and mobile reuse"],
  ];

  const expansion = [
    ["Depth", "Deeper home-repair coverage and quality controls"],
    ["Geography", "Regional pricing, languages and city density"],
    ["Channels", "WhatsApp, IVR, voice and native mobile"],
    ["Verticals", "Appliances, automotive, care and local services"],
  ];

  const futureFeatures = [
    "WhatsApp integration",
    "Voice assistant",
    "Telugu and Hindi conversations",
    "UPI payments",
    "Provider ID verification",
    "Provider AI assistant",
    "Onboarding AI agent",
    "Demand heatmap",
    "Mobile app",
    "New verticals",
  ];

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <Badge tone="gray">Scalability roadmap</Badge>
      <h1 className="mt-4 text-3xl font-black sm:text-4xl">
        Built to scale from one city to every service.
      </h1>

      <section className="mt-10">
        <h2 className="text-xl font-black">Business</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {business.map((item) => (
            <Card key={item} className="p-5">
              <p className="font-bold">{item}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-black">Technical</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {technical.map(([title, text]) => (
            <Card key={title} className="p-5">
              <Badge tone="green">{title}</Badge>
              <p className="mt-3 text-sm leading-6 text-ink/65">{text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-black">Product expansion</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          {expansion.map(([title, text]) => (
            <Card key={title} className="p-5">
              <h3 className="font-bold">{title}</h3>
              <p className="mt-2 text-sm leading-6 text-ink/65">{text}</p>
            </Card>
          ))}
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-xl font-black">Future features</h2>
        <Card className="mt-4 p-5">
          <ul className="grid gap-3 text-sm text-ink/70 sm:grid-cols-2">
            {futureFeatures.map((feature) => (
              <li key={feature} className="rounded-xl bg-cream px-4 py-3">
                {feature}
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </main>
  );
}
