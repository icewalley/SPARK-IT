"""
Phase 2/6 - Satellite MQTT Gateway Simulation
Simulates the highly constrained periodic transmission of clustered mesh alerts.
"""
import time
import json
import datetime
import paho.mqtt.client as mqtt
from mesh_cluster import MeshCluster, MeshNode
from tdoa_math import generate_tdoa_vectors
from acoustic_dsp import process_microphone_reading

BROKER_HOST = "127.0.0.1"
BROKER_PORT = 1883
TOPIC_BASE = "mesh/uplink/cluster/"

def simulate_cluster_event(cluster: MeshCluster, threat_type: str = "none"):
    """
    Run the full Phase 2 & 6 simulation pipeline and generate the final payload.
    """
    ch_id = cluster.cluster_head_id
    if not ch_id:
        return None
        
    active_coords = cluster.get_active_node_coordinates()
    threat_present = threat_type != "none"
    
    # Offset coordinates dynamically based on type to verify dashboard reacts correctly
    if threat_type == "multirotor":
        threat_coord = (5.0, 5.0)
    elif threat_type == "shahed":
        threat_coord = (-8.0, 12.0)
    else:
        threat_coord = (0.0, 0.0)
    
    tdoa_vecs = generate_tdoa_vectors(threat_coord, active_coords) if threat_present else []
    audio_signature = process_microphone_reading(threat_type) if threat_present else ""
    
    ch_node = cluster.nodes[ch_id]
    
    payload = {
        "c_id": cluster.cluster_id,
        "ts": datetime.datetime.utcnow().isoformat() + "Z",
        "alert": 1 if threat_present else 0,
        "conf": 0.98 if threat_present else 0.0,
        "vec": tdoa_vecs,
        "snd": audio_signature,
        "h": {
            "b": round(ch_node.battery, 3),
            "l": round(ch_node.uplink_quality, 3)
        }
    }
    
    cluster.simulate_battery_drain()
    return payload

def run_simulation_loop():
    print("--- Initializing EUDIS Mesh Simulation (Including Shahed-136 Profile) ---")
    cluster = MeshCluster("gamma-9")
    cluster.add_node(MeshNode("n_alpha_1", 1.0, (0,0)))
    cluster.add_node(MeshNode("n_bravo_2", 0.9, (10,0)))
    cluster.add_node(MeshNode("n_charlie_3", 0.85, (0,10)))
    
    cluster.elect_cluster_head()
    
    print("\n[SIMULATION] Generating Baseline Payload (No Threat)...")
    payload1 = simulate_cluster_event(cluster, threat_type="none")
    
    print("\n[SIMULATION] Generating Payload (Multirotor)...")
    payload2 = simulate_cluster_event(cluster, threat_type="multirotor")
    
    print("\n[SIMULATION] Generating Payload (Shahed/Geran 2-Stroke Boxermotor)...")
    payload3 = simulate_cluster_event(cluster, threat_type="shahed")
    print(f"Payload Size: {len(json.dumps(payload3))} bytes")
    
    # Connect and Publish test sequence
    try:
        mqtt_client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    except AttributeError:
        mqtt_client = mqtt.Client()
        
    try:
        mqtt_client.connect(BROKER_HOST, BROKER_PORT)
        mqtt_client.publish(f"{TOPIC_BASE}{cluster.cluster_id}", json.dumps(payload1))
        time.sleep(1)
        mqtt_client.publish(f"{TOPIC_BASE}{cluster.cluster_id}", json.dumps(payload2))
        time.sleep(2)
        mqtt_client.publish(f"{TOPIC_BASE}{cluster.cluster_id}", json.dumps(payload3))
        print("\nTest sequence successfully published to EMQX router!")
    except Exception as e:
        print("MQTT network currently offline. Payload generated successfully locally:", e)

if __name__ == "__main__":
    run_simulation_loop()
