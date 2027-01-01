/**
 * Sample studio data rendered inside the landing page's mock product shots.
 * Fictional students (from the mockup design system) — never real user data.
 */

export type SampleStudent = {
  name: string;
  avatar: string;
  color: string;
  health: 'excellent' | 'good' | 'needs_attention' | 'at_risk';
};

export const SAMPLE_STUDENTS: SampleStudent[] = [
  { name: 'Ewa Jankowska', avatar: 'EJ', color: '#c89523', health: 'excellent' },
  { name: 'Kuba Rogalski', avatar: 'KR', color: '#b84a3a', health: 'at_risk' },
  { name: 'Lena Pawlak', avatar: 'LP', color: '#3a7d3a', health: 'good' },
  { name: 'Jan Olszewski', avatar: 'JO', color: '#3a5a7d', health: 'needs_attention' },
  { name: 'Maja Pawłowska', avatar: 'MP', color: '#6d4fa0', health: 'excellent' },
];

export const HEALTH_COLOR: Record<SampleStudent['health'], string> = {
  excellent: 'var(--success)',
  good: 'var(--gold-2)',
  needs_attention: 'var(--warn, #b8860b)',
  at_risk: 'var(--danger)',
};

export const HERO_AGENDA = [
  {
    time: '16:00',
    minutes: 45,
    student: SAMPLE_STUDENTS[0],
    song: 'Blackbird',
    key: 'G',
    health: 'on_track',
  },
  {
    time: '17:00',
    minutes: 30,
    student: SAMPLE_STUDENTS[1],
    song: 'Wonderwall',
    key: 'Em',
    health: 'watch',
  },
  {
    time: '18:30',
    minutes: 45,
    student: SAMPLE_STUDENTS[2],
    song: 'House of the Rising Sun',
    key: 'Am',
    health: 'on_track',
  },
];
