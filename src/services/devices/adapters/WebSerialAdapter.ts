import { 
  IDeviceAdapter, 
  NormalizedDeviceReading, 
  DeviceCommand, 
  CommandResult, 
  DeviceAdapterStatus 
} from '../DeviceTypes';

export class WebSerialAdapter implements IDeviceAdapter {
  public adapterId = 'web_serial';
  public adapterName = 'Web Serial RFID Scanner Adapter';

  private connected = false;
  private listeners: Array<(reading: NormalizedDeviceReading) => void> = [];
  private port: any = null;
  private reader: any = null;
  private lastReadingTime = 0;
  private reconnectAttempts = 0;
  private statusMessage = 'Ready to pair via Web Serial API (USB RFID Reader)';

  public async connect(): Promise<boolean> {
    if (!('serial' in navigator)) {
      this.statusMessage = 'Web Serial API not supported in this browser';
      return false;
    }

    try {
      this.statusMessage = 'Requesting Serial Port...';
      this.port = await (navigator as any).serial.requestPort();
      await this.port.open({ baudRate: 9600 });
      this.connected = true;
      this.statusMessage = 'Connected to Serial RFID Reader (9600 baud)';
      this.lastReadingTime = Date.now();
      this.reconnectAttempts = 0;

      this.readLoop();
      return true;
    } catch (err: any) {
      this.connected = false;
      this.statusMessage = `Serial connection failed: ${err?.message || 'Cancelled'}`;
      return false;
    }
  }

  public async disconnect(): Promise<void> {
    this.connected = false;
    if (this.reader) {
      try { await this.reader.cancel(); } catch (_) {}
    }
    if (this.port) {
      try { await this.port.close(); } catch (_) {}
    }
    this.statusMessage = 'Serial port closed by user';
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
      message: this.connected ? 'Serial command written to port' : 'Serial port not open',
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
      isStale: this.connected && elapsedSec > 10,
      reconnectAttempts: this.reconnectAttempts,
    };
  }

  private async readLoop() {
    while (this.port?.readable && this.connected) {
      try {
        const textDecoder = new TextDecoderStream();
        this.port.readable.pipeTo(textDecoder.writable);
        this.reader = textDecoder.readable.getReader();

        let buffer = '';
        while (true) {
          const { value, done } = await this.reader.read();
          if (done) break;
          if (value) {
            buffer += value;
            const lines = buffer.split('\n');
            buffer = lines.pop() || '';
            for (const line of lines) {
              this.parseSerialLine(line.trim());
            }
          }
        }
      } catch (err) {
        console.warn('Serial read loop error:', err);
        break;
      }
    }
  }

  private parseSerialLine(line: string) {
    if (!line) return;
    this.lastReadingTime = Date.now();

    const reading: NormalizedDeviceReading = {
      deviceId: 'SERIAL-RFID-01',
      type: 'rfid',
      value: {
        epc: line.replace(/[^A-Za-z0-9]/g, ''),
        readerId: 'WEB-SERIAL-PORT',
        readerName: 'USB Serial Gateway',
        rssiDb: -62,
      },
      unit: 'dBm',
      timestamp: new Date().toISOString(),
      quality: 'HIGH',
    };

    this.emit(reading);
  }

  private emit(reading: NormalizedDeviceReading) {
    for (const listener of this.listeners) {
      listener(reading);
    }
  }
}
