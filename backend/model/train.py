"""
Train an XGBoost XGBClassifier on synthetic fraud data (or a real CSV dataset via --csv)
and save to model/model.pkl along with holdout evaluation metrics in model/metrics.json.
Run directly: python model/train.py [--csv path/to/dataset.csv]
"""
import argparse
import csv
import json
import math
import os
import sys

import joblib
import numpy as np
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from xgboost import XGBClassifier

# Ensure we can import from the backend root when run directly
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

MODEL_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(MODEL_DIR, "model.pkl")
FEATURE_NAMES_PATH = os.path.join(MODEL_DIR, "feature_names.json")
METRICS_PATH = os.path.join(MODEL_DIR, "metrics.json")

FEATURE_NAMES = [
    "amount",
    "hour_of_day",
    "day_of_week",
    "is_weekend",
    "is_foreign",
    "category_encoded",
    "merchant_risk_score",
    "amount_log",
]


def generate_synthetic_data(n: int = 5000):
    rng = np.random.default_rng(42)

    # Normal transactions (80%)
    n_normal = int(n * 0.80)
    n_fraud = n - n_normal

    normal = {
        "amount": rng.exponential(scale=80, size=n_normal).clip(1, 800),
        "hour_of_day": rng.integers(7, 22, size=n_normal),
        "day_of_week": rng.integers(0, 7, size=n_normal),
        "is_weekend": rng.integers(0, 2, size=n_normal),
        "is_foreign": rng.choice([0, 1], size=n_normal, p=[0.95, 0.05]),
        "category_encoded": rng.integers(0, 10, size=n_normal),
        "merchant_risk_score": rng.uniform(0.0, 0.3, size=n_normal),
    }

    # Fraudulent transactions (20%) — higher amounts, odd hours, foreign, high-risk categories
    fraud = {
        "amount": rng.exponential(scale=2000, size=n_fraud).clip(200, 15000),
        "hour_of_day": rng.choice(
            list(range(0, 6)) + list(range(22, 24)), size=n_fraud
        ),
        "day_of_week": rng.integers(0, 7, size=n_fraud),
        "is_weekend": rng.integers(0, 2, size=n_fraud),
        "is_foreign": rng.choice([0, 1], size=n_fraud, p=[0.3, 0.7]),
        "category_encoded": rng.integers(5, 10, size=n_fraud),
        "merchant_risk_score": rng.uniform(0.5, 1.0, size=n_fraud),
    }

    def to_X(d):
        rows = []
        for i in range(len(d["amount"])):
            amt = d["amount"][i]
            rows.append([
                amt,
                d["hour_of_day"][i],
                d["day_of_week"][i],
                d["is_weekend"][i],
                d["is_foreign"][i],
                d["category_encoded"][i],
                d["merchant_risk_score"][i],
                float(np.log1p(amt)),
            ])
        return rows

    X_normal = to_X(normal)
    X_fraud = to_X(fraud)

    X = np.array(X_normal + X_fraud, dtype=float)
    y = np.array([0] * n_normal + [1] * n_fraud, dtype=int)

    idx = rng.permutation(len(y))
    return X[idx], y[idx]


def load_csv_dataset(csv_path: str):
    """Load an external labeled fraud CSV (supports standard or ULB-style Time/Amount/Class)."""
    from pipeline import CATEGORY_MAP, MERCHANT_RISK

    rows_X, rows_y = [], []
    with open(csv_path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            amt = float(row.get("amount") or row.get("Amount") or 0.0)
            if "hour_of_day" in row and row["hour_of_day"] != "":
                hour = int(float(row["hour_of_day"])) % 24
            elif "Time" in row and row["Time"] != "":
                hour = int((float(row["Time"]) / 3600.0) % 24)
            else:
                hour = 12
            dow = int(float(row.get("day_of_week") or 0)) % 7
            is_wknd = int(float(row.get("is_weekend") or (1 if dow in (5, 6) else 0)))
            if "is_foreign" in row and row["is_foreign"] != "":
                is_for = int(float(row["is_foreign"]))
            else:
                country = str(row.get("country") or row.get("location") or "IN").upper()
                is_for = 0 if country == "IN" else 1
            cat = str(row.get("category") or "online_retail").lower()
            cat_enc = int(float(row["category_encoded"])) if row.get("category_encoded") else CATEGORY_MAP.get(cat, 5)
            merch = str(row.get("merchant") or "").lower()
            mr = float(row["merchant_risk_score"]) if row.get("merchant_risk_score") else MERCHANT_RISK.get(merch, MERCHANT_RISK["default"])
            label_raw = row.get("is_fraud") if row.get("is_fraud") not in (None, "") else row.get("Class", 0)
            label = 1 if int(float(label_raw)) else 0

            rows_X.append([amt, hour, dow, is_wknd, is_for, cat_enc, mr, math.log1p(max(amt, 0.0))])
            rows_y.append(label)

    return np.array(rows_X, dtype=float), np.array(rows_y, dtype=int)


def evaluate_holdout(X: np.ndarray, y: np.ndarray) -> dict:
    """Compute stratified 80/20 holdout evaluation metrics for XGBClassifier."""
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    n_pos = int((y_train == 1).sum())
    n_neg = int((y_train == 0).sum())
    scale_pos_weight = float(n_neg / max(n_pos, 1))

    clf = XGBClassifier(
        n_estimators=100,
        max_depth=5,
        learning_rate=0.1,
        scale_pos_weight=scale_pos_weight,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    )
    clf.fit(X_train, y_train)
    probs = clf.predict_proba(X_test)[:, 1]
    preds = (probs >= 0.5).astype(int)
    tn, fp, fn, tp = confusion_matrix(y_test, preds).ravel()

    return {
        "test_samples": int(len(y_test)),
        "accuracy_pct": round(float(accuracy_score(y_test, preds) * 100.0), 2),
        "precision_pct": round(float(precision_score(y_test, preds, zero_division=0) * 100.0), 2),
        "recall_pct": round(float(recall_score(y_test, preds, zero_division=0) * 100.0), 2),
        "f1_pct": round(float(f1_score(y_test, preds, zero_division=0) * 100.0), 2),
        "roc_auc": round(float(roc_auc_score(y_test, probs)), 4),
        "pr_auc": round(float(average_precision_score(y_test, probs)), 4),
        "confusion_matrix": {"tp": int(tp), "fp": int(fp), "tn": int(tn), "fn": int(fn)},
    }


def train(csv_path: str = None):
    if csv_path:
        print(f"Loading CSV dataset from {csv_path}…")
        X, y = load_csv_dataset(csv_path)
        source = os.path.basename(csv_path)
    else:
        print("Generating synthetic data…")
        X, y = generate_synthetic_data(5000)
        source = "synthetic_5000"

    holdout_metrics = evaluate_holdout(X, y)
    print(f"Holdout metrics ({source}): {holdout_metrics}")

    n_pos = int((y == 1).sum())
    n_neg = int((y == 0).sum())
    scale_pos_weight = float(n_neg / max(n_pos, 1))

    print(f"Training final XGBClassifier on {len(X)} samples (fraud rate: {y.mean():.1%})…")
    clf = XGBClassifier(
        n_estimators=100,
        max_depth=5,
        learning_rate=0.1,
        scale_pos_weight=scale_pos_weight,
        eval_metric="logloss",
        random_state=42,
        n_jobs=-1,
    )
    clf.fit(X, y)

    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump(clf, MODEL_PATH)
    print(f"Model saved to {MODEL_PATH}")

    with open(FEATURE_NAMES_PATH, "w", encoding="utf-8") as f:
        json.dump(FEATURE_NAMES, f)

    metrics_payload = {
        "dataset": source,
        "total_samples": int(len(X)),
        "fraud_rate_pct": round(float(y.mean() * 100.0), 2),
        **holdout_metrics,
    }
    with open(METRICS_PATH, "w", encoding="utf-8") as f:
        json.dump(metrics_payload, f, indent=2)
    print(f"Metrics saved to {METRICS_PATH}")
    return metrics_payload


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", type=str, default=None, help="Optional labeled fraud CSV file")
    args = parser.parse_args()
    train(args.csv)
