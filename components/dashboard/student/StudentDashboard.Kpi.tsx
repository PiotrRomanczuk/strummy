import { useTranslations } from 'next-intl';

type Props = { streak: number; songs: number; mastered: number };

/** Phone-only strip under today's practice: streak, songs and mastered songs. */
export const StudentKpiStrip = ({ streak, songs, mastered }: Props) => {
  const t = useTranslations('StudentHome');
  const tiles: [string, string][] = [
    [t('streak'), t('daysCount', { count: streak })],
    [t('kpiSongs'), String(songs)],
    [t('kpiMastered'), String(mastered)],
  ];
  return (
    <div className="grid grid-cols-3 gap-2 md:hidden">
      {tiles.map(([label, value]) => (
        <div key={label} className="rounded-xl border border-border bg-card p-3">
          <div className="font-[family-name:var(--mono)] text-[11px] tracking-[.16em] text-[var(--ink-4)] uppercase">
            {label}
          </div>
          <div className="mt-1 font-[family-name:var(--serif)] text-[20px]">{value}</div>
        </div>
      ))}
    </div>
  );
};
