const express = require('express');
const { Pool } = require('pg');
const router = express.Router();

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:postgres@localhost:5432/foodfast',
});

function setupSupportChat(io) {
  io.on('connection', (socket) => {
    console.log('Support chat socket connected', socket.id);

    socket.on('join_chat', (chatId) => {
      socket.join(`chat:${chatId}`);
      console.log(`Socket joined chat room: ${chatId}`);
    });

    socket.on('leave_chat', (chatId) => {
      socket.leave(`chat:${chatId}`);
      console.log(`Socket left chat room: ${chatId}`);
    });

    socket.on('typing', (data) => {
      // data: { chatId, userId, typing: true/false }
      io.to(`chat:${data.chatId}`).emit('typing', data);
    });

    socket.on('send_message', async (data) => {
      // data: { chatId, userId, message }
      try {
        const result = await pool.query(
          'INSERT INTO chat_messages (chat_id, user_id, message, created_at) VALUES ($1, $2, $3, NOW()) RETURNING id, chat_id, user_id, message, created_at',
          [data.chatId, data.userId, data.message]
        );
        const message = result.rows[0];
        io.to(`chat:${data.chatId}`).emit('new_message', message);
      } catch (err) {
        console.error('Error saving chat message:', err);
        socket.emit('error', { message: 'Failed to save message' });
      }
    });

    socket.on('disconnect', () => {
      console.log('Support chat socket disconnected', socket.id);
    });
  });
}

module.exports = { setupSupportChat, router };
