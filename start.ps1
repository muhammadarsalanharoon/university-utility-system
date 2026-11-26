# start.ps1 - Quick launcher for University Utility System local dev

$rootDir = $PSScriptRoot

# Start FastAPI Backend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootDir\backend'; .\venv\Scripts\activate; uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload"

# Start Vite React Frontend
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd '$rootDir\frontend'; npm run dev"

Write-Host "Both servers starting..." -ForegroundColor Green
Write-Host "Frontend Portal:  http://localhost:5173" -ForegroundColor Cyan
Write-Host "Backend API:      http://127.0.0.1:8000" -ForegroundColor Cyan
Write-Host "Swagger Docs:     http://127.0.0.1:8000/docs" -ForegroundColor Yellow