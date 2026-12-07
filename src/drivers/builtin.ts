/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Descripteurs builtins (LED, servo, NeoPixel, capteurs…) pour le registre.
 */
import type { ComponentDriverDesc } from "./types.js"
import { defaultDriverRegistry } from "./registry.js"

/** Catalogue minimal aligné sur les overlays Wokwi / bridge HackCable. */
export const BUILTIN_DRIVERS: ComponentDriverDesc[] = [
    {
        id: "led",
        capability: "led",
        pins: [
            { name: "A", role: "digital" },
            { name: "C", role: "gnd" },
        ],
        summary: "LED simple (anode / cathode).",
    },
    {
        id: "rgb-led",
        capability: "rgb-led",
        pins: [
            { name: "R", role: "digital" },
            { name: "G", role: "digital" },
            { name: "B", role: "digital" },
            { name: "COM", role: "gnd" },
        ],
    },
    {
        id: "pushbutton",
        capability: "button",
        pins: [
            { name: "1.l", role: "digital" },
            { name: "1.r", role: "digital" },
            { name: "2.l", role: "digital" },
            { name: "2.r", role: "digital" },
        ],
    },
    {
        id: "potentiometer",
        capability: "potentiometer",
        pins: [
            { name: "GND", role: "gnd" },
            { name: "SIG", role: "analog" },
            { name: "VCC", role: "power" },
        ],
    },
    {
        id: "servo",
        capability: "servo",
        pins: [
            { name: "PWM", role: "pwm" },
            { name: "V+", role: "power" },
            { name: "GND", role: "gnd" },
        ],
        summary: "Servomoteur — angle via OCR PWM (Timer1 pins 9/10).",
    },
    {
        id: "neopixel",
        capability: "neopixel",
        pins: [
            { name: "DIN", role: "data" },
            { name: "VDD", role: "power" },
            { name: "GND", role: "gnd" },
        ],
        summary: "WS2812 — utiliser Ws2812Decoder sur les fronts DIN.",
    },
    {
        id: "buzzer",
        capability: "buzzer",
        pins: [
            { name: "+", role: "digital" },
            { name: "-", role: "gnd" },
        ],
    },
    {
        id: "hc-sr04",
        capability: "sensor-digital",
        pins: [
            { name: "VCC", role: "power" },
            { name: "TRIG", role: "digital" },
            { name: "ECHO", role: "digital" },
            { name: "GND", role: "gnd" },
        ],
        summary: "Ultrason — ultrasonicEchoUs(distanceCm).",
    },
    {
        id: "dht22",
        capability: "sensor-digital",
        pins: [
            { name: "VCC", role: "power" },
            { name: "SDA", role: "data" },
            { name: "GND", role: "gnd" },
        ],
        summary: "DHT22 — Dht22Simulator sur la broche DATA/SDA.",
    },
    {
        id: "pir",
        capability: "sensor-digital",
        pins: [
            { name: "VCC", role: "power" },
            { name: "OUT", role: "digital" },
            { name: "GND", role: "gnd" },
        ],
        summary: "PIR — sortie digitale (mouvement).",
    },
    {
        id: "pca9685",
        capability: "servo",
        pins: [
            { name: "SDA", role: "i2c-sda" },
            { name: "SCL", role: "i2c-scl" },
            { name: "VCC", role: "power" },
            { name: "GND", role: "gnd" },
        ],
        summary: "PCA9685 — Pca9685Device @ 0x40 (16× PWM / servos).",
    },
    {
        id: "mpu6050",
        capability: "sensor-i2c",
        pins: [
            { name: "SDA", role: "i2c-sda" },
            { name: "SCL", role: "i2c-scl" },
            { name: "VCC", role: "power" },
            { name: "GND", role: "gnd" },
        ],
        summary: "MPU6050 — Mpu6050Device @ 0x68 (accel/gyro).",
    },
    {
        id: "hx711",
        capability: "sensor-digital",
        pins: [
            { name: "DT", role: "digital" },
            { name: "SCK", role: "digital" },
            { name: "VCC", role: "power" },
            { name: "GND", role: "gnd" },
        ],
        summary: "HX711 — Hx711Simulator (cellule de charge).",
    },

    {
        id: "stepper",
        capability: "servo",
        pins: [
            { name: "A+", role: "digital" },
            { name: "A-", role: "digital" },
            { name: "B+", role: "digital" },
            { name: "B-", role: "digital" },
        ],
        summary: "Stepper bipolaire — StepperSimulator.",
    },
    {
        id: "ili9341",
        capability: "display",
        pins: [
            { name: "CS", role: "spi" },
            { name: "D/C", role: "digital" },
            { name: "MOSI", role: "spi" },
            { name: "SCK", role: "spi" },
        ],
        summary: "ILI9341 SPI — Ili9341SpiDevice.",
    },
    {
        id: "membrane-keypad",
        capability: "button",
        pins: [
            { name: "R1", role: "digital" },
            { name: "C1", role: "digital" },
        ],
        summary: "Clavier membranaire matrice R×C.",
    },
    {
        id: "sensor-ao-do",
        capability: "sensor-analog",
        pins: [
            { name: "VCC", role: "power" },
            { name: "GND", role: "gnd" },
            { name: "DO", role: "digital" },
            { name: "AO", role: "analog" },
        ],
        summary: "Module AO/DO (flamme, gaz, son, lumière…).",
    },
];

/** Enregistre les drivers builtins dans le registre par défaut. */
export function registerBuiltinDrivers(
    registry: { registerAll(d: Iterable<ComponentDriverDesc>): void } = defaultDriverRegistry,
): void {
    registry.registerAll(BUILTIN_DRIVERS);
}
