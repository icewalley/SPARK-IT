#include <zephyr/kernel.h>
#include <zephyr/logging/log.h>
#include <zephyr/drivers/i2s.h>
#include <arm_math.h>
#include <math.h>
#include <stdint.h>
#include <zephyr/net/net_if.h>
#include <zephyr/net/wifi_mgmt.h>
#include <zephyr/net/ethernet.h>

#define PI 3.14159265358979f

LOG_MODULE_REGISTER(eudis_edge_node, LOG_LEVEL_INF);

/* ------------------------------------------------------------------
 * TASK 1: ACOUSTIC PIPELINE (I2S + CMSIS-DSP)
 * ------------------------------------------------------------------ */
#define I2S_NODE DT_NODELABEL(i2s0)
#define I2S_SAMPLERATE 16000
#define SAMPLES_PER_BLOCK 1024
#define BLOCK_SIZE (SAMPLES_PER_BLOCK * sizeof(int16_t))

K_MEM_SLAB_DEFINE_STATIC(rx_mem_slab, BLOCK_SIZE, 4, 4);

/* LPI Acoustic Deteksjon via Goertzel (Cortex-M33 FPU) */
float goertzel_mag(int16_t* data, int numSamples, int target_freq, int sample_rate) {
    int k = (int)(0.5f + ((float)numSamples * target_freq) / sample_rate);
    float omega = (2.0f * PI * k) / numSamples;
    float sine = arm_sin_f32(omega);
    float cosine = arm_cos_f32(omega);
    float coeff = 2.0f * cosine;
    float q0 = 0, q1 = 0, q2 = 0;
    
    for (int i = 0; i < numSamples; i++) {
        q0 = coeff * q1 - q2 + (float)data[i];
        q2 = q1;
        q1 = q0;
    }
    return sqrtf(q1 * q1 + q2 * q2 - q1 * q2 * coeff);
}

void acoustic_dsp_thread(void) {
    LOG_INF("Acoustic DSP Pipeline Initialized.");
    const struct device *i2s_dev = DEVICE_DT_GET(I2S_NODE);
    
    if (!device_is_ready(i2s_dev)) {
        LOG_ERR("I2S device not ready (Sensibel Mic)");
        return;
    }
    
    struct i2s_config i2s_cfg;
    i2s_cfg.word_size = 16;
    i2s_cfg.channels = 1; /* Venstre kanal bundet til jord */
    i2s_cfg.format = I2S_FMT_DATA_FORMAT_I2S;
    i2s_cfg.options = I2S_OPT_BIT_CLK_MASTER | I2S_OPT_FRAME_CLK_MASTER;
    i2s_cfg.frame_clk_freq = I2S_SAMPLERATE;
    i2s_cfg.mem_slab = &rx_mem_slab;
    i2s_cfg.block_size = BLOCK_SIZE;
    i2s_cfg.timeout = K_MSEC(200);

    if (i2s_configure(i2s_dev, I2S_DIR_RX, &i2s_cfg) < 0) {
        LOG_ERR("Failed to configure I2S RX");
        return;
    }
    if (i2s_trigger(i2s_dev, I2S_DIR_RX, I2S_TRIGGER_START) < 0) {
        LOG_ERR("Failed to start I2S RX");
        return;
    }
    
    LOG_INF("I2S DMA Audio Streaming Active. Starting Target Analysis...");
    
    void *mem_block;
    size_t block_size_rx;
    
    while (1) {
        // Hent raw PCM 16-bit fra sensiBel mikrofonen via Edge portP9
        if (i2s_read(i2s_dev, &mem_block, &block_size_rx) == 0) {
            int16_t *data = (int16_t *)mem_block;
            
            // Kjør Tonal vs Broadband Energy eval  
            // 3 kHz = Shahed-136 Piston engine spark
            float shahed_mag = goertzel_mag(data, SAMPLES_PER_BLOCK, 3000, I2S_SAMPLERATE);
            
            // 200 Hz = COTS Drone Blade Pass Frequency (DJI)
            float dji_mag = goertzel_mag(data, SAMPLES_PER_BLOCK, 200, I2S_SAMPLERATE);
            
            if (shahed_mag > 150000.0f) {
                LOG_WRN("[ALERT] SHAHED-136 Acoustic Match (Magnitude: %d)", (int)shahed_mag);
                // TODO: Signal Sensor Fusion Thread
            } else if (dji_mag > 80000.0f) {
                LOG_WRN("[ALERT] COTS UAS Acoustic Match (Magnitude: %d)", (int)dji_mag);
                // TODO: Signal Sensor Fusion Thread
            }

            // Frigi DMA RAM så driveren kan skyffle inn ny I2S chunk
            k_mem_slab_free(&rx_mem_slab, mem_block);
        }
    }
}
K_THREAD_DEFINE(acoustic_tid, 4096, acoustic_dsp_thread, NULL, NULL, NULL, 5, 0, 0);


/* ------------------------------------------------------------------
 * TASK 2: SIGINT 2.4GHz PIPELINE (nRF7002 Monitor Mode)
 * ------------------------------------------------------------------ */

// En rask sjekk om avsender-MAC (OUI) tilhører DJI (Sz DJI Technology Co)
static bool is_dji_oui(const uint8_t *mac) {
    if (mac[0] == 0x60 && mac[1] == 0x60 && mac[2] == 0x1F) return true;
    if (mac[0] == 0x08 && mac[1] == 0xEA && mac[2] == 0x40) return true;
    if (mac[0] == 0x34 && mac[1] == 0xD2 && mac[2] == 0x62) return true;
    return false;
}

// Callback for Rå 802.11 pakker
static void wifi_mgmt_event_handler(struct net_mgmt_event_callback *cb, uint32_t mgmt_event, struct net_if *iface) {
    // Dette VIL crashe CLANG IDE siden structene krever Zephyr include-trær, men kompilerer fint i West.
    // Her fanger vi Probe Requests / Video telemetry beacon frames:
    if (mgmt_event == NET_EVENT_WIFI_RAW_FRAME) {
        
        // I en ekte implementasjon ville payloaden bli lagt i Zephyrs `net_pkt` struct:
        // uint8_t src_mac[6]; net_pkt_read(pkt, src_mac, 6);
        uint8_t dummy_src_mac[6] = {0x60, 0x60, 0x1F, 0xAA, 0xBB, 0xCC}; 
        int8_t rssi_dbm = -65; // Eksempel verdi fra radiolink
        
        if (is_dji_oui(dummy_src_mac)) {
            LOG_WRN("[SIGINT ALERT] DJI Drone OcuSync/Wi-Fi Telemetry Detected! (RSSI: %d dBm)", rssi_dbm);
            // TODO: Trigge Sensor Fusion
        }
    }
}

static struct net_mgmt_event_callback wifi_cb;

void sigint_monitor_thread(void) {
    LOG_INF("Wi-Fi SIGINT Monitor Mode Thread Initialized. Booting nRF7002...");
    
    struct net_if *iface = net_if_get_default();
    if (!iface) {
        LOG_ERR("No primary network interface found for nRF7002");
        return;
    }

    // Aktivert L2 RX raw filter
    net_mgmt_init_event_callback(&wifi_cb, wifi_mgmt_event_handler, NET_EVENT_WIFI_RAW_FRAME);
    net_mgmt_add_event_callback(&wifi_cb);

    // Sett radioen i Monitor Mode
    struct wifi_mode_info mode;
    mode.mode = WIFI_MODE_MONITOR;
    
    if (net_mgmt(NET_REQUEST_WIFI_MODE, iface, &mode, sizeof(mode))) {
        LOG_ERR("Failed to set Wi-Fi Promiscuous / Monitor mode");
        return;
    }
    
    LOG_INF("nRF7002 Wi-Fi Monitor Mode ACTIVE. Passively sniffing 2.4 GHz spectrum... \xF0\x9F\x91\x80");

    while (1) {
        // Tråden kan ligge i hvile, callbacken utløses asynkront av Wi-Fi MAC layer interrupt
        k_sleep(K_SECONDS(1));
    }
}
K_THREAD_DEFINE(sigint_tid, 2048, sigint_monitor_thread, NULL, NULL, NULL, 5, 0, 0);


/* ------------------------------------------------------------------
 * TASK 3: SENSOR FUSION & LPI NETWORK (Bluetooth Mesh)
 * ------------------------------------------------------------------ */
void sensor_fusion_thread(void) {
    LOG_INF("Sensor Fusion & LPI Networking Thread Initialized.");
    
    while (1) {
        // TODO: Wait for Alarms/Events from Acoustic or SIGINT threads
        // TODO: Microsecond high-precision timestamping via k_cycle_get_32()
        // TODO: Bluetooth Mesh payload encoding (Node ID, Thread ID, Timestamp)
        // TODO: Transmit to Cluster Leader (LPI)
        
        k_sleep(K_MSEC(50));
    }
}
K_THREAD_DEFINE(fusion_tid, 2048, sensor_fusion_thread, NULL, NULL, NULL, 4, 0, 0);


int main(void)
{
    LOG_INF("\n=== EUDIS Drone Detektor Node Booting ===");
    LOG_INF("Platform: Nordic Thingy:91 X (nRF5340 + nRF7002 + nRF9151)");
    LOG_INF("Sensor: sensiBel SBM100B I2S MEMS");
    
    // Main thread can go to sleep, worker threads handle the heavy lifting asynchronously
    while (1) {
        k_sleep(K_SECONDS(10));
    }
    return 0;
}
