/**
 * @license AGPL-3.0-or-later
 * Copyright (c) 2024-2026 Sébastien Canet / A-S-T-U-C-E
 * https://github.com/A-S-T-U-C-E/LibreCircuit
 *
 * @file Esclave I²C MPU6050 minimal (WHO_AM_I + accel/gyro 16 bits).
 */
import type { I2cDevice } from "../types.js";

const REG_ACCEL_XOUT_H = 0x3b;
const REG_GYRO_XOUT_H = 0x43;
const REG_PWR_MGMT_1 = 0x6b;
const REG_WHO_AM_I = 0x75;

/**
 * IMU MPU-6050 @ 0x68 (AD0 bas) — compatible Wire / Adafruit_MPU6050 basique.
 */
export class Mpu6050Device implements I2cDevice {
    readonly address: number;
    /** Accélération brute (±2 g → 16384 LSB/g). */
    accel = { x: 0, y: 0, z: 16384 };
    /** Gyroscope brut (±250 °/s → 131 LSB/(°/s)). */
    gyro = { x: 0, y: 0, z: 0 };
    private readonly regs = new Uint8Array(256);
    private ptr = 0;
    private haveAddr = false;

    constructor(address = 0x68) {
        this.address = address & 0x7f;
        this.regs[REG_WHO_AM_I] = 0x68;
        this.regs[REG_PWR_MGMT_1] = 0x00;
        this.syncSensorRegs();
    }

    onStart(): void {
        this.haveAddr = false;
    }

    writeByte(value: number): boolean {
        const v = value & 0xff;
        if (!this.haveAddr) {
            this.ptr = v;
            this.haveAddr = true;
            return true;
        }
        this.regs[this.ptr] = v;
        this.ptr = (this.ptr + 1) & 0xff;
        return true;
    }

    readByte(): number {
        this.syncSensorRegs();
        const v = this.regs[this.ptr] ?? 0;
        this.ptr = (this.ptr + 1) & 0xff;
        return v;
    }

    /** Met à jour accel/gyro (hôte : molette / UI). */
    setMotion(accel: Partial<{ x: number; y: number; z: number }>, gyro?: Partial<{ x: number; y: number; z: number }>): void {
        if (accel.x !== undefined) this.accel.x = accel.x | 0;
        if (accel.y !== undefined) this.accel.y = accel.y | 0;
        if (accel.z !== undefined) this.accel.z = accel.z | 0;
        if (gyro) {
            if (gyro.x !== undefined) this.gyro.x = gyro.x | 0;
            if (gyro.y !== undefined) this.gyro.y = gyro.y | 0;
            if (gyro.z !== undefined) this.gyro.z = gyro.z | 0;
        }
        this.syncSensorRegs();
    }

    private syncSensorRegs(): void {
        this.writeI16(REG_ACCEL_XOUT_H, this.accel.x);
        this.writeI16(REG_ACCEL_XOUT_H + 2, this.accel.y);
        this.writeI16(REG_ACCEL_XOUT_H + 4, this.accel.z);
        this.writeI16(REG_GYRO_XOUT_H, this.gyro.x);
        this.writeI16(REG_GYRO_XOUT_H + 2, this.gyro.y);
        this.writeI16(REG_GYRO_XOUT_H + 4, this.gyro.z);
        this.regs[REG_WHO_AM_I] = 0x68;
    }

    private writeI16(reg: number, value: number): void {
        const v = value & 0xffff;
        this.regs[reg] = (v >> 8) & 0xff;
        this.regs[reg + 1] = v & 0xff;
    }
}
