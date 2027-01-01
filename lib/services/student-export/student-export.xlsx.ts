import type { Column, Workbook } from 'exceljs';

import { studioDay } from '@/lib/utils/studio-day';

import { statusLabel } from './student-export.helpers';
import type { StudentExport } from './student-export.types';

function addSummary(workbook: Workbook, data: StudentExport, now: Date): void {
  const { student, lessons, songs } = data;
  const sheet = workbook.addWorksheet('Summary');
  sheet.addRows([
    ['Student Progress Report'],
    [],
    ['Student:', student.full_name || 'Unknown'],
    ['Email:', student.email || 'N/A'],
    ['Report Date:', studioDay(now)],
    [],
    ['Summary Statistics'],
    ['Total Lessons:', lessons.length],
    ['Completed Lessons:', lessons.filter((lesson) => lesson.status === 'COMPLETED').length],
    ['Total Songs:', songs.length],
    ['Songs Mastered:', songs.filter((song) => song.status === 'mastered').length],
  ]);
  sheet.getRow(1).font = { bold: true, size: 16 };
  sheet.getColumn(1).width = 20;
  sheet.getColumn(2).width = 30;
}

function addTable(
  workbook: Workbook,
  name: string,
  headerColor: string,
  columns: Partial<Column>[],
  rows: Record<string, string>[]
): void {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns;
  sheet.addRows(rows);
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerColor } };
}

/** The export as a workbook: totals, the whole repertoire and every lesson with its full note. */
export async function buildStudentXlsx(data: StudentExport, now: Date): Promise<ArrayBuffer> {
  const { default: ExcelJS } = await import('exceljs');
  const workbook = new ExcelJS.Workbook();
  addSummary(workbook, data, now);
  addTable(
    workbook,
    'Songs',
    'FF4472C4',
    [
      { header: 'Title', key: 'title', width: 30 },
      { header: 'Artist', key: 'author', width: 20 },
      { header: 'Level', key: 'level', width: 12 },
      { header: 'Status', key: 'status', width: 15 },
    ],
    data.songs.map((song) => ({
      title: song.title,
      author: song.author || 'Unknown',
      level: song.level || 'N/A',
      status: statusLabel(song.status),
    }))
  );
  addTable(
    workbook,
    'Lessons',
    'FF28A745',
    [
      { header: 'Date', key: 'date', width: 15 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Songs Covered', key: 'songs', width: 40 },
      { header: 'Notes', key: 'notes', width: 50 },
    ],
    data.lessons.map((lesson) => ({
      date: studioDay(lesson.scheduled_at),
      status: statusLabel(lesson.status),
      songs: lesson.songs.map((song) => song.title).join(', '),
      notes: lesson.notes ?? '',
    }))
  );
  return workbook.xlsx.writeBuffer();
}
