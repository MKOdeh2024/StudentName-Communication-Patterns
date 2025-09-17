
Setup Instructions for FoodFast Backend
=======================================

## Prerequisites

- Docker & Docker Compose (required for full setup)
- Node.js 19.9.0 (optional, for local development)

## Quick Setup with Docker (Recommended)

1. **Clone or extract the project:**
   ```bash
   git clone <repository-url> || unzip StudentName_Communication_Patterns.zip
   cd StudentName_Communication_Patterns
   ```

2. **Start all services:**
   ```bash
   docker-compose up --build
   ```
   This will start:
   - PostgreSQL database (port 5432)
   - Redis (port 6379)
   - RabbitMQ (ports 5672, 15672)
   - Node.js API server (port 3000)

3. **Verify installation:**
   - Open http://localhost:3000/health in your browser
   - Should return: `{"status":"ok"}`
   - RabbitMQ Management UI: http://localhost:15672 (guest/guest)

## Testing the Features

Each feature includes a test HTML file for manual testing:

1. **Feature 1 - Account Management:**
   Open `implementations/feature1_account_management/test.html`

2. **Feature 2 - Order Tracking:**
   Open `implementations/feature2_order_tracking/test.html`

3. **Feature 3 - Driver Location:**
   Requires Socket.io client (integrated in main server)

4. **Feature 4 - Restaurant Notifications:**
   Open `implementations/feature4_restaurant_notifications/test.html`

5. **Feature 5 - Support Chat:**
   Open `implementations/feature5_support_chat/test.html`

6. **Feature 6 - Announcements:**
   Open `implementations/feature6_announcements/test.html`

7. **Feature 7 - Image Upload:**
   Open `implementations/feature7_image_upload/test.html`

## Local Development (Without Docker)

If you prefer to run services individually:

1. **Install dependencies:**
   ```bash
   cd implementations/server
   npm install
   ```

2. **Start external services:**
   - PostgreSQL: `docker run -p 5432:5432 -e POSTGRES_DB=foodfast -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=postgres postgres:14-alpine`
   - Redis: `docker run -p 6379:6379 redis:7-alpine`
   - RabbitMQ: `docker run -p 5672:5672 -p 15672:15672 -e RABBITMQ_DEFAULT_USER=guest -e RABBITMQ_DEFAULT_PASS=guest rabbitmq:3-management`

3. **Run the server:**
   ```bash
   cd implementations/server
   npm run dev
   ```

## Database Initialization

The database schema is automatically created when PostgreSQL starts via `implementations/server/init.sql`. Tables created:
- `users` - User accounts and profiles
- `payment_methods` - User payment information
- `chat_messages` - Support chat history

## Troubleshooting

- **Port conflicts:** Ensure ports 3000, 5432, 6379, 5672, 15672 are available
- **Build failures:** Clear Docker cache with `docker system prune`
- **Database connection issues:** Wait for PostgreSQL to fully initialize (may take 30-60 seconds)
- **WebSocket connections:** Ensure no firewall blocks WebSocket connections

## Notes

- The API container mounts `implementations/server` so you can edit files locally and see changes immediately
- All features use free, open-source technologies as specified
- Test clients are simple HTML/JS files for manual verification
- For production deployment, additional security and scaling considerations would be needed
