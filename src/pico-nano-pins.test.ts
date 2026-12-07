/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isNanoRp2040BuiltinLedPin, resolveNanoRp2040Gpio } from "./pico-nano-pins.js";
import { loadHexIntoFlash } from "./flash-hex.js";

describe("resolveNanoRp2040Gpio", () => {
    it("mappe D13 → GPIO6 et TX → GPIO0", () => {
        assert.deepEqual(resolveNanoRp2040Gpio("D13"), { gpio: 6 });
        assert.deepEqual(resolveNanoRp2040Gpio("13"), { gpio: 6 });
        assert.deepEqual(resolveNanoRp2040Gpio("TX"), { gpio: 0 });
        assert.deepEqual(resolveNanoRp2040Gpio("A0"), { gpio: 26 });
        assert.equal(isNanoRp2040BuiltinLedPin("D13"), true);
    });
});

describe("loadHexIntoFlash", () => {
    it("écrit avec adresse étendue 0x1000", () => {
        const flash = new Uint8Array(256);
        // Type 04 upper = 0x1000 → base 0x10000000, puis data @ 0x0000
        const hex = [
            ":020000041000EA",
            ":02000000ABCD8A",
            ":00000001FF",
        ].join("\n");
        const r = loadHexIntoFlash(hex, flash, 0x10000000);
        assert.equal(r.bytesWritten, 2);
        assert.equal(flash[0], 0xab);
        assert.equal(flash[1], 0xcd);
    });
});
