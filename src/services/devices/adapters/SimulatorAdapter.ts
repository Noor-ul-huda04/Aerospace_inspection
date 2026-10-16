import { 
  IDeviceAdapter, 
  NormalizedDeviceReading, 
  DeviceCommand, 
  CommandResult, 
  DeviceAdapterStatus 
} from '../DeviceTypes';

export class SimulatorAdapter implements IDeviceAdapter {
  public adapterId = 'simulator';
  public adapterName = 'Built-in Hardware Simulator (Default)';

  private connected = false;
  private listeners: Array<(reading: NormalizedDeviceReading) => void> = [];
  private timer: any = null;
  private rfidTimer: any = null;
  private lastReadingTimestamp = 0;
  private reconnectAttempts = 0;

  private conveyorSpeed = 45;
  private trayState: 'OPEN' | 'CLOSED' = 'CLOSED';
  private gateState: 'OPEN' | 'CLOSED' = 'OPEN';

  public async connect(): Promise<boolean> {
    this.connected = true;
    this.lastReadingTimestamp = Date.now();
    this.startStreaming();
    return true;
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
    this.stopStreaming();
    // Default safe actuator states on disconnect
    this.trayState = 'CLOSED';
    this.gateState = 'CLOSED';
  }

  public onReading(callback: (reading: NormalizedDeviceReading) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  public async sendCommand(cmd: DeviceCommand): Promise<CommandResult> {
    const ts = new Date().toISOString();

    if (cmd.command === 'EMERGENCY_STOP') {
      this.conveyorSpeed = 0;
      this.trayState = 'CLOSED';
      this.gateState = 'CLOSED';
      return {
        success: true,
        command: cmd.command,
        timestamp: ts,
        message: 'EMERGENCY STOP executed. Conveyor stopped and actuators locked to safe state.',
        actuatorState: 'SAFE_STOP',
      };
    }

    if (cmd.command === 'SET_CONVEYOR_SPEED') {
      this.conveyorSpeed = cmd.params?.speed ?? 0;
      return {
        success: true,
        command: cmd.command,
        timestamp: ts,
        message: `Conveyor speed set to ${this.conveyorSpeed}%.`,
        actuatorState: `SPEED_${this.conveyorSpeed}`,
      };
    }

    if (cmd.command === 'OPEN_TRAY' || cmd.command === 'CLOSE_TRAY') {
      this.trayState = cmd.command === 'OPEN_TRAY' ? 'OPEN' : 'CLOSED';
      return {
        success: true,
        command: cmd.command,
        timestamp: ts,
        message: `Inspector Tray Servo set to ${this.trayState}.`,
        actuatorState: this.trayState,
      };
    }

    if (cmd.command === 'OPEN_GATE' || cmd.command === 'CLOSE_GATE') {
      this.gateState = cmd.command === 'OPEN_GATE' ? 'OPEN' : 'CLOSED';
      return {
        success: true,
        command: cmd.command,
        timestamp: ts,
        message: `Main Diverter Gate set to ${this.gateState}.`,
        actuatorState: this.gateState,
      };
    }

    return {
      success: true,
      command: cmd.command,
      timestamp: ts,
      message: 'Command processed by Simulator Adapter.',
    };
  }

  public getStatus(): DeviceAdapterStatus {
    const now = Date.now();
    const elapsedSec = (now - this.lastReadingTimestamp) / 1000;
    return {
      adapterId: this.adapterId,
      adapterName: this.adapterName,
      connected: this.connected,
      statusMessage: this.connected 
        ? `Streaming 50Hz Simulated Telemetry (Speed: ${this.conveyorSpeed}%)` 
        : 'Disconnected',
      lastReadingTime: this.lastReadingTimestamp,
      isStale: elapsedSec > 3,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  private startStreaming() {
    this.stopStreaming();

    // 50Hz (20ms interval) accelerometer simulation
    this.timer = setInterval(() => {
      if (!this.connected) return;

      this.lastReadingTimestamp = Date.now();
      const noise = (Math.random() - 0.5) * 0.04;
      const pitch = (Math.random() - 0.5) * 1.5;
      const roll = (Math.random() - 0.5) * 1.5;
      const totalG = parseFloat((1.0 + noise).toFixed(3));

      const reading: NormalizedDeviceReading = {
        deviceId: 'SIM-ACCEL-01',
        type: 'accel',
        value: {
          x: parseFloat((noise * 0.5).toFixed(3)),
          y: parseFloat((noise * 0.5).toFixed(3)),
          z: parseFloat((1.0 + noise).toFixed(3)),
          totalG,
          pitchDeg: parseFloat(pitch.toFixed(1)),
          rollDeg: parseFloat(roll.toFixed(1)),
          temperatureC: 22.1,
        },
        unit: 'G',
        timestamp: new Date().toISOString(),
        quality: 'HIGH',
      };

      this.emit(reading);
    }, 150);

    // Periodic RFID scan simulator (every 10 seconds)
    this.rfidTimer = setInterval(() => {
      if (!this.connected) return;

      const mockEpcs = ['E2806894000050123456789A', 'E2806894000050123456789B', 'E2806894000050123456789C'];
      const epc = mockEpcs[Math.floor(Math.random() * mockEpcs.length)];

      const reading: NormalizedDeviceReading = {
        deviceId: 'SIM-RFID-READER-01',
        type: 'rfid',
        value: {
          epc,
          readerId: 'GATE-01',
          readerName: 'Receiving Portal Gate',
          rssiDb: -58,
        },
        unit: 'dBm',
        timestamp: new Date().toISOString(),
        quality: 'HIGH',
      };

      this.emit(reading);
    }, 10000);
  }

  private stopStreaming() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    if (this.rfidTimer) {
      clearInterval(this.rfidTimer);
      this.rfidTimer = null;
    }
  }

  private emit(reading: NormalizedDeviceReading) {
    for (const listener of this.listeners) {
      listener(reading);
    }
  }
}
