import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { DashboardMetric } from '@/types/domain';

export function MetricCards({ metrics }: { metrics: DashboardMetric[] }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {metrics.map((metric) => (
        <Card key={metric.id}>
          <CardContent className="p-5">
            <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {metric.label}
            </p>
            <div className="mt-2 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {metric.value}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                  metric.trend === 'up' && 'bg-emerald-50 text-emerald-700',
                  metric.trend === 'down' && 'bg-rose-50 text-rose-700',
                  metric.trend === 'neutral' && 'bg-slate-100 text-slate-600',
                )}
              >
                {metric.trend === 'up' && (
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {metric.trend === 'down' && (
                  <ArrowDownRight className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {metric.trend === 'neutral' && (
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {metric.delta}
              </span>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
