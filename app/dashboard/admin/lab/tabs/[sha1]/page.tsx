import { InfoIcon } from 'lucide-react';
import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { LAB_PATH } from '@/components/lab/lab.helpers';
import { firstGuitarTrack } from '@/components/lab/tabs/lab-tabs.helpers';
import { LabTabDetails } from '@/components/lab/tabs/LabTabDetails';
import { LabTabHeader } from '@/components/lab/tabs/LabTabHeader';
import { TabViewer } from '@/components/lab/tab-viewer/TabViewer';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { requireLabAdmin } from '@/lib/private-data/access';
import { getTab, getTabDetail } from '@/lib/private-data/tabs';

const VIEWER_LABELS = [
  'play',
  'pause',
  'stop',
  'speed',
  'metronome',
  'countIn',
  'loop',
  'track',
  'zoom',
  'loading',
  'playerLoading',
  'error',
  'errorHint',
] as const;

type PageProps = { params: Promise<{ sha1: string }> };

export async function generateMetadata({ params }: PageProps) {
  const { sha1 } = await params;
  const t = await getTranslations('Lab.tabs');
  return { title: getTab(sha1)?.title || t('title') };
}

/** One tab: alphaTab score with playback, and everything the file says about itself. */
export default async function LabTabPage({ params }: PageProps) {
  const { sha1 } = await params;
  await requireLabAdmin(`${LAB_PATH}/tabs/${encodeURIComponent(sha1)}`);
  const tab = getTab(sha1);
  if (!tab) notFound();

  const [t, tv] = await Promise.all([getTranslations('Lab.tabs'), getTranslations('Lab.viewer')]);
  const fileUrl = `/api/admin/lab/tabs/${tab.sha1}/file`;
  const detail = getTabDetail(tab.sha1);
  const labels = Object.fromEntries(VIEWER_LABELS.map((key) => [key, tv(key)])) as Record<
    (typeof VIEWER_LABELS)[number],
    string
  >;

  return (
    <div className="container mx-auto space-y-6 px-4 py-8 max-md:pb-36">
      <LabTabHeader tab={tab} fileUrl={fileUrl} />
      {tab.parse === 'ok' ? (
        <TabViewer
          fileUrl={fileUrl}
          assetsUrl="/api/admin/lab/alphatab"
          initialTrack={firstGuitarTrack(detail?.tracks ?? [])}
          labels={{ ...labels, download: t('download') }}
        />
      ) : (
        <Alert role="status">
          <InfoIcon />
          <AlertDescription>{t('oldFormat')}</AlertDescription>
        </Alert>
      )}
      <LabTabDetails tab={tab} detail={detail} />
    </div>
  );
}
