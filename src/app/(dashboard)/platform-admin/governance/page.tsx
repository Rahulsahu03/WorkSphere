import { ShieldCheck } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export default function PlatformGovernancePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Security & Audit Governance</h1>
        <p className="mt-1 text-sm text-slate-600">
          Frontend architectural boundaries and planned Assessment 02–04 server controls.
        </p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-indigo-600" aria-hidden="true" />
            <CardTitle>Assessment 01 Security Posture</CardTitle>
          </div>
          <CardDescription>
            Clear distinction between UI navigation guards and production backend enforcement.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-slate-700">
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
            <span>Frontend Role Guard & Tenant Scoping</span>
            <Badge tone="success">Active (Mock Mode)</Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
            <span>AI Cross-Tenant Prompt Refusal</span>
            <Badge tone="success">Active (Deterministic)</Badge>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
            <span>Backend JWT / PostgreSQL RLS / Immutable Audit Log</span>
            <Badge tone="neutral">Planned (Assessments 02–04)</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
