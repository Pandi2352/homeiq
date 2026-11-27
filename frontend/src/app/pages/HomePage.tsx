import { LayoutDashboard } from 'lucide-react';
import { PageContainer, PageHeader } from '@/components/layout/page';
import { EmptyState } from '@/components/shared/states';

export function HomePage() {
  return (
    <PageContainer>
      <PageHeader title="Dashboard" />
      <EmptyState icon={LayoutDashboard} title="Nothing here yet" description="Add the first feature to this page." />
    </PageContainer>
  );
}
