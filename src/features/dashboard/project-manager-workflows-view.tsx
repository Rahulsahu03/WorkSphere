'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Workflow } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/common/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { APP_CONFIG } from '@/config/app';
import { useAuth } from '@/providers/auth-provider';
import { SEED_WORKFLOW_RULES } from '@/services/mock/seed-data';
import { workspaceApi } from '@/services/workspace/workspace-api';

export function ProjectManagerWorkflowsView() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isApi = APP_CONFIG.dataAdapterMode === 'api';

  const [ruleName, setRuleName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState('task.status_changed');

  const workflowsQuery = useQuery({
    queryKey: ['workflows', user?.organizationId],
    queryFn: () => workspaceApi.listWorkflows(),
    enabled: Boolean(user && isApi),
  });

  const executionsQuery = useQuery({
    queryKey: ['workflow-executions', user?.organizationId],
    queryFn: () => workspaceApi.listWorkflowExecutions(),
    enabled: Boolean(user && isApi),
  });

  if (!user) return null;

  const fallbackRules = SEED_WORKFLOW_RULES.filter(
    (rule) => rule.organizationId === user.organizationId,
  );
  const rules = isApi && workflowsQuery.data ? workflowsQuery.data.workflows : fallbackRules;

  const handleCreateRule = async () => {
    if (!ruleName.trim() || !isApi) return;
    await workspaceApi.createWorkflow({
      name: ruleName.trim(),
      triggerEvent,
      actionType: 'notify_manager',
      message: `Automated alert from ${ruleName.trim()}`,
    });
    setRuleName('');
    await queryClient.invalidateQueries({ queryKey: ['workflows'] });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Workflow Automation Rules</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configured project triggers and idempotent SLA rules for {user.organizationName}.
        </p>
      </div>

      {isApi && (
        <Card>
          <CardHeader>
            <CardTitle>Create Workflow Rule</CardTitle>
            <CardDescription>
              Rules execute idempotently when matching task events occur.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 sm:flex-row">
            <Input
              value={ruleName}
              onChange={(e) => setRuleName(e.target.value)}
              placeholder="Rule name (e.g., Alert on Review)"
              aria-label="Workflow rule name"
            />
            <Select
              aria-label="Workflow trigger event"
              value={triggerEvent}
              onChange={(e) => setTriggerEvent(e.target.value)}
              className="sm:w-52"
            >
              <option value="task.created">On Task Created</option>
              <option value="task.status_changed">On Task Status Changed</option>
              <option value="task.overdue">On Task Overdue</option>
            </Select>
            <Button onClick={handleCreateRule} disabled={!ruleName.trim()}>
              Add Rule
            </Button>
          </CardContent>
        </Card>
      )}

      {isApi && workflowsQuery.isLoading ? (
        <LoadingState title="Loading workflow rules..." />
      ) : rules.length === 0 ? (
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
                  <div className="flex items-center gap-2">
                    <Badge tone={rule.enabled ? 'success' : 'neutral'}>
                      {rule.enabled ? 'Enabled' : 'Paused'}
                    </Badge>
                    {isApi && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={async () => {
                          await workspaceApi.toggleWorkflow(rule.id);
                          await queryClient.invalidateQueries({ queryKey: ['workflows'] });
                        }}
                      >
                        {rule.enabled ? 'Pause' : 'Enable'}
                      </Button>
                    )}
                  </div>
                </div>
                <CardDescription>Trigger: {rule.trigger}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
                <span>Action: {rule.action}</span>
                <span className="text-xs font-medium text-slate-500">
                  {rule.executionsThisWeek} executions
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isApi && (executionsQuery.data?.executions.length ?? 0) > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Recent Execution History</CardTitle>
            <CardDescription>Idempotency-key protected workflow runs.</CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2 text-xs">
              {executionsQuery.data!.executions.slice(0, 8).map((ex) => (
                <li
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-200 px-3 py-2"
                >
                  <span className="font-medium text-slate-800">{ex.rule_name}</span>
                  <span className="font-mono text-slate-500">{ex.idempotency_key}</span>
                  <Badge tone="success">{ex.status}</Badge>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
