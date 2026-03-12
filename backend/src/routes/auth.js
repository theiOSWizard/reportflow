import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { v4 as uuid } from 'uuid';
import { query } from '../db/client.js';
import { authenticate } from '../middleware/auth.js';

const router = Router();

function signTokens(userId, orgId) {
  const accessToken = jwt.sign(
    { userId, orgId },
    process.env.JWT_SECRET,
    { expiresIn: '15m' }
  );
  const refreshToken = jwt.sign(
    { userId, orgId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: '7d' }
  );
  return { accessToken, refreshToken };
}

// POST /api/v1/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, fullName, orgName } = req.body;
    if (!email || !password || !orgName) {
      return res.status(400).json({ error: 'email, password, and orgName are required' });
    }

    // Check existing user
    const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existing.rows.length) {
      return res.status(409).json({ error: 'Email already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);

    // Create org + user in a transaction
    const orgId = uuid();
    const userId = uuid();
    await query('BEGIN', []);
    await query(
      `INSERT INTO organizations (id, name) VALUES ($1, $2)`,
      [orgId, orgName]
    );
    await query(
      `INSERT INTO users (id, org_id, email, password_hash, full_name, role)
       VALUES ($1, $2, $3, $4, $5, 'admin')`,
      [userId, orgId, email, passwordHash, fullName || email]
    );
    await query('COMMIT', []);

    const tokens = signTokens(userId, orgId);
    res.status(201).json({ ...tokens, user: { id: userId, email, fullName, role: 'admin', orgId, orgName } });
  } catch (err) {
    await query('ROLLBACK', []).catch(() => {});
    next(err);
  }
});

// POST /api/v1/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const { rows } = await query(
      `SELECT u.*, o.name as org_name, o.plan as org_plan
       FROM users u JOIN organizations o ON o.id = u.org_id
       WHERE u.email = $1`,
      [email]
    );

    const user = rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    await query(`UPDATE users SET last_login = NOW() WHERE id = $1`, [user.id]);

    const tokens = signTokens(user.id, user.org_id);
    res.json({
      ...tokens,
      user: {
        id: user.id, email: user.email, fullName: user.full_name,
        role: user.role, orgId: user.org_id, orgName: user.org_name, orgPlan: user.org_plan,
      }
    });
  } catch (err) { next(err); }
});

// POST /api/v1/auth/refresh
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) return res.status(400).json({ error: 'refreshToken required' });

    const payload = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    const tokens = signTokens(payload.userId, payload.orgId);
    res.json(tokens);
  } catch (err) {
    res.status(401).json({ error: 'Invalid or expired refresh token' });
  }
});

// GET /api/v1/auth/me
router.get('/me', authenticate, (req, res) => {
  res.json({ user: req.user });
});

export default router;
