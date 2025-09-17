FoodFast — Backend Communication Patterns Implementation
--------------------------------------------------------

This project implements 7 backend communication patterns for a food delivery platform using Node.js, Express, Socket.io, PostgreSQL, Redis, and RabbitMQ.

## Features Implemented

1. **Customer Account Management** - REST API with JWT authentication
2. **Order Tracking for Customers** - Server-Sent Events (SSE) with REST polling fallback
3. **Driver Location Updates** - WebSocket real-time location sharing
4. **Restaurant Order Notifications** - WebSocket with RabbitMQ pub/sub
5. **Customer Support Chat** - WebSocket chat with message persistence
6. **System-Wide Announcements** - Redis pub/sub with Server-Sent Events
7. **Image Upload for Menu Items** - REST upload with WebSocket progress notifications

## Prerequisites

- Docker & Docker Compose
- Node.js 19.9.0 (for local development)

## Quick Start with Docker

1. Clone or extract the project:
   ```bash
   git clone <repo-url> || unzip StudentName_Communication_Patterns.zip
   cd StudentName_Communication_Patterns
   ```

2. Start all services:
   ```bash
   docker-compose up --build
   ```

3. Verify the API server is running:
   - Open http://localhost:3000/health
   - Should return: `{"status":"ok"}`

## Services Available

- **API Server**: http://localhost:3000
- **PostgreSQL**: localhost:5432 (user: postgres, password: postgres, db: foodfast)
- **Redis**: localhost:6379
- **RabbitMQ Management UI**: http://localhost:15672 (guest/guest)

## Testing the Features

Each feature has a test HTML file in its respective folder:

1. **Feature 1**: Open `implementations/feature1_account_management/test.html`
2. **Feature 2**: Open `implementations/feature2_order_tracking/test.html`
3. **Feature 3**: Open `implementations/feature3_driver_location/` (requires Socket.io client)
4. **Feature 4**: Open `implementations/feature4_restaurant_notifications/test.html`
5. **Feature 5**: Open `implementations/feature5_support_chat/test.html`
6. **Feature 6**: Open `implementations/feature6_announcements/test.html`
7. **Feature 7**: Open `implementations/feature7_image_upload/test.html`

## API Endpoints

### Feature 1: Account Management
- `POST /api/account/register` - Register new user
- `POST /api/account/login` - Login user
- `GET /api/account/profile` - Get user profile (authenticated)
- `PUT /api/account/profile` - Update profile (authenticated)
- `GET /api/account/payments` - Get payment methods (authenticated)
- `POST /api/account/payments` - Add payment method (authenticated)

### Feature 2: Order Tracking
- `GET /api/orders/:id/events` - SSE order status updates
- `GET /api/orders/:id/status` - REST polling fallback

### Feature 4: Restaurant Orders
- `POST /api/test-order` - Publish test order (for testing)

### Feature 6: Announcements
- `GET /api/announcements/events` - SSE announcement feed
- `POST /api/announcements/publish` - Publish announcement

### Feature 7: Image Upload
- `POST /api/image-upload/upload` - Upload image file

## Development

For local development without Docker:

1. Install dependencies:
   ```bash
   cd implementations/server
   npm install
   ```

2. Start PostgreSQL, Redis, and RabbitMQ separately

3. Run the server:
   ```bash
   npm run dev
   ```

## Project Structure

```
StudentName_Communication_Patterns/
├── docker-compose.yml
├── README.md
├── docs/
│   ├── setup_instructions.md
│   ├── testing_guide.md
│   └── decision_report.pdf
├── implementations/
│   ├── server/
│   │   ├── src/index.js
│   │   ├── package.json
│   │   └── init.sql
│   ├── feature1_account_management/
│   ├── feature2_order_tracking/
│   ├── feature3_driver_location/
│   ├── feature4_restaurant_notifications/
│   ├── feature5_support_chat/
│   ├── feature6_announcements/
│   └── feature7_image_upload/
