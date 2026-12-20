"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatPaise } from "@/lib/money";

const TICK = { fill: "var(--muted-foreground)" };

/** Money as bars, sales unless named otherwise. The same figures are in the tables under it. */
export function SalesChart({ data, label, color, what = "Sales" }: { data: { name: string; paise: number }[]; label: string; color: string; what?: string }) {
  return (
    <figure aria-label={label} className="h-56 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 320, height: 224 }}>
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: 4 }}>
          <CartesianGrid vertical={false} strokeOpacity={0.3} />
          <XAxis dataKey="name" tickLine={false} tick={TICK} fontSize={12} minTickGap={8} />
          <YAxis tickLine={false} axisLine={false} tick={TICK} fontSize={12} width={64} tickFormatter={(paise: number) => formatPaise(paise)} />
          <Tooltip
            formatter={(paise) => [formatPaise(Number(paise)), what]}
            cursor={{ fill: "var(--muted)" }}
            contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8 }}
            labelStyle={{ color: "var(--foreground)" }}
            itemStyle={{ color: "var(--foreground)" }}
          />
          <Bar dataKey="paise" fill={color} radius={[4, 4, 0, 0]} maxBarSize={56} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </figure>
  );
}
