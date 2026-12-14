'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Download, MessageSquare, Paperclip, Plus } from 'lucide-react';
import { useState } from 'react';
import { ErrorState, LoadingState } from '@/components/common/state-views';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { APP_CONFIG } from '@/config/app';
import { workspaceApi } from '@/services/workspace/workspace-api';
import type { TaskItem } from '@/types/domain';

export function TaskDetailDialog({
  task,
  onClose,
}: {
  task: TaskItem | null;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const [newSubtask, setNewSubtask] = useState('');
  const [newComment, setNewComment] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isApi = APP_CONFIG.dataAdapterMode === 'api';

  const detailQuery = useQuery({
    queryKey: ['task-detail', task?.id],
    queryFn: () => workspaceApi.getTaskDetail(task!.id),
    enabled: Boolean(task && isApi),
  });

  if (!task) return null;

  const handleAddSubtask = async () => {
    if (!newSubtask.trim() || !isApi) return;
    setBusy(true);
    try {
      await workspaceApi.addSubtask(task.id, newSubtask.trim());
      setNewSubtask('');
      await queryClient.invalidateQueries({ queryKey: ['task-detail', task.id] });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleSubtask = async (subtaskId: string, completed: boolean) => {
    if (!isApi) return;
    await workspaceApi.toggleSubtask(subtaskId, !completed);
    await queryClient.invalidateQueries({ queryKey: ['task-detail', task.id] });
  };

  const handleAddComment = async () => {
    if (!newComment.trim() || !isApi) return;
    setBusy(true);
    try {
      await workspaceApi.addComment(task.id, newComment.trim());
      setNewComment('');
      await queryClient.invalidateQueries({ queryKey: ['task-detail', task.id] });
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (file: File | undefined) => {
    if (!file || !isApi) return;
    setUploadError(null);
    setBusy(true);
    try {
      await workspaceApi.uploadAttachment(task.id, file);
      await queryClient.invalidateQueries({ queryKey: ['task-detail', task.id] });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'File upload failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={Boolean(task)}
      onClose={onClose}
      title={`${task.id}: ${task.title}`}
      description={`${task.projectName} · Assignee: ${task.assigneeName}`}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge tone="brand">{task.status.replace('_', ' ')}</Badge>
          <Badge tone="info">Priority: {task.priority}</Badge>
          {task.version !== undefined && (
            <Badge tone="neutral">Version v{task.version}</Badge>
          )}
        </div>

        <p className="text-sm text-slate-700">{task.description}</p>

        {!isApi ? (
          <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-600">
            Running in mock adapter mode. Switch `NEXT_PUBLIC_DATA_ADAPTER=api` with the Express backend running to collaborate on subtasks, comments, attachments, and activity timeline.
          </p>
        ) : detailQuery.isLoading ? (
          <LoadingState title="Loading task details..." />
        ) : detailQuery.isError ? (
          <ErrorState
            message={
              detailQuery.error instanceof Error
                ? detailQuery.error.message
                : 'Failed to load task details.'
            }
            onRetry={() => detailQuery.refetch()}
          />
        ) : detailQuery.data ? (
          <div className="space-y-5">
            {/* Subtasks */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Subtasks ({detailQuery.data.subtasks.length})
              </h3>
              <ul className="space-y-1.5">
                {detailQuery.data.subtasks.map((sub) => (
                  <li
                    key={sub.id}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <input
                      type="checkbox"
                      checked={sub.completed}
                      onChange={() => handleToggleSubtask(sub.id, sub.completed)}
                      className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                    />
                    <span className={sub.completed ? 'line-through text-slate-400' : 'text-slate-800'}>
                      {sub.title}
                    </span>
                  </li>
                ))}
              </ul>
              <div className="flex gap-2">
                <Input
                  value={newSubtask}
                  onChange={(e) => setNewSubtask(e.target.value)}
                  placeholder="Add subtask..."
                  aria-label="New subtask title"
                />
                <Button size="sm" onClick={handleAddSubtask} disabled={busy || !newSubtask.trim()}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </Button>
              </div>
            </section>

            {/* Attachments */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <Paperclip className="h-3.5 w-3.5" aria-hidden="true" />
                  Attachments ({detailQuery.data.attachments.length})
                </h3>
                <label className="cursor-pointer rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  Upload File
                  <input
                    type="file"
                    className="sr-only"
                    onChange={(e) => handleUpload(e.target.files?.[0])}
                  />
                </label>
              </div>
              {uploadError && (
                <p role="alert" className="text-xs text-rose-600">
                  {uploadError}
                </p>
              )}
              <ul className="space-y-1.5">
                {detailQuery.data.attachments.map((att) => (
                  <li
                    key={att.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-800">
                      {att.original_name} ({Math.ceil(att.size_bytes / 1024)} KB)
                    </span>
                    <button
                      type="button"
                      onClick={() => workspaceApi.downloadAttachment(att.id, att.original_name)}
                      className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Comments */}
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                Comments ({detailQuery.data.comments.length})
              </h3>
              <ul className="space-y-2">
                {detailQuery.data.comments.map((c) => (
                  <li key={c.id} className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs">
                    <span className="font-semibold text-slate-900">{c.author_name}</span>
                    <p className="mt-1 text-slate-700">{c.body}</p>
                  </li>
                ))}
              </ul>
              <div className="space-y-2">
                <Textarea
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment..."
                  rows={2}
                />
                <div className="flex justify-end">
                  <Button size="sm" onClick={handleAddComment} disabled={busy || !newComment.trim()}>
                    Post Comment
                  </Button>
                </div>
              </div>
            </section>

            {/* Activity Timeline */}
            <section className="space-y-1.5">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                Activity Timeline ({detailQuery.data.activity.length})
              </h3>
              <ul className="space-y-1 text-xs text-slate-600">
                {detailQuery.data.activity.slice(0, 5).map((ev) => (
                  <li key={ev.id}>
                    • <span className="font-medium text-slate-800">{ev.actor_name}</span> —{' '}
                    {ev.action}
                  </li>
                ))}
              </ul>
            </section>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
