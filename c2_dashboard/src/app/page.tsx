"use client";

import { useEffect, useState, useRef } from 'react';
import dynamic from 'next/dynamic';
import { Activity, ShieldAlert, Radio, AlertTriangle, Crosshair, Settings, Users, Server, Zap, Power, Trash2, UserPlus, Radar, Wind, Download, TerminalSquare, X } from 'lucide-react';
import AcousticWaterfall3D from '../components/AcousticWaterfall3D';

const MapComponent = dynamic(() => import('../components/MapComponent'), { ssr: false });

export const INITIAL_SENSORS = [
  { id: "S-A01", lat: 63.4190, lon: 10.4020, battery: 98, uplink: 'SATCOM' },
  { id: "S-A02", lat: 63.4220, lon: 10.4130, battery: 92, uplink: 'MESH' },
  { id: "S-B01", lat: 63.4150, lon: 10.3950, battery: 88, uplink: 'MESH' },
  { id: "S-B02", lat: 63.4110, lon: 10.4100, battery: 95, uplink: 'LTE' },
  { id: "S-C01", lat: 63.4280, lon: 10.3900, battery: 100, uplink: 'MESH' },
  { id: "S-C02", lat: 63.4350, lon: 10.4050, battery: 65, uplink: 'MESH' }
];

const TARGET_SITES = {
   GLOSHAUGEN: { name: "NTNU Gløshaugen", lat: 63.4190, lon: 10.4020 },
   TYHOLT:     { name: "Tyholt Tårnet", lat: 63.4225, lon: 10.4320 },
   STOLAVS:    { name: "St. Olavs Hospital", lat: 63.4180, lon: 10.3880 },
   LADEKAIA:   { name: "Ladekaia", lat: 63.4430, lon: 10.4350 },
   VAERNES:    { name: "Værnes Lufthavn", lat: 63.4576, lon: 10.9240 }
};

export type ThreatTrack = {
  id: string;
  type: string;
  physics_class: string;
  lat: number;
  lon: number;
  alt: number;
  rmse: number;
  velocity: number;
  velocity_rmse: number;
  nodes: string[];
  effector: string[];
  status: 'ACTIVE' | 'FADED' | 'UNDETECTED';
  last_seen: number;
  first_seen: number;
  history: {lat: number, lon: number}[]; 
};

export default function Dashboard() {
  const [tracks, setTracks] = useState<Record<string, ThreatTrack>>({});
  const [sapientLogs, setSapientLogs] = useState<string[]>([]);
  const [connectionStatus, setConnectionStatus] = useState('CONNECTING');
  const [focusedTrackCoords, setFocusedTrackCoords] = useState<[number, number, number] | null>(null);
  
  const [isAdminOpen, setIsAdminOpen] = useState(false);
  const [isSimMode, setIsSimMode] = useState(true);
  const [activeTab, setActiveTab] = useState<'FEED' | 'SAPIENT'>('FEED');
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);

  // Dynamic Sensors
  const [sensors, setSensors] = useState(INITIAL_SENSORS);
  const sensorsRef = useRef(sensors);
  useEffect(() => { sensorsRef.current = sensors; }, [sensors]);

  const [simConfig, setSimConfig] = useState({
      spawnIce: true,
      spawnCots: true,
      spawnFpv: true,
      showTopology: true,
      showSensorRanges: false,
      godMode: false,
      pauseSimulation: false,
      targetSite: 'GLOSHAUGEN'
  });
  const simConfigRef = useRef(simConfig);
  useEffect(() => { simConfigRef.current = simConfig; }, [simConfig]);

  const ws = useRef<WebSocket | null>(null);
  const trueDrones = useRef<any[]>([]);

  useEffect(() => {
    let reconnectInterval: any;
    const connectWS = () => {
      try {
        ws.current = new WebSocket('ws://localhost:8080'); 
        ws.current.onopen = () => { setConnectionStatus('CONNECTED'); if (reconnectInterval) clearInterval(reconnectInterval); };
        ws.current.onclose = () => { setConnectionStatus('DISCONNECTED'); reconnectInterval = setTimeout(connectWS, 2000); };
        ws.current.onerror = () => ws.current?.close();
      } catch (err) {
        setConnectionStatus('ERROR');
        reconnectInterval = setTimeout(connectWS, 5000);
      }
    };
    connectWS();
    return () => { ws.current?.close(); if (reconnectInterval) clearInterval(reconnectInterval); };
  }, []);

  const addSapientLog = (tid: string, tclass: string, action: string) => {
      const time = new Date().toISOString().split('T')[1].substring(0, 12);
      const msg = `[${time}Z] [SAPIENT_GW] ${action}: JSON T-ID:[${tid}] CLASS:[${tclass}] -> PUBLISHED EUDIS_MQTT_CORE`;
      setSapientLogs(prev => [msg, ...prev].slice(0, 100));
  };

  // SYNTHETIC SIMULATION PHYSICS ENGINE
  useEffect(() => {
    if (!isSimMode) return;
    
    const spawnInterval = setInterval(() => {
        if (simConfigRef.current.pauseSimulation) return;
        const allowedTypes = [];
        if (simConfigRef.current.spawnIce) allowedTypes.push('Heavy-ICE');
        if (simConfigRef.current.spawnCots) allowedTypes.push('COTS-Hover');
        if (simConfigRef.current.spawnFpv) allowedTypes.push('Agile-FPV');

        if (allowedTypes.length === 0) return; 

        let dType = allowedTypes[Math.floor(Math.random() * allowedTypes.length)];
        let speed = 0.0006;
        let noiseRadius = 0.015;
        let alt = 450.0 + (Math.random() * 50);

        if (dType === 'Agile-FPV') {
            speed = 0.0008; noiseRadius = 0.004; alt = 30.0 + (Math.random() * 20);
        } else if (dType === 'COTS-Hover') {
            speed = 0.00015; noiseRadius = 0.006; alt = 120.0 + (Math.random() * 30);
        }
        
        const targetConfig = TARGET_SITES[simConfigRef.current.targetSite as keyof typeof TARGET_SITES];
        const angle = Math.random() * Math.PI * 2;
        let spawnDist = 0.08; 
        if (dType === 'Heavy-ICE') {
            spawnDist = 0.45; 
            speed = 0.0007;
        }

        const lat = targetConfig.lat + Math.cos(angle) * spawnDist;
        const lon = targetConfig.lon + Math.sin(angle) * spawnDist * 2; 

        const targetLat = targetConfig.lat + (Math.random() * 0.002 - 0.001);
        const targetLon = targetConfig.lon + (Math.random() * 0.002 - 0.001);
        const heading = Math.atan2(targetLat - lat, targetLon - lon); 

        trueDrones.current.push({
            id: `SIM-${Math.random().toString(36).substr(2, 6).toUpperCase()}`,
            type: dType,
            lat, lon, alt, direction: heading,
            speed, noise_radius: noiseRadius
        });
    }, 12000); 

    const moveInterval = setInterval(() => {
        if (simConfigRef.current.pauseSimulation) return;
        const now = Date.now();

        trueDrones.current = trueDrones.current.map(d => {
            let newHeading = d.direction;
            let newAlt = d.alt;
            if (d.type === 'Agile-FPV') {
                newHeading += (Math.random() * 0.3 - 0.15);
                newAlt += (Math.random() * 15 - 7.5);
            }
            return {
                ...d, direction: newHeading, alt: newAlt > 10 ? newAlt : 10,
                lat: d.lat + Math.sin(newHeading) * d.speed,
                lon: d.lon + Math.cos(newHeading) * d.speed
            };
        }).filter(d => {
            // Keep bounds large enough for Værnes relative to center. Let's use 0.5 to allow map-wide movement
            const dy = 63.4190 - d.lat; const dx = (10.4020 - d.lon) * 0.45;
            return Math.sqrt(dx*dx + dy*dy) < 0.8; 
        });

        setTracks(prevTracks => {
            const nextTracks = { ...prevTracks };
            const detectedIds = new Set<string>();

            for (const drone of trueDrones.current) {
                // TDOA evaluation uses the LIVE React State of Sensors via Ref binding dragging
                const detectingSensors = sensorsRef.current.filter(s => {
                    const dy = drone.lat - s.lat; const dx = (drone.lon - s.lon) * 0.45;
                    return Math.sqrt(dx*dx + dy*dy) < drone.noise_radius;
                });

                if (detectingSensors.length === 0) { 
                    if (simConfigRef.current.godMode) {
                        const visualId = drone.id.replace('SIM-', '');
                        const trackId = `TRK-${visualId}`;
                        let prevHistory = nextTracks[trackId] ? nextTracks[trackId].history : [];
                        if (prevHistory.length > 50) prevHistory.shift();
                        prevHistory.push({ lat: drone.lat, lon: drone.lon });
                        
                        let groundTruthSig = "OUT OF SENSOR RANGE";
                        if (drone.type === 'Heavy-ICE') groundTruthSig = "[OMNIPOTENT TRACE] ACST: ~130Hz/4-Cylinder";
                        if (drone.type === 'COTS-Hover') groundTruthSig = "[OMNIPOTENT TRACE] RF: DJI 2.4GHz OcuSync";
                        if (drone.type === 'Agile-FPV') groundTruthSig = "[OMNIPOTENT TRACE] RF: 5.8GHz VTX/ELRS";
                        
                        nextTracks[trackId] = {
                            id: trackId, type: drone.type, physics_class: drone.type,
                            lat: drone.lat, lon: drone.lon, alt: drone.alt,
                            rmse: 0, velocity: Math.round(drone.speed * 111.139 * 3600), velocity_rmse: 0,
                            nodes: [], effector: [groundTruthSig],
                            status: 'UNDETECTED',
                            last_seen: now, first_seen: nextTracks[trackId]?.first_seen || now,
                            history: prevHistory
                        };
                    }
                    continue; 
                }
                detectedIds.add(drone.id);

                let effector = ["C-UAS FPV INTERCEPTOR SQUAD", "GBAD / AIR DEFENSE"];
                let c2Class = 'CLASS: HEAVY-ICE (SHAHED/GERAN)';
                if (drone.type === 'COTS-Hover') { c2Class = 'CLASS: COTS-HOVER (DJI/MAVIC)'; effector = ["SMART RF-JAMMER SUITE", "NET-GUN CAPTURE DRONE"]; }
                if (drone.type === 'Agile-FPV') { c2Class = 'CLASS: AGILE-FPV (HIGH-SPEED RACER)'; effector = ["DIRECTED ENERGY WEAPON (LASER)", "MICROWAVE EMP / SHOTGUN"]; }

                let rmse = 500;
                let vel_rmse = 50;
                let isAnomaly = detectingSensors.length === 1;
                
                // Måler hastighet: 1 lat/lon grad = ~111.139 km. 
                // Drone speed er grader pr sekund. Ganget med 3600 = grader pr time.
                const speedKmh = Math.round(drone.speed * 111.139 * 3600);

                if (isAnomaly) {
                    c2Class = "UNKNOWN / ACOUSTIC ANOMALY";
                    effector = ["STANDBY. 1 NODE ACTIVE. NO TARGET FIX."];
                    rmse = Math.round(drone.noise_radius * 111000); 
                    vel_rmse = Math.round(90 + Math.random()*30); // 1 node kan ikke doppler-måle fart dritnøyaktig uten frekvensbaseline
                } else {
                    rmse = Math.round(400 / (detectingSensors.length - 1)) + Math.round(Math.random() * 10);
                    vel_rmse = Math.round(30 / (detectingSensors.length - 1)) + Math.round(Math.random() * 3);
                }

                const visualId = drone.id.replace('SIM-', '');
                const trackId = `TRK-${visualId}`;
                
                let prevHistory = nextTracks[trackId] ? nextTracks[trackId].history : [];
                if (prevHistory.length > 20) prevHistory.shift();
                prevHistory.push({ lat: drone.lat, lon: drone.lon });

                const isNewTrack = !nextTracks[trackId];

                nextTracks[trackId] = {
                    id: trackId,
                    type: c2Class,
                    physics_class: isAnomaly ? 'UNKNOWN' : drone.type,
                    lat: isAnomaly ? detectingSensors[0].lat : drone.lat,
                    lon: isAnomaly ? detectingSensors[0].lon : drone.lon,
                    alt: isAnomaly ? 0 : drone.alt,
                    rmse: rmse,
                    velocity: speedKmh,
                    velocity_rmse: vel_rmse,
                    nodes: detectingSensors.map(s=>s.id),
                    effector: effector,
                    status: 'ACTIVE',
                    last_seen: now,
                    first_seen: nextTracks[trackId]?.first_seen || now,
                    history: prevHistory
                };

                if (isNewTrack && !isAnomaly) addSapientLog(trackId, drone.type, "NEW ASM DETECTION REPORT");
                else if (!isAnomaly && Math.random() < 0.1) addSapientLog(trackId, drone.type, "ASM KINEMATIC TRACK UPDATE");
            }

            for (const tId in nextTracks) {
                if (!detectedIds.has(tId.replace('TRK-', 'SIM-')) && nextTracks[tId].status === 'ACTIVE') {
                    if (now - nextTracks[tId].last_seen > 3000) {
                        nextTracks[tId].status = 'FADED';
                        addSapientLog(tId, nextTracks[tId].physics_class, "ASM TRACK DROP (GHOSTED)");
                    }
                }
            }
            return nextTracks;
        });

    }, 1000);

    return () => {
        clearInterval(spawnInterval); clearInterval(moveInterval);
        trueDrones.current = []; setTracks({}); setSapientLogs([]);
    }
  }, [isSimMode, simConfig]);

  const activeTracksCount = Object.values(tracks).filter(t => t.status === 'ACTIVE').length;

  return (
    <div className="h-screen w-full bg-neutral-950 text-emerald-400 font-mono flex flex-col overflow-hidden relative">
      <header className="border-b border-emerald-900/50 bg-neutral-900 p-4 flex justify-between items-center z-20 shadow-[0_10px_30px_rgba(16,185,129,0.05)] relative">
        <div className="flex items-center gap-4">
          <ShieldAlert className="text-emerald-500 w-8 h-8 drop-shadow-[0_0_10px_rgba(16,185,129,0.5)]" />
          <div>
            <h1 className="text-xl font-bold tracking-widest text-emerald-300 drop-shadow-[0_0_5px_rgba(16,185,129,0.3)]">HOME GUARD C2</h1>
            <p className="text-[10px] text-emerald-600/80 uppercase tracking-widest">Acoustic Mesh Network Oversight System</p>
          </div>
          {isSimMode && (
             <div className="ml-4 border border-amber-500/50 bg-amber-500/10 text-amber-500 text-[10px] px-2 py-1 font-bold animate-pulse tracking-widest rounded h-6 flex items-center shadow-[0_0_10px_rgba(245,158,11,0.2)]">
               SIMULATOR MODE
             </div>
          )}
        </div>
        
        <div className="flex gap-6 text-sm bg-neutral-950/50 p-2 rounded border border-emerald-900/20 items-center">
          <div className="flex flex-col items-end border-r border-emerald-900/50 pr-4">
            <span className="text-neutral-500 text-[9px] uppercase font-bold tracking-wider">FJERNSYN UPLINK</span>
            <span className={`flex items-center gap-2 font-bold ${connectionStatus === 'CONNECTED' ? 'text-amber-500 drop-shadow-[0_0_5px_rgba(245,158,11,0.5)]' : 'text-red-500 animate-pulse'}`}>
              <Crosshair className="w-3.5 h-3.5" /> {connectionStatus === 'CONNECTED' ? 'ACTIVE' : 'OFFLINE'}
            </span>
          </div>
          <div className="flex flex-col items-end justify-center pr-4 border-r border-emerald-900/50 cursor-pointer hover:bg-emerald-900/10 p-1 rounded transition-colors" onClick={() => setIsAdminOpen(true)}>
            <span className="text-neutral-500 text-[9px] uppercase font-bold tracking-wider">HVT SECTOR</span>
            <span className="text-emerald-300 drop-shadow-[0_0_5px_rgba(16,185,129,0.3)] font-bold">{TARGET_SITES[simConfig.targetSite as keyof typeof TARGET_SITES].name.toUpperCase()}</span>
          </div>
          
          <button 
            onClick={() => setIsAdminOpen(!isAdminOpen)} 
            className={`flex items-center gap-2 transition-colors mr-2 ${isAdminOpen ? 'text-emerald-300 drop-shadow-[0_0_5px_rgba(16,185,129,0.8)]' : 'text-emerald-700 hover:text-emerald-400'}`}
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Admin Panel Overlay */}
      {isAdminOpen && (
        <div className="absolute right-0 top-[73px] bottom-0 w-[420px] bg-neutral-950/95 border-l border-emerald-500/30 shadow-[-20px_0_40px_rgba(0,0,0,0.8)] z-50 backdrop-blur-xl flex flex-col transform transition-transform border-t-0 p-6 overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between mb-8 pb-3 border-b border-emerald-900/50">
               <h2 className="text-sm font-bold tracking-widest text-emerald-300 uppercase flex items-center gap-2"><Server className="w-4 h-4"/> System Configuration</h2>
               <button onClick={() => setIsAdminOpen(false)} className="text-emerald-700 hover:text-emerald-400 text-[10px] font-bold tracking-wider">CLOSE</button>
            </div>

            {/* Mesh Topology Configuration */}
            <div className="mb-6 bg-neutral-900/50 p-4 rounded border border-emerald-900/30">
              <h3 className="text-xs font-bold text-neutral-300 tracking-wider mb-2 flex items-center gap-2"><Radio className="w-3.5 h-3.5 text-blue-500"/> PHYSICAL MESH TOPOLOGY</h3>
              <p className="text-[9px] text-neutral-500 mb-4 leading-snug">Drag and drop sensors live on the tactical map, or right-click the map to deploy new edge nodes into the array asynchronously.</p>
              <div className="flex justify-between items-center mb-4">
                 <span className="text-[10px] text-emerald-600 font-bold">Active Nodes: {sensors.length}</span>
                 <button onClick={() => setSensors([])} className="text-red-500 hover:text-red-400 text-[9px] border border-red-900/50 px-2 rounded transition-colors">CLEAR MESH</button>
              </div>
              <div className="flex flex-col gap-2">
                 <label className="flex items-center gap-2 text-[10px] text-emerald-400 font-bold tracking-widest cursor-pointer bg-emerald-900/20 hover:bg-emerald-900/40 p-2 rounded border border-emerald-900/50 transition-colors">
                     <input type="checkbox" checked={simConfig.showTopology} onChange={(e) => setSimConfig({...simConfig, showTopology: e.target.checked})} className="accent-emerald-500 w-3 h-3 cursor-pointer" /> 
                     SHOW TELEMETRY MESH & DATA FLOW
                 </label>
                 <label className="flex items-center gap-2 text-[10px] text-cyan-400 font-bold tracking-widest cursor-pointer bg-cyan-900/20 hover:bg-cyan-900/40 p-2 rounded border border-cyan-900/50 transition-colors">
                     <input type="checkbox" checked={simConfig.showSensorRanges} onChange={(e) => setSimConfig({...simConfig, showSensorRanges: e.target.checked})} className="accent-cyan-500 w-3 h-3 cursor-pointer" /> 
                     SHOW SENSOR FUSION RANGES (ACOUSTIC/SIGINT)
                 </label>
              </div>
            </div>

            <div className="mb-6 bg-neutral-900/50 p-4 rounded border border-emerald-900/30">
               <div className="flex justify-between items-center mb-4">
                  <div>
                    <h3 className="text-xs font-bold text-neutral-300 tracking-wider">MOCK SIMULATION CORE</h3>
                    <p className="text-[9px] text-neutral-500 mt-1">Isolate Hardware array and use simulated physics pipeline.</p>
                  </div>
                  <button onClick={() => setIsSimMode(!isSimMode)} className={`px-3 py-2 text-[10px] font-bold rounded flex items-center gap-2 transition-all ${isSimMode ? 'bg-amber-500/20 text-amber-500 border border-amber-500/50' : 'bg-red-500/20 text-red-500 border border-red-500/50'}`}>
                    <Power className={`w-3 h-3 ${isSimMode ? 'animate-pulse' : ''}`}/> {isSimMode ? 'ACTIVE' : 'OFFLINE'}
                  </button>
               </div>

               {isSimMode && (
                   <div className="border-t border-emerald-900/30 pt-4 mt-2">
                       <h4 className="text-[10px] text-emerald-500 font-bold mb-3 tracking-widest">TACTICAL SPAWN DIRECTIVES</h4>
                       
                       <div className="space-y-2 mb-4">
                           <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer hover:text-emerald-400">
                               <input type="checkbox" checked={simConfig.spawnIce} onChange={(e) => setSimConfig({...simConfig, spawnIce: e.target.checked})} className="accent-emerald-500" /> Spawn Class 1 (Heavy-ICE / Shahed)
                           </label>
                           <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer hover:text-emerald-400">
                               <input type="checkbox" checked={simConfig.spawnCots} onChange={(e) => setSimConfig({...simConfig, spawnCots: e.target.checked})} className="accent-emerald-500" /> Spawn Class 2 (COTS / Quadcopter)
                           </label>
                           <label className="flex items-center gap-2 text-xs text-neutral-400 cursor-pointer hover:text-emerald-400">
                               <input type="checkbox" checked={simConfig.spawnFpv} onChange={(e) => setSimConfig({...simConfig, spawnFpv: e.target.checked})} className="accent-emerald-500" /> Spawn Class 3 (Agile-FPV / Racer)
                           </label>
                       </div>
                       
                       <div className="space-y-2 mb-4 border-t border-emerald-900/30 pt-3">
                           <label className="flex items-center gap-2 text-xs text-cyan-400 font-bold cursor-pointer hover:text-cyan-300">
                               <input type="checkbox" checked={simConfig.godMode} onChange={(e) => setSimConfig({...simConfig, godMode: e.target.checked})} className="accent-cyan-500" /> 
                               👁️ ENABLE GOD MODE (VIEW UNDETECTED TRACKS)
                           </label>
                           <label className="flex items-center gap-2 text-xs text-amber-500 font-bold cursor-pointer hover:text-amber-400">
                               <input type="checkbox" checked={simConfig.pauseSimulation} onChange={(e) => setSimConfig({...simConfig, pauseSimulation: e.target.checked})} className="accent-amber-500" /> 
                               ⏸️ PAUSE SIMULATION (AFTER-ACTION PLAYBACK)
                           </label>
                       </div>

                       <div className="flex flex-col gap-1 border-t border-emerald-900/30 pt-3">
                           <span className="text-[9px] text-emerald-600 font-bold tracking-widest">DRONE TARGET VECTOR (HVT)</span>
                           <select 
                             className="bg-neutral-950 border border-emerald-900/50 text-emerald-400 text-xs p-2 rounded focus:outline-none focus:border-emerald-500"
                             value={simConfig.targetSite}
                             onChange={(e) => setSimConfig({...simConfig, targetSite: e.target.value})}
                           >
                              {Object.entries(TARGET_SITES).map(([key, site]) => (
                                 <option key={key} value={key}>{site.name} (LAT {site.lat.toFixed(2)})</option>
                              ))}
                           </select>
                       </div>
                   </div>
               )}
            </div>
        </div>
      )}

      {/* Spectrogram / Waterfall Modal */
      selectedTrackId && tracks[selectedTrackId] && (
        <div className="absolute inset-0 z-[100] bg-neutral-950/80 backdrop-blur-md flex items-center justify-center p-8">
            <div className="w-full max-w-4xl bg-gradient-to-b from-neutral-900 to-neutral-950 border border-emerald-500/30 rounded-lg shadow-[0_0_50px_rgba(16,185,129,0.1)] overflow-hidden flex flex-col">
                <div className="p-4 border-b border-emerald-900/50 flex justify-between items-center bg-neutral-950">
                    <div className="flex items-center gap-3">
                        <TerminalSquare className="text-emerald-500 w-5 h-5"/>
                        <h2 className="text-emerald-300 font-bold tracking-widest text-sm uppercase">Secure Sensor Uplink: Acoustic Spectrogram Analysis</h2>
                    </div>
                    <button onClick={() => setSelectedTrackId(null)} className="text-red-500/70 hover:text-red-400 bg-red-900/10 hover:bg-red-900/30 border border-red-900/50 p-1.5 px-3 rounded text-xs font-bold tracking-widest transition-colors flex items-center gap-2">
                        LUKK VINDU <X className="w-4 h-4" />
                    </button>
                </div>
                
                <div className="p-6 grid grid-cols-3 gap-6">
                    <div className="col-span-1 border border-emerald-900/20 bg-neutral-950/50 rounded p-4 font-mono text-xs text-neutral-400 space-y-4">
                        <div className="text-emerald-500 font-bold text-sm mb-4 border-b border-emerald-900/30 pb-2">TARGET METADATA</div>
                        <p><strong className="text-neutral-500">UPLINK ID:</strong> <span className="text-emerald-200">{selectedTrackId}</span></p>
                        <p><strong className="text-neutral-500">CLASS:</strong> {tracks[selectedTrackId].physics_class}</p>
                        <p><strong className="text-neutral-500">MAX ALT:</strong> {Math.round(tracks[selectedTrackId].alt)}m MSL</p>
                        <p><strong className="text-neutral-500">FIRST SEEN:</strong> {new Date(tracks[selectedTrackId].first_seen).toLocaleTimeString()}</p>
                        <p><strong className="text-neutral-500">STATUS:</strong> <span className={tracks[selectedTrackId].status === 'ACTIVE' ? 'text-green-500 animate-pulse' : 'text-neutral-500'}>{tracks[selectedTrackId].status}</span></p>
                        <div className="pt-4 mt-4 border-t border-emerald-900/30">
                            <strong className="text-neutral-500 block mb-2">ENGAGED NODES:</strong>
                            <div className="flex flex-wrap gap-2">
                                {tracks[selectedTrackId].nodes.map(n => <span key={n} className="bg-emerald-900/20 text-emerald-500 border border-emerald-900/50 px-2 py-1 rounded text-[10px]">{n}</span>)}
                            </div>
                        </div>
                    </div>
                    
                    <div className="col-span-2 relative bg-neutral-950 border border-emerald-900/30 rounded overflow-hidden flex flex-col">
                        <div className="text-[10px] text-neutral-500 bg-neutral-900 p-2 border-b border-emerald-900/30 flex justify-between">
                            <span className="flex items-center gap-2">HARDWARE ACCELERATED 3D ISOMETRIC SPECTROGRAM {tracks[selectedTrackId].status === 'ACTIVE' ? <span className="text-emerald-500 tracking-widest animate-pulse border border-emerald-500/50 bg-emerald-500/10 px-1 rounded">LIVE UPLINK</span> : <span className="text-neutral-500 tracking-widest border border-neutral-500/50 bg-neutral-500/10 px-1 rounded">HISTORICAL REC</span>}</span>
                            <span className="text-emerald-500">16kHz SR / 1024 WIN / 128 BIN / ISO-Z</span>
                        </div>
                        <div className="flex-1 relative overflow-hidden bg-[#050505] min-h-[300px]">
                            <AcousticWaterfall3D 
                                threatClass={tracks[selectedTrackId].physics_class} 
                                trackId={selectedTrackId}
                                status={tracks[selectedTrackId].status}
                            />
                        </div>
                        <div className="p-3 bg-neutral-900 border-t border-emerald-900/30 flex justify-end">
                            <button className="flex items-center gap-2 bg-emerald-900/30 hover:bg-emerald-900/50 text-emerald-400 border border-emerald-500/30 px-4 py-2 rounded text-xs transition-colors font-bold tracking-widest">
                                <Download className="w-4 h-4"/> EXPORT SAPIENT RAW
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
      )}

      <main className="flex-1 grid grid-cols-4 gap-4 p-4 relative h-full max-h-[calc(100vh-80px)]">
        
        {/* Left Side Panel */}
        <div className="col-span-1 border border-emerald-900/30 bg-neutral-900/50 rounded flex flex-col backdrop-blur-md shadow-[0_0_15px_rgba(0,0,0,0.5)]">
          <div className="flex bg-neutral-950 border-b border-emerald-900/30">
              <button onClick={() => setActiveTab('FEED')} className={`flex-1 py-3 text-[10px] font-bold tracking-widest transition-colors ${activeTab === 'FEED' ? 'text-emerald-400 border-b-2 border-emerald-500 bg-emerald-900/10' : 'text-neutral-500 hover:text-emerald-600'}`}>LIVE TACTICAL FEED ({activeTracksCount})</button>
              <button onClick={() => setActiveTab('SAPIENT')} className={`flex-1 py-3 text-[10px] font-bold tracking-widest transition-colors ${activeTab === 'SAPIENT' ? 'text-amber-400 border-b-2 border-amber-500 bg-amber-900/10' : 'text-neutral-500 hover:text-amber-600'}`}>SAPIENT C2 LOGS</button>
          </div>
          
          <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
            {activeTab === 'FEED' ? (
                Object.values(tracks).length === 0 ? (
                <div className="text-emerald-900/60 text-xs p-4 text-center mt-10 uppercase tracking-widest border border-emerald-900/20 rounded border-dashed opacity-50">
                    Sector Clear. No Active or Faded Signatures...
                </div>
                ) : (
                Object.values(tracks).sort((a,b) => b.last_seen - a.last_seen).map((track) => {
                    const isUnknown = track.physics_class === 'UNKNOWN';
                    const isHeavyIce = track.physics_class === 'Heavy-ICE';
                    const isFpv = track.physics_class === 'Agile-FPV';
                    const isFaded = track.status === 'FADED';
                    
                    const borderColor = isFaded ? 'border-neutral-800 bg-neutral-900' : isHeavyIce ? 'border-orange-900/50 hover:border-orange-500 bg-neutral-950' : isFpv ? 'border-fuchsia-900/50 hover:border-fuchsia-500 bg-neutral-950' : isUnknown ? 'border-neutral-700 hover:border-neutral-500 bg-neutral-950/80' : 'border-red-900/50 hover:border-red-500 bg-neutral-950';
                    const textColor = isFaded ? 'text-neutral-600' : isHeavyIce ? 'text-orange-500' : isFpv ? 'text-fuchsia-500' : isUnknown ? 'text-neutral-400' : 'text-red-500';

                    return (
                    <div key={track.id} onClick={() => setFocusedTrackCoords([track.lat, track.lon, Date.now()])} className={`cursor-pointer border ${borderColor} p-3 rounded relative overflow-hidden group transition-all shadow-lg ${isFaded ? 'opacity-70 grayscale' : ''}`}>
                    <div className="flex justify-between items-start mb-2 relative z-10">
                        <span className={`font-bold text-[10px] flex items-center gap-2 tracking-wider drop-shadow-md ${textColor}`}>
                        {isUnknown ? <Radar className="w-3.5 h-3.5" /> : isFpv ? <Wind className="w-3.5 h-3.5"/> : <AlertTriangle className="w-3.5 h-3.5"/>} 
                        {isFaded ? `[GHOST] ${track.type}` : track.type}
                        </span>
                        <span className="text-neutral-500 text-[10px] font-mono">{new Date(track.last_seen).toLocaleTimeString()}</span>
                    </div>
                    <div className="text-[10px] text-emerald-600/60 space-y-1 relative z-10 mt-2 font-mono">
                        <div className="flex justify-between"><span className="text-neutral-600">ID:</span> <span className="text-emerald-500/80 truncate max-w-[120px]">{track.id}</span></div>
                        <div className="flex justify-between"><span className="text-neutral-600">{isFaded ? 'LAST LOC:' : 'MGRS LÅS (XYZ):'}</span> <span className="text-emerald-500/80 font-bold">{isUnknown ? track.nodes[0] : `${track.lat.toFixed(4)} / ${track.lon.toFixed(4)} • Z:${Math.round(track.alt)}m`}</span></div>
                        
                        <div className="flex justify-between border-t border-emerald-900/30 pt-1 mt-1"><span className="text-neutral-600">KINEMATIKK (FART):</span> <span className={`${isUnknown ? 'text-neutral-500' : 'text-blue-400'} font-bold`}>{track.velocity} km/t <span className="text-neutral-500 text-[9px] ml-1">±{track.velocity_rmse}</span></span></div>
                        {!isFaded && <div className="flex justify-between"><span className="text-neutral-600">POS. NØYAKTIGHET (RMSE):</span> <span className={`${isUnknown ? 'text-red-500/60' : 'text-amber-500'} font-bold`}>± {track.rmse}m</span></div>}
                        
                        <div className="flex justify-between mt-2 pt-2 border-t border-emerald-900/20">
                            <span onClick={(e) => { e.stopPropagation(); setSelectedTrackId(track.id); }} className="text-emerald-600 hover:text-emerald-400 cursor-pointer flex items-center gap-1 transition-colors font-bold tracking-widest uppercase">
                                <TerminalSquare className="w-3 h-3"/> CLICK TO ANALYZE SPECTRUM
                            </span>
                        </div>
                    </div>
                    </div>
                )})
                )
            ) : (
                <div className="space-y-1">
                    {sapientLogs.map((log, i) => (
                        <div key={i} className="text-[9px] font-mono text-amber-500/80 border-b border-amber-900/20 pb-1 mb-1 break-words">
                            {log}
                        </div>
                    ))}
                    {sapientLogs.length === 0 && (
                        <div className="text-amber-900/60 text-xs p-4 text-center mt-10 uppercase tracking-widest">NO SAPIENT LOGS YET...</div>
                    )}
                </div>
            )}
          </div>
        </div>

        {/* Tactical Map */}
        <div className="col-span-3 border border-emerald-900/30 bg-neutral-900 rounded relative overflow-hidden shadow-[inset_0_0_50px_rgba(0,0,0,0.8)]">
             <div className="pointer-events-none absolute inset-0 z-50 opacity-10 flex items-center justify-center mix-blend-screen">
                <div className="w-[1px] h-full bg-emerald-500"></div>
                <div className="h-[1px] w-full bg-emerald-500 absolute"></div>
                <div className="w-64 h-64 border border-emerald-500 rounded-full absolute"></div>
             </div>
             
             {/* Dynamic Mesh Logic passed to Map */}
             <MapComponent tracks={Object.values(tracks)} isSimMode={isSimMode} sensors={sensors} setSensors={setSensors} showTopology={simConfig.showTopology} showSensorRanges={simConfig.showSensorRanges} focusedTrackCoords={focusedTrackCoords} />
        </div>
        
      </main>
    </div>
  );
}
