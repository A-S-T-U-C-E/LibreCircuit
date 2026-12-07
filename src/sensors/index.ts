/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 */
export {
    luxToSensorVolts,
    normalizedToAdcVolts,
    temperatureToSensorVolts,
    ultrasonicDistanceCm,
    ultrasonicEchoUs,
} from "../sensors.js";
export { HcSr04Simulator, type HcSr04Options } from "./hcsr04.js";
export { Dht22Simulator, buildDht22Payload } from "./dht22.js";
export { StepperSimulator, type StepperOptions } from "./stepper.js";
export { Hx711Simulator } from "./hx711.js";
