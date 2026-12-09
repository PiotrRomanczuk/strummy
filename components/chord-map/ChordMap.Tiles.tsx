'use client';

import { useTranslations } from 'next-intl';

import { Card } from '@/components/ui/card';
import type { ChordShape } from '@/lib/music-theory/chord-shape';
import type { ChordTile } from '@/lib/services/chord-map';

import { useChordMapText } from './useChordMapText';

type Props = {
  tiles: ChordTile[];
  /** Shapes the lessons say are known; a tile that differs is a "what if". */
  baseline: ReadonlySet<ChordShape>;
  isStaff: boolean;
  onToggle: (shape: ChordShape) => void;
  className?: string;
};

const TILE =
  'flex w-full min-w-0 flex-col items-start gap-0.5 rounded-[10px] border px-2.5 pb-2 pt-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gold)]';
const KNOWN = 'border-[var(--gold)] bg-[var(--gold-tint)] text-[var(--ink)]';
const UNKNOWN =
  'border-[var(--rule)] bg-[var(--card)] text-[var(--ink-3)] hover:border-[var(--ink-4)]';

/** Every shape of the catalogue; a tile toggles "I know this one". */
export function ChordMapTiles({ tiles, baseline, isStaff, onToggle, className }: Props) {
  const t = useChordMapText(isStaff);
  const tPlain = useTranslations('ChordMap');

  return (
    <Card className={`gap-3 px-4 py-4 sm:px-5 ${className ?? ''}`}>
      <div className="flex flex-col gap-0.5">
        <h2 className="m-0 text-sm font-semibold">{tPlain('tilesTitle')}</h2>
        <p className="text-xs text-[var(--ink-4)]">{tPlain('tilesHint')}</p>
      </div>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(110px,1fr))]">
        {tiles.map((tile) => {
          const isWhatIf = tile.isKnown !== baseline.has(tile.shape);
          return (
            <li key={tile.shape} className="min-w-0">
              <button
                type="button"
                aria-pressed={tile.isKnown}
                onClick={() => onToggle(tile.shape)}
                className={`${TILE} ${tile.isKnown ? KNOWN : UNKNOWN} ${isWhatIf ? 'border-dashed' : ''}`}
              >
                <span className="font-[family-name:var(--serif)] text-[28px] font-medium leading-none">
                  {tile.shape}
                </span>
                <span className="text-[11px] tabular-nums">
                  {tPlain('tileSongs', { count: tile.songCount })}
                </span>
                <span className="min-h-[14px] font-[family-name:var(--mono)] text-[11px] tracking-[0.04em] text-[var(--gold-2)]">
                  {tile.isKnown
                    ? t(isWhatIf ? 'tileWhatIf' : 'tileKnown')
                    : tile.gain > 0
                      ? tPlain('tileGain', { count: tile.gain })
                      : ''}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
