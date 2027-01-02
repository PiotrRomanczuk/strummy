/** The files of the student export: PDF text, file name, pages and sheets. */
import ExcelJS from 'exceljs';

import { exportFileName, toPdfText } from './student-export.helpers';
import { buildStudentPdf } from './student-export.pdf';
import type { StudentExport } from './student-export.types';
import { buildStudentXlsx } from './student-export.xlsx';

const NOW = new Date('2026-12-31T23:30:00Z');

const make = (lessons: number, songs: number): StudentExport => ({
  student: { full_name: 'Łucja Żak', email: null, created_at: '2026-01-15T12:00:00Z' },
  // Newest first, a day apart, as they are read.
  lessons: Array.from({ length: lessons }, (_, i) => ({
    id: `lesson-${i}`,
    title: null,
    scheduled_at: `2026-12-${30 - i}T10:00:00Z`,
    status: i === 0 ? 'COMPLETED' : 'SCHEDULED',
    notes: i === 0 ? null : `Ćwiczenie ${i} ${'x'.repeat(60)}`,
    songs: i === 0 ? [{ title: 'Dziś', author: null, status: 'started' }] : [],
  })),
  songs: Array.from({ length: songs }, (_, i) => ({
    id: `song-${i}`,
    title: `Pieśń ${i}`,
    author: null,
    level: null,
    key: null,
    status: i === 0 ? 'mastered' : 'to_learn',
  })),
});

const pdfText = async (data: StudentExport) =>
  Buffer.from(await buildStudentPdf(data, NOW)).toString('latin1');

describe('student export', () => {
  it('writes PDF text in letters the built-in fonts have', () => {
    expect(toPdfText('Zażółć gęślą jaźń — „Łódź”')).toBe('Zazólc gesla jazn - "Lódz"');
    expect(toPdfText('Beyoncé 🎸')).toBe('Beyoncé ?');
  });

  it('names the file in plain letters, by the day in the studio', () => {
    expect(exportFileName('Łucja "Lu" Żółw', 'pdf', NOW)).toBe(
      'progress-Lucja-Lu-Zolw-2027-01-01.pdf'
    );
    expect(exportFileName('', 'xlsx', NOW)).toBe('progress-student-2027-01-01.xlsx');
  });

  it('puts the totals, the repertoire and the ten newest lessons into the PDF', async () => {
    const pdf = await pdfText(make(12, 2));
    expect(pdf).toContain('(Student: Lucja Zak)');
    expect(pdf).toContain('(Email: N/A)');
    expect(pdf).toContain('Total Lessons: 12 \\(1 completed\\)');
    expect(pdf).toContain('Songs: 2 \\(1 mastered\\)');
    expect(pdf).toContain('(Piesn 1)');
    expect(pdf).toContain('(to learn)');
    expect(pdf.match(/(?<=\()2026-12-\d\d(?=\))/g)).toEqual(
      Array.from({ length: 10 }, (_, i) => `2026-12-${30 - i}`)
    );
  });

  it('leaves out an empty table and starts a new page when a heading does not fit', async () => {
    const empty = await pdfText(make(0, 0));
    expect(empty).not.toContain('Song Repertoire');
    expect(empty).not.toContain('Recent Lessons');

    const pages = async (songs: number) =>
      (await pdfText(make(1, songs))).match(/\/Type \/Page\b/g)?.length;
    expect(await pages(5)).toBe(1);
    expect(await pages(22)).toBe(2);
  });

  it('puts every lesson with its whole note into the workbook', async () => {
    const data = make(12, 2);
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(await buildStudentXlsx(data, NOW));
    const lessons = workbook.getWorksheet('Lessons');
    expect(lessons?.rowCount).toBe(13);
    expect(lessons?.getRow(2).getCell(3).value).toBe('Dziś');
    expect(lessons?.getRow(13).getCell(4).value).toBe(data.lessons[11].notes);
    expect(workbook.getWorksheet('Songs')?.getRow(3).getCell(1).value).toBe('Pieśń 1');
    expect(workbook.getWorksheet('Summary')?.getRow(3).getCell(2).value).toBe('Łucja Żak');
  });
});
