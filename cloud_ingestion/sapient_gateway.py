import struct
import json
import time
import random
import paho.mqtt.client as mqtt
from datetime import datetime, timezone

# ---------------------------------------------------------
# EUDIS Drone Mesh -> SAPIENT Interoperability Gateway
# ---------------------------------------------------------
# DESCRIPTION:
# This script acts as a LoRa/BLE Gateway that sits between the 
# physical ESP32 Edge Nodes (C++) and the central Command & Control (C2).
# It catches the 17-byte raw binary structs emitted by the microcontrollers
# and inflates them into bulky, standard NATO SAPIENT JSON formats.
# ---------------------------------------------------------

BROKER_ADDRESS = "127.0.0.1" # Using the local EMQX broker created earlier
BROKER_PORT = 1883
MESH_INGESTION_TOPIC = "eudis/mesh/raw_structs"
SAPIENT_OUTPUT_TOPIC = "sapient/detection/report"

# The C++ ESP32 Struct Definition matches this unpack format
# uint32_t threat_id (4 bytes)
# uint8_t  threat_class_enum (1 byte)
# float    tonal_ratio_score (4 bytes)
# float    doppler_variance (4 bytes)
# uint32_t timestamp_ms (4 bytes)
# TOTAL = 17 bytes
STRUCT_FORMAT = '<IBffI'  # Little Endian, unsigned int, unsigned char, float, float, unsigned int

class SapientGateway:
    def __init__(self):
        self.client = mqtt.Client("Sapient_Translator_Node")
        self.client.on_connect = self.on_connect
        self.client.on_message = self.on_message
        self.report_counter = 0

    def connect(self):
        try:
            self.client.connect(BROKER_ADDRESS, BROKER_PORT, 60)
            print(f"[+] SAPIENT Gateway connected to broker {BROKER_ADDRESS}:{BROKER_PORT}")
            self.client.loop_start()
        except Exception as e:
            print(f"[!] Critical MQTT failure: {e}")

    def on_connect(self, client, userdata, flags, rc):
        print(f"[+] Subscribing to raw ESP32 struct ingestion: {MESH_INGESTION_TOPIC}")
        client.subscribe(MESH_INGESTION_TOPIC)

    def on_message(self, client, userdata, msg):
        try:
            # 1. Catch the raw bytes from the ESP32 (simulated or real over MQTT/BLE)
            raw_bytes = msg.payload
            
            if len(raw_bytes) != 17:
                print(f"[-] Malformed packet received. Expected 17, got {len(raw_bytes)} bytes.")
                return

            # 2. Unpack C-Struct directly into Python variables
            threat_id, class_enum, tonal_score, doppler_var, timestamp_ms = struct.unpack(STRUCT_FORMAT, raw_bytes)
            
            print(f"[DEBUG] Struct Unpacked -> ID:{threat_id} CLS:{class_enum} Score:{tonal_score:.2f} Dop:{doppler_var:.2f}")

            # 3. Inflate into UK MoD / NATO SAPIENT standard format
            self.generate_and_publish_sapient(threat_id, class_enum, tonal_score, doppler_var, timestamp_ms)

        except Exception as e:
            print(f"[!] Struct unpacking failure: {e}")

    def get_class_string(self, enum_val):
        if enum_val == 1: return "Heavy-ICE-UAV"
        if enum_val == 2: return "COTS-Hover-UAV"
        if enum_val == 3: return "Agile-FPV-UAV"
        return "Unknown-UAV"

    def generate_and_publish_sapient(self, t_id, t_class, score, dop, ts_ms):
        self.report_counter += 1
        curr_time = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.%f")[:-3] + "Z"

        # SAPIENT v2 (Autonomous Sensor Module - ASM) DetectionReport Format
        sapient_payload = {
            "DetectionReport": {
                "reportID": self.report_counter,
                "sourceID": "EUDIS_Acoustic_Node_Trondheim_01",
                "timestamp": curr_time,
                "state": "Active",
                "object": {
                    "objectID": t_id,
                    "type": "UAV",
                    "confidence": min(float(score) * 2.0, 1.0), # Normalize ESP32 score loosely to 0-1.0 confidence
                    "behaviour": {
                        "class": self.get_class_string(t_class),
                        "custom_doppler_metric": float(f"{dop:.2f}")
                    }
                },
                "location": {
                    "type": "Point",
                    # Example hardcoded sensor location (Triangulation happens later in C2, SAPIENT nodes report their local perspective)
                    "coordinates": [10.4020, 63.4190, 5.0], 
                    "uncertaintyRadius": 250.0 
                }
            }
        }

        # Convert to bulky JSON
        json_output = json.dumps(sapient_payload, indent=2)
        
        # 4. Push to standard C2 Network
        self.client.publish(SAPIENT_OUTPUT_TOPIC, json_output)
        
        print("\n[+] ---- SAPIENT REPORT GENERATED ----")
        print(f"    Topic: {SAPIENT_OUTPUT_TOPIC}")
        print(f"    Target: {self.get_class_string(t_class)}")
        print("--------------------------------------\n")

# --- SIMULATOR FOR HACKATHON TESTING ---
# This block runs locally to fake an ESP32 sending raw bytes 
# so we can see the SAPIENT converter work without real hardware.
def run_esp32_simulator(gateway):
    print("\n[*] Starting Mock ESP32 Struct Injector...")
    print("[*] (Press CTRL+C to stop)")
    time.sleep(2)
    
    mock_client = mqtt.Client("ESP32_Mock_Hardware")
    mock_client.connect(BROKER_ADDRESS, BROKER_PORT)
    
    try:
        while True:
            # Fake DSP detection logic randomly choosing a class
            mock_id = random.randint(100000, 999999)
            mock_class = random.choices([1, 2, 3], weights=[0.2, 0.4, 0.4])[0]
            mock_score = random.uniform(0.15, 0.45)
            mock_doppler = random.uniform(0.1, 5.0) if mock_class == 3 else random.uniform(0.01, 0.4)
            mock_ts = int(time.time() * 1000)

            # Pack it strictly into the 17-byte C-Struct representation
            # This perfectly emulates the C++ pointer cast over Bluetooth
            raw_struct = struct.pack(STRUCT_FORMAT, mock_id, mock_class, mock_score, mock_doppler, mock_ts)

            # Publish raw bytes
            mock_client.publish(MESH_INGESTION_TOPIC, raw_struct)
            
            time.sleep(random.uniform(3.0, 8.0)) # Ping SAPIENT occasionally
            
    except KeyboardInterrupt:
        print("\n[!] Stopping Simulator.")

if __name__ == "__main__":
    gateway = SapientGateway()
    gateway.connect()
    
    # Run the simulator thread to demonstrate the protocol bridge!
    run_esp32_simulator(gateway)
