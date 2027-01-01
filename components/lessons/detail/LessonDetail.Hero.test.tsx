/**
 * Component tests: LessonHero — date block, status, number, title, meta line.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import type { LessonDetail } from '@/lib/services/lesson-detail-queries';
import { renderServerTree } from '@/lib/testing/intl-test-utils';
import { LessonHero } from './LessonDetail.Hero';

const lesson: LessonDetail = {
  id: 'lesson-1',
  scheduledAt: '2026-07-20T15:00:00.000Z',
  status: 'COMPLETED',
  title: 'Zmiany akordów',
  notes: null,
  summary: null,
  summarySentAt: null,
  lessonTeacherNumber: 23,
  durationMinutes: 45,
  format: 'in_person',
  teacherId: 't1',
  teacherName: 'Sarah Chen',
  studentId: 's1',
  studentName: 'Emma Stone',
  studentEmail: null,
  studentLevel: null,
  studentColor: null,
  teacherColor: null,
  songs: [],
};

describe('LessonHero', () => {
  it('shows status, number, title, time, student and format', async () => {
    await renderServerTree(<LessonHero lesson={lesson} counterpartDisplay="Emma Stone" />);

    expect(screen.getByRole('heading', { name: 'Zmiany akordów' })).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Lesson #23')).toBeInTheDocument();
    expect(screen.getByText('with Emma')).toBeInTheDocument();
    expect(screen.getByText(/45 min/)).toBeInTheDocument();
    expect(screen.getByText('Student: Emma Stone')).toBeInTheDocument();
    expect(screen.getByText('In-person')).toBeInTheDocument();
  });

  it('names the teacher instead of the student for a student viewer', async () => {
    await renderServerTree(
      <LessonHero lesson={lesson} counterpartDisplay="Sarah Chen" isStudentView />
    );
    expect(screen.getByText('Teacher: Sarah Chen')).toBeInTheDocument();
    expect(screen.queryByText(/Student:/)).not.toBeInTheDocument();
  });

  it('falls back to an untitled placeholder and omits a missing number', async () => {
    await renderServerTree(
      <LessonHero
        lesson={{ ...lesson, title: null, lessonTeacherNumber: null, format: null }}
        counterpartDisplay="Emma Stone"
      />
    );
    expect(screen.getByRole('heading', { name: 'Untitled lesson' })).toBeInTheDocument();
    expect(screen.queryByText(/Lesson #/)).not.toBeInTheDocument();
  });
});
