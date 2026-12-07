/**
 * @license AGPL-3.0-or-later
 * Smoke SimWorkerClient ↔ bindSimWorkerServer via MessageChannel.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SimWorkerClient } from "./sim-worker-client.js";
import { bindSimWorkerServer } from "./sim-worker-server.js";

const EMPTY_HEX = [
    ":020000040000FA",
    ":02000000FFCF30",
    ":00000001FF",
].join("\n");

describe("SimWorker multi-cartes", () => {
    it("ready + ping + load/run/stop + snapshots", async () => {
        const channel = new MessageChannel();
        const client = new SimWorkerClient(channel.port2);
        const disposeServer = bindSimWorkerServer(channel.port1, { gpioCoalesceMs: 0 });

        await client.whenReady();
        await client.ping();

        const lifecycles: string[] = [];
        client.events.on("lifecycle", (e) => {
            if (e.state) lifecycles.push(e.state);
        });

        client.loadCodeForBoard("uno-1", EMPTY_HEX);
        client.loadCodeForBoard("mega-1", EMPTY_HEX, { mcu: "2560" });
        client.run();
        client.stepMilliseconds(1);

        const snaps = await client.getPinSnapshots();
        assert.ok(snaps.length >= 1);
        const ids = new Set(snaps.map((s) => s.figureId));
        assert.ok(ids.has("uno-1"));
        assert.ok(ids.has("mega-1"));

        const mega = snaps.find((s) => s.figureId === "mega-1");
        assert.ok(mega);
        assert.ok(mega.adc.length >= 16);

        client.stop();
        client.dispose();
        disposeServer();
        assert.ok(lifecycles.includes("run") || lifecycles.includes("stop"));
    });

    it("propage lifecycle stop", async () => {
        const channel = new MessageChannel();
        const client = new SimWorkerClient(channel.port2);
        const disposeServer = bindSimWorkerServer(channel.port1);

        await client.whenReady();
        const states: string[] = [];
        client.events.on("lifecycle", (e) => states.push(e.state));

        client.loadCodeForBoard("b", EMPTY_HEX);
        client.run();
        // laisse un tick microtask pour le ready/run
        await new Promise((r) => setTimeout(r, 20));
        client.stop();
        await new Promise((r) => setTimeout(r, 20));

        assert.ok(states.includes("run"));
        assert.ok(states.includes("stop"));
        client.dispose();
        disposeServer();
    });

    it("attache LCD I²C et pousse deviceState", async () => {
        const channel = new MessageChannel();
        const client = new SimWorkerClient(channel.port2);
        const disposeServer = bindSimWorkerServer(channel.port1);

        await client.whenReady();
        client.loadCodeForBoard("uno", EMPTY_HEX);
        client.attachBuiltinI2c({
            boardId: "uno",
            kind: "lcd1602",
            address: 0x27,
        });
        client.run();

        const got = await new Promise<boolean>((resolve) => {
            const off = client.onDeviceState((states) => {
                const lcd = states.find((s) => s.kind === "lcd1602");
                if (lcd && lcd.kind === "lcd1602") {
                    off();
                    resolve(lcd.address === 0x27 && lcd.lines.length === 2);
                }
            });
            client.startSnapshotPush(20);
            setTimeout(() => {
                off();
                resolve(false);
            }, 500);
        });

        assert.equal(got, true);
        client.stopSnapshotPush();
        client.stop();
        client.dispose();
        disposeServer();
    });

    it("pousse des snapshots périodiques", async () => {
        const channel = new MessageChannel();
        const client = new SimWorkerClient(channel.port2);
        const disposeServer = bindSimWorkerServer(channel.port1);

        await client.whenReady();
        client.loadCodeForBoard("uno", EMPTY_HEX);
        client.run();

        const pushed = await new Promise<boolean>((resolve) => {
            const off = client.onPinSnapshots((snaps) => {
                off();
                resolve(snaps.some((s) => s.figureId === "uno"));
            });
            client.startSnapshotPush(20);
            setTimeout(() => {
                off();
                resolve(false);
            }, 500);
        });

        assert.equal(pushed, true);
        client.stopSnapshotPush();
        client.stop();
        client.dispose();
        disposeServer();
    });

    it("attache NeoPixel et accepte attachBuiltinNeo", async () => {
        const channel = new MessageChannel();
        const client = new SimWorkerClient(channel.port2);
        const disposeServer = bindSimWorkerServer(channel.port1);

        await client.whenReady();
        client.loadCodeForBoard("uno", EMPTY_HEX);
        client.attachBuiltinNeo({
            boardId: "uno",
            deviceId: "neo-1",
            port: "B",
            bit: 0,
            count: 8,
        });
        client.run();

        // Pas de fronts WS2812 sur HEX vide → état initial via flush éventuel ;
        // on vérifie surtout que l’attach ne plante pas et que le run reste vivant.
        const snaps = await client.getPinSnapshots();
        assert.ok(snaps.some((s) => s.figureId === "uno"));

        client.detachNeo("uno", "neo-1");
        client.stop();
        client.dispose();
        disposeServer();
    });
});
