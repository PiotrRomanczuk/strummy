import { redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import { getTasks } from '@/app/actions/tasks';
import { themeFontClass } from '@/components/shared/fonts.constants';
import { getUserWithRolesSSR } from '@/lib/getUserWithRolesSSR';
import { TaskBoard } from './TaskBoard';

export async function generateMetadata() {
  const t = await getTranslations('Tasks');
  return { title: `${t('title')} | Strummy` };
}

export default async function TasksPage() {
  const { user } = await getUserWithRolesSSR();
  if (!user) redirect('/sign-in?redirect=/dashboard/tasks');

  const tasks = await getTasks();

  return (
    <div className={themeFontClass}>
      <div className="ui-dash-page mx-auto max-w-[1100px] text-[var(--ink)]">
        <TaskBoard initialTasks={tasks} />
      </div>
    </div>
  );
}
