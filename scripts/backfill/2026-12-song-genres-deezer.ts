#!/usr/bin/env tsx
/**
 * Genre proposals without a model (#2423): for each song with no category and no open proposal, the category of the
 * artist's other catalog songs, else the artist's Deezer genre (rules: lib/song-suggestions/genre-sources.ts). Saved
 * as open proposals in `song_suggestions`; an admin accepts or rejects them in Repertoire Stats → Data quality.
 *
 *   npx tsx scripts/backfill/2026-12-song-genres-deezer.ts --file ~/.cache/song2logic/scan/artist-genres-deezer.json --dry-run
 *   npx tsx scripts/backfill/2026-12-song-genres-deezer.ts --file <same> --commit --remote
 *
 * Reads NEXT_PUBLIC_SUPABASE_URL (or SUPABASE_URL) + SUPABASE_SERVICE_ROLE_KEY from the shell, then `.env.local`;
 * --commit against anything but localhost also needs --remote.
 */
import { readFileSync } from 'node:fs';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { config as loadEnv } from 'dotenv';

import { fetchPaged } from '@/lib/services/paged-rows';
import { savePending, songsToAsk } from '@/lib/services/song-suggestions';
import { CONFIDENT } from '@/lib/song-suggestions/fields';
import { genreContext, proposeGenre, type GenreSong } from '@/lib/song-suggestions/genre-sources';

const USAGE =
  'Usage: tsx scripts/backfill/2026-12-song-genres-deezer.ts --file <artist-genres-deezer.json> (--dry-run | --commit) [--remote]';
const ALL = 100_000;

interface Options {
  file: string;
  commit: boolean;
  remote: boolean;
}

export function parseArgs(argv: string[]): Options | null {
  const index = argv.indexOf('--file');
  const file = index >= 0 ? argv[index + 1] : undefined;
  const commit = argv.includes('--commit');
  if (!file || commit === argv.includes('--dry-run')) return null;
  return { file, commit, remote: argv.includes('--remote') };
}

async function catalog(client: SupabaseClient): Promise<GenreSong[]> {
  const { rows, error } = await fetchPaged<GenreSong & { lyrics_with_chords: string | null }>(
    (from, to) =>
      client
        .from('songs')
        .select('id, title, author, category, lyrics_with_chords')
        .is('deleted_at', null)
        .order('id')
        .range(from, to)
  );
  if (error) throw new Error(`reading songs failed: ${error.message}`);
  return rows.map(({ lyrics_with_chords, ...song }) => ({ ...song, lyrics: lyrics_with_chords }));
}

export async function proposeAll(client: SupabaseClient, file: Record<string, string[]>) {
  const songs = await catalog(client);
  const byId = new Map(songs.map((song) => [song.id, song]));
  const context = genreContext(songs, file);
  const { songs: open } = await songsToAsk(client, 'category', null, ALL);
  const summary = { asked: 0, proposed: 0, sameArtist: 0, deezer: 0, confident: 0 };
  const suggestions = [];
  for (const candidate of open) {
    const song = byId.get(candidate.id);
    if (!song || (song.category ?? '').trim()) continue; // non-canonical spellings have their own fix
    summary.asked++;
    const proposal = proposeGenre(song, context);
    if (!proposal) continue;
    summary.proposed++;
    summary[proposal.source === 'catalog:same-artist' ? 'sameArtist' : 'deezer']++;
    if (proposal.confidence >= CONFIDENT) summary.confident++;
    console.log(
      `${Math.round(proposal.confidence * 100)}%\t${song.author} – ${song.title} → ${proposal.value}\t${proposal.reason}`
    );
    suggestions.push({
      songId: song.id,
      field: 'category' as const,
      value: proposal.value,
      confidence: proposal.confidence,
      reason: proposal.reason,
      source: proposal.source,
    });
  }
  return { summary, suggestions };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (!options) {
    console.error(USAGE);
    process.exit(2);
  }
  loadEnv({ path: '.env.local' });
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error('Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const isLocal = ['127.0.0.1', 'localhost'].includes(new URL(url).hostname);
  if (options.commit && !isLocal && !options.remote) {
    console.error(`Refusing to write to ${url} without --remote.`);
    process.exit(2);
  }
  console.log(`${options.commit ? 'Writing proposals to' : 'Dry run against'} ${url}`);
  const client = createClient(url, key, { auth: { persistSession: false } });
  const file = JSON.parse(readFileSync(options.file, 'utf8')) as Record<string, string[]>;
  const { summary, suggestions } = await proposeAll(client, file);
  const saved = options.commit ? await savePending(client, suggestions) : 0;
  console.log(JSON.stringify({ ...summary, saved }));
  if (!options.commit)
    console.log('Dry run — nothing saved. Re-run with --commit to save the proposals.');
}

if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
