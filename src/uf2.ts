/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Décodeur UF2 minimal (firmware Pico / RP2040).
 */

const UF2_MAGIC_START0 = 0x0a324655;
const UF2_MAGIC_START1 = 0x9e5d5157;
const UF2_MAGIC_END = 0x0ab16f30;
const UF2_BLOCK = 512;
const UF2_PAYLOAD = 476;
const FLASH_BASE = 0x10000000;

export type Uf2LoadResult = {
    /** Octets écrits dans le miroir flash (offset 0 = XIP 0x10000000). */
    bytesWritten: number;
    /** Plus haute adresse relative écrite + 1. */
    highWater: number;
};

/**
 * Charge un conteneur UF2 dans un buffer flash RP2040 (miroir à 0x10000000).
 * @param uf2 - Contenu binaire UF2.
 * @param flash - Buffer `RP2040.flash` (ou équivalent).
 */
export function loadUf2IntoFlash(uf2: Uint8Array, flash: Uint8Array): Uf2LoadResult {
    if (uf2.byteLength < UF2_BLOCK || uf2.byteLength % UF2_BLOCK !== 0) {
        throw new Error("UF2 invalide : taille non multiple de 512 octets.");
    }
    const view = new DataView(uf2.buffer, uf2.byteOffset, uf2.byteLength);
    let bytesWritten = 0;
    let highWater = 0;

    for (let off = 0; off + UF2_BLOCK <= uf2.byteLength; off += UF2_BLOCK) {
        const m0 = view.getUint32(off + 0, true);
        const m1 = view.getUint32(off + 4, true);
        const mend = view.getUint32(off + 508, true);
        if (m0 !== UF2_MAGIC_START0 || m1 !== UF2_MAGIC_START1 || mend !== UF2_MAGIC_END) {
            continue; // ignore blocs non-UF2
        }
        const flags = view.getUint32(off + 8, true);
        if (flags & 0x00002000) continue; // file container / not flash
        const targetAddr = view.getUint32(off + 12, true);
        const payloadSize = view.getUint32(off + 16, true);
        if (payloadSize === 0 || payloadSize > UF2_PAYLOAD) continue;
        if (targetAddr < FLASH_BASE) continue;
        const rel = targetAddr - FLASH_BASE;
        if (rel + payloadSize > flash.length) {
            throw new Error(`UF2 hors flash : addr=0x${targetAddr.toString(16)}`);
        }
        flash.set(uf2.subarray(off + 32, off + 32 + payloadSize), rel);
        bytesWritten += payloadSize;
        highWater = Math.max(highWater, rel + payloadSize);
    }

    if (bytesWritten === 0) {
        throw new Error("UF2 : aucun bloc flash écrit.");
    }
    return { bytesWritten, highWater };
}
