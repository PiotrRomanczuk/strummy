'use client';

import { useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Button } from '@/components/ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
} from '@/components/ui/responsive-dialog';
import { CalendarPlus, Pencil, Trash2, BarChart2 } from 'lucide-react';
import type { ContentPost, ContentPostStatus, ContentPlatform } from '@/types/ContentPost';
import { useContentPosts, useDeleteContentPost } from './hooks/useContentPosts';
import PostFormDialog from './PostFormDialog';
import PostMetricsForm from './PostMetricsForm';
import { ProductionStatusBadge, type ProductionTone } from './ProductionStatusBadge';
import EmptyState from '@/components/shared/EmptyState';

const STATUS_TONE: Record<ContentPostStatus, ProductionTone> = {
  planned: 'neutral',
  scheduled: 'warn',
  published: 'success',
  archived: 'neutral',
  failed: 'danger',
};

const PLATFORM_LABEL: Record<ContentPlatform, string> = {
  tiktok: 'TikTok',
  instagram: 'Instagram',
  youtube_shorts: 'YT Shorts',
};

const STATUS_LABEL_KEYS: Record<
  ContentPostStatus,
  | 'productionStatusPlanned'
  | 'productionStatusScheduled'
  | 'productionStatusPublished'
  | 'productionStatusArchived'
  | 'productionStatusFailed'
> = {
  planned: 'productionStatusPlanned',
  scheduled: 'productionStatusScheduled',
  published: 'productionStatusPublished',
  archived: 'productionStatusArchived',
  failed: 'productionStatusFailed',
};

interface Props {
  songId: string;
}

export default function PostList({ songId }: Props) {
  const t = useTranslations('Songs');
  const locale = useLocale();
  const { data: posts = [], isLoading } = useContentPosts(songId);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<ContentPost | null>(null);
  const [metricsFor, setMetricsFor] = useState<ContentPost | null>(null);
  const [deleting, setDeleting] = useState<ContentPost | null>(null);
  const remove = useDeleteContentPost(songId);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">
          {t('productionPostsCountHeading', { count: posts.length })}
        </h3>
        <Button size="sm" onClick={() => setShowForm(true)}>
          <CalendarPlus className="mr-1 h-4 w-4" />
          {t('productionSchedulePostButton')}
        </Button>
      </div>

      {isLoading && <p className="text-sm text-[var(--ink-4)]">{t('productionLoadingLabel')}</p>}

      {!isLoading && posts.length === 0 && (
        <EmptyState
          variant="card"
          title={t('productionPostListEmpty')}
          action={{ label: t('productionSchedulePostButton'), onClick: () => setShowForm(true) }}
        />
      )}

      {posts.length > 0 && (
        <ul className="space-y-2">
          {posts.map((p) => (
            <li key={p.id} className="rounded-lg border border-[var(--rule)] bg-[var(--card)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="rounded-full border border-[var(--rule)] px-2 py-0.5 text-xs font-medium">
                    {PLATFORM_LABEL[p.platform]}
                  </span>
                  <ProductionStatusBadge tone={STATUS_TONE[p.status]}>
                    {t(STATUS_LABEL_KEYS[p.status])}
                  </ProductionStatusBadge>
                  {p.scheduled_at && (
                    <span className="text-[var(--ink-4)]">
                      {new Date(p.scheduled_at).toLocaleString(locale, {
                        dateStyle: 'medium',
                        timeStyle: 'short',
                      })}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setMetricsFor(p)}
                    aria-label={t('productionMetricsLabel')}
                  >
                    <BarChart2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setEditing(p)}
                    aria-label={t('productionEditLabel')}
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeleting(p)}
                    aria-label={t('productionDeleteLabel')}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {p.hook && <p className="mt-2 text-sm font-medium">{p.hook}</p>}
              {p.caption && (
                <p className="mt-1 line-clamp-2 text-xs text-[var(--ink-4)]">{p.caption}</p>
              )}
              {(p.views_count > 0 || p.likes_count > 0) && (
                <p className="mt-2 text-xs text-[var(--ink-4)]">
                  {t('productionMetricsLine', {
                    views: p.views_count.toLocaleString(locale),
                    likes: p.likes_count,
                    comments: p.comments_count,
                    shares: p.shares_count,
                    saves: p.saves_count,
                  })}
                  {p.engagement_rate != null && (
                    <span className="ml-1">
                      {t('productionEngagementRate', { rate: p.engagement_rate.toFixed(2) })}
                    </span>
                  )}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}

      {/* Mounted per opening: the form reads the post once. */}
      {(showForm || editing) && (
        <PostFormDialog
          key={editing?.id ?? 'new'}
          songId={songId}
          open
          onOpenChange={(o) => {
            if (!o) {
              setShowForm(false);
              setEditing(null);
            }
          }}
          post={editing}
        />
      )}

      <ResponsiveDialog open={!!metricsFor} onOpenChange={(o) => !o && setMetricsFor(null)}>
        <ResponsiveDialogContent>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>{t('productionUpdateMetricsTitle')}</ResponsiveDialogTitle>
          </ResponsiveDialogHeader>
          {metricsFor && (
            <PostMetricsForm
              songId={songId}
              post={metricsFor}
              onSaved={() => setMetricsFor(null)}
            />
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('productionDeletePostConfirmTitle')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('productionDeletePostConfirmDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('productionCancelButton')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleting && remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) })
              }
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {remove.isPending ? t('productionDeletingLabel') : t('productionDeleteLabel')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
