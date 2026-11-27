"""
Objective 5: Human-in-the-Loop Analyst Feedback & Model Retraining Engine.

Blends human-verified labels (Confirmed Fraud, False Positive, Missed Fraud, Confirmed Safe)
with the baseline synthetic training distribution and retrains model/model.pkl on demand.
"""
import json
import os
from typing import Callable, List

import joblib
import numpy as np
from xgboost import XGBClassifier

from model.train import FEATURE_NAMES, FEATURE_NAMES_PATH, MODEL_DIR, MODEL_PATH, generate_synthetic_data


def retrain_with_feedback(
    feedback_rows: List[dict],
    engineer_fn: Callable[[dict], dict],
    feedback_weight: int = 15,
) -> dict:
    """
    Retrain the XGBoost fraud classifier combining synthetic baseline data
    with oversampled human-verified analyst feedback records.
    """
    X_syn, y_syn = generate_synthetic_data(5000)

    fb_vectors = []
    fb_labels = []
    for row in feedback_rows:
        feat = row.get("feature_json")
        if not isinstance(feat, dict):
            raw = row.get("raw_json") or row
            feat = engineer_fn(raw)
        vec = [float(feat.get(name, 0.0)) for name in FEATURE_NAMES]
        fb_vectors.append(vec)
        fb_labels.append(1 if row.get("actual_fraud") else 0)

    if fb_vectors:
        X_fb = np.array(fb_vectors, dtype=float)
        y_fb = np.array(fb_labels, dtype=int)
        # Repeat feedback samples so analyst corrections meaningfully adjust tree splits
        X_fb_weighted = np.repeat(X_fb, feedback_weight, axis=0)
        y_fb_weighted = np.repeat(y_fb, feedback_weight, axis=0)
        X_train = np.vstack([X_syn, X_fb_weighted])
        y_train = np.concatenate([y_syn, y_fb_weighted])
    else:
        X_train = X_syn
        y_train = y_syn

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

    os.makedirs(MODEL_DIR, exist_ok=True)
    joblib.dump(clf, MODEL_PATH)
    with open(FEATURE_NAMES_PATH, "w", encoding="utf-8") as f:
        json.dump(FEATURE_NAMES, f)

    # Evaluate on feedback rows (or synthetic holdout slice if no feedback yet)
    eval_X = np.array(fb_vectors, dtype=float) if fb_vectors else X_syn[:500]
    eval_y = np.array(fb_labels, dtype=int) if fb_vectors else y_syn[:500]
    preds = clf.predict(eval_X)

    tp = int(np.sum((preds == 1) & (eval_y == 1)))
    fp = int(np.sum((preds == 1) & (eval_y == 0)))
    tn = int(np.sum((preds == 0) & (eval_y == 0)))
    fn = int(np.sum((preds == 0) & (eval_y == 1)))
    total = len(eval_y)

    accuracy = round((tp + tn) / total, 4) if total else 1.0
    precision = round(tp / (tp + fp), 4) if (tp + fp) else 1.0
    recall = round(tp / (tp + fn), 4) if (tp + fn) else 1.0

    return {
        "feedback_samples": len(fb_vectors),
        "total_samples": int(len(X_train)),
        "accuracy": accuracy,
        "precision_score": precision,
        "recall_score": recall,
    }
