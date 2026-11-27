# FraudLens AI — Trustworthy Real-Time & Batch Fraud Detection

An end-to-end explainable, adversarially resilient credit card fraud detection platform built with **FastAPI**, **WebSockets**, **XGBoost**, **SHAP + LIME**, **Multi-Provider LLMs**, and **React + Tailwind CSS** — standardized on **India (`IN`) as Local** with **`₹` (INR)**.

---

## System Architecture

```
Simulation / Batch CSV / JSON (/transactor, /batch)
        │
        ▼
FastAPI + SQLite (aiosqlite) + asyncio.Queue
        │
        ├──▶ Feature Engineering (IN=Local, non-IN=Foreign, log-amount, merchant/category risk)
        ├──▶ XGBoost Classifier + SHAP TreeExplainer + LIME Surrogate Rules
        ├──▶ [Obj 3] Moving-Target Adaptive Decision Boundaries (jitter + probing escalation)
        ├──▶ Multi-Provider LLM / Contextual Briefing (Groq, Gemini, OpenAI, Ollama, Fallback)
        ├──▶ [Obj 1] Cryptographic Canary Watermark (Zero-Width + Layer-2 Semantic Fingerprint)
        └──▶ [Obj 2] Zero-Knowledge Compliance Proof (Pedersen Commitment + Fiat-Shamir NIZK)
                │
                ▼
WebSocket Broadcast (/ws) ──▶ Telemetry (/admin), Risk Desk (/banker), Dashboard (/dashboard)
                                    │
                                    ▼
                        [Obj 4] Counterfactual What-If Recourse & Fairness Audit
                        [Obj 5] Analyst Confirm/False-Alarm Feedback & XGBoost Retraining
```

---

## Five Trustworthy-AI & Security Objectives

| Objective | Defense / Capability | Core Backend Module | UI Access |
|---|---|---|---|
| **1. Canary Watermark** | Dual-layer zero-width + lexical semantic provenance with HMAC-SHA256 verification and paraphrase leak tracing | [watermark.py](backend/watermark.py) | **Canary** navbar button / explanation cards |
| **2. Zero-Knowledge Compliance** | 1536-bit MODP Pedersen commitment + Fiat-Shamir NIZK proof binding threshold policy and narrative hash | [zk_engine.py](backend/zk_engine.py) | **ZK** navbar button / explanation cards |
| **3. Moving-Target Boundaries** | Per-transaction deterministic jitter (`±0.03`) + sliding-window boundary probing detection and escalation | [moving_target.py](backend/moving_target.py) | **Moving Target** navbar button |
| **4. What-If Recourse & Fairness** | Minimal counterfactual search (`FRAUD ↔ SAFE`), live What-If simulator, and controlled parity flip audits | [counterfactual.py](backend/counterfactual.py) | **What-If** navbar button / **What-If Fix** |
| **5. HITL Feedback & Retraining** | Analyst Confirm Fraud / False Alarm labels, live drift metrics, and feedback-weighted XGBoost hot-retraining | [feedback_engine.py](backend/feedback_engine.py) | **Analyst Review** (`/banker`) & **Retrain Model** (`/dashboard`) |

---

## Measured Novelty Benchmarks (`python backend/evaluate_novelty.py`)

| Benchmark / Objective | Measured Result | Secondary Metric |
|---|---|---|
| **Baseline XGBoost (20% Holdout, n=1,000)** | Accuracy `100.0%`, F1 `100.0%` | ROC-AUC `1.0`, PR-AUC `1.0` |
| **1. Canary Watermark (10 samples)** | Exact Recovery `100.0%`, Paraphrase Survival `100.0%` | Avg Semantic Confidence `92.0%` |
| **2. Zero-Knowledge Proof (10 proofs)** | Valid Proof Pass `100.0%`, Tamper Caught `100.0%` | Avg Verify Latency `107.0 ms` |
| **3. Moving-Target Defense (30 probes)** | Static Evasion `100.0%` → MT Post-Trigger `0.0%` | Probe Detection `100.0%` |
| **4. What-If & Fairness (7 fraud cases)** | Recourse Flip Success `85.7%` (avg `1.0` edit) | Fairness Stability Score `100/100` |
| **5. HITL Retraining (6 borderline local cases)** | Borderline False-Positive Rate `100.0%` → `0.0%` | Holdout AUC `1.0` → `1.0` |

> Note: Default baseline metrics are evaluated on the built-in 5,000-row synthetic generator in [train.py](backend/model/train.py). Use `--csv` below to train and benchmark on a real labeled fraud dataset (e.g., ULB Credit Card Fraud or PaySim).

---

## Quick Start

### 1. Backend
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```

### 3. Open in Browser
- **Simulation Terminal (Single Transaction)**: http://localhost:3000/transactor
- **Batch-Wise Analysis (CSV / JSON / Sample Batch)**: http://localhost:3000/batch
- **Pipeline Telemetry (Admin)**: http://localhost:3000/admin
- **Risk Operations Desk (Analyst Review + What-If)**: http://localhost:3000/banker
- **Percentage Dashboard, Retraining & Benchmarks**: http://localhost:3000/dashboard
- **Backend Swagger Docs**: http://localhost:8000/docs

---

## Training on a Real Dataset, Benchmarking & Tests

```bash
# Train on an external labeled CSV (supports amount, hour_of_day/Time, country, category, merchant, is_fraud/Class)
python backend/model/train.py --csv path/to/fraud_dataset.csv

# Run the 5-objective novelty benchmark suite (outputs backend/novelty_report.json)
python -B backend/evaluate_novelty.py

# Run the automated unit test suite
python -B -m unittest discover -s backend/tests -v
```
