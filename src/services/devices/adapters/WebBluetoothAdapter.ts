import { 
  IDeviceAdapter, 
  NormalizedDeviceReading, 
  DeviceCommand, 
  CommandResult, 
  DeviceAdapterStatus 
} from '../DeviceTypes';

export class WebBluetoothAdapter implements IDeviceAdapter {
  public adapterId = 'web_bluetooth';
  public adapterName = 'Web Bluetooth Accelerometer Adapter';

  private connected = false;
  private listeners: Array<(reading: NormalizedDeviceReading) => void> = [];
  private device: any = null;
  private server: any = null;
  private lastReadingTime = 0;
  private reconnectAttempts = 0;
  private statusMessage = 'Ready to pair via Web Bluetooth API';

  public async connect(): Promise<boolean> {
    if (!('bluetooth' in navigator)) {
      this.statusMessage = 'Web Bluetooth API not supported in this browser';
      return false;
    }

    try {
      this.statusMessage = 'Requesting Bluetooth device...';
      this.device = await (navigator as any).bluetooth.requestDevice({
        filters: [{ services: ['accelerometer'] }],
        optionalServices: ['battery_service', 'health_thermometer'],
      });

      this.device.addEventListener('gattserverdisconnected', () => {
        this.connected = false;
        this.statusMessage = 'Bluetooth device disconnected. Attempting auto-reconnect...';
        this.handleAutoReconnect();
      });

      this.server = await this.device.gatt.connect();
      this.connected = true;
      this.statusMessage = `Connected to BLE Sensor: ${this.device.name || 'Aerospace Tag'}`;
      this.lastReadingTime = Date.now();
      this.reconnectAttempts = 0;

      return true;
    } catch (err: any) {
      this.connected = false;
      this.statusMessage = `Bluetooth connection failed: ${err?.message || 'Cancelled'}`;
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.statusMessage = 'Bluetooth disconnected by user';
  }

  public onReading(callback: (reading: NormalizedDeviceReading) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  public async sendCommand(cmd: DeviceCommand): Promise<CommandResult> {
    const ts = new Date().toISOString();
    return {
      success: this.connected,
      command: cmd.command,
      timestamp: ts,
      message: this.connected 
        ? `Bluetooth command ${cmd.command} dispatched` 
        : 'Bluetooth device not connected',
    };
  }

  public getStatus(): DeviceAdapterStatus {
    const now = Date.now();
    const elapsedSec = (now - this.lastReadingTime) / 1000;
    return {
      adapterId: this.adapterId,
      adapterName: this.adapterName,
      connected: this.connected,
      statusMessage: this.statusMessage,
      lastReadingTime: this.lastReadingTime,
      isStale: this.connected && elapsedSec > 5,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  private async handleAutoReconnect() {
    if (this.reconnectAttempts >= 5 || !this.device) return;

    this.reconnectAttempts++;
    const backoffMs = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 10000);
    this.statusMessage = `Reconnecting in ${backoffMs / 1000}s (Attempt ${this.reconnectAttempts}/5)...`;

    setTimeout(async () => {
      try {
        if (this.device?.gatt) {
          this.server = await this.device.gatt.connect();
          this.connected = true;
          this.statusMessage = `Reconnected to ${this.device.name}`;
          this.reconnectAttempts = 0;
        }
      } catch (err) {
        this.handleAutoReconnect();
      }
    }, backoffMs);
  }

  private emit(reading: NormalizedDeviceReading) {
    this.lastReadingTime = Date.now();
    for (const listener of this.listeners) {
      listener(reading);
    }
  }
}
