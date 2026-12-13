import { ArrowRight, Bot, FolderKanban, Layers, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const ROLE_CARDS = [
  {
    title: 'Platform Administrator',
    href: '/platform-admin',
    description: 'Monitor tenant organizations, platform health, and security policies.',
  },
  {
    title: 'Organization Owner',
    href: '/organization',
    description: 'Govern organization workspaces, teams, projects, and workflow rules.',
  },
  {
    title: 'Project Manager',
    href: '/project-manager',
    description: 'Coordinate milestones, sprint tasks, and workflow automation rules.',
  },
  {
    title: 'Team Member',
    href: '/member',
    description: 'Focus on assigned deliverables, status updates, and task priorities.',
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 font-bold text-white">
              W
            </div>
            <span className="text-base font-bold text-slate-900">WorkSphere</span>
            <Badge tone="brand">Assessment 01</Badge>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Sign in
            </Link>
            <Link
              href="/register"
              className="rounded-lg bg-indigo-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="max-w-3xl">
          <Badge tone="info">Multi-Tenant SaaS Frontend Architecture</Badge>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
            Multi-tenant project delivery, workflow automation, and grounded AI assistance.
          </h1>
          <p className="mt-4 text-base text-slate-600">
            WorkSphere provides dedicated workspace layouts for Platform Administrators, Organization Owners, Project Managers, and Team Members using modular React Query adapters and Zod-validated forms.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-indigo-600 px-5 text-sm font-medium text-white hover:bg-indigo-700"
            >
              Open Demo Login
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
            <Link
              href="/register"
              className="inline-flex h-11 items-center rounded-lg border border-slate-300 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Register Demo Org
            </Link>
          </div>
        </div>

        <section aria-label="Core capabilities" className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
          <Card>
            <CardHeader>
              <Layers className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle>Role-Specific Layouts</CardTitle>
              <CardDescription>
                Tailored sidebars, headers, metrics, and route guards for all four user personas.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <FolderKanban className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle>Projects & Tasks</CardTitle>
              <CardDescription>
                Filterable tables, React Hook Form + Zod validation, and full loading/empty/error states.
              </CardDescription>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader>
              <Bot className="h-5 w-5 text-indigo-600" aria-hidden="true" />
              <CardTitle>Optional AI Assistant</CardTitle>
              <CardDescription>
                Deterministic mock streaming, cancellation, source citations, feedback, and answer correction.
              </CardDescription>
            </CardHeader>
          </Card>
        </section>

        <section aria-label="Protected role routes" className="mt-10">
          <div className="mb-4 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-slate-600" aria-hidden="true" />
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
              Protected Role Workspaces
            </h2>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {ROLE_CARDS.map((card) => (
              <Link key={card.href} href={card.href} className="group">
                <Card className="h-full transition-colors group-hover:border-indigo-300">
                  <CardContent className="p-5">
                    <h3 className="font-semibold text-slate-900 group-hover:text-indigo-700">
                      {card.title}
                    </h3>
                    <p className="mt-1.5 text-xs text-slate-500">{card.description}</p>
                  </CardContent>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
