from math import radians, sin, cos, asin, sqrt
from boto3.dynamodb.conditions import Key

from functions.db import table
from functions.responses import json_response
from functions.towns import normalize_town


ALLOWED_RADII = {10, 20, 30, 50}


def get_all_chargers():
    """Preuzima sve zapise iz svih Scan stranica."""
    items, scanned, request = [], 0, {}
    while True:
        result = table.scan(**request)
        items.extend(result.get("Items", []))
        scanned += result.get("ScannedCount", 0)
        last_key = result.get("LastEvaluatedKey")
        if not last_key:
            break
        request = {"ExclusiveStartKey": last_key}
    return items, scanned


def get_town_chargers(town):
    """Preuzima sve zapise grada iz svih Query stranica."""
    items, scanned = [], 0
    request = {
        "IndexName": "TownIndex",
        "KeyConditionExpression": Key("town").eq(town),
    }
    while True:
        result = table.query(**request)
        items.extend(result.get("Items", []))
        scanned += result.get("ScannedCount", 0)
        last_key = result.get("LastEvaluatedKey")
        if not last_key:
            break
        request["ExclusiveStartKey"] = last_key
    return items, scanned


def filter_by_min_points(items, min_points):
    if min_points == 0:
        return items
    filtered = []
    for item in items:
        try:
            if int(item.get("numberOfPoints")) >= min_points:
                filtered.append(item)
        except (TypeError, ValueError, OverflowError):
            continue
    return filtered


def distance_km(lat1, lon1, lat2, lon2):
    lat1, lon1, lat2, lon2 = map(radians, (lat1, lon1, lat2, lon2))
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 6371.0088 * 2 * asin(sqrt(h))


def nearby_chargers(items, latitude, longitude, radius):
    results = []
    for item in items:
        try:
            lat, lon = float(item["latitude"]), float(item["longitude"])
            if not (-90 <= lat <= 90 and -180 <= lon <= 180):
                continue
            distance = distance_km(latitude, longitude, lat, lon)
            if distance <= radius:
                result = dict(item)
                result["distanceKm"] = round(distance, 3)
                results.append(result)
        except (KeyError, TypeError, ValueError, OverflowError):
            continue
    return sorted(results, key=lambda item: item["distanceKm"])


def handler(event, context):
    params = event.get("queryStringParameters") or {}
    try:
        min_points = int(params.get("minPoints") or 0)
        if min_points < 0:
            raise ValueError
    except (TypeError, ValueError):
        return json_response(400, {"error": "minPoints mora biti nenegativan ceo broj."})

    if params.get("all", "").lower() == "true":
        items, scanned = get_all_chargers()
    elif params.get("town"):
        town = normalize_town(params.get("town"))
        if not town:
            return json_response(400, {"error": "Naziv grada nije ispravan."})
        items, scanned = get_town_chargers(town)
    elif all(key in params for key in ("lat", "lon", "radius")):
        try:
            latitude, longitude = float(params["lat"]), float(params["lon"])
            radius = int(params["radius"])
            if not (-90 <= latitude <= 90 and -180 <= longitude <= 180):
                raise ValueError
            if radius not in ALLOWED_RADII:
                raise ValueError
        except (TypeError, ValueError, OverflowError):
            return json_response(400, {
                "error": "Koordinate nisu ispravne; poluprečnik mora biti 10, 20, 30 ili 50 km."
            })
        items, scanned = get_all_chargers()
        items = filter_by_min_points(items, min_points)
        results = nearby_chargers(items, latitude, longitude, radius)
        return json_response(200, {
            "chargers": results,
            "count": len(results),
            "scanned": scanned,
            "radiusKm": radius,
            "center": {"latitude": latitude, "longitude": longitude},
        })
    else:
        return json_response(400, {"error": "Dodajte ?town=<grad>, ?all=true ili ?lat=...&lon=...&radius=... ."})

    filtered = filter_by_min_points(items, min_points)
    return json_response(200, {
        "chargers": filtered,
        "count": len(filtered),
        "scanned": scanned,
    })
