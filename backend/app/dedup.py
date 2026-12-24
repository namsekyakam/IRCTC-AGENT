"""
Canonical Deduplication and Grouping Engine for Train Itineraries.
Eliminates duplicate route cards caused by multi-station clusters, merges seat availability,
and calculates combined fares across classes.
"""

from dataclasses import dataclass, field
from datetime import datetime
from typing import Any, Dict, List, Optional


@dataclass
class NormalizedLeg:
    train_number: str
    train_name: str
    from_station: str
    to_station: str
    dep_datetime: datetime
    arr_datetime: datetime
    duration_str: str
    availability: Dict[str, Dict[str, Any]]
    fares_by_class: Dict[str, int]
    alt_from_stations: List[str] = field(default_factory=list)
    alt_to_stations: List[str] = field(default_factory=list)

    @property
    def dep_formatted(self) -> str:
        return self.dep_datetime.strftime("%d-%b %H:%M")

    @property
    def arr_formatted(self) -> str:
        return self.arr_datetime.strftime("%d-%b %H:%M")


@dataclass
class CleanItinerary:
    itinerary_id: str
    route_type: str  # "DIRECT" or "1_TRANSFER"
    origin: str
    destination: str
    transit_hub: Optional[str]
    corridor_name: str
    is_detour: bool
    detour_ratio: float
    legs: List[NormalizedLeg]
    layover_minutes: int
    total_duration_minutes: int
    transfer_type: str
    layover_risk: str
    fares_by_class: Dict[str, int]
    best_fare: int
    best_fare_class: str
    score: float = 0.0
    recommendation_rank: int = 0
    viable_classes: List[str] = field(default_factory=list)
    status_summary: str = ""
    booking_confidence: str = "CONFIRMED"  # "CONFIRMED", "RAC", "WAITLIST"
    inter_station_transfer: bool = False
    hub_distance_km: float = 0.0
    recommended_cab_mins: int = 0
    confirmation_probability: Optional[int] = None  # Only set from a real source; never fabricated
    booking_origin: Optional[str] = None
    boarding_station: Optional[str] = None
    split_station: Optional[str] = None
    lifehack_type: Optional[str] = None
    lifehack_tip: Optional[str] = None
    irctc_link: Optional[str] = None

    @property
    def total_duration_str(self) -> str:
        h = self.total_duration_minutes // 60
        m = self.total_duration_minutes % 60
        return f"{h}h {m:02d}m"

    @property
    def layover_str(self) -> str:
        if self.layover_minutes <= 0:
            return "Direct"
        h = self.layover_minutes // 60
        m = self.layover_minutes % 60
        return f"{h}h {m:02d}m"
