# Multi-Signal Risk Assessment System

Parallel AI-powered insurance underwriting system that fires 4 independent risk agents simultaneously using Google Gemini 3.1 Flash.

## Architecture

```
Frontend (HTML/JS) → Express API → 4 Parallel Gemini Agents → Orchestrator → Email (Resend)
                                    ├─ Description Risk Agent (+ vehicle image analysis)
                                    ├─ Location Risk Agent (GPS + elevation enrichment)
                                    ├─ Historical Risk Agent (claims analysis)
                                    └─ Safety Risk Agent (safety features evaluation)
```

## Setup

### 1. Install dependencies

```bash
npm install
```

### 2. Configure environment

Create a `.env` file (or edit the existing one):

```
GEMINI_API_KEY=your_key_from_aistudio.google.com
RESEND_API_KEY=your_key_from_resend.com
PORT=3000
```

- **Gemini API Key**: Get it free from https://aistudio.google.com/app/apikey
- **Resend API Key**: Get it free from https://resend.com (100 emails/day, no credit card)

### 3. Start the server

```bash
node server.js
```

### 4. Open the app

Navigate to http://localhost:3000

### 5. Test with curl

**Property case (no image):**
```bash
curl -X POST http://localhost:3000/api/assess \
  -H 'Content-Type: application/json' \
  -d '{
    "case_id": "P1",
    "asset_type": "Property",
    "description": "Manufacturing unit with heavy machinery",
    "location": "Flood-prone area near river delta",
    "latitude": 12.9716,
    "longitude": 77.5946,
    "pincode": "560075",
    "past_claims": 3,
    "email": "test@example.com",
    "safety_features": "No sprinkler system, no fire alarms"
  }'
```

**Vehicle case with image:**

Send `vehicle_image` as a base64 data URI string in the JSON body.

## Features

- **True Parallel Processing**: All 4 agents run via `Promise.allSettled()` — not sequential
- **Vehicle Image Analysis**: Upload or capture vehicle photos for visual damage assessment (Gemini multimodal)
- **GPS Location Enrichment**: OpenStreetMap Nominatim + Open-Meteo elevation data
- **Automated Email Reports**: Professional HTML email via Resend
- **Batch Mode**: Process multiple cases simultaneously
- **Live Agent Cards**: Visual proof of parallel execution with individual timing
- **Radar Chart**: Chart.js visualization of risk dimensions
- **Conflict Detection**: Flags when agents disagree significantly
- **Confidence Scoring**: Statistical confidence based on agent agreement

## Preset Test Cases

| Case | Type | Expected Risk |
|------|------|--------------|
| P1 | Property (Factory) | High |
| P2 | Vehicle (Delivery Truck) | Medium |
| P3 | Property (Apartment) | Low |
| P4 | User (Motorbike Courier) | High |
