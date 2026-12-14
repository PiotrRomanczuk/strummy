import { AITabs } from '@/components/ai/AITabs';
import { ListPageHeader } from '@/components/shared/ListPageHeader';

interface AIPageHeaderProps {
  title: string;
  subtitle?: string;
}

/** Title, one-line subtitle and the shared AI tabs: the head of every AI screen. */
export function AIPageHeader({ title, subtitle }: AIPageHeaderProps) {
  return (
    <header>
      <ListPageHeader title={title} subtitle={subtitle} />
      <AITabs className="mt-4" />
    </header>
  );
}
