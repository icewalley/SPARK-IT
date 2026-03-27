"""
Phase 2 - TDOA (Time Difference of Arrival) 
Simulates the geospatial location resolution logic inside the mesh network.
"""
import numpy as np

# Speed of sound in air (m/s) at approx 20 degrees Celsius
SPEED_OF_SOUND = 343.0 

def calculate_time_off_arrival(src_coord: tuple, node_coord: tuple) -> float:
    """
    Calculates absolute time of arrival from a sound source to a node based on distance.
    Args:
        src_coord: (x, y) tuple representing threat coordinate in meters relative to center.
        node_coord: (x, y) tuple representing sensor node coordinate.
    """
    # Strict Euclidian distance
    dist = np.sqrt((src_coord[0] - node_coord[0])**2 + (src_coord[1] - node_coord[1])**2)
    return dist / SPEED_OF_SOUND

def generate_tdoa_vectors(threat_coord: tuple, node_coords: dict) -> list:
    """
    Simulates the delta times between the cluster head receiving the sound 
    and the other nodes receiving it.
    Args:
        threat_coord: (x, y) of the simulated threat
        node_coords: Dictionary of node_id -> (x, y) coordinates
    Returns:
        A list of dicts representing the highly compressed TDOA vectors for the MQTT upload.
    """
    # Assume the first node in the dictionary is the reference node (Cluster Head)
    node_ids = list(node_coords.keys())
    if not node_ids:
        return []
        
    ref_node = node_ids[0]
    ref_toa = calculate_time_off_arrival(threat_coord, node_coords[ref_node])
    
    tdoa_vectors = []
    
    for node_id, coord in node_coords.items():
        if node_id == ref_node:
            continue
            
        node_toa = calculate_time_off_arrival(threat_coord, coord)
        # Add a tiny bit of jitter to simulate real-world clock synchronization
        # inaccuracies (+- 0.5 milliseconds) across the wireless mesh
        jitter = np.random.normal(0, 0.0005)
        delta_t = (node_toa - ref_toa) + jitter
        
        tdoa_vectors.append({
            "n": node_id[-4:], # Only send last 4 chars of node ID to save bandwidth
            "dt": round(delta_t, 5) # Compress decimal precision for satellite backhaul
        })
        
    return tdoa_vectors

if __name__ == "__main__":
    coords = {
        "node_alpha": (0, 0),
        "node_bravo": (10, 0),
        "node_charlie": (0, 10)
    }
    threat = (5, 5)
    vectors = generate_tdoa_vectors(threat, coords)
    print("Simulated TDOA Vectors:", vectors)
