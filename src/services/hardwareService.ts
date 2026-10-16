// Hardware Connectivity Service: Web Bluetooth, Web Serial, and Built-in Safe Simulator

export interface BleTelemetry {
  deviceName: string;
  totalG: number;
  pitch: number;
  roll: number;
  battery: number;
  temperatureC: number;
  timestamp: number;
}

export interface SerialRfidReading {
  epc: string;
  readerName: string;
  rssi: number;
  timestamp: string;
}

export class HardwareService {
  public isSimulatorActive = true;
  public isBleConnected = false;
  public bleDeviceName = 'IoT Tag Sim (AS9100)';
  public isSerialConnected = false;
  public serialPortName = '';

  private bleDevice: any = null;
  private serialPort: any = null;
  private simInterval: any = null;

  public onTelemetry?: (telemetry: BleTelemetry) => void;
  public onRfidScan?: (reading: SerialRfidReading) => void;

  constructor() {
    this.startSimulator();
  }

  public startSimulator() {
    this.isSimulatorActive = true;
    if (this.simInterval) clearInterval(this.simInterval);

    this.simInterval = setInterval(() => {
      if (!this.onTelemetry) return;
      // Generate resting baseline noise (0.98 - 1.02G)
      const noise = (Math.random() - 0.5) * 0.04;
      const pitch = (Math.random() - 0.5) * 2;
      const roll = (Math.random() - 0.5) * 2;
      this.onTelemetry({
        deviceName: this.bleDeviceName,
        totalG: parseFloat((1.0 + noise).toFixed(3)),
        pitch: parseFloat(pitch.toFixed(1)),
        roll: parseFloat(roll.toFixed(1)),
        battery: 98,
        temperatureC: 21.4,
        timestamp: Date.now(),
      });
    }, 150);
  }

  public stopSimulator() {
    this.isSimulatorActive = false;
    if (this.simInterval) {
      clearInterval(this.simInterval);
      this.simInterval = null;
    }
  }

  public injectSimulatorEvent(type: 'JOLT' | 'ROTATION' | 'ROUGH_HANDLING' | 'REST') {
    if (!this.onTelemetry) return;
    const now = Date.now();

    if (type === 'JOLT') {
      // Impact pulse
      this.onTelemetry({
        deviceName: this.bleDeviceName,
        totalG: 2.85,
        pitch: 14.5,
        roll: -18.2,
        battery: 98,
        temperatureC: 21.6,
        timestamp: now,
      });
    } else if (type === 'ROTATION') {
      // 45 deg tilt, low acceleration
      this.onTelemetry({
        deviceName: this.bleDeviceName,
        totalG: 1.05,
        pitch: 42.0,
        roll: 15.0,
        battery: 98,
        temperatureC: 21.4,
        timestamp: now,
      });
    } else if (type === 'ROUGH_HANDLING') {
      // High vibration
      this.onTelemetry({
        deviceName: this.bleDeviceName,
        totalG: 1.75,
        pitch: 24.0,
        roll: -28.0,
        battery: 97,
        temperatureC: 21.8,
        timestamp: now,
      });
    } else {
      this.onTelemetry({
        deviceName: this.bleDeviceName,
        totalG: 1.0,
        pitch: 0.0,
        roll: 0.0,
        battery: 98,
        temperatureC: 21.4,
        timestamp: now,
      });
    }
  }

  public async connectRealBluetooth(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('bluetooth' in navigator)) {
      throw new Error('Web Bluetooth is not supported in this browser. Please use Chrome or Edge.');
    }

    try {
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['battery_service', 0x180f],
      });

      this.bleDevice = device;
      this.bleDeviceName = device.name || 'Physical BLE Accelerometer';
      this.isBleConnected = true;
      this.isSimulatorActive = false;
      this.stopSimulator();
      return true;
    } catch (err: any) {
      console.warn('Bluetooth pairing cancelled or failed:', err);
      return false;
    }
  }

  public disconnectRealBluetooth() {
    if (this.bleDevice && this.bleDevice.gatt && this.bleDevice.gatt.connected) {
      this.bleDevice.gatt.disconnect();
    }
    this.isBleConnected = false;
    this.bleDeviceName = 'IoT Tag Sim (AS9100)';
    this.startSimulator();
  }

  public async connectRealSerial(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('serial' in navigator)) {
      throw new Error('Web Serial is not supported in this browser. Please use Chrome or Edge.');
    }

    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate: 115200 });
      this.serialPort = port;
      this.isSerialConnected = true;
      this.serialPortName = 'USB UHF RFID Reader (COM)';
      return true;
    } catch (err: any) {
      console.warn('Serial connection cancelled or failed:', err);
      return false;
    }
  }

  public disconnectRealSerial() {
    if (this.serialPort) {
      try {
        this.serialPort.close();
      } catch (e) {
        // ignore
      }
    }
    this.isSerialConnected = false;
    this.serialPortName = '';
  }
}

export const hardwareService = new HardwareService();
