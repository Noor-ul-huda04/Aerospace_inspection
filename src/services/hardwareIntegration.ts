// Real-time Hardware Integration Service for Web Bluetooth, Web Serial, and Edge Gateway WebSockets

export interface RealBleReading {
  deviceName: string;
  deviceId: string;
  temperatureC?: number;
  batteryLevel?: number;
  rssi?: number;
  accelerometer?: { x: number; y: number; z: number; totalG: number };
  rawPayloadHex?: string;
  timestamp: string;
}

export interface RealSerialReading {
  portName: string;
  rawString: string;
  parsedEpc?: string;
  parsedTid?: string;
  sensorValue?: number;
  timestamp: string;
}

export interface RealGatewayMessage {
  type: 'telemetry' | 'aoa_position' | 'rfid_scan' | 'edge_status' | 'actuator_feedback';
  deviceId?: string;
  epc?: string;
  data: any;
  timestamp: string;
}

class HardwareIntegrationService {
  private bluetoothDevice: any = null;
  private bluetoothGattServer: any = null;
  private serialPort: any = null;
  private serialReader: any = null;
  private serialWriter: any = null;
  private edgeWebSocket: WebSocket | null = null;
  
  // Callbacks
  private onBleDataCallback: ((reading: RealBleReading) => void) | null = null;
  private onSerialDataCallback: ((reading: RealSerialReading) => void) | null = null;
  private onGatewayDataCallback: ((message: RealGatewayMessage) => void) | null = null;
  private onStatusChangeCallback: (() => void) | null = null;

  // Status flags
  public isBluetoothConnected = false;
  public bluetoothDeviceName: string = '';
  public isSerialConnected = false;
  public serialPortInfo: string = '';
  public isGatewayConnected = false;
  public gatewayUrl: string = 'ws://127.0.0.1:8080';

  public isWebBluetoothSupported(): boolean {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  public isWebSerialSupported(): boolean {
    return typeof navigator !== 'undefined' && 'serial' in navigator;
  }

  public setCallbacks(
    onBle: (reading: RealBleReading) => void,
    onSerial: (reading: RealSerialReading) => void,
    onGateway: (msg: RealGatewayMessage) => void,
    onStatusChange: () => void
  ) {
    this.onBleDataCallback = onBle;
    this.onSerialDataCallback = onSerial;
    this.onGatewayDataCallback = onGateway;
    this.onStatusChangeCallback = onStatusChange;
  }

  // --- WEB BLUETOOTH INTEGRATION ---
  public async connectWebBluetooth(): Promise<boolean> {
    if (!this.isWebBluetoothSupported()) {
      throw new Error('Web Bluetooth is not supported in this browser environment. Use Chrome or Edge with Bluetooth enabled.');
    }

    try {
      // Request device with common sensor & beacon GATT services
      const device = await (navigator as any).bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: [
          'battery_service',
          'environmental_sensing',
          'generic_access',
          0x180F, // Battery
          0x181A, // Environmental Sensing
          0x180D, // Heart Rate / Periodic
          '6e400001-b5a3-f393-e0a9-e50e24dcca9e' // Nordic UART Service
        ]
      });

      this.bluetoothDevice = device;
      this.bluetoothDeviceName = device.name || `BLE-${device.id.slice(0, 6).toUpperCase()}`;

      device.addEventListener('gattserverdisconnected', () => {
        this.isBluetoothConnected = false;
        this.bluetoothGattServer = null;
        if (this.onStatusChangeCallback) this.onStatusChangeCallback();
      });

      const server = await device.gatt.connect();
      this.bluetoothGattServer = server;
      this.isBluetoothConnected = true;

      // Subscribe to Battery Service if available
      try {
        const batteryService = await server.getPrimaryService('battery_service');
        const batteryChar = await batteryService.getCharacteristic('battery_level');
        const val = await batteryChar.readValue();
        const batteryLevel = val.getUint8(0);

        if (this.onBleDataCallback) {
          this.onBleDataCallback({
            deviceName: this.bluetoothDeviceName,
            deviceId: device.id,
            batteryLevel,
            timestamp: new Date().toLocaleTimeString('en-US', { hour12: false })
          });
        }

        batteryChar.addEventListener('characteristicvaluechanged', (e: any) => {
          const newLevel = e.target.value.getUint8(0);
          if (this.onBleDataCallback) {
            this.onBleDataCallback({
              deviceName: this.bluetoothDeviceName,
              deviceId: device.id,
              batteryLevel: newLevel,
              timestamp: new Date().toLocaleTimeString('en-US', { hour12: false })
            });
          }
        });
        await batteryChar.startNotifications();
      } catch (err) {
        // Service might not exist on this specific device
      }

      // Subscribe to Environmental Sensing (Temperature) if available
      try {
        const envService = await server.getPrimaryService(0x181A);
        const tempChar = await envService.getCharacteristic(0x2A6E);
        const tempVal = await tempChar.readValue();
        const rawTemp = tempVal.getInt16(0, true);
        const tempC = parseFloat((rawTemp / 100).toFixed(2));

        if (this.onBleDataCallback) {
          this.onBleDataCallback({
            deviceName: this.bluetoothDeviceName,
            deviceId: device.id,
            temperatureC: tempC,
            timestamp: new Date().toLocaleTimeString('en-US', { hour12: false })
          });
        }

        tempChar.addEventListener('characteristicvaluechanged', (e: any) => {
          const raw = e.target.value.getInt16(0, true);
          const t = parseFloat((raw / 100).toFixed(2));
          if (this.onBleDataCallback) {
            this.onBleDataCallback({
              deviceName: this.bluetoothDeviceName,
              deviceId: device.id,
              temperatureC: t,
              timestamp: new Date().toLocaleTimeString('en-US', { hour12: false })
            });
          }
        });
        await tempChar.startNotifications();
      } catch (err) {
        // Optional service
      }

      if (this.onStatusChangeCallback) this.onStatusChangeCallback();
      return true;
    } catch (error: any) {
      this.isBluetoothConnected = false;
      if (this.onStatusChangeCallback) this.onStatusChangeCallback();
      throw error;
    }
  }

  public disconnectWebBluetooth() {
    if (this.bluetoothDevice && this.bluetoothDevice.gatt.connected) {
      this.bluetoothDevice.gatt.disconnect();
    }
    this.isBluetoothConnected = false;
    this.bluetoothGattServer = null;
    if (this.onStatusChangeCallback) this.onStatusChangeCallback();
  }

  // --- WEB SERIAL INTEGRATION (RFID Readers, Microcontrollers, Relays) ---
  public async connectWebSerial(baudRate: number = 115200): Promise<boolean> {
    if (!this.isWebSerialSupported()) {
      throw new Error('Web Serial is not supported in this browser. Use Chrome, Edge, or Opera.');
    }

    try {
      const port = await (navigator as any).serial.requestPort();
      await port.open({ baudRate });

      this.serialPort = port;
      this.isSerialConnected = true;
      const info = port.getInfo();
      this.serialPortInfo = info.usbVendorId ? `USB VID: 0x${info.usbVendorId.toString(16).toUpperCase()}` : 'Serial Port';

      this.startSerialReadLoop();

      if (this.onStatusChangeCallback) this.onStatusChangeCallback();
      return true;
    } catch (err: any) {
      this.isSerialConnected = false;
      if (this.onStatusChangeCallback) this.onStatusChangeCallback();
      throw err;
    }
  }

  private async startSerialReadLoop() {
    const textDecoder = new TextDecoderStream();
    const readableStreamClosed = this.serialPort.readable.pipeTo(textDecoder.writable);
    const reader = textDecoder.readable.getReader();
    this.serialReader = reader;

    let buffer = '';
    try {
      while (this.isSerialConnected) {
        const { value, done } = await reader.read();
        if (done) break;
        if (value) {
          buffer += value;
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed) continue;

            // Check for RFID EPC Hex string patterns (e.g. EPC: E2801190...)
            let parsedEpc: string | undefined;
            if (trimmed.toUpperCase().includes('EPC:')) {
              parsedEpc = trimmed.split(/EPC:/i)[1]?.trim().split(' ')[0];
            } else if (/^[0-9A-Fa-f]{24}$/.test(trimmed)) {
              parsedEpc = trimmed.toUpperCase();
            }

            if (this.onSerialDataCallback) {
              this.onSerialDataCallback({
                portName: this.serialPortInfo,
                rawString: trimmed,
                parsedEpc,
                timestamp: new Date().toLocaleTimeString('en-US', { hour12: false })
              });
            }
          }
        }
      }
    } catch (err) {
      console.warn('Serial read loop ended:', err);
    } finally {
      reader.releaseLock();
    }
  }

  public async sendSerialCommand(commandStr: string): Promise<void> {
    if (!this.serialPort || !this.isSerialConnected) {
      throw new Error('Serial port is not connected.');
    }
    const textEncoder = new TextEncoderStream();
    const writableStreamClosed = textEncoder.readable.pipeTo(this.serialPort.writable);
    const writer = textEncoder.writable.getWriter();
    await writer.write(commandStr + '\n');
    writer.releaseLock();
  }

  public async disconnectWebSerial() {
    this.isSerialConnected = false;
    if (this.serialReader) {
      try {
        await this.serialReader.cancel();
      } catch (e) {}
    }
    if (this.serialPort) {
      try {
        await this.serialPort.close();
      } catch (e) {}
    }
    this.serialPort = null;
    if (this.onStatusChangeCallback) this.onStatusChangeCallback();
  }

  // --- EDGE GATEWAY WEBSOCKET / MQTT BROKER ---
  public connectEdgeGateway(url: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.gatewayUrl = url;
      if (this.edgeWebSocket) {
        this.edgeWebSocket.close();
      }

      try {
        const ws = new WebSocket(url);
        this.edgeWebSocket = ws;

        ws.onopen = () => {
          this.isGatewayConnected = true;
          if (this.onStatusChangeCallback) this.onStatusChangeCallback();
          resolve(true);
        };

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (this.onGatewayDataCallback) {
              this.onGatewayDataCallback(data);
            }
          } catch (e) {
            console.warn('Non-JSON message received from Gateway:', event.data);
          }
        };

        ws.onerror = (err) => {
          this.isGatewayConnected = false;
          if (this.onStatusChangeCallback) this.onStatusChangeCallback();
          reject(new Error(`Failed to connect to Edge Gateway at ${url}`));
        };

        ws.onclose = () => {
          this.isGatewayConnected = false;
          if (this.onStatusChangeCallback) this.onStatusChangeCallback();
        };
      } catch (err) {
        this.isGatewayConnected = false;
        reject(err);
      }
    });
  }

  public disconnectEdgeGateway() {
    if (this.edgeWebSocket) {
      this.edgeWebSocket.close();
      this.edgeWebSocket = null;
    }
    this.isGatewayConnected = false;
    if (this.onStatusChangeCallback) this.onStatusChangeCallback();
  }

  public sendGatewayCommand(commandPayload: any): boolean {
    if (!this.edgeWebSocket || this.edgeWebSocket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.edgeWebSocket.send(JSON.stringify(commandPayload));
    return true;
  }
}

export const hardwareManager = new HardwareIntegrationService();
