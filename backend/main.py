"""
FastAPI main application for the real-time fraud detection system.
"""
import asyncio
import json
import logging
import os
import sys
from contextlib import asynccontextmanager
from typing import List, Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv

import database
from llm_engine import llm_engine
from watermark import watermark_engine
from zk_engine import zk_engine
from moving_target import moving_target_engine
from pipeline import pipeline
from sample_transactions import SAMPLE_TRANSACTIONS

# Load environment variables
load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# WebSocket connection manager
# ---------------------------------------------------------------------------

class ConnectionManager:
    def __init__(self):
        self.active: List[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)
        logger.info("WebSocket connected. Total clients: %d", len(self.active))

    def disconnect(self, ws: WebSocket):
        if ws in self.active:
            self.active.remove(ws)
        logger.info("WebSocket disconnected. Total clients: %d", len(self.active))

    async def broadcast(self, message: dict):
        payload = json.dumps(message)
        dead = []
        for ws in self.active:
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)


manager = ConnectionManager()

# ---------------------------------------------------------------------------
# Processing queue + background worker
# ---------------------------------------------------------------------------

tx_queue: asyncio.Queue = asyncio.Queue()


async def broadcast_event(event: str, tx_id: str, data: dict):
    await manager.broadcast({"event": event, "tx_id": tx_id, "data": data})


async def queue_worker():
    logger.info("Queue worker started.")
    while True:
        try:
            tx = await tx_queue.get()
            logger.info("Processing transaction %s", tx.get("id"))
            await pipeline.process_transaction(tx, broadcast_event)
            tx_queue.task_done()
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.error("Worker error: %s", exc, exc_info=True)


# ---------------------------------------------------------------------------
# App lifecycle
# ---------------------------------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Ensure model exists
    model_path = os.path.join(os.path.dirname(__file__), "model", "model.pkl")
    if not os.path.exists(model_path):
        logger.info("model.pkl not found — training now…")
        await asyncio.to_thread(_train_model)

    await database.init_db()
    worker_task = asyncio.create_task(queue_worker())
    logger.info("Application started.")
    yield
    worker_task.cancel()
    try:
        await worker_task
    except asyncio.CancelledError:
        pass
    logger.info("Application shut down.")


def _train_model():
    import subprocess
    train_script = os.path.join(os.path.dirname(__file__), "model", "train.py")
    subprocess.run([sys.executable, train_script], check=True)


app = FastAPI(title="Fraud Detection API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# Request / response models
# ---------------------------------------------------------------------------

class NotifyRequest(BaseModel):
    message: str


class LLMConfigRequest(BaseModel):
    provider: str
    model: Optional[str] = None
    api_key: Optional[str] = None
    ollama_url: Optional[str] = None


class LLMTestRequest(BaseModel):
    provider: str
    model: Optional[str] = None
    api_key: Optional[str] = None
    ollama_url: Optional[str] = None


class WatermarkInspectRequest(BaseModel):
    text: str
    suspected_cid: Optional[str] = None


class WatermarkSimulateRequest(BaseModel):
    text: str
    attack_type: Optional[str] = "copy_paste"


# ---------------------------------------------------------------------------
# Routes
# ---------------------------------------------------------------------------

@app.post("/api/watermark/inspect")
async def inspect_watermark(body: WatermarkInspectRequest):
    """Forensic endpoint to extract, verify, and trace Canary Watermarks in explanations."""
    try:
        res = watermark_engine.extract_watermark(
            text=body.text,
            suspected_cid=body.suspected_cid,
        )
        return res
    except Exception as exc:
        logger.error("Watermark forensic extraction error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/watermark/simulate")
async def simulate_watermark_leak(body: WatermarkSimulateRequest):
    """Benchmark Canary Watermark resilience against copy-paste, Unicode stripping, and paraphrasing."""
    try:
        res = watermark_engine.simulate_leak_paraphrase(
            text=body.text,
            attack_type=body.attack_type or "copy_paste",
        )
        return res
    except Exception as exc:
        logger.error("Watermark leak simulation error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/watermark/recent")
async def get_recent_watermarks():
    """Get list of recently generated Canary Watermark audit records."""
    try:
        return watermark_engine.get_recent_canaries()
    except Exception as exc:
        logger.error("Failed to fetch recent watermarks: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


# ---------------------------------------------------------------------------
# Zero-Knowledge Compliance & Explanation Verification Endpoints (Objective 2)
# ---------------------------------------------------------------------------

class ZKVerifyRequest(BaseModel):
    proof: dict
    explanation_text: Optional[str] = None


class ZKGenerateRequest(BaseModel):
    tx_id: str
    fraud_probability: float
    is_fraud: bool
    explanation_text: str
    policy_threshold: float = 0.50
    merchant: Optional[str] = "Simulated Store"
    user_id: Optional[str] = "user_sim"


@app.post("/api/zk/verify")
async def verify_zk_proof(body: ZKVerifyRequest):
    """
    Public zero-knowledge proof verification endpoint.
    Verifies Fiat-Shamir group equation and narrative consistency.
    """
    try:
        res = zk_engine.verify_proof(
            proof_payload=body.proof,
            explanation_text=body.explanation_text
        )
        return res
    except Exception as exc:
        logger.error("ZK proof verification error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/zk/generate")
async def generate_zk_proof(body: ZKGenerateRequest):
    """Generate a Zero-Knowledge compliance proof for custom simulation."""
    try:
        proof = zk_engine.generate_compliance_proof(
            tx_id=body.tx_id,
            fraud_probability=body.fraud_probability,
            is_fraud=body.is_fraud,
            explanation_text=body.explanation_text,
            policy_threshold=body.policy_threshold,
            merchant=body.merchant or "Unknown",
            user_id=body.user_id or "Unknown"
        )
        return proof
    except Exception as exc:
        logger.error("ZK proof generation error: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/zk/recent")
async def get_recent_zk_proofs():
    """Get audit trail of recent Zero-Knowledge compliance proofs."""
    try:
        return zk_engine.get_recent_proofs()
    except Exception as exc:
        logger.error("Failed to fetch recent ZK proofs: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


# ---------------------------------------------------------------------------
# Moving-Target Decision Boundaries & Probing Defense Endpoints (Objective 3)
# ---------------------------------------------------------------------------

class SimulateProbeRequest(BaseModel):
    tenant_id: Optional[str] = "probing_adversary_bot"


@app.get("/api/moving-target/telemetry")
async def get_moving_target_telemetry():
    """Get live moving-target threshold telemetry, active tenant shifts, and boundary probing alarms."""
    try:
        return moving_target_engine.get_telemetry_state()
    except Exception as exc:
        logger.error("Failed to fetch moving target telemetry: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/moving-target/simulate-probe")
async def simulate_probing_attack(body: SimulateProbeRequest):
    """
    Run an adversarial decision-boundary probing simulation.
    Demonstrates micro-jitter, velocity detection, and dynamic defensive escalation.
    """
    try:
        res = moving_target_engine.simulate_probing_sequence(tenant_id=body.tenant_id or "probing_bot")
        return {"status": "simulation_complete", "probes": res}
    except Exception as exc:
        logger.error("Failed to simulate boundary probe: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/moving-target/reset")
async def reset_moving_target_tenant(body: SimulateProbeRequest):
    """Reset moving-target defense state for a tenant."""
    try:
        moving_target_engine.reset_tenant(tenant_id=body.tenant_id or "probing_bot")
        return {"status": "tenant_reset", "tenant_id": body.tenant_id}
    except Exception as exc:
        logger.error("Failed to reset tenant moving target state: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))

@app.get("/api/llm/config")
async def get_llm_config():
    """Get active LLM provider configuration and available options."""
    try:
        return llm_engine.get_public_config()
    except Exception as exc:
        logger.error("Failed to fetch LLM config: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/llm/config")
async def update_llm_config(body: LLMConfigRequest):
    """Update active LLM provider, model, and/or credentials."""
    try:
        updated = llm_engine.update_config(
            provider=body.provider,
            model=body.model,
            api_key=body.api_key,
            ollama_url=body.ollama_url,
        )
        await manager.broadcast({
            "event": "llm_config_updated",
            "data": updated,
        })
        return updated
    except Exception as exc:
        logger.error("Failed to update LLM config: %s", exc)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/llm/test")
async def test_llm_connection(body: LLMTestRequest):
    """Test ping connection to specified LLM provider."""
    try:
        res = await llm_engine.test_connection(
            provider=body.provider,
            api_key=body.api_key,
            model=body.model,
            ollama_url=body.ollama_url,
        )
        return res
    except Exception as exc:
        logger.error("Failed to test LLM connection: %s", exc)
        return {"success": False, "error": str(exc)}

@app.get("/api/sample-transactions")
async def get_sample_transactions():
    return SAMPLE_TRANSACTIONS


@app.post("/api/transaction")
async def submit_transaction(tx: dict):
    try:
        await database.insert_transaction(tx)
        await manager.broadcast({"event": "tx_submitted", "tx_id": tx.get("id"), "data": tx})
        await tx_queue.put(tx)
        return {"tx_id": tx.get("id"), "status": "submitted"}
    except Exception as exc:
        logger.error("Failed to submit transaction: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/transactions")
async def get_transactions():
    try:
        return await database.get_all_transactions()
    except Exception as exc:
        logger.error("Failed to fetch transactions: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.delete("/api/transactions")
async def clear_transactions():
    try:
        await database.clear_all_transactions()
        await manager.broadcast({"event": "transactions_cleared", "data": {}})
        return {"status": "cleared"}
    except Exception as exc:
        logger.error("Failed to clear transactions: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/transaction/{tx_id}")
async def get_transaction(tx_id: str):
    try:
        result = await database.get_transaction_with_result(tx_id)
        if not result:
            raise HTTPException(status_code=404, detail="Transaction not found")
        return result
    except HTTPException:
        raise
    except Exception as exc:
        logger.error("Failed to fetch transaction %s: %s", tx_id, exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.get("/api/customer-alerts")
async def get_customer_alerts():
    try:
        return await database.get_all_customer_alerts()
    except Exception as exc:
        logger.error("Failed to fetch customer alerts: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.post("/api/transaction/{tx_id}/notify-customer")
async def notify_customer(tx_id: str, body: NotifyRequest):
    try:
        alert_data = await database.save_customer_alert(tx_id, body.message)
        logger.info("Saved and broadcasting customer alert for tx %s", tx_id)
        await manager.broadcast({
            "event": "customer_alert_sent",
            "tx_id": tx_id,
            "data": alert_data
        })
        return {"status": "sent", "alert": alert_data}
    except Exception as exc:
        logger.error("Failed to process customer alert: %s", exc, exc_info=True)
        raise HTTPException(status_code=500, detail=str(exc))


@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await manager.connect(ws)
    try:
        while True:
            # Keep the connection alive; we don't expect messages from clients
            await ws.receive_text()
    except WebSocketDisconnect:
        manager.disconnect(ws)
    except Exception:
        manager.disconnect(ws)


@app.get("/health")
async def health():
    return {"status": "ok"}
