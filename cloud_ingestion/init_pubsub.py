"""
Pub/Sub Emulator Initialization
Creates the Topic and Subscription objects on the simulated GCP container layer.
"""
import os
import time
from google.cloud import pubsub_v1

# Bind strict environmental variable to the emulator container port
os.environ["PUBSUB_EMULATOR_HOST"] = "127.0.0.1:8085"

PROJECT_ID = "eudis-mesh-hackathon"
TOPIC_ID = "mesh-telemetry-validated"
SUBSCRIPTION_ID = "mesh-backend-worker"

def initialize_gcp_layer():
    print("--- Initializing Simulated GCP Pub/Sub Layer ---")
    
    publisher = pubsub_v1.PublisherClient()
    subscriber = pubsub_v1.SubscriberClient()
    
    topic_path = publisher.topic_path(PROJECT_ID, TOPIC_ID)
    sub_path = subscriber.subscription_path(PROJECT_ID, SUBSCRIPTION_ID)
    
    # 1. Create Topic
    try:
        publisher.create_topic(request={"name": topic_path})
        print(f"[SUCCESS] Created GCP Topic: {topic_path}")
    except Exception as e:
        print(f"[INFO] Topic state: {e}")

    # 2. Create Pull Subscription
    try:
        subscriber.create_subscription(request={"name": sub_path, "topic": topic_path})
        print(f"[SUCCESS] Created Pull Subscription: {sub_path}")
    except Exception as e:
        print(f"[INFO] Subscription state: {e}")

if __name__ == "__main__":
    # Add a slight delay just in case emulator is booting
    time.sleep(2)  
    initialize_gcp_layer()
