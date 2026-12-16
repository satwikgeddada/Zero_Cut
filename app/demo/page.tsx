import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { DEMO_ACCOUNTS } from "@/lib/demoAccounts";
import { DemoControls } from "./DemoControls";

export const dynamic = "force-dynamic";

export default function DemoPage({
  searchParams,
}: {
  searchParams: { key?: string };
}) {
  const requiredKey = process.env.DEMO_ADMIN_KEY;
  const authorized = !requiredKey || searchParams.key === requiredKey;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <Badge tone="gray">Demo controls</Badge>
      <h1 className="mt-4 text-3xl font-black sm:text-4xl">
        Demo reset & preloaded scenario
      </h1>

      {!authorized ? (
        <Card className="mt-8 border-red-200 bg-red-50 p-6">
          <p className="font-bold text-red-700">
            Access denied. Append <code>?key=&lt;DEMO_ADMIN_KEY&gt;</code> to
            unlock demo reset controls.
          </p>
        </Card>
      ) : (
        <div className="mt-8 space-y-6">
          <DemoControls demoKey={searchParams.key} />

          <Card className="p-5 sm:p-6">
            <h2 className="text-lg font-black">Demo accounts</h2>
            <p className="mt-1 text-xs text-ink/60">
              Created and restored automatically whenever you click Reset or
              Load scenario.
            </p>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-cream p-4 text-sm">
                <Badge>Customer</Badge>
                <p className="mt-2 font-bold">{DEMO_ACCOUNTS.customer.email}</p>
                <p className="text-xs text-ink/65">
                  Password: {DEMO_ACCOUNTS.customer.password}
                </p>
              </div>
              <div className="rounded-xl bg-cream p-4 text-sm">
                <Badge tone="green">Provider</Badge>
                <p className="mt-2 font-bold">{DEMO_ACCOUNTS.provider.email}</p>
                <p className="text-xs text-ink/65">
                  Password: {DEMO_ACCOUNTS.provider.password}
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}
    </main>
  );
}
