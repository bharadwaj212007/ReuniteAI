# ReuniteAI

> **"Lost something? Let's find it together."**

ReuniteAI is a full-stack, AI-powered Lost & Found platform built for rapid hackathon deployment and real-world reliability. It uses a modular multi-agent architecture to analyze item images and text descriptions, calculate geospatial and temporal relevance, generate explainable match scores, verify ownership privately on the server, and coordinate safe item recovery.

---

## Key Features

- **Multi-Agent Orchestration (`masterOrchestrator`)**: Coordinates specialized backend agents whenever a lost or found report is submitted.
- **AI Image Analysis Agent (`imageAnalysisAgent`)**: Uses Google Gemini Vision (`@google/generative-ai`) when `GEMINI_API_KEY` is configured, and falls back transparently in demo mode without inventing unseen visual details.
- **Description Understanding Agent (`descriptionAgent`)**: Extracts keywords, colors, brands, item types, and semantic synonyms (via Gemini or deterministic NLP fallback).
- **Location & Time Agent (`locationTimeAgent`)**: Deterministic Haversine distance calculation and timestamp window scoring with Leaflet + OpenStreetMap interactive pin selection.
- **Intelligent Matching Agent (`matchingAgent`)**: Configurable weighted scoring (`Image 35%`, `Description 30%`, `Location 20%`, `Time 15%`) with clear explanations and heuristic disclaimers.
- **Ownership Verification Agent (`ownershipVerificationAgent`)**: Server-side HMAC-hashed private verification questions, automatic manual-review routing for uncertain claims, and zero secret exposure.
- **Notification & Recovery Agent (`notificationRecoveryAgent`)**: Real-time Socket.IO + persisted in-app notifications, safe handover scheduling, and dual-party confirmation.
- **Agent Activity Dashboard & Admin Moderation**: Live execution logs for every agent, plus admin statistics, verification review queue, and report moderation.

---

## Technology Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, React Router, Axios, Lucide React, Leaflet + React-Leaflet, Socket.IO Client
- **Backend**: Node.js, Express.js, Socket.IO, JWT (`jsonwebtoken`), `bcryptjs`, Multer, Helmet, CORS
- **Database**: Mongoose models prepared for MongoDB Atlas, with automatic local JSON store (`backend/data/db.json`) fallback for zero-setup development
- **AI**: Google Gemini API (`@google/generative-ai`) with transparent fallback mode
- **Image Storage**: Cloudinary integration prepared, with local `/uploads` fallback

---

## Project Structure

```text
reunite-ai/
├── backend/
│   ├── src/
│   │   ├── agents/
│   │   │   ├── descriptionAgent.js
│   │   │   ├── imageAnalysisAgent.js
│   │   │   ├── locationTimeAgent.js
│   │   │   ├── matchingAgent.js
│   │   │   ├── notificationRecoveryAgent.js
│   │   │   └── ownershipVerificationAgent.js
│   │   ├── config/
│   │   │   ├── db.js
│   │   │   └── env.js
│   │   ├── controllers/
│   │   │   ├── authController.js
│   │   │   ├── itemController.js
│   │   │   ├── matchController.js
│   │   │   └── systemController.js
│   │   ├── middleware/
│   │   │   ├── authMiddleware.js
│   │   │   └── errorMiddleware.js
│   │   ├── models/
│   │   │   ├── Item.js
│   │   │   ├── Match.js
│   │   │   ├── User.js
│   │   │   └── Workflow.js
│   │   ├── orchestrator/
│   │   │   └── masterOrchestrator.js
│   │   ├── routes/
│   │   │   ├── authRoutes.js
│   │   │   ├── itemRoutes.js
│   │   │   ├── matchRoutes.js
│   │   │   └── systemRoutes.js
│   │   ├── services/
│   │   │   ├── seedData.js
│   │   │   ├── storageService.js
│   │   │   └── storeService.js
│   │   ├── utils/
│   │   │   └── authUtils.js
│   │   └── server.js
│   ├── uploads/
│   ├── .env.example
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── context/
│   │   ├── layouts/
│   │   ├── pages/
│   │   ├── services/
│   │   ├── types/
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

---

## Installation & Running Locally

### 1. Install Dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 2. Configure Environment Variables

Copy the example env files (or use the included dev `.env` files for immediate demo mode):

```bash
# backend/.env
cp backend/.env.example backend/.env

# frontend/.env
cp frontend/.env.example frontend/.env
```

**Backend Environment Variables (`backend/.env`):**
- `PORT=5000`
- `CLIENT_URL=http://localhost:5173`
- `JWT_SECRET=...`
- `MONGODB_URI=` *(leave empty to run in local JSON demo store mode)*
- `GEMINI_API_KEY=` *(optional; leave empty to run in demo fallback mode)*
- `GEMINI_MODEL=gemini-2.0-flash`
- `CLOUDINARY_CLOUD_NAME=`, `CLOUDINARY_API_KEY=`, `CLOUDINARY_API_SECRET=` *(optional; falls back to `backend/uploads/`)*

**Frontend Environment Variables (`frontend/.env`):**
- `VITE_API_URL=http://localhost:5000/api`
- `VITE_SOCKET_URL=http://localhost:5000`

### 3. Start Backend & Frontend

Terminal 1 (Backend):
```bash
cd backend
npm run dev
```

Terminal 2 (Frontend):
```bash
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Demo Workflow

1. Open **Log in** (`/login`) and click one of the clearly labelled demo accounts:
   - **Alex Rivera (Owner)**: `alex@reuniteai.demo` / `DemoUser123!`
   - **Maya Chen (Finder)**: `maya@reuniteai.demo` / `DemoUser123!`
   - **Samira Patel (Admin)**: `admin@reuniteai.demo` / `AdminDemo123!`
2. Or register a brand-new user via `/register`.
3. Submit a **Lost Item** (`/report-lost`) or **Found Item** (`/report-found`) with a photo, OpenStreetMap pin, and private verification questions.
4. Watch the `masterOrchestrator` run all agents and check **Agent Activity** (`/agents`).
5. Inspect **Potential Matches** (`/matches`) to view the 0–100 score breakdown (`Image /35`, `Description /30`, `Location /20`, `Time /15`).
6. Complete **Ownership Verification** (`/verify/:matchId`), then schedule and confirm handover on **Recovery & Handover** (`/recovery/:matchId`).
7. Log in as **Samira Patel (Admin)** to explore moderation and analytics on `/admin`.

---

## REST API Endpoints

- `GET /api/health` — System health and active AI/DB/Storage modes
- `GET /api/stats` — Public landing statistics
- `POST /api/auth/register` — Register new user
- `POST /api/auth/login` — Authenticate and receive JWT
- `GET /api/auth/me` — Get current authenticated user
- `GET /api/items` — List/filter lost & found items
- `GET /api/items/:type/:id` — Get item details + related matches
- `POST /api/lost-items` — Submit lost item (runs full orchestrator pipeline)
- `POST /api/found-items` — Submit found item (runs full orchestrator pipeline)
- `POST /api/ai/analyze-image` — Preview AI image analysis on uploaded photo
- `GET /api/matches` — List potential matches
- `POST /api/matches/rematch` — Re-run global matching scan
- `GET /api/verifications/:matchId/questions` — Fetch public verification prompts
- `POST /api/verifications/:matchId/submit` — Submit answers for server-side verification
- `POST /api/verifications/:id/review` — Approve/reject uncertain manual verification
- `POST /api/recovery/:matchId/schedule` — Schedule handover meeting
- `POST /api/recovery/:matchId/confirm` — Confirm handover (owner/finder)
- `POST /api/recovery/:matchId/close` — Close recovered case
- `GET /api/notifications` — List user notifications
- `PATCH /api/notifications/:id/read` & `PATCH /api/notifications/read-all`
- `GET /api/agents/activity` — Live agent summaries & execution logs
- `GET /api/admin/overview` — Admin analytics & pending review queue
- `POST /api/admin/reports/:type/:id/flag` & `unflag`, `DELETE /api/admin/reports/:type/:id`

---

## Final Integration: Connecting MongoDB Atlas

When you are ready to persist data in MongoDB Atlas instead of the local JSON store:

1. Create a free cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Create a database user and allow your IP address in Network Access.
3. Copy your connection string (`mongodb+srv://<user>:<password>@cluster.mongodb.net/reuniteai?retryWrites=true&w=majority`).
4. Paste it into `backend/.env` as `MONGODB_URI=...` (never commit `.env`).
5. Restart the backend (`npm run dev`). You should see `[DB] Connected to MongoDB Atlas successfully.` in the terminal.
