/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Hd44780 } from "./devices/hd44780.js";
import { Lcd1602I2cDevice } from "./devices/lcd1602-i2c.js";
import { I2cMemoryDevice } from "./devices/i2c-memory.js";
import { I2cAddressAlias, lcdI2cAliasAddress } from "./devices/i2c-alias.js";
import { Ds1307Device } from "./devices/ds1307.js";
import { Mpu6050Device } from "./devices/mpu6050.js";
import { Pca9685Device } from "./devices/pca9685.js";
import { Hx711Simulator } from "../sensors/hx711.js";
import { Ili9341SpiDevice } from "./devices/ili9341.js";
import { Ssd1306Device } from "./devices/ssd1306.js";
import { HcSr04Simulator } from "../sensors/hcsr04.js";
import { Dht22Simulator, buildDht22Payload } from "../sensors/dht22.js";
import { StepperSimulator } from "../sensors/stepper.js";
import { resolveI2cAddress } from "../i2c-address.js";
import { RP2040Runner } from "../rp2040-runner.js";
import { I2CMode } from "rp2040js";
import { SdCardSpiDevice } from "./devices/sd-card.js";
import { encodeNecBits, IrReceiverSimulator, necPulseEdges } from "../sensors/ir-nec.js";

describe("Hd44780", () => {
    it("écrit des caractères et clear", () => {
        const lcd = new Hd44780(16, 2);
        for (const ch of "Hi") lcd.writeByte(ch.charCodeAt(0), true);
        assert.equal(lcd.text[0].startsWith("Hi"), true);
        lcd.writeByte(0x01, false);
        assert.equal(lcd.text[0], " ".repeat(16));
    });

    it("survit à l’init 4 bits LiquidCrystal (quartets isolés)", () => {
        const lcd = new Hd44780(16, 2);
        // begin() : 0x3, 0x3, 0x3, 0x2 puis function set 0x28
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x2, false);
        lcd.writeNibble(0x2, false);
        lcd.writeNibble(0x8, false);
        lcd.writeNibble(0x0, false); // display on etc. partial
        lcd.writeNibble(0xc, false);
        // clear
        lcd.writeNibble(0x0, false);
        lcd.writeNibble(0x1, false);
        assert.equal(lcd.text[0], " ".repeat(16));
        lcd.writeNibble(0x4, true); // 'D' high
        lcd.writeNibble(0x4, true); // 'D' low → 0x44
        assert.equal(lcd.text[0].startsWith("D"), true);
    });
});

describe("Lcd1602I2cDevice", () => {
    it("ACK et rétroéclairage via PCF8574", () => {
        const dev = new Lcd1602I2cDevice(0x27);
        assert.equal(dev.writeByte(0x08), true); // backlight bit
        assert.equal(dev.backlight, true);
    });
});

describe("I2cMemoryDevice", () => {
    it("écrit et relit un octet", () => {
        const mem = new I2cMemoryDevice(0x50, 16);
        mem.onStart?.();
        mem.writeByte(0x02); // addr
        mem.writeByte(0xab);
        mem.onStart?.();
        mem.writeByte(0x02);
        assert.equal(mem.readByte(), 0xab);
    });
});

describe("Ssd1306Device", () => {
    it("passe en data et allume l’affichage", () => {
        const oled = new Ssd1306Device(0x3c);
        oled.onStart?.();
        oled.writeByte(0x00); // control = command
        oled.writeByte(0xaf); // display on
        assert.equal(oled.isDisplayOn, true);
        oled.onStart?.();
        oled.writeByte(0x40); // data
        oled.writeByte(0xff);
        assert.equal(oled.framebuffer[0], 0xff);
        assert.equal(oled.isDirty, true);
        oled.clearDirty();
        assert.equal(oled.isDirty, false);
    });
});

describe("I2cAddressAlias", () => {
    it("délègue vers la cible et mappe 0x27↔0x3F", () => {
        assert.equal(lcdI2cAliasAddress(0x27), 0x3f);
        assert.equal(lcdI2cAliasAddress(0x3f), 0x27);
        const lcd = new Lcd1602I2cDevice(0x27);
        const alias = new I2cAddressAlias(0x3f, lcd);
        assert.equal(alias.address, 0x3f);
        assert.equal(alias.writeByte(0x08), true);
        assert.equal(lcd.backlight, true);
    });
});

describe("HcSr04Simulator", () => {
    it("génère un ECHO après un TRIG valide", () => {
        const sensor = new HcSr04Simulator({ distanceCm: 58, cyclesPerUs: 16 });
        // 58 cm → ~58*58 = 3364 µs ≈ 53824 cycles
        const t0 = 1000;
        sensor.onTrig(t0, true);
        sensor.onTrig(t0 + 16 * 12, false); // 12 µs > 10 µs
        assert.equal(sensor.echoLevel(t0 + 16), false); // avant latence
        assert.equal(sensor.echoLevel(t0 + 16 * 12 + 16 + 100), true);
        assert.equal(sensor.echoLevel(t0 + 16 * 12 + 16 + 100_000), false);
    });

    it("programme des clock events pour ECHO", () => {
        const sensor = new HcSr04Simulator({ distanceCm: 58, cyclesPerUs: 16 });
        const events: { cb: () => void; at: number }[] = [];
        let cycles = 5000;
        const cpu = {
            get cycles() {
                return cycles;
            },
            addClockEvent(cb: () => void, fromNow: number) {
                events.push({ cb, at: cycles + fromNow });
                return cb;
            },
            clearClockEvent(cb: () => void) {
                const i = events.findIndex((e) => e.cb === cb);
                if (i >= 0) events.splice(i, 1);
                return i >= 0;
            },
        };
        const levels: boolean[] = [];
        sensor.onTrig(cycles, true);
        cycles += 16 * 12;
        sensor.onTrig(cycles, false);
        assert.equal(sensor.scheduleEcho(cpu, (h) => levels.push(h)), true);
        assert.equal(events.length, 2);
        events.sort((a, b) => a.at - b.at);
        events[0].cb();
        events[1].cb();
        assert.deepEqual(levels, [true, false]);
    });
});

describe("Pca9685Device", () => {
    it("écrit un duty et le relit", () => {
        const pca = new Pca9685Device(0x40);
        // LED0 : ON=0, OFF=2048 → 50 %
        pca.onStart?.();
        pca.writeByte(0x06);
        pca.writeByte(0x00);
        pca.writeByte(0x00);
        pca.writeByte(0x00);
        pca.writeByte(0x08);
        assert.ok(Math.abs(pca.channelDuty(0) - 0.5) < 0.01);
    });
});

describe("Ds1307Device", () => {
    it("écrit/lit l’heure et avance d’une seconde", () => {
        const rtc = new Ds1307Device(0x68);
        rtc.setDateTime({ hours: 12, minutes: 30, seconds: 59 });
        assert.equal(rtc.timeLabel, "12:30:59");
        rtc.tickSeconds(1);
        assert.equal(rtc.timeLabel, "12:31:00");
        rtc.onStart?.();
        rtc.writeByte(0x00); // ptr seconds
        const sec = rtc.readByte() & 0x7f;
        assert.equal(sec, 0x00); // BCD 00
    });
});

describe("Mpu6050Device", () => {
    it("WHO_AM_I et accel Z à 1 g", () => {
        const imu = new Mpu6050Device(0x68);
        imu.onStart();
        imu.writeByte(0x75);
        assert.equal(imu.readByte(), 0x68);
        imu.onStart();
        imu.writeByte(0x3b);
        const xh = imu.readByte();
        const xl = imu.readByte();
        const yh = imu.readByte();
        const yl = imu.readByte();
        const zh = imu.readByte();
        const zl = imu.readByte();
        assert.equal((xh << 8) | xl, 0);
        assert.equal((yh << 8) | yl, 0);
        assert.equal((((zh << 8) | zl) << 16) >> 16, 16384);
    });
});

describe("Hx711Simulator", () => {
    it("sort 24 bits MSB d’abord", () => {
        const hx = new Hx711Simulator();
        hx.raw = 0x123456;
        assert.equal(hx.dtLevel, false);
        const bits: number[] = [];
        for (let i = 0; i < 24; i++) {
            hx.onSck(true);
            bits.push(hx.dtLevel ? 1 : 0);
            hx.onSck(false);
        }
        const value = bits.reduce((acc, b) => (acc << 1) | b, 0);
        assert.equal(value, 0x123456);
        assert.equal(hx.dtLevel, false);
    });
});

describe("Hd44780 parallèle 4 bits", () => {
    it("écrit Hello via nibbles", () => {
        const lcd = new Hd44780(16, 2);
        // init simplifié → fourBitReady
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x3, false);
        lcd.writeNibble(0x2, false);
        lcd.writeNibble(0x2, false); // function set high
        lcd.writeNibble(0x8, false);
        lcd.writeNibble(0x0, false); // display on
        lcd.writeNibble(0xc, false);
        lcd.writeNibble(0x0, false); // clear
        lcd.writeNibble(0x1, false);
        for (const ch of "Hi") {
            lcd.writeNibble((ch.charCodeAt(0) >> 4) & 0xf, true);
            lcd.writeNibble(ch.charCodeAt(0) & 0xf, true);
        }
        assert.ok(lcd.text[0].startsWith("Hi"));
    });
});

describe("Dht22Simulator", () => {
    it("construit un payload checksummé", () => {
        const p = buildDht22Payload(25.0, 50.0);
        assert.equal(p.length, 5);
        assert.equal(p[4], (p[0] + p[1] + p[2] + p[3]) & 0xff);
    });

    it("programme une réponse après start", () => {
        const dht = new Dht22Simulator({ temperatureC: 20, humidity: 40, cyclesPerUs: 16 });
        const events: Array<() => void> = [];
        let cycles = 0;
        const cpu = {
            get cycles() {
                return cycles;
            },
            addClockEvent(cb: () => void, _fromNow: number) {
                events.push(cb);
                return cb;
            },
            clearClockEvent(cb: () => void) {
                const i = events.indexOf(cb);
                if (i >= 0) events.splice(i, 1);
                return i >= 0;
            },
        };
        dht.onDataLevel(cycles, false, cpu, () => {});
        cycles += 16 * 1000;
        dht.onDataLevel(cycles, true, cpu, () => {});
        assert.ok(events.length > 10);
    });
});

describe("resolveI2cAddress", () => {
    it("lit i2cAddress ou fallback", () => {
        assert.equal(resolveI2cAddress({ i2cAddress: 0x3f }, 0x27), 0x3f);
        assert.equal(resolveI2cAddress({}, 0x27), 0x27);
        assert.equal(resolveI2cAddress({ getAttribute: () => "0x3C" }, 0x27), 0x3c);
    });
});

describe("StepperSimulator", () => {
    it("avance d’un pas à chaque phase", () => {
        const s = new StepperSimulator({ stepDeg: 1.8 });
        s.update(true, false, false, false);
        s.update(false, false, true, false);
        assert.ok(Math.abs(s.angle - 1.8) < 1e-9);
        s.update(false, true, false, false);
        assert.ok(Math.abs(s.angle - 3.6) < 1e-9);
    });
});

describe("Ili9341SpiDevice", () => {
    it("écrit un pixel RGB565 après RAMWR", () => {
        const tft = new Ili9341SpiDevice("t");
        tft.setDc(false);
        tft.transfer(0x2c);
        tft.setDc(true);
        tft.transfer(0xf8); // rouge fort
        tft.transfer(0x00);
        assert.equal(tft.pixels[0], 0xf800);
        assert.equal(tft.isDirty, true);
    });

    it("respecte la fenêtre CASET/PASET", () => {
        const tft = new Ili9341SpiDevice("t", 240, 320);
        tft.setDc(false);
        tft.transfer(0x2a); // CASET
        tft.setDc(true);
        tft.transfer(0);
        tft.transfer(10);
        tft.transfer(0);
        tft.transfer(10);
        tft.setDc(false);
        tft.transfer(0x2b); // PASET
        tft.setDc(true);
        tft.transfer(0);
        tft.transfer(20);
        tft.transfer(0);
        tft.transfer(20);
        tft.setDc(false);
        tft.transfer(0x2c);
        tft.setDc(true);
        tft.transfer(0x00);
        tft.transfer(0x1f); // bleu
        assert.equal(tft.pixels[20 * 240 + 10], 0x001f);
    });
});

describe("HcSr04 distance clamp", () => {
    it("borne la distance à 400 cm", () => {
        const s = new HcSr04Simulator();
        s.setDistanceCm(999);
        assert.equal(s.distanceCm, 400);
        s.setDistanceCm(-5);
        assert.equal(s.distanceCm, 0);
    });
});

describe("RP2040 I²C bus", () => {
    it("ACK un esclave attaché via RPI2C0", () => {
        const rp = new RP2040Runner({ skipBootrom: true });
        const mem = new I2cMemoryDevice(0x50, 8);
        rp.bus.attachI2c(mem);
        assert.equal(rp.bus.i2c.list().length, 1);

        const i2c = rp.rp2040.i2c[0];
        const acks: boolean[] = [];
        const origConnect = i2c.completeConnect.bind(i2c);
        i2c.completeConnect = (ack: boolean, nackByte?: number) => {
            acks.push(ack);
            origConnect(ack, nackByte);
        };
        i2c.onConnect(0x50, I2CMode.Write);
        i2c.onConnect(0x51, I2CMode.Write);
        assert.deepEqual(acks, [true, false]);
    });

    it("expose bus1 (I2C1) distinct", () => {
        const rp = new RP2040Runner({ skipBootrom: true });
        const mem0 = new I2cMemoryDevice(0x50, 4);
        const mem1 = new I2cMemoryDevice(0x51, 4);
        rp.bus.attachI2c(mem0);
        rp.busAt(1).attachI2c(mem1);
        assert.equal(rp.bus.i2c.list()[0]?.address, 0x50);
        assert.equal(rp.bus1.i2c.list()[0]?.address, 0x51);
    });
});

describe("SdCardSpiDevice", () => {
    function xfer(sd: SdCardSpiDevice, bytes: number[]): number[] {
        return bytes.map((b) => sd.transfer(b));
    }

    it("répond à CMD0 puis ACMD41 (init SPI)", () => {
        const sd = new SdCardSpiDevice("sd-test", 4);
        sd.onSelect?.(true);
        // CMD0
        let out = xfer(sd, [0x40, 0, 0, 0, 0, 0x95]);
        // clock until R1
        for (let i = 0; i < 8; i++) out.push(sd.transfer(0xff));
        assert.ok(out.includes(0x01), `idle attendu, got ${out.map((x) => x.toString(16))}`);

        // CMD8
        xfer(sd, [0x48, 0, 0, 1, 0xaa, 0x87]);
        for (let i = 0; i < 10; i++) sd.transfer(0xff);

        // CMD55 + ACMD41
        xfer(sd, [0x77, 0, 0, 0, 0, 0x65]);
        for (let i = 0; i < 8; i++) sd.transfer(0xff);
        out = xfer(sd, [0x69, 0x40, 0, 0, 0, 0x77]);
        for (let i = 0; i < 8; i++) out.push(sd.transfer(0xff));
        assert.ok(out.includes(0x00), "ready attendu");
        assert.equal(sd.ready, true);
    });

    it("écrit et relit un bloc", () => {
        const sd = new SdCardSpiDevice("sd-rw", 4);
        sd.onSelect?.(true);
        sd.ready = true;
        // CMD24 block 1
        xfer(sd, [0x58, 0, 0, 0, 1, 0xff]);
        for (let i = 0; i < 8; i++) sd.transfer(0xff);
        sd.transfer(0xfe);
        const payload = new Uint8Array(512);
        payload[0] = 0xca;
        payload[1] = 0xfe;
        for (let i = 0; i < 512; i++) sd.transfer(payload[i]);
        sd.transfer(0xff);
        sd.transfer(0xff);
        // data response
        let resp = 0xff;
        for (let i = 0; i < 4; i++) {
            resp = sd.transfer(0xff);
            if (resp !== 0xff) break;
        }
        assert.equal(resp & 0x1f, 0x05);

        const block = sd.readBlock(1);
        assert.equal(block[0], 0xca);
        assert.equal(block[1], 0xfe);
    });

    it("importe et exporte une image disque", () => {
        const sd = new SdCardSpiDevice("sd-img", 2);
        const img = new Uint8Array(512 * 3);
        img[0] = 0xeb;
        img[510] = 0x55;
        img[511] = 0xaa;
        img[512] = 0x42;
        sd.loadImage(img);
        assert.equal(sd.blockCount, 3);
        assert.equal(sd.storage[0], 0xeb);
        assert.equal(sd.storage[510], 0x55);
        assert.equal(sd.storage[512], 0x42);
        const out = sd.exportImage();
        assert.equal(out.length, 512 * 3);
        assert.equal(out[0], 0xeb);
        assert.equal(out[512], 0x42);
        // copie indépendante
        out[0] = 0;
        assert.equal(sd.storage[0], 0xeb);
    });
});

describe("IR NEC", () => {
    it("encode 32 bits + edges leader", () => {
        assert.equal(encodeNecBits(0x00, 0xa2).length, 32);
        const edges = necPulseEdges(0x00, 0xa2);
        assert.equal(edges[0]?.level, false);
        assert.ok(edges.length > 10);
    });

    it("module DAT pendant la trame", () => {
        const ir = new IrReceiverSimulator({ cyclesPerUs: 16 });
        assert.equal(ir.datLevel(0), true);
        ir.transmit(0xa2, 1000);
        assert.equal(ir.datLevel(1000), false); // leader low
        assert.equal(ir.datLevel(1000 + 9000 * 16), true);
    });
});
