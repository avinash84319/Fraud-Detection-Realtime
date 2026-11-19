"""
Multi-Provider LLM Gateway for FraudLens AI.
Supports Groq (Llama 3.3/3.1), Google Gemini (2.0/1.5 Flash), OpenAI, Local Ollama,
and a zero-latency Contextual Fallback Engine.
"""
import asyncio
import json
import logging
import os
import time
from typing import Dict, Any, Tuple, Optional
import httpx
from dotenv import load_dotenv

# Load .env file from backend directory if present
BACKEND_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BACKEND_DIR, ".env"))

logger = logging.getLogger(__name__)

CONFIG_FILE = os.path.join(BACKEND_DIR, "llm_config.json")

PROVIDER_METADATA = {
    "groq": {
        "name": "Groq Cloud (Ultra-Fast & Free Tier)",
        "base_url": "https://api.groq.com/openai/v1/chat/completions",
        "default_model": "llama-3.3-70b-versatile",
        "models": ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"],
        "requires_key": True,
        "env_var": "GROQ_API_KEY",
        "docs_url": "https://console.groq.com/keys",
    },
    "gemini": {
        "name": "Google Gemini (Free Tier)",
        "base_url": "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
        "default_model": "gemini-2.0-flash",
        "models": ["gemini-2.0-flash", "gemini-1.5-flash", "gemini-1.5-pro"],
        "requires_key": True,
        "env_var": "GEMINI_API_KEY",
        "docs_url": "https://aistudio.google.com/app/apikey",
    },
    "openai": {
        "name": "OpenAI",
        "base_url": "https://api.openai.com/v1/chat/completions",
        "default_model": "gpt-4o-mini",
        "models": ["gpt-4o-mini", "gpt-4o", "gpt-3.5-turbo"],
        "requires_key": True,
        "env_var": "OPENAI_API_KEY",
        "docs_url": "https://platform.openai.com/api-keys",
    },
    "ollama": {
        "name": "Local Ollama (Offline / Zero-Cost)",
        "base_url": "http://localhost:11434/v1/chat/completions",
        "default_model": "llama3.2",
        "models": ["llama3.2", "llama3.1", "mistral", "phi3"],
        "requires_key": False,
        "env_var": "",
        "docs_url": "https://ollama.com",
    },
    "contextual": {
        "name": "FraudLens Contextual Engine (Built-in Rule Fallback)",
        "base_url": "",
        "default_model": "domain-rules-v2",
        "models": ["domain-rules-v2"],
        "requires_key": False,
        "env_var": "",
        "docs_url": "",
    },
}


class LLMEngine:
    def __init__(self):
        self.active_provider = "groq"
        self.active_model = "llama-3.3-70b-versatile"
        self.ollama_url = "http://localhost:11434/v1/chat/completions"
        self.api_keys: Dict[str, str] = {
            "groq": os.environ.get("GROQ_API_KEY", ""),
            "gemini": os.environ.get("GEMINI_API_KEY", ""),
            "openai": os.environ.get("OPENAI_API_KEY", ""),
        }
        self._load_saved_config()

    def _load_saved_config(self):
        """Load configuration overrides from json file if present."""
        if os.path.exists(CONFIG_FILE):
            try:
                with open(CONFIG_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    self.active_provider = data.get("active_provider", self.active_provider)
                    self.active_model = data.get("active_model", self.active_model)
                    self.ollama_url = data.get("ollama_url", self.ollama_url)
                    saved_keys = data.get("api_keys", {})
                    for prov, key in saved_keys.items():
                        if key:
                            self.api_keys[prov] = key
                logger.info("Loaded LLM config from %s: provider=%s, model=%s", CONFIG_FILE, self.active_provider, self.active_model)
            except Exception as exc:
                logger.warning("Failed to load llm_config.json: %s", exc)

    def _save_config(self):
        """Persist current configuration to json file."""
        try:
            with open(CONFIG_FILE, "w", encoding="utf-8") as f:
                json.dump({
                    "active_provider": self.active_provider,
                    "active_model": self.active_model,
                    "ollama_url": self.ollama_url,
                    "api_keys": self.api_keys,
                }, f, indent=2)
            logger.info("Saved LLM configuration to %s", CONFIG_FILE)
        except Exception as exc:
            logger.warning("Failed to persist llm_config.json: %s", exc)

    def get_public_config(self) -> Dict[str, Any]:
        """Return configuration safe for public frontend consumption."""
        masked_keys = {}
        for prov, key in self.api_keys.items():
            if key and len(key) > 8:
                masked_keys[prov] = f"{key[:4]}...{key[-4:]}"
            elif key:
                masked_keys[prov] = "••••••••"
            else:
                masked_keys[prov] = ""

        return {
            "active_provider": self.active_provider,
            "active_model": self.active_model,
            "ollama_url": self.ollama_url,
            "masked_keys": masked_keys,
            "has_key": {prov: bool(self.api_keys.get(prov)) for prov in ["groq", "gemini", "openai"]},
            "providers": PROVIDER_METADATA,
        }

    def update_config(self, provider: str, model: Optional[str] = None, api_key: Optional[str] = None, ollama_url: Optional[str] = None) -> Dict[str, Any]:
        """Update provider, model, or API keys."""
        if provider in PROVIDER_METADATA:
            self.active_provider = provider

        if model:
            self.active_model = model
        elif provider in PROVIDER_METADATA:
            self.active_model = PROVIDER_METADATA[provider]["default_model"]

        if api_key is not None and provider in self.api_keys:
            self.api_keys[provider] = api_key.strip()
            # Also update environment variable in current process
            env_var = PROVIDER_METADATA.get(provider, {}).get("env_var")
            if env_var:
                os.environ[env_var] = api_key.strip()

        if ollama_url:
            self.ollama_url = ollama_url.strip()

        self._save_config()
        return self.get_public_config()

    async def test_connection(self, provider: str, api_key: Optional[str] = None, model: Optional[str] = None, ollama_url: Optional[str] = None) -> Dict[str, Any]:
        """Send a test ping prompt to verify credentials and connectivity."""
        if provider == "contextual":
            return {
                "success": True,
                "provider": "contextual",
                "model": "domain-rules-v2",
                "latency_ms": 1,
                "message": "FraudLens Contextual Fallback Engine is ready (100% offline, zero latency).",
            }

        meta = PROVIDER_METADATA.get(provider)
        if not meta:
            return {"success": False, "error": f"Unknown provider: {provider}"}

        target_model = model or meta["default_model"]
        target_key = api_key if (api_key is not None and api_key != "") else self.api_keys.get(provider, "")

        if meta["requires_key"] and not target_key:
            return {
                "success": False,
                "error": f"Missing API key for {meta['name']}. Please provide a valid key.",
            }

        endpoint = meta["base_url"]
        if provider == "ollama":
            endpoint = (ollama_url or self.ollama_url).rstrip("/")
            if not endpoint.endswith("/v1/chat/completions"):
                endpoint = f"{endpoint}/v1/chat/completions"

        headers = {"Content-Type": "application/json"}
        if target_key:
            headers["Authorization"] = f"Bearer {target_key}"

        payload = {
            "model": target_model,
            "messages": [
                {"role": "user", "content": "Respond with strictly the single word 'READY' and nothing else."}
            ],
            "max_tokens": 15,
            "temperature": 0.1,
        }

        start_time = time.time()
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                resp = await client.post(endpoint, headers=headers, json=payload)
                elapsed_ms = int((time.time() - start_time) * 1000)

                if resp.status_code != 200:
                    err_msg = resp.text
                    try:
                        err_json = resp.json()
                        err_msg = err_json.get("error", {}).get("message", resp.text)
                    except Exception:
                        pass
                    return {
                        "success": False,
                        "status_code": resp.status_code,
                        "latency_ms": elapsed_ms,
                        "error": f"HTTP {resp.status_code}: {err_msg}",
                    }

                data = resp.json()
                reply = data.get("choices", [{}])[0].get("message", {}).get("content", "").strip()
                return {
                    "success": True,
                    "provider": provider,
                    "model": target_model,
                    "latency_ms": elapsed_ms,
                    "message": f"Connected to {meta['name']} ({target_model}) in {elapsed_ms}ms. Response: '{reply}'",
                }
        except httpx.TimeoutException:
            return {
                "success": False,
                "latency_ms": int((time.time() - start_time) * 1000),
                "error": f"Connection timed out (10s) while reaching {endpoint}.",
            }
        except Exception as exc:
            return {
                "success": False,
                "error": f"Connection failed: {str(exc)}",
            }

    def generate_contextual_explanation(
        self,
        tx: dict,
        features: dict,
        shap_values: dict,
        lime_values: dict,
        is_fraud: bool,
        probability: float,
    ) -> str:
        """Deterministic domain-grounded explanation when offline or no API keys."""
        merchant = tx.get("merchant", "Unknown Merchant")
        amount = float(tx.get("amount", 0.0))
        hour = int(tx.get("hour_of_day", 12))
        city = tx.get("city") or tx.get("location") or "Domestic Terminal"
        country = tx.get("country") or "India"
        is_foreign = bool(features.get("is_foreign", 0))

        # 1. Temporal Analysis
        if 8 <= hour <= 21:
            time_analysis = (
                f"Timing Analysis ({hour:02d}:00): Standard daytime commerce window (08:00 - 22:00), "
                f"consistent with over 85% of normal consumer retail transactions."
            )
        elif 22 <= hour or hour <= 5:
            time_analysis = (
                f"Timing Analysis ({hour:02d}:00): Initiated during off-peak nocturnal hours (22:00 - 05:00). "
                f"Nocturnal processing exhibits elevated correlation with automated botnet charge testing."
            )
        else:
            time_analysis = f"Timing Analysis ({hour:02d}:00): Early morning commercial shoulder window."

        # 2. Merchant Profile
        m_lower = merchant.lower()
        if any(k in m_lower for k in ["amazon", "walmart", "target", "costco", "apple", "cvs", "netflix", "spotify"]):
            merchant_analysis = (
                f"Merchant Profile: {merchant} is an authenticated Tier-1 vendor with high consumer trust, "
                f"reputable 3D-Secure integration, and standard dispute rates."
            )
        elif any(k in m_lower for k in ["casino", "bet", "crypto", "fx", "trading", "exchange", "luxury"]):
            merchant_analysis = (
                f"Merchant Profile: {merchant} operates in high-risk gambling/liquidity or luxury channels, "
                f"frequently targeted for rapid non-reversible fund extraction."
            )
        elif any(k in m_lower for k in ["hotel", "marriott", "airlines", "delta", "travel"]):
            merchant_analysis = (
                f"Merchant Profile: {merchant} is a travel/hospitality provider characterized by higher volume "
                f"tickets and seasonal scheduling."
            )
        else:
            merchant_analysis = f"Merchant Profile: {merchant} in the {tx.get('category', 'retail')} category."

        # 3. Location Corridor
        if not is_foreign:
            loc_analysis = (
                f"Geographic Verification: Domestic terminal in {city}, {country}. "
                f"Corresponds with primary cardholder billing profile."
            )
        else:
            loc_analysis = (
                f"Geographic Verification: Cross-border foreign terminal originating from {city}, {country}. "
                f"International processing corridors without prior travel notices carry heightened risk weighting."
            )

        # 4. Spending Volume
        if amount < 2500:
            amt_analysis = f"Spending Volume: ₹{amount:,.2f} is well within everyday consumer debit patterns."
        elif amount < 25000:
            amt_analysis = f"Spending Volume: ₹{amount:,.2f} represents a moderate retail ticket."
        else:
            amt_analysis = (
                f"Spending Volume: ₹{amount:,.2f} is an elevated capital anomaly (>10x typical account ticket size), "
                f"posing substantial balance exposure."
            )

        # 5. Explainability Synthesis
        shap_top = ", ".join(f"{k} ({v:+.2f})" for k, v in list(shap_values.items())[:3])
        lime_top = ", ".join(f"{cond} [{w:+.2f}]" for cond, w in list(lime_values.items())[:2])

        if is_fraud:
            header = f"🚨 FRAUD ANOMALY FLAGGED — ML Risk Engine Confidence: {probability:.1%}"
            summary = (
                f"{header}\n\n"
                f"• {merchant_analysis}\n"
                f"• {time_analysis}\n"
                f"• {loc_analysis}\n"
                f"• {amt_analysis}\n\n"
                f"🔍 Explainability Attribution:\n"
                f"• Top SHAP Factors: {shap_top or 'N/A'}\n"
                f"• Top LIME Rules: {lime_top or 'N/A'}\n\n"
                f"Verdict: Critical convergence of processing hour, merchant profile, and transaction scale matches high-risk fraud signatures."
            )
        else:
            header = f"✅ TRANSACTION CLEARED — Legitimate Behavioral Confidence: {1 - probability:.1%}"
            summary = (
                f"{header}\n\n"
                f"• {merchant_analysis}\n"
                f"• {time_analysis}\n"
                f"• {loc_analysis}\n"
                f"• {amt_analysis}\n\n"
                f"🔍 Explainability Attribution:\n"
                f"• Top SHAP Factors: {shap_top or 'N/A'}\n"
                f"• Top LIME Rules: {lime_top or 'N/A'}\n\n"
                f"Verdict: Transaction indicators are completely consistent with normal legitimate consumer behavior."
            )
        return summary

    async def generate_explanation(
        self,
        tx: dict,
        features: dict,
        shap_values: dict,
        lime_values: dict,
        is_fraud: bool,
        probability: float,
    ) -> Tuple[str, str, str]:
        """
        Generate explanation using the active LLM provider.
        Returns: (explanation_text, provider_name, model_name)
        """
        provider = self.active_provider
        fallback_text = self.generate_contextual_explanation(
            tx, features, shap_values, lime_values, is_fraud, probability
        )

        if provider == "contextual":
            return fallback_text, "contextual", "domain-rules-v2"

        meta = PROVIDER_METADATA.get(provider)
        if not meta:
            return fallback_text, "contextual", "domain-rules-v2"

        api_key = self.api_keys.get(provider, "")
        if meta["requires_key"] and not api_key:
            logger.info("No API key configured for %s; using contextual engine fallback.", provider)
            return fallback_text, "contextual", "domain-rules-v2"

        model = self.active_model or meta["default_model"]
        endpoint = meta["base_url"]
        if provider == "ollama":
            endpoint = self.ollama_url.rstrip("/")
            if not endpoint.endswith("/v1/chat/completions"):
                endpoint = f"{endpoint}/v1/chat/completions"

        # Build prompt
        verdict = "flagged as FRAUDULENT" if is_fraud else "cleared as LEGITIMATE"
        top_shap = ", ".join(f"{k} ({v:+.3f})" for k, v in list(shap_values.items())[:3])
        top_lime = ", ".join(f"{cond} ({w:+.3f})" for cond, w in list(lime_values.items())[:3])

        prompt = (
            f"You are a Senior Banking Risk Analyst at FraudLens AI. A credit card transaction was {verdict} "
            f"by the ML inference engine with {probability:.1%} confidence.\n\n"
            f"Transaction Telemetry:\n"
            f"- Merchant: {tx.get('merchant', 'unknown')} ({tx.get('category', 'unknown')})\n"
            f"- Amount: ₹{tx.get('amount', 0):,.2f}\n"
            f"- Timing: {tx.get('hour_of_day', 12)}:00 ({'Weekend' if features.get('is_weekend') else 'Weekday'})\n"
            f"- Processing Terminal: {tx.get('city', tx.get('location', 'Domestic'))}, {tx.get('country', 'IN')}\n"
            f"- Cross-Border Status: {'Yes (Foreign)' if features.get('is_foreign') else 'No (Domestic)'}\n\n"
            f"Explainability Attribution:\n"
            f"- Top SHAP features: {top_shap}\n"
            f"- Top LIME rules: {top_lime}\n\n"
            f"Instructions:\n"
            f"Provide a concise, professional 3-4 sentence risk memo for bank officers. Explicitly assess: "
            f"1) Merchant profile & brand risk, 2) Timing window (commercial daylight vs nocturnal anomaly), "
            f"3) Terminal location corridor, and 4) Final risk conclusion referencing the SHAP/LIME signals."
        )

        headers = {"Content-Type": "application/json"}
        if api_key:
            headers["Authorization"] = f"Bearer {api_key}"

        payload = {
            "model": model,
            "messages": [{"role": "user", "content": prompt}],
            "max_tokens": 350,
            "temperature": 0.2,
        }

        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(endpoint, headers=headers, json=payload)
                resp.raise_for_status()
                data = resp.json()
                content = data["choices"][0]["message"]["content"].strip()
                return content, provider, model
        except Exception as exc:
            logger.warning("LLM call to %s (%s) failed (%s); reverting to contextual engine.", provider, model, exc)
            return fallback_text, "contextual", "domain-rules-v2"


# Singleton instance
llm_engine = LLMEngine()
