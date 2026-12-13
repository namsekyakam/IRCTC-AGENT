"""
The cities and city pairs that get their own route page (/trains/delhi-to-patna).

Each city is searched from one main station. The search itself already looks at the
other stations of the same city (for example Old Delhi and Hazrat Nizamuddin for Delhi),
so one code per city is enough.

Only pairs that have a saved snapshot in data/route_snapshots.json.gz are published:
a page with no trains on it would not help anyone.
"""

from typing import Dict, List, NamedTuple, Optional, Tuple


class City(NamedTuple):
    slug: str
    name: str
    code: str
    state: str


_CITY_ROWS = [
    ("delhi", "Delhi", "NDLS", "Delhi"),
    ("mumbai", "Mumbai", "CSMT", "Maharashtra"),
    ("kolkata", "Kolkata", "HWH", "West Bengal"),
    ("chennai", "Chennai", "MAS", "Tamil Nadu"),
    ("bengaluru", "Bengaluru", "SBC", "Karnataka"),
    ("hyderabad", "Hyderabad", "SC", "Telangana"),
    ("ahmedabad", "Ahmedabad", "ADI", "Gujarat"),
    ("pune", "Pune", "PUNE", "Maharashtra"),
    ("jaipur", "Jaipur", "JP", "Rajasthan"),
    ("lucknow", "Lucknow", "LKO", "Uttar Pradesh"),
    ("patna", "Patna", "PNBE", "Bihar"),
    ("varanasi", "Varanasi", "BSB", "Uttar Pradesh"),
    ("prayagraj", "Prayagraj", "PRYJ", "Uttar Pradesh"),
    ("kanpur", "Kanpur", "CNB", "Uttar Pradesh"),
    ("agra", "Agra", "AGC", "Uttar Pradesh"),
    ("bhopal", "Bhopal", "BPL", "Madhya Pradesh"),
    ("indore", "Indore", "INDB", "Madhya Pradesh"),
    ("nagpur", "Nagpur", "NGP", "Maharashtra"),
    ("surat", "Surat", "ST", "Gujarat"),
    ("vadodara", "Vadodara", "BRC", "Gujarat"),
    ("jodhpur", "Jodhpur", "JU", "Rajasthan"),
    ("udaipur", "Udaipur", "UDZ", "Rajasthan"),
    ("ajmer", "Ajmer", "AII", "Rajasthan"),
    ("kota", "Kota", "KOTA", "Rajasthan"),
    ("chittorgarh", "Chittorgarh", "COR", "Rajasthan"),
    ("bikaner", "Bikaner", "BKN", "Rajasthan"),
    ("amritsar", "Amritsar", "ASR", "Punjab"),
    ("chandigarh", "Chandigarh", "CDG", "Chandigarh"),
    ("jammu", "Jammu", "JAT", "Jammu and Kashmir"),
    ("dehradun", "Dehradun", "DDN", "Uttarakhand"),
    ("haridwar", "Haridwar", "HW", "Uttarakhand"),
    ("gorakhpur", "Gorakhpur", "GKP", "Uttar Pradesh"),
    ("guwahati", "Guwahati", "GHY", "Assam"),
    ("bhubaneswar", "Bhubaneswar", "BBS", "Odisha"),
    ("puri", "Puri", "PURI", "Odisha"),
    ("visakhapatnam", "Visakhapatnam", "VSKP", "Andhra Pradesh"),
    ("vijayawada", "Vijayawada", "BZA", "Andhra Pradesh"),
    ("thiruvananthapuram", "Thiruvananthapuram", "TVC", "Kerala"),
    ("kochi", "Kochi (Ernakulam)", "ERS", "Kerala"),
    ("coimbatore", "Coimbatore", "CBE", "Tamil Nadu"),
    ("madurai", "Madurai", "MDU", "Tamil Nadu"),
    ("mangaluru", "Mangaluru", "MAQ", "Karnataka"),
    ("goa", "Goa (Madgaon)", "MAO", "Goa"),
    ("raipur", "Raipur", "R", "Chhattisgarh"),
    ("ranchi", "Ranchi", "RNC", "Jharkhand"),
    ("dhanbad", "Dhanbad", "DHN", "Jharkhand"),
    ("gaya", "Gaya", "GAYA", "Bihar"),
    ("darbhanga", "Darbhanga", "DBG", "Bihar"),
    ("muzaffarpur", "Muzaffarpur", "MFP", "Bihar"),
    ("bhagalpur", "Bhagalpur", "BGP", "Bihar"),
    ("jabalpur", "Jabalpur", "JBP", "Madhya Pradesh"),
    ("gwalior", "Gwalior", "GWL", "Madhya Pradesh"),
    ("ujjain", "Ujjain", "UJN", "Madhya Pradesh"),
    ("nashik", "Nashik", "NK", "Maharashtra"),
    ("tirupati", "Tirupati", "TPTY", "Andhra Pradesh"),
]

CITIES: Dict[str, City] = {r[0]: City(*r) for r in _CITY_ROWS}
CITY_BY_CODE: Dict[str, City] = {c.code: c for c in CITIES.values()}

# Busy corridors, written once per pair; both directions get a page.
_PAIR_LINES = """
delhi: mumbai kolkata chennai bengaluru hyderabad ahmedabad pune jaipur lucknow patna varanasi prayagraj kanpur agra bhopal indore nagpur jodhpur udaipur ajmer kota chittorgarh bikaner amritsar chandigarh jammu dehradun haridwar gorakhpur guwahati bhubaneswar puri thiruvananthapuram kochi goa raipur ranchi dhanbad gaya darbhanga muzaffarpur bhagalpur jabalpur gwalior ujjain surat vadodara visakhapatnam
mumbai: kolkata chennai bengaluru hyderabad ahmedabad pune jaipur lucknow patna varanasi prayagraj kanpur gorakhpur goa nagpur indore bhopal surat vadodara jodhpur udaipur kochi thiruvananthapuram mangaluru guwahati darbhanga amritsar nashik jabalpur raipur
kolkata: chennai bengaluru hyderabad patna puri bhubaneswar guwahati varanasi ranchi dhanbad gaya visakhapatnam ahmedabad pune lucknow jaipur
chennai: bengaluru hyderabad coimbatore madurai thiruvananthapuram kochi vijayawada visakhapatnam mangaluru bhubaneswar patna ahmedabad pune tirupati
bengaluru: hyderabad pune kochi thiruvananthapuram coimbatore mangaluru goa vijayawada visakhapatnam patna guwahati ahmedabad jaipur tirupati
hyderabad: vijayawada visakhapatnam pune tirupati nagpur patna
ahmedabad: jaipur jodhpur udaipur surat vadodara pune patna varanasi indore gorakhpur
jaipur: jodhpur udaipur ajmer kota bikaner agra lucknow chittorgarh indore chandigarh amritsar
chittorgarh: udaipur ajmer kota indore
lucknow: patna varanasi gorakhpur kanpur prayagraj dehradun amritsar chandigarh
patna: varanasi ranchi guwahati prayagraj
pune: nagpur
nagpur: raipur
bhubaneswar: visakhapatnam
kochi: thiruvananthapuram
chandigarh: amritsar
"""


def _build_pairs() -> List[Tuple[str, str]]:
    pairs: List[Tuple[str, str]] = []
    seen = set()
    for line in _PAIR_LINES.strip().splitlines():
        a, rest = line.split(":")
        a = a.strip()
        for b in rest.split():
            for x, y in ((a, b), (b, a)):
                if (x, y) not in seen and x in CITIES and y in CITIES:
                    seen.add((x, y))
                    pairs.append((x, y))
    return pairs


ALL_PAIRS: List[Tuple[str, str]] = _build_pairs()


def route_slug(a: str, b: str) -> str:
    return f"{a}-to-{b}"


def parse_route_slug(slug: str) -> Optional[Tuple[str, str]]:
    if "-to-" not in slug:
        return None
    a, b = slug.split("-to-", 1)
    if a in CITIES and b in CITIES and a != b:
        return a, b
    return None
