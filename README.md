# LibreCircuit

<p align="center">
  <img src="media/logo.png" alt="Logo LibreCircuit" width="128" height="128" />
</p>

Noyau libre de **simulation électronique** (AVR / avr8js) destiné à être une dépendance npm pour :

- [HackCable](https://github.com/A-S-T-U-C-E/HackCable) — atelier de câblage draw2d
- d’autres hôtes (Kablix, eBlockly / µcBlockly, Velxio-like, etc.)

## Chaîne de dépendances

```
LibreCircuit  →  HackCable  →  eBlockly / hôtes
```

## Fonctionnalités (v0.9)

| Domaine | API |
|--------|-----|
| Multi-cartes AVR (**328P** / **Mega2560** ADC A0–A15) / **RP2040** | `EmulatorManager` · `MegaAvrRunner` · `RP2040Runner` · `loadUf2ForBoard` |
| **Worker** (hors thread UI) | `bindSimWorkerServer` · `SimWorkerClient` · push snapshots · entrées GPIO/ADC |
| Compile / HEX | `compileToHex` (LibrEduc) · `loadCodeForBoard` (HEX hôte / BDuino) |
| GPIO / ADC | listeners + `getPinSnapshots` |
| **Physique / sondes** | `evaluateLed`, fusible par rail (`evaluateNamedRailFuse`), `ProbeRegistry`, `events.fault` / `probe` |
| **I²C / SPI** | `Lcd1602I2cDevice`, `Ssd1306Device`, `Pca9685Device`, `Ds1307Device`, `Mpu6050Device`, `Ili9341SpiDevice` |
| **HC-SR04 / DHT22 / HX711** | `HcSr04Simulator`, `Dht22Simulator`, `Hx711Simulator` |
| **Stepper / HD44780** | `StepperSimulator`, `Hd44780` (I²C ou parallèle hôte) |
| **Netlist** | `Diagram`, `buildNetlist`, `peersOf`, import Wokwi / table MCU |
| **Série USART** | `onSerial` / `writeSerial` (+ Mega Serial1–3) · `events.on('serial')` |
| **microSD** | `SdCardSpiDevice` · `seedFat16` / `loadImage` / `exportImage` |
| **WS2812** | `Ws2812Decoder` |
| **PWM / servo** | `estimatePwmDuty`, `estimateServoAngleDeg` |
| **Capteurs** | `ultrasonicEchoUs`, `temperatureToSensorVolts`, `luxToSensorVolts`… |
| **Drivers** | `DriverRegistry`, `BUILTIN_DRIVERS` |

Feuille de route : [docs/ROADMAP.md](docs/ROADMAP.md).

## Installation

```bash
npm install librecircuit
# local :
# npm install ../LibreCircuit
```

## Exemples

```ts
import {
  EmulatorManager,
  compileToHex,
  DEFAULT_MCU_SKETCH,
  Ws2812Decoder,
  estimateServoAngleDeg,
} from "librecircuit";

const emu = new EmulatorManager();
emu.onSerial((chunk, boardId) => console.log(boardId, chunk));
emu.events.on("lifecycle", (e) => console.log(e.state));

const { hex } = await compileToHex(DEFAULT_MCU_SKETCH);
if (hex) {
  emu.loadCodeForBoard("uno-1", hex);
  emu.run();
  emu.writeSerial("ping\n", "uno-1");
}

// NeoPixel / servo (côté bridge hôte)
const neo = new Ws2812Decoder(8, 16); // 8 LED, 16 cycles/µs
const angle = estimateServoAngleDeg(emu.getRunner("uno-1")!.cpu, 9);

// Netlist pure
import { buildNetlist, diagramFromWokwi, peersOf } from "librecircuit";
const diagram = diagramFromWokwi(wokwiJson);
const netlist = buildNetlist(diagram);
peersOf(netlist, { partId: "uno", pin: "13" });
```

Le **pont overlays** (Wokwi / draw2d) reste dans HackCable : LibreCircuit ne dépend pas de draw2d ni de jQuery.

## Développement

```bash
npm install
npm run build
npm run type-check
```

## Licence

AGPL-3.0-or-later — voir `LICENSE` et `NOTICE`.  
Code issu / étendu depuis le module simulation de HackCable (A-S-T-U-C-E).
