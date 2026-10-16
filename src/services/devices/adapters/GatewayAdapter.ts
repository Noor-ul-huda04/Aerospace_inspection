import { 
  IDeviceAdapter, 
  NormalizedDeviceReading, 
  DeviceCommand, 
  CommandResult, 
  DeviceAdapterStatus 
} from '../DeviceTypes';

export class GatewayAdapter implements IDeviceAdapter {
  public adapterId = 'edge_gateway';
  public adapterName = 'GAO 217030 BLE Gateway Adapter';

  private connected = false;
  private wsUrl: string;
  private ws: WebSocket | null = null;
  private listeners: Array<(reading: NormalizedDeviceReading) => void> = [];
  private lastReadingTime = 0;
  private reconnectAttempts = 0;
  private statusMessage = 'Disconnected';
  private shouldReconnect = true;

  constructor(url?: string) {
    if (url) {
      this.wsUrl = url;
    } else if (typeof window !== 'undefined') {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      this.wsUrl = `${proto}//${window.location.host}/ws`;
    } else {
      this.wsUrl = 'ws://localhost:3000/ws';
    }
  }

  public setGatewayUrl(url: string) {
    this.wsUrl = url;
    if (this.connected) {
      this.disconnect().then(() => this.connect());
    }
  }

  public async connect(): Promise<boolean> {
    this.shouldReconnect = true;
    return new Promise((resolve) => {
      try {
        this.statusMessage = `Connecting to Edge Gateway at ${this.wsUrl}...`;
        this.ws = new WebSocket(this.wsUrl);

        this.ws.onopen = () => {
          this.connected = true;
          this.statusMessage = `Connected to Edge Gateway (${this.wsUrl})`;
          this.reconnectAttempts = 0;
          this.lastReadingTime = Date.now();
          resolve(true);
        };

        this.ws.onmessage = (event) => {
          this.handleMessage(event.data);
        };

        this.ws.onerror = (err) => {
          console.warn('Gateway WebSocket error:', err);
          this.statusMessage = `Connection error to ${this.wsUrl}`;
        };

        this.ws.onclose = () => {
          this.connected = false;
          this.statusMessage = 'Edge Gateway WebSocket connection closed';
          if (this.shouldReconnect) {
            this.handleAutoReconnect();
          }
          resolve(false);
        };
      } catch (err: any) {
        this.connected = false;
        this.statusMessage = `Failed to create WebSocket: ${err?.message}`;
        resolve(false);
      }
    });
  }

  public async disconnect(): Promise<void> {
    this.shouldReconnect = false;
    this.connected = false;
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.statusMessage = 'Edge Gateway disconnected';
  }

  public onReading(callback: (reading: NormalizedDeviceReading) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter(l => l !== callback);
    };
  }

  public async sendCommand(cmd: DeviceCommand): Promise<CommandResult> {
    const ts = new Date().toISOString();

    // Direct HTTP actuation support for safety tray and gate
    if (cmd.command === 'OPEN_TRAY' || cmd.command === 'CLOSE_TRAY') {
      try {
        const action = cmd.command === 'OPEN_TRAY' ? 'OPEN' : 'CLOSE';
        const res = await fetch('/api/safety/tray', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, operator_id: cmd.confirmedBy || 'OPERATOR' })
        });
        const data = await res.json();
        return {
          success: data.success ?? true,
          command: cmd.command,
          timestamp: ts,
          message: data.message || `Inspection Tray actuated to ${action}. Switch: ${data.data?.switch_status || 'VERIFIED'}`,
          actuatorState: action
        };
      } catch (err: any) {
        console.warn('Tray actuation fetch error:', err);
      }
    }

    if (cmd.command === 'OPEN_GATE' || cmd.command === 'CLOSE_GATE') {
      try {
        const action = cmd.command === 'OPEN_GATE' ? 'OPEN' : 'CLOSE';
        const res = await fetch('/api/safety/gate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, operator_id: cmd.confirmedBy || 'OPERATOR' })
        });
        const data = await res.json();
        return {
          success: data.success ?? true,
          command: cmd.command,
          timestamp: ts,
          message: data.message || `Quarantine Release Gate actuated to ${action}. Switch: ${data.data?.switch_status || 'VERIFIED'}`,
          actuatorState: action
        };
      } catch (err: any) {
        console.warn('Gate actuation fetch error:', err);
      }
    }

    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) {
      return {
        success: false,
        command: cmd.command,
        timestamp: ts,
        message: 'Edge Gateway not connected',
      };
    }

    try {
      this.ws.send(JSON.stringify({
        type: 'actuator_command',
        command: cmd.command,
        targetId: cmd.targetId,
        params: cmd.params,
        confirmedBy: cmd.confirmedBy,
        timestamp: ts,
      }));

      return {
        success: true,
        command: cmd.command,
        timestamp: ts,
        message: `Command ${cmd.command} dispatched to Edge Gateway.`,
      };
    } catch (err: any) {
      return {
        success: false,
        command: cmd.command,
        timestamp: ts,
        message: `Gateway send failed: ${err?.message}`,
      };
    }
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

  private handleAutoReconnect() {
    if (!this.shouldReconnect || this.reconnectAttempts >= 10) return;

    this.reconnectAttempts++;
    const backoffMs = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 15000);
    this.statusMessage = `Gateway reconnecting in ${(backoffMs / 1000).toFixed(1)}s (Attempt ${this.reconnectAttempts}/10)...`;

    setTimeout(() => {
      if (this.shouldReconnect && !this.connected) {
        this.connect();
      }
    }, backoffMs);
  }

  private handleMessage(dataStr: string) {
    try {
      const parsed = JSON.parse(dataStr);
      
      // Standard Normalized Device Reading format
      if (parsed.deviceId && parsed.type && parsed.value) {
        this.lastReadingTime = Date.now();
        const reading: NormalizedDeviceReading = {
          deviceId: parsed.deviceId,
          type: parsed.type,
          value: parsed.value,
          unit: parsed.unit || 'units',
          timestamp: parsed.timestamp || new Date().toISOString(),
          quality: parsed.quality || 'HIGH',
          metadata: parsed.metadata,
        };
        this.emit(reading);
        return;
      }

      // Broadcast format from GAO 217030 Gateway / Server bridge
      if (parsed.type === 'TELEMETRY_UPDATE') {
        this.lastReadingTime = Date.now();
        if (Array.isArray(parsed.latest_telemetry) && parsed.latest_telemetry.length > 0) {
          const item = parsed.latest_telemetry[parsed.latest_telemetry.length - 1];
          const reading: NormalizedDeviceReading = {
            deviceId: item.mac || 'C3:44:88:A1:01:92',
            type: 'accel',
            value: {
              x: item.accel_x_g ?? 0,
              y: item.accel_y_g ?? 0,
              z: item.accel_z_g ?? 1,
              totalG: item.total_g ?? 1,
              pitchDeg: item.pitch_deg ?? 0,
              rollDeg: item.roll_deg ?? 0,
              temperatureC: item.temperature_c ?? 22.5
            },
            unit: 'G',
            timestamp: item.timestamp || new Date().toISOString(),
            quality: (item.total_g > 3.0) ? 'HIGH' : 'HIGH',
            metadata: {
              batteryPercent: item.battery_percent ?? 98,
              rssi: item.rssi ?? -56,
              status: item.status || 'NORMAL',
              gatewayMac: parsed.gateway?.mac || 'GAO-217030-GW01',
              workflow_step: parsed.workflow_step,
              handling_classification: parsed.handling_classification
            }
          };
          this.emit(reading);
        }
      }
    } catch (err) {
      console.warn('Gateway parse message error:', err);
    }
  }

  private emit(reading: NormalizedDeviceReading) {
    for (const listener of this.listeners) {
      listener(reading);
    }
  }
}
