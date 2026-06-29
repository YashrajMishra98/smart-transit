"""
Traffic Analyzer - Identifies bottlenecks and optimal travel windows
using clustering and statistical analysis of historical GPS data
"""
import math
import logging
from typing import List, Dict, Any
from collections import defaultdict

logger = logging.getLogger("traffic-analyzer")


class TrafficAnalyzer:
    """
    Analyzes historical GPS location data to identify:
    - Traffic bottlenecks (low speed zones)
    - Optimal departure times
    - Route segment performance
    """

    def __init__(self):
        self.grid_size = 0.005  # ~500m grid cells
        logger.info("TrafficAnalyzer initialized")

    def analyze(self, route_id: str, locations: List[Dict], time_window_hours: int = 1) -> Dict[str, Any]:
        """Main analysis entry point"""
        if not locations:
            return {"error": "No location data provided", "route_id": route_id}

        speed_grid = self._build_speed_grid(locations)
        bottlenecks = self._identify_bottlenecks(speed_grid)
        hourly_patterns = self._analyze_hourly_patterns(locations)
        summary = self._generate_summary(locations, bottlenecks)

        return {
            "route_id": route_id,
            "analysis_points": len(locations),
            "time_window_hours": time_window_hours,
            "bottlenecks": bottlenecks,
            "hourly_patterns": hourly_patterns,
            "summary": summary,
        }

    def _build_speed_grid(self, locations: List[Dict]) -> Dict:
        """Aggregate speed data into geographic grid cells"""
        grid = defaultdict(list)

        for loc in locations:
            lat = float(loc.get('latitude', 0))
            lon = float(loc.get('longitude', 0))
            speed = float(loc.get('speed', 0))

            if speed < 0 or speed > 200:  # Filter invalid speeds
                continue

            cell_lat = round(lat / self.grid_size) * self.grid_size
            cell_lon = round(lon / self.grid_size) * self.grid_size
            cell_key = f"{cell_lat:.4f},{cell_lon:.4f}"

            grid[cell_key].append({
                'speed': speed,
                'lat': cell_lat,
                'lon': cell_lon,
                'timestamp': loc.get('timestamp'),
            })

        return grid

    def _identify_bottlenecks(self, speed_grid: Dict) -> List[Dict]:
        """Identify grid cells with consistently low speeds"""
        BOTTLENECK_THRESHOLD_KMH = 10.0
        MIN_OBSERVATIONS = 5
        bottlenecks = []

        for cell_key, readings in speed_grid.items():
            if len(readings) < MIN_OBSERVATIONS:
                continue

            speeds = [r['speed'] for r in readings]
            avg_speed = sum(speeds) / len(speeds)
            speed_ms = avg_speed

            # Convert m/s to km/h if needed
            if avg_speed < 40:
                avg_speed_kmh = speed_ms * 3.6
            else:
                avg_speed_kmh = avg_speed

            if avg_speed_kmh < BOTTLENECK_THRESHOLD_KMH:
                lat, lon = cell_key.split(',')
                bottlenecks.append({
                    'latitude': float(lat),
                    'longitude': float(lon),
                    'avg_speed_kmh': round(avg_speed_kmh, 1),
                    'observation_count': len(readings),
                    'severity': self._classify_severity(avg_speed_kmh),
                })

        # Sort by severity (slowest first)
        bottlenecks.sort(key=lambda x: x['avg_speed_kmh'])
        return bottlenecks[:20]  # Return top 20 bottlenecks

    def _classify_severity(self, avg_speed_kmh: float) -> str:
        if avg_speed_kmh < 3:
            return 'critical'
        elif avg_speed_kmh < 6:
            return 'high'
        elif avg_speed_kmh < 10:
            return 'medium'
        return 'low'

    def _analyze_hourly_patterns(self, locations: List[Dict]) -> Dict:
        """Analyze speed patterns by hour of day"""
        hourly_speeds = defaultdict(list)

        for loc in locations:
            timestamp = loc.get('timestamp')
            speed = float(loc.get('speed', 0))

            if timestamp and speed > 0:
                try:
                    if isinstance(timestamp, (int, float)):
                        hour = int((timestamp / 1000 / 3600) % 24)
                    else:
                        from datetime import datetime
                        dt = datetime.fromisoformat(str(timestamp).replace('Z', ''))
                        hour = dt.hour
                    hourly_speeds[hour].append(speed)
                except Exception:
                    pass

        patterns = {}
        for hour, speeds in hourly_speeds.items():
            avg = sum(speeds) / len(speeds)
            patterns[str(hour)] = {
                'avg_speed_kmh': round(avg * 3.6, 1),
                'sample_count': len(speeds),
                'is_peak': (7 <= hour <= 9) or (17 <= hour <= 19),
            }

        return patterns

    def _generate_summary(self, locations: List[Dict], bottlenecks: List[Dict]) -> Dict:
        """Generate high-level summary statistics"""
        speeds = [float(l.get('speed', 0)) for l in locations if float(l.get('speed', 0)) > 0]

        if not speeds:
            return {"error": "No valid speed data"}

        avg_speed = sum(speeds) / len(speeds)

        return {
            'total_points': len(locations),
            'avg_speed_kmh': round(avg_speed * 3.6, 1),
            'max_speed_kmh': round(max(speeds) * 3.6, 1),
            'bottleneck_count': len(bottlenecks),
            'critical_bottlenecks': sum(1 for b in bottlenecks if b['severity'] == 'critical'),
            'data_quality': 'good' if len(locations) > 100 else 'limited',
        }
