import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getTranslations } from 'next-intl/server';
import { AdminBar } from '@/components/admin/admin-bar';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('AdminBar');
  return { title: { default: t('eyebrow'), template: '%s | Strummy' } };
}

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminBar />
      {children}
    </>
  );
}
