
FoodFast — Backend Communication Patterns Decision Report
Prepared: 2025-09-13 13:03:00Z (UTC)

Author: Senior Backend Engineer (FoodFast project)
Repo: StudentName_Communication_Patterns/

Overview
--------
This document records the chosen communication pattern(s) for each feature in the FoodFast
food delivery platform assignment, the reasons, trade-offs, alternatives considered, and
implementation notes. Links to authoritative sources are included.

Top-level summary (pattern per feature)
- Feature 1 (Customer Account Management): Request/Response (REST over HTTPS).
- Feature 2 (Order Tracking - Customers): Server-Sent Events (SSE) with short-poll fallback.
- Feature 3 (Driver Location Updates): WebSockets (Socket.io) + Redis adapter/pub-sub.
- Feature 4 (Restaurant Order Notifications): Durable Pub/Sub (RabbitMQ) + WebSockets for dashboards.
- Feature 5 (Customer Support Chat): WebSockets (Socket.io) + Postgres persistence + Redis for presence.
- Feature 6 (System-Wide Announcements): Event streaming (Kafka or Redis Streams) + SSE/WebSocket for live clients.
- Feature 7 (Image Upload for Menu Items): Resumable uploads (tus/tusd) + async processing via RabbitMQ + realtime notifications via WebSockets.

Feature 1 — Customer Account Management
Pattern chosen: Request/Response (RESTful HTTPS)
Reasoning:
- Client actions (login, profile update, payment method management) require immediate confirmation and clear transactional semantics.
- REST over HTTPS provides idempotency, predictable request/response semantics, and broad compatibility for poor networks when combined with client-side retries and background sync.
Security & Payments:
- Do not store raw PAN/CVV on our servers. Use tokenization or a PCI-compliant vault. See PCI tokenization guidance. [PCI tokenization PDF](https://www.pcisecuritystandards.org/documents/Tokenization_Guidelines_Info_Supplement.pdf)
Trade-offs:
- Simpler than persistent connections, but increased request rate under heavy load. Mitigation: caching, rate-limiting, and idempotency keys.

Feature 2 — Order Tracking (customers)
Pattern chosen: Server-Sent Events (SSE) + short-poll fallback
Reasoning:
- Order tracking is primarily server→client updates; SSE provides an HTTP stream (text/event-stream) that is battery-friendly compared to frequent polling and lighter than maintaining full WebSocket for strictly unidirectional updates. MDN SSE docs explain usage and event format. [https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events)
- Use Redis pub/sub or a broker to fan-out order status updates to SSE worker processes. Note Redis Pub/Sub has at-most-once delivery semantics; combine with a REST "current status" endpoint to reconfirm on reconnect. [https://redis.io/docs/latest/develop/pubsub/](https://redis.io/docs/latest/develop/pubsub/)
Trade-offs:
- SSE is unidirectional; additional client->server actions use REST. Some corporate proxies may buffer SSE; implement polling fallback (30–120s) where necessary.

Feature 3 — Driver Location Updates
Pattern chosen: WebSockets (Socket.io) + Redis adapter/pub-sub
Reasoning:
- Bidirectional low-latency updates required (drivers send location frequently). Socket.io provides reconnection, heartbeats, room semantics and adapters to scale across nodes. Use per-order rooms so only the authorized customer receives the driver's location. See Socket.io rooms & adapters. [https://socket.io/docs/v3/rooms/](https://socket.io/docs/v3/rooms/) [https://socket.io/docs/v4/redis-adapter/](https://socket.io/docs/v4/redis-adapter/)
- Redis adapter allows multiple Socket.io server instances to broadcast to rooms across processes.
Trade-offs:
- One connection per client; efficient for frequent small messages compared to polling.

Feature 4 — Restaurant Order Notifications
Pattern chosen: RabbitMQ (durable pub/sub) + WebSockets for dashboard push
Reasoning:
- Restaurants require guaranteed delivery (missed orders are costly). RabbitMQ supports durable queues, publisher confirms, and consumer acknowledgements for at-least-once delivery semantics and retries/DLQs. [https://www.rabbitmq.com/docs/reliability](https://www.rabbitmq.com/docs/reliability)
- The restaurant backend consumes the queue and pushes updates to dashboard clients via Socket.io.
Trade-offs:
- More infra than Redis pub/sub, but significantly better delivery guarantees.

Feature 5 — Customer Support Chat
Pattern chosen: WebSockets (Socket.io) + Postgres + Redis presence
Reasoning:
- Chat requires full-duplex, typing indicators, acknowledgements and persisted history. Socket.io + Postgres satisfies those needs and Redis provides fast in-memory presence maps.
Trade-offs:
- Moderate infra complexity but delivers near-instant chat UX.

Feature 6 — System-Wide Announcements
Pattern chosen: Kafka (event streaming) or Redis Streams + SSE/WebSocket for live users
Reasoning:
- High fan-out and potential analytic needs make Kafka a good fit; Kafka provides durable logs and replay for late consumers. Use consumer groups to split processing responsibilities (live push, push notifications, email). [https://kafka.apache.org/documentation/](https://kafka.apache.org/documentation/)
- For smaller infra, Redis Streams may be acceptable.
Trade-offs:
- Kafka adds operational overhead; choose Redis Streams for simpler deployments.

Feature 7 — Image Upload for Menu Items
Pattern chosen: tus resumable upload protocol (tusd or tus-node-server) + RabbitMQ job queue for processing + WebSocket notifications
Reasoning:
- Files 2–10MB and flaky networks: resumable uploads (tus) let clients resume interrupted uploads. Official tus resources and the tusd reference server are standard. [https://tus.io/](https://tus.io/) [https://github.com/tus/tusd](https://github.com/tus/tusd)
- After upload, enqueue a job (RabbitMQ) to process/rescale images; emit processing status to client via websocket.
Trade-offs:
- Adds upload server complexity but greatly improves UX and reduces failed uploads.

Implementation notes (common)
- Security: TLS everywhere, brute-force rate limiting, input validation, and careful auth checks on socket connects (JWT or ephemeral tokens).
- Idempotency keys on critical operations (payment method add, order placement).
- Monitoring & observability: track queue lengths, socket connections, SSE connection counts, DLQ counts.
- Local dev: use Postgres (docker), Redis (docker), RabbitMQ (docker), Kafka (optional single-node). For file storage use local filesystem or MinIO (open-source S3-compatible) for parity with presigned uploads in production.

Authoritative references (selected)
1. Socket.io docs: rooms & Redis adapter — https://socket.io/docs/v4/redis-adapter/  [https://socket.io/docs/v4/redis-adapter/]
2. MDN Server-Sent Events — https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events  [https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events]
3. Redis Pub/Sub delivery semantics — https://redis.io/docs/latest/develop/pubsub/  [https://redis.io/docs/latest/develop/pubsub/]
4. RabbitMQ reliability & confirms — https://www.rabbitmq.com/docs/confirms  [https://www.rabbitmq.com/docs/confirms]
5. tus resumable uploads / tusd — https://tus.io/ and https://github.com/tus/tusd  [https://tus.io/]

Appendix: Implementation roadmap & repo layout
- implementions/
  - feature1_account_management/
  - feature2_order_tracking/
  - feature3_driver_location/
  - feature4_restaurant_notifications/
  - feature5_support_chat/
  - feature6_announcements/
  - feature7_image_upload/
- docs/
  - decision_report.pdf  (this file)
  - setup_instructions.md
  - testing_guide.md
- docker-compose.yml
- README.md

End of report.
