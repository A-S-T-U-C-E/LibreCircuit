# Feuille de route LibreCircuit

Objectif : rapprocher le noyau des capacités utiles de **Kablix**, **Wokwi**, **Velxio** (simulation), sans embarquer d’UI.

## Fait (v0.2)

- [x] Bus d’événements (`SimEventBus` : serial, gpio, lifecycle, fault)
- [x] USART bidirectionnelle (`onSerial` / `writeSerial`)
- [x] Décodeur **WS2812** (`Ws2812Decoder`)
- [x] Estimation **PWM / servo** (`estimateServoAngleDeg`, `estimatePwmDuty`)
- [x] Helpers **capteurs** (ADC, ultrason, lux, température)
- [x] **Registre de drivers** + builtins (LED, servo, NeoPixel, HC-SR04…)

## Consommé par HackCable (étape 1)

- [x] Moniteur série UI (`onSerial` / `writeSerial`)
- [x] Bridge servo → `estimateServoAngleDeg`
- [x] Bridge NeoPixel → `Ws2812Decoder`
- [x] Capteurs AO → helpers ADC + molette

## Fait (v0.3) — netlist

- [x] Modèle pur `Diagram` / `Wire` / `Part` / `Net`
- [x] `buildNetlist` (union-find)
- [x] Requêtes `peersOf`, `mcuPinPeers`
- [x] Adaptateur table MCU HackCable → diagramme
- [x] Import / export Wokwi `diagram.json` (parts + connections)

## Fait (v0.4) — bus & ultrason

- [x] TWI + SPI sur `AVRRunner` + `BusDeviceRegistry`
- [x] Devices : `Lcd1602I2cDevice`, `Ssd1306Device`, `I2cMemoryDevice`, `Hd44780`
- [x] `HcSr04Simulator` (TRIG → ECHO)
- [x] `EmulatorManager.attachI2cDevice` / `attachSpiDevice`

## Consommé par HackCable (étape bus)

- [x] Bridge LCD1602 / LCD2004 I²C → `Lcd1602I2cDevice` (pins backpack)
- [x] Bridge SSD1306 → `Ssd1306Device` + framebuffer overlay
- [x] Bridge HC-SR04 → `HcSr04Simulator.scheduleEcho` (TRIG/ECHO + molette distance)

## Fait (v0.5) — PCA9685 / DHT22 / adresses

- [x] `Pca9685Device` (16× PWM I²C)
- [x] `Dht22Simulator` + `buildDht22Payload`
- [x] `resolveI2cAddress` (hôte)

## Consommé par HackCable (étape capteurs+)

- [x] Adresse I²C LCD/OLED via `i2cAddress` / `data-i2c-address`
- [x] Bridge DHT22 (molette T° / Maj+molette humidité)
- [x] Bridge PIR (clic = mouvement, OUT actif haut)
- [x] NeoPixel ring + matrix (`setPixel`)

## Fait (v0.6) — stepper / TFT

- [x] `StepperSimulator` (bobines A±/B±)
- [x] `Ili9341SpiDevice` + `ili9341ToRgba` (RAMWR RGB565)

## Consommé par HackCable (étape actionneurs+)

- [x] Bridge stepper NEMA + biaxial (angles overlays)
- [x] Bridge membrane keypad (matrice R/C)
- [x] Bridge ILI9341 SPI → canvas Wokwi

## Fait (v0.6.1) — durcissement simu

- [x] HD44780 : init 4 bits LiquidCrystal (quartets isolés)
- [x] Alias I²C LCD `0x27` ↔ `0x3F`
- [x] Keypad / stepper synchronisés sur GPIO (pas seulement poll 50 ms)
- [x] ILI9341 : CS actif bas + fenêtre CASET/PASET
- [x] SSD1306 dirty flag ; clamp distance HC-SR04 / climat DHT22

## Fait (v0.7) — PCA9685 / RTC / NTC

- [x] `Ds1307Device` (RTC BCD)
- [x] Catalogue HackCable `Pca9685Element` + bridge angles
- [x] Bridge DS1307 (horloge live) + NTC (ADC + molette °C)

## Fait (v0.8) — IMU / balance / GPIO morts

- [x] `Mpu6050Device` (WHO_AM_I + accel/gyro)
- [x] `Hx711Simulator` (DT/SCK 24 bits)
- [x] Bridge HackCable : tilt, HeartBeat, relais KS2E COIL1, MPU6050, HX711
- [x] LCD parallèle 4 bits (RS/E/D4–D7 → `Hd44780`)

## Fait (v0.9) — plan « rattrapage Kablix » (socle)

- [x] **RP2040** : `RP2040Runner` + UF2 / HEX + `EmulatorManager.loadUf2ForBoard`
- [x] Bridge HackCable : bindings LED via **netlist LC** + R série
- [x] **Physique LED** : `evaluateLed` (luminosité / brûlage) + fautes `events.fault`
- [x] **Sondes** : `ProbeRegistry` + événement `probe` (plotter hôte)

## Fait (v0.9.1) — Pico bootrom + bridge + relais

- [x] Bootrom B1 vendorié (`bootrom-b1.ts`) + `loadHexIntoFlash` XIP
- [x] Map silk **Nano RP2040 Connect** → GPIO + bridge HackCable (`onRpGpio`, LED D13)
- [x] Relais KS2E : bobine + forward P1→NO1 (contacts NO)

## Fait (v0.9.2) — UF2 UI + NC1 + servo

- [x] Bouton **Firmware** HackCable (`.hex` / `.uf2`) + `loadBoardUf2` / `loadBoardRp2040Hex`
- [x] Relais : forward P1→**NC1** (bobine OFF) / NO1 (ON)
- [x] Physique servo : `evaluateServo` + `isPoweredNet` (pas d’alim → bloqué)

## Fait (v0.9.3) — I²C/SPI Pico + Mega + courts-circuits

- [x] `RpI2cBusHandler` / `RpSpiBusRouter` + `RP2040Runner.bus` (I2C0 / SPI0)
- [x] `EmulatorManager.attachI2cDevice` / `attachSpiDevice` pour slots Pico
- [x] Map Mega 2560 (sous-ensemble D0–D13 / A0–A5 / SDA·20 / SCL·21 → 328P)
- [x] Physique : `detectGpioShort` / `detectRailShorts` (GPIO↔GND/VCC, rail↔rail)

## Fait (v0.9.4) — bus1 Pico + CS auto + fusible

- [x] `RP2040Runner.bus1` / `busAt(0|1)` (I2C1 / SPI1)
- [x] `attachI2cDevice` / `attachSpiDevice` : option `bus` + `cs` (GPIO AVR/Pico)
- [x] `SpiCsTracker` : CS actif bas → `selectSpi` automatique
- [x] Physique : `evaluateFuse` / `estimateShortCurrentMa` (défaut → fusible grillé)
- [x] HackCable : ILI9341 CS/DC sur Pico + fusible sur fautes court-circuit

## Fait (v0.9.5) — SD SPI + IR NEC + budget rail

- [x] `SdCardSpiDevice` : init SPI (CMD0/8/55/ACMD41) + lecture/écriture blocs
- [x] `IrReceiverSimulator` / `necPulseEdges` (trame NEC pour IRremote)
- [x] `evaluateRailBudget` / `TYPICAL_LOAD_MA` (surcharge / sous-tension)
- [x] HackCable : bridge `MicrosdCardElement`, `IRReceiver` + `IRRemote`, fautes rail

## Fait (v0.9.6) — Mega 2560 socle + FAT16 + drop

- [x] Map Mega 2560 complète (D0–D53 / A0–A15 → ports A–L)
- [x] `MegaAvrRunner` : flash 256K, SRAM 8K, GPIO A–L, Timer0/1/2 + USART0 (vecteurs Mega)
- [x] `loadCodeForBoard` / compile : option `mcu: "2560"` + FQBN mega
- [x] FAT16 : `createFat16Image` / `seedFat16` (README.TXT, HELLO.TXT)
- [x] `evaluateVoltageDrop` (chute I·R pédagogique)

## Fait (v0.9.7) — Mega Timers/USART + image SD

- [x] Mega : Timer3–5 + USART1–3 (vecteurs / registres Mega) sur `MegaAvrRunner`
- [x] `writeSerialChannel` / callbacks Serial1–3 (fallback moniteur `[Sn]`)
- [x] SD : `loadImage` / `exportImage` (+ HackCable `loadSdDiskImage` / `exportSdDiskImage`)
- [x] Catalogue lycée : abandonné (catégories HackCable déjà en place)

## Fait (v0.9.8) — ADC Mega + fusible par rail

- [x] Mega : `megaAdcConfig` 16 canaux (MUX5 → A8–A15), IRQ 0x3A, refs 1.1 V / 2.56 V
- [x] Snapshots / sondes Mega (A0–A15) ; HackCable ADC A0–A15
- [x] Fusible par rail nommé : `detectNamedRailShorts` / `evaluateNamedRailFuse` / `evaluateFusesForNetlist`

## Fait (v0.9.9) — Worker multi-cartes

- [x] Protocole `SimWorkerCommand` / `SimWorkerReply` (v1)
- [x] `bindSimWorkerServer` (EmulatorManager dans Worker / MessagePort)
- [x] `SimWorkerClient` (load HEX/UF2, run/stop/pause, série, sondes, snapshots)
- [x] Coalescing GPIO ~30 Hz pour ne pas saturer le bus messages

## Consommé par HackCable (v0.9.9+)

- [x] Oscillo sondes (`web/sim-probe-panel.ts`) : grille 0–5 V, fenêtre 2/5/10 s, légende, clic broche
- [x] Worker optionnel : `?worker=1` → `web/sim.worker.ts` + miroir firmware (overlays restent UI)

## Fait (v0.10.0) — Bridge snapshots worker

- [x] Push périodique `pinSnapshotsPush` + `startSnapshotPush` / `stopSnapshotPush`
- [x] Entrées distantes : `setGpioInput` / `setAdcChannel` / `setRpGpioInput`
- [x] HackCable : `SimulationBridge.applySnapshotOutputs` (LED / RGB / segments)
- [x] `?worker=1` : miroir + push → overlays (I²C/SPI/NeoPixel : v0.10.1–0.10.2)

## Fait (v0.10.1) — Devices I²C/SPI dans le worker

- [x] `attachBuiltinI2c` / `attachBuiltinSpi` (lcd1602, ssd1306, sd, ili9341) + `deviceStatePush`
- [x] `WorkerDeviceRegistry` + `setIliDc`
- [x] HackCable : miroir attach + `applyWorkerDeviceStates` (LCD / OLED / ILI)

## Fait (v0.10.2) — NeoPixel worker + mode exclusif

- [x] `attachBuiltinNeo` / `detachNeo` + états `neopixel` dans `deviceStatePush`
- [x] HackCable : `mirrorNeopixelsToWorker` / `applyWorkerDeviceStates` (couleurs)
- [x] `?worker=exclusive` : pas de `run()` UI ; entrées via `mirrorInputsToWorker` ; overlays via snapshots

## Fait (v0.10.3) — ADC différentiel Mega

- [x] `megaAdcMuxChannels` : Table 26-4 complète (62 entrées) — single A0–A15 + diff 1×/10×/200× (MUX5)
- [x] Tests conversion `ADC1−ADC0×10`, `ADC8−ADC9×1`, A8 single-ended

## Fait (v0.10.4) — Exclusif sans HEX UI + ADC signé

- [x] `markRemoteFirmware` / `hasFirmware` : slot distant sans runner UI
- [x] HackCable `?worker=exclusive` : charge HEX uniquement dans le worker
- [x] `installSignedDifferentialAdc` sur Mega (complément à 2 −512…511) + `decodeDifferentialAdc`

## Prochaines étapes (noyau)

_(socle worker / Mega ADC clos — suite selon besoins hôtes)_

## Compilation (frontière volontaire)

LibreCircuit **ne réimplémente pas** `arduino-cli` (déjà dans BDuino / S4E Electron / hôtes desktop).

| Besoin | Qui |
|--------|-----|
| Simu navigateur (réseau OK) | `compileToHex` → LibrEduc (`compile.libreduc.cc`) |
| Offline / libs / flash carte | **BDuino** desktop (arduino-cli) → injecte le HEX |
| Simu sans réseau | `loadCodeForBoard` / HackCable `loadBoardHex` |

Pas de toolchain offline dans le noyau : une seule source de vérité pour le vrai build.

## Hors scope du noyau

Éditeur 2D, moniteur série UI, oscillo, badges pédagogiques, **arduino-cli / upload carte** → hôtes (HackCable, BDuino, Kablix, eBlockly).
