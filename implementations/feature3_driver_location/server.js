// Feature 3: Driver Location Updates - Socket.io handlers
// This will be integrated into the main Socket.io server

function setupDriverLocation(io) {
  io.on('connection', (socket) => {
    console.log('Driver location socket connected', socket.id);

    // Customer joins order room to receive location updates
    socket.on('join_order', (orderId) => {
      socket.join(`order:${orderId}`);
      console.log(`Customer joined order room: ${orderId}`);
    });

    // Driver sends location update
    socket.on('driver_location', (payload) => {
      // payload: { orderId, lat, lng, driverId }
      const { orderId, lat, lng, driverId } = payload;
      console.log(`Driver ${driverId} location update for order ${orderId}: ${lat}, ${lng}`);

      // Broadcast to customers in the order room
      io.to(`order:${orderId}`).emit('driver_location', {
        orderId,
        lat,
        lng,
        driverId,
        timestamp: new Date().toISOString()
      });
    });

    // Leave order room
    socket.on('leave_order', (orderId) => {
      socket.leave(`order:${orderId}`);
      console.log(`Socket left order room: ${orderId}`);
    });

    socket.on('disconnect', () => {
      console.log('Driver location socket disconnected', socket.id);
    });
  });
}

module.exports = { setupDriverLocation };
