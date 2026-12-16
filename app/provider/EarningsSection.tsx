"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

type MonthPoint = {
  label: string;
  zerocut: number;
  commission: number;
};

export function EarningsSection({
  totalEarned,
  commissionTaken,
  monthly,
}: {
  totalEarned: number;
  commissionTaken: number;
  monthly: MonthPoint[];
}) {
  const [displayAmount, setDisplayAmount] = useState(0);
  const flatFee = 2000;
  const moneyKept = Math.max(commissionTaken - flatFee, 0);

  useEffect(() => {
    const duration = 900;
    const startedAt = performance.now();

    function animate(now: number) {
      const progress = Math.min((now - startedAt) / duration, 1);
      setDisplayAmount(Math.round(moneyKept * progress));
      if (progress < 1) requestAnimationFrame(animate);
    }

    const frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, [moneyKept]);

  if (totalEarned === 0) {
    return (
      <section className="space-y-4">
        <h2 className="text-2xl font-black">Earnings</h2>
        <Card className="p-6">
          <p className="text-base font-bold text-ink">
            No completed job earnings yet
          </p>
          <p className="mt-2 text-sm text-ink/65">
            Complete your first job to see your live earnings, your 6-month
            take-home chart, and how much you keep compared to a typical 25%
            commission platform (with ZeroCut&apos;s ₹2,000 flat monthly fee).
          </p>
        </Card>
      </section>
    );
  }

  return (
    <section className="mt-10 space-y-5">
      <h2 className="text-2xl font-black">Earnings</h2>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-bold text-ink/50">Total earned</p>
          <p className="mt-2 text-2xl font-black">
            ₹{totalEarned.toLocaleString("en-IN")}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold text-ink/50">25% platform would take</p>
          <p className="mt-2 text-2xl font-black text-coral">
            ₹{commissionTaken.toLocaleString("en-IN")}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold text-ink/50">Flat ZeroCut fee</p>
          <p className="mt-2 text-2xl font-black">₹2,000</p>
        </Card>
        <Card className="bg-ink p-5 text-white">
          <p className="text-xs font-bold text-white/60">Money kept</p>
          <p className="mt-2 text-2xl font-black text-lime">
            ₹{displayAmount.toLocaleString("en-IN")}
          </p>
          <p className="mt-1 text-xs text-white/60">
            ₹{commissionTaken.toLocaleString("en-IN")} commission avoided minus ₹2,000 fee
          </p>
        </Card>
      </div>

      <Card className="p-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-bold">6-month take-home</p>
            <p className="text-xs text-ink/50">ZeroCut vs 25% commission</p>
          </div>
          <div className="flex gap-3 text-xs">
            <span><b className="text-green">■</b> ZeroCut</span>
            <span><b className="text-coral">■</b> 25% platform</span>
          </div>
        </div>
        <div className="mt-6 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthly} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip
                formatter={(value: number) =>
                  `₹${Number(value).toLocaleString("en-IN")}`
                }
              />
              <Bar dataKey="zerocut" name="ZeroCut" fill="#18794E" radius={[6, 6, 0, 0]} />
              <Bar dataKey="commission" name="25% platform" fill="#F4A261" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </section>
  );
}
