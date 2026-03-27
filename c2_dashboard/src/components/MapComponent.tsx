"use client";

import { useState, useEffect, useRef, Fragment } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, Polyline, useMapEvents, Tooltip, CircleMarker, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import * as mgrs from 'mgrs';
import ms from 'milsymbol';
import { ThreatTrack } from '../app/page';

delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.7.1/dist/images/marker-shadow.png',
});

function createNatoIcon(sidc: string, size: number = 30) {
  try {
    const symbol = new ms.Symbol(sidc, { size, outlineColor: "none" }) as any;
    const dataUrl = symbol.toDataURL();
    return L.icon({
      iconUrl: dataUrl,
      iconSize: [symbol.width, symbol.height],
      iconAnchor: [symbol.width / 2, symbol.height / 2],
      popupAnchor: [0, -symbol.height / 2]
    });
  } catch (e) {
    return L.divIcon();
  }
}

// Right-click ContextDeployer to add new nodes remotely
function MeshDeployer({ sensors, setSensors, isSimMode }: any) {
  useMapEvents({
      dblclick(e) {
          if (!isSimMode) return;
          const newId = `S-D${Math.floor(Math.random() * 1000)}`;
          const r = Math.random();
          const uplink = r > 0.9 ? 'SATCOM' : (r > 0.7 ? 'LTE' : 'MESH');
          setSensors([...sensors, { id: newId, lat: e.latlng.lat, lon: e.latlng.lng, battery: 100, uplink }]);
      },
      contextmenu(e) {
          if (!isSimMode) return;
          const newId = `S-D${Math.floor(Math.random() * 1000)}`;
          const r = Math.random();
          const uplink = r > 0.9 ? 'SATCOM' : (r > 0.7 ? 'LTE' : 'MESH');
          setSensors([...sensors, { id: newId, lat: e.latlng.lat, lon: e.latlng.lng, battery: 100, uplink }]);
      }
  });
  return null;
}

function CenterTracker({ setMgrsState } : { setMgrsState: (m: any) => void }) {
  const map = useMapEvents({
    move() {
      try {
        const center = map.getCenter();
        const text = mgrs.forward([center.lng, center.lat]);
        setMgrsState({ text, lat: center.lat, lng: center.lng });
      } catch (err) {}
    }
  });
  
  useEffect(() => {
     try {
       const center = map.getCenter();
       setMgrsState({ text: mgrs.forward([center.lng, center.lat]), lat: center.lat, lng: center.lng });
     } catch (e) {}
  }, [map, setMgrsState]);
  
  return null;
}

// Bypasses React rendering by directly editing the Leaflet Layer via useRef
// Extremely high-performance 60fps packet animation for Data Flow 
function MovingPacket({ p1, p2, color, speedClass, reverse = false }: any) {
    const markerRef = useRef<any>(null);
    const offsetRef = useRef(Math.random()); 

    useEffect(() => {
        let req: number;
        let p = offsetRef.current;
        const multiplier = speedClass === 'fast' ? 0.008 : speedClass === 'norm' ? 0.004 : 0.002;
        
        const tick = () => {
             if (markerRef.current) {
                 p += multiplier;
                 if (p > 1) p = 0;
                 
                 const curProgress = reverse ? (1 - p) : p;
                 const lat = p1.lat + (p2.lat - p1.lat) * curProgress;
                 const lon = p1.lon + (p2.lon - p1.lon) * curProgress;
                 
                 markerRef.current.setLatLng([lat, lon]);
             }
             req = requestAnimationFrame(tick);
        };
        req = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(req);
    }, [p1, p2, speedClass, reverse]);

    return (
        <CircleMarker 
            ref={markerRef}
            center={[p1.lat, p1.lon]} 
            radius={2.5} 
            pathOptions={{ color: '#fff', fillColor: color, fillOpacity: 1, weight: 1, opacity: 0.8 }} 
            interactive={false}
        />
    );
}

function NetworkTopologyVisualizer({ sensors }: { sensors: any[] }) {
    const links = [];

    // Construct Mesh Links
    for (let i = 0; i < sensors.length; i++) {
        for (let j = i + 1; j < sensors.length; j++) {
            // Approx Distance in Kilometers (Flat Earth valid for small distances)
            const dLat = (sensors[i].lat - sensors[j].lat) * 111.139;
            const dLon = (sensors[i].lon - sensors[j].lon) * 111.139 * Math.cos(sensors[i].lat * Math.PI / 180);
            const distKm = Math.hypot(dLat, dLon);

            let direction = 'both';
            const p1Gateway = sensors[i].uplink === 'LTE' || sensors[i].uplink === 'SATCOM';
            const p2Gateway = sensors[j].uplink === 'LTE' || sensors[j].uplink === 'SATCOM';
            
            // Ruter trafikken mot Gateway hvis en av dem er det
            if (p1Gateway && !p2Gateway) {
                 direction = 'reverse'; // MESH(p2) -> GATEWAY(p1)
            } else if (p2Gateway && !p1Gateway) {
                 direction = 'forward'; // MESH(p1) -> GATEWAY(p2)
            }

            if (distKm <= 0.3) { 
                 links.push({ p1: sensors[i], p2: sensors[j], color: '#3b82f6', weight: 1.5, type: 'BLE 5.0 / UWB (< 300m)', speed: 'fast', dir: direction });
            } else if (distKm <= 3.0) { 
                 links.push({ p1: sensors[i], p2: sensors[j], color: '#06b6d4', weight: 1.0, type: 'Tac Wi-Fi Mesh (< 3km)', speed: 'norm', dir: direction });
            } else if (distKm <= 12.0) { 
                 links.push({ p1: sensors[i], p2: sensors[j], color: '#10b981', weight: 0.5, type: 'LoRaWAN (< 12km)', speed: 'slow', dir: direction });
            }
        }
    }

    return (
        <>
            {/* Draw Point-to-Point Mesh Links */}
            {links.map((link, idx) => (
                <Fragment key={`mesh-group-${idx}`}>
                   {/* Svak bakgrunnslinje for fysisk forbindelses-vei */}
                   <Polyline 
                       positions={[[link.p1.lat, link.p1.lon], [link.p2.lat, link.p2.lon]]} 
                       color={link.color} 
                       weight={link.weight} 
                       opacity={0.15}
                   />
                   
                   {/* Omgjør CSS-animerte linjer til EKTE animerte P2P dot-pakker */}
                   {(link.dir === 'forward' || link.dir === 'both') && (
                       <MovingPacket p1={link.p1} p2={link.p2} color={link.color} speedClass={link.speed} reverse={false} />
                   )}

                   {(link.dir === 'reverse' || link.dir === 'both') && (
                       <MovingPacket p1={link.p1} p2={link.p2} color={link.color} speedClass={link.speed} reverse={true} />
                   )}
                </Fragment>
            ))}

            {/* Draw Uplink Rays (Simulated pointing to space/cellular tower) */}
            {sensors.map((s, idx) => {
                if (s.uplink === 'SATCOM') {
                    // Draw a beam extending far North-East towards LEO orbit
                    return (
                        <Fragment key={`sat-g-${idx}`}>
                            <Polyline positions={[[s.lat, s.lon], [s.lat + 0.05, s.lon + 0.05]]} color="#f472b6" weight={1} opacity={0.15} />
                            <Polyline positions={[[s.lat, s.lon], [s.lat + 0.05, s.lon + 0.05]]} color="#f472b6" weight={1} opacity={0.15}>
                               <Tooltip sticky className="font-mono text-xs font-bold text-neutral-800 tracking-widest uppercase">SATCOM UPLINK BEAM (LEO)</Tooltip>
                            </Polyline>
                            {/* SATCOM datapakke reiser opp til satellitten (Space) */}
                            <MovingPacket p1={s} p2={{lat: s.lat + 0.05, lon: s.lon + 0.05}} color="#f472b6" speedClass="norm" reverse={false} />
                        </Fragment>
                    );
                } else if (s.uplink === 'LTE') {
                    // Draw a beam extending South-West to nearest terrestrial tower
                    return (
                        <Fragment key={`lte-g-${idx}`}>
                            <Polyline positions={[[s.lat, s.lon], [s.lat - 0.03, s.lon - 0.04]]} color="#f59e0b" weight={0.5} opacity={0.15}>
                               <Tooltip sticky className="font-mono text-xs font-bold text-neutral-800 tracking-widest uppercase">Telenor LTE 5G Backhaul</Tooltip>
                            </Polyline>
                            {/* LTE datapakke reiser lynkjapt ut til Masta i Nydalen */}
                            <MovingPacket p1={s} p2={{lat: s.lat - 0.03, lon: s.lon - 0.04}} color="#f59e0b" speedClass="fast" reverse={false} />
                        </Fragment>
                    );
                }
                return null;
            })}
        </>
    );
}

function MapFlyer({ coords }: { coords: [number, number, number] | null }) {
    const map = useMap();
    useEffect(() => {
        if (coords) map.flyTo([coords[0], coords[1]], 15, { animate: true, duration: 1.5 });
    }, [coords, map]);
    return null;
}

export default function MapComponent({ tracks, isSimMode, sensors, setSensors, showTopology, showSensorRanges = false, focusedTrackCoords = null }: { tracks: ThreatTrack[], isSimMode: boolean, sensors: any[], setSensors: (v: any) => void, showTopology: boolean, showSensorRanges?: boolean, focusedTrackCoords?: [number, number, number] | null }) {
  const defaultCenter = [63.4190, 10.4020]; 
  const [mgrsState, setMgrsState] = useState({ text: "AWAITING CURSOR...", lat: 63.4190, lng: 10.4020 });
  
  const sensorIcon = createNatoIcon('10031500001400000000', 14);
  const heavyIceIcon = createNatoIcon('SHAPMFQ---', 35);
  const cotsHoverIcon = createNatoIcon('SUAPX-----', 35); 
  const agileFpvIcon = createNatoIcon('SHAPMH----', 35); 
  const fadedTrackIcon = createNatoIcon('SUAP-------', 25);
  
  let countBLE = 0;
  let countWiFi = 0;
  let countLoRa = 0;
  
  if (showTopology) {
      for (let i = 0; i < sensors.length; i++) {
          for (let j = i + 1; j < sensors.length; j++) {
              const dLat = (sensors[i].lat - sensors[j].lat) * 111.139;
              const dLon = (sensors[i].lon - sensors[j].lon) * 111.139 * Math.cos(sensors[i].lat * Math.PI / 180);
              const distKm = Math.hypot(dLat, dLon);
              
              if (distKm <= 0.3) countBLE++;
              else if (distKm <= 3.0) countWiFi++;
              else if (distKm <= 12.0) countLoRa++;
          }
      }
  }

  const countSAT = sensors.filter(s => s.uplink === 'SATCOM').length;
  const countLTE = sensors.filter(s => s.uplink === 'LTE').length;
  const countMESH = sensors.filter(s => s.uplink === 'MESH').length;
  
  return (
    <div className="relative h-full w-full">
      <div className="absolute top-4 left-4 z-[400] bg-neutral-950/90 border border-emerald-900/50 p-4 rounded backdrop-blur-md text-emerald-400 font-mono text-xs shadow-[0_0_15px_rgba(16,185,129,0.15)] flex flex-col gap-2 items-start pointer-events-auto">
        <div className="text-[9px] text-emerald-600/70 tracking-widest font-bold">CROSSHAIR (MGRS)</div>
        <div>
           <span className="font-bold text-emerald-300 drop-shadow-[0_0_2px_rgba(16,185,129,0.8)] tracking-wider text-sm">
               {mgrsState.text}
           </span>
        </div>
        {isSimMode && (
           <button 
              onClick={() => {
                 const newId = `S-D${Math.floor(Math.random() * 1000)}`;
                 const r = Math.random();
                 const uplink = r > 0.9 ? 'SATCOM' : (r > 0.7 ? 'LTE' : 'MESH');
                 setSensors([...sensors, { id: newId, lat: mgrsState.lat, lon: mgrsState.lng, battery: 100, uplink }]);
              }}
              className="mt-1 w-full bg-blue-900/20 hover:bg-blue-600/40 text-blue-400 border border-blue-500/50 rounded px-4 py-2 text-[10px] font-bold tracking-widest transition-colors shadow-lg flex items-center justify-center pointer-events-auto cursor-pointer"
           >
              DEPLOY NODE AT CROSSHAIR
           </button>
        )}
      </div>

      {/* Network Legend OSD */}
      {showTopology && (
      <div className="absolute bottom-6 right-4 z-[400] bg-neutral-950/90 border border-emerald-900/50 p-4 rounded backdrop-blur-md text-neutral-300 font-mono text-[9px] shadow-[0_0_15px_rgba(16,185,129,0.15)] flex flex-col gap-1.5 pointer-events-auto min-w-[200px]">
         <div className="text-emerald-500 font-bold mb-1 border-b border-emerald-900/50 pb-2 tracking-widest uppercase">M2M Topology Core</div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-[#3b82f6]"></span> BLE 5.0 / UWB</span> <span className="text-emerald-400 font-bold">{countBLE} LINKS</span></div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-[#06b6d4]"></span> Tac Wi-Fi</span> <span className="text-emerald-400 font-bold">{countWiFi} LINKS</span></div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-[#10b981]"></span> LoRaWAN</span> <span className="text-emerald-400 font-bold">{countLoRa} LINKS</span></div>
         <div className="my-1 border-t border-emerald-900/30"></div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-[#f472b6]"></span> SATCOM BEAM</span> <span className="text-fuchsia-400 font-bold">{countSAT} NODES</span></div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded bg-[#f59e0b]"></span> LTE GATEWAY</span> <span className="text-amber-400 font-bold">{countLTE} NODES</span></div>
         <div className="flex justify-between items-center"><span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded border border-neutral-600 bg-neutral-800"></span> EDGE MESH</span> <span className="text-neutral-400 font-bold">{countMESH} NODES</span></div>
      </div>
      )}

      <MapContainer 
        center={defaultCenter as any} 
        zoom={14} 
        style={{ height: '100%', width: '100%', filter: 'invert(100%) hue-rotate(180deg) brightness(95%) contrast(90%)' }}
        zoomControl={false}
        doubleClickZoom={false}
      >
        <CenterTracker setMgrsState={setMgrsState} />
        <MapFlyer coords={focusedTrackCoords} />
        {/* Allows right click to spawn nodes */}
        <MeshDeployer sensors={sensors} setSensors={setSensors} isSimMode={isSimMode} />

        {/* Dynamic Telemetry Network */}
        {showTopology && <NetworkTopologyVisualizer sensors={sensors} />}

        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://carto.com/">CARTO</a>'
        />
        
        {isSimMode && sensors.map(s => {
              let isDetecting = false;
              let isAcousticMatch = false;
              let detectedTrack = null;
              
              tracks.forEach(track => {
                  if (track.status === 'FADED') return;
                  const dLat = (s.lat - track.lat) * 111.139;
                  const dLon = (s.lon - track.lon) * 111.139 * Math.cos(s.lat * Math.PI / 180);
                  const distKm = Math.hypot(dLat, dLon);
                  
                  if (track.physics_class === 'COTS-Hover' || track.physics_class === 'Agile-FPV') {
                      if (distKm <= 4.0) { isDetecting = true; detectedTrack = track; }
                  }
                  if (track.physics_class === 'Heavy-ICE') {
                      if (distKm <= 2.0) { isDetecting = true; detectedTrack = track; isAcousticMatch = true; }
                  }
              });
              
              const ringClass = isDetecting ? 'sensor-ring-alert' : '';

              return (
          <Marker 
              key={s.id} 
              position={[s.lat, s.lon]} 
              icon={sensorIcon}
              draggable={true}
              eventHandlers={{
                  dragend: (e) => {
                      const marker = e.target;
                      const position = marker.getLatLng();
                      const updated = sensors.map(n => n.id === s.id ? { ...n, lat: position.lat, lon: position.lng } : n);
                      setSensors(updated);
                  }
              }}
          >
            <Popup className="tactical-popup border-blue-500 text-xs">
                <div className="font-mono text-[10px] tracking-wide text-neutral-800 leading-tight p-1 pb-1 min-w-[150px]">
                    <strong className="text-blue-600 text-[11px] mb-1 block uppercase font-bold tracking-widest border-b border-neutral-300 pb-1">EUDIS TACTICAL NODE</strong>
                    <div className="flex justify-between border-b pb-1 my-1 border-neutral-200">
                        <span className="text-neutral-500">POWER:</span>
                        <span className={`font-bold ${s.battery < 30 ? "text-red-500" : "text-emerald-600"}`}>{s.battery}%</span>
                    </div>
                    <div className="flex justify-between border-b pb-1 mb-1 border-neutral-200">
                        <span className="text-neutral-500">BACKHAUL:</span>
                        <span className={`font-bold ${s.uplink === 'SATCOM' ? 'text-fuchsia-600' : s.uplink === 'LTE' ? 'text-amber-600' : 'text-blue-600'}`}>{s.uplink}</span>
                    </div>
                    <div className="flex flex-col mt-1 bg-neutral-100 p-1 rounded">
                        <span className="text-[9px] text-neutral-400">UUID LÅS:</span>
                        <strong className="text-neutral-700">{s.id}</strong>
                    </div>
                </div>
            </Popup>
            
            {showSensorRanges ? (
              <Fragment>
                  {/* SIGINT Wi-Fi/OcuSync sniffe-radius (4000 meter) for DJI/COTS */}
                  <Circle 
                    center={[s.lat, s.lon]} 
                    radius={4000} 
                    pathOptions={{ color: isDetecting && !isAcousticMatch ? '#ef4444' : '#06b6d4', fillColor: isDetecting && !isAcousticMatch ? '#ef4444' : '#06b6d4', fillOpacity: 0.02, weight: 1.5, dashArray: "4 20" }}
                    className={isDetecting && !isAcousticMatch ? 'sensor-ring-alert' : ''}
                  >
                     <Tooltip sticky className="font-mono text-[9px] font-bold text-cyan-800 tracking-widest uppercase">SIGINT (2.4GHz) OVERWATCH - 4.0 KM</Tooltip>
                  </Circle>
                  
                  {/* Akustisk Lytte-radius (2000 meter) for Piston-engines som Shahed/Geran */}
                  <Circle 
                    center={[s.lat, s.lon]} 
                    radius={2000} 
                    pathOptions={{ color: isDetecting && isAcousticMatch ? '#ef4444' : '#f59e0b', fillColor: isDetecting && isAcousticMatch ? '#ef4444' : '#f59e0b', fillOpacity: 0.04, weight: 1.5, dashArray: "5 10" }}
                    className={isDetecting && isAcousticMatch ? 'sensor-ring-alert' : ''}
                  >
                     <Tooltip sticky className="font-mono text-[9px] font-bold text-amber-800 tracking-widest uppercase">ACOUSTIC LPI ZONE (CH-136) - 2.0 KM</Tooltip>
                  </Circle>
              </Fragment>
            ) : (
                <Circle 
                  center={[s.lat, s.lon]} 
                  radius={400} 
                  pathOptions={{ color: isDetecting ? '#ef4444' : '#3b82f6', fillColor: isDetecting ? '#ef4444' : '#3b82f6', fillOpacity: isDetecting ? 0.3 : 0.05, weight: isDetecting ? 3 : 1.5, dashArray: "4 4" }}
                  className={ringClass}
                />
            )}
          </Marker>
        )})}

        {tracks.map((track) => {
           const isFaded = track.status === 'FADED';
           const isUndetected = track.status === 'UNDETECTED';
           const physClass = track.physics_class;
           
           let renderedIcon = fadedTrackIcon;
           let markerColor = '#94a3b8'; 
           
           if (!isFaded && !isUndetected) {
               if (physClass === 'Heavy-ICE') { renderedIcon = heavyIceIcon; markerColor = '#f59e0b'; } 
               if (physClass === 'COTS-Hover') { renderedIcon = cotsHoverIcon; markerColor = '#ef4444'; } 
               if (physClass === 'Agile-FPV') { renderedIcon = agileFpvIcon; markerColor = '#d946ef'; } 
           } else if (isUndetected) {
               markerColor = '#475569';
           }

           const historyPositions = track.history.map(h => [h.lat, h.lon] as [number, number]);
           
           return (
           <div key={`container-${track.id}`}>
               <Marker 
                  position={[track.lat, track.lon]}
                  icon={renderedIcon}
                  opacity={isFaded ? 0.4 : 1.0}
               >
                 <Popup>
                   <div className="font-mono text-xs text-neutral-800">
                     <strong className={isFaded ? 'text-gray-500' : isUndetected ? 'text-blue-500' : 'text-red-500 font-bold'}>
                       {isFaded ? 'FADED GHOST TRACK' : isUndetected ? 'UNDETECTED (GOD MODE)' : 'CRITICAL THREAT'}
                     </strong><br/>
                     ID: {track.id}<br/>
                     Type: {track.type}<br/>
                     Velocity: {track.velocity} km/t (±{track.velocity_rmse})<br/>
                     Alt (Z-Level): {Math.round(track.alt)}m MSL<br/>
                     RMSE Accuracy: ±{track.rmse}m<br/>
                     Effector: {track.effector.join(', ')}
                   </div>
                 </Popup>
               </Marker>

               {historyPositions.length > 1 && (
                  <Polyline 
                     positions={historyPositions} 
                     pathOptions={{ color: markerColor, weight: 2, opacity: isFaded ? 0.2 : 0.6, dashArray: isFaded ? "2 6" : "4 4" }} 
                  />
               )}
               
               {!isFaded && track.rmse > 0 && (
                  <Circle 
                     center={[track.lat, track.lon]} 
                     radius={track.rmse} 
                     pathOptions={{ color: markerColor, fillColor: markerColor, fillOpacity: 0.1, weight: 1.5, dashArray: physClass === 'UNKNOWN' ? "5 5" : "" }}
                  />
               )}
           </div>
        )})}
      </MapContainer>
    </div>
  );
}
