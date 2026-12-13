'use client';

import { Workflow } from 'lucide-react';
import { EmptyState } from '@/components/common/state-views';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/providers/auth-provider';
import { SEED_WORKFLOW_RULES } from '@/services/mock/seed-data';

export function ProjectManagerWorkflowsView() {
  const { user } = useAuth();
  if (!user) return null;

  const rules = SEED_WORKFLOW_RULES.filter(
    (rule) => rule.organizationId === user.organizationId,
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workflow Automation Rules</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configured project triggers and SLA escalation rules for {user.organizationName} (mock demonstration data).
        </p>
      </div>

      {rules.length === 0 ? (
        <EmptyState
          title="No workflow rules configured"
          description="This organization does not have any automated workflow rules yet."
        />
      ) : (
        <div className="space-y-3">
          {rules.map((rule) => (
            <Card key={rule.id}>
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Workflow className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                    <CardTitle>{rule.name}</CardTitle>
                  </div>
                  <Badge tone={rule.enabled ? 'success' : 'neutral'}>
                    {rule.enabled ? 'Enabled' : 'Paused'}
                  </Badge>
                </div>
                <CardDescription>Trigger: {rule.trigger}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>Action: {rule.action}</span>
                <span className="text-xs font-medium text-slate-500">
                  {rule.executionsThisWeek} runs this week
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
