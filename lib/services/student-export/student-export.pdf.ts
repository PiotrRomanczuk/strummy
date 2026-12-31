import type { jsPDF } from 'jspdf';

import { studioDay } from '@/lib/utils/studio-day';

import { statusLabel, toPdfText } from './student-export.helpers';
import type { StudentExport } from './student-export.types';

const HEADING_COLOR = [30, 58, 95] as const;
const TABLE_STYLE = {
  alternateRowStyles: { fillColor: [245, 247, 250] as [number, number, number] },
  styles: { fontSize: 9 },
};
const RECENT_LESSONS = 10;
const NOTE_LENGTH = 40;
/** Below this a heading would stand alone at the foot of an A4 page (297 mm). */
const LAST_HEADING_Y = 260;

const shorten = (note: string): string =>
  note.length > NOTE_LENGTH ? `${note.slice(0, NOTE_LENGTH)}...` : note;

function heading(doc: jsPDF, text: string, y: number, size = 14): void {
  doc.setFontSize(size);
  doc.setTextColor(...HEADING_COLOR);
  doc.text(text, 20, y);
}

function writeSummary(doc: jsPDF, { student, lessons, songs }: StudentExport, now: Date): void {
  heading(doc, 'Student Progress Report', 20, 20);
  doc.setFontSize(12);
  doc.setTextColor(0, 0, 0);
  doc.text(toPdfText(`Student: ${student.full_name || 'Unknown'}`), 20, 35);
  doc.text(toPdfText(`Email: ${student.email || 'N/A'}`), 20, 42);
  doc.text(`Report Date: ${studioDay(now)}`, 20, 49);
  doc.text(`Member Since: ${studioDay(student.created_at)}`, 20, 56);

  heading(doc, 'Summary', 70);
  doc.setFontSize(10);
  doc.setTextColor(0, 0, 0);
  const completed = lessons.filter((lesson) => lesson.status === 'COMPLETED').length;
  const mastered = songs.filter((song) => song.status === 'mastered').length;
  doc.text(`Total Lessons: ${lessons.length} (${completed} completed)`, 20, 80);
  doc.text(`Songs: ${songs.length} (${mastered} mastered)`, 20, 87);
}

/** The export as a report: totals, the whole repertoire and the last ten lessons. */
export async function buildStudentPdf(data: StudentExport, now: Date): Promise<ArrayBuffer> {
  const { jsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new jsPDF();
  writeSummary(doc, data, now);

  let y = 100;
  const table = (
    title: string,
    head: string[],
    rows: string[][],
    fill: [number, number, number]
  ) => {
    if (rows.length === 0) return;
    if (y > LAST_HEADING_Y) {
      doc.addPage();
      y = 20;
    }
    heading(doc, title, y);
    autoTable(doc, {
      ...TABLE_STYLE,
      startY: y + 5,
      head: [head],
      body: rows.map((row) => row.map(toPdfText)),
      headStyles: { fillColor: fill },
      didDrawPage: ({ cursor }) => {
        y = (cursor?.y ?? y) + 15;
      },
    });
  };

  table(
    'Song Repertoire',
    ['Song', 'Artist', 'Level', 'Status'],
    data.songs.map((song) => [
      song.title,
      song.author || 'Unknown',
      song.level || 'N/A',
      statusLabel(song.status),
    ]),
    [68, 114, 196]
  );
  table(
    'Recent Lessons',
    ['Date', 'Status', 'Songs Covered', 'Notes'],
    data.lessons
      .slice(0, RECENT_LESSONS)
      .map((lesson) => [
        studioDay(lesson.scheduled_at),
        statusLabel(lesson.status),
        lesson.songs.map((song) => song.title).join(', ') || 'None',
        shorten(lesson.notes ?? ''),
      ]),
    [40, 167, 69]
  );
  return doc.output('arraybuffer');
}
