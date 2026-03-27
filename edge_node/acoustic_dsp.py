"""
Phase 2 & 6 - Acoustic DSP Simulation
Generates mathematical representation of a simulated microphone array input.
Expands to include 2-Stroke Boxermotors (Shahed-136).
"""
import numpy as np
from scipy.signal import spectrogram
import base64
import json

def simulate_raw_audio(duration: float = 1.0, sample_rate: int = 16000, threat_type: str = "none") -> np.ndarray:
    """
    Simulates a raw acoustic waveform.
    If a threat is present, superimposes specific UAV frequency signatures.
    """
    t = np.linspace(0, duration, int(duration * sample_rate), endpoint=False)
    # Background environmental noise
    noise = np.random.normal(0, 0.1, size=t.shape)
    
    if threat_type == "multirotor":
        # Simulate multi-rotor drone blade pass frequency and harmonics
        # Base frequency ~ 120Hz, plus 2nd and 3rd harmonics
        f0 = 120.0
        drone_sig = (
            0.5 * np.sin(2 * np.pi * f0 * t) +
            0.25 * np.sin(2 * np.pi * (f0 * 2) * t) +
            0.1 * np.sin(2 * np.pi * (f0 * 3) * t)
        )
        return noise + drone_sig
        
    elif threat_type == "shahed":
        # Simulate MD550 2-stroke boxer engine (commonly used in Shahed/Geran)
        # Deep acoustic footprint: base freq around ~50Hz (~3000 RPM) with heavy, loud harmonics at 100Hz, 150Hz
        f0 = 50.0
        drone_sig = (
            0.8 * np.sin(2 * np.pi * f0 * t) +
            0.6 * np.sin(2 * np.pi * (f0 * 2) * t) +
            0.4 * np.sin(2 * np.pi * (f0 * 3) * t) +
            0.2 * np.sin(2 * np.pi * (f0 * 4) * t)
        )
        return noise + drone_sig
    
    return noise

def generate_log_mel_spectrogram(audio: np.ndarray, sample_rate: int = 16000) -> np.ndarray:
    """
    Computes a simplified spectrogram representing the log-Mel energy.
    """
    f, t, Sxx = spectrogram(audio, fs=sample_rate, nperseg=256, noverlap=128)
    log_spec = np.log10(Sxx + 1e-10)
    # Severe downsampling for LEO bandwidth constraints
    compressed_spec = log_spec[::4, ::4] 
    return compressed_spec

def encode_spectrogram_to_base64(spec: np.ndarray) -> str:
    float16_arr = spec.astype(np.float16)
    return base64.b64encode(float16_arr.tobytes()).decode('utf-8')

def process_microphone_reading(threat_type: str = "none") -> str:
    raw_audio = simulate_raw_audio(duration=0.5, threat_type=threat_type)
    log_mel = generate_log_mel_spectrogram(raw_audio)
    return encode_spectrogram_to_base64(log_mel)

if __name__ == "__main__":
    b64_str = process_microphone_reading(threat_type="shahed")
    print(f"Generated base64 payload length (Shahed profile): {len(b64_str)} bytes")
