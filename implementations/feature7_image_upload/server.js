const express = require('express');
const { Server: TusServer, FileStore } = require('tus-node-server');
const amqp = require('amqplib');
const path = require('path');
const fs = require('fs');
const router = express.Router();

// Directories
const TUS_DIR = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(TUS_DIR)) fs.mkdirSync(TUS_DIR, { recursive: true });

let ioRef;

function setupImageUpload(io) {
  ioRef = io;
  io.on('connection', (socket) => {
    socket.on('join_upload', (uploadId) => {
      socket.join(`upload:${uploadId}`);
    });
  });
}

// Setup tus server mounted under /api/image-upload/files
const tusServer = new TusServer();
tusServer.datastore = new FileStore({ path: '/uploads' });

// Expose tus handler via Express
router.all('/files/*', (req, res) => {
  req.url = req.originalUrl.replace('/api/image-upload', '');
  tusServer.handle(req, res);
});

// On upload complete: enqueue processing job
(async function bindTusHooks() {
  try {
    const connection = await amqp.connect('amqp://guest:guest@localhost:5672');
    const channel = await connection.createChannel();
    const exchange = 'image_processing';
    await channel.assertExchange(exchange, 'fanout', { durable: true });

    tusServer.on('event', async (event) => {
      if (event.eventName === 'uploadComplete') {
        const upload = event.file;
        const uploadId = upload.id;
        const filePath = path.join(TUS_DIR, upload.id);
        const job = { uploadId, filePath, originalName: upload.upload_metadata && upload.upload_metadata.filename };
        channel.publish(exchange, '', Buffer.from(JSON.stringify(job)), { persistent: true });
        // Inform client that processing started
        if (ioRef) ioRef.to(`upload:${uploadId}`).emit('upload_progress', { uploadId, step: 'queued', progress: 5, message: 'Queued for processing', timestamp: new Date().toISOString() });
      }
    });
  } catch (e) {
    console.error('Failed to bind tus hooks to RabbitMQ', e);
  }
})();

// Worker simulator note: actual processing worker implemented separately

module.exports = { setupImageUpload, router };
