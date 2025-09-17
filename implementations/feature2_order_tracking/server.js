const express = require('express');
const { Pool } = require('pg');
const redis = require('redis');

const router = express.Router();
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/foodfast',
});
const redisClient = redis.createClient({ url: 'redis://localhost:6379' });
redisClient.on('error', (e) => console.error('Redis error', e));
redisClient.connect().catch((e) => console.error('Redis connect error', e));

// Store active SSE connections
const sseConnections = new Map();

// Initialize order statuses (demo)
const orderStatuses = {
  'order123': 'confirmed',
  'order456': 'preparing'
};

// SSE endpoint for order tracking
router.get('/orders/:id/events', (req, res) => {
  const orderId = req.params.id;

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Send initial status
  const currentStatus = orderStatuses[orderId] || 'unknown';
  res.write(`data: ${JSON.stringify({ orderId, status: currentStatus, timestamp: new Date().toISOString() })}\n\n`);

  // Store connection for later updates
  if (!sseConnections.has(orderId)) {
    sseConnections.set(orderId, []);
  }
  sseConnections.get(orderId).push(res);

  // Handle client disconnect
  req.on('close', () => {
    const connections = sseConnections.get(orderId);
    if (connections) {
      const index = connections.indexOf(res);
      if (index > -1) {
        connections.splice(index, 1);
      }
      if (connections.length === 0) {
        sseConnections.delete(orderId);
      }
    }
  });
});

// REST polling endpoint for order status (fallback)
router.get('/orders/:id/status', (req, res) => {
  const orderId = req.params.id;
  const currentStatus = orderStatuses[orderId] || 'unknown';
  res.json({ orderId, status: currentStatus, timestamp: new Date().toISOString() });
});

// Subscribe to Redis pub/sub for real-time order status updates
async function subscribeToOrderUpdates() {
  const sub = redisClient.duplicate();
  await sub.connect();
  await sub.subscribe('order_status', (message) => {
    try {
      const evt = JSON.parse(message);
      const { orderId, status } = evt;
      orderStatuses[orderId] = status;
      const connections = sseConnections.get(orderId);
      if (connections) {
        const eventData = JSON.stringify({ orderId, status, timestamp: new Date().toISOString() });
        connections.forEach((res) => res.write(`data: ${eventData}\n\n`));
      }
    } catch (e) {
      console.error('Invalid order_status message', e);
    }
  });
}

subscribeToOrderUpdates().catch((e) => console.error('SSE subscribe error', e));

// For demo: periodically publish simulated updates to Redis
async function demoPublish() {
  const pub = redisClient.duplicate();
  await pub.connect();
  setInterval(async () => {
    Object.keys(orderStatuses).forEach(async (orderId) => {
      const current = orderStatuses[orderId];
      let nextStatus;
      if (current === 'confirmed') nextStatus = 'preparing';
      else if (current === 'preparing') nextStatus = 'ready';
      else if (current === 'ready') nextStatus = 'picked_up';
      else if (current === 'picked_up') nextStatus = 'delivered';
      if (nextStatus) {
        await pub.publish('order_status', JSON.stringify({ orderId, status: nextStatus }));
      }
    });
  }, 30000);
}

demoPublish().catch((e) => console.error('Demo publish error', e));

module.exports = router;
