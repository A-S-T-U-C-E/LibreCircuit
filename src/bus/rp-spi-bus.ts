/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Routeur RPSPI (rp2040js) → {@link SpiDevice} sélectionné.
 */
import type { SpiDevice } from "./types.js";

/** Sous-ensemble de RPSPI (non ré-exporté par le paquet rp2040js). */
type RpSpiPeripheral = {
    onTransmit: (value: number) => void;
    completeTransmit(rxValue: number): void;
};

/**
 * Branche `spi.onTransmit` vers le périphérique actuellement sélectionné (CS hôte).
 * Même contrat que {@link SpiBusRouter} (AVR).
 */
export class RpSpiBusRouter {
    private readonly devices = new Map<string, SpiDevice>();
    private selected: SpiDevice | null = null;

    constructor(private readonly spi: RpSpiPeripheral) {
        this.spi.onTransmit = (mosi: number) => {
            const miso = this.selected ? this.selected.transfer(mosi & 0xff) : 0xff;
            this.spi.completeTransmit(miso & 0xff);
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
