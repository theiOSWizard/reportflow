import 'dotenv/config';
import { Worker } from 'bullmq';
import { connectDB, query } from '../db/client.js';
import { connectRedis, cacheDel } from '../db/redis.js';
import { broadcast } from '../services/websocket.js';
import { logger } from '../utils/logger.js';
import { runReportQuery } from '../services/reportEngine.js';

const connection = { url: process.env.REDIS_URL };

// ── Sync Worker ───────────────────────────────────────────────────────────────
const syncWorker = new Worker('sync', async (job) => {
  const { sourceId, orgId, platform, event } = job.data;
  logger.info(`Sync job: ${job.name} | source=${sourceId} | platform=${platform}`);

  if (job.name === 'full-sync') {
    await query(
      `UPDATE data_sources SET sync_status = 'syncing', updated_at = NOW() WHERE id = $1`,
      [sourceId]
    );

    broadcast(orgId, 'sync:started', { sourceId, platform });

    try {
      // Platform-specific sync logic
      // In production: call Stripe/Chargebee/Recurly APIs and upsert data
      // For now: simulate sync completion
      await new Promise(resolve => setTimeout(resolve, 2000));

      await query(
        `UPDATE data_sources SET sync_status = 'synced', last_synced_at = NOW(), error_message = NULL
         WHERE id = $1`,
        [sourceId]
      );

      // Invalidate all report caches for this org
      await cacheDel(`report:*:${orgId}`);

      broadcast(orgId, 'sync:complete', {
        sourceId,
        platform,
        summary: { records_added: 0, records_updated: 0 },
      });

      logger.info(`Sync complete: source=${sourceId}`);
    } catch (err) {
      await query(
        `UPDATE data_sources SET sync_status = 'error', error_message = $1 WHERE id = $2`,
        [err.message, sourceId]
      );
      broadcast(orgId, 'sync:error', { sourceId, platform, error: err.message });
      throw err;
    }
  }

  if (job.name === 'webhook-event') {
    // Process real-time webhook event
    logger.info(`Processing ${platform} webhook: ${event.type}`);
    // Upsert the specific subscription/invoice
    await cacheDel(`report:*:${orgId}`);
    broadcast(orgId, 'cache:invalidated', { orgId });
  }
}, { connection, concurrency: 3 });

// ── Export Worker ─────────────────────────────────────────────────────────────
const exportWorker = new Worker('export', async (job) => {
  const { exportId, reportId, orgId, format, config } = job.data;
  logger.info(`Export job: ${exportId} | format=${format}`);

  await query(
    `UPDATE report_exports SET status = 'processing' WHERE id = $1`,
    [exportId]
  );

  try {
    const results = await runReportQuery(config, orgId);

    let fileUrl = '';

    if (format === 'csv') {
      // Generate CSV content (in production: upload to S3)
      const headers = results.columns?.join(',') || '';
      const rows = results.rows?.map(r => Object.values(r).join(',')) || [];
      const csvContent = [headers, ...rows].join('\n');
      // TODO: upload csvContent to S3 and get presigned URL
      fileUrl = `data:text/csv;base64,${Buffer.from(csvContent).toString('base64')}`;
    }

    await query(
      `UPDATE report_exports
       SET status = 'ready', file_url = $1, generated_at = NOW(),
           expires_at = NOW() + INTERVAL '7 days'
       WHERE id = $2`,
      [fileUrl, exportId]
    );

    broadcast(orgId, 'export:ready', {
      exportId,
      format,
      downloadUrl: fileUrl,
      expiresAt: new Date(Date.now() + 7 * 86400000).toISOString(),
    });

    logger.info(`Export ready: ${exportId}`);
  } catch (err) {
    await query(
      `UPDATE report_exports SET status = 'failed', error_message = $1 WHERE id = $2`,
      [err.message, exportId]
    );
    throw err;
  }
}, { connection, concurrency: 2 });

// ── Error Handlers ────────────────────────────────────────────────────────────
syncWorker.on('failed', (job, err) => logger.error(`Sync job failed: ${job?.id}`, err));
exportWorker.on('failed', (job, err) => logger.error(`Export job failed: ${job?.id}`, err));

// ── Startup ───────────────────────────────────────────────────────────────────
async function start() {
  await connectDB();
  await connectRedis();
  logger.info('🔧 ReportFlow Worker running — sync & export queues active');
}

start().catch(err => {
  logger.error('Worker startup failed:', err);
  process.exit(1);
});
