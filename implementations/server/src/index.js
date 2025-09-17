
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const accountManagementRouter = require('../../feature1_account_management/server');
app.use('/api/account', accountManagementRouter);

const orderTrackingRouter = require('../../feature2_order_tracking/server');
app.use('/api', orderTrackingRouter);

// Feature 4: Test endpoint to publish new order (for testing)
const amqp = require('amqplib');
app.post('/api/test-order', async (req, res) => {
  const { restaurantId, orderId, items } = req.body;
  try {
    const connection = await amqp.connect('amqp://guest:guest@localhost:5672');
    const channel = await connection.createChannel();
    const exchange = 'restaurant_orders';
    await channel.assertExchange(exchange, 'fanout', { durable: true });
    const order = { restaurantId, orderId, items, timestamp: new Date().toISOString() };
    channel.publish(exchange, '', Buffer.from(JSON.stringify(order)), { persistent: true });
    await channel.close();
    await connection.close();
    res.json({ message: 'Order published', order });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to publish order' });
  }
});

app.get('/health', (req, res) => res.json({status: 'ok'}));

// Image processing worker (RabbitMQ) for Feature 7
(async function startImageWorker() {
  try {
    const connection = await amqp.connect('amqp://guest:guest@localhost:5672');
    const channel = await connection.createChannel();
    const exchange = 'image_processing';
    await channel.assertExchange(exchange, 'fanout', { durable: true });
    const q = await channel.assertQueue('image_processing_worker', { durable: true });
    await channel.bindQueue(q.queue, exchange, '');
    channel.prefetch(5);
    channel.consume(q.queue, async (msg) => {
      if (!msg) return;
      try {
        const job = JSON.parse(msg.content.toString());
        const { uploadId } = job;
        const steps = [
          { step: 'validating', progress: 15, message: 'Validating image...' },
          { step: 'resizing', progress: 40, message: 'Resizing image...' },
          { step: 'compressing', progress: 70, message: 'Compressing image...' },
          { step: 'optimizing', progress: 90, message: 'Optimizing quality...' },
          { step: 'complete', progress: 100, message: 'Processing complete!' }
        ];
        for (const step of steps) {
          await new Promise(r => setTimeout(r, 800));
          io.to(`upload:${uploadId}`).emit('upload_progress', { uploadId, ...step, timestamp: new Date().toISOString() });
        }
        channel.ack(msg);
      } catch (e) {
        console.error('Image job failed', e);
        channel.nack(msg, false, true);
      }
    }, { noAck: false });
    console.log('Image processing worker started');
  } catch (e) {
    console.error('Failed to start image worker', e);
  }
})();

// Basic server and Socket.io
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });

// Socket.io Redis adapter for horizontal scaling (Feature 3)
try {
  const { createAdapter } = require('@socket.io/redis-adapter');
  const { createClient } = require('redis');
  const pubClient = createClient({ url: 'redis://localhost:6379' });
  const subClient = pubClient.duplicate();
  pubClient.on('error', (e) => console.error('Socket.io Redis pub error', e));
  subClient.on('error', (e) => console.error('Socket.io Redis sub error', e));
  Promise.all([pubClient.connect(), subClient.connect()])
    .then(() => {
      io.adapter(createAdapter(pubClient, subClient));
      console.log('Socket.io Redis adapter attached');
    })
    .catch((e) => console.error('Socket.io Redis adapter connect error', e));
} catch (e) {
  console.warn('Redis adapter not available, running single-node sockets');
}

// Feature 3: Driver Location Updates
const { setupDriverLocation } = require('../../feature3_driver_location/server');
setupDriverLocation(io);

// Feature 4: Restaurant Order Notifications
const { setupRestaurantNotifications } = require('../../feature4_restaurant_notifications/server');
setupRestaurantNotifications(io);

// Feature 5: Customer Support Chat
const { setupSupportChat } = require('../../feature5_support_chat/server');
setupSupportChat(io);

// Feature 6: System-Wide Announcements
const announcementsRouter = require('../../feature6_announcements/server');
app.use('/api', announcementsRouter);

// Feature 7: Image Upload for Menu Items (tus + RMQ)
const { setupImageUpload, router: imageUploadRouter } = require('../../feature7_image_upload/server');
app.use('/api/image-upload', imageUploadRouter);
setupImageUpload(io);

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log('API server listening on', PORT));
