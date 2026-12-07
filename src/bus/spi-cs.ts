/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Suivi CS SPI automatique (GPIO AVR ou Pico → select device).
 */
import type { AvrGpioPortName } from "../avr-gpio-port.js";

/** Broche CS sur AVR (Uno B/C/D ou Mega A–L). */
export type SpiCsAvrPin = {
    kind: "avr";
    port: AvrGpioPortName;
    bit: number;
};

/** Broche CS sur RP2040 (bank0). */
export type SpiCsRpPin = {
    kind: "rp";
    gpio: number;
};

export type SpiCsPin = SpiCsAvrPin | SpiCsRpPin;

/** Association device SPI ↔ broche CS. */
export type SpiCsBinding = {
    deviceId: string;
    pin: SpiCsPin;
    /** CS actif bas (défaut `true`). */
    activeLow?: boolean;
};

/**
 * Déduit le device sélectionné quand une GPIO CS change.
 * Plusieurs devices : le dernier CS actif gagne ; aucun → `null`.
 */
export class SpiCsTracker {
    private bindings: SpiCsBinding[] = [];
    private selectedId: string | null = null;
    /** État logique « sélectionné » par deviceId. */
    private readonly active = new Map<string, boolean>();

    constructor(private readonly onSelect: (deviceId: string | null) => void) {}

    /** Remplace la liste des CS pour une carte. */
    setBindings(bindings: SpiCsBinding[]): void {
        this.bindings = bindings.map((b) => ({ ...b }));
        this.active.clear();
        this.selectedId = null;
        this.onSelect(null);
    }

    clear(): void {
        this.bindings = [];
        this.active.clear();
        if (this.selectedId !== null) {
            this.selectedId = null;
            this.onSelect(null);
        }
    }

    /** Notification port AVR : `drivenLow(bit)` = pin forcée à 0. */
    notifyAvr(port: AvrGpioPortName, drivenLow: (bit: number) => boolean): void {
        let changed = false;
        for (const b of this.bindings) {
            if (b.pin.kind !== "avr" || b.pin.port !== port) continue;
            const low = drivenLow(b.pin.bit);
            const selected = b.activeLow === false ? !low : low;
            if (this.active.get(b.deviceId) === selected) continue;
            this.active.set(b.deviceId, selected);
            changed = true;
        }
        if (changed) this.emitSelection();
    }

    /** Notification GPIO Pico. */
    notifyRp(gpio: number, high: boolean): void {
        let changed = false;
        for (const b of this.bindings) {
            if (b.pin.kind !== "rp" || b.pin.gpio !== gpio) continue;
            const selected = b.activeLow === false ? high : !high;
            if (this.active.get(b.deviceId) === selected) continue;
            this.active.set(b.deviceId, selected);
            changed = true;
        }
        if (changed) this.emitSelection();
    }

    get selected(): string | null {
        return this.selectedId;
    }

    private emitSelection(): void {
        let id: string | null = null;
        for (const b of this.bindings) {
            if (this.active.get(b.deviceId)) id = b.deviceId;
        }
        if (id === this.selectedId) return;
        this.selectedId = id;
        this.onSelect(id);
    }
}
