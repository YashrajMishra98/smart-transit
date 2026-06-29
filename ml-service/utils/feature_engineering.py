"""Feature engineering for ETA prediction"""
import math
import numpy as np
from typing import Dict, Any


class FeatureEngineer:
    """Transforms raw transit data into ML-ready feature vectors"""

    def prepare_features(self, raw_data: Dict[str, Any]) -> np.ndarray:
        """Main feature preparation pipeline"""
        features = {}

        # Speed features
        raw_speed = float(raw_data.get('current_speed', 0) or 0)
        # Normalize: assume < 30 means m/s, else km/h
        features['speed_kmh'] = raw_speed * 3.6 if raw_speed < 30 else raw_speed

        # Time features
        hour = int(raw_data.get('hour_of_day', 12))
        dow = int(raw_data.get('day_of_week', 0))
        features['hour_sin'] = math.sin(2 * math.pi * hour / 24)
        features['hour_cos'] = math.cos(2 * math.pi * hour / 24)
        features['dow_sin'] = math.sin(2 * math.pi * dow / 7)
        features['dow_cos'] = math.cos(2 * math.pi * dow / 7)
        features['is_peak'] = float(raw_data.get('is_peak_hour', False))
        features['is_weekend'] = float(dow >= 5)

        # Heading features (circular encoding)
        heading = float(raw_data.get('heading', 0) or 0)
        features['heading_sin'] = math.sin(math.radians(heading))
        features['heading_cos'] = math.cos(math.radians(heading))

        return np.array(list(features.values()))

    def extract_stop_features(self, stop_data: Dict, route_data: Dict) -> np.ndarray:
        """Features specific to the target stop"""
        features = {
            'stop_sequence': float(stop_data.get('sequenceNumber', 1)),
            'stops_remaining': float(stop_data.get('stops_remaining', 1)),
            'dwell_time': float(stop_data.get('averageDwellTime', 60)),
        }
        return np.array(list(features.values()))
