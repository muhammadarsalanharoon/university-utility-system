"""Face Recognition Service"""

import json
from typing import List, Optional

try:
    import face_recognition
    import numpy as np
    import cv2
    HAS_FACE_REC = True
except ImportError:
    HAS_FACE_REC = False
    # Define dummy numpy if needed for type hints, but usually not necessary for execution if HAS_FACE_REC is checked


from app.config import settings


def encode_face(image_bytes: bytes) -> Optional[str]:
    """
    Encode a face from image bytes into 128-point encoding
    
    Args:
        image_bytes: Image file bytes
        
    Returns:
        JSON string of face encoding or None if no face detected
    """
    if not HAS_FACE_REC:
        return None
    # Convert bytes to numpy array
    nparr = np.frombuffer(image_bytes, np.uint8)
    image = cv2.imdecode(nparr, cv2.IMREAD_COLOR)
    
    # Convert BGR to RGB (OpenCV uses BGR, face_recognition uses RGB)
    rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
    
    # Detect faces
    face_locations = face_recognition.face_locations(rgb_image, model=settings.FACE_ENCODING_MODEL)
    
    if not face_locations:
        return None
    
    # Get face encodings (use first face if multiple detected)
    face_encodings = face_recognition.face_encodings(rgb_image, face_locations)
    
    if not face_encodings:
        return None
    
    # Convert numpy array to list and then to JSON string
    encoding_list = face_encodings[0].tolist()
    return json.dumps(encoding_list)


def compare_faces(known_encoding_json: str, unknown_image_bytes: bytes) -> bool:
    """
    Compare a known face encoding with an unknown face image
    
    Args:
        known_encoding_json: JSON string of known face encoding
        unknown_image_bytes: Image bytes of unknown face
        
    Returns:
        True if faces match, False otherwise
    """
    if not HAS_FACE_REC:
        return False
    # Decode known encoding
    known_encoding = np.array(json.loads(known_encoding_json))
    
    # Encode unknown face
    unknown_encoding_json = encode_face(unknown_image_bytes)
    
    if unknown_encoding_json is None:
        return False
    
    unknown_encoding = np.array(json.loads(unknown_encoding_json))
    
    # Compare faces
    results = face_recognition.compare_faces(
        [known_encoding],
        unknown_encoding,
        tolerance=settings.FACE_RECOGNITION_TOLERANCE
    )
    
    return results[0] if results else False


def find_matching_user(unknown_image_bytes: bytes, user_encodings: List[tuple]) -> Optional[int]:
    """
    Find matching user from a list of known encodings
    
    Args:
        unknown_image_bytes: Image bytes of unknown face
        user_encodings: List of tuples (user_id, encoding_json)
        
    Returns:
        User ID if match found, None otherwise
    """
    unknown_encoding_json = encode_face(unknown_image_bytes)
    
    if unknown_encoding_json is None:
        return None
    
    unknown_encoding = np.array(json.loads(unknown_encoding_json))
    
    # Prepare known encodings
    known_encodings = []
    user_ids = []
    
    for user_id, encoding_json in user_encodings:
        if encoding_json:
            known_encodings.append(np.array(json.loads(encoding_json)))
            user_ids.append(user_id)
    
    if not known_encodings:
        return None
    
    # Compare with all known faces
    results = face_recognition.compare_faces(
        known_encodings,
        unknown_encoding,
        tolerance=settings.FACE_RECOGNITION_TOLERANCE
    )
    
    # Return first match
    for i, match in enumerate(results):
        if match:
            return user_ids[i]
    
    return None
