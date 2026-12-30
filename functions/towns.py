import unicodedata
from math import radians, sin, cos, asin, sqrt

CYRILLIC_TO_LATIN = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "ђ": "dj", "е": "e",
    "ж": "z", "з": "z", "и": "i", "ј": "j", "к": "k", "л": "l", "љ": "lj",
    "м": "m", "н": "n", "њ": "nj", "о": "o", "п": "p", "р": "r", "с": "s",
    "т": "t", "ћ": "c", "у": "u", "ф": "f", "х": "h", "ц": "c", "ч": "c",
    "џ": "dz", "ш": "s", "đ": "dj",
}
NOISE_WORDS = ("urban municipality", "municipality", "gradska opstina")
TOWN_ALIASES = {"belgrade": "beograd", "belgrad": "beograd"}
BELGRADE_POSTCODE_PREFIX = "11"

# Veći gradovi u Srbiji; koriste se samo kada OCM ne navede grad.
MAJOR_CITIES = {
    "beograd": (44.8176, 20.4633),
    "novi sad": (45.2671, 19.8335),
    "nis": (43.3209, 21.8958),
    "kragujevac": (44.0128, 20.9114),
    "subotica": (46.1000, 19.6650),
    "zrenjanin": (45.3833, 20.3819),
    "pancevo": (44.8708, 20.6403),
    "cacak": (43.8914, 20.3497),
    "kraljevo": (43.7234, 20.6870),
    "uzice": (43.8554, 19.8425),
    "smederevo": (44.6644, 20.9270),
    "leskovac": (42.9981, 21.9460),
    "vranje": (42.5514, 21.9000),
    "valjevo": (44.2751, 19.8980),
    "sabac": (44.7467, 19.6900),
}


def normalize_town(text):
    text = (text or "").strip().lower()
    text = "".join(CYRILLIC_TO_LATIN.get(c, c) for c in text)
    text = "".join(c for c in unicodedata.normalize("NFKD", text)
                   if not unicodedata.combining(c))
    for word in NOISE_WORDS:
        text = text.replace(word, "")
    text = " ".join(text.split())
    return TOWN_ALIASES.get(text, text)


def to_latin(text):
    if not text:
        return ""
    converted = []
    for char in str(text):
        replacement = CYRILLIC_TO_LATIN.get(char.lower(), char)
        if char.isupper():
            replacement = replacement.capitalize()
        converted.append(replacement)
    return "".join(converted)


def _distance_km(a, b):
    lat1, lon1 = map(radians, a)
    lat2, lon2 = map(radians, b)
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 6371.0088 * 2 * asin(sqrt(h))


def town_from_address(address):
    town = normalize_town(address.get("Town"))
    if town:
        return town

    postcode = str(address.get("Postcode") or "").strip()
    if postcode.startswith(BELGRADE_POSTCODE_PREFIX):
        return "beograd"

    lat, lon = address.get("Latitude"), address.get("Longitude")
    try:
        point = (float(lat), float(lon))
        if not (-90 <= point[0] <= 90 and -180 <= point[1] <= 180):
            return ""
    except (TypeError, ValueError):
        return ""

    return min(MAJOR_CITIES, key=lambda city: _distance_km(point, MAJOR_CITIES[city]))
