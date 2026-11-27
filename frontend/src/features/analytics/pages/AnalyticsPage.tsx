import { PageContainer, PageHeader } from '@/components/layout/page';
import { BarChart, DonutChart, RankChart, type ChartSeries } from '@/components/shared/charts';
import { ErrorState } from '@/components/shared/states';
import { RadioGroup } from '@/components/ui/fields';
import { appConfig } from '@/config/app.config';
import { PERIODS, type Period } from '@/features/dashboard/services/dashboard.service';
import { useUrlState } from '@/hooks/useUrlState';
import { getErrorMessage } from '@/services/api-error';
import { useAnalytics } from '../hooks/useAnalytics';

const count = (value: number) => new Intl.NumberFormat(appConfig.locale).format(value);
const periodLabels: Record<Period, string> = { '7d': '7 days', '30d': '30 days', '12m': '12 months' };

const dnsCategorySeries: ChartSeries[] = [
  { key: 'allowed', label: 'Allowed', color: 1 },
  { key: 'blocked', label: 'Blocked', color: 2 },
];

export function AnalyticsPage() {
  const [period, setPeriod] = useUrlState<Period>('period', '7d', PERIODS);
  const query = useAnalytics(period);
  const { data, isPending: isLoading, isFetching } = query;
  const error = query.error ? getErrorMessage(query.error) : undefined;

  return (
    <PageContainer>
      <PageHeader
        title="Network Analytics"
        description="Device mix, Wi-Fi band distribution, and DNS category trends"
      />

      <RadioGroup<Period>
        hideLabel
        variant="segmented"
        label="Period"
        className="w-full sm:w-80"
        value={period}
        onChange={(next) => next && setPeriod(next)}
        options={PERIODS.map((value) => ({ value, label: periodLabels[value] }))}
      />

      {error && !data ? (
        <ErrorState message={error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-3">
            <DonutChart
              title="Devices by type"
              labelHeading="Type"
              valueHeading="Devices"
              data={data?.byType}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
            <DonutChart
              title="Wi-Fi bands & Ethernet"
              labelHeading="Band"
              valueHeading="Devices"
              data={data?.byBand}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
            <DonutChart
              title="Event severities"
              labelHeading="Severity"
              valueHeading="Events"
              data={data?.logsBySeverity}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <BarChart
              stacked
              title="DNS requests by category"
              labelHeading="Category"
              data={data?.dnsByCategory}
              series={dnsCategorySeries}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
            <RankChart
              title="Top hardware vendors"
              labelHeading="Vendor"
              valueHeading="Devices"
              data={data?.byVendor}
              formatValue={count}
              isLoading={isLoading}
              isFetching={isFetching}
            />
          </div>

          <RankChart
            title="Most active DNS devices"
            labelHeading="Device"
            valueHeading="Queries"
            data={data?.topTalkers}
            formatValue={count}
            isLoading={isLoading}
            isFetching={isFetching}
          />
        </>
      )}
    </PageContainer>
  );
}
