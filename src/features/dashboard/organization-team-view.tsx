'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MailPlus, Users } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, LoadingState } from '@/components/common/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Select } from '@/components/ui/input';
import { APP_CONFIG } from '@/config/app';
import { ROLE_META } from '@/config/roles';
import { useAuth } from '@/providers/auth-provider';
import { SEED_DEMO_USERS } from '@/services/mock/seed-data';
import { workspaceApi } from '@/services/workspace/workspace-api';
import type { UserRole } from '@/types/auth';

export function OrganizationTeamView() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const isApi = APP_CONFIG.dataAdapterMode === 'api';

  const [teamName, setTeamName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'project_manager' | 'team_member'>('team_member');
  const [feedback, setFeedback] = useState<string | null>(null);

  const membersQuery = useQuery({
    queryKey: ['org-members', user?.organizationId],
    queryFn: () => workspaceApi.listMembers(),
    enabled: Boolean(user && isApi),
  });
  const teamsQuery = useQuery({
    queryKey: ['org-teams', user?.organizationId],
    queryFn: () => workspaceApi.listTeams(),
    enabled: Boolean(user && isApi),
  });
  const invitesQuery = useQuery({
    queryKey: ['org-invitations', user?.organizationId],
    queryFn: () => workspaceApi.listInvitations(),
    enabled: Boolean(user && isApi),
  });

  if (!user) return null;

  const seededMembers = SEED_DEMO_USERS.filter(
    (member) => member.organizationId === user.organizationId,
  );
  const fallbackMembers = seededMembers.some((m) => m.id === user.id)
    ? seededMembers
    : [user, ...seededMembers];

  const members = isApi && membersQuery.data ? membersQuery.data.members : fallbackMembers;

  const handleCreateTeam = async () => {
    if (!teamName.trim() || !isApi) return;
    setFeedback(null);
    await workspaceApi.createTeam({ name: teamName.trim(), description: 'Workspace squad' });
    setTeamName('');
    await queryClient.invalidateQueries({ queryKey: ['org-teams'] });
  };

  const handleInvite = async () => {
    if (!inviteEmail.trim() || !isApi) return;
    setFeedback(null);
    try {
      const res = await workspaceApi.createInvitation({
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      setInviteEmail('');
      setFeedback(`Invitation queued for ${res.invitation.email}.`);
      await queryClient.invalidateQueries({ queryKey: ['org-invitations'] });
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send invitation.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Teams & Access</h1>
        <p className="mt-1 text-sm text-slate-600">
          Member roles, teams, and invitations scoped strictly to {user.organizationName}.
        </p>
      </div>

      {isApi && (membersQuery.isLoading || teamsQuery.isLoading) ? (
        <LoadingState title="Loading organization members & teams..." />
      ) : members.length === 0 ? (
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
                  <Badge tone="brand">
                    {ROLE_META[member.role as UserRole]?.label ?? member.role}
                  </Badge>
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

      {isApi && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>Teams</CardTitle>
              </div>
              <CardDescription>Organize delivery squads inside {user.organizationName}.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex gap-2">
                <Input
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="New team name..."
                  aria-label="New team name"
                />
                <Button onClick={handleCreateTeam} disabled={!teamName.trim()}>
                  Create Team
                </Button>
              </div>
              <ul className="space-y-2 text-sm">
                {(teamsQuery.data?.teams ?? []).map((team) => (
                  <li key={team.id} className="rounded-lg border border-slate-200 p-3">
                    <p className="font-medium text-slate-900">{team.name}</p>
                    <p className="text-xs text-slate-500">
                      {team.members.length} assigned members
                    </p>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center gap-2">
                <MailPlus className="h-4 w-4 text-indigo-600" aria-hidden="true" />
                <CardTitle>User Invitations</CardTitle>
              </div>
              <CardDescription>Invite collaborators via background email job queue.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {feedback && (
                <p role="status" className="rounded bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                  {feedback}
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  type="email"
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="teammate@company.com"
                  aria-label="Invite email"
                />
                <Select
                  aria-label="Invite role"
                  value={inviteRole}
                  onChange={(e) =>
                    setInviteRole(e.target.value as 'project_manager' | 'team_member')
                  }
                  className="sm:w-44"
                >
                  <option value="team_member">Team Member</option>
                  <option value="project_manager">Project Manager</option>
                </Select>
                <Button onClick={handleInvite} disabled={!inviteEmail.trim()}>
                  Invite
                </Button>
              </div>
              <ul className="space-y-2 text-xs">
                {(invitesQuery.data?.invitations ?? []).map((inv) => (
                  <li
                    key={inv.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2"
                  >
                    <span>
                      <strong className="text-slate-900">{inv.email}</strong> ({inv.role})
                    </span>
                    <div className="flex items-center gap-2">
                      <Badge tone={inv.status === 'pending' ? 'warning' : 'neutral'}>
                        {inv.status}
                      </Badge>
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={async () => {
                            await workspaceApi.revokeInvitation(inv.id);
                            await queryClient.invalidateQueries({ queryKey: ['org-invitations'] });
                          }}
                          className="text-rose-600 hover:underline"
                        >
                          Revoke
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
