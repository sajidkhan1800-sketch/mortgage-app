import { useState, useMemo } from 'react'
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid } from 'recharts'
import './App.css'

// ── Formatters ────────────────────────────────────────────
const fmt  = (n) => '$' + Math.round(n).toLocaleString('en-US')
const fmtK = (n) => {
  if (n >= 1_000_000) return '$' + (n / 1_000_000).toFixed(2) + 'M'
  if (n >= 1_000)     return '$' + Math.round(n / 1_000) + 'K'
  return fmt(n)
}

const COLORS = { pi:'#2e5090', tax:'#c8922a', ins:'#1a7f73', pmi:'#c94a3f' }

const DEFAULT = {
  homePrice: 450000, downPayment: 90000,
  annualRate: 7.0,   termYears: 30,
  propertyTax: 5400, homeInsurance: 1400, pmiMonthly: 0,
}

// ── Pure calculation functions (no backend needed) ────────
function calcMonthlyPI(principal, annualRate, termYears) {
  if (annualRate === 0 || principal <= 0) return principal / (termYears * 12)
  const r = annualRate / 100 / 12
  const n = termYears * 12
  return principal * (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)
}

function buildAmortization(principal, annualRate, termYears) {
  const r   = annualRate / 100 / 12
  const pi  = calcMonthlyPI(principal, annualRate, termYears)
  let balance = principal
  const rows = []
  for (let yr = 1; yr <= termYears; yr++) {
    let yPrin = 0, yInt = 0
    for (let mo = 0; mo < 12; mo++) {
      if (balance <= 0) break
      const intPart  = balance * r
      const prinPart = Math.min(pi - intPart, balance)
      yInt   += intPart
      yPrin  += prinPart
      balance -= prinPart
    }
    rows.push({ year: yr, principal: yPrin, interest: yInt, balance: Math.max(balance, 0) })
  }
  return rows
}

function computeResult(form) {
  const loan    = Math.max(form.homePrice - form.downPayment, 0)
  const downPct = form.homePrice > 0 ? (form.downPayment / form.homePrice) * 100 : 0

  let pmi = form.pmiMonthly
  if (downPct < 20 && pmi === 0 && loan > 0) pmi = Math.round((loan * 0.007) / 12)
  if (downPct >= 20) pmi = 0

  const pi     = calcMonthlyPI(loan, form.annualRate, form.termYears)
  const taxMo  = form.propertyTax    / 12
  const insMo  = form.homeInsurance  / 12
  const total  = pi + taxMo + insMo + pmi
  const amort  = buildAmortization(loan, form.annualRate, form.termYears)

  return {
    monthly_pi:          pi,
    monthly_tax:         taxMo,
    monthly_insurance:   insMo,
    monthly_pmi:         pmi,
    total_monthly:       total,
    loan_amount:         loan,
    total_interest:      pi * form.termYears * 12 - loan,
    total_cost:          pi * form.termYears * 12,
    down_pct:            downPct,
    effective_pmi:       pmi,
    amortization:        amort,
  }
}

// ── Sub-components ────────────────────────────────────────
function SliderInput({ label, id, value, onChange, min, max, step, prefix, suffix, hint }) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
  return (
    <div className="field">
      <div className="field-header">
        <label htmlFor={id}>{label}</label>
        {hint && <span className="field-hint">{hint}</span>}
      </div>
      <div className="field-input-wrap">
        {prefix && <span className="field-prefix">{prefix}</span>}
        <input
          type="number" id={id} value={value} min={min} max={max} step={step}
          onChange={e => onChange(parseFloat(e.target.value) || 0)}
          className={prefix ? 'has-prefix' : suffix ? 'has-suffix' : ''}
        />
        {suffix && <span className="field-suffix">{suffix}</span>}
      </div>
      <div className="slider-wrap">
        <input type="range" min={min} max={max} step={step} value={value}
          onChange={e => onChange(parseFloat(e.target.value))}
          className="slider" style={{ '--pct': pct + '%' }}
        />
      </div>
    </div>
  )
}

function StatCard({ label, value, sub, accent }) {
  return (
    <div className={`stat-card ${accent ? 'stat-card--accent' : ''}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}</span>
      {sub && <span className="stat-sub">{sub}</span>}
    </div>
  )
}

const CustomTooltip = ({ active, payload }) => {
  if (!active || !payload?.length) return null
  const d = payload[0].payload
  return (
    <div className="chart-tooltip">
      <strong>{d.name}</strong>
      <span>{fmt(d.value)}/mo</span>
    </div>
  )
}

// ── Main App ──────────────────────────────────────────────
export default function App() {
  const [form, setForm]       = useState(DEFAULT)
  const [activeTab, setActiveTab] = useState('summary')

  // All calculations are synchronous — no API call needed
  const result = useMemo(() => computeResult(form), [form])

  const set = (key) => (val) => setForm(prev => ({ ...prev, [key]: val }))

  const downPct = form.homePrice > 0 ? (form.downPayment / form.homePrice) * 100 : 0

  const pieData = [
    { name: 'Principal & Interest', value: result.monthly_pi,       color: COLORS.pi  },
    { name: 'Property Tax',         value: result.monthly_tax,       color: COLORS.tax },
    { name: 'Home Insurance',       value: result.monthly_insurance, color: COLORS.ins },
    ...(result.effective_pmi > 0 ? [{ name: 'PMI', value: result.effective_pmi, color: COLORS.pmi }] : []),
  ]

  const areaData = result.amortization.map(r => ({
    year: `Yr ${r.year}`,
    Balance:   Math.round(r.balance),
    Interest:  Math.round(r.interest),
    Principal: Math.round(r.principal),
  }))

  return (
    <div className="app">

      {/* ── HEADER ── */}
      <header className="header">
        <div className="header-inner">
          <div className="brand">
            <svg width="32" height="32" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#2e5090"/>
              <path d="M16 5L5 14v13h8v-8h6v8h8V14L16 5z" fill="white"/>
            </svg>
            <span className="brand-name">MortgageCalc</span>
          </div>
          <nav className="nav">
            <a href="#calculator">Calculator</a>
            <a href="#tips">Tips</a>
          </nav>
          <div className="header-badge">Free · No Sign-up · Instant</div>
        </div>
      </header>

      {/* ── HERO ── */}
      <section className="hero">
        <div className="hero-bg-shapes">
          <div className="shape shape-1"/><div className="shape shape-2"/><div className="shape shape-3"/>
        </div>
        <div className="hero-inner">
          <div className="hero-text">
            <div className="hero-pill">Trusted Mortgage Calculator</div>
            <h1 className="hero-heading">
              Understand Your<br/>
              <em>True Monthly Cost</em><br/>
              Before You Buy
            </h1>
            <p className="hero-desc">
              Get an instant, detailed breakdown of principal, interest, taxes,
              insurance and PMI — with a full amortization schedule. No account. No ads.
            </p>
            <div className="hero-stats">
              <div className="hero-stat"><strong>PITI</strong><span>Breakdown</span></div>
              <div className="hero-divider"/>
              <div className="hero-stat"><strong>Instant</strong><span>Results</span></div>
              <div className="hero-divider"/>
              <div className="hero-stat"><strong>30yr</strong><span>Schedule</span></div>
            </div>
          </div>
          <div className="hero-card-preview">
            <div className="preview-card">
              <p className="preview-label">Estimated Monthly Payment</p>
              <p className="preview-amount">{fmt(result.total_monthly)}</p>
              <div className="preview-bars">
                {pieData.map(d => (
                  <div key={d.name} className="preview-bar-item">
                    <div className="preview-bar-dot" style={{ background: d.color }}/>
                    <span>{d.name}</span>
                    <span className="preview-bar-val">{fmt(d.value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── CALCULATOR ── */}
      <section className="calculator" id="calculator">
        <div className="calc-inner">

          {/* LEFT — FORM */}
          <div className="form-panel">
            <div className="panel-header">
              <h2>Loan Details</h2>
              <p>Adjust values — results update instantly</p>
            </div>

            <div className="form-section">
              <h3 className="section-label">Property</h3>
              <SliderInput label="Home Price" id="homePrice"
                value={form.homePrice} onChange={set('homePrice')}
                min={50000} max={2000000} step={5000} prefix="$"
              />
              <div className="field">
                <div className="field-header">
                  <label>Down Payment</label>
                  <span className="field-hint pct-badge"
                    style={{
                      background: downPct >= 20 ? 'var(--teal-light)' : 'var(--gold-pale)',
                      color: downPct >= 20 ? 'var(--teal)' : 'var(--gold)'
                    }}>
                    {downPct.toFixed(1)}% {downPct >= 20 ? '✓ No PMI' : '⚠ PMI applies'}
                  </span>
                </div>
                <div className="field-input-wrap">
                  <span className="field-prefix">$</span>
                  <input type="number" value={form.downPayment}
                    onChange={e => set('downPayment')(parseFloat(e.target.value) || 0)}
                    className="has-prefix"
                  />
                </div>
                <div className="slider-wrap">
                  <input type="range" min={0} max={form.homePrice} step={1000}
                    value={form.downPayment}
                    onChange={e => set('downPayment')(parseFloat(e.target.value))}
                    className="slider"
                    style={{ '--pct': Math.min(100, downPct) + '%' }}
                  />
                </div>
                <div className="range-labels"><span>$0</span><span>{fmtK(form.homePrice)}</span></div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="section-label">Loan Terms</h3>
              <div className="two-col">
                <SliderInput label="Interest Rate" id="annualRate"
                  value={form.annualRate} onChange={set('annualRate')}
                  min={1} max={15} step={0.05} suffix="%"
                />
                <div className="field">
                  <div className="field-header"><label>Loan Term</label></div>
                  <div className="term-buttons">
                    {[10, 15, 20, 30].map(y => (
                      <button key={y}
                        className={`term-btn ${form.termYears === y ? 'active' : ''}`}
                        onClick={() => set('termYears')(y)}
                      >{y} yr</button>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className="form-section">
              <h3 className="section-label">Annual Costs</h3>
              <div className="two-col">
                <SliderInput label="Property Tax" id="propertyTax"
                  value={form.propertyTax} onChange={set('propertyTax')}
                  min={0} max={30000} step={100} prefix="$" hint="per year"
                />
                <SliderInput label="Home Insurance" id="homeInsurance"
                  value={form.homeInsurance} onChange={set('homeInsurance')}
                  min={0} max={10000} step={100} prefix="$" hint="per year"
                />
              </div>
              {downPct < 20 && (
                <SliderInput label="PMI (auto-estimated if 0)" id="pmiMonthly"
                  value={form.pmiMonthly} onChange={set('pmiMonthly')}
                  min={0} max={1000} step={10} prefix="$" hint="per month"
                />
              )}
            </div>
          </div>

          {/* RIGHT — RESULTS */}
          <div className="results-panel">

            {/* TOTAL */}
            <div className="total-card">
              <div className="total-label">Estimated Monthly Payment</div>
              <div className="total-amount">{fmt(result.total_monthly)}</div>
              <div className="total-sub">on a {fmt(result.loan_amount)} loan · {form.termYears}-year fixed</div>
            </div>

            {/* TABS */}
            <div className="tabs">
              {['summary','chart','schedule'].map(t => (
                <button key={t}
                  className={`tab ${activeTab === t ? 'active' : ''}`}
                  onClick={() => setActiveTab(t)}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>

            {/* ── SUMMARY TAB ── */}
            {activeTab === 'summary' && (
              <div className="tab-content">
                <div className="breakdown-list">
                  {[
                    { label:'Principal & Interest', val: result.monthly_pi,       color: COLORS.pi,  icon:'🏠' },
                    { label:'Property Tax',          val: result.monthly_tax,       color: COLORS.tax, icon:'📋' },
                    { label:'Home Insurance',         val: result.monthly_insurance, color: COLORS.ins, icon:'🛡️' },
                    ...(result.effective_pmi > 0
                      ? [{ label:'PMI', val: result.effective_pmi, color: COLORS.pmi, icon:'⚠️' }]
                      : []),
                  ].map(item => (
                    <div key={item.label} className="breakdown-row">
                      <div className="breakdown-left">
                        <span className="breakdown-icon">{item.icon}</span>
                        <span className="breakdown-label">{item.label}</span>
                      </div>
                      <div className="breakdown-right">
                        <div className="breakdown-bar-wrap">
                          <div className="breakdown-bar"
                            style={{
                              width: Math.round((item.val / result.total_monthly) * 100) + '%',
                              background: item.color
                            }}
                          />
                        </div>
                        <span className="breakdown-amt">{fmt(item.val)}</span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="stats-grid">
                  <StatCard label="Loan Amount"    value={fmtK(result.loan_amount)} />
                  <StatCard label="Down Payment"   value={fmtK(form.downPayment)} sub={result.down_pct.toFixed(1) + '%'} />
                  <StatCard label="Total Interest" value={fmtK(result.total_interest)} accent />
                  <StatCard label="Total P+I Cost" value={fmtK(result.total_cost)} />
                </div>
              </div>
            )}

            {/* ── CHART TAB ── */}
            {activeTab === 'chart' && (
              <div className="tab-content">
                <div className="chart-section">
                  <h3 className="chart-title">Monthly Payment Breakdown</h3>
                  <div className="pie-wrap">
                    <ResponsiveContainer width="100%" height={240}>
                      <PieChart>
                        <Pie data={pieData} cx="50%" cy="50%"
                          innerRadius={65} outerRadius={100}
                          paddingAngle={3} dataKey="value">
                          {pieData.map(entry => (
                            <Cell key={entry.name} fill={entry.color} stroke="white" strokeWidth={2}/>
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="pie-center">
                      <span className="pie-center-label">Monthly</span>
                      <span className="pie-center-val">{fmt(result.total_monthly)}</span>
                    </div>
                  </div>
                  <div className="pie-legend">
                    {pieData.map(d => (
                      <div key={d.name} className="legend-item">
                        <span className="legend-dot" style={{ background: d.color }}/>
                        <span className="legend-name">{d.name}</span>
                        <span className="legend-pct">{Math.round((d.value / result.total_monthly) * 100)}%</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="chart-section" style={{ marginTop:'28px' }}>
                  <h3 className="chart-title">Loan Balance Over Time</h3>
                  <ResponsiveContainer width="100%" height={200}>
                    <AreaChart data={areaData} margin={{ top:5, right:10, left:0, bottom:5 }}>
                      <defs>
                        <linearGradient id="balGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%"  stopColor="#2e5090" stopOpacity={0.15}/>
                          <stop offset="95%" stopColor="#2e5090" stopOpacity={0.02}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#eee9df"/>
                      <XAxis dataKey="year" tick={{ fontSize:11, fill:'#8896a8' }} interval={4}/>
                      <YAxis tickFormatter={v => '$' + Math.round(v/1000) + 'K'}
                        tick={{ fontSize:11, fill:'#8896a8' }} width={55}/>
                      <Tooltip formatter={v => fmt(v)}/>
                      <Area type="monotone" dataKey="Balance" stroke="#2e5090"
                        strokeWidth={2} fill="url(#balGrad)"/>
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            {/* ── SCHEDULE TAB ── */}
            {activeTab === 'schedule' && (
              <div className="tab-content">
                <div className="table-wrap">
                  <table className="amort-table">
                    <thead>
                      <tr><th>Year</th><th>Principal</th><th>Interest</th><th>Balance</th></tr>
                    </thead>
                    <tbody>
                      {result.amortization.map(r => (
                        <tr key={r.year}>
                          <td><strong>Yr {r.year}</strong></td>
                          <td className="td-green">{fmt(r.principal)}</td>
                          <td className="td-red">{fmt(r.interest)}</td>
                          <td>{fmt(r.balance)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ── TIPS ── */}
      <section className="tips-section" id="tips">
        <div className="tips-inner">
          <div className="tips-header">
            <h2>Smart Mortgage Insights</h2>
            <p>What the numbers don't tell you automatically</p>
          </div>
          <div className="tips-grid">
            {[
              { icon:'💰', title:'20% Down = No PMI',      body:"PMI can cost 0.5–1% of your loan annually. On a $400K loan that's up to $4,000/year. Hit 20% equity to eliminate it." },
              { icon:'📉', title:'Rate Matters Most',       body:'A 1% rate difference on $400K saves ~$240/month. Over 30 years that\'s over $86,000 in your pocket.' },
              { icon:'⏱️', title:'15 vs 30 Year',           body:'A 15-year mortgage costs far less in total interest but has higher monthly payments. Great if cash flow allows.' },
              { icon:'🏦', title:'Shop 3–5 Lenders',        body:'Mortgage rates vary. Getting multiple quotes is free, takes minutes, and can save tens of thousands over your loan.' },
              { icon:'📊', title:'DTI Ratio',               body:'Lenders want your total debt payments (including mortgage) below 43% of gross monthly income. Know this before you apply.' },
              { icon:'🔄', title:'Extra Payments',          body:'One extra mortgage payment per year on a 30-year loan can cut 4–5 years off your term and save significant interest.' },
            ].map(tip => (
              <div key={tip.title} className="tip-card">
                <div className="tip-icon">{tip.icon}</div>
                <h3>{tip.title}</h3>
                <p>{tip.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="footer">
        <div className="footer-inner">
          <div className="footer-brand">
            <svg width="24" height="24" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="8" fill="#2e5090"/>
              <path d="M16 5L5 14v13h8v-8h6v8h8V14L16 5z" fill="white"/>
            </svg>
            <span>MortgageCalc</span>
          </div>
          <p className="footer-disc">
            For informational purposes only. Results are estimates and do not constitute financial advice.
            Consult a licensed mortgage professional before making any home financing decisions.
          </p>
          <p className="footer-copy">© 2025 MortgageCalc</p>
        </div>
      </footer>
    </div>
  )
}
