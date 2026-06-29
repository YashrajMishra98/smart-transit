"""
Smart Transit - ML ETA Prediction Microservice
FastAPI + Scikit-learn powered ETA engine
"""
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from typing import Optional, List
import numpy as np
import logging
from datetime import datetime

from models.eta_predictor import ETAPredictor
from models.traffic_analyzer import TrafficAnalyzer
from utils.feature_engineering import FeatureEngineer

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("smart-transit-ml")

app = FastAPI(
    title="Smart Transit ML Microservice",
    description="ML-powered ETA prediction and traffic analysis for real-time bus tracking",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Initialize ML models
eta_predictor = ETAPredictor()
traffic_analyzer = TrafficAnalyzer()
feature_engineer = FeatureEngineer()


# ─── SCHEMAS ─────────────────────────────────────────────────────────────────

class ETAPredictionRequest(BaseModel):
    bus_id: str
    stop_id: str
    current_latitude: float = Field(..., ge=-90, le=90)
    current_longitude: float = Field(..., ge=-180, le=180)
    current_speed: float = Field(default=0.0, ge=0)
    heading: float = Field(default=0.0, ge=0, le=360)
    route_id: Optional[str] = None
    hour_of_day: int = Field(default=12, ge=0, le=23)
    day_of_week: int = Field(default=0, ge=0, le=6)
    is_peak_hour: bool = False


class ETAPredictionResponse(BaseModel):
    bus_id: str
    stop_id: str
    eta_minutes: Optional[float]
    eta_seconds: Optional[float]
    confidence: float
    method: str
    distance_km: Optional[float]
    predicted_arrival_time: Optional[str]
    factors: dict


class TrafficAnalysisRequest(BaseModel):
    route_id: str
    locations: List[dict]
    time_window_hours: int = Field(default=1, ge=1, le=24)


class BatchETARequest(BaseModel):
    predictions: List[ETAPredictionRequest]


# ─── ENDPOINTS ───────────────────────────────────────────────────────────────

@app.get("/health")
async def health_check():
    return {
        "status": "healthy",
        "service": "smart-transit-ml",
        "models_loaded": eta_predictor.is_trained,
        "timestamp": datetime.utcnow().isoformat(),
    }


@app.post("/predict/eta", response_model=ETAPredictionResponse)
async def predict_eta(request: ETAPredictionRequest):
    """
    Predict ETA for a bus to reach a specific stop.
    Uses gradient boosting model trained on historical transit data.
    Falls back to physics-based estimation if model isn't trained.
    """
    try:
        logger.info(f"ETA prediction request: bus={request.bus_id}, stop={request.stop_id}")

        # Engineer features from raw input
        features = feature_engineer.prepare_features(request.dict())

        # Run prediction
        prediction = eta_predictor.predict(features, request.dict())

        return ETAPredictionResponse(
            bus_id=request.bus_id,
            stop_id=request.stop_id,
            **prediction,
        )

    except Exception as e:
        logger.error(f"ETA prediction error: {e}")
        raise HTTPException(status_code=500, detail=f"Prediction failed: {str(e)}")


@app.post("/predict/eta/batch")
async def predict_eta_batch(request: BatchETARequest):
    """Batch ETA predictions for multiple bus-stop pairs"""
    results = []
    for pred_request in request.predictions:
        try:
            features = feature_engineer.prepare_features(pred_request.dict())
            prediction = eta_predictor.predict(features, pred_request.dict())
            results.append({
                "bus_id": pred_request.bus_id,
                "stop_id": pred_request.stop_id,
                "success": True,
                **prediction,
            })
        except Exception as e:
            results.append({
                "bus_id": pred_request.bus_id,
                "stop_id": pred_request.stop_id,
                "success": False,
                "error": str(e),
            })
    return {"predictions": results}


@app.post("/analyze/traffic")
async def analyze_traffic(request: TrafficAnalysisRequest):
    """
    Analyze traffic patterns from historical GPS data.
    Identifies bottleneck segments and optimal travel times.
    """
    try:
        analysis = traffic_analyzer.analyze(
            route_id=request.route_id,
            locations=request.locations,
            time_window_hours=request.time_window_hours,
        )
        return analysis
    except Exception as e:
        logger.error(f"Traffic analysis error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/train")
async def train_model(training_data: dict):
    """
    Trigger model retraining with new historical data.
    Should be called periodically (e.g., nightly) with fresh data from MongoDB.
    """
    try:
        result = eta_predictor.train(training_data.get("records", []))
        return {
            "message": "Model training completed",
            "metrics": result,
            "timestamp": datetime.utcnow().isoformat(),
        }
    except Exception as e:
        logger.error(f"Training error: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/model/info")
async def get_model_info():
    """Get information about the currently loaded model"""
    return eta_predictor.get_model_info()
