# Phase 3 - EMQX Rule Engine Configuration

Because deploying raw MQTT into GCP Pub/Sub directly from satellite backhaul contains security risks and bandwidth waste from anomalous or corrupted simulated signals, we utilize the **EMQX Rule Engine** to pre-filter packets globally.

## The SQL Rule

If the payload does not match the structural expectations (battery is out of bounds, alert boolean is scrambled, or the uplink quality drops too severely), the EMQX engine drops the packet entirely *before* routing it to Google Cloud Pub/Sub.

```sql
SELECT
  payload.c_id as cluster_id,
  payload.ts as timestamp,
  payload.alert as threat_detected,
  payload.conf as confidence,
  payload.vec as tdoa_vectors,
  payload.snd as acoustic_signature,
  payload.h.b as battery,
  payload.h.l as uplink_quality
FROM
  "mesh/uplink/cluster/+"
WHERE
  -- Anomalous packet filtering:
  -- 1. Threat boolean structurally sound
  -- 2. Battery percentage must be between 0 and 1
  -- 3. Uplink quality must be > 0.1 (filter extreme dropouts caused by simulated satellite horizon loss)
  (payload.alert = 0 OR payload.alert = 1) AND
  (payload.h.b >= 0.0 AND payload.h.b <= 1.0) AND
  (payload.h.l > 0.1)
```

## Bridging to GCP Pub/Sub Emulation

Within the EMQX Dashboard (`http://127.0.0.1:18083` -> Integration -> Rules), this SQL command is attached to an Action (Data Integration) that bridges directly to the GCP PubSub topic `mesh-telemetry-validated`.

*Due to hackathon physical limitations setting up the native GCP Plugin with a local Docker Emulator without exposing service keys, Phase 3 architecture defines a lightweight Python daemon (`pubsub_bridge.py`) that executes this rule locally by subscribing to `mesh/uplink/cluster/+` on the EMQX node and forwarding strictly validated entries to the local Pub/Sub Emulator at `localhost:8085`.*
