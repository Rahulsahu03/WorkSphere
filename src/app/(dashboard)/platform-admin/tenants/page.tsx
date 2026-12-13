import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatShortDate } from '@/lib/utils';
import { SEED_ORGANIZATIONS } from '@/services/mock/seed-data';

export default function PlatformTenantsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Tenant Organizations</h1>
        <p className="mt-1 text-sm text-slate-600">
          Multi-tenant directory managed by Platform Administrators (demo mock directory).
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {SEED_ORGANIZATIONS.map((org) => (
          <Card key={org.id}>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle>{org.name}</CardTitle>
                <Badge tone={org.status === 'active' ? 'success' : 'warning'} className="capitalize">
                  {org.status}
                </Badge>
              </div>
              <CardDescription>Slug: {org.slug}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-slate-600">
              <div className="flex justify-between">
                <span>Subscription Plan</span>
                <span className="font-medium capitalize text-slate-900">{org.plan}</span>
              </div>
              <div className="flex justify-between">
                <span>Members</span>
                <span className="font-medium text-slate-900">{org.memberCount}</span>
              </div>
              <div className="flex justify-between">
                <span>Active Projects</span>
                <span className="font-medium text-slate-900">{org.activeProjectsCount}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-400">
                <span>Provisioned</span>
                <span>{formatShortDate(org.createdAt)}</span>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
