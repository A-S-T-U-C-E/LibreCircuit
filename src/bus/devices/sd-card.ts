/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave SPI microSD pédagogique (init CMD0/8/55/41 + blocs R/W).
 *
 * Suffisant pour `SD.begin()` / SdFat init SPI ; pas de FAT complet.
 */
import type { SpiDevice } from "../types.js";
import { createFat16Image } from "./fat16.js";

const CMD_GO_IDLE = 0;
const CMD_SEND_OP_COND = 1;
const CMD_SEND_IF_COND = 8;
const CMD_SEND_CSD = 9;
const CMD_STOP = 12;
const CMD_SET_BLOCKLEN = 16;
const CMD_READ_SINGLE = 17;
const CMD_WRITE_SINGLE = 24;
const CMD_APP = 55;
const CMD_READ_OCR = 58;
const ACMD_SD_SEND_OP_COND = 41;

const BLOCK = 512;

type Phase =
    | "idle"
    | "cmd"
    | "resp"
    | "read-token"
    | "read-data"
    | "write-wait"
    | "write-data"
    | "write-crc"
    | "write-resp";

/**
 * Carte SD SPI minimale : R1/R7, OCR, lecture/écriture de blocs en RAM.
 */
export class SdCardSpiDevice implements SpiDevice {
    readonly id: string;
    /** Mémoire blocs (chaque bloc 512 octets). */
    storage: Uint8Array;
    blockCount: number;
    /** `true` après init réussie (ACMD41 → ready). */
    ready = false;
    private selected = false;
    private phase: Phase = "idle";
    private cmdBuf: number[] = [];
    private respQueue: number[] = [];
    private appNext = false;
    private rwBlock = 0;
    private rwIndex = 0;
    private writeBuf = new Uint8Array(BLOCK);

    constructor(id = "sd", blockCount = 64) {
        this.id = id;
        this.blockCount = Math.max(1, blockCount);
        this.storage = new Uint8Array(this.blockCount * BLOCK);
        // Marqueur pédagogique en tête du premier bloc
        const hello = new TextEncoder().encode("LibreCircuit SD\n");
        this.storage.set(hello.subarray(0, Math.min(hello.length, BLOCK)));
    }

    /**
     * Remplace le stockage par une image FAT16 (fichiers racine).
     * Ex. `seedFat16({ "HELLO.TXT": "hi" })`.
     */
    seedFat16(files: Record<string, Uint8Array | string> = { "README.TXT": "LibreCircuit SD\n" }): void {
        const image = createFat16Image(files, Math.max(32, this.blockCount - 4));
        this.loadImage(image);
    }

    /**
     * Charge une image disque hôte (raw, ex. `.img` / dump FAT).
     * Agrandit le stockage si besoin ; tronque si plus petite (reste rempli à 0).
     */
    loadImage(image: Uint8Array): void {
        const bytes = image instanceof Uint8Array ? image : new Uint8Array(image);
        const blocks = Math.max(1, Math.ceil(bytes.length / BLOCK));
        if (blocks > this.blockCount || bytes.length > this.storage.length) {
            this.blockCount = blocks;
            this.storage = new Uint8Array(this.blockCount * BLOCK);
        } else {
            this.storage.fill(0);
        }
        this.storage.set(bytes.subarray(0, Math.min(bytes.length, this.storage.length)));
        this.ready = false;
        this.phase = "idle";
        this.cmdBuf = [];
        this.respQueue = [];
        this.appNext = false;
    }

    /**
     * Exporte l’image disque courante (copie du stockage, taille = blockCount × 512).
     */
    exportImage(): Uint8Array {
        return this.storage.slice();
    }

    onSelect(selected: boolean): void {
        this.selected = selected;
        if (!selected) {
            this.phase = "idle";
            this.cmdBuf = [];
            this.respQueue = [];
            this.appNext = false;
        }
    }

    /** Lit un bloc (copie). */
    readBlock(index: number): Uint8Array {
        const i = Math.max(0, Math.min(this.blockCount - 1, index));
        return this.storage.slice(i * BLOCK, (i + 1) * BLOCK);
    }

    /** Écrit un bloc (512 octets, tronqué/paddé). */
    writeBlock(index: number, data: Uint8Array): void {
        const i = Math.max(0, Math.min(this.blockCount - 1, index));
        const dst = i * BLOCK;
        this.storage.fill(0, dst, dst + BLOCK);
        this.storage.set(data.subarray(0, BLOCK), dst);
    }

    transfer(mosi: number): number {
        if (!this.selected) return 0xff;
        const v = mosi & 0xff;

        if (this.respQueue.length > 0) {
            // Pendant la réponse, on peut encore recevoir des 0xFF (clocking).
            if (this.phase === "cmd" && (v & 0xc0) === 0x40) {
                // Nouvelle commande au milieu — rare ; reset
                this.cmdBuf = [v];
                this.respQueue = [];
                this.phase = "cmd";
                return 0xff;
            }
            const out = this.respQueue.shift();
            if (this.respQueue.length === 0) {
                if (this.phase === "read-token") {
                    this.phase = "read-data";
                    this.rwIndex = 0;
                } else if (this.phase === "write-resp") {
                    this.phase = "idle";
                } else if (this.phase === "resp") {
                    this.phase = "idle";
                }
            }
            return out ?? 0xff;
        }

        switch (this.phase) {
            case "idle":
                if ((v & 0xc0) === 0x40) {
                    this.cmdBuf = [v];
                    this.phase = "cmd";
                }
                return 0xff;

            case "cmd":
                this.cmdBuf.push(v);
                if (this.cmdBuf.length >= 6) {
                    this.handleCommand();
                }
                return 0xff;

            case "read-data": {
                const base = this.rwBlock * BLOCK;
                let out: number;
                if (this.rwIndex < BLOCK) {
                    out = this.storage[base + this.rwIndex];
                } else {
                    out = 0xff; // CRC stub
                }
                this.rwIndex += 1;
                if (this.rwIndex >= BLOCK + 2) {
                    this.phase = "idle";
                    this.rwIndex = 0;
                }
                return out;
            }

            case "write-wait":
                if (v === 0xfe) {
                    this.phase = "write-data";
                    this.rwIndex = 0;
                }
                return 0xff;

            case "write-data":
                if (this.rwIndex < BLOCK) {
                    this.writeBuf[this.rwIndex] = v;
                }
                this.rwIndex += 1;
                if (this.rwIndex >= BLOCK) {
                    this.phase = "write-crc";
                    this.rwIndex = 0;
                }
                return 0xff;

            case "write-crc":
                this.rwIndex += 1;
                if (this.rwIndex >= 2) {
                    this.writeBlock(this.rwBlock, this.writeBuf);
                    this.phase = "write-resp";
                    // Data accepted token
                    this.respQueue = [0x05];
                }
                return 0xff;

            default:
                return 0xff;
        }
    }

    private handleCommand(): void {
        const buf = this.cmdBuf;
        this.cmdBuf = [];
        const index = (buf[0] & 0x3f);
        const arg =
            ((buf[1] << 24) | (buf[2] << 16) | (buf[3] << 8) | buf[4]) >>> 0;

        const wasApp = this.appNext;
        this.appNext = false;

        if (wasApp && index === ACMD_SD_SEND_OP_COND) {
            // ACMD41 → ready
            this.ready = true;
            this.queueR1(0x00);
            return;
        }

        switch (index) {
            case CMD_GO_IDLE:
                this.ready = false;
                this.queueR1(0x01); // idle
                break;
            case CMD_SEND_IF_COND:
                // R7 : R1 + echo arg (voltage + check pattern)
                this.queueR1(0x01);
                this.respQueue.push(
                    (arg >>> 24) & 0xff,
                    (arg >>> 16) & 0xff,
                    (arg >>> 8) & 0xff,
                    arg & 0xff,
                );
                break;
            case CMD_SEND_OP_COND:
                this.ready = true;
                this.queueR1(0x00);
                break;
            case CMD_APP:
                this.appNext = true;
                this.queueR1(this.ready ? 0x00 : 0x01);
                break;
            case CMD_READ_OCR:
                this.queueR1(this.ready ? 0x00 : 0x01);
                // OCR : CCS bit (SDHC) + 3.3V
                this.respQueue.push(0x40, 0xff, 0x80, 0x00);
                break;
            case CMD_SET_BLOCKLEN:
                this.queueR1(arg === BLOCK ? 0x00 : 0x04);
                break;
            case CMD_READ_SINGLE: {
                const block = this.blockFromArg(arg);
                this.rwBlock = block;
                this.queueR1(0x00);
                this.phase = "read-token";
                this.respQueue.push(0xfe);
                break;
            }
            case CMD_WRITE_SINGLE: {
                const block = this.blockFromArg(arg);
                this.rwBlock = block;
                this.queueR1(0x00);
                this.phase = "write-wait";
                break;
            }
            case CMD_SEND_CSD:
                this.queueR1(0x00);
                this.respQueue.push(0xfe);
                for (let i = 0; i < 16; i++) this.respQueue.push(0x00);
                this.respQueue.push(0xff, 0xff);
                break;
            case CMD_STOP:
                this.queueR1(0x00);
                break;
            default:
                // Illegal command
                this.queueR1(0x04);
                break;
        }
    }

    private queueR1(r1: number): void {
        this.phase = "resp";
        // NCR delay (1 stuffing byte) puis R1
        this.respQueue.push(0xff, r1 & 0xff);
    }

    private blockFromArg(arg: number): number {
        // SDHC : arg = index de bloc ; SDSC : arg = adresse octet
        if (this.ready) {
            // On se comporte en SDHC (index)
            return Math.min(this.blockCount - 1, arg >>> 0);
        }
        return Math.min(this.blockCount - 1, Math.floor(arg / BLOCK));
    }
}
