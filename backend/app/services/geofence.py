"""Geo-fence Utility"""

import math


def calculate_distance(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """
    Calculate distance between two GPS coordinates using Haversine formula
    
    Args:
        lat1, lng1: First coordinate
        lat2, lng2: Second coordinate
        
    Returns:
        Distance in meters
    """
    # Earth radius in meters
    R = 6371000
    
    # Convert to radians
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    delta_phi = math.radians(lat2 - lat1)
    delta_lambda = math.radians(lng2 - lng1)
    
    # Haversine formula
    a = math.sin(delta_phi / 2) ** 2 + \
        math.cos(phi1) * math.cos(phi2) * \
        math.sin(delta_lambda / 2) ** 2
    
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    
    distance = R * c
    
    return distance


def is_within_geofence(
    student_lat: float,
    student_lng: float,
    session_lat: float,
    session_lng: float,
    radius_meters: float
) -> bool:
    """
    Check if student is within geo-fence radius of session location
    
    Args:
        student_lat, student_lng: Student's GPS coordinates
        session_lat, session_lng: Session's GPS coordinates
        radius_meters: Geo-fence radius in meters
        
    Returns:
        True if within radius, False otherwise
    """
    distance = calculate_distance(student_lat, student_lng, session_lat, session_lng)
    return distance <= radius_meters
