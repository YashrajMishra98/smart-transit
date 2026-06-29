"""
ETA Predictor - Gradient Boosting model for bus arrival time prediction
Uses scikit-learn GradientBoostingRegressor with engineered transit features
"""
import numpy as np
import math
import logging
import joblib
import os
from datetime import datetime
from typing import Optional

try:
    from sklearn.ensemble import GradientBoostingRegressor, RandomForestRegressor
    from sklearn.preprocessing import StandardScaler
    from sklearn.model_selection import train_test_split
    from sklearn.metrics import mean_absolute_error, r2_score
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False
    logging.warning("scikit-learn not available - using physics-based fallback only")

logger = logging.getLogger("eta-predictor")

MODEL_PATH = "models/eta_model.joblib"
SCALER_PATH = "models/eta_scaler.joblib"

# Average bus speeds by context (km/h)
SPEED_ESTIMATES = {
    "peak_urban": 12.0,
    "offpeak_urban": 18.0,
    "peak_suburban": 22.0,
    "offpeak_suburban": 28.0,
    "highway": 60.0,
}


class ETAPredictor:
    def __init__(self):
        self.model = None
        self.scaler = None
        self.is_trained = False
        self.feature_names = [
            'distance_km',
            'current_speed_kmh',
            'hour_of_day',
            'day_of_week',
            'is_peak_hour',
            'heading_sin',
            'heading_cos',
            'stops_remaining',
            'route_avg_speed',
            'segment_historical_time',
        ]
        self._load_model()

    def _load_model(self):
        """Load persisted model if available"""
        if SKLEARN_AVAILABLE and os.path.exists(MODEL_PATH):
            try:
                self.model = joblib.load(MODEL_PATH)
                self.scaler = joblib.load(SCALER_PATH) if os.path.exists(SCALER_PATH) else StandardScaler()
                self.is_trained = True
                logger.info("✅ ML model loaded from disk")
            except Exception as e:
                logger.warning(f"Could not load model: {e}")
                self._initialize_model()
        elif SKLEARN_AVAILABLE:
            self._initialize_model()
        else:
            logger.info("Using physics-based ETA estimation (scikit-learn not available)")

    def _initialize_model(self):
        """Initialize a new untrained model"""
        if SKLEARN_AVAILABLE:
            self.model = GradientBoostingRegressor(
                n_estimators=200,
                learning_rate=0.05,
                max_depth=5,
                min_samples_split=10,
                min_samples_leaf=5,
                subsample=0.8,
                random_state=42,
            )
            self.scaler = StandardScaler()
            logger.info("Initialized new GradientBoosting model (not yet trained)")

    def train(self, records: list) -> dict:
        """
        Train the model on historical trip data.
        Expected record format:
        {
            distance_km, current_speed, hour_of_day, day_of_week,
            is_peak_hour, heading, stops_remaining, actual_eta_minutes
        }
        """
        if not SKLEARN_AVAILABLE:
            return {"error": "scikit-learn not installed"}

        if len(records) < 100:
            return {"error": f"Insufficient training data: {len(records)} records (minimum 100)"}

        logger.info(f"Training on {len(records)} records...")

        X, y = [], []
        for r in records:
            features = self._extract_features(r)
            if features is not None and r.get('actual_eta_minutes') is not None:
                X.append(features)
                y.append(r['actual_eta_minutes'])

        X, y = np.array(X), np.array(y)

        # Remove outliers (ETA > 2 hours unlikely)
        mask = (y > 0) & (y < 120)
        X, y = X[mask], y[mask]

        X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

        X_train_scaled = self.scaler.fit_transform(X_train)
        X_test_scaled = self.scaler.transform(X_test)

        self.model.fit(X_train_scaled, y_train)

        # Evaluate
        y_pred = self.model.predict(X_test_scaled)
        mae = mean_absolute_error(y_test, y_pred)
        r2 = r2_score(y_test, y_pred)

        # Save model
        os.makedirs("models", exist_ok=True)
        joblib.dump(self.model, MODEL_PATH)
        joblib.dump(self.scaler, SCALER_PATH)

        self.is_trained = True
        metrics = {
            "training_samples": len(X_train),
            "test_samples": len(X_test),
            "mae_minutes": round(mae, 2),
            "r2_score": round(r2, 3),
            "model_type": "GradientBoostingRegressor",
        }

        logger.info(f"Training complete: MAE={mae:.2f}min, R²={r2:.3f}")
        return metrics

    def predict(self, features: np.ndarray, raw_input: dict) -> dict:
        """
        Predict ETA using ML model with fallback to physics-based estimate.
        Returns dict with eta_minutes, confidence, method, and metadata.
        """
        raw_features = self._extract_features(raw_input)
        distance_km = raw_features[0] if raw_features is not None else None

        if self.is_trained and SKLEARN_AVAILABLE and raw_features is not None:
            try:
                X = np.array([raw_features])
                X_scaled = self.scaler.transform(X)
                eta_minutes = float(self.model.predict(X_scaled)[0])
                eta_minutes = max(0.5, eta_minutes)  # Never predict negative ETA

                confidence = self._calculate_confidence(raw_features)
                method = "gradient_boosting_ml"

            except Exception as e:
                logger.error(f"ML prediction failed: {e}")
                eta_minutes, confidence, method = self._physics_based_eta(raw_input, distance_km)
        else:
            eta_minutes, confidence, method = self._physics_based_eta(raw_input, distance_km)

        # Calculate predicted arrival time
        now = datetime.utcnow()
        arrival_seconds = int(eta_minutes * 60)
        predicted_arrival = now.timestamp() + arrival_seconds

        factors = self._explain_prediction(raw_input, eta_minutes, method)

        return {
            "eta_minutes": round(eta_minutes, 1),
            "eta_seconds": round(eta_minutes * 60),
            "confidence": round(confidence, 2),
            "method": method,
            "distance_km": round(distance_km, 3) if distance_km else None,
            "predicted_arrival_time": datetime.utcfromtimestamp(predicted_arrival).isoformat() + 'Z',
            "factors": factors,
        }

    def _extract_features(self, data: dict) -> Optional[np.ndarray]:
        """Extract feature vector from raw input data"""
        try:
            heading = float(data.get('heading', 0) or 0)
            heading_rad = math.radians(heading)

            # Distance to stop (approximated if stop coordinates not provided)
            distance_km = float(data.get('distance_km', data.get('estimated_distance_km', 2.0)) or 2.0)

            current_speed = float(data.get('current_speed', data.get('current_speed_kmh', 15)) or 15)
            if current_speed > 1 and current_speed < 10:
                current_speed *= 3.6  # Convert m/s to km/h

            return np.array([
                distance_km,
                current_speed,
                int(data.get('hour_of_day', 12)),
                int(data.get('day_of_week', 0)),
                int(bool(data.get('is_peak_hour', False))),
                math.sin(heading_rad),
                math.cos(heading_rad),
                int(data.get('stops_remaining', 3)),
                float(data.get('route_avg_speed', 18.0)),
                float(data.get('segment_historical_time', distance_km / 18.0 * 60)),
            ])
        except (TypeError, ValueError) as e:
            logger.warning(f"Feature extraction failed: {e}")
            return None

    def _physics_based_eta(self, data: dict, distance_km: Optional[float]) -> tuple:
        """Fallback physics-based ETA calculation"""
        if distance_km is None:
            distance_km = 2.0

        is_peak = bool(data.get('is_peak_hour', False))
        hour = int(data.get('hour_of_day', 12))

        # Select speed based on context
        if is_peak:
            avg_speed = SPEED_ESTIMATES["peak_urban"]
        elif 22 <= hour or hour <= 5:
            avg_speed = SPEED_ESTIMATES["offpeak_suburban"]
        else:
            avg_speed = SPEED_ESTIMATES["offpeak_urban"]

        # Incorporate current speed if available
        current_speed = float(data.get('current_speed', 0) or 0)
        if current_speed > 1:
            current_speed_kmh = current_speed * 3.6 if current_speed < 30 else current_speed
            avg_speed = 0.4 * avg_speed + 0.6 * current_speed_kmh

        eta_minutes = (distance_km / max(avg_speed, 1)) * 60

        return eta_minutes, 0.55, "physics_based"

    def _calculate_confidence(self, features: np.ndarray) -> float:
        """Estimate prediction confidence based on feature quality"""
        base_confidence = 0.82
        speed = features[1]

        # Lower confidence when bus is stationary (might be at stop)
        if speed < 2:
            base_confidence -= 0.15

        # Lower confidence for very short or very long distances
        distance = features[0]
        if distance < 0.2 or distance > 15:
            base_confidence -= 0.1

        return max(0.3, min(0.95, base_confidence))

    def _explain_prediction(self, data: dict, eta_minutes: float, method: str) -> dict:
        """Generate human-readable factors affecting the ETA"""
        factors = {"prediction_method": method}

        if data.get('is_peak_hour'):
            factors['traffic'] = 'Peak hour congestion factored in'
        else:
            factors['traffic'] = 'Off-peak conditions'

        speed = float(data.get('current_speed', 0) or 0)
        if speed > 0:
            factors['current_speed'] = f"{speed:.1f} m/s"

        factors['estimated_arrival_in'] = f"{int(eta_minutes)} min {int((eta_minutes % 1) * 60)} sec"

        return factors

    def get_model_info(self) -> dict:
        return {
            "is_trained": self.is_trained,
            "model_type": type(self.model).__name__ if self.model else None,
            "sklearn_available": SKLEARN_AVAILABLE,
            "feature_names": self.feature_names,
        }
