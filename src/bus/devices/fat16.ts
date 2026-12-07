/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Image FAT16 minimale (MBRless) pour seed microSD pédagogique.
 *
 * Layout : boot (1) + FAT (n) + root (32 entrées) + data.
 * Suffisant pour `SD.open("NAME.TXT")` en lecture après seed.
 */

const BLOCK = 512;
const RESERVED = 1;
const ROOT_ENTRIES = 16;
const ROOT_SECTORS = (ROOT_ENTRIES * 32) / BLOCK; // 1
const FAT_SECTORS = 1; // petite volume
const SECTORS_PER_CLUSTER = 1;

export type Fat16FileEntry = {
    name: string;
    size: number;
    /** Premier cluster (2…). */
    cluster: number;
};

function encode83(name: string): Uint8Array {
    const out = new Uint8Array(11);
    out.fill(0x20);
    const upper = name.toUpperCase().replace(/^\.\//, "");
    const dot = upper.lastIndexOf(".");
    const base = (dot >= 0 ? upper.slice(0, dot) : upper).replace(/[^A-Z0-9_]/g, "").slice(0, 8);
    const ext = (dot >= 0 ? upper.slice(dot + 1) : "").replace(/[^A-Z0-9]/g, "").slice(0, 3);
    for (let i = 0; i < base.length; i++) out[i] = base.charCodeAt(i);
    for (let i = 0; i < ext.length; i++) out[8 + i] = ext.charCodeAt(i);
    return out;
}

function writeU16(view: DataView, off: number, v: number): void {
    view.setUint16(off, v & 0xffff, true);
}
function writeU32(view: DataView, off: number, v: number): void {
    view.setUint32(off, v >>> 0, true);
}

/**
 * Crée une image FAT16 (nombre de blocs = data + métadonnées).
 * @param files - Fichiers racine (noms 8.3 recommandés).
 * @param dataBlocks - Blocs data min. (défaut assez pour les fichiers).
 */
export function createFat16Image(
    files: Record<string, Uint8Array | string> = {},
    dataBlocks = 32,
): Uint8Array {
    const entries = Object.entries(files);
    const clustersNeeded = entries.reduce((n, [, data]) => {
        const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
        return n + Math.max(1, Math.ceil(bytes.length / BLOCK));
    }, 0);
    const dataSectors = Math.max(dataBlocks, clustersNeeded + 2);
    const totalSectors = RESERVED + FAT_SECTORS + ROOT_SECTORS + dataSectors;
    const image = new Uint8Array(totalSectors * BLOCK);
    const boot = new DataView(image.buffer, 0, BLOCK);

    // BPB minimal FAT16
    image[0] = 0xeb;
    image[1] = 0x3c;
    image[2] = 0x90;
    image.set(new TextEncoder().encode("MSDOS5.0"), 3);
    writeU16(boot, 11, BLOCK); // bytes/sector
    image[13] = SECTORS_PER_CLUSTER;
    writeU16(boot, 14, RESERVED);
    image[16] = 1; // FATs
    writeU16(boot, 17, ROOT_ENTRIES);
    writeU16(boot, 19, totalSectors);
    image[21] = 0xf8; // media
    writeU16(boot, 22, FAT_SECTORS);
    writeU16(boot, 24, 32); // sectors/track stub
    writeU16(boot, 26, 2); // heads
    writeU32(boot, 32, 0);
    image[36] = 0x80;
    image[38] = 0x29;
    writeU32(boot, 39, 0x1234abcd); // serial
    image.set(new TextEncoder().encode("LIBRECIRCUIT"), 43);
    image.set(new TextEncoder().encode("FAT16   "), 54);
    image[510] = 0x55;
    image[511] = 0xaa;

    // FAT : cluster 0=media, 1=EOC, puis chaîne fichiers
    const fatOff = RESERVED * BLOCK;
    image[fatOff] = 0xf8;
    image[fatOff + 1] = 0xff;
    image[fatOff + 2] = 0xff;
    image[fatOff + 3] = 0xff;

    const rootOff = (RESERVED + FAT_SECTORS) * BLOCK;
    const dataOff = (RESERVED + FAT_SECTORS + ROOT_SECTORS) * BLOCK;
    let nextCluster = 2;
    let rootIndex = 0;

    for (const [name, raw] of entries) {
        if (rootIndex >= ROOT_ENTRIES) break;
        const bytes = typeof raw === "string" ? new TextEncoder().encode(raw) : raw;
        const start = nextCluster;
        const clusters = Math.max(1, Math.ceil(Math.max(1, bytes.length) / BLOCK));
        for (let c = 0; c < clusters; c++) {
            const cluster = start + c;
            const next = c + 1 < clusters ? cluster + 1 : 0xffff;
            const fatIndex = cluster * 2;
            image[fatOff + fatIndex] = next & 0xff;
            image[fatOff + fatIndex + 1] = (next >> 8) & 0xff;
            const dest = dataOff + (cluster - 2) * BLOCK;
            const srcStart = c * BLOCK;
            const chunk = bytes.subarray(srcStart, srcStart + BLOCK);
            image.set(chunk, dest);
        }
        nextCluster += clusters;

        const ent = rootOff + rootIndex * 32;
        image.set(encode83(name), ent);
        image[ent + 11] = 0x20; // archive
        writeU16(new DataView(image.buffer), ent + 26, start);
        writeU32(new DataView(image.buffer), ent + 28, bytes.length);
        rootIndex += 1;
    }

    return image;
}

/** Liste les fichiers de la racine (ignore volume label / LFNs). */
export function fat16ListRoot(image: Uint8Array): Fat16FileEntry[] {
    const rootOff = (RESERVED + FAT_SECTORS) * BLOCK;
    const out: Fat16FileEntry[] = [];
    const view = new DataView(image.buffer, image.byteOffset, image.byteLength);
    for (let i = 0; i < ROOT_ENTRIES; i++) {
        const ent = rootOff + i * 32;
        const first = image[ent];
        if (first === 0x00) break;
        if (first === 0xe5) continue;
        const attr = image[ent + 11];
        if (attr === 0x0f || attr & 0x08) continue; // LFN / volume
        const nameBytes = image.subarray(ent, ent + 11);
        const base = String.fromCharCode(...nameBytes.subarray(0, 8)).trimEnd();
        const ext = String.fromCharCode(...nameBytes.subarray(8, 11)).trimEnd();
        const name = ext ? `${base}.${ext}` : base;
        out.push({
            name,
            size: view.getUint32(ent + 28, true),
            cluster: view.getUint16(ent + 26, true),
        });
    }
    return out;
}

/** Lit un fichier racine par nom (insensible à la casse, 8.3). */
export function fat16ReadFile(image: Uint8Array, name: string): Uint8Array | undefined {
    const entry = fat16ListRoot(image).find(
        (e) => e.name.toUpperCase() === name.toUpperCase(),
    );
    if (!entry) return undefined;
    const fatOff = RESERVED * BLOCK;
    const dataOff = (RESERVED + FAT_SECTORS + ROOT_SECTORS) * BLOCK;
    const chunks: number[] = [];
    let cluster = entry.cluster;
    let remaining = entry.size;
    while (cluster >= 2 && cluster < 0xfff8 && remaining > 0) {
        const src = dataOff + (cluster - 2) * BLOCK;
        const n = Math.min(BLOCK, remaining);
        for (let i = 0; i < n; i++) chunks.push(image[src + i]);
        remaining -= n;
        const next = image[fatOff + cluster * 2] | (image[fatOff + cluster * 2 + 1] << 8);
        cluster = next;
    }
    return new Uint8Array(chunks);
}
