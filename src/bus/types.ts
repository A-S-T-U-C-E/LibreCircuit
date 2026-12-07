/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Contrats des périphériques bus (I²C / SPI), sans DOM.
 */

/** Esclave I²C adressable (7 bits). */
export interface I2cDevice {
    /** Adresse 7 bits. */
    readonly address: number;
    /** Début de transaction (START / repeated START). */
    onStart?(repeated: boolean): void;
    /** Fin de transaction (STOP). */
    onStop?(): void;
    /**
     * Connexion maître → esclave.
     * @param write - `true` si le maître écrit.
     * @returns `true` pour ACK.
     */
    onConnect?(write: boolean): boolean;
    /** Octet écrit par le maître ; `true` = ACK. */
    writeByte(value: number): boolean;
    /** Octet lu par le maître. */
    readByte(): number;
}

/** Esclave SPI (sélectionné par CS côté hôte). */
export interface SpiDevice {
    /** Identifiant libre (pour le registre). */
    readonly id: string;
    /**
     * Transfert d’un octet MOSI → MISO.
     * @returns Octet MISO.
     */
    transfer(mosi: number): number;
    /** Notifié quand le device devient / cesse d’être sélectionné. */
    onSelect?(selected: boolean): void;
}

/** Entrée du registre de bus. */
export type BusDeviceKind = "i2c" | "spi";
