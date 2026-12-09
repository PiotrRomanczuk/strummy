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

  const [tasks, t] = await Promise.all([getTasks(), getTranslations('Tasks')]);

  return (
    <div className={themeFontClass}>
      <div className="ui-dash-page mx-auto max-w-[1100px] text-[var(--ink)]">
        <header>
          <p className="m-0 font-[family-name:var(--mono)] text-[11px] uppercase tracking-[0.1em] text-[var(--ink-3)]">
            {t('eyebrow')}
          </p>
          <h1 className="m-0 mt-1 font-[family-name:var(--serif)] text-[28px] font-normal md:text-[34px]">
            {t('title')}
          </h1>
          <p className="m-0 mt-1 text-[14px] text-[var(--ink-3)]">{t('subtitle')}</p>
        </header>
        <TaskBoard initialTasks={tasks} />
      </div>
    </div>
  );
}
