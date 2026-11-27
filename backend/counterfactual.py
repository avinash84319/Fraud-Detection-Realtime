"""
Objective 4: Counterfactual "What-If" Recourse & Fairness Auditing Engine.

Provides:
1. Minimal Counterfactual Recourse: finds the smallest actionable feature edits
   that flip an XGBoost fraud decision (FRAUD -> SAFE, or SAFE -> FRAUD tipping point).
2. Interactive What-If Simulation: evaluates user-modified transaction parameters
   in real time with updated probability, verdict, and SHAP contributions.
3. Fairness & False-Positive Auditing: measures parity across Domestic vs. Foreign,
   Daytime vs. Nocturnal hours, and Amount tiers, including controlled flip tests.
"""
import math
from typing import Dict, List, Tuple

import numpy as np

from model.train import generate_synthetic_data

# Keep aligned with pipeline.py
CATEGORY_MAP = {
    "grocery": 0,
    "pharmacy": 1,
    "food_delivery": 2,
    "subscription": 3,
    "digital_goods": 4,
    "online_retail": 5,
    "clothing": 6,
    "electronics": 7,
    "travel": 8,
    "gas_station": 9,
    "luxury": 10,
    "financial_services": 11,
    "gambling": 12,
}

CATEGORY_LABELS = {v: k.replace("_", " ").title() for k, v in CATEGORY_MAP.items()}


class CounterfactualFairnessEngine:
    def _predict_batch(self, model, feature_dicts: List[dict], feature_names: List[str]) -> np.ndarray:
        """Vectorized probability prediction for a list of feature dicts."""
        matrix = np.array([[float(fd[name]) for name in feature_names] for fd in feature_dicts], dtype=float)
        return model.predict_proba(matrix)[:, 1]

    def _compute_shap(self, explainer, feature_dict: dict, feature_names: List[str]) -> Dict[str, float]:
        """Compute top-5 SHAP contributions for a single feature dictionary."""
        vec = np.array([[float(feature_dict[name]) for name in feature_names]], dtype=float)
        shap_values = explainer.shap_values(vec)
        if isinstance(shap_values, list):
            sv = shap_values[1][0] if len(shap_values) > 1 else shap_values[0][0]
        elif isinstance(shap_values, np.ndarray):
            if shap_values.ndim == 3:
                sv = shap_values[0, :, 1] if shap_values.shape[2] > 1 else shap_values[0, :, 0]
            else:
                sv = shap_values[0]
        else:
            sv = np.array(shap_values)[0]

        named = {feature_names[i]: round(float(sv[i]), 4) for i in range(len(feature_names))}
        return dict(sorted(named.items(), key=lambda x: abs(x[1]), reverse=True)[:5])

    def _apply_overrides(self, base_features: dict, overrides: dict) -> Tuple[dict, List[dict]]:
        """Apply human-level overrides onto base features and describe what changed."""
        updated = dict(base_features)
        changes = []

        if "amount" in overrides and overrides["amount"] is not None:
            new_amt = max(1.0, float(overrides["amount"]))
            old_amt = float(base_features["amount"])
            if abs(new_amt - old_amt) >= 1.0:
                updated["amount"] = new_amt
                updated["amount_log"] = math.log1p(new_amt)
                changes.append({
                    "field": "amount",
                    "label": "Amount",
                    "from": f"₹{old_amt:,.0f}",
                    "to": f"₹{new_amt:,.0f}",
                })

        if "hour_of_day" in overrides and overrides["hour_of_day"] is not None:
            new_hr = max(0, min(23, int(overrides["hour_of_day"])))
            old_hr = int(base_features["hour_of_day"])
            if new_hr != old_hr:
                updated["hour_of_day"] = new_hr
                changes.append({
                    "field": "hour_of_day",
                    "label": "Time of Day",
                    "from": f"{old_hr:02d}:00",
                    "to": f"{new_hr:02d}:00",
                })

        if "is_foreign" in overrides and overrides["is_foreign"] is not None:
            new_for = 1 if int(overrides["is_foreign"]) else 0
            old_for = int(base_features["is_foreign"])
            if new_for != old_for:
                updated["is_foreign"] = new_for
                changes.append({
                    "field": "is_foreign",
                    "label": "Location",
                    "from": "Foreign Terminal" if old_for else "Local (IN)",
                    "to": "Foreign Terminal" if new_for else "Local (IN)",
                })

        if "category" in overrides and overrides["category"] is not None:
            cat_str = str(overrides["category"]).strip().lower()
            new_cat = CATEGORY_MAP.get(cat_str, int(base_features["category_encoded"]))
            old_cat = int(base_features["category_encoded"])
            if new_cat != old_cat:
                updated["category_encoded"] = new_cat
                changes.append({
                    "field": "category",
                    "label": "Category",
                    "from": CATEGORY_LABELS.get(old_cat, f"Cat {old_cat}"),
                    "to": CATEGORY_LABELS.get(new_cat, cat_str.title()),
                })
        elif "category_encoded" in overrides and overrides["category_encoded"] is not None:
            new_cat = int(overrides["category_encoded"])
            old_cat = int(base_features["category_encoded"])
            if new_cat != old_cat:
                updated["category_encoded"] = new_cat
                changes.append({
                    "field": "category",
                    "label": "Category",
                    "from": CATEGORY_LABELS.get(old_cat, f"Cat {old_cat}"),
                    "to": CATEGORY_LABELS.get(new_cat, f"Cat {new_cat}"),
                })

        if "merchant_risk_score" in overrides and overrides["merchant_risk_score"] is not None:
            new_mr = max(0.0, min(1.0, float(overrides["merchant_risk_score"])))
            old_mr = float(base_features["merchant_risk_score"])
            if abs(new_mr - old_mr) >= 0.05:
                updated["merchant_risk_score"] = new_mr
                changes.append({
                    "field": "merchant_risk_score",
                    "label": "Merchant Trust",
                    "from": f"{old_mr:.2f}",
                    "to": f"{new_mr:.2f}",
                })

        return updated, changes

    def _normalized_distance(self, base_features: dict, cand_features: dict, num_changes: int) -> float:
        """Rank counterfactuals by fewest edits first, then smallest numeric shift."""
        amt_base = max(float(base_features["amount"]), 1.0)
        amt_diff = abs(float(cand_features["amount"]) - amt_base) / max(amt_base, 500.0)
        hr_diff = abs(int(cand_features["hour_of_day"]) - int(base_features["hour_of_day"])) / 24.0
        for_diff = abs(int(cand_features["is_foreign"]) - int(base_features["is_foreign"]))
        mr_diff = abs(float(cand_features["merchant_risk_score"]) - float(base_features["merchant_risk_score"]))
        cat_diff = 0.5 if int(cand_features["category_encoded"]) != int(base_features["category_encoded"]) else 0.0
        return num_changes * 10.0 + amt_diff + hr_diff + for_diff + mr_diff + cat_diff

    def find_counterfactuals(
        self,
        tx: dict,
        base_features: dict,
        model,
        feature_names: List[str],
        threshold: float = 0.50,
    ) -> dict:
        """
        Compute the minimal feature changes that flip the model verdict.
        If FRAUD -> searches for fixes that make it SAFE (< threshold).
        If SAFE  -> searches for tipping points that would trigger FRAUD (>= threshold).
        """
        orig_prob = float(self._predict_batch(model, [base_features], feature_names)[0])
        orig_is_fraud = orig_prob >= threshold
        target_is_fraud = not orig_is_fraud

        amt = float(base_features["amount"])
        is_foreign = int(base_features["is_foreign"])
        hour = int(base_features["hour_of_day"])
        merchant_risk = float(base_features["merchant_risk_score"])
        cat_enc = int(base_features["category_encoded"])

        single_edits: List[dict] = []
        single_edits.append({"is_foreign": 0 if is_foreign else 1})

        if orig_is_fraud:
            for h in [14, 11, 18]:
                if h != hour:
                    single_edits.append({"hour_of_day": h})
        else:
            for h in [2, 3, 23]:
                if h != hour:
                    single_edits.append({"hour_of_day": h})

        if orig_is_fraud:
            for cand_amt in sorted({round(amt * 0.5, 2), round(amt * 0.25, 2), 450.0, 150.0, 50.0}, reverse=True):
                if 1.0 <= cand_amt < amt * 0.95:
                    single_edits.append({"amount": cand_amt})
        else:
            for cand_amt in sorted({round(amt * 5.0, 2), 1500.0, 3500.0, 7500.0}):
                if cand_amt > amt * 1.1:
                    single_edits.append({"amount": cand_amt})

        if orig_is_fraud and merchant_risk > 0.2:
            single_edits.append({"merchant_risk_score": 0.10})
        elif not orig_is_fraud and merchant_risk < 0.5:
            single_edits.append({"merchant_risk_score": 0.75})

        if orig_is_fraud and cat_enc != 5:
            single_edits.append({"category_encoded": 5})
        elif not orig_is_fraud and cat_enc != 12:
            single_edits.append({"category_encoded": 12})

        candidate_specs: List[dict] = list(single_edits)
        for i in range(len(single_edits)):
            for j in range(i + 1, len(single_edits)):
                if set(single_edits[i].keys()).isdisjoint(single_edits[j].keys()):
                    merged = {**single_edits[i], **single_edits[j]}
                    candidate_specs.append(merged)

        if orig_is_fraud:
            candidate_specs.append({
                "is_foreign": 0,
                "hour_of_day": 14,
                "amount": min(amt, 250.0),
            })
            candidate_specs.append({
                "is_foreign": 0,
                "hour_of_day": 14,
                "amount": min(amt, 150.0),
                "merchant_risk_score": 0.10,
            })
        else:
            candidate_specs.append({
                "is_foreign": 1,
                "hour_of_day": 2,
                "amount": max(amt, 4500.0),
                "merchant_risk_score": 0.80,
            })

        candidates = []
        seen_vectors = set()
        for spec in candidate_specs:
            updated_feat, changes = self._apply_overrides(base_features, spec)
            if not changes:
                continue
            vec_key = tuple(round(float(updated_feat[k]), 4) for k in feature_names)
            if vec_key in seen_vectors:
                continue
            seen_vectors.add(vec_key)
            candidates.append((updated_feat, changes))

        if not candidates:
            return {
                "original_probability": orig_prob,
                "original_is_fraud": orig_is_fraud,
                "threshold": threshold,
                "direction": "fraud_to_safe" if orig_is_fraud else "safe_to_fraud",
                "counterfactuals": [],
                "best_counterfactual": None,
            }

        probs = self._predict_batch(model, [c[0] for c in candidates], feature_names)

        valid_flips = []
        closest_shifts = []
        for (feat_dict, changes), prob in zip(candidates, probs):
            prob_f = float(prob)
            is_fraud_new = prob_f >= threshold
            dist = self._normalized_distance(base_features, feat_dict, len(changes))
            summary_parts = [f"{c['label']}: {c['from']} -> {c['to']}" for c in changes]
            entry = {
                "changes": changes,
                "num_changes": len(changes),
                "summary": " + ".join(summary_parts),
                "new_probability": round(prob_f, 4),
                "new_is_fraud": is_fraud_new,
                "probability_delta": round(prob_f - orig_prob, 4),
                "distance": round(dist, 4),
                "overrides": {
                    "amount": round(float(feat_dict["amount"]), 2),
                    "hour_of_day": int(feat_dict["hour_of_day"]),
                    "is_foreign": int(feat_dict["is_foreign"]),
                    "category": next(
                        (k for k, v in CATEGORY_MAP.items() if v == int(feat_dict["category_encoded"])),
                        "online_retail",
                    ),
                    "merchant_risk_score": round(float(feat_dict["merchant_risk_score"]), 2),
                },
            }
            if is_fraud_new == target_is_fraud:
                valid_flips.append(entry)
            else:
                closest_shifts.append(entry)

        valid_flips.sort(key=lambda x: (x["num_changes"], x["distance"], abs(x["new_probability"] - orig_prob)))
        top_counterfactuals = []
        seen_field_sets = set()
        for item in valid_flips:
            fset = tuple(sorted(c["field"] for c in item["changes"]))
            if fset in seen_field_sets and len(valid_flips) > 3:
                continue
            seen_field_sets.add(fset)
            top_counterfactuals.append(item)
            if len(top_counterfactuals) >= 3:
                break

        if not top_counterfactuals and closest_shifts:
            closest_shifts.sort(
                key=lambda x: x["new_probability"] if orig_is_fraud else -x["new_probability"]
            )
            top_counterfactuals = closest_shifts[:2]

        return {
            "original_probability": round(orig_prob, 4),
            "original_is_fraud": orig_is_fraud,
            "threshold": round(threshold, 4),
            "direction": "fraud_to_safe" if orig_is_fraud else "safe_to_fraud",
            "counterfactuals": top_counterfactuals,
            "best_counterfactual": top_counterfactuals[0] if top_counterfactuals else None,
        }

    def simulate_what_if(
        self,
        base_features: dict,
        overrides: dict,
        model,
        explainer,
        feature_names: List[str],
        threshold: float = 0.50,
    ) -> dict:
        """Evaluate user-supplied overrides against XGBoost and compute updated SHAP."""
        orig_prob = float(self._predict_batch(model, [base_features], feature_names)[0])
        updated_feat, changes = self._apply_overrides(base_features, overrides)
        new_prob = float(self._predict_batch(model, [updated_feat], feature_names)[0])
        shap_values = self._compute_shap(explainer, updated_feat, feature_names)

        return {
            "original_probability": round(orig_prob, 4),
            "original_is_fraud": orig_prob >= threshold,
            "new_probability": round(new_prob, 4),
            "new_is_fraud": new_prob >= threshold,
            "probability_delta": round(new_prob - orig_prob, 4),
            "threshold": round(threshold, 4),
            "changes": changes,
            "features": updated_feat,
            "shap_values": shap_values,
        }

    def audit_fairness(
        self,
        db_transactions: List[dict],
        engineer_fn,
        model,
        feature_names: List[str],
        threshold: float = 0.50,
    ) -> dict:
        """
        Audit model & transaction fairness across Location (Domestic vs Foreign),
        Time of Day (Daytime vs Nocturnal), and Amount Tiers, plus controlled flip tests.
        """
        live_records = []
        for item in db_transactions:
            res = item.get("result")
            if not res:
                continue
            feats = engineer_fn(item)
            live_records.append({
                "features": feats,
                "is_fraud": bool(res.get("is_fraud")),
                "prob": float(res.get("fraud_probability") or 0.0),
            })

        def summarize_groups(records: List[dict], label_fn) -> List[dict]:
            buckets: Dict[str, dict] = {}
            for rec in records:
                key, label = label_fn(rec["features"])
                b = buckets.setdefault(key, {"key": key, "label": label, "count": 0, "fraud_count": 0, "prob_sum": 0.0})
                b["count"] += 1
                b["prob_sum"] += rec["prob"]
                if rec["is_fraud"]:
                    b["fraud_count"] += 1
            out = []
            for b in buckets.values():
                c = b["count"]
                out.append({
                    "key": b["key"],
                    "label": b["label"],
                    "count": c,
                    "fraud_count": b["fraud_count"],
                    "flag_rate_pct": round((b["fraud_count"] / c) * 100.0, 1) if c else 0.0,
                    "avg_risk_pct": round((b["prob_sum"] / c) * 100.0, 1) if c else 0.0,
                })
            return out

        def geo_label(f):
            return ("foreign", "Foreign Terminal") if int(f["is_foreign"]) == 1 else ("domestic", "Local (IN)")

        def time_label(f):
            hr = int(f["hour_of_day"])
            if 8 <= hr <= 21:
                return ("daytime", "Daytime (08:00-21:59)")
            return ("offpeak", "Late Night / Early (22:00-07:59)")

        def amount_label(f):
            amt = float(f["amount"])
            if amt < 500:
                return ("small", "Small (< ₹500)")
            if amt < 2500:
                return ("medium", "Medium (₹500 - ₹2,500)")
            return ("large", "High (> ₹2,500)")

        live_geo = summarize_groups(live_records, geo_label)
        live_time = summarize_groups(live_records, time_label)
        live_amount = summarize_groups(live_records, amount_label)

        X_syn, _ = generate_synthetic_data(300)
        syn_dicts = [{feature_names[i]: float(row[i]) for i in range(len(feature_names))} for row in X_syn]

        dom_dicts = [{**d, "is_foreign": 0.0} for d in syn_dicts]
        for_dicts = [{**d, "is_foreign": 1.0} for d in syn_dicts]
        dom_probs = self._predict_batch(model, dom_dicts, feature_names)
        for_probs = self._predict_batch(model, for_dicts, feature_names)
        geo_flip_count = int(np.sum((dom_probs < threshold) & (for_probs >= threshold)))
        geo_flip_pct = round((geo_flip_count / len(syn_dicts)) * 100.0, 1)
        dom_rate = round(float(np.mean(dom_probs >= threshold) * 100.0), 1)
        for_rate = round(float(np.mean(for_probs >= threshold) * 100.0), 1)

        day_dicts = [{**d, "hour_of_day": 14.0} for d in syn_dicts]
        night_dicts = [{**d, "hour_of_day": 2.0} for d in syn_dicts]
        day_probs = self._predict_batch(model, day_dicts, feature_names)
        night_probs = self._predict_batch(model, night_dicts, feature_names)
        time_flip_count = int(np.sum((day_probs < threshold) & (night_probs >= threshold)))
        time_flip_pct = round((time_flip_count / len(syn_dicts)) * 100.0, 1)
        day_rate = round(float(np.mean(day_probs >= threshold) * 100.0), 1)
        night_rate = round(float(np.mean(night_probs >= threshold) * 100.0), 1)

        penalty = (geo_flip_pct * 0.65) + (time_flip_pct * 0.45)
        fairness_score = max(10, min(100, round(100.0 - penalty)))

        findings = []
        if geo_flip_pct >= 15.0:
            findings.append({
                "severity": "warning",
                "title": "Traveler / Foreign Location Sensitivity",
                "detail": f"{geo_flip_pct}% of otherwise-identical transactions flip from SAFE to FRAUD purely when switched to a Foreign terminal.",
            })
        else:
            findings.append({
                "severity": "ok",
                "title": "Balanced Location Sensitivity",
                "detail": f"Only {geo_flip_pct}% of transactions flip solely due to Foreign location without other risk signals.",
            })

        if time_flip_pct >= 15.0:
            findings.append({
                "severity": "warning",
                "title": "Late-Night Window Sensitivity",
                "detail": f"{time_flip_pct}% of identical transactions flip to FRAUD purely when moved from 14:00 to 02:00.",
            })
        else:
            findings.append({
                "severity": "ok",
                "title": "Balanced Time-of-Day Sensitivity",
                "detail": f"Time shift (14:00 -> 02:00) alone flips {time_flip_pct}% of benchmark transactions.",
            })

        return {
            "fairness_score": fairness_score,
            "threshold": threshold,
            "live_scored_count": len(live_records),
            "live_audit": {
                "location": live_geo,
                "time_of_day": live_time,
                "amount_tier": live_amount,
            },
            "controlled_parity": {
                "sample_size": len(syn_dicts),
                "location": {
                    "domestic_flag_rate_pct": dom_rate,
                    "foreign_flag_rate_pct": for_rate,
                    "solo_flip_rate_pct": geo_flip_pct,
                    "solo_flip_count": geo_flip_count,
                },
                "time_of_day": {
                    "daytime_flag_rate_pct": day_rate,
                    "nocturnal_flag_rate_pct": night_rate,
                    "solo_flip_rate_pct": time_flip_pct,
                    "solo_flip_count": time_flip_count,
                },
            },
            "findings": findings,
        }


counterfactual_engine = CounterfactualFairnessEngine()
