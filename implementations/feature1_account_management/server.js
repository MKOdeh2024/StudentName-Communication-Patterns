const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const router = express.Router();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/foodfast',
});

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';

// Middleware to authenticate JWT token
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) return res.sendStatus(401);
  const token = authHeader.split(' ')[1];
  if (!token) return res.sendStatus(401);
  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

// Register new user
router.post('/register', async (req, res) => {
  const { email, password, name } = req.body;
  if (!email || !password || !name) {
    return res.status(400).json({ error: 'email, password and name are required' });
  }
  try {
    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await pool.query(
      'INSERT INTO users (email, password, name) VALUES ($1, $2, $3) RETURNING id, email, name',
      [email, hashedPassword, name]
    );
    const user = result.rows[0];
    res.status(201).json({ user });
  } catch (err) {
    if (err.code === '23505') { // unique violation
      return res.status(409).json({ error: 'Email already registered' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Login user
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password required' });
  try {
    const result = await pool.query('SELECT id, email, password, name FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '1h' });
    res.json({ token, user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Get user profile
router.get('/profile', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query('SELECT id, email, name FROM users WHERE id = $1', [req.user.id]);
    const user = result.rows[0];
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Update user profile
router.put('/profile', authenticateToken, async (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: 'Name is required' });
  try {
    const result = await pool.query(
      'UPDATE users SET name = $1 WHERE id = $2 RETURNING id, email, name',
      [name, req.user.id]
    );
    const user = result.rows[0];
    res.json({ user });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Manage payment methods (tokenized; never store full PAN). In a real system, the client would
// send a token from a PCI-compliant provider. Here we simulate tokenization on the server ONLY
// for demo purposes by deriving a fake token and last4 from input, but we do not persist PAN.
router.get('/payments', authenticateToken, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, token, brand, last4, expiry_month, expiry_year FROM payment_methods WHERE user_id = $1 ORDER BY id DESC',
      [req.user.id]
    );
    res.json({ paymentMethods: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.post('/payments', authenticateToken, async (req, res) => {
  const { token, brand, last4, expiry_month, expiry_year } = req.body;
  const idempotencyKey = req.header('Idempotency-Key');
  if (!token || !brand || !last4 || !expiry_month || !expiry_year) {
    return res.status(400).json({ error: 'token, brand, last4, expiry_month, expiry_year required' });
  }
  if (!idempotencyKey) {
    return res.status(400).json({ error: 'Idempotency-Key header required' });
  }
  try {
    // Check existing idempotent request
    const existing = await pool.query(
      'SELECT pm.id, pm.token, pm.brand, pm.last4, pm.expiry_month, pm.expiry_year FROM payment_method_requests r JOIN payment_methods pm ON pm.id = r.payment_method_id WHERE r.user_id = $1 AND r.idempotency_key = $2',
      [req.user.id, idempotencyKey]
    );
    if (existing.rows[0]) {
      return res.status(200).json({ paymentMethod: existing.rows[0], idempotent: true });
    }

    // Create payment method
    const pmInsert = await pool.query(
      'INSERT INTO payment_methods (user_id, token, brand, last4, expiry_month, expiry_year) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, token, brand, last4, expiry_month, expiry_year',
      [req.user.id, token, brand, last4, expiry_month, expiry_year]
    );
    const paymentMethod = pmInsert.rows[0];

    // Record idempotency
    await pool.query(
      'INSERT INTO payment_method_requests (user_id, idempotency_key, payment_method_id) VALUES ($1, $2, $3) ON CONFLICT (user_id, idempotency_key) DO NOTHING',
      [req.user.id, idempotencyKey, paymentMethod.id]
    );

    res.status(201).json({ paymentMethod });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

router.delete('/payments/:id', authenticateToken, async (req, res) => {
  const paymentId = req.params.id;
  try {
    await pool.query('DELETE FROM payment_methods WHERE id = $1 AND user_id = $2', [paymentId, req.user.id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

module.exports = router;
