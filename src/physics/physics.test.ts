/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateLed, parseResistanceOhms } from "./led.js";
import {
    findLedSeriesResistanceOhms,
    findSeriesResistanceOhms,
} from "./series-resistance.js";
import { evaluateServo } from "./servo.js";
import { isPoweredNet } from "./power-on-net.js";
import { detectGpioShort, detectRailShorts } from "./short-circuit.js";
import { estimateShortCurrentMa, evaluateFuse } from "./fuse.js";
import {
    DEFAULT_RAIL_FUSE_MA,
    detectNamedRailShorts,
    evaluateFusesForNetlist,
    evaluateNamedRailFuse,
    normalizeRailName,
} from "./named-rail-fuse.js";
import { evaluateRailBudget, TYPICAL_LOAD_MA } from "./rail-budget.js";
import { evaluateVoltageDrop } from "./voltage-drop.js";
import { createFat16Image, fat16ListRoot, fat16ReadFile } from "../bus/devices/fat16.js";
import { buildNetlist } from "../netlist/build.js";
import { loadUf2IntoFlash } from "../uf2.js";
import { ProbeRegistry, logicToVolts } from "../probes.js";
import { resolveMegaAvrPin, isMegaBuiltinLedPin } from "../avr-mega-pins.js";
import { resolveAvrBoardPin, avrBoardVariantFromPartType } from "../avr-board-pins.js";
import { SpiCsTracker } from "../bus/spi-cs.js";

describe("evaluateLed", () => {
    it("stress sans résistance (pas de brûlage permanent)", () => {
        const r = evaluateLed({ anodeHigh: true });
        assert.equal(r.burned, false);
        assert.equal(r.stressed, true);
        assert.equal(r.brightness, 1);
        assert.equal(r.faultCode, "led-no-resistor");
    });

    it("grille en vraie surintensité", () => {
        const r = evaluateLed({ anodeHigh: true, seriesOhms: 10 });
        assert.equal(r.burned, true);
        assert.equal(r.faultCode, "led-overcurrent");
    });

    it("dimme avec 1 kΩ", () => {
        const r = evaluateLed({ anodeHigh: true, seriesOhms: 1000 });
        assert.equal(r.burned, false);
        assert.ok(r.brightness > 0 && r.brightness <= 1);
    });

    it("reste éteinte si anode basse", () => {
        const r = evaluateLed({ anodeHigh: false, seriesOhms: 220 });
        assert.equal(r.brightness, 0);
        assert.equal(r.burned, false);
    });
});

describe("parseResistanceOhms", () => {
    it("parse k / nombres", () => {
        assert.equal(parseResistanceOhms("220"), 220);
        assert.equal(parseResistanceOhms("1k"), 1000);
        assert.equal(parseResistanceOhms("2.2k"), 2200);
    });
});

describe("findSeriesResistanceOhms", () => {
    it("trouve R sur le net LED", () => {
        const netlist = buildNetlist({
            parts: [
                { id: "mcu", type: "uno", role: "mcu" },
                { id: "led1", type: "LEDElement" },
                { id: "r1", type: "ResistorElement", attrs: { value: "330" } },
            ],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "D13" }, b: { partId: "r1", pin: "1" } },
                { id: "w2", a: { partId: "r1", pin: "2" }, b: { partId: "led1", pin: "A" } },
            ],
        });
        // Short R 1-2 via type resistor — ResistorElement includes "resistor"
        assert.equal(findSeriesResistanceOhms(netlist, "led1", "A"), 330);
    });

    it("trouve R côté cathode (câblage Arduino classique)", () => {
        const netlist = buildNetlist({
            parts: [
                { id: "mcu", type: "uno", role: "mcu" },
                { id: "led1", type: "LEDElement" },
                { id: "r1", type: "ResistorElement", attrs: { value: "220" } },
            ],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "D13" }, b: { partId: "led1", pin: "A" } },
                { id: "w2", a: { partId: "led1", pin: "C" }, b: { partId: "r1", pin: "1" } },
                { id: "w3", a: { partId: "r1", pin: "2" }, b: { partId: "mcu", pin: "GND" } },
            ],
        });
        assert.equal(findSeriesResistanceOhms(netlist, "led1", "A"), undefined);
        assert.equal(findSeriesResistanceOhms(netlist, "led1", "C"), 220);
        assert.equal(findLedSeriesResistanceOhms(netlist, "led1"), 220);
    });
});

describe("UF2", () => {
    it("écrit un bloc flash minimal", () => {
        const flash = new Uint8Array(1024);
        const block = new Uint8Array(512);
        const view = new DataView(block.buffer);
        view.setUint32(0, 0x0a324655, true);
        view.setUint32(4, 0x9e5d5157, true);
        view.setUint32(8, 0, true); // flags
        view.setUint32(12, 0x10000000, true);
        view.setUint32(16, 4, true); // payload
        view.setUint32(20, 0, true);
        view.setUint32(24, 1, true);
        view.setUint32(28, 0, true);
        block[32] = 0xde;
        block[33] = 0xad;
        block[34] = 0xbe;
        block[35] = 0xef;
        view.setUint32(508, 0x0ab16f30, true);
        const r = loadUf2IntoFlash(block, flash);
        assert.equal(r.bytesWritten, 4);
        assert.equal(flash[0], 0xde);
        assert.equal(flash[3], 0xef);
    });
});

describe("ProbeRegistry", () => {
    it("accumule des échantillons", () => {
        const reg = new ProbeRegistry();
        const p = reg.attach("b1:D13", "D13", 10);
        p.push(1, logicToVolts(true));
        p.push(2, logicToVolts(false));
        assert.equal(p.samples().length, 2);
        assert.equal(p.samples()[0].volts, 5);
    });
});

describe("evaluateServo", () => {
    it("reste bloqué sans alim", () => {
        const r = evaluateServo({ commandedDeg: 120, powered: false }, 45);
        assert.equal(r.angleDeg, 45);
        assert.equal(r.stalled, true);
        assert.equal(r.faultCode, "servo-no-power");
    });

    it("suit la consigne si alimenté", () => {
        const r = evaluateServo({ commandedDeg: 120, powered: true }, 45);
        assert.equal(r.angleDeg, 120);
        assert.equal(r.stalled, false);
    });
});

describe("isPoweredNet", () => {
    it("détecte 5V sur le net", () => {
        const netlist = buildNetlist({
            parts: [
                { id: "mcu", type: "uno", role: "mcu" },
                { id: "servo", type: "ServoElement" },
            ],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "5V" }, b: { partId: "servo", pin: "V+" } },
            ],
        });
        assert.equal(isPoweredNet(netlist, "servo", "V+"), true);
        assert.equal(isPoweredNet(netlist, "servo", "PWM"), false);
    });
});

describe("detectGpioShort", () => {
    it("détecte GPIO HIGH → GND", () => {
        const netlist = buildNetlist({
            parts: [{ id: "mcu", type: "uno", role: "mcu" }],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "13" }, b: { partId: "mcu", pin: "GND" } },
            ],
        });
        const r = detectGpioShort(netlist, "mcu", "13", true);
        assert.equal(r.shorted, true);
        assert.equal(r.faultCode, "gpio-short-gnd");
    });

    it("détecte rail 5V↔GND", () => {
        const netlist = buildNetlist({
            parts: [{ id: "mcu", type: "uno", role: "mcu" }],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "5V" }, b: { partId: "mcu", pin: "GND" } },
            ],
        });
        const r = detectRailShorts(netlist);
        assert.equal(r.shorted, true);
        assert.equal(r.faultCode, "rail-short");
    });
});

describe("Mega pins", () => {
    it("mappe silk Mega 2560 réel (SDA=PD1, D13=PB7)", () => {
        assert.deepEqual(resolveMegaAvrPin("20"), { port: "D", bit: 1 });
        assert.deepEqual(resolveMegaAvrPin("SDA"), { port: "D", bit: 1 });
        assert.deepEqual(resolveMegaAvrPin("13"), { port: "B", bit: 7 });
        assert.equal(isMegaBuiltinLedPin("13"), true);
        assert.deepEqual(resolveMegaAvrPin("22"), { port: "A", bit: 0 });
        assert.deepEqual(resolveMegaAvrPin("A8"), { port: "K", bit: 0 });
        assert.equal(avrBoardVariantFromPartType("ArduinoMegaElement"), "mega");
        assert.deepEqual(resolveAvrBoardPin("20", "mega"), { port: "D", bit: 1 });
    });
});
describe("evaluateFuse", () => {
    it("grille si I > calibre", () => {
        const r = evaluateFuse({
            shorted: true,
            currentMa: estimateShortCurrentMa("rail"),
            ratingMa: 500,
        });
        assert.equal(r.blown, true);
        assert.equal(r.faultCode, "fuse-blown");
    });

    it("tient si I ≤ calibre", () => {
        const r = evaluateFuse({ shorted: true, currentMa: 400, ratingMa: 500 });
        assert.equal(r.blown, false);
    });
});

describe("named rail fuse", () => {
    it("normalise 3.3V → 3V3", () => {
        assert.equal(normalizeRailName("3.3V"), "3V3");
        assert.equal(normalizeRailName("5V.1"), "5V");
        assert.equal(DEFAULT_RAIL_FUSE_MA["3V3"], 300);
    });

    it("détecte le rail nommé en court-circuit", () => {
        const netlist = buildNetlist({
            parts: [{ id: "mcu", type: "uno", role: "mcu" }],
            wires: [
                { id: "w1", a: { partId: "mcu", pin: "3.3V" }, b: { partId: "mcu", pin: "GND" } },
            ],
        });
        const r = detectNamedRailShorts(netlist);
        assert.equal(r.shorted, true);
        assert.equal(r.rails[0]?.rail, "3V3");
        const blown = evaluateFusesForNetlist(netlist);
        assert.equal(blown.length, 1);
        assert.equal(blown[0]?.rail, "3V3");
        assert.ok(blown[0]?.faultMessage?.includes("3V3"));
    });

    it("calibre VIN plus élevé", () => {
        const r = evaluateNamedRailFuse({
            rail: "VIN",
            shorted: true,
            currentMa: 800,
        });
        assert.equal(r.blown, false);
        assert.equal(r.rail, "VIN");
    });
});

describe("SpiCsTracker", () => {
    it("sélectionne sur CS actif bas", () => {
        const selected: Array<string | null> = [];
        const t = new SpiCsTracker((id) => selected.push(id));
        t.setBindings([{ deviceId: "tft", pin: { kind: "avr", port: "B", bit: 2 } }]);
        // setBindings émet null
        assert.equal(selected.at(-1), null);
        t.notifyAvr("B", (bit) => bit === 2);
        assert.equal(selected.at(-1), "tft");
        t.notifyAvr("B", () => false);
        assert.equal(selected.at(-1), null);
    });

    it("sélectionne sur GPIO Pico", () => {
        const selected: Array<string | null> = [];
        const t = new SpiCsTracker((id) => selected.push(id));
        t.setBindings([{ deviceId: "tft", pin: { kind: "rp", gpio: 5 } }]);
        t.notifyRp(5, false); // CS low → select
        assert.equal(selected.at(-1), "tft");
        t.notifyRp(5, true);
        assert.equal(selected.at(-1), null);
    });
});

describe("evaluateRailBudget", () => {
    it("signale surcharge USB", () => {
        const r = evaluateRailBudget({
            loadMa: TYPICAL_LOAD_MA.servoStall + TYPICAL_LOAD_MA.mcuIdle,
            capacityMa: 500,
        });
        assert.equal(r.overloaded, true);
        assert.equal(r.faultCode, "rail-overload");
    });

    it("reste sain à faible charge", () => {
        const r = evaluateRailBudget({ loadMa: 50, capacityMa: 500 });
        assert.equal(r.overloaded, false);
        assert.equal(r.undervoltage, false);
        assert.ok(r.vRail > 4.5);
    });
});

describe("evaluateVoltageDrop", () => {
    it("calcule I·R", () => {
        const r = evaluateVoltageDrop({ seriesOhms: 10, loadMa: 100 });
        assert.equal(r.dropV, 1);
        assert.equal(r.vLoad, 4);
        assert.equal(r.undervoltage, true);
    });
});

describe("FAT16", () => {
    it("seed et lit un fichier", () => {
        const img = createFat16Image({ "HI.TXT": "hello" });
        const list = fat16ListRoot(img);
        assert.equal(list.some((e) => e.name === "HI.TXT"), true);
        const data = fat16ReadFile(img, "hi.txt");
        assert.equal(new TextDecoder().decode(data), "hello");
    });
});
