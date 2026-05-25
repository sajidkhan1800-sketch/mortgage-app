# MortgageCalc — Professional Mortgage Calculator

A full-stack mortgage calculator with React frontend and FastAPI Python backend.

## Features
- PITI breakdown (Principal, Interest, Taxes, Insurance + PMI)
- Interactive sliders with live calculation
- Pie chart and area chart visualizations
- Full amortization schedule (year-by-year)
- Smart mortgage tips
- Mobile responsive

## Tech Stack
- **Frontend**: React 18 + Recharts + Vite
- **Backend**: FastAPI (Python) + Uvicorn

## Local Development

### Backend
```
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend
```
cd frontend
npm install
npm run dev
```
App runs at http://localhost:5173

## Railway Deployment
Push to GitHub → Railway auto-detects and deploys via railway.toml
"# mortgage-app" 
