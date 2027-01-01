import type { ReactNode } from 'react';
import { AdminBar } from '@/components/admin/admin-bar';

export default function LogsLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <AdminBar />
      {children}
    </>
  );
}
