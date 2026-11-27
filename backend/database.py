"""
Async SQLite database layer for the fraud detection system.
"""
import json
import logging
import os
from datetime import datetime
from typing import Optional

import aiosqlite

logger = logging.getLogger(__name__)

DB_PATH = os.path.join(os.path.dirname(__file__), "fraud.db")


async def init_db():
    """Initialize the database and create tables."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("""
            CREATE TABLE IF NOT EXISTS transactions (
                id TEXT PRIMARY KEY,
                timestamp TEXT NOT NULL,
                amount REAL NOT NULL,
                merchant TEXT,
                category TEXT,
                card_last4 TEXT,
                location TEXT,
                user_id TEXT,
                raw_json TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'submitted'
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS transaction_features (
                tx_id TEXT PRIMARY KEY,
                feature_json TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS transaction_results (
                tx_id TEXT PRIMARY KEY,
                is_fraud INTEGER NOT NULL,
                fraud_probability REAL NOT NULL,
                shap_json TEXT,
                lime_json TEXT,
                llm_explanation TEXT,
                created_at TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS customer_alerts (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                tx_id TEXT NOT NULL,
                message TEXT NOT NULL,
                dispatched_at TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS analyst_feedback (
                tx_id TEXT PRIMARY KEY,
                predicted_fraud INTEGER NOT NULL,
                actual_fraud INTEGER NOT NULL,
                feedback_label TEXT NOT NULL,
                notes TEXT,
                created_at TEXT NOT NULL
            )
        """)
        await db.execute("""
            CREATE TABLE IF NOT EXISTS retraining_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                feedback_samples INTEGER NOT NULL,
                total_samples INTEGER NOT NULL,
                accuracy REAL,
                precision_score REAL,
                recall_score REAL,
                created_at TEXT NOT NULL
            )
        """)
        try:
            await db.execute("ALTER TABLE transaction_results ADD COLUMN lime_json TEXT")
        except Exception:
            pass
        try:
            await db.execute("ALTER TABLE transaction_results ADD COLUMN watermark_id TEXT")
            await db.execute("ALTER TABLE transaction_results ADD COLUMN watermark_meta TEXT")
        except Exception:
            pass
        try:
            await db.execute("ALTER TABLE transaction_results ADD COLUMN zk_proof_json TEXT")
        except Exception:
            pass
        try:
            await db.execute("ALTER TABLE transaction_results ADD COLUMN moving_target_json TEXT")
        except Exception:
            pass
        await db.commit()
    logger.info("Database initialized.")


async def insert_transaction(tx: dict):
    """Insert a new transaction record."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT INTO transactions 
               (id, timestamp, amount, merchant, category, card_last4, location, user_id, raw_json, status)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted')""",
            (
                tx.get("id"),
                tx.get("timestamp", datetime.utcnow().isoformat()),
                tx.get("amount", 0.0),
                tx.get("merchant"),
                tx.get("category"),
                tx.get("card_last4"),
                tx.get("location"),
                tx.get("user_id"),
                json.dumps(tx),
            ),
        )
        await db.commit()


async def update_tx_status(tx_id: str, status: str):
    """Update the processing status of a transaction."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "UPDATE transactions SET status = ? WHERE id = ?",
            (status, tx_id),
        )
        await db.commit()


def _hydrate_transaction_row(row) -> dict:
    """Convert a SQLite transaction row into the API response dictionary."""
    d = dict(row)
    d["raw_json"] = json.loads(d["raw_json"]) if d.get("raw_json") else {}
    if "feature_json" in d:
        d["feature_json"] = json.loads(d["feature_json"]) if d.get("feature_json") else None
    d["shap_json"] = json.loads(d["shap_json"]) if d.get("shap_json") else None
    d["lime_json"] = json.loads(d["lime_json"]) if d.get("lime_json") else None
    wm_meta = json.loads(d["watermark_meta"]) if d.get("watermark_meta") else None
    zk_proof = json.loads(d["zk_proof_json"]) if d.get("zk_proof_json") else None
    moving_target = json.loads(d["moving_target_json"]) if d.get("moving_target_json") else None
    if d.get("is_fraud") is not None:
        effective_threshold = (
            moving_target.get("effective_threshold")
            if isinstance(moving_target, dict)
            else None
        )
        llm_provider = wm_meta.get("provider", "") if isinstance(wm_meta, dict) else ""
        llm_model = wm_meta.get("model", "") if isinstance(wm_meta, dict) else ""
        d["result"] = {
            "is_fraud": bool(d["is_fraud"]),
            "fraud_probability": float(d["fraud_probability"]) if d.get("fraud_probability") is not None else 0.0,
            "effective_threshold": effective_threshold,
            "shap_values": d["shap_json"] or {},
            "lime_values": d["lime_json"] or {},
            "llm_explanation": d.get("llm_explanation") or "",
            "llm_provider": llm_provider,
            "llm_model": llm_model,
            "watermark_id": d.get("watermark_id"),
            "watermark_meta": wm_meta,
            "zk_proof": zk_proof,
            "moving_target": moving_target,
        }
    else:
        d["result"] = None

    if d.get("feedback_label") is not None:
        d["analyst_feedback"] = {
            "tx_id": d["id"],
            "predicted_fraud": bool(d.get("feedback_predicted_fraud")),
            "actual_fraud": bool(d.get("feedback_actual_fraud")),
            "feedback_label": d.get("feedback_label"),
            "notes": d.get("feedback_notes") or "",
            "created_at": d.get("feedback_created_at") or "",
        }
    else:
        d["analyst_feedback"] = None
    return d


async def get_all_transactions() -> list:
    """Return all transactions joined with their results and analyst feedback, sorted most recent first."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT t.rowid, t.*, r.is_fraud, r.fraud_probability, r.shap_json, r.lime_json, r.llm_explanation, r.created_at as result_created_at, r.watermark_id, r.watermark_meta, r.zk_proof_json, r.moving_target_json,
                   af.predicted_fraud as feedback_predicted_fraud, af.actual_fraud as feedback_actual_fraud, af.feedback_label, af.notes as feedback_notes, af.created_at as feedback_created_at
            FROM transactions t
            LEFT JOIN transaction_results r ON t.id = r.tx_id
            LEFT JOIN analyst_feedback af ON t.id = af.tx_id
            ORDER BY t.rowid DESC
        """)
        rows = await cursor.fetchall()
        return [_hydrate_transaction_row(row) for row in rows]


async def clear_all_transactions():
    """Clear all transactions and results from the database."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM transactions")
        await db.execute("DELETE FROM transaction_features")
        await db.execute("DELETE FROM transaction_results")
        await db.execute("DELETE FROM analyst_feedback")
        await db.commit()


async def save_features(tx_id: str, features: dict):
    """Save computed features for a transaction."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            "INSERT OR REPLACE INTO transaction_features (tx_id, feature_json) VALUES (?, ?)",
            (tx_id, json.dumps(features)),
        )
        await db.commit()


async def save_result(
    tx_id: str,
    is_fraud: bool,
    fraud_probability: float,
    shap_values: dict,
    llm_explanation: str,
    lime_values: dict = None,
    watermark_id: str = None,
    watermark_meta: dict = None,
    zk_proof: dict = None,
    moving_target: dict = None,
):
    """Save inference results for a transaction including Canary Watermark, ZK Proof & Moving Target metadata."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT OR REPLACE INTO transaction_results
               (tx_id, is_fraud, fraud_probability, shap_json, lime_json, llm_explanation, created_at, watermark_id, watermark_meta, zk_proof_json, moving_target_json)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                tx_id,
                int(is_fraud),
                fraud_probability,
                json.dumps(shap_values or {}),
                json.dumps(lime_values or {}),
                llm_explanation,
                datetime.utcnow().isoformat(),
                watermark_id,
                json.dumps(watermark_meta) if watermark_meta else None,
                json.dumps(zk_proof) if zk_proof else None,
                json.dumps(moving_target) if moving_target else None,
            ),
        )
        await db.commit()


async def save_batch_records(batch_items: list):
    """Persist a completed batch of transactions, features, and inference results atomically."""
    if not batch_items:
        return
    created_at = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        for item in batch_items:
            tx = item["tx"]
            features = item["features"]
            res = item["result"]
            tx_id = tx["id"]

            await db.execute(
                """INSERT OR REPLACE INTO transactions
                   (id, timestamp, amount, merchant, category, card_last4, location, user_id, raw_json, status)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'inference_done')""",
                (
                    tx_id,
                    tx.get("timestamp", created_at),
                    tx.get("amount", 0.0),
                    tx.get("merchant"),
                    tx.get("category"),
                    tx.get("card_last4"),
                    tx.get("location"),
                    tx.get("user_id"),
                    json.dumps(tx),
                ),
            )
            await db.execute(
                "INSERT OR REPLACE INTO transaction_features (tx_id, feature_json) VALUES (?, ?)",
                (tx_id, json.dumps(features)),
            )
            await db.execute(
                """INSERT OR REPLACE INTO transaction_results
                   (tx_id, is_fraud, fraud_probability, shap_json, lime_json, llm_explanation, created_at, watermark_id, watermark_meta, zk_proof_json, moving_target_json)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    tx_id,
                    int(bool(res["is_fraud"])),
                    float(res["fraud_probability"]),
                    json.dumps(res.get("shap_values") or {}),
                    json.dumps(res.get("lime_values") or {}),
                    res.get("llm_explanation") or "",
                    created_at,
                    res.get("watermark_id"),
                    json.dumps(res["watermark_meta"]) if res.get("watermark_meta") else None,
                    json.dumps(res["zk_proof"]) if res.get("zk_proof") else None,
                    json.dumps(res["moving_target"]) if res.get("moving_target") else None,
                ),
            )
        await db.commit()


async def get_transaction_with_result(tx_id: str) -> Optional[dict]:
    """Return a single transaction with its features, results, Canary Watermark, ZK Proof, and Moving Target."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT t.rowid, t.*, 
                   f.feature_json,
                   r.is_fraud, r.fraud_probability, r.shap_json, r.lime_json, r.llm_explanation, r.created_at as result_created_at,
                   r.watermark_id, r.watermark_meta, r.zk_proof_json, r.moving_target_json,
                   af.predicted_fraud as feedback_predicted_fraud, af.actual_fraud as feedback_actual_fraud, af.feedback_label, af.notes as feedback_notes, af.created_at as feedback_created_at
            FROM transactions t
            LEFT JOIN transaction_features f ON t.id = f.tx_id
            LEFT JOIN transaction_results r ON t.id = r.tx_id
            LEFT JOIN analyst_feedback af ON t.id = af.tx_id
            WHERE t.id = ?
        """, (tx_id,))
        row = await cursor.fetchone()
        if not row:
            return None
        return _hydrate_transaction_row(row)


async def save_customer_alert(tx_id: str, message: str, dispatched_at: str = None) -> dict:
    """Save an alert sent to the customer."""
    if not dispatched_at:
        dispatched_at = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            """INSERT INTO customer_alerts (tx_id, message, dispatched_at)
               VALUES (?, ?, ?)""",
            (tx_id, message, dispatched_at),
        )
        alert_id = cursor.lastrowid
        await db.commit()

    tx_with_result = await get_transaction_with_result(tx_id)
    return {
        "id": alert_id,
        "tx_id": tx_id,
        "message": message,
        "dispatchedAt": dispatched_at,
        "tx": tx_with_result or {"id": tx_id},
        "result": tx_with_result.get("result") if tx_with_result else None,
    }


async def get_all_customer_alerts() -> list:
    """Fetch all sent customer alerts ordered by most recent first."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT a.id as alert_id, a.tx_id, a.message, a.dispatched_at,
                   t.amount, t.merchant, t.category, t.card_last4, t.location, t.timestamp,
                   r.is_fraud, r.fraud_probability, r.shap_json, r.lime_json, r.llm_explanation
            FROM customer_alerts a
            LEFT JOIN transactions t ON a.tx_id = t.id
            LEFT JOIN transaction_results r ON a.tx_id = r.tx_id
            ORDER BY a.id DESC
        """)
        rows = await cursor.fetchall()
        alerts = []
        for row in rows:
            d = dict(row)
            res = None
            if d.get("is_fraud") is not None:
                shap_val = json.loads(d["shap_json"]) if d.get("shap_json") else {}
                lime_val = json.loads(d["lime_json"]) if d.get("lime_json") else {}
                res = {
                    "is_fraud": bool(d["is_fraud"]),
                    "fraud_probability": float(d["fraud_probability"]) if d.get("fraud_probability") is not None else 0.0,
                    "shap_values": shap_val,
                    "lime_values": lime_val,
                    "llm_explanation": d.get("llm_explanation") or "",
                }
            tx_obj = {
                "id": d["tx_id"],
                "amount": d.get("amount", 0.0),
                "merchant": d.get("merchant", "Unknown Merchant"),
                "category": d.get("category", "default"),
                "card_last4": d.get("card_last4", "----"),
                "location": d.get("location", ""),
                "timestamp": d.get("timestamp", d["dispatched_at"]),
            }
            alerts.append({
                "id": d["alert_id"],
                "tx_id": d["tx_id"],
                "message": d["message"],
                "dispatchedAt": d["dispatched_at"],
                "tx": tx_obj,
                "result": res,
            })
        return alerts


async def save_analyst_feedback(
    tx_id: str,
    predicted_fraud: bool,
    actual_fraud: bool,
    notes: str = "",
) -> dict:
    """Persist human analyst feedback for a scored transaction."""
    if predicted_fraud and actual_fraud:
        feedback_label = "confirmed_fraud"
    elif predicted_fraud and not actual_fraud:
        feedback_label = "false_positive"
    elif not predicted_fraud and actual_fraud:
        feedback_label = "missed_fraud"
    else:
        feedback_label = "confirmed_safe"

    created_at = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute(
            """INSERT OR REPLACE INTO analyst_feedback
               (tx_id, predicted_fraud, actual_fraud, feedback_label, notes, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (tx_id, int(bool(predicted_fraud)), int(bool(actual_fraud)), feedback_label, notes or "", created_at),
        )
        await db.commit()

    return {
        "tx_id": tx_id,
        "predicted_fraud": bool(predicted_fraud),
        "actual_fraud": bool(actual_fraud),
        "feedback_label": feedback_label,
        "notes": notes or "",
        "created_at": created_at,
    }


async def get_all_feedback_with_features() -> list:
    """Return all analyst feedback records joined with transaction and feature data."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT af.*, t.merchant, t.amount, t.category, t.location, t.raw_json,
                   f.feature_json
            FROM analyst_feedback af
            LEFT JOIN transactions t ON af.tx_id = t.id
            LEFT JOIN transaction_features f ON af.tx_id = f.tx_id
            ORDER BY af.created_at DESC
        """)
        rows = await cursor.fetchall()
        out = []
        for row in rows:
            d = dict(row)
            d["raw_json"] = json.loads(d["raw_json"]) if d.get("raw_json") else {}
            d["feature_json"] = json.loads(d["feature_json"]) if d.get("feature_json") else None
            d["predicted_fraud"] = bool(d["predicted_fraud"])
            d["actual_fraud"] = bool(d["actual_fraud"])
            out.append(d)
        return out


async def save_retraining_run(
    feedback_samples: int,
    total_samples: int,
    accuracy: float,
    precision_score: float,
    recall_score: float,
) -> dict:
    """Log a completed model retraining run."""
    created_at = datetime.utcnow().isoformat()
    async with aiosqlite.connect(DB_PATH) as db:
        cursor = await db.execute(
            """INSERT INTO retraining_runs
               (feedback_samples, total_samples, accuracy, precision_score, recall_score, created_at)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (feedback_samples, total_samples, accuracy, precision_score, recall_score, created_at),
        )
        run_id = cursor.lastrowid
        await db.commit()

    return {
        "id": run_id,
        "feedback_samples": feedback_samples,
        "total_samples": total_samples,
        "accuracy": accuracy,
        "precision_score": precision_score,
        "recall_score": recall_score,
        "created_at": created_at,
    }


async def get_feedback_metrics() -> dict:
    """Compute live model accuracy, false-positive rate, drift indicator, and retraining history."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cur = await db.execute("SELECT * FROM analyst_feedback ORDER BY created_at DESC")
        fb_rows = [dict(r) for r in await cur.fetchall()]

        rcur = await db.execute("SELECT * FROM retraining_runs ORDER BY id DESC LIMIT 5")
        retrain_rows = [dict(r) for r in await rcur.fetchall()]

    tp = fp = tn = fn = 0
    for r in fb_rows:
        pred = bool(r["predicted_fraud"])
        actual = bool(r["actual_fraud"])
        if pred and actual:
            tp += 1
        elif pred and not actual:
            fp += 1
        elif not pred and not actual:
            tn += 1
        else:
            fn += 1

    total = len(fb_rows)
    correct = tp + tn
    accuracy_pct = round((correct / total) * 100.0, 1) if total else 100.0
    precision_pct = round((tp / (tp + fp)) * 100.0, 1) if (tp + fp) else 100.0
    false_positive_rate_pct = round((fp / (fp + tn)) * 100.0, 1) if (fp + tn) else 0.0
    drift_alert = total >= 3 and (accuracy_pct < 80.0 or false_positive_rate_pct > 25.0)

    return {
        "total_reviewed": total,
        "tp": tp,
        "fp": fp,
        "tn": tn,
        "fn": fn,
        "accuracy_pct": accuracy_pct,
        "precision_pct": precision_pct,
        "false_positive_rate_pct": false_positive_rate_pct,
        "drift_alert": drift_alert,
        "recent_feedback": [
            {
                "tx_id": r["tx_id"],
                "predicted_fraud": bool(r["predicted_fraud"]),
                "actual_fraud": bool(r["actual_fraud"]),
                "feedback_label": r["feedback_label"],
                "notes": r.get("notes") or "",
                "created_at": r["created_at"],
            }
            for r in fb_rows[:10]
        ],
        "retraining_runs": retrain_rows,
        "last_retrained": retrain_rows[0] if retrain_rows else None,
    }
