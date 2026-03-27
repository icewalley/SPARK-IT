# 🦅 Varde C2 & Nordic Edge Mesh
> **EUDIS Tactical C2: Edge AI Mesh Network for real-time autonomous drone detection.** 

*Bygget på dugnad. Drevet av europeisk forsvarsvilje.*

---

## 🌍 The Spirit of Dugnad & European Defense
I en tid hvor trusselkapsler og den sikkerhetspolitiske situasjonen i Europa endrer seg raskere enn noen sinne, har vi valgt åpenhet og samarbeid. **Varde C2** er resultatet av *Dugnad* – den rotfestede norske tradisjonen om at vi skaper det sterkeste forsvaret når vi løfter i flokk. 

Gjennom deling av kunnskap, åpen kildekode og felleskapsdrevet innovasjon bygger vi ikke bare teknologi; vi bygger en robust europeisk forsvarsvilje. Truslene vi står overfor respekterer ingen landegrenser, og det skal heller ikke forsvarsinnovasjonen vår gjøre.

### 🙏 En Stor Takk
Vår dypeste takknemlighet rettes til:
* **EUDIS (European Defence Fund Innovators Space)** for å arrangere et helt fantastisk hackathon. Dere har skapt en uerstattelig møteplass for dedikerte hoder.
* **Våre Mentorer og Fageksperter** for utrettelig veiledning, tålmodighet og uvurderlig operativ innsikt som har formet konseptet hele veien hit.
* **Med-deltakere og fellesskapet** – takk for konkurranseinstinktet, samarbeidet, og alle de fantastiske menneskene vi har møtt i løpet av disse intense døgnene!

---

## ⚡ Core Features (Hva vi har bygget)
Varde C2 og Edge AI Mesh-nettverket representerer en heldigital, LPI (Low Probability of Intercept) sensorkjede fra den stridende på bakken til operasjonssenteret:

- **📡 Multi-Modal Edge AI Firmware (Zephyr RTOS)**  
  Akustisk DSP Pipeline og passiv SIGINT sniffing kjører direkte på kanten (Nordic Thingy:91 X). Detekterer alt fra COTS-droner (DJI OcuSync) via 2.4GHz monitor-mode til akustiske asymmetriske trusler (Shahed/Geran 130Hz Piston-engines).
- **🕸️ Resilient Mesh Topology & Sensor Fusion**  
  Nodene bygger en dynamisk P2P-struktur via Bluetooth Mesh/Wi-Fi, med satelitt-/LTE-uplink kun fra Cluster Leaders for å minimere radiostøy og unngå spektrumanalyse-jamming (LPI).
- **🛰️ NATO-Interoperable C2 Tactical Dashboard (Next.js)**  
  Et lynraskt, reaktivt web-dashboard (Dark Mode / MGRS / SAPIENT integrasjon) som tegner opp sensorenes dekningsområde, live datatrafikk, og automatisk kalkulerer posisjoner via TDOA (Time-Difference-of-Arrival).
- **👁️ The Simulation Engine & "God Mode"**  
  Innebygget fysikkmotor og After-Action-Review verktøy (Playback) for analyse av hardware-utplassering. "God Mode" lar deg inspisere Ghost-tracks i 3D Spectrogram-oppløsning selv før sensorene har oppdaget dem.

---

## 🚀 Future Roadmap (Hva som kommer)
Åpen kildekode betyr at dette er bare begynnelsen. Veien videre:
- [ ] **Distribuert Maskinlæring:** Modelltrening for nye asymmetriske trusler (FPV-droner) fordelt på tvers av edge-noder.
- [ ] **SAPIENT Autofire / Effector Integration:** Sømløs to-veis integrasjon for automatisk aktivering av soft-kill (RF-jammere) eller hard-kill effektorer via C2 grensesnittet.
- [ ] **Zero-Trust Network Architecture:** Full ende-til-ende kryptografi for Mesh-nettverket med rullerende nøkler for å tåle node-kompromittering.

---

## 📜 Opphavsrett og Lisens (GNU GPLv3)
**Rettighetene tilhører Forsvaret, HV-01 Sensorområde.**

Dette prosjektet er stolt utgitt under **GNU General Public License v3.0**. 
Dette betyr at koden forblir fri og tilgjengelig for alle. Vi utfordrer hele det europeiske innovasjonsmiljøet til å ta koden, forbedre den, gaffel ("fork") den, og – kritisk nok – *dele fremskrittene tilbake med fellesskapet*. Sammen er vi sterkere.

---

<div align="center">
  <h3>🇺🇦 SLAVA UKRAINI! 🇺🇦</h3>
  <em>Heroyam Slava</em>
</div>
