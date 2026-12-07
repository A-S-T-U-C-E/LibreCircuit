/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Options d’attache bus (I²C/SPI) pour {@link EmulatorManager}.
 */
import type { SpiCsPin } from "./bus/spi-cs.js";

/** Index de bus Pico (0 = I2C0/SPI0, 1 = I2C1/SPI1). AVR = toujours 0. */
export type BusIndex = 0 | 1;

export type AttachI2cOptions = {
    /** Bus Pico (ignoré sur AVR). Défaut `0`. */
    bus?: BusIndex;
};

export type AttachSpiOptions = {
    /** Sélectionner immédiatement le device (si pas de CS). Défaut `true`. */
    select?: boolean;
    /** Bus Pico (ignoré sur AVR). Défaut `0`. */
    bus?: BusIndex;
    /** Broche CS : suivi automatique GPIO → `selectSpi`. */
    cs?: SpiCsPin;
    /** CS actif bas (défaut `true`). */
    activeLow?: boolean;
};

/** Normalise l’ancien booléen `select` ou un objet d’options. */
export function normalizeAttachSpiOptions(
    selectOrOptions: boolean | AttachSpiOptions = true,
): Required<Pick<AttachSpiOptions, "select" | "bus" | "activeLow">> &
    Pick<AttachSpiOptions, "cs"> {
    if (typeof selectOrOptions === "boolean") {
        return { select: selectOrOptions, bus: 0, activeLow: true };
    }
    return {
        select: selectOrOptions.select ?? true,
        bus: selectOrOptions.bus ?? 0,
        activeLow: selectOrOptions.activeLow ?? true,
        cs: selectOrOptions.cs,
    };
}
