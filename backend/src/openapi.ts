export const openApiDocument = {
  openapi: '3.1.0',
  info: {
    title: 'WorkSphere Core Business & AI Gateway API',
    version: '1.0.0',
    description:
      'Versioned multi-tenant REST API for WorkSphere (Organizations, Invitations, Teams, Projects, Milestones, Tasks with optimistic concurrency, Subtasks, Comments, Attachments, Workflows, Notifications, Audit Logs, Webhooks, and Server-Side AI Gateway).',
  },
  servers: [{ url: 'http://localhost:4000/api/v1', description: 'Local Express API v1' }],
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/auth/register': {
      post: {
        summary: 'Register new organization and user account',
        security: [],
        responses: { '201': { description: 'Registered with access + refresh tokens' }, '409': { description: 'Email already exists' } },
      },
    },
    '/auth/login': {
      post: {
        summary: 'Authenticate and obtain JWT access + rotating refresh token',
        security: [],
        responses: { '200': { description: 'Authenticated' }, '401': { description: 'Invalid credentials' } },
      },
    },
    '/auth/refresh': {
      post: {
        summary: 'Rotate refresh token and issue fresh access token',
        security: [],
        responses: { '200': { description: 'Token rotated' }, '401': { description: 'Revoked or reused token' } },
      },
    },
    '/auth/logout': {
      post: {
        summary: 'Revoke active refresh token family',
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: { summary: 'Get current authenticated user profile', responses: { '200': { description: 'User profile' } } },
    },
    '/auth/profile': {
      patch: { summary: 'Update profile preferences', responses: { '200': { description: 'Updated profile' } } },
    },
    '/organizations': {
      get: { summary: 'List organizations (all for platform_admin; own org for tenant users)', responses: { '200': { description: 'Organizations list' } } },
    },
    '/organizations/members': {
      get: { summary: 'List members in active organization', responses: { '200': { description: 'Organization members' } } },
    },
    '/teams': {
      get: { summary: 'List teams in organization', responses: { '200': { description: 'Teams list' } } },
      post: { summary: 'Create team (Org Owner / Project Manager)', responses: { '201': { description: 'Team created' } } },
    },
    '/invitations': {
      get: { summary: 'List organization invitations', responses: { '200': { description: 'Invitations' } } },
      post: { summary: 'Invite user to organization and enqueue email job', responses: { '201': { description: 'Invitation created' } } },
    },
    '/invitations/accept': {
      post: { summary: 'Accept invitation token', responses: { '200': { description: 'Joined organization' } } },
    },
    '/projects': {
      get: { summary: 'List tenant-scoped projects', responses: { '200': { description: 'Projects list' } } },
      post: { summary: 'Create project & index AI retrieval chunk', responses: { '201': { description: 'Project created' } } },
    },
    '/projects/{id}': {
      get: { summary: 'Get project details, milestones, and activity', responses: { '200': { description: 'Project detail' } } },
      patch: { summary: 'Update project with optional optimistic version check', responses: { '200': { description: 'Updated' }, '409': { description: 'Version conflict' } } },
    },
    '/tasks': {
      get: { summary: 'List tenant-scoped tasks', responses: { '200': { description: 'Tasks list' } } },
      post: { summary: 'Create task, index AI chunk, and enqueue workflow job', responses: { '201': { description: 'Task created' } } },
    },
    '/tasks/{id}': {
      get: { summary: 'Get task details, subtasks, comments, attachments, and activity', responses: { '200': { description: 'Task detail' } } },
      patch: { summary: 'Update task with optimistic concurrency version check', responses: { '200': { description: 'Task updated' }, '409': { description: 'Stale task version conflict' } } },
    },
    '/tasks/{taskId}/attachments': {
      post: { summary: 'Upload validated file attachment to task', responses: { '201': { description: 'Attachment uploaded' } } },
    },
    '/attachments/{id}/download': {
      get: { summary: 'Download tenant-protected task attachment', responses: { '200': { description: 'Binary file download' } } },
    },
    '/workflows': {
      get: { summary: 'List organization workflow rules', responses: { '200': { description: 'Workflow rules' } } },
      post: { summary: 'Create workflow rule', responses: { '201': { description: 'Rule created' } } },
    },
    '/notifications': {
      get: { summary: 'List organization notifications', responses: { '200': { description: 'Notifications list' } } },
    },
    '/audit': {
      get: { summary: 'List immutable audit logs (Org Owner / Platform Admin / Auditor)', responses: { '200': { description: 'Audit logs' } } },
    },
    '/analytics': {
      get: { summary: 'Get delivery analytics (delegates to FastAPI service with Express fallback)', responses: { '200': { description: 'Analytics payload' } } },
    },
    '/ai/chat': {
      post: { summary: 'Grounded server-side AI assistant Q&A (supports NDJSON streaming)', responses: { '200': { description: 'Grounded AI response with sources' } } },
    },
    '/ai/form-assist': {
      post: { summary: 'Server-side AI form drafting assistance', responses: { '200': { description: 'Editable draft suggestion' } } },
    },
    '/ai/proposals': {
      post: { summary: 'Create idempotent AI action proposal awaiting human approval', responses: { '201': { description: 'Proposal pending approval' } } },
    },
    '/ai/proposals/{id}/approve': {
      post: { summary: 'Approve and execute AI action proposal (Org Owner / Project Manager)', responses: { '200': { description: 'Proposal executed' } } },
    },
    '/webhooks/events': {
      post: { summary: 'Signed & idempotent third-party webhook ingestion (HMAC-SHA256)', security: [], responses: { '202': { description: 'Webhook processed' }, '401': { description: 'Invalid signature' } } },
    },
  },
} as const;
