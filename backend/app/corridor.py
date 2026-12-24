"""
Dynamic Corridor & Junction Hub Selection Engine for Indian Railways.
Computes geographic detour ratios for ANY Origin and Destination pair in India,
dynamically selecting the most optimal transit junctions along the natural travel corridor.
"""

from dataclasses import dataclass
from typing import Dict, List, Tuple

try:
    from app.stations import (
        STATIONS_BY_CODE,
        STATIONS_DATA,
        haversine_distance,
    )
except ImportError:
    from backend.app.stations import (
        STATIONS_BY_CODE,
        STATIONS_DATA,
        haversine_distance,
    )


@dataclass
class CorridorHub:
    station_code: str
    station_name: str
    city: str
    state: str
    detour_ratio: float
    total_km: float
    corridor_tier: str  # "PRIMARY", "SECONDARY", "DETOUR_FALLBACK"
    is_detour: bool


def select_corridor_hubs(
    origin_code: str,
    destination_code: str,
    max_hubs: int = 6
) -> List[CorridorHub]:
    """
    Dynamically identifies the best candidate transit hubs between ANY two stations in India.

    Args:
        origin_code: Origin railway station code (e.g. 'NDLS', 'JU', 'HWH')
        destination_code: Destination railway station code (e.g. 'SBC', 'MAS', 'CSMT')
        max_hubs: Maximum number of candidate hubs to return

    Returns:
        List of CorridorHub objects sorted by geographic alignment (lowest detour ratio first).
    """
    orig_stn = STATIONS_BY_CODE.get(origin_code.upper())
    dest_stn = STATIONS_BY_CODE.get(destination_code.upper())

    # Fallback default national mega-hubs if coordinates are missing
    default_mega_hubs = ["ADI", "PUNE", "KCG", "BPL", "CNB", "NGP", "BZA", "KOTA"]

    if not orig_stn or not dest_stn:
        return [
            CorridorHub(
                station_code=code,
                station_name=STATIONS_BY_CODE[code].name if code in STATIONS_BY_CODE else code,
                city=STATIONS_BY_CODE[code].city if code in STATIONS_BY_CODE else code,
                state=STATIONS_BY_CODE[code].state if code in STATIONS_BY_CODE else "",
                detour_ratio=1.05,
                total_km=1500.0,
                corridor_tier="PRIMARY",
                is_detour=False
            )
            for code in default_mega_hubs[:max_hubs]
        ]

    direct_km = haversine_distance(orig_stn.lat, orig_stn.lon, dest_stn.lat, dest_stn.lon)
    if direct_km < 80.0:
        # Origin and destination are in the same local region; no transit hubs needed
        return []

    candidates: List[CorridorHub] = []
    seen_cities = set()

    # Also avoid hubs in origin or destination clusters
    excluded_clusters = set()
    if orig_stn.cluster_id:
        excluded_clusters.add(orig_stn.cluster_id)
    if dest_stn.cluster_id:
        excluded_clusters.add(dest_stn.cluster_id)

    for stn in STATIONS_DATA:
        if not stn.is_major_junction:
            continue
        if stn.code in (orig_stn.code, dest_stn.code):
            continue
        if stn.cluster_id and stn.cluster_id in excluded_clusters:
            continue

        d1 = haversine_distance(orig_stn.lat, orig_stn.lon, stn.lat, stn.lon)
        d2 = haversine_distance(stn.lat, stn.lon, dest_stn.lat, dest_stn.lon)

        # A transfer hub should be at least 100km away from origin and destination
        if d1 < 100.0 or d2 < 100.0:
            continue

        total_km = d1 + d2
        detour_ratio = round(total_km / direct_km, 3)

        # Allow hubs within 50% detour of direct distance
        if detour_ratio <= 1.50:
            if detour_ratio <= 1.15:
                tier = "PRIMARY"
                is_detour = False
            elif detour_ratio <= 1.30:
                tier = "SECONDARY"
                is_detour = False
            else:
                tier = "DETOUR_FALLBACK"
                is_detour = True

            candidates.append(
                CorridorHub(
                    station_code=stn.code,
                    station_name=stn.name,
                    city=stn.city,
                    state=stn.state,
                    detour_ratio=detour_ratio,
                    total_km=round(total_km, 1),
                    corridor_tier=tier,
                    is_detour=is_detour
                )
            )

    # Sort by detour ratio (lowest detour first)
    candidates.sort(key=lambda x: x.detour_ratio)

    # Deduplicate by city/cluster (e.g. don't pick both KCG and SC, pick the best one!)
    selected: List[CorridorHub] = []
    for hub in candidates:
        stn = STATIONS_BY_CODE.get(hub.station_code)
        city_key = stn.cluster_id if (stn and stn.cluster_id) else hub.city
        if city_key not in seen_cities:
            seen_cities.add(city_key)
            selected.append(hub)
            if len(selected) >= max_hubs:
                break

    # If too few hubs found, append strategic junctions
    if len(selected) < 3:
        for code in ["BPL", "NGP", "ADI", "PUNE", "CNB", "BZA"]:
            if code not in [s.station_code for s in selected] and code not in (orig_stn.code, dest_stn.code):
                stn = STATIONS_BY_CODE.get(code)
                if stn:
                    d1 = haversine_distance(orig_stn.lat, orig_stn.lon, stn.lat, stn.lon)
                    d2 = haversine_distance(stn.lat, stn.lon, dest_stn.lat, dest_stn.lon)
                    selected.append(
                        CorridorHub(
                            station_code=stn.code,
                            station_name=stn.name,
                            city=stn.city,
                            state=stn.state,
                            detour_ratio=round((d1 + d2) / direct_km, 3),
                            total_km=round(d1 + d2, 1),
                            corridor_tier="SECONDARY",
                            is_detour=True
                        )
                    )
            if len(selected) >= max_hubs:
                break

    return selected


# Big railway junctions where many long-distance trains stop, so a change of train is
# realistic. Used to plan journeys with two or more changes, where a small junction on the
# straight line between two cities rarely has a confirmed onward seat.
RAIL_HUBS = (
    "NDLS UMB LDH JAT ASR MB BE SRE ALJN TDL AGC MTJ GWL JHS BINA BPL ET NGP KTE JBP "
    "CNB LKO LJN PRYJ DDU BSB GKP PNBE PPTA GAYA DHN ASN HWH KGP TATA RNC BBS KUR VSKP "
    "BZA RJY GNT NLR OGL SC KCG KZJ WADI SUR DD PUNE CSMT BCT LTT KYN NK BSL AK BRC ADI ST "
    "RTM KOTA NAD UJN JP AII ABR JU BKN BTI R DURG BSP ROU SBP MAS ARK KPD JTJ SA ED CBE "
    "TPJ MDU TEN TVC ERS SRR CLT MAO SBC YPR UBL GTL RU KRNT DMM NJP GHY KIR BGP CPR SPJ "
    "MFP HTE BJU SEE SSB GNC PNU HMH RE ROK AWB NED PRLI LUR KLBG BKSC BRC"
).split()


# The very busiest junctions: preferred when two hubs are about as direct.
TOP_HUBS = set(
    "CNB PRYJ DDU LKO BSB PNBE HWH ASN DHN BPL ET NGP JHS GWL AGC MTJ KOTA RTM BRC ADI ST BSL "
    "PUNE KYN SC BZA VSKP BBS KGP TATA R BSP MAS SA ERS SBC GTL UMB LDH ALJN TDL JP NJP GKP".split()
)


# Smaller junctions, used only as the nearest place to change for a start or destination that
# is not a big junction itself (Neemuch's trains mostly connect at Chittorgarh, for example).
FEEDER_HUBS = (
    "COR SWM BKI MTD MKN KNW GDR CGL VM TJ DG VPT QLN PGT KTYM MAJN UD KAWR MRJ GDG BAY HPT DVG "
    "ASK BGM KOP MMR JL HSR KUN JUC PTKC CDG MAU BUI GD BST KQR GMO JAJ JMP KIUL HJP DBG MLDT BWN "
    "RPH BHC CTC VZM SLO RGDA TIG JSG RIG LMG DMV NBQ NCB HW MTC UDZ TPTY MYS PAU J RMM NCJ GUNA "
    "BPQ G SHG STA INDB HRI SPN RBL"
).split()


def _nearest_junction(end, other, direct: float):
    """The nearest junction to a small station, if going through it isn't far out of the way."""
    best = None
    for code in dict.fromkeys(list(RAIL_HUBS) + FEEDER_HUBS):
        s = STATIONS_BY_CODE.get(code)
        if not s or code in (end.code, other.code) or (s.cluster_id and s.cluster_id == other.cluster_id):
            continue
        near = haversine_distance(end.lat, end.lon, s.lat, s.lon)
        rest = haversine_distance(s.lat, s.lon, other.lat, other.lon)
        if near < 25 or near > 150 or rest < 25 or near + rest > direct + max(60, 0.1 * direct):
            continue
        if best is None or near < best[0]:
            best = (near, s, near + rest)
    return best and best[1:]


def select_rail_hubs(origin_code: str, destination_code: str, max_hubs: int = 8, max_detour: float = 1.35, near_ends: bool = True) -> List[CorridorHub]:
    """Big junctions along the way, best first: a short detour, spread along the route.
    near_ends adds up to two more, one close to each end."""
    o = STATIONS_BY_CODE.get(origin_code.upper())
    d = STATIONS_BY_CODE.get(destination_code.upper())
    if not o or not d:
        return []
    direct = haversine_distance(o.lat, o.lon, d.lat, d.lon)
    if direct < 60:
        return []
    # On a short trip the useful junctions are closer in and need not be big ones.
    short = direct < 300
    nearest = max(25.0, min(80.0, 0.2 * direct))
    if short:
        max_detour = max(max_detour, 1.6)
    skip = {c for c in (o.cluster_id, d.cluster_id) if c}
    found = []
    # Junctions just inside that limit (Rewari, 75 km from Delhi) can still be where the cheap
    # trains cross, so the best one near each end is added on top of the usual list.
    closer: Dict[str, Tuple[float, CorridorHub]] = {}
    seen = set()
    for code in dict.fromkeys(list(RAIL_HUBS) + (FEEDER_HUBS if short else [])):
        s = STATIONS_BY_CODE.get(code)
        if not s or code in (o.code, d.code) or (s.cluster_id and s.cluster_id in skip):
            continue
        d1 = haversine_distance(o.lat, o.lon, s.lat, s.lon)
        d2 = haversine_distance(s.lat, s.lon, d.lat, d.lon)
        if min(d1, d2) < 0.75 * nearest or min(d1, d2) < 25:
            continue
        ratio = (d1 + d2) / direct
        if ratio > max_detour:
            continue
        rank = ratio - (0.08 if code in TOP_HUBS else 0)
        key = s.cluster_id or s.city.lower()
        if key in seen:
            continue
        hub = CorridorHub(s.code, s.name, s.city, s.state, round(ratio, 3), round(d1 + d2, 1),
                          "PRIMARY" if ratio <= 1.15 else "SECONDARY", ratio > 1.3)
        if min(d1, d2) < nearest:
            side = "start" if d1 < d2 else "end"
            if side not in closer or rank < closer[side][0]:
                closer[side] = (rank, hub)
            continue
        seen.add(key)
        found.append((d1 / (d1 + d2), rank, hub))
    # Spread hubs along the route: the best one in each stretch first, then the next best.
    found.sort(key=lambda x: x[1])
    picked: List[CorridorHub] = []
    bins = set()
    for prog, _rank, h in found:
        b = min(int(prog * max_hubs), max_hubs - 1)
        if b not in bins:
            bins.add(b)
            picked.append(h)
    for _prog, _rank, h in found:
        if len(picked) >= max_hubs:
            break
        if h not in picked:
            picked.append(h)
    picked = picked[:max_hubs]
    extra = []
    for end, other in ((o, d), (d, o)):
        if end.cluster_id or end.code in RAIL_HUBS:
            continue
        hit = _nearest_junction(end, other, direct)
        if hit and hit[0].code not in [h.station_code for h in picked + extra]:
            s, km = hit
            extra.append(CorridorHub(s.code, s.name, s.city, s.state, round(km / direct, 3), round(km, 1), "PRIMARY", False))
    listed = extra + picked[:max(0, max_hubs - len(extra))]
    if not near_ends:
        return listed
    towns = {h.city.lower() for h in listed}
    return listed + [h for _rank, h in closer.values() if h.city.lower() not in towns]


def select_change_stations(origin_code: str, destination_code: str) -> List[CorridorHub]:
    """Where to look for a change of train: up to 8 big junctions spread along the way, plus up
    to 6 junctions nearest the straight line."""
    picked = select_rail_hubs(origin_code, destination_code, max_hubs=8)
    codes = {h.station_code for h in picked}
    # That list pads itself with far-off junctions (Bhopal for Surat to Mumbai): leave those out.
    near = [h for h in select_corridor_hubs(origin_code, destination_code, max_hubs=6) if h.detour_ratio <= 2]
    return picked + [h for h in near if h.station_code not in codes]
