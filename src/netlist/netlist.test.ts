/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Tests netlist (node:test).
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildNetlist } from "./build.js";
import { diagramFromMcuPinTable } from "./from-mcu-table.js";
import { mcuPinPeers, peersOf } from "./query.js";
import { diagramFromWokwi, diagramToWokwi } from "./wokwi-diagram.js";
import type { Diagram } from "./types.js";

describe("buildNetlist", () => {
    it("regroupe trois pièces en un seul net via deux fils", () => {
        const diagram: Diagram = {
            parts: [
                { id: "uno", type: "wokwi-arduino-uno", role: "mcu" },
                { id: "led1", type: "led" },
                { id: "r1", type: "resistor" },
            ],
            wires: [
                { id: "w0", a: { partId: "uno", pin: "13" }, b: { partId: "r1", pin: "1" } },
                { id: "w1", a: { partId: "r1", pin: "2" }, b: { partId: "led1", pin: "A" } },
            ],
        };
        const nl = buildNetlist(diagram);
        assert.equal(nl.nets.length, 1);
        const peers = peersOf(nl, { partId: "uno", pin: "13" });
        assert.equal(peers.length, 3); // r1:1, r1:2, led1:A — wait, uno/13 is excluded, so r1/1, r1/2, led1/A = 3
        const pins = mcuPinPeers(nl, "uno");
        assert.equal(pins.length, 1);
        assert.equal(pins[0].pin, "13");
        assert.ok(pins[0].peers.some((p) => p.partId === "led1"));
    });

    it("sépare deux nets distincts", () => {
        const diagram: Diagram = {
            parts: [
                { id: "uno", type: "uno", role: "mcu" },
                { id: "led1", type: "led" },
                { id: "led2", type: "led" },
            ],
            wires: [
                { id: "w0", a: { partId: "uno", pin: "13" }, b: { partId: "led1", pin: "A" } },
                { id: "w1", a: { partId: "uno", pin: "12" }, b: { partId: "led2", pin: "A" } },
            ],
        };
        const nl = buildNetlist(diagram);
        assert.equal(nl.nets.length, 2);
    });
});

describe("diagramFromMcuPinTable", () => {
    it("produit fils et pièces depuis une table HackCable-like", () => {
        const diagram = diagramFromMcuPinTable([
            {
                figureId: "mcu1",
                boardName: "Arduino Uno",
                pins: [
                    {
                        pinKey: "13",
                        connections: [
                            {
                                peerFigureId: "led1",
                                peerPortKey: "A",
                                peerComponentId: 1,
                            },
                        ],
                    },
                ],
            },
        ]);
        assert.equal(diagram.parts.length, 2);
        assert.equal(diagram.wires.length, 1);
        const nl = buildNetlist(diagram);
        assert.equal(nl.nets.length, 1);
    });
});

describe("wokwi round-trip", () => {
    it("importe et réexporte les connexions", () => {
        const diagram = diagramFromWokwi({
            parts: [
                { id: "uno", type: "wokwi-arduino-uno", left: 0, top: 0 },
                { id: "led1", type: "wokwi-led", left: 100, top: 0 },
            ],
            connections: [["uno:13", "led1:A", "green", []]],
        });
        assert.equal(diagram.parts.filter((p) => p.role === "mcu").length, 1);
        const back = diagramToWokwi(diagram);
        assert.equal(back.connections.length, 1);
        assert.equal(back.connections[0][0], "uno:13");
    });
});
