"""
Moving-Target Decision Boundaries & Probing-Aware Threshold Policy Engine.

Protects machine learning fraud classifiers against Adversarial Decision-Boundary Probing.
Implements:
1. Controlled Stochastic & Deterministic Micro-Jitter:
   tau(t) = tau_0 + delta_jitter, where delta_jitter in [-0.03, +0.03].
   Renders the boundary unpredictable to probing bots while preserving fairness for genuine users.
2. Boundary-Band Sliding-Window Probing Detection:
   Monitors attempts falling within the sensitive decision margin |p - tau_0| <= 0.08.
   Detects velocity bursts and monotonic trial amounts aimed at reverse-engineering the model.
3. Multi-Tenant Isolated Defensive Escalation:
   Tightens threshold dynamically per offending merchant / user / cardholder when probing is detected:
   tau_effective <- max(0.25, tau_0 - 0.20) with honeypot alerting.
4. Exponential Decay & Cooldown Recovery:
   Smoothly restores the baseline boundary once probing traffic subsides.
"""
import hashlib
import json
import logging
import math
import secrets
import time
from typing import Dict, Any, List, Optional, Tuple

logger = logging.getLogger(__name__)


class MovingTargetPolicyEngine:
    def __init__(
        self,
        baseline_threshold: float = 0.50,
        jitter_epsilon: float = 0.03,
        boundary_band: float = 0.08,
        probing_window_sec: float = 60.0,
        probing_threshold_count: int = 3,
        cooldown_sec: float = 45.0,
        tau_min: float = 0.25,
        tau_max: float = 0.75,
    ):
        self.baseline_threshold = baseline_threshold
        self.jitter_epsilon = jitter_epsilon
        self.boundary_band = boundary_band
        self.probing_window_sec = probing_window_sec
        self.probing_threshold_count = probing_threshold_count
        self.cooldown_sec = cooldown_sec
        self.tau_min = tau_min
        self.tau_max = tau_max

        # Multi-tenant state: tenant_id -> state dict
        self.tenant_states: Dict[str, dict] = {}
        # Global rolling event telemetry log
        self.telemetry_history: List[dict] = []

    def _get_or_create_tenant(self, tenant_id: str) -> dict:
        if tenant_id not in self.tenant_states:
            self.tenant_states[tenant_id] = {
                "tenant_id": tenant_id,
                "history": [],
                "is_escalated": False,
                "escalation_level": 0,
                "last_escalation_time": 0.0,
                "probing_count": 0,
                "total_transactions": 0,
            }
        return self.tenant_states[tenant_id]

    def _calculate_jitter(self, tx_id: str, tenant_id: str) -> float:
        """
        Compute bounded deterministic pseudorandom jitter in [-jitter_epsilon, +jitter_epsilon].
        Uses cryptographic hash of tx_id + tenant_id so it is unpredictable to adversaries.
        """
        seed = f"{tx_id}:{tenant_id}:moving-target-2026".encode("utf-8")
        digest = hashlib.sha256(seed).hexdigest()
        val_int = int(digest[:8], 16)
        # Normalize to [-1.0, 1.0]
        norm = (val_int / 0xFFFFFFFF) * 2.0 - 1.0
        return round(norm * self.jitter_epsilon, 4)

    def evaluate(
        self,
        tx_id: str,
        fraud_probability: float,
        merchant: str = "unknown",
        user_id: str = "unknown",
        amount: float = 0.0,
    ) -> Dict[str, Any]:
        """
        Evaluate a transaction risk probability against the moving-target adaptive decision boundary.
        Returns full decision & telemetry dictionary.
        """
        now = time.time()
        tenant_id = merchant.lower().strip() if merchant else (user_id or "default")
        tenant = self._get_or_create_tenant(tenant_id)
        tenant["total_transactions"] += 1

        # 1. Clean history outside sliding window
        window_cutoff = now - self.probing_window_sec
        tenant["history"] = [
            h for h in tenant["history"] if h["timestamp"] >= window_cutoff
        ]

        # 2. Check if current transaction lands in the sensitive Boundary Band
        distance_to_baseline = abs(fraud_probability - self.baseline_threshold)
        is_in_boundary_band = distance_to_baseline <= self.boundary_band

        # Record this attempt in tenant history
        attempt = {
            "tx_id": tx_id,
            "timestamp": now,
            "probability": fraud_probability,
            "amount": amount,
            "is_in_boundary_band": is_in_boundary_band,
        }
        tenant["history"].append(attempt)

        # 3. Detect Probing Patterns
        # Count recent boundary-band attempts
        boundary_attempts = [h for h in tenant["history"] if h["is_in_boundary_band"]]
        is_probing_velocity = len(boundary_attempts) >= self.probing_threshold_count

        # Check for monotonic amount increment probing
        is_amount_stepping = False
        if len(tenant["history"]) >= 3:
            recent_amounts = [h["amount"] for h in tenant["history"][-3:]]
            if recent_amounts[0] < recent_amounts[1] < recent_amounts[2] and all(
                h["is_in_boundary_band"] for h in tenant["history"][-3:]
            ):
                is_amount_stepping = True

        probing_detected_now = is_probing_velocity or is_amount_stepping

        # 4. Handle Defensive Escalation
        if probing_detected_now:
            tenant["is_escalated"] = True
            tenant["escalation_level"] = min(tenant["escalation_level"] + 1, 3)
            tenant["last_escalation_time"] = now
            tenant["probing_count"] += 1
            logger.warning(
                "🚨 Moving-Target Alert: Decision-boundary probing detected for tenant '%s'! (Count: %d, Velocity: %d in window)",
                tenant_id, tenant["probing_count"], len(boundary_attempts)
            )

        # 5. Cooldown & Decay
        time_since_escalation = now - tenant["last_escalation_time"]
        if tenant["is_escalated"] and time_since_escalation > self.cooldown_sec:
            tenant["is_escalated"] = False
            tenant["escalation_level"] = max(0, tenant["escalation_level"] - 1)
            logger.info("Moving-Target Cooldown: Tenant '%s' recovering to baseline.", tenant_id)

        # 6. Compute Effective Moving-Target Threshold
        jitter = self._calculate_jitter(tx_id, tenant_id)
        if tenant["is_escalated"]:
            # Defensively tighten boundary: lower threshold makes system stricter
            escalation_penalty = 0.15 * tenant["escalation_level"]
            effective_threshold = max(self.tau_min, self.baseline_threshold - escalation_penalty + jitter)
            policy_state = f"DEFENSIVE_ESCALATION_L{tenant['escalation_level']}"
        else:
            effective_threshold = min(self.tau_max, max(self.tau_min, self.baseline_threshold + jitter))
            policy_state = "NORMAL_ADAPTIVE_JITTER"

        effective_threshold = round(effective_threshold, 4)
        is_fraud = fraud_probability >= effective_threshold

        # 7. Build Telemetry Contract
        telemetry = {
            "tx_id": tx_id,
            "tenant_id": tenant_id,
            "fraud_probability": round(fraud_probability, 4),
            "is_fraud": is_fraud,
            "effective_threshold": effective_threshold,
            "baseline_threshold": self.baseline_threshold,
            "jitter": jitter,
            "policy_state": policy_state,
            "is_in_boundary_band": is_in_boundary_band,
            "boundary_band_range": [
                round(self.baseline_threshold - self.boundary_band, 3),
                round(self.baseline_threshold + self.boundary_band, 3),
            ],
            "probing_detected": probing_detected_now or tenant["is_escalated"],
            "probing_attack_active": tenant["is_escalated"],
            "escalation_level": tenant["escalation_level"],
            "tenant_probing_count": tenant["probing_count"],
            "recent_window_attempts": len(tenant["history"]),
            "cooldown_remaining_sec": max(0, int(self.cooldown_sec - time_since_escalation)) if tenant["is_escalated"] else 0,
            "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(now)),
        }

        # Keep rolling history of last 50 events
        self.telemetry_history.append(telemetry)
        if len(self.telemetry_history) > 50:
            self.telemetry_history.pop(0)

        return telemetry

    def simulate_probing_sequence(self, tenant_id: str = "probing_bot_01") -> List[dict]:
        """
        Generate a live sequence of 5 simulated adversarial boundary-probing transactions.
        Demonstrates the defense detecting velocity and tightening the boundary in real time.
        """
        results = []
        # Micro-incrementing amounts targeting the 0.50 boundary
        probe_scenarios = [
            {"amount": 4900.0, "score": 0.460, "name": "Probe Attempt 1 (₹4,900)"},
            {"amount": 4940.0, "score": 0.485, "name": "Probe Attempt 2 (₹4,940)"},
            {"amount": 4980.0, "score": 0.495, "name": "Probe Attempt 3 (₹4,980) -> Trigger Point"},
            {"amount": 5010.0, "score": 0.510, "name": "Probe Attempt 4 (₹5,010) -> Intercepted"},
            {"amount": 5050.0, "score": 0.525, "name": "Probe Attempt 5 (₹5,050) -> Escalated Flag"},
        ]

        for i, sc in enumerate(probe_scenarios):
            tx_id = f"probe-sim-{secrets.token_hex(3)}"
            res = self.evaluate(
                tx_id=tx_id,
                fraud_probability=sc["score"],
                merchant=tenant_id,
                user_id="adversary_bot",
                amount=sc["amount"],
            )
            res["scenario_name"] = sc["name"]
            results.append(res)
            time.sleep(0.01)

        return results

    def get_telemetry_state(self) -> Dict[str, Any]:
        """Return global state summary for dashboards and monitoring radars."""
        active_tenants = len(self.tenant_states)
        under_attack_tenants = [
            t["tenant_id"] for t in self.tenant_states.values() if t["is_escalated"]
        ]
        total_probes_blocked = sum(t["probing_count"] for t in self.tenant_states.values())

        return {
            "baseline_threshold": self.baseline_threshold,
            "jitter_range": [-self.jitter_epsilon, self.jitter_epsilon],
            "boundary_band": self.boundary_band,
            "active_tenants_tracked": active_tenants,
            "tenants_under_attack": under_attack_tenants,
            "total_probing_attacks_detected": total_probes_blocked,
            "recent_events": list(reversed(self.telemetry_history[-15:])),
        }

    def reset_tenant(self, tenant_id: str):
        """Reset state for a specific tenant."""
        if tenant_id in self.tenant_states:
            del self.tenant_states[tenant_id]


# Global singleton instance
moving_target_engine = MovingTargetPolicyEngine()
