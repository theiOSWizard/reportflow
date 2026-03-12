import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { query } from '../db/client.js';
import { cacheGet, cacheSet, cacheDel } from '../db/redis.js';
import { runReportQuery } from '../services/reportEngine.js';

const router = Router();
router.use(authenticate);

// GET /api/v1/reports
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT r.*, u.full_name as created_by_name
       FROM reports r
       JOIN users u ON u.id = r.created_by
       WHERE r.org_id = $1 AND r.deleted_at IS NULL
       ORDER BY r.updated_at DESC`,
      [req.user.org_id]
    );
    res.json({ reports: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/reports
router.post('/', async (req, res, next) => {
  try {
    const { name, description, config } = req.body;
    if (!name || !config) return res.status(400).json({ error: 'name and config are required' });

    const { rows } = await query(
      `INSERT INTO reports (org_id, name, description, config, created_by)
       VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [req.user.org_id, name, description, JSON.stringify(config), req.user.id]
    );
    res.status(201).json({ report: rows[0] });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/:id
router.get('/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM reports WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Report not found' });
    res.json({ report: rows[0] });
  } catch (err) { next(err); }
});

// PUT /api/v1/reports/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { name, description, config } = req.body;
    const { rows } = await query(
      `UPDATE reports SET name = COALESCE($1, name), description = COALESCE($2, description),
       config = COALESCE($3, config), updated_at = NOW()
       WHERE id = $4 AND org_id = $5 AND deleted_at IS NULL RETURNING *`,
      [name, description, config ? JSON.stringify(config) : null, req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Report not found' });
    await cacheDel(`report:${req.params.id}:*`);
    res.json({ report: rows[0] });
  } catch (err) { next(err); }
});

// DELETE /api/v1/reports/:id
router.delete('/:id', async (req, res, next) => {
  try {
    const { rows } = await query(
      `UPDATE reports SET deleted_at = NOW() WHERE id = $1 AND org_id = $2 RETURNING id`,
      [req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Report not found' });
    res.json({ success: true });
  } catch (err) { next(err); }
});

// POST /api/v1/reports/:id/run
router.post('/:id/run', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM reports WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Report not found' });

    const report = rows[0];
    const cacheKey = `report:${report.id}:${req.user.org_id}`;

    // Check cache
    const cached = await cacheGet(cacheKey);
    if (cached) {
      return res.json({ ...cached, fromCache: true });
    }

    // Run query
    const results = await runReportQuery(report.config, req.user.org_id);
    const response = { results, reportId: report.id, generatedAt: new Date().toISOString() };

    // Cache for 15 minutes
    await cacheSet(cacheKey, response, 900);
    res.json({ ...response, fromCache: false });
  } catch (err) { next(err); }
});

// POST /api/v1/reports/:id/export
router.post('/:id/export', async (req, res, next) => {
  try {
    const { format = 'csv' } = req.body;
    if (!['csv', 'pdf'].includes(format)) {
      return res.status(400).json({ error: 'format must be csv or pdf' });
    }

    const { rows: [report] } = await query(
      `SELECT * FROM reports WHERE id = $1 AND org_id = $2 AND deleted_at IS NULL`,
      [req.params.id, req.user.org_id]
    );
    if (!report) return res.status(404).json({ error: 'Report not found' });

    const { rows: [exportJob] } = await query(
      `INSERT INTO report_exports (report_id, org_id, format, requested_by)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [report.id, req.user.org_id, format, req.user.id]
    );

    // Queue the export job
    const { exportQueue } = await import('../workers/queues.js');
    await exportQueue.add('generate-export', {
      exportId: exportJob.id,
      reportId: report.id,
      orgId: req.user.org_id,
      format,
      config: report.config,
    });

    res.status(202).json({ exportId: exportJob.id, status: 'pending' });
  } catch (err) { next(err); }
});

// GET /api/v1/reports/exports/:exportId
router.get('/exports/:exportId', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM report_exports WHERE id = $1 AND org_id = $2`,
      [req.params.exportId, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Export not found' });
    res.json({ export: rows[0] });
  } catch (err) { next(err); }
});

export default router;
