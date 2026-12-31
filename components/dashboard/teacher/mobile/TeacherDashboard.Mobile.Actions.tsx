import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

import { Button } from '@/components/ui/button';

/** Phone: the greeting with its buttons is hidden there, so the two everyday actions sit here. */
export const TeacherMobileActions = async () => {
  const t = await getTranslations('TeacherHome');
  return (
    <div className="grid grid-cols-2 gap-2" data-testid="mobile-actions">
      <Button asChild>
        <Link prefetch={false} href="/dashboard/lessons/new">
          + {t('newLesson')}
        </Link>
      </Button>
      <Button asChild variant="secondary">
        <Link prefetch={false} href="/dashboard/users/new">
          + {t('addStudent')}
        </Link>
      </Button>
    </div>
  );
};
