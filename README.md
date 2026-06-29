# 🚌 Smart Transit — Advanced Real-Time Public Transport Tracking

A production-grade, full-stack bus tracking system built with WebSockets, React PWA, ML-powered ETAs, and geofenced push notifications.

---

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────┐
│                         CLIENT LAYER                                 │
│  ┌──────────────────┐  ┌──────────────────┐  ┌──────────────────┐  │
│  │  Passenger PWA   │  │  Driver Console  │  │  Admin Dashboard │  │
│  │  (React + Maps)  │  │  (GPS + Socket)  │  │  (Analytics)     │  │
│  └────────┬─────────┘  └────────┬─────────┘  └────────┬─────────┘  │
└───────────┼────────────────────┼────────────────────┼───────────────┘
            │           WebSocket│/ REST              │
┌───────────▼────────────────────▼────────────────────▼───────────────┐
│                       BACKEND LAYER                                  │
│  ┌────────────────────────────────────────────────────────────────┐  │
│  │            Node.js + Express + Socket.io Server                │  │
│  │  • JWT Auth Middleware    • Rate Limiting                      │  │
│  │  • GPS ingestion pipeline • Geofence engine                    │  │
│  │  • REST API (buses/routes/users/admin)                         │  │
│  └─────────────────────────┬──────────────────────────────────────┘  │
└────────────────────────────┼─────────────────────────────────────────┘
                             │
      ┌──────────────────────┼──────────────────────┐
      │                      │                      │
┌─────▼──────┐    ┌──────────▼────────┐    ┌───────▼────────┐
│   Redis    │    │     MongoDB       │    │  Python ML     │
│  (Hot GPS  │    │  (Users, Routes,  │    │  FastAPI +     │
│   cache)   │    │   History, Logs)  │    │  Scikit-learn  │
└────────────┘    └───────────────────┘    └────────────────┘
```

## Tech Stack

| Layer | Technology | Purpose |
|-------|-----------|---------|
| Frontend | React 18 + React Router | SPA with role-based views |
| Mapping | Leaflet + OpenStreetMap | Free, open-source tile maps (no API key) |
| Real-time | Socket.io (WebSocket) | Bidirectional GPS streaming |
| Styling | Tailwind CSS (inline styles) | Responsive, mobile-first UI |
| PWA | Service Worker + Web Push | Offline support + notifications |
| Backend | Node.js + Express | REST API + WebSocket server |
| Real-time | Socket.io Server | GPS ingest + broadcast |
| Caching | Redis (ioredis) | Active fleet positions, geofences |
| Database | MongoDB (Mongoose) | Persistent data + time-series history |
| ML Service | Python FastAPI + Scikit-learn | ETA predictions + traffic analysis |
| Auth | JWT (jsonwebtoken) | Role-based access (admin/driver/passenger) |
| Notifications | Web Push API (VAPID) | Push alerts for nearby buses |
| Containerization | Docker + Docker Compose | Full-stack orchestration |

---

## Prerequisites

- **Node.js** 18+ and npm
- **Python** 3.10+
- **MongoDB** 7.0+ (or Docker)
- **Redis** 7.0+ (or Docker)
- **Mapbox account** — free tier works fine
- **Docker + Docker Compose** (for containerized setup)

---

## Quick Start (Docker — Recommended)

### 1. Clone and configure

```bash
git clone <repo-url> smart-transit
cd smart-transit
```

### 2. Set environment variables

```bash
# Copy and edit the root .env file
cp .env.example .env
```

Edit `.env`:
```env
JWT_SECRET=your_very_long_random_secret_here
# No Mapbox token needed — OSM is free
REACT_APP_API_URL=http://localhost:5000/api
REACT_APP_WS_URL=http://localhost:5000

# Optional: for push notifications
VAPID_PUBLIC_KEY=...
VAPID_PRIVATE_KEY=...
```

**Generate VAPID keys:**
```bash
npx web-push generate-vapid-keys
```

### 3. Launch all services

```bash
docker-compose up --build
```

| Service | URL |
|---------|-----|
| Frontend (React PWA) | http://localhost:3000 |
| Backend API | http://localhost:5000 |
| ML Microservice | http://localhost:8000 |
| MongoDB | localhost:27017 |
| Redis | localhost:6379 |

---

## Manual Setup (Development)

### Backend

```bash
cd backend
cp .env.example .env    # Fill in your values
npm install
npm run dev             # nodemon hot-reload on :5000
```

### ML Microservice

```bash
cd ml-service
python -m venv venv
source venv/bin/activate    # Windows: venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
cp .env.example .env    # Add REACT_APP_MAPBOX_TOKEN
npm install
npm start               # CRA dev server on :3000
```

---

## Demo Accounts

After startup, create accounts via the admin API or use these after seeding:

| Role | Email | Password | Access |
|------|-------|----------|--------|
| Admin | admin@demo.com | demo123 | Full dashboard, all analytics |
| Driver | driver@demo.com | demo123 | GPS console, route tracking |
| Passenger | passenger@demo.com | demo123 | Live map, ETA, notifications |

**Create admin account via API:**
```bash
# First, create a passenger account via POST /api/auth/register
# Then promote to admin directly in MongoDB:
mongosh smart_transit --eval 'db.users.updateOne({email:"admin@demo.com"},{$set:{role:"admin"}})'
```

---

## Key Features Deep Dive

### Real-Time GPS Pipeline

```
Driver Device
    │ GPS coords (3s interval when moving, 15s when stationary)
    ▼
Socket.io WebSocket
    │ driver:location_update event
    ▼
socketService.js
    ├── Redis SETEX bus:location:{busId} [TTL=30s]  ← Hot cache
    ├── Redis GEOADD fleet:geo                       ← Spatial index
    ├── Broadcast to bus:{busId} room                ← Passenger clients
    ├── Broadcast to admin:dashboard room            ← Admin dashboard
    └── checkGeofences()                             ← Async, non-blocking
```

### Battery-Efficient Driver Mode

The `gpsService.js` implements adaptive polling:
- **Moving** (speed > 7 km/h): Update every **3 seconds**, high-accuracy GPS
- **Stationary** (stopped): Update every **15 seconds**, low-power GPS
- **Minimum distance threshold**: Only emits if bus moved > 10 meters
- **Background sync**: Queues GPS updates via IndexedDB if offline, syncs via Service Worker when reconnected

### ML ETA Engine

The Python microservice uses **GradientBoostingRegressor** trained on historical trip data:

```
Input Features:
├── distance_km (to target stop)
├── current_speed_kmh
├── hour_of_day (sin/cos encoded)
├── day_of_week (sin/cos encoded)
├── is_peak_hour (bool)
├── heading (sin/cos encoded for circularity)
├── stops_remaining
└── segment_historical_time

Output:
├── eta_minutes (predicted)
├── confidence (0.0–1.0)
├── method (gradient_boosting_ml | physics_based)
└── predicted_arrival_time (ISO 8601)
```

**Retrain the model** with real data:
```bash
curl -X POST http://localhost:8000/train \
  -H "Content-Type: application/json" \
  -d '{"records": [...]}'
```

### Geofenced Push Notifications

When a passenger sets a geofence alert:
1. Alert stored in Redis: `geofence:{userId}:{busId}` (1hr TTL)
2. Every GPS update runs `checkGeofences()` — Haversine distance check
3. If bus is within radius: triggers WebSocket `geofence:triggered` event
4. Also sends Web Push notification (works even when tab is closed)
5. Cooldown key `geofence:triggered:{userId}:{busId}` (5min TTL) prevents spam

---

## API Reference

### Authentication
```
POST /api/auth/register    Register new passenger
POST /api/auth/login       Login → returns JWT
GET  /api/auth/me          Get current user profile
PUT  /api/auth/push-subscription  Save push subscription
```

### GPS (requires auth)
```
POST /api/gps/update           REST fallback GPS update (drivers)
GET  /api/gps/buses            All active bus positions
GET  /api/gps/bus/:busId       Single bus position
GET  /api/gps/nearby?lat=&lon= Buses within radius
```

### Buses & Routes
```
GET/POST   /api/buses         Fleet management
GET/PUT    /api/buses/:id     Single bus
GET/POST   /api/routes        Route CRUD
GET        /api/routes/stops/nearby  Nearby stops
```

### ETA
```
GET  /api/eta/:busId/:stopId      Single ETA prediction
POST /api/eta/batch               Batch predictions
```

### Admin
```
GET /api/admin/dashboard                  Fleet stats + live data
GET /api/admin/analytics/bottlenecks      Traffic analysis
GET /api/admin/analytics/route-performance  Route stats
GET /api/admin/users                      User management
POST /api/admin/users                     Create driver/admin accounts
```

### WebSocket Events

**Driver → Server:**
```javascript
socket.emit('driver:start_route', { busId, routeId })
socket.emit('driver:location_update', { busId, latitude, longitude, speed, heading, accuracy })
socket.emit('driver:end_route', {})
```

**Server → Passenger:**
```javascript
socket.on('bus:location_update', ({ busId, latitude, longitude, speed, heading, timestamp }))
socket.on('bus:activated', ({ busId, routeId }))
socket.on('bus:deactivated', ({ busId }))
socket.on('route:active_buses', ({ routeId, buses }))
socket.on('geofence:triggered', ({ busId, message, distance, estimatedArrival }))
```

**Server → Admin:**
```javascript
socket.on('admin:fleet_status', ({ activeBuses, fleet }))
socket.on('fleet:location_update', locationData)
socket.on('fleet:bus_offline', { busId, driverId })
```

---

## ML Microservice API

```
GET  /health              Health check + model status
POST /predict/eta         Single ETA prediction
POST /predict/eta/batch   Batch predictions
POST /analyze/traffic     Traffic bottleneck analysis
POST /train               Trigger model retraining
GET  /model/info          Current model metadata
```

---

## Project Structure

```
smart-transit/
├── backend/
│   ├── src/
│   │   ├── server.js          # HTTP + Socket.io entry point
│   │   ├── app.js             # Express app + middleware
│   │   ├── models/            # Mongoose schemas (User, Bus, Route, etc.)
│   │   ├── routes/            # REST API route handlers
│   │   ├── services/
│   │   │   ├── socketService.js      # Core WebSocket + GPS pipeline
│   │   │   ├── redisService.js       # Redis connection + caching
│   │   │   ├── geofenceService.js    # Proximity detection
│   │   │   └── pushNotificationService.js  # Web Push
│   │   ├── middleware/        # Auth, error handling
│   │   └── utils/             # Logger (Winston)
│   ├── Dockerfile
│   └── package.json
│
├── frontend/
│   ├── src/
│   │   ├── App.jsx            # Router + providers
│   │   ├── contexts/
│   │   │   ├── AuthContext.jsx     # JWT auth state
│   │   │   └── SocketContext.jsx   # WebSocket connection
│   │   ├── hooks/
│   │   │   ├── useDriverTracking.js  # GPS + WebSocket for drivers
│   │   │   └── useBusTracking.js     # Real-time bus positions
│   │   ├── services/
│   │   │   ├── api.js               # Axios + API methods
│   │   │   ├── gpsService.js        # Battery-efficient geolocation
│   │   │   └── notificationService.js  # Push + Service Worker
│   │   ├── components/
│   │   │   ├── map/PassengerMap.jsx   # Mapbox real-time map
│   │   │   ├── driver/DriverInterface.jsx
│   │   │   └── admin/               # Dashboard, fleet map, analytics
│   │   └── pages/             # Route-level page components
│   ├── public/
│   │   ├── service-worker.js  # PWA offline + push handling
│   │   └── manifest.json      # PWA manifest
│   └── Dockerfile
│
├── ml-service/
│   ├── main.py                # FastAPI app
│   ├── models/
│   │   ├── eta_predictor.py   # GradientBoosting ETA model
│   │   └── traffic_analyzer.py  # Bottleneck detection
│   ├── utils/
│   │   └── feature_engineering.py
│   ├── requirements.txt
│   └── Dockerfile
│
├── scripts/
│   └── mongo-init.js          # DB seed (routes, buses)
├── docker-compose.yml
└── README.md
```

---

## Performance Considerations

- **Redis TTL**: GPS cache expires in 30s — stale buses auto-remove
- **Socket rooms**: Each route has its own room — updates only broadcast to subscribed passengers
- **GPS deduplication**: Driver client only emits if moved > 10m — reduces server load ~70% when stationary
- **ETA caching**: ML predictions cached 30s in Redis per bus/stop pair
- **Rate limiting**: GPS endpoint: 120 req/min per driver. API: 100 req/15min
- **MongoDB time-series**: LocationHistory uses MongoDB 5.0+ time-series collection for efficient storage

---

## Scaling Notes

For high bus counts (500+):
- Use Redis Cluster for horizontal caching
- Implement Socket.io with Redis adapter: `@socket.io/redis-adapter` for multi-node
- Shard MongoDB by `busId` or `routeId`
- Use Kafka/RabbitMQ as message broker between GPS ingest and broadcast layers
- ML service: add GPU support + serve with TorchServe or Triton for <10ms predictions

---

## License

MIT
