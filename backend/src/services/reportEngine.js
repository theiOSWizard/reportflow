import { query } from '../db/client.js';

// Whitelist of allowed metrics and their SQL expressions
const METRICS = {
  mrr: {
    label: 'MRR',
    sql: `SUM(mrr_cents) / 100.0`,
    table: 'synced_subscriptions',
    filter: `status = 'active'`,
    unit: '$',
  },
  active_subscriptions: {
    label: 'Active Subscriptions',
    sql: `COUNT(*)`,
    table: 'synced_subscriptions',
    filter: `status = 'active'`,
    unit: '',
  },
  churn_rate: {
    label: 'Churn Rate (%)',
    sql: `ROUND(
      100.0 * COUNT(CASE WHEN status = 'cancelled' THEN 1 END) /
      NULLIF(COUNT(*), 0), 2
    )`,
    table: 'synced_subscriptions',
    filter: null,
    unit: '%',
  },
  new_mrr: {
    label: 'New MRR',
    sql: `SUM(CASE WHEN DATE_TRUNC('month', started_at) = DATE_TRUNC('month', NOW()) THEN mrr_cents ELSE 0 END) / 100.0`,
    table: 'synced_subscriptions',
    filter: `status = 'active'`,
    unit: '$',
  },
  revenue: {
    label: 'Revenue',
    sql: `SUM(amount_cents) / 100.0`,
    table: 'synced_invoices',
    filter: `status = 'paid'`,
    unit: '$',
  },
  invoice_count: {
    label: 'Invoice Count',
    sql: `COUNT(*)`,
    table: 'synced_invoices',
    filter: `status = 'paid'`,
    unit: '',
  },
};

const DATE_WINDOWS = {
  '7d': `NOW() - INTERVAL '7 days'`,
  '30d': `NOW() - INTERVAL '30 days'`,
  '90d': `NOW() - INTERVAL '90 days'`,
  '12m': `NOW() - INTERVAL '12 months'`,
  '24m': `NOW() - INTERVAL '24 months'`,
};

export async function runReportQuery(config, orgId) {
  const {
    metrics = ['mrr'],
    dateRange = { type: 'rolling', window: '30d' },
    groupBy = 'month',
    filters = [],
  } = config;

  // Validate metrics
  const validMetrics = metrics.filter(m => METRICS[m]);
  if (!validMetrics.length) {
    return { rows: [], columns: [], totalCount: 0 };
  }

  // Build date filter
  const startDate = DATE_WINDOWS[dateRange.window] || DATE_WINDOWS['30d'];

  // Determine primary table from first metric
  const primaryMetric = METRICS[validMetrics[0]];
  const table = primaryMetric.table;

  // Time group SQL
  const groupSql = groupBy === 'week'
    ? `DATE_TRUNC('week', ${table === 'synced_subscriptions' ? 'started_at' : 'paid_at'})`
    : groupBy === 'day'
    ? `DATE_TRUNC('day', ${table === 'synced_subscriptions' ? 'started_at' : 'paid_at'})`
    : `DATE_TRUNC('month', ${table === 'synced_subscriptions' ? 'started_at' : 'paid_at'})`;

  // Build SELECT for each metric from same table
  const tableMetrics = validMetrics.filter(m => METRICS[m].table === table);
  const selectClauses = tableMetrics.map(m => `${METRICS[m].sql} AS "${m}"`);

  const dateCol = table === 'synced_subscriptions' ? 'started_at' : 'paid_at';
  const metricFilter = primaryMetric.filter ? `AND ${primaryMetric.filter}` : '';

  const sql = `
    SELECT
      ${groupSql} AS period,
      ${selectClauses.join(',\n      ')}
    FROM ${table}
    WHERE org_id = $1
      AND ${dateCol} >= ${startDate}
      ${metricFilter}
    GROUP BY period
    ORDER BY period ASC
  `;

  try {
    const result = await query(sql, [orgId]);

    // Build summary totals
    const summary = {};
    tableMetrics.forEach(m => {
      const values = result.rows.map(r => parseFloat(r[m] || 0));
      summary[m] = {
        label: METRICS[m].label,
        unit: METRICS[m].unit,
        total: values.reduce((a, b) => a + b, 0),
        latest: values[values.length - 1] || 0,
        trend: values.length > 1 ? values[values.length - 1] - values[values.length - 2] : 0,
      };
    });

    return {
      rows: result.rows,
      columns: ['period', ...tableMetrics],
      metrics: tableMetrics.map(m => ({ key: m, ...METRICS[m] })),
      summary,
      totalCount: result.rows.length,
    };
  } catch (err) {
    // Return empty result if no data yet
    return { rows: [], columns: ['period', ...tableMetrics], summary: {}, totalCount: 0, error: err.message };
  }
}

export { METRICS };
