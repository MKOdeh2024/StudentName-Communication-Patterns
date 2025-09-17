
Testing guide
-------------
- Use Postman to test:
  - GET http://localhost:3000/health
  - POST http://localhost:3000/auth/login  { "email": "test@example.com" }
  - Open http://localhost:3000/orders/123/events to see SSE demo response
- Socket.io:
  - Use a Socket.io client to connect and emit 'join_order' and 'driver_location'
