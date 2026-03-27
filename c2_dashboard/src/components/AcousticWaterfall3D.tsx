"use client";
import React, { useEffect, useRef, useState } from 'react';
import { FastForward, Play, Rewind, Zap, Pause, History } from 'lucide-react';

// Pseudo-random generator based on track ID hashing to guarantee identical profile per unique drone
function sfc32(a: number, b: number, c: number, d: number) {
  return function() {
    a >>>= 0; b >>>= 0; c >>>= 0; d >>>= 0; 
    let t = (a + b) | 0;
    a = b ^ b >>> 9;
    b = c + (c << 3) | 0;
    c = (c << 21 | c >>> 11);
    d = d + 1 | 0;
    t = t + d | 0;
    c = c + t | 0;
    return (t >>> 0) / 4294967296;
  }
}

function getDroneProfile(trackId: string) {
    let seed = 0;
    for (let i = 0; i < trackId.length; i++) seed = Math.imul(31, seed) + trackId.charCodeAt(i) | 0;
    const r = sfc32(seed, seed*2, seed*3, seed*4);

    return {
        iceFundamental: Math.floor(10 + r() * 10),      // Bin 10 to 20
        iceHarmonicDrop: 12 + Math.floor(r() * 6),      // Spacing 12 to 18
        cotsFundamental: Math.floor(40 + r() * 20),     // Bin 40 to 60
        fpvBasePeak: 60 + r() * 30,                     // Bin 60 to 90
        fpvScreamWidth: 15 + r() * 15,                  // Doppler intensity
        noiseBase: r() * 0.05 + 0.01
    };
}

export default function AcousticWaterfall3D({ threatClass, trackId, status }: { threatClass: string, trackId: string, status: 'ACTIVE' | 'FADED' | 'UNDETECTED' }) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isGhost = status === 'FADED' || status === 'UNDETECTED';
    const [uiSpeed, setUiSpeed] = useState(isGhost ? 0.0 : 1.0);
    const speedRef = useRef(isGhost ? 0.0 : 1.0);
    
    // For Ghost track playback restrictions
    const MAX_REC_FRAMES = 400; // ~6.5 seconds of historical logging

    const changeSpeed = (s: number) => {
        setUiSpeed(s);
        speedRef.current = s;
    };

    const restartPlayback = () => {
        // We handle rewind locally in the canvas block by resetting phase
        changeSpeed(1.0);
    };

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        
        const dpr = window.devicePixelRatio || 1;
        const rect = canvas.getBoundingClientRect();
        
        canvas.width = rect.width * dpr;
        canvas.height = rect.height * dpr;
        
        const ctx = canvas.getContext('2d', { alpha: false }); 
        if (!ctx) return;
        ctx.scale(dpr, dpr);

        let animationFrameId: number;
        
        const HISTORY_SIZE = 70; 
        const NUM_BINS = 120;    
        const history: Float32Array[] = [];

        // Determine unique physical acoustic attributes for exactly THIS drone
        const profile = getDroneProfile(trackId);

        let generatedFrames = 0;
        let phase = 0;
        let stepAccumulator = 0.0;
        
        // Generator function creates one "row" / FFT slice over 120 frequency bins
        const generateSlice = (currPhase: number) => {
            const nextSlice = new Float32Array(NUM_BINS);
            const isIce = threatClass === 'Heavy-ICE';
            const isFpv = threatClass === 'Agile-FPV';
            const isCots = threatClass === 'COTS-Hover';
            
            for (let i = 0; i < NUM_BINS; i++) {
                let amp = Math.random() * profile.noiseBase + 0.01; // Randomized noise floor

                if (isIce) {
                    if (Math.abs(i - profile.iceFundamental) < 3) amp += 0.6 * Math.abs(Math.sin(currPhase * 4)) + 0.3; 
                    if (Math.abs(i - (profile.iceFundamental + profile.iceHarmonicDrop)) < 2) amp += 0.4 * Math.random() + 0.1; 
                    if (Math.abs(i - (profile.iceFundamental + profile.iceHarmonicDrop * 2)) < 1) amp += 0.2 * Math.random(); 
                } else if (isFpv) {
                    const dopplerShift = Math.sin(currPhase * 1.5) * profile.fpvScreamWidth; 
                    const peakBin = profile.fpvBasePeak + dopplerShift;
                    if (Math.abs(i - peakBin) < 4) amp += 0.8 + Math.random() * 0.2; 
                    if (Math.abs(i - peakBin + 15) < 2) amp += 0.4; 
                    if (Math.random() < 0.05) amp += 0.3; 
                } else if (isCots) {
                    if (Math.abs(i - profile.cotsFundamental) < 2) amp += 0.7; 
                    if (Math.abs(i - (profile.cotsFundamental + 10)) < 1) amp += 0.9; 
                    if (Math.abs(i - (profile.cotsFundamental + 20)) < 2) amp += 0.5; 
                } else {
                    if (i > 10 && i < 30) amp += 0.2 * Math.random();
                }

                nextSlice[i] = Math.min(1.0, amp);
            }
            return nextSlice;
        };

        // PRE-FILL HISTORY
        if (isGhost) {
            // For ghosts, prefill the waterfall canvas with 70 historical frames immediately so it looks like a frozen recording, not empty space
            for (let k = 0; k < HISTORY_SIZE; k++) {
                history.unshift(generateSlice(phase));
                phase += 0.05;
                generatedFrames++;
            }
        } else {
            // Fill with empty silence initially to avoid sudden wall popup
            for (let i = 0; i < HISTORY_SIZE; i++) history.push(new Float32Array(NUM_BINS));
        }

        const render = () => {
            const width = rect.width;
            const height = rect.height;

            const speed = speedRef.current;
            stepAccumulator += speed;

            // Optional Rewind reset logic triggered from UI hack
            if (speed === -1) {
                // Secret rewind code flag
                generatedFrames = 0; phase = 0; speedRef.current = 1.0; setUiSpeed(1.0);
                history.fill(new Float32Array(NUM_BINS));
            }

            let didAdvance = false;

            while (stepAccumulator >= 1.0) {
                // Historical playback limit
                if (isGhost && generatedFrames >= MAX_REC_FRAMES) {
                    setUiSpeed(0);
                    speedRef.current = 0;
                    stepAccumulator = 0;
                    break;
                }

                stepAccumulator -= 1.0;
                didAdvance = true;

                const slice = generateSlice(phase);
                phase += 0.05;
                generatedFrames++;

                history.unshift(slice);
                history.pop();
            }

            // Always render at 60fps, but elements will look paused if `didAdvance` is false
            const isIce = threatClass === 'Heavy-ICE';
            const isFpv = threatClass === 'Agile-FPV';
            const isCots = threatClass === 'COTS-Hover';
            
            let colorHue = 150; 
            if (isIce) colorHue = 25;   
            if (isFpv) colorHue = 290;  
            if (isCots) colorHue = 0;   

            // Base Map
            ctx.fillStyle = '#050505'; 
            ctx.fillRect(0, 0, width, height);

            const originX = width * 0.10;
            const originY = height * 0.85;
            
            const dx = (width * 0.65) / NUM_BINS; 
            const dzX = 2.5;                      
            const dzY = -4.0;                     
            const ampScale = 140;                 

            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';

            for (let z = HISTORY_SIZE - 1; z >= 0; z--) {
                const zSlice = history[z];
                const ageFactor = 1.0 - (z / HISTORY_SIZE); 
                
                const startX = originX + z * dzX;
                const startY = originY + z * dzY;

                ctx.beginPath();
                ctx.moveTo(startX, startY);

                for (let i = 0; i < NUM_BINS; i++) {
                    const x = startX + i * dx;
                    const y = startY - (zSlice[i] * ampScale);
                    ctx.lineTo(x, y);
                }
                
                ctx.lineTo(startX + (NUM_BINS - 1) * dx, startY); 
                ctx.closePath();

                // Make the ghosts look ever so slightly muted/grayscale compared to live
                const satBase = isGhost ? 50 : 80;
                const lightness = 5 + (ageFactor * 35); 
                const alphaFill = 0.6 * ageFactor;      
                
                ctx.fillStyle = `hsla(${colorHue}, ${satBase}%, ${lightness}%, ${alphaFill})`;
                ctx.fill();

                ctx.strokeStyle = `hsla(${colorHue}, ${satBase + 20}%, 60%, ${ageFactor * 0.9})`;
                ctx.lineWidth = z === 0 ? 2.5 : 0.8; 
                
                if (z === 0 && !isGhost) {
                    ctx.shadowColor = `hsla(${colorHue}, 100%, 50%, 0.8)`;
                    ctx.shadowBlur = 10;
                } else {
                    ctx.shadowBlur = 0;
                }
                
                ctx.stroke();
            }

            ctx.shadowBlur = 0;
            ctx.fillStyle = '#6b7280'; 
            ctx.font = '10px monospace';
            ctx.fillText("0Hz", originX, originY + 15);
            ctx.fillText("8kHz (Nyquist)", originX + (NUM_BINS-1)*dx + 10, originY + 15);

            ctx.fillText("Amplitude (dBFS)", originX - 90, originY - ampScale);
            ctx.beginPath();
            ctx.setLineDash([2, 4]);
            ctx.moveTo(originX - 10, originY - ampScale);
            ctx.lineTo(originX + width * 0.8, originY - ampScale);
            ctx.strokeStyle = `hsla(0, 100%, 50%, 0.3)`;
            ctx.stroke();
            ctx.setLineDash([]); 

            animationFrameId = requestAnimationFrame(render);
        };

        render();

        return () => cancelAnimationFrame(animationFrameId);
    }, [threatClass, trackId, isGhost]);

    return (
        <div className="w-full h-full relative group" style={{ minHeight: '300px' }}>
            <canvas 
                ref={canvasRef} 
                className="absolute inset-0 w-full h-full rounded shadow-[inset_0_0_20px_rgba(0,0,0,1)] bg-[#050505]"
            />
            {/* Overlay Indicator */}
            {isGhost && (
              <div className="absolute top-4 left-4 flex items-center gap-2 bg-neutral-900/80 border border-neutral-700 p-2 rounded px-3 pointer-events-none">
                 <History className="w-4 h-4 text-neutral-400" />
                 <span className="text-[10px] text-neutral-400 font-bold tracking-widest uppercase break-words">SAPIENT RECORDING PLBK</span>
                 {uiSpeed === 0 && <span className="text-red-500 font-bold text-[10px] ml-2 animate-pulse">PAUSED</span>}
              </div>
            )}
            
            <div className="absolute top-4 right-4 bg-neutral-900/80 border border-emerald-900/50 rounded flex gap-1 p-1 backdrop-blur-md transition-opacity z-10 shadow-[0_5px_15px_rgba(0,0,0,0.5)]">
               {isGhost ? (
                 <>
                   <button onClick={() => changeSpeed(-1)} className="p-1.5 rounded transition-colors text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20" title="Restart Capture">
                       <Rewind className="w-4 h-4" />
                   </button>
                   {uiSpeed === 0 ? (
                       <button onClick={() => changeSpeed(1.0)} className={`p-1.5 rounded transition-colors ${uiSpeed === 1.0 ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20'}`} title="Play Log">
                         <Play className="w-4 h-4" />
                       </button>
                   ) : (
                       <button onClick={() => changeSpeed(0.0)} className={`p-1.5 rounded transition-colors ${uiSpeed === 0.0 ? 'bg-amber-500/20 text-amber-500 font-bold' : 'text-neutral-500 hover:text-amber-500 hover:bg-amber-900/20'}`} title="Pause">
                         <Pause className="w-4 h-4" />
                       </button>
                   )}
                   <button onClick={() => changeSpeed(3.0)} className={`p-1.5 rounded transition-colors ${uiSpeed === 3.0 ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20'}`} title="Fast Fwd">
                       <FastForward className="w-4 h-4" />
                   </button>
                 </>
               ) : (
                <>
                  <button onClick={() => changeSpeed(0.25)} className={`p-1.5 rounded transition-colors ${uiSpeed === 0.25 ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20'}`} title="Sakte Film (0.25x)">
                      <Rewind className="w-4 h-4" />
                  </button>
                  <button onClick={() => changeSpeed(1.0)} className={`p-1.5 rounded transition-colors ${uiSpeed === 1.0 ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20'}`} title="Normal Hastighet (1x)">
                      <Play className="w-4 h-4" />
                  </button>
                  <button onClick={() => changeSpeed(3.0)} className={`p-1.5 rounded transition-colors ${uiSpeed === 3.0 ? 'bg-emerald-500/20 text-emerald-400 font-bold' : 'text-neutral-500 hover:text-emerald-500 hover:bg-emerald-900/20'}`} title="Rask (3x)">
                      <FastForward className="w-4 h-4" />
                  </button>
                  <button onClick={() => changeSpeed(8.0)} className={`p-1.5 rounded transition-colors flex items-center font-bold text-[10px] gap-1 px-3 ${uiSpeed === 8.0 ? 'bg-red-500/20 text-red-500' : 'text-neutral-500 hover:text-red-500 hover:bg-red-900/20'}`} title="MAX (8x) Analysering">
                      <Zap className="w-3.5 h-3.5"/> MAX
                  </button>
                </>
               )}
            </div>
        </div>
    );
}
