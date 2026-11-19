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


async def get_all_transactions() -> list:
    """Return all transactions joined with their results, sorted most recent first."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT t.rowid, t.*, r.is_fraud, r.fraud_probability, r.shap_json, r.lime_json, r.llm_explanation, r.created_at as result_created_at, r.watermark_id, r.watermark_meta, r.zk_proof_json, r.moving_target_json
            FROM transactions t
            LEFT JOIN transaction_results r ON t.id = r.tx_id
            ORDER BY t.rowid DESC
        """)
        rows = await cursor.fetchall()
        result = []
        for row in rows:
            d = dict(row)
            d["raw_json"] = json.loads(d["raw_json"]) if d.get("raw_json") else {}
            d["shap_json"] = json.loads(d["shap_json"]) if d.get("shap_json") else None
            d["lime_json"] = json.loads(d["lime_json"]) if d.get("lime_json") else None
            wm_meta = json.loads(d["watermark_meta"]) if d.get("watermark_meta") else None
            zk_proof = json.loads(d["zk_proof_json"]) if d.get("zk_proof_json") else None
            moving_target = json.loads(d["moving_target_json"]) if d.get("moving_target_json") else None
            if d.get("is_fraud") is not None:
                d["result"] = {
                    "is_fraud": bool(d["is_fraud"]),
                    "fraud_probability": float(d["fraud_probability"]) if d.get("fraud_probability") is not None else 0.0,
                    "shap_values": d["shap_json"] or {},
                    "lime_values": d["lime_json"] or {},
                    "llm_explanation": d.get("llm_explanation") or "",
                    "watermark_id": d.get("watermark_id"),
                    "watermark_meta": wm_meta,
                    "zk_proof": zk_proof,
                    "moving_target": moving_target,
                }
            else:
                d["result"] = None
            result.append(d)
        return result


async def clear_all_transactions():
    """Clear all transactions and results from the database."""
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("DELETE FROM transactions")
        await db.execute("DELETE FROM transaction_features")
        await db.execute("DELETE FROM transaction_results")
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


async def get_transaction_with_result(tx_id: str) -> Optional[dict]:
    """Return a single transaction with its features, results, Canary Watermark, ZK Proof, and Moving Target."""
    async with aiosqlite.connect(DB_PATH) as db:
        db.row_factory = aiosqlite.Row
        cursor = await db.execute("""
            SELECT t.rowid, t.*, 
                   f.feature_json,
                   r.is_fraud, r.fraud_probability, r.shap_json, r.lime_json, r.llm_explanation, r.created_at as result_created_at,
                   r.watermark_id, r.watermark_meta, r.zk_proof_json, r.moving_target_json
            FROM transactions t
            LEFT JOIN transaction_features f ON t.id = f.tx_id
            LEFT JOIN transaction_results r ON t.id = r.tx_id
            WHERE t.id = ?
        """, (tx_id,))
        row = await cursor.fetchone()
        if not row:
            return None
        d = dict(row)
        d["raw_json"] = json.loads(d["raw_json"]) if d.get("raw_json") else {}
        d["feature_json"] = json.loads(d["feature_json"]) if d.get("feature_json") else None
        d["shap_json"] = json.loads(d["shap_json"]) if d.get("shap_json") else None
        d["lime_json"] = json.loads(d["lime_json"]) if d.get("lime_json") else None
        wm_meta = json.loads(d["watermark_meta"]) if d.get("watermark_meta") else None
        zk_proof = json.loads(d["zk_proof_json"]) if d.get("zk_proof_json") else None
        moving_target = json.loads(d["moving_target_json"]) if d.get("moving_target_json") else None
        if d.get("is_fraud") is not None:
            d["result"] = {
                "is_fraud": bool(d["is_fraud"]),
                "fraud_probability": float(d["fraud_probability"]) if d.get("fraud_probability") is not None else 0.0,
                "shap_values": d["shap_json"] or {},
                "lime_values": d["lime_json"] or {},
                "llm_explanation": d.get("llm_explanation") or "",
                "watermark_id": d.get("watermark_id"),
                "watermark_meta": wm_meta,
                "zk_proof": zk_proof,
                "moving_target": moving_target,
            }
        else:
            d["result"] = None
        return d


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
