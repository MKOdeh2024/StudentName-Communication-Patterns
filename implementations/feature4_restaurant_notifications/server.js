const amqp = require('amqplib');

async function setupRestaurantNotifications(io) {
  io.on('connection', (socket) => {
    console.log('Restaurant socket connected', socket.id);

    socket.on('join_restaurant', (restaurantId) => {
      socket.join(`restaurant:${restaurantId}`);
      console.log(`Socket joined restaurant room: ${restaurantId}`);
    });

    socket.on('disconnect', () => {
      console.log('Restaurant socket disconnected', socket.id);
    });
  });

  try {
    const connection = await amqp.connect('amqp://guest:guest@localhost:5672');
    const channel = await connection.createChannel();
    const exchange = 'restaurant_orders';

    // Durable exchange and persistent messages
    await channel.assertExchange(exchange, 'fanout', { durable: true });

    const q = await channel.assertQueue('restaurant_orders_worker', { durable: true });
    await channel.bindQueue(q.queue, exchange, '');
    channel.prefetch(10);

    channel.consume(q.queue, (msg) => {
      if (!msg) return;
      try {
        const order = JSON.parse(msg.content.toString());
        io.to(`restaurant:${order.restaurantId}`).emit('new_order', order);
        channel.ack(msg);
      } catch (e) {
        console.error('Order processing error, nacking message', e);
        channel.nack(msg, false, true); // requeue
      }
    }, { noAck: false });

    console.log('Connected to RabbitMQ (durable) and consuming restaurant orders');
  } catch (err) {
    console.error('Failed to connect to RabbitMQ', err);
  }
}

module.exports = { setupRestaurantNotifications };
