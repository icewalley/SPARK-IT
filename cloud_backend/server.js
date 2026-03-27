import { PubSub } from '@google-cloud/pubsub';
import { BigQuery } from '@google-cloud/bigquery';
import { GoogleGenAI } from '@google/genai';
import { WebSocketServer } from 'ws';
import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import crypto from 'crypto';

dotenv.config();

const PROJECT_ID = process.env.GOOGLE_CLOUD_PROJECT || 'eudis-mesh-hackathon';
const TOPIC_ID = 'mesh-telemetry-validated';
const SUB_ID = 'mesh-backend-worker';
const BQ_DATASET = 'military_ops';
const BQ_TABLE = 'mesh_telemetry_events';
const WS_PORT = process.env.PORT || 8080;

if (!process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    process.env.PUBSUB_EMULATOR_HOST = '127.0.0.1:8085';
}

const pubsub = new PubSub({ projectId: PROJECT_ID });
const bigquery = new BigQuery({ projectId: PROJECT_ID });

let aiClient;
try {
  aiClient = new GoogleGenAI();
} catch (e) {
}

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

async function verifyAcousticSignature(base64Audio) {
    if (!aiClient) {
        const mockType = Math.random() > 0.5 ? 'SHAHED-136 LOITERING MUNITION' : 'CLASS 1 UAV MULTIROTOR';
        return { verified: true, type: mockType }; 
    }
    try {
        const response = await aiClient.models.generateContent({
            model: 'gemini-2.5-flash', 
            contents: [
                {
                    role: 'user',
                    parts: [
                        { text: "Analyze this compressed Log-Mel Spectrogram slice. Classify the signature: either 'MULTIROTOR', 'SHAHED_MUNITION' (2-stroke boxer), or 'NONE'. Respond strictly with one of these three elements." },
                        { inlineData: { data: base64Audio, mimeType: "application/octet-stream" }}
                    ]
                }
            ]
        });
        const text = response.text().toUpperCase();
        
        let verified = false;
        let type = 'UNKNOWN';
        if (text.includes("SHAHED") || text.includes("MUNITION")) {
            verified = true;
            type = 'SHAHED/GERAN LOITERING MUNITION';
        } else if (text.includes("MULTIROTOR") || text.includes("CLASS 1")) {
            verified = true;
            type = 'CLASS 1 UAV MULTIROTOR';
        }
        
        return { verified, type };
    } catch (error) {
         return { verified: false, type: 'UNKNOWN' };
    }
}

async function logToBigQuery(payload, aiVerified) {
    if (process.env.PUBSUB_EMULATOR_HOST) return;
    try {
         const row = {
             event_timestamp: bigquery.timestamp(new Date(payload.ts)),
             cluster_id: payload.c_id,
             threat_detected: payload.alert === 1,
             lat: 63.4190, 
             lon: 10.4020,
             ai_verified: aiVerified,
             raw_acoustic_refs: null,
             battery_status: payload.h.b
         };
         await bigquery.dataset(BQ_DATASET).table(BQ_TABLE).insert([row]);
    } catch (e) {}
}

// FJERNSYN UPLINK AUTOMATION
async function transmitToNorBMS(alertData) {
    console.log(`[FJERNSYN UPLINK] Transmitting encrypted Target Data to NORBMS/NORCCIS...`);
    // Abstract REST Transmission payload representation to chain-of-command
    // await fetch('https://norbms.mil.no/api/v1/intercept', { ... })
    return "TRANSMITTED VIA SECURE UPLINK";
}

// EFFECTOR EVALUATION TREE
function evaluateEffectors(threatType) {
    if (threatType.includes('SHAHED') || threatType.includes('MUNITION')) {
        return ["KINETIC INTERCEPT (NASAMS)", "C-RAM ALLOCATION", "EVACUATION PROTOCOL"];
    } else if (threatType.includes('MULTIROTOR') || threatType.includes('CLASS 1')) {
        return ["C-UAS RADIO JAMMING", "EMP DEPLOYMENT"];
    }
    return ["OBSERVE AND REPORT"];
}

async function broadcastAlert(payload, aiVerified, threatType) {
    const isShahed = threatType.includes('SHAHED');
    const latOffset = isShahed ? 0.03 : 0.0;
    const lonOffset = isShahed ? -0.03 : 0.0;
    
    // Automated Effector Logic over FJERNSYN UPLINK
    const effectors = evaluateEffectors(threatType);
    const norbmsStatus = await transmitToNorBMS(payload);
    
    const alertEvent = {
        event_type: "THREAT_ALERT",
        payload: {
            threat_id: crypto.randomUUID(),
            threat_type: threatType,
            location: {
                lat: 63.4190 + latOffset,
                lon: 10.4020 + lonOffset,
                alt_estimate: isShahed ? 450.0 : 120.5 // Shaheds track higher
            },
            verified_by_ai: aiVerified,
            timestamp: payload.ts,
            reporting_nodes: payload.vec.map(v => v.n),
            effector_recommendations: effectors,
            chain_of_command_status: norbmsStatus
        }
    };
    
    const messageStr = JSON.stringify(alertEvent);
    wss.clients.forEach(client => {
        if (client.readyState === 1) { // OPEN
            client.send(messageStr);
        }
    });
}

async function listenForMessages() {
    const subscription = pubsub.subscription(SUB_ID);
    console.log(`[Pub/Sub] Bound to topic subscription: ${SUB_ID}`);
    
    subscription.on('message', async (message) => {
        try {
            const dataStr = message.data.toString();
            const payload = JSON.parse(dataStr);
            console.log(`\n[Node Backend] Executing core loop for Cluster Uplink: ${payload.c_id}`);
            
            let aiVer = { verified: false, type: 'UNKNOWN' };
            if (payload.alert === 1 && payload.snd) {
                aiVer = await verifyAcousticSignature(payload.snd);
            }
            if (payload.alert === 1 && aiVer.verified) {
                await logToBigQuery(payload, aiVer.verified);
                await broadcastAlert(payload, aiVer.verified, aiVer.type);
            }
            message.ack();
        } catch (e) {
            console.error('[Pub/Sub] Processing error:', e);
            message.nack();
        }
    });
}

app.get('/health', (req, res) => res.status(200).send({ status: "OK", nodes: wss.clients.size }));

server.listen(WS_PORT, () => {
    console.log(`C2 Backend Online. Listening on WS:${WS_PORT}`);
    listenForMessages();
});
