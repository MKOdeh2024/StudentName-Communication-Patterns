const express = require('express');
const { createClient } = require('redis');
const router = express.Router();

// Redis Streams setup
const STREAM = 'announcements_stream';
const GROUP = 'announcements_group';
const CONSUMER = `consumer_${Math.random().toString(36).slice(2)}`;

const redisClient = createClient({ url: 'redis://localhost:6379' });
redisClient.on('error', (e) => console.error('Redis error', e));
redisClient.connect().catch((e) => console.error('Redis connect error', e));

async function ensureGroup() {
  try {
    await redisClient.xGroupCreate(STREAM, GROUP, '$', { MKSTREAM: true });
  } catch (e) {
    // Group exists
    if (!String(e.message || '').includes('BUSYGROUP')) {
      console.error('xGroupCreate error', e);
    }
  }
}

// Store active SSE connections
const sseConnections = [];

// SSE endpoint for announcements
router.get('/announcements/events', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');

  // Send initial connection message
  res.write(`data: ${JSON.stringify({ type: 'connected', message: 'Connected to announcements' })}\n\n`);

  // Add to active connections
  sseConnections.push(res);

  // Handle client disconnect
  req.on('close', () => {
    const index = sseConnections.indexOf(res);
    if (index > -1) {
      sseConnections.splice(index, 1);
    }
  });
});

// REST endpoint to publish announcement (for testing)
router.post('/announcements/publish', async (req, res) => {
  const { title, message, type = 'info' } = req.body;
  if (!title || !message) {
    return res.status(400).json({ error: 'title and message are required' });
  }

  const announcement = {
    id: Date.now().toString(),
    title,
    message,
    type,
    timestamp: new Date().toISOString()
  };

  try {
    await ensureGroup();
    await redisClient.xAdd(STREAM, '*', {
      id: announcement.id,
      title: announcement.title,
      message: announcement.message,
      type: announcement.type,
      timestamp: announcement.timestamp
    });
    res.json({ message: 'Announcement published', announcement });
  } catch (e) {
    console.error('xAdd error', e);
    res.status(500).json({ error: 'Failed to publish announcement' });
  }
});

// Background consumer loop to read from Redis Stream and push to SSE
(async function consumeLoop() {
  await ensureGroup();
  while (true) {
    try {
      const resp = await redisClient.xReadGroup(GROUP, CONSUMER, { key: STREAM, id: '>' }, { COUNT: 50, BLOCK: 5000 });
      if (!resp) continue;
      for (const stream of resp) {
        for (const msg of stream.messages) {
          const fields = msg.message;
          const payload = {
            id: fields.id,
            title: fields.title,
            message: fields.message,
            type: fields.type,
            timestamp: fields.timestamp
          };
          // Broadcast to all SSE connections
          sseConnections.forEach((res) => {
            try { res.write(`data: ${JSON.stringify(payload)}\n\n`); } catch (_) {}
          });
          // Acknowledge
          await redisClient.xAck(STREAM, GROUP, msg.id);
        }
      }
    } catch (e) {
      console.error('xReadGroup error', e);
      await new Promise(r => setTimeout(r, 1000));
    }
  }
})();

module.exports = router;
