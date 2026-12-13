'use client';

import { EmptyState } from '@/components/common/state-views';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { ROLE_META } from '@/config/roles';
import { useAuth } from '@/providers/auth-provider';
import { SEED_DEMO_USERS } from '@/services/mock/seed-data';

export function OrganizationTeamView() {
  const { user } = useAuth();
  if (!user) return null;

  const seededMembers = SEED_DEMO_USERS.filter(
    (member) => member.organizationId === user.organizationId,
  );
  const members = seededMembers.some((m) => m.id === user.id)
    ? seededMembers
    : [user, ...seededMembers];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Teams & Access</h1>
        <p className="mt-1 text-sm text-slate-600">
          Member roles and workspace permissions scoped strictly to {user.organizationName}.
        </p>
      </div>

      {members.length === 0 ? (
        <EmptyState
          title="No team members provisioned"
          description="No members are currently listed for this organization."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {members.map((member) => (
            <Card key={member.id}>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{member.fullName}</CardTitle>
                  <Badge tone="brand">{ROLE_META[member.role].label}</Badge>
                </div>
                <CardDescription>{member.jobTitle}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-slate-500">
                Email: {member.email} · Scope: {member.organizationName}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
