import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { query } from '../db/client.js';

const router = Router();
router.use(authenticate);

// GET /api/v1/schedules
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT s.*, r.name as report_name FROM report_schedules s
       JOIN reports r ON r.id = s.report_id
       WHERE s.org_id = $1 ORDER BY s.created_at DESC`,
      [req.user.org_id]
    );
    res.json({ schedules: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/schedules
router.post('/', async (req, res, next) => {
  try {
    const { reportId, cronExpr, recipients } = req.body;
    if (!reportId || !cronExpr || !recipients?.length) {
      return res.status(400).json({ error: 'reportId, cronExpr, and recipients are required' });
    }
    const { rows } = await query(
      `INSERT INTO report_schedules (report_id, org_id, cron_expr, recipients)
       VALUES ($1, $2, $3, $4) RETURNING *`,
      [reportId, req.user.org_id, cronExpr, JSON.stringify(recipients)]
    );
    res.status(201).json({ schedule: rows[0] });
  } catch (err) { next(err); }
});

// PUT /api/v1/schedules/:id
router.put('/:id', async (req, res, next) => {
  try {
    const { cronExpr, recipients, enabled } = req.body;
    const { rows } = await query(
      `UPDATE report_schedules
       SET cron_expr = COALESCE($1, cron_expr),
           recipients = COALESCE($2, recipients),
           enabled = COALESCE($3, enabled)
       WHERE id = $4 AND org_id = $5 RETURNING *`,
      [cronExpr, recipients ? JSON.stringify(recipients) : null, enabled, req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Schedule not found' });
    res.json({ schedule: rows[0] });
  } catch (err) { next(err); }
});

// DELETE /api/v1/schedules/:id
router.delete('/:id', async (req, res, next) => {
  try {
    await query(
      `DELETE FROM report_schedules WHERE id = $1 AND org_id = $2`,
      [req.params.id, req.user.org_id]
    );
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
