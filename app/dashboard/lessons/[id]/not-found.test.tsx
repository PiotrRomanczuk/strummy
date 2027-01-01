/**
 * Component test: the lesson 404 (design v2 1f) — one text for a lesson that is
 * gone and for one the viewer may not read, with a way back to the list.
 */
import React from 'react';
import { screen } from '@testing-library/react';
import '@testing-library/jest-dom';

import { renderServerTree } from '@/lib/testing/intl-test-utils';
import LessonNotFound from './not-found';

describe('lesson not-found page', () => {
  it('says there is no such lesson and links back to the lessons list', async () => {
    await renderServerTree(<LessonNotFound />);

    expect(screen.getByRole('heading', { name: 'No such lesson' })).toBeInTheDocument();
    expect(screen.getByText('It was deleted or you do not have access to it.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '← Lessons' })).toHaveAttribute(
      'href',
      '/dashboard/lessons'
    );
  });
});
