# FogGuard — Automated Winter Highway Pileup & Convoy Co-Pilot

Built for **Winter Hacks (Bharat Builds Tour — WeMakeDevs × AWS Builder Center)** by Team **HackNova** (Karamtot Pavan & Boda Baba).

## Problem
Every winter, dense fog on Indian highways causes deadly multi-vehicle pileups because drivers cannot see stalled vehicles ahead and cannot safely stare at phone screens while driving.

## Solution
**FogGuard** is an automated, eyes-free winter highway co-pilot:
1. **Pre-Trip Fog & Departure Advisor:** Checks live **Open-Meteo** visibility across preset highway corridors or any custom origin/destination city pair and recommends the safest departure time window.
2. **Automatic Sudden-Stop Pileup Detection:** When a vehicle ahead in a low-visibility corridor drops speed abruptly (e.g., `76 → 3 km/h`), **AWS Lambda** automatically detects the deceleration anomaly in **DynamoDB** and triggers an immediate **spoken voice warning** to trailing vehicles.
3. **Eyes-Free Drive HUD & Offline Route Cache:** High-contrast dashboard HUD with **Web Speech API** spoken warnings, voice/1-tap hazard reporting, and `localStorage` route caching for highway dead zones.
4. **Emergency SOS Dispatch:** 1-tap SOS publishes location, visibility, and nearest safe pull-over bay via **Amazon SNS**.

## AWS Architecture (`backend/template.yaml` & `amplify.yml`)
- **AWS Amplify:** Builds and hosts the React + Vite frontend (`amplify.yml`)
- **Amazon API Gateway (HTTP API):** `/route-visibility`, `/telemetry`, `/corridor-status`, `/report`, `/sos`, `/reset`
- **AWS Lambda (Node.js 22):** Visibility scoring, sudden-stop pileup detector, hazard reporting, SOS dispatch, demo reset
- **Amazon DynamoDB (TTL Enabled):** `fogguard-vehicles` (2-min TTL) & `fogguard-hazards` (5-min TTL)
- **Amazon EventBridge:** Hourly corridor visibility monitor (`scheduledRefresh`)
- **Amazon SNS:** Emergency SOS alert topic (`fogguard-sos-alerts`)

## Run Locally (Zero AWS Credentials Needed)
### 1. Start Backend (Port 4000)
```bash
cd backend
npm test
npm start
```
### 2. Start Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`, go to **2-Car Pileup Demo**, and click **"Simulate Lead Car Sudden Brake in Fog"** (or open two browser tabs on the same Convoy Code!).

## Deploy to AWS
1. Deploy backend using AWS SAM CLI:
   ```bash
   cd backend
   npm install
   sam build
   sam deploy --guided
   ```
2. Deploy `frontend/` to **AWS Amplify** and set `VITE_API_BASE_URL` to the SAM `ApiEndpoint` output.

## Credits & Open-Source / AI Tools
- Weather & Visibility Data: [Open-Meteo API](https://open-meteo.com/)
- Frontend Icons: `lucide-react`
- AI Coding Assistant: Used during initial project scaffolding and test setup (reviewed and customized by Team HackNova).

## Team HackNova
- *Karamtot Pavan* — [@KaramtotPavan](https://github.com/KaramtotPavan)
- *Boda Baba* — [@babanayak2143-ux](https://github.com/babanayak2143-ux)
