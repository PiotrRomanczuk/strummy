'use client';

import { useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';
import type { StudentCollaborations } from '@/lib/services/teacher-student-assign';

import { OvCard, OvCardHead, OvRow } from '../overview/StudentDetail.OverviewCard';
import { AssignTeacherRow } from './StudentDetail.CollaborationAdmin.Assign';
import { CollaborationLinkRow } from './StudentDetail.CollaborationAdmin.Link';
import { useCollaborationAdmin, type CollaborationFeedback } from './useCollaborationAdmin';

const Feedback = ({ feedback }: { feedback: CollaborationFeedback }) => {
  const t = useTranslations('Users');
  const isError = feedback.kind === 'error';
  return (
    <p
      role={isError ? 'alert' : 'status'}
      className={cn(
        'px-[18px] pb-3 text-[13px]',
        isError ? 'text-[var(--danger)]' : 'text-[var(--success)]'
      )}
    >
      {t(feedback.key)}
    </p>
  );
};

type Props = {
  studentId: string;
  collaborations: StudentCollaborations;
  /** False for an anonymised profile: it takes no new teacher. */
  canAssign?: boolean;
};

/**
 * Admin only (OpenProject #4087, #4091): who teaches this student, now and
 * before; assign a teacher (also resuming an ended collaboration) and end any
 * teacher's collaboration. A teacher never gets this card: the page loads its
 * data for admins only.
 */
export const StudentCollaborationAdmin = ({
  studentId,
  collaborations,
  canAssign = true,
}: Props) => {
  const t = useTranslations('Users');
  const { isPending, feedback, assign, end } = useCollaborationAdmin(studentId);
  const { links, teachers, loadFailed } = collaborations;
  const activeIds = new Set(links.filter((l) => l.endedAt === null).map((l) => l.teacherId));

  return (
    <OvCard testId="student-collaboration-admin">
      <OvCardHead title={t('collaborationAdminTitle')} sub={t('collaborationAdminSub')} />
      {loadFailed && (
        <OvRow>
          <p role="alert" className="text-[13px] text-[var(--danger)]">
            {t('collaborationAdminLoadFailed')}
          </p>
        </OvRow>
      )}
      {!loadFailed && links.length === 0 && (
        <OvRow>
          <p className="text-[13px] text-[var(--ink-3)]">{t('collaborationAdminEmpty')}</p>
        </OvRow>
      )}
      {links.map((link) => (
        <CollaborationLinkRow key={link.id} link={link} isPending={isPending} onEnd={end} />
      ))}
      {canAssign && (
        <AssignTeacherRow
          teachers={teachers.filter((teacher) => !activeIds.has(teacher.id))}
          isPending={isPending}
          onAssign={assign}
        />
      )}
      {feedback && <Feedback feedback={feedback} />}
    </OvCard>
  );
};
