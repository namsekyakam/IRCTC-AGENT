# 🚄 Safarnama

> **Find a confirmed Indian Railways seat: live availability, same-train splits and routes with one change.**
>
> Safarnama (formerly "IRCTC Agent") is an independent information site. It is not affiliated with, endorsed by or run by IRCTC or Indian Railways. Tickets are booked only on the official IRCTC website or app.

[![TypeScript](https://img.shields.io/badge/Frontend-React%2019%20%2B%20TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%2B%20Python%203.11-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![Three.js](https://img.shields.io/badge/3D%20Engine-Three.js%20WebGL-000000?style=for-the-badge&logo=three.js&logoColor=white)](https://threejs.org/)
[![Tailwind CSS](https://img.shields.io/badge/Styles-Tailwind%20CSS%20v4-38BDF8?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](LICENSE)

---

## 🌟 Overview

When popular direct trains on Indian Railways (IRCTC) are completely waitlisted (`GNWL`, `PQWL`, `RLWL`) or marked as `REGRET`, **IRCTC AGENT** discovers alternative confirmed itineraries across natural railway corridors with guaranteed layover safety and live seat availability.

Built with high-contrast glassmorphism, OLED dark mode, responsive mobile layout, and an interactive 3D WebGL train visualizer, it turns complex railway routing into an effortless discovery experience.

---

## ✨ Key Features

### 🧠 Intelligent Route Finder & Seat Discovery
- **8,566 Indexed Stations**: Complete national station database with GPS coordinates, junction metadata, and canonical satellite cluster unifications (e.g. `NDLS`/`NZM`/`DLI` for Delhi, `SBC`/`SMVB`/`YPR` for Bengaluru).
- **Corridor Detour Algorithm**: Computes Haversine great-circle detours to pick up to 16 change junctions between any two stations in India.
- **Layover Safety Buffer**: Suggests changes of 1 to 12 hours at the same station, and at least 2 hours when the next train leaves from another station nearby.
- **Nothing hidden silently**: every direct train and every confirmed journey found is sent to the page (up to 1,000 confirmed). The page says when more waitlisted journeys were found, when the data source did not answer some lookups, and which change stations were checked.
- **Same-Train Split Ticketing**: Identifies confirmed seat vacancies across different station segments on the *same train* without switching coaches.
- **Alternate Boarding Point Discovery**: Uncovers confirmed berths available from earlier origin stations with designated passenger boarding downstream.
- **5-Day Matrix Strip**: Visual quick-picker for adjacent travel dates and quota availability (`GN`, `TQ`, `LD`, `SS`).

### ✨ AI inside the search (optional)
- Not the chat assistant: after the normal results are on screen, a language model names up to 6 more stations worth changing at, and picks up to 3 journeys (`backend/app/ai_finder.py`, `/api/search/ai`).
- It supplies **no facts**. Named stations are checked against the station list and searched live; the reasons and cautions on a pick are worked out from live data. If the model is slow, wrong or over its limit, the normal results are untouched.
- Off until `SEARCH_AI_KEY` is set (a [Groq](https://console.groq.com/keys) key; the free plan allows 100 requests a day per model, and a search uses 1 or 2). Optional: `SEARCH_AI_MODELS` (comma separated, tried in order) and `SEARCH_AI_URL` (any OpenAI-style address).

### 🔁 More changes when trains are full
- **Max trains filter** (quick filters and the All filters panel): 1 = direct only, 2 = the normal search, 3 to 5 also searches longer chains of trains through towns along the way.
- Longer chains are shown only when **every train has a confirmed seat** right now, with 1 to 12 hours at each change. It tries every station of the start and end city, up to 12 junctions on the way, and as many days as the trip takes. For every first train it keeps the quickest way on, the cheapest, and those in between. Uses the same planner as Train + Bus with buses turned off (`/api/train-bus?mode=trains`).
- **Waitlist chance**: waitlisted classes show ConfirmTkt's own estimate (for example "78% chance"), passed through as-is. We never compute or invent one.

### 🚌 Train + Bus journeys
- **Mixed routes in any order, up to 5 legs**: train then bus, bus then train, or longer chains like bus → train → bus. A label-setting search over towns along the way keeps only journeys that are not beaten on both departure and arrival.
- **Lowest fare highlight**: every results page pins the cheapest journey with confirmed seats at the top and marks its card with a moving border. Bus fares aren't in the data, so journeys with a bus say "lowest train fare".
- **Reach anyhow (urgent travel)**: uses only trains with a confirmed seat right now, sorts by earliest arrival, and gives every bus leg up to 3 backup buses that still make the connection.
- **Via station**: the traveller picks the station where they want to change, and only journeys through it are shown, confirmed seats first (`/api/search/via`). Changes of 1 to 18 hours are allowed there; a train that carries on through the station is offered as two tickets on the same train. "Max trains" 3 to 5 adds journeys with more changes, one of them always at that station, every train confirmed (`/api/train-bus?mode=trains&via=`).
- **Results page** laid out like the train results page: date strip, quick filters, tabs, sort, and expandable details per leg.
- **Live bus seats are not shown**: government timetables have no seat data, and private operators only sell seat data through paid partner APIs, so bus legs say "seat not confirmed".
- **Same graph idea as the train finder**: change towns are found from the bus network itself (where buses toward your destination stop near a railway station), ranked by detour, then checked against live trains.
- **Bus data**: timetables published by 22 state transport corporations (UPSRTC, MSRTC, KSRTC Kerala and Karnataka, TNSTC/SETC, APSRTC, TGSRTC, GSRTC, Haryana Roadways, HRTC, RSRTC and more), from the open [India_GTFS](https://github.com/reclaimchennai/India_GTFS) project. Unofficial and not live: the app labels them as published timetables to check before travel. Rebuild with `python backend/scripts/build_bus_data.py`.
- **Private buses**: no open data exists, so each bus leg links to redBus.

### 🗺️ Live train map
* Every running train on its real track, with train details, station boards, "What just passed me?", station delays, saved trains and a satellite view.
* Ride any train in 3D, with real terrain, mapped stations and 33 landmarks, plus five scenic rides. Rail Passport keeps a private log of journeys, and Mystery station is a daily photo puzzle.
* Positions come from the timetable, usual delays and, where available, live reports that the visitor's browser asks [Loko](https://loko.devh.in) for. They are estimates, and the page says so.
* The map and its data are only downloaded when the map is opened. Files are in `backend/app/data/railmap`; to update them, run `node frontend/scripts/build-railmap.mjs <TrainRadar checkout>`.
* Tests: `npm test` in `frontend`.
* Credits: built on [TrainRadar](https://github.com/CodeSarthak/trainradar) (MIT, see `frontend/src/railmap`); photos from Wikimedia Commons; timetable and delays from pjay-in (CC BY 4.0) and India GTFS; stations and tracks © OpenStreetMap contributors (ODbL); street map by OpenFreeMap; satellite pictures by EOxCloudless 2016.

### 🎮 Interactive 3D WebGL Train Experience
- **Aerodynamic 3-Car Rake**: Procedural Vande Bharat-style express train with rotating bogie wheels, suspension oscillations, high-beam headlights, and glowing amber destination LED display.
- **Multi-Camera Cinematic Views**:
  - 🪟 **Window View (Default)**: Over-the-shoulder passenger perspective with trees zooming past the window flank.
  - 🪐 **Orbit 3D**: Elevated orbital perspective with mouse parallax navigation.
  - 🛤️ **Trackside**: Low-angle railfan angle right beside the rolling steel wheels.
  - 👨‍✈️ **Driver Front**: Front chase view looking ahead along the rails toward the horizon.
- **Lush Countryside Scenery**: Multi-layered trackside conifers and broadleaf trees, rolling terrain, 25 kV AC overhead catenary masts, and a radiant 3D sun with corona halo.
- **Procedural Audio**: Authentic dual-tone locomotive horn synthesized via Web Audio API (311 Hz + 370 Hz).
- **Mobile Optimized**: Automatically hidden on mobile screens (`< 768px`) with paused WebGL render loops to ensure 0% battery/GPU overhead on phones.

### 🔍 Deep Train Modals & Insights
- **Coach Layout & Berth Visualizer**: Interactive coach berth map (Lower, Middle, Upper, Side Lower, Side Upper).
- **Live Train Schedule & Platform Map**: Detailed stop-by-stop halts, arrival/departure schedules, and intermediate distances.
- **Official Fare Breakdown**: Itemized fare calculation (Base Fare, Superfast Surcharge, Reservation Fee, GST).

---

## 🏛️ System Architecture

```
┌──────────────────────────────────────────────────────────┐
│                   React 19 Frontend                      │
│        (Vite + TypeScript + Tailwind v4 + Three.js)       │
└────────────────────────────┬─────────────────────────────┘
                             │
            HTTP / SSE Stream│  VITE_API_URL
                             ▼
┌──────────────────────────────────────────────────────────┐
│                    FastAPI Backend                       │
│                 (Python 3.11 / Uvicorn)                  │
└──────────────┬─────────────────────────────┬─────────────┘
               │                             │
┌──────────────▼─────────────┐ ┌─────────────▼─────────────┐
│    8,566 Railway Stations  │ │  Public IRCTC Live Engine │
│  & Haversine Corridor Hubs │ │  & Availability Scraper   │
└────────────────────────────┘ └───────────────────────────┘
```

---

## 🚀 Quick Start (Local Development)

### Prerequisites
- **Node.js**: v18.0+ & npm
- **Python**: 3.10+ & virtualenv

### 1. Backend Setup
```bash
# Clone the repository
git clone https://github.com/TechyCSR/Irctc-Agent.git
cd Irctc-Agent

# Setup Python virtual environment
python3 -m venv venv
source venv/bin/activate

# Install backend dependencies
pip install -r backend/requirements.txt

# Run FastAPI development server
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000 --reload
```
*Backend API Swagger docs available at:* `http://localhost:8000/docs`

### 2. Frontend Setup
```bash
# Navigate to frontend folder
cd frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev
```
*Frontend application available at:* `http://localhost:3000`

---

## 🌐 Independent Deployment

The frontend and backend are completely decoupled and deploy independently.

### Backend Deployment (Docker / Render / Railway / Fly.io)
- **Root Directory**: `backend/`
- **Port**: Set by `PORT` environment variable (defaults to `8000`)
- **CORS**: Set `CORS_ORIGINS` to your frontend domain (e.g. `https://irctc-agent.vercel.app` or `*`)

**Docker build & run:**
```bash
docker build -f backend/Dockerfile -t irctc-agent-backend .
docker run -p 8000:8000 -e CORS_ORIGINS="*" irctc-agent-backend
```

### Frontend Deployment (Vercel / Cloudflare Pages / Netlify)
- **Root Directory**: `frontend/`
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variable**: `VITE_API_URL=https://your-backend-api.onrender.com`

---

## 🔌 API Reference

| Endpoint | Method | Description |
| :--- | :---: | :--- |
| `/api/stations/search?q={query}` | `GET` | Autocomplete across all 8,566 Indian stations by code, name, or city. |
| `/api/search?from={code}&to={code}&date={DD-MM-YYYY}` | `GET` | Returns scored direct and 1-transfer itineraries with live seat counts, plus `checked` (lookups made, lookups failed, journeys left out). |
| `/api/search/ai?from={code}&to={code}&date={DD-MM-YYYY}` | `GET` | What the AI adds to that search: journeys through more stations, and picks. `{"status": "off"}` without a key. |
| `/api/search/stream?from={code}&to={code}&date={DD-MM-YYYY}` | `GET` | SSE stream yielding direct trains first, followed by corridor connections. |
| `/api/trains/{train_no}/schedule` | `GET` | Fetches halt platform schedule, timings, and route distance. |
| `/api/trains/{train_no}/coaches` | `GET` | Fetches coach composition and berth configurations. |
| `/api/trains/{train_no}/fare` | `GET` | Computes itemized official ticket fares across coach classes. |

---

## 🛡️ License

This project is licensed under the [MIT License](LICENSE) &copy; 2026 TechyCSR.

---

## 👨‍💻 Developed By

Crafted with care by **[@TechyCSR](https://techycsr.dev)**.
Feel free to open an issue or contribute PRs!
