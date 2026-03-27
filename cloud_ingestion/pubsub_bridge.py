"""
Phase 3 - EMQX to GCP Pub/Sub Bridge
Listens to the EMQX validated topic and bridges the payload into the simulated GCP Pub/Sub tier.
"""
import os
import paho.mqtt.client as mqtt
from google.cloud import pubsub_v1

# Bind to GCP Emulator
os.environ["PUBSUB_EMULATOR_HOST"] = "127.0.0.1:8085"
PROJECT_ID = "eudis-mesh-hackathon"
TOPIC_ID = "mesh-telemetry-validated"

# Broker config (EMQX)
MQTT_BROKER = "127.0.0.1"
MQTT_PORT = 1883
MQTT_TOPIC = "mesh/validated" # Topic republished by EMQX Rule Engine

def on_connect(client, userdata, flags, reason_code, properties=None):
    if reason_code == 0:
        print(f"[SUCCESS] Connected to EMQX Gateway.")
        client.subscribe(MQTT_TOPIC)
        print(f"[INFO] Bridging EMQX topic '{MQTT_TOPIC}' -> GCP Pub/Sub '{TOPIC_ID}'")
    else:
        print(f"[ERROR] Failed to connect. Code: {reason_code}")

def on_message(client, userdata, msg):
    payload_str = msg.payload.decode('utf-8')
    print(f"\n[BRIDGE] Received validated payload from EMQX: {payload_str[:50]}...")
    
    # Forward to GCP Pub/Sub Emulator
    try:
        publisher = pubsub_v1.PublisherClient()
        topic_path = publisher.topic_path(PROJECT_ID, TOPIC_ID)
        
        data_bytes = payload_str.encode("utf-8")
        future = publisher.publish(topic_path, data=data_bytes)
        pubsub_msg_id = future.result()
        print(f"[SUCCESS] Routed to GCP Pub/Sub. Message ID: {pubsub_msg_id}")
    except Exception as e:
        print(f"[ERROR] GCP Pub/Sub publish failed: {e}")

if __name__ == "__main__":
    print("--- Starting EMQX -> GCP Pub/Sub Bridge ---")
    try:
        # Use v5 or v2 depending on paho-mqtt version installed
        mqtt_client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    except AttributeError:
        mqtt_client = mqtt.Client()
        
    mqtt_client.on_connect = on_connect
    mqtt_client.on_message = on_message
    
    try:
        mqtt_client.connect(MQTT_BROKER, MQTT_PORT, 60)
        mqtt_client.loop_forever()
    except KeyboardInterrupt:
        print("Shutting down bridge.")
    except Exception as e:
        print(f"Connection error: {e}")
