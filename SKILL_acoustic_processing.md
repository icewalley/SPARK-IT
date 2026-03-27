/**
 * SKILL: Acoustic Edge Processing (ESP32-S3)
 * DESCRIPTION: Defines the constraints and logic flow for executing drone detection
 * natively on ESP32 microcontrollers using the Goertzel algorithm instead of FFT 
 * to conserve memory.
 * 
 * TARGET: Shahed-136 (MD-550 piston engine) 
 * HARMONICS: 133 Hz, 266 Hz, 400 Hz, 533 Hz
 */

# ESP32-S3 Acoustic Edge Processing Pipeline (Simulation Mode)

## OBJECTIVE
Write the C++ firmware structure for an ESP32-S3 microcontroller to perform real-time acoustic drone detection using an I2S MEMS microphone. The target is the Shahed-136 (MD-550 piston engine). Until hardware arrives, the code must support a simulation mode that reads a raw PCM audio array from memory instead of the physical I2S bus.

## TECHNICAL CONSTRAINTS & LOGIC
- **Framework**: Use the ESP-IDF framework (or Arduino IDE with ESP32 core) and include the `esp_dsp.h` library for hardware-accelerated math operations.
- **Input Stage**: Configure I2S to read 16-bit mono audio at a 16 kHz sample rate.
- **Signal Processing (The Core Logic)**:
  - **DO NOT** use a standard Fast Fourier Transform (FFT). It consumes too much memory and power for continuous listening.
  - Implement the **Goertzel Algorithm** to extract tonal energy at specific target frequencies.
  - **Target Frequencies for Shahed-136**: Calculate bins for the fundamental frequency and first three harmonics of an engine running between 4000 and 6000 RPM (approx. 133 Hz, 266 Hz, 400 Hz, 533 Hz, and specific propeller blade-pass frequencies up to 3 kHz).
- **Detection Metric (Tonal vs. Broadband)**:
  - Calculate the total broadband energy of the sampled audio frame.
  - Calculate the sum of the tonal energy at the specific Goertzel frequencies.
  - Trigger a true boolean threat detection ONLY if the ratio of (Target Tonal Energy / Broadband Noise Energy) exceeds a configurable threshold `THREAT_RATIO_THRESHOLD`.
- **Output**: When a threat is detected, construct a lightweight binary payload (Threat ID, Tonal Ratio Score, Timestamp) ready for BLE Mesh transmission.

## DELIVERABLES
Generate the complete `main.cpp` file. Ensure the Goertzel algorithm function: 
1. Is heavily commented.
2. Is optimized for the ESP32-S3's FPU.
3. Includes a compiler flag `#define SIMULATION_MODE 1` that bypasses the I2S setup and feeds a dummy sine-wave array into the Goertzel filter to verify the math works before hardware integration.
