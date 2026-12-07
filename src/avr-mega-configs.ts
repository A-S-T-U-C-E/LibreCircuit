/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Configs périphériques ATmega2560 (vecteurs d’IRQ ≠ 328P).
 *
 * Registres Timer0–2 / USART0 / ADC partagent souvent les mêmes adresses que le 328P ;
 * Timer3–5 / USART1–3 / MUX5 (A8–A15) sont propres au Mega.
 */
import {
    ADCMuxInputType,
    ADCReference,
    adcConfig,
    portBConfig,
    portEConfig,
    portHConfig,
    portLConfig,
    timer0Config,
    timer1Config,
    timer2Config,
    usart0Config,
    type ADCConfig,
    type AVRTimerConfig,
} from "avr8js";

const timer16Dividers = {
    0: 0,
    1: 1,
    2: 8,
    3: 64,
    4: 256,
    5: 1024,
    6: 0,
    7: 0,
};

/** Bits TIFR/TIMSK pour timers 16 bits à 3 comparateurs (Mega). */
const mega16TimerBits = {
    TOV: 1,
    OCFA: 2,
    OCFB: 4,
    OCFC: 8,
    TOIE: 1,
    OCIEA: 2,
    OCIEB: 4,
    OCIEC: 8,
};

/** Vecteurs Timer0 Mega (COMPA=0x2A, COMPB=0x2C, OVF=0x2E). */
export const megaTimer0Config: AVRTimerConfig = {
    ...timer0Config,
    compAInterrupt: 0x2a,
    compBInterrupt: 0x2c,
    ovfInterrupt: 0x2e,
    compPortA: portBConfig.PORT,
    compPinA: 7, // D13
};

/** Timer1 Mega (+ COMPC). */
export const megaTimer1Config: AVRTimerConfig = {
    ...timer1Config,
    captureInterrupt: 0x20,
    compAInterrupt: 0x22,
    compBInterrupt: 0x24,
    compCInterrupt: 0x26,
    ovfInterrupt: 0x28,
    OCRC: 0x8c,
    OCFC: 8,
    OCIEC: 8,
    compPortA: portBConfig.PORT,
    compPinA: 5, // D11
    compPortB: portBConfig.PORT,
    compPinB: 6, // D12
    compPortC: portBConfig.PORT,
    compPinC: 7, // OC1C ≈ PB7 (partagé)
};

/** Timer2 Mega. */
export const megaTimer2Config: AVRTimerConfig = {
    ...timer2Config,
    compAInterrupt: 0x1a,
    compBInterrupt: 0x1c,
    ovfInterrupt: 0x1e,
    compPortA: portBConfig.PORT,
    compPinA: 4, // D10
};

/** Timer3 Mega — PWM D5/D2/D3 (PE3/PE4/PE5). */
export const megaTimer3Config: AVRTimerConfig = {
    bits: 16,
    dividers: timer16Dividers,
    captureInterrupt: 0x3e,
    compAInterrupt: 0x40,
    compBInterrupt: 0x42,
    compCInterrupt: 0x44,
    ovfInterrupt: 0x46,
    TIFR: 0x38,
    OCRA: 0x98,
    OCRB: 0x9a,
    OCRC: 0x9c,
    ICR: 0x96,
    TCNT: 0x94,
    TCCRA: 0x90,
    TCCRB: 0x91,
    TCCRC: 0x92,
    TIMSK: 0x71,
    ...mega16TimerBits,
    compPortA: portEConfig.PORT,
    compPinA: 3, // D5
    compPortB: portEConfig.PORT,
    compPinB: 4, // D2
    compPortC: portEConfig.PORT,
    compPinC: 5, // D3
    externalClockPort: 0,
    externalClockPin: 0,
};

/** Timer4 Mega — PWM D6/D7/D8 (PH3/PH4/PH5). */
export const megaTimer4Config: AVRTimerConfig = {
    bits: 16,
    dividers: timer16Dividers,
    captureInterrupt: 0x52,
    compAInterrupt: 0x54,
    compBInterrupt: 0x56,
    compCInterrupt: 0x58,
    ovfInterrupt: 0x5a,
    TIFR: 0x39,
    OCRA: 0xa8,
    OCRB: 0xaa,
    OCRC: 0xac,
    ICR: 0xa6,
    TCNT: 0xa4,
    TCCRA: 0xa0,
    TCCRB: 0xa1,
    TCCRC: 0xa2,
    TIMSK: 0x72,
    ...mega16TimerBits,
    compPortA: portHConfig.PORT,
    compPinA: 3, // D6
    compPortB: portHConfig.PORT,
    compPinB: 4, // D7
    compPortC: portHConfig.PORT,
    compPinC: 5, // D8
    externalClockPort: 0,
    externalClockPin: 0,
};

/** Timer5 Mega — PWM D46/D45/D44 (PL3/PL4/PL5). */
export const megaTimer5Config: AVRTimerConfig = {
    bits: 16,
    dividers: timer16Dividers,
    captureInterrupt: 0x5c,
    compAInterrupt: 0x5e,
    compBInterrupt: 0x60,
    compCInterrupt: 0x62,
    ovfInterrupt: 0x64,
    TIFR: 0x3a,
    OCRA: 0x128,
    OCRB: 0x12a,
    OCRC: 0x12c,
    ICR: 0x126,
    TCNT: 0x124,
    TCCRA: 0x120,
    TCCRB: 0x121,
    TCCRC: 0x122,
    TIMSK: 0x73,
    ...mega16TimerBits,
    compPortA: portLConfig.PORT,
    compPinA: 3, // D46
    compPortB: portLConfig.PORT,
    compPinB: 4, // D45
    compPortC: portLConfig.PORT,
    compPinC: 5, // D44
    externalClockPort: 0,
    externalClockPin: 0,
};

/** USART0 Mega. */
export const megaUsart0Config = {
    ...usart0Config,
    rxCompleteInterrupt: 0x32,
    dataRegisterEmptyInterrupt: 0x34,
    txCompleteInterrupt: 0x36,
};

/** USART1 Mega (Serial1, pins 19/18). */
export const megaUsart1Config = {
    rxCompleteInterrupt: 0x48,
    dataRegisterEmptyInterrupt: 0x4a,
    txCompleteInterrupt: 0x4c,
    UCSRA: 0xc8,
    UCSRB: 0xc9,
    UCSRC: 0xca,
    UBRRL: 0xcc,
    UBRRH: 0xcd,
    UDR: 0xce,
};

/** USART2 Mega (Serial2, pins 17/16). */
export const megaUsart2Config = {
    rxCompleteInterrupt: 0x66,
    dataRegisterEmptyInterrupt: 0x68,
    txCompleteInterrupt: 0x6a,
    UCSRA: 0xd0,
    UCSRB: 0xd1,
    UCSRC: 0xd2,
    UBRRL: 0xd4,
    UBRRH: 0xd5,
    UDR: 0xd6,
};

/** USART3 Mega (Serial3, pins 15/14). */
export const megaUsart3Config = {
    rxCompleteInterrupt: 0x6c,
    dataRegisterEmptyInterrupt: 0x6e,
    txCompleteInterrupt: 0x70,
    UCSRA: 0x130,
    UCSRB: 0x131,
    UCSRC: 0x132,
    UBRRL: 0x134,
    UBRRH: 0x135,
    UDR: 0x136,
};

/** Entrée MUX différentielle (avr8js). */
function megaDiff(
    positiveChannel: number,
    negativeChannel: number,
    gain: number,
): { type: ADCMuxInputType.Differential; positiveChannel: number; negativeChannel: number; gain: number } {
    return { type: ADCMuxInputType.Differential, positiveChannel, negativeChannel, gain };
}

/**
 * Table MUX ADC Mega 2560 (datasheet Table 26-4, 64 entrées).
 *
 * Index = ADMUX[4:0] | (MUX5≪5). Single-ended A0–A15 + différentiel ± gain 1×/10×/200×.
 */
export const megaAdcMuxChannels: ADCConfig["muxChannels"] = {
    // —— MUX5=0 : ADC0–ADC7 + différentiel bas ——
    0x00: { type: ADCMuxInputType.SingleEnded, channel: 0 },
    0x01: { type: ADCMuxInputType.SingleEnded, channel: 1 },
    0x02: { type: ADCMuxInputType.SingleEnded, channel: 2 },
    0x03: { type: ADCMuxInputType.SingleEnded, channel: 3 },
    0x04: { type: ADCMuxInputType.SingleEnded, channel: 4 },
    0x05: { type: ADCMuxInputType.SingleEnded, channel: 5 },
    0x06: { type: ADCMuxInputType.SingleEnded, channel: 6 },
    0x07: { type: ADCMuxInputType.SingleEnded, channel: 7 },
    0x08: megaDiff(0, 0, 10),
    0x09: megaDiff(1, 0, 10),
    0x0a: megaDiff(0, 0, 200),
    0x0b: megaDiff(1, 0, 200),
    0x0c: megaDiff(2, 2, 10),
    0x0d: megaDiff(3, 2, 10),
    0x0e: megaDiff(2, 2, 200),
    0x0f: megaDiff(3, 2, 200),
    0x10: megaDiff(0, 1, 1),
    0x11: megaDiff(1, 1, 1),
    0x12: megaDiff(2, 1, 1),
    0x13: megaDiff(3, 1, 1),
    0x14: megaDiff(4, 1, 1),
    0x15: megaDiff(5, 1, 1),
    0x16: megaDiff(6, 1, 1),
    0x17: megaDiff(7, 1, 1),
    0x18: megaDiff(0, 2, 1),
    0x19: megaDiff(1, 2, 1),
    0x1a: megaDiff(2, 2, 1),
    0x1b: megaDiff(3, 2, 1),
    0x1c: megaDiff(4, 2, 1),
    0x1d: megaDiff(5, 2, 1),
    0x1e: { type: ADCMuxInputType.Constant, voltage: 1.1 },
    0x1f: { type: ADCMuxInputType.Constant, voltage: 0 },
    // —— MUX5=1 : ADC8–ADC15 + différentiel haut ——
    0x20: { type: ADCMuxInputType.SingleEnded, channel: 8 },
    0x21: { type: ADCMuxInputType.SingleEnded, channel: 9 },
    0x22: { type: ADCMuxInputType.SingleEnded, channel: 10 },
    0x23: { type: ADCMuxInputType.SingleEnded, channel: 11 },
    0x24: { type: ADCMuxInputType.SingleEnded, channel: 12 },
    0x25: { type: ADCMuxInputType.SingleEnded, channel: 13 },
    0x26: { type: ADCMuxInputType.SingleEnded, channel: 14 },
    0x27: { type: ADCMuxInputType.SingleEnded, channel: 15 },
    0x28: megaDiff(8, 8, 10),
    0x29: megaDiff(9, 8, 10),
    0x2a: megaDiff(8, 8, 200),
    0x2b: megaDiff(9, 8, 200),
    0x2c: megaDiff(10, 10, 10),
    0x2d: megaDiff(11, 10, 10),
    0x2e: megaDiff(10, 10, 200),
    0x2f: megaDiff(11, 10, 200),
    0x30: megaDiff(8, 9, 1),
    0x31: megaDiff(9, 9, 1),
    0x32: megaDiff(10, 9, 1),
    0x33: megaDiff(11, 9, 1),
    0x34: megaDiff(12, 9, 1),
    0x35: megaDiff(13, 9, 1),
    0x36: megaDiff(14, 9, 1),
    0x37: megaDiff(15, 9, 1),
    0x38: megaDiff(8, 10, 1),
    0x39: megaDiff(9, 10, 1),
    0x3a: megaDiff(10, 10, 1),
    0x3b: megaDiff(11, 10, 1),
    0x3c: megaDiff(12, 10, 1),
    0x3d: megaDiff(13, 10, 1),
    // 0x3e / 0x3f : réservés (fallback avr8js → 0 V)
};

/**
 * ADC Mega : 16 canaux single-ended + différentiel / gain (Table 26-4).
 *
 * avr8js combine ADMUX[4:0] + MUX5 (ADCSRB bit3) → index 0x00–0x3F.
 * IRQ ADC Mega = 0x3A (≠ 0x2A du 328P).
 */
export const megaAdcConfig: ADCConfig = {
    ...adcConfig,
    adcInterrupt: 0x3a,
    numChannels: 16,
    muxInputMask: 0x3f,
    adcReferences: [
        ADCReference.AREF,
        ADCReference.AVCC,
        ADCReference.Internal1V1,
        ADCReference.Internal2V56,
    ],
    muxChannels: megaAdcMuxChannels,
};
