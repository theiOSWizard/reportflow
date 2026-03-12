import { Router } from 'express';
import { authenticate, requireAdmin } from '../middleware/auth.js';
import { query } from '../db/client.js';
import { syncQueue } from '../workers/queues.js';

const router = Router();
router.use(authenticate);

// GET /api/v1/integrations
router.get('/', async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT id, org_id, platform, sync_status, last_synced_at, error_message, created_at
       FROM data_sources WHERE org_id = $1 ORDER BY created_at DESC`,
      [req.user.org_id]
    );
    res.json({ integrations: rows });
  } catch (err) { next(err); }
});

// POST /api/v1/integrations/connect (add a new integration)
router.post('/connect', requireAdmin, async (req, res, next) => {
  try {
    const { platform, apiKey, site } = req.body;
    const SUPPORTED = ['stripe', 'chargebee', 'recurly'];
    if (!SUPPORTED.includes(platform)) {
      return res.status(400).json({ error: `platform must be one of: ${SUPPORTED.join(', ')}` });
    }
    if (!apiKey) return res.status(400).json({ error: 'apiKey is required' });

    // Store credentials (in production: encrypt with KMS)
    const credentials = { apiKey, ...(site && { site }) };

    const { rows } = await query(
      `INSERT INTO data_sources (org_id, platform, credentials, sync_status)
       VALUES ($1, $2, $3, 'pending')
       ON CONFLICT (org_id, platform)
       DO UPDATE SET credentials = $3, sync_status = 'pending', error_message = NULL, updated_at = NOW()
       RETURNING id, platform, sync_status, created_at`,
      [req.user.org_id, platform, JSON.stringify(credentials)]
    );

    const source = rows[0];

    // Queue initial full sync
    await syncQueue.add('full-sync', {
      sourceId: source.id,
      orgId: req.user.org_id,
      platform,
    }, { priority: 1 });

    res.status(201).json({ integration: source, message: 'Integration connected. Full sync queued.' });
  } catch (err) { next(err); }
});

// POST /api/v1/integrations/:id/sync (trigger manual re-sync)
router.post('/:id/sync', requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM data_sources WHERE id = $1 AND org_id = $2`,
      [req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Integration not found' });

    await query(
      `UPDATE data_sources SET sync_status = 'pending', updated_at = NOW() WHERE id = $1`,
      [req.params.id]
    );

    await syncQueue.add('full-sync', {
      sourceId: rows[0].id,
      orgId: req.user.org_id,
      platform: rows[0].platform,
    }, { priority: 2 });

    res.json({ message: 'Manual sync queued.' });
  } catch (err) { next(err); }
});

// DELETE /api/v1/integrations/:id
router.delete('/:id', requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await query(
      `DELETE FROM data_sources WHERE id = $1 AND org_id = $2 RETURNING id`,
      [req.params.id, req.user.org_id]
    );
    if (!rows.length) return res.status(404).json({ error: 'Integration not found' });
    res.json({ success: true });
  } catch (err) { next(err); }
});

export default router;
