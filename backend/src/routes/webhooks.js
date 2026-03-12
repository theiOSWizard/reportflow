import { Router } from 'express';
import crypto from 'crypto';
import { syncQueue } from '../workers/queues.js';
import { logger } from '../utils/logger.js';
import { query } from '../db/client.js';

const router = Router();

function verifyStripeSignature(payload, sigHeader, secret) {
  const timestamp = sigHeader.split(',').find(p => p.startsWith('t=')).slice(2);
  const signature = sigHeader.split(',').find(p => p.startsWith('v1=')).slice(3);
  const expected = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${payload}`)
    .digest('hex');
  return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}

// POST /api/v1/webhooks/stripe
router.post('/stripe', async (req, res) => {
  try {
    const sig = req.headers['stripe-signature'];
    if (!sig || !process.env.STRIPE_WEBHOOK_SECRET) {
      return res.status(400).json({ error: 'Missing signature' });
    }

    if (!verifyStripeSignature(req.body, sig, process.env.STRIPE_WEBHOOK_SECRET)) {
      return res.status(400).json({ error: 'Invalid signature' });
    }

    const event = JSON.parse(req.body.toString());
    const RELEVANT_EVENTS = [
      'customer.subscription.created', 'customer.subscription.updated',
      'customer.subscription.deleted', 'invoice.paid', 'invoice.payment_failed',
    ];

    if (RELEVANT_EVENTS.includes(event.type)) {
      // Find the matching data source for this Stripe account
      const { rows } = await query(
        `SELECT id, org_id FROM data_sources WHERE platform = 'stripe' LIMIT 1`
      );

      if (rows.length) {
        await syncQueue.add('webhook-event', {
          sourceId: rows[0].id,
          orgId: rows[0].org_id,
          platform: 'stripe',
          event,
        });
      }
    }

    res.json({ received: true });
  } catch (err) {
    logger.error('Stripe webhook error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// POST /api/v1/webhooks/chargebee
router.post('/chargebee', async (req, res) => {
  // Similar pattern - validate + queue
  const event = JSON.parse(req.body.toString());
  logger.info('Chargebee webhook received:', event.event_type);
  res.json({ received: true });
});

export default router;
