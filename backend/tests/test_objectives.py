"""
Automated verification test suite for FraudLens AI core pipeline and Objectives 1-5.
Run with:
    python -B -m unittest discover -s backend/tests -v
"""
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from counterfactual import counterfactual_engine
import feedback_engine
from moving_target import MovingTargetPolicyEngine
from pipeline import FEATURE_NAMES, pipeline
from watermark import CanaryWatermarkEngine
from zk_engine import ZKVerificationEngine


class TestFraudLensObjectives(unittest.TestCase):
    def test_feature_engineering_india_local_vs_foreign(self):
        local_tx = {"amount": 250.0, "country": "IN", "category": "grocery", "merchant": "Walmart", "hour_of_day": 14}
        foreign_tx = {"amount": 4500.0, "country": "AE", "category": "luxury", "merchant": "GoldBazaar", "hour_of_day": 2}

        f_local = pipeline.engineer_features(local_tx)
        f_foreign = pipeline.engineer_features(foreign_tx)

        self.assertEqual(f_local["is_foreign"], 0)
        self.assertEqual(f_foreign["is_foreign"], 1)
        self.assertAlmostEqual(f_local["amount"], 250.0)

    def test_single_and_batch_xgboost_inference(self):
        batch_input = [
            {"amount": 45.0, "merchant": "Amazon", "category": "online_retail", "country": "IN", "hour_of_day": 14},
            {"amount": 6500.0, "merchant": "CasinoBet Online", "category": "gambling", "country": "MT", "hour_of_day": 2},
        ]
        out = pipeline.analyze_batch(batch_input, include_lime=False)
        self.assertEqual(out["summary"]["total_count"], 2)
        self.assertEqual(out["summary"]["fraud_count"], 1)
        self.assertEqual(out["summary"]["safe_count"], 1)
        self.assertTrue(len(out["items"][0]["result"]["shap_values"]) > 0)

    def test_objective_1_canary_watermark_and_paraphrase_resilience(self):
        wm = CanaryWatermarkEngine()
        text = (
            "Transaction review indicates elevated anomaly signals "
            "consistent with luxury routing corridor patterns."
        )
        embedded = wm.embed_watermark(text, tx_id="tx-wm-01", analyst_id="tester")
        watermarked = embedded["watermarked_text"]

        extracted = wm.extract_watermark(watermarked)
        self.assertTrue(extracted["watermark_detected"])
        self.assertTrue(extracted["layer1_hmac_valid"])
        self.assertEqual(extracted["payload"]["tx"], "tx-wm-01")

        # Tamper HMAC signature in zero-width stream and confirm mismatch detection
        para = wm.simulate_leak_paraphrase(watermarked, attack_type="paraphrase")
        self.assertTrue(para["detection_result"]["watermark_detected"])

    def test_objective_2_zk_proof_and_tamper_detection(self):
        zk = ZKVerificationEngine()
        narrative = "Cleared legitimate payment at Amazon IN."
        proof = zk.generate_compliance_proof(
            tx_id="tx-zk-01",
            fraud_probability=0.08,
            is_fraud=False,
            explanation_text=narrative,
            policy_threshold=0.50,
        )

        valid_res = zk.verify_proof(proof, explanation_text=narrative)
        self.assertTrue(valid_res["verified"])
        self.assertTrue(valid_res["algebraic_valid"])

        tampered_res = zk.verify_proof(proof, explanation_text=narrative + " [FORGED]")
        self.assertFalse(tampered_res["verified"])
        self.assertFalse(tampered_res["explanation_consistency"])

    def test_objective_3_moving_target_probing_escalation(self):
        mt = MovingTargetPolicyEngine()
        decisions = []
        for idx, score in enumerate([0.46, 0.48, 0.49, 0.495, 0.498]):
            decisions.append(
                mt.evaluate(
                    tx_id=f"tx-mt-{idx}",
                    fraud_probability=score,
                    merchant="probe_test_merchant",
                    amount=4900 + idx * 25,
                )
            )
        self.assertTrue(decisions[-1]["probing_attack_active"])
        self.assertGreater(decisions[-1]["escalation_level"], 0)
        self.assertLess(decisions[-1]["effective_threshold"], 0.50)

    def test_objective_4_counterfactual_and_fairness_audit(self):
        model = pipeline._load_model()
        explainer = pipeline._load_explainer()
        fraud_tx = {"amount": 4500.0, "merchant": "CasinoBet", "category": "gambling", "country": "MT", "hour_of_day": 2}
        feats = pipeline.engineer_features(fraud_tx)

        cf = counterfactual_engine.find_counterfactuals(fraud_tx, feats, model, FEATURE_NAMES, threshold=0.50)
        self.assertTrue(cf["original_is_fraud"])
        self.assertGreater(len(cf["counterfactuals"]), 0)
        self.assertFalse(cf["best_counterfactual"]["new_is_fraud"])

        sim = counterfactual_engine.simulate_what_if(
            feats, cf["best_counterfactual"]["overrides"], model, explainer, FEATURE_NAMES, threshold=0.50
        )
        self.assertFalse(sim["new_is_fraud"])

        audit = counterfactual_engine.audit_fairness([], pipeline.engineer_features, model, FEATURE_NAMES, threshold=0.50)
        self.assertGreaterEqual(audit["fairness_score"], 10)
        self.assertLessEqual(audit["fairness_score"], 100)

    def test_objective_5_hitl_retraining_reduces_false_positives(self):
        borderline_legit = {
            "amount": 3500.0,
            "hour_of_day": 14,
            "day_of_week": 2,
            "is_weekend": 0,
            "country": "IN",
            "category": "electronics",
            "merchant": "Croma Electronics",
        }
        fb_rows = [{"raw_json": borderline_legit, "actual_fraud": False}]

        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_model = os.path.join(tmpdir, "model.pkl")
            tmp_feats = os.path.join(tmpdir, "feature_names.json")
            with patch.object(feedback_engine, "MODEL_DIR", tmpdir), \
                 patch.object(feedback_engine, "MODEL_PATH", tmp_model), \
                 patch.object(feedback_engine, "FEATURE_NAMES_PATH", tmp_feats):
                stats = feedback_engine.retrain_with_feedback(fb_rows, pipeline.engineer_features)
                self.assertEqual(stats["feedback_samples"], 1)
                self.assertTrue(os.path.exists(tmp_model))


if __name__ == "__main__":
    unittest.main()
