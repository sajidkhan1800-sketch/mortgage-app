from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
from typing import List
import math
import os

app = FastAPI(title="MortgageCalc API")

# CORS for dev
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Models ──────────────────────────────────────────────
class MortgageInput(BaseModel):
    home_price: float
    down_payment: float
    annual_rate: float
    term_years: int
    property_tax_annual: float = 0.0
    home_insurance_annual: float = 0.0
    pmi_monthly: float = 0.0

class AmortRow(BaseModel):
    year: int
    principal: float
    interest: float
    balance: float

class MortgageResult(BaseModel):
    monthly_pi: float
    monthly_tax: float
    monthly_insurance: float
    monthly_pmi: float
    total_monthly: float
    loan_amount: float
    total_interest: float
    total_cost: float
    down_pct: float
    amortization: List[AmortRow]

# ── Calculation helpers ──────────────────────────────────
def monthly_pi(principal: float, annual_rate: float, term_years: int) -> float:
    if annual_rate == 0:
        return principal / (term_years * 12)
    r = annual_rate / 100 / 12
    n = term_years * 12
    return principal * (r * math.pow(1 + r, n)) / (math.pow(1 + r, n) - 1)

def build_amortization(principal: float, annual_rate: float, term_years: int) -> List[AmortRow]:
    r = annual_rate / 100 / 12
    pi = monthly_pi(principal, annual_rate, term_years)
    balance = principal
    rows: List[AmortRow] = []
    for yr in range(1, term_years + 1):
        yr_prin = yr_int = 0.0
        for _ in range(12):
            if balance <= 0:
                break
            int_part = balance * r
            prin_part = min(pi - int_part, balance)
            yr_int += int_part
            yr_prin += prin_part
            balance -= prin_part
        rows.append(AmortRow(
            year=yr,
            principal=round(yr_prin, 2),
            interest=round(yr_int, 2),
            balance=round(max(balance, 0), 2),
        ))
    return rows

# ── Routes ───────────────────────────────────────────────
@app.post("/api/calculate", response_model=MortgageResult)
def calculate(data: MortgageInput):
    loan = max(data.home_price - data.down_payment, 0)
    down_pct = (data.down_payment / data.home_price * 100) if data.home_price else 0

    # Auto-estimate PMI if <20% down and caller didn't supply one
    pmi = data.pmi_monthly
    if down_pct < 20 and pmi == 0 and loan > 0:
        pmi = round((loan * 0.007) / 12, 2)
    if down_pct >= 20:
        pmi = 0.0

    pi      = monthly_pi(loan, data.annual_rate, data.term_years)
    tax_mo  = data.property_tax_annual / 12
    ins_mo  = data.home_insurance_annual / 12
    total   = pi + tax_mo + ins_mo + pmi

    amort = build_amortization(loan, data.annual_rate, data.term_years)

    return MortgageResult(
        monthly_pi=round(pi, 2),
        monthly_tax=round(tax_mo, 2),
        monthly_insurance=round(ins_mo, 2),
        monthly_pmi=round(pmi, 2),
        total_monthly=round(total, 2),
        loan_amount=round(loan, 2),
        total_interest=round(pi * data.term_years * 12 - loan, 2),
        total_cost=round(pi * data.term_years * 12, 2),
        down_pct=round(down_pct, 1),
        amortization=amort,
    )

@app.get("/api/health")
def health():
    return {"status": "ok"}

# ── Serve React build in production ─────────────────────
static_dir = os.path.join(os.path.dirname(__file__), "..", "frontend", "dist")
if os.path.isdir(static_dir):
    app.mount("/assets", StaticFiles(directory=os.path.join(static_dir, "assets")), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        index = os.path.join(static_dir, "index.html")
        return FileResponse(index)
