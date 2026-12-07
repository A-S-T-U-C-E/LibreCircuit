/**
 * @license AGPL-3.0-or-later
 * Smoke MegaAvrRunner : timers 3–5 / USART1–3 / ADC différentiel.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { ADCMuxInputType } from "avr8js";
import { MegaAvrRunner } from "./mega-avr-runner.js";
import {
    megaAdcConfig,
    megaAdcMuxChannels,
    megaTimer3Config,
    megaUsart1Config,
} from "./avr-mega-configs.js";
import {
    decodeDifferentialAdc,
    encodeDifferentialAdc,
} from "./mega-adc-signed.js";

/** HEX minimal (reset → RJMP self). */
const EMPTY_HEX = [
    ":020000040000FA",
    ":02000000FFCF30",
    ":00000001FF",
].join("\n");

const ADMUX = 0x7c;
const ADCSRA = 0x7a;
const ADCSRB = 0x7b;
const ADCL = 0x78;
const ADCH = 0x79;
const ADEN = 0x80;
const ADSC = 0x40;
const MUX5 = 0x08;

/** Lance une conversion ADC et attend ADSC=0. */
function convertAdc(mega: MegaAvrRunner, mux6: number, refs = 0x40 /* AVCC */): number {
    const muxLow = mux6 & 0x1f;
    const mux5 = (mux6 & 0x20) !== 0;
    mega.cpu.writeData(ADMUX, refs | muxLow);
    mega.cpu.writeData(ADCSRB, mux5 ? MUX5 : 0);
    // ADEN | ADSC | prescaler /128 → ~25×128 cycles pour la 1ʳᵉ conversion
    mega.cpu.writeData(ADCSRA, ADEN | ADSC | 0x07);
    mega.stepCycles(25 * 128 + 64);
    assert.equal(mega.cpu.data[ADCSRA] & ADSC, 0, "conversion ADC terminée");
    return mega.cpu.data[ADCL] | (mega.cpu.data[ADCH] << 8);
}

describe("MegaAvrRunner", () => {
    it("instancie Timer3–5, USART1–3 et ADC 16 canaux", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        assert.equal(mega.mcu, "atmega2560");
        assert.ok(mega.timer3);
        assert.ok(mega.timer4);
        assert.ok(mega.timer5);
        assert.ok(mega.usart1);
        assert.ok(mega.usart2);
        assert.ok(mega.usart3);
        assert.equal(mega.adc.channelValues.length, 16);
        mega.adc.channelValues[8] = 2.5;
        assert.equal(mega.adc.channelValues[8], 2.5);
        assert.equal(megaTimer3Config.TCCRA, 0x90);
        assert.equal(megaUsart1Config.UDR, 0xce);
        assert.equal(megaAdcConfig.numChannels, 16);
        assert.equal(megaAdcConfig.adcInterrupt, 0x3a);
        assert.equal(megaAdcConfig.muxChannels[0x20]?.type, ADCMuxInputType.SingleEnded);
        mega.stop();
    });

    it("writeSerialChannel accepte USART0", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        // Sans sketch qui lit, writeByte peut renvoyer false — on vérifie juste l’API.
        const n = mega.writeSerialChannel("x", 0);
        assert.ok(n === 0 || n === 1);
        mega.stop();
    });
});

describe("Mega ADC différentiel", () => {
    it("expose la table MUX 64 entrées (single + diff)", () => {
        assert.equal(Object.keys(megaAdcMuxChannels).length, 62); // 0x00–0x3d
        const diff10 = megaAdcMuxChannels[0x09];
        assert.equal(diff10?.type, ADCMuxInputType.Differential);
        if (diff10?.type === ADCMuxInputType.Differential) {
            assert.equal(diff10.positiveChannel, 1);
            assert.equal(diff10.negativeChannel, 0);
            assert.equal(diff10.gain, 10);
        }
        const high = megaAdcMuxChannels[0x29];
        assert.equal(high?.type, ADCMuxInputType.Differential);
        if (high?.type === ADCMuxInputType.Differential) {
            assert.equal(high.positiveChannel, 9);
            assert.equal(high.negativeChannel, 8);
            assert.equal(high.gain, 10);
        }
    });

    it("convertit ADC1−ADC0 ×10 (MUX 0x09)", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        mega.adc.avcc = 5;
        // ΔV = 0.1 V → gain 10 → 1.0 V → signed ≈ 1/5 * 512 = 102
        mega.adc.channelValues[0] = 1.0;
        mega.adc.channelValues[1] = 1.1;
        const code = convertAdc(mega, 0x09);
        assert.ok(code >= 90 && code <= 115, `code=${code}`);
        mega.stop();
    });

    it("convertit ADC8−ADC9 ×1 (MUX 0x30, MUX5)", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        mega.adc.avcc = 5;
        // MUX 0x30 : +ADC8 −ADC9 ×1
        mega.adc.channelValues[8] = 2.5;
        mega.adc.channelValues[9] = 1.0;
        // ΔV = 1.5 V → signed ≈ 1.5/5 * 512 = 154
        const code = convertAdc(mega, 0x30);
        assert.ok(code >= 140 && code <= 170, `code=${code}`);
        mega.stop();
    });

    it("lit A8 single-ended (MUX 0x20)", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        mega.adc.avcc = 5;
        mega.adc.channelValues[8] = 2.5;
        const code = convertAdc(mega, 0x20);
        // 2.5/5 * 1024 = 512
        assert.ok(code >= 500 && code <= 524, `code=${code}`);
        mega.stop();
    });

    it("encode / decode complément à 2", () => {
        assert.equal(encodeDifferentialAdc(-1), 1023);
        assert.equal(encodeDifferentialAdc(-512), 512);
        assert.equal(encodeDifferentialAdc(511), 511);
        assert.equal(decodeDifferentialAdc(1023), -1);
        assert.equal(decodeDifferentialAdc(512), -512);
        assert.equal(decodeDifferentialAdc(100), 100);
    });

    it("convertit un différentiel négatif (complément à 2)", () => {
        const mega = new MegaAvrRunner(EMPTY_HEX);
        mega.adc.avcc = 5;
        // MUX 0x30 : +ADC8 −ADC9 ×1 ; Δ = −1.0 V → signed ≈ −102 → code ≈ 922
        mega.adc.channelValues[8] = 1.0;
        mega.adc.channelValues[9] = 2.0;
        const code = convertAdc(mega, 0x30);
        const signed = decodeDifferentialAdc(code);
        assert.ok(signed < -80 && signed > -130, `signed=${signed} code=${code}`);
        mega.stop();
    });
});
