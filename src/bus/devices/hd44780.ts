/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Cœur texte HD44780 (LCD 16×2 / 20×4), indépendant du transport.
 */

/** Contrôleur d’affichage texte HD44780. */
export class Hd44780 {
    readonly cols: number;
    readonly rows: number;
    /** Une chaîne par ligne (longueur = cols). */
    text: string[];

    private highNibble = -1;
    private addr = 0;
    /**
     * Init 4 bits LiquidCrystal : quartets seuls 0x3×3 puis 0x2,
     * ensuite les octets sont envoyés en paires.
     */
    private fourBitReady = false;
    private static readonly ROW_BASE = [0x00, 0x40, 0x14, 0x54];

    constructor(cols = 16, rows = 2) {
        this.cols = cols;
        this.rows = rows;
        this.text = Array.from({ length: rows }, () => " ".repeat(cols));
    }

    writeByte(value: number, rs: boolean): void {
        if (rs) this.putChar(value);
        else this.command(value);
    }

    /**
     * Mode 4 bits : deux quartets (poids fort d’abord), après l’init.
     * Pendant l’init RS=0 + nibble 0x3/0x2 = quartet isolé (datasheet).
     */
    writeNibble(nib: number, rs: boolean): void {
        const n = nib & 0x0f;
        if (!this.fourBitReady && !rs && (n === 0x03 || n === 0x02)) {
            this.highNibble = -1;
            if (n === 0x02) this.fourBitReady = true;
            return;
        }
        if (this.highNibble < 0) {
            this.highNibble = n;
            return;
        }
        const value = (this.highNibble << 4) | n;
        this.highNibble = -1;
        this.fourBitReady = true;
        this.writeByte(value, rs);
    }

    /** Remet l’écran et l’état d’init (tests / rebuild hôte). */
    reset(): void {
        this.text = Array.from({ length: this.rows }, () => " ".repeat(this.cols));
        this.addr = 0;
        this.highNibble = -1;
        this.fourBitReady = false;
    }

    private command(v: number): void {
        if (v === 0x01) {
            this.text = Array.from({ length: this.rows }, () => " ".repeat(this.cols));
            this.addr = 0;
        } else if (v === 0x02 || v === 0x03) {
            this.addr = 0;
        } else if (v & 0x80) {
            this.addr = v & 0x7f;
        }
    }

    private putChar(code: number): void {
        const rc = this.rowCol(this.addr);
        if (rc) {
            const [row, col] = rc;
            const line = this.text[row].split("");
            line[col] = code >= 32 && code < 127 ? String.fromCharCode(code) : " ";
            this.text[row] = line.join("");
        }
        this.addr += 1;
    }

    private rowCol(addr: number): [number, number] | null {
        for (let r = 0; r < this.rows; r++) {
            const base = Hd44780.ROW_BASE[r];
            if (addr >= base && addr < base + this.cols) return [r, addr - base];
        }
        return null;
    }
}
