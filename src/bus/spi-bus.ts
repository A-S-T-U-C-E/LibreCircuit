/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Routeur SPI avr8js → {@link SpiDevice} sélectionné.
 */
import type { AVRSPI } from "avr8js";
import type { SpiDevice } from "./types.js";

/**
 * Branche `spi.onByte` vers le périphérique actuellement sélectionné.
 */
export class SpiBusRouter {
    private readonly devices = new Map<string, SpiDevice>();
    private selected: SpiDevice | null = null;

    constructor(private readonly spi: AVRSPI) {
        this.spi.onByte = (mosi) => {
            const miso = this.selected ? this.selected.transfer(mosi & 0xff) : 0xff;
            // Transfert immédiat (hôtes peuvent retarder via completeTransfer manuel plus tard).
            this.spi.completeTransfer(miso & 0xff);
        };
    }

    attach(device: SpiDevice): void {
        this.devices.set(device.id, device);
    }

    detach(id: string): void {
        if (this.selected?.id === id) {
            this.selected.onSelect?.(false);
            this.selected = null;
        }
        this.devices.delete(id);
    }

    clear(): void {
        if (this.selected) this.selected.onSelect?.(false);
        this.selected = null;
        this.devices.clear();
    }

    list(): SpiDevice[] {
        return [...this.devices.values()];
    }

    /**
     * Sélectionne un device par id (CS actif). `null` = désélection.
     */
    select(id: string | null): void {
        if (this.selected && this.selected.id !== id) {
            this.selected.onSelect?.(false);
        }
        this.selected = id ? (this.devices.get(id) ?? null) : null;
        this.selected?.onSelect?.(true);
    }

    get selectedDevice(): SpiDevice | null {
        return this.selected;
    }
}
