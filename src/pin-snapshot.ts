/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Instantané des broches GPIO / ADC d’un runner AVR (panneau debug).
 *
 * Responsabilités :
 * - Mapper ports → libellés Arduino (Uno / Mega)
 * - Exposer l’état PinState + canaux ADC en volts
 */
import { PinState } from "avr8js";
import type { AVRRunner } from "./avr-runner.js";
import type { MegaAvrRunner } from "./mega-avr-runner.js";
import type { AvrGpioPortName } from "./avr-gpio-port.js";
import { isMegaAvrRunner } from "./mega-avr-runner.js";

/** État textuel d’une broche pour l’UI / l’API hôte. */
export type SimPinLevel = "Low" | "High" | "Input" | "InputPullUp";

/** Instantané d’une broche digitale. */
export type SimDigitalPinSnapshot = {
    /** Libellé silk Arduino (`D13`, `A0`, …). */
    label: string;
    port: AvrGpioPortName;
    bit: number;
    state: SimPinLevel;
};

/** Instantané d’un canal ADC. */
export type SimAdcChannelSnapshot = {
    /** Libellé (`A0`…`A15`). */
    label: string;
    channel: number;
    /** Tension injectée (0–5 V). */
    volts: number;
};

/** Instantané complet d’une carte en simulation. */
export type SimBoardPinSnapshot = {
    figureId: string;
    /** Compteur de cycles CPU. */
    cycles: number;
    /** Program counter (mot flash). */
    pc: number;
    paused: boolean;
    digital: SimDigitalPinSnapshot[];
    adc: SimAdcChannelSnapshot[];
};

/** Correspondance bit de port → libellé Uno (ports 328P uniquement). */
const UNO_LABELS: Record<"B" | "C" | "D", string[]> = {
    D: ["D0", "D1", "D2", "D3", "D4", "D5", "D6", "D7"],
    B: ["D8", "D9", "D10", "D11", "D12", "D13"],
    C: ["A0", "A1", "A2", "A3", "A4", "A5"],
};

/** Ports Mega avec libellés silk utiles pour le debug (sous-ensemble lisible). */
const MEGA_PORT_ORDER: AvrGpioPortName[] = [
    "A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L",
];

/**
 * Convertit un `PinState` avr8js en libellé stable.
 * @param state - État du périphérique GPIO.
 */
export function pinStateToLabel(state: PinState): SimPinLevel {
    switch (state) {
        case PinState.High:
            return "High";
        case PinState.Low:
            return "Low";
        case PinState.InputPullUp:
            return "InputPullUp";
        default:
            return "Input";
    }
}

/**
 * Construit l’instantané GPIO/ADC d’un runner Uno/328P.
 */
export function snapshotBoardPins(figureId: string, runner: AVRRunner): SimBoardPinSnapshot {
    const digital: SimDigitalPinSnapshot[] = [];
    appendLabeledPort(digital, "D", runner.portD, UNO_LABELS.D);
    appendLabeledPort(digital, "B", runner.portB, UNO_LABELS.B);
    appendLabeledPort(digital, "C", runner.portC, UNO_LABELS.C);

    const adc: SimAdcChannelSnapshot[] = [];
    for (let ch = 0; ch < 6; ch++) {
        const volts = Number(runner.adc.channelValues[ch] ?? 0);
        adc.push({
            label: `A${ch}`,
            channel: ch,
            volts: Number.isFinite(volts) ? volts : 0,
        });
    }

    return {
        figureId,
        cycles: runner.cpu.cycles,
        pc: runner.cpu.pc,
        paused: runner.pause,
        digital,
        adc,
    };
}

/**
 * Instantané Mega 2560 : ports A–L + ADC A0–A15.
 */
export function snapshotMegaBoardPins(
    figureId: string,
    runner: MegaAvrRunner,
): SimBoardPinSnapshot {
    const digital: SimDigitalPinSnapshot[] = [];
    for (const name of MEGA_PORT_ORDER) {
        const port = runner.ports[name];
        for (let bit = 0; bit < 8; bit++) {
            digital.push({
                label: `${name}${bit}`,
                port: name,
                bit,
                state: pinStateToLabel(port.pinState(bit)),
            });
        }
    }

    const adc: SimAdcChannelSnapshot[] = [];
    for (let ch = 0; ch < 16; ch++) {
        const volts = Number(runner.adc.channelValues[ch] ?? 0);
        adc.push({
            label: `A${ch}`,
            channel: ch,
            volts: Number.isFinite(volts) ? volts : 0,
        });
    }

    return {
        figureId,
        cycles: runner.cpu.cycles,
        pc: runner.cpu.pc,
        paused: runner.pause,
        digital,
        adc,
    };
}

/**
 * Instantané pour tout runner AVR (328P ou Mega).
 */
export function snapshotAvrBoardPins(
    figureId: string,
    runner: AVRRunner | MegaAvrRunner,
): SimBoardPinSnapshot {
    if (isMegaAvrRunner(runner)) return snapshotMegaBoardPins(figureId, runner);
    return snapshotBoardPins(figureId, runner);
}

function appendLabeledPort(
    out: SimDigitalPinSnapshot[],
    portName: AvrGpioPortName,
    port: AVRRunner["portB"],
    labels: string[],
): void {
    for (let bit = 0; bit < labels.length; bit++) {
        out.push({
            label: labels[bit],
            port: portName,
            bit,
            state: pinStateToLabel(port.pinState(bit)),
        });
    }
}
