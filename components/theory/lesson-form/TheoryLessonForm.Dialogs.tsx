'use client';

import { useRouter } from 'next/navigation';
import { CourseFormLeaveDialog } from '../course-form/CourseForm.Leave';
import { TheoryLessonDeleteDialog } from './TheoryLessonForm.Delete';

interface DialogsProps {
  courseId: string;
  lessonId?: string;
  title: string;
  backHref: string;
  isLeaveOpen: boolean;
  onLeaveOpenChange: (open: boolean) => void;
  isDeleteOpen: boolean;
  onDeleteOpenChange: (open: boolean) => void;
}

/** "Leave without saving?" and "Delete chapter?" confirmations of the chapter form. */
export function TheoryLessonDialogs(props: DialogsProps) {
  const router = useRouter();

  return (
    <>
      <CourseFormLeaveDialog
        open={props.isLeaveOpen}
        onOpenChange={props.onLeaveOpenChange}
        onConfirm={() => router.push(props.backHref)}
      />
      {props.lessonId && (
        <TheoryLessonDeleteDialog
          open={props.isDeleteOpen}
          onOpenChange={props.onDeleteOpenChange}
          courseId={props.courseId}
          lessonId={props.lessonId}
          title={props.title}
        />
      )}
    </>
  );
}
