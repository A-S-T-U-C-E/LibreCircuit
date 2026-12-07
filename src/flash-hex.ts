/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Chargeur Intel HEX vers buffer flash (adresses absolues, type 00/04).
 * Inspiré du demo wokwi/rp2040js (MIT).
 */

/**
 * Écrit un Intel HEX dans `target`, en soustrayant `baseAddress` des adresses.
 * @param source - Texte Intel HEX.
 * @param target - Buffer flash (ex. `rp2040.flash`).
 * @param baseAddress - Base à soustraire (défaut `0x10000000` pour XIP Pico).
 */
export function loadHexIntoFlash(
    source: string,
    target: Uint8Array,
    baseAddress = 0x10000000,
): { bytesWritten: number } {
    let highAddressBytes = 0;
    let bytesWritten = 0;
    for (const raw of source.split(/\r?\n/)) {
        const line = raw.trim();
        if (!line.startsWith(":") || line.length < 11) continue;
        const type = line.slice(7, 9);
        if (type === "04") {
            highAddressBytes = parseInt(line.slice(9, 13), 16);
            continue;
        }
        if (type !== "00") continue;
        const nbytes = parseInt(line.slice(1, 3), 16);
        const addr =
            ((highAddressBytes << 16) | parseInt(line.slice(3, 7), 16)) - baseAddress;
        if (addr < 0 || addr + nbytes > target.length) {
            throw new Error(
                `HEX hors flash : addr=0x${(addr + baseAddress).toString(16)} len=${nbytes}`,
            );
        }
        for (let i = 0; i < nbytes; i++) {
            target[addr + i] = parseInt(line.slice(9 + i * 2, 11 + i * 2), 16);
            bytesWritten += 1;
        }
    }
    if (bytesWritten === 0) {
        throw new Error("HEX : aucun octet data (type 00) écrit.");
    }
    return { bytesWritten };
}
