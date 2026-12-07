/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file ADC différentiel Mega en complément à 2 (avr8js clamp ≤0 → 0 par défaut).
 *
 * Datasheet ATmega2560 : résultat différentiel signé −512…511, stocké sur 10 bits.
 */
import { ADCMuxInputType, type ADCMuxInput, type AVRADC, type CPU } from "avr8js";

/**
 * Décode un code ADC 10 bits différentiel (complément à 2) → −512…511.
 */
export function decodeDifferentialAdc(code: number): number {
    const c = code & 0x3ff;
    return c >= 512 ? c - 1024 : c;
}

/**
 * Encode une valeur signée −512…511 en code ADC 10 bits (complément à 2).
 */
export function encodeDifferentialAdc(signed: number): number {
    const s = Math.max(-512, Math.min(511, Math.trunc(signed)));
    return s < 0 ? (1024 + s) & 0x3ff : s & 0x3ff;
}

/**
 * Remplace `onADCRead` pour produire un résultat différentiel signé (comportement Mega).
 * Les lectures single-ended / constantes / température restent 0…1023.
 *
 * @returns Fonction pour restaurer le handler précédent.
 */
export function installSignedDifferentialAdc(adc: AVRADC, cpu: CPU): () => void {
    const previous = adc.onADCRead;
    adc.onADCRead = (input: ADCMuxInput) => {
        if (input.type !== ADCMuxInputType.Differential) {
            previous(input);
            return;
        }
        const pos = adc.channelValues[input.positiveChannel] ?? 0;
        const neg = adc.channelValues[input.negativeChannel] ?? 0;
        const voltage = input.gain * (pos - neg);
        const raw = (voltage / adc.referenceVoltage) * 512;
        const encoded = encodeDifferentialAdc(raw);
        cpu.addClockEvent(() => adc.completeADCRead(encoded), adc.sampleCycles);
    };
    return () => {
        adc.onADCRead = previous;
    };
}
