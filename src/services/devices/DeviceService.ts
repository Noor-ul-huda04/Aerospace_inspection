import { 
  IDeviceAdapter, 
  NormalizedDeviceReading, 
  DeviceCommand, 
  CommandResult, 
  DeviceAdapterStatus 
} from './DeviceTypes';
import { SimulatorAdapter } from './adapters/SimulatorAdapter';
import { WebBluetoothAdapter } from './adapters/WebBluetoothAdapter';
import { WebSerialAdapter } from './adapters/WebSerialAdapter';
import { GatewayAdapter } from './adapters/GatewayAdapter';

export class DeviceService {
  private static instance: DeviceService | null = null;

  private currentAdapter: IDeviceAdapter;
  private adapters: Map<string, IDeviceAdapter> = new Map();
  private readingListeners: Array<(reading: NormalizedDeviceReading) => void> = [];
  private statusListeners: Array<(status: DeviceAdapterStatus) => void> = [];

  private staleCheckTimer: any = null;
  private commandAuditLogger?: (action: string, target: string, details: string) => void;

  private constructor() {
    const sim = new SimulatorAdapter();
    const ble = new WebBluetoothAdapter();
    const serial = new WebSerialAdapter();
    const gateway = new GatewayAdapter('ws://localhost:8080');

    this.adapters.set(sim.adapterId, sim);
    this.adapters.set(ble.adapterId, ble);
    this.adapters.set(serial.adapterId, serial);
    this.adapters.set(gateway.adapterId, gateway);

    this.currentAdapter = sim;
    this.initCurrentAdapter();

    this.startStaleDataCheck();
  }

  public static getInstance(): DeviceService {
    if (!DeviceService.instance) {
      DeviceService.instance = new DeviceService();
    }
    return DeviceService.instance;
  }

  public setAuditLogger(logger: (action: string, target: string, details: string) => void) {
    this.commandAuditLogger = logger;
  }

  public getAvailableAdapters(): Array<{ id: string; name: string }> {
    return Array.from(this.adapters.values()).map(a => ({
      id: a.adapterId,
      name: a.adapterName,
    }));
  }

  public getActiveAdapterId(): string {
    return this.currentAdapter.adapterId;
  }

  public async switchAdapter(adapterId: string, gatewayUrl?: string): Promise<boolean> {
    const target = this.adapters.get(adapterId);
    if (!target) return false;

    if (this.currentAdapter) {
      await this.currentAdapter.disconnect();
    }

    if (adapterId === 'edge_gateway' && gatewayUrl && target instanceof GatewayAdapter) {
      target.setGatewayUrl(gatewayUrl);
    }

    this.currentAdapter = target;
    const connected = await this.currentAdapter.connect();
    this.initCurrentAdapter();
    this.notifyStatusChange();

    if (this.commandAuditLogger) {
      this.commandAuditLogger(
        'HARDWARE_ADAPTER_SWITCHED',
        adapterId,
        `Switched active hardware device adapter to: ${this.currentAdapter.adapterName}. Connected: ${connected}`
      );
    }

    return connected;
  }

  public async connect(): Promise<boolean> {
    const ok = await this.currentAdapter.connect();
    this.notifyStatusChange();
    return ok;
  }

  public async disconnect(): Promise<void> {
    await this.currentAdapter.disconnect();
    this.notifyStatusChange();
  }

  public onReading(callback: (reading: NormalizedDeviceReading) => void): () => void {
    this.readingListeners.push(callback);
    return () => {
      this.readingListeners = this.readingListeners.filter(l => l !== callback);
    };
  }

  public onStatusChange(callback: (status: DeviceAdapterStatus) => void): () => void {
    this.statusListeners.push(callback);
    callback(this.getStatus());
    return () => {
      this.statusListeners = this.statusListeners.filter(l => l !== callback);
    };
  }

  public async sendCommand(cmd: DeviceCommand, userRole?: string): Promise<CommandResult> {
    // Actuator Safety Rule: OPEN/RELEASE commands require explicit confirmation or Quality Reviewer/Admin role
    if (cmd.requiresConfirmation && !cmd.confirmedBy) {
      return {
        success: false,
        command: cmd.command,
        timestamp: new Date().toISOString(),
        message: 'Safety Override Blocked: Actuator release command requires explicit human confirmation.',
      };
    }

    const result = await this.currentAdapter.sendCommand(cmd);

    if (this.commandAuditLogger) {
      this.commandAuditLogger(
        `ACTUATOR_COMMAND_${cmd.command}`,
        cmd.targetId || 'MAIN_CONVEYOR_PLC',
        `Dispatched command ${cmd.command}. ConfirmedBy: ${cmd.confirmedBy || userRole || 'Operator'}. Result: ${result.message}`
      );
    }

    this.notifyStatusChange();
    return result;
  }

  public getStatus(): DeviceAdapterStatus {
    return this.currentAdapter.getStatus();
  }

  private initCurrentAdapter() {
    this.currentAdapter.onReading((rawReading) => {
      const validated = this.validateAndNormalizeReading(rawReading);
      if (validated) {
        for (const listener of this.readingListeners) {
          listener(validated);
        }
      }
    });
  }

  private validateAndNormalizeReading(raw: NormalizedDeviceReading): NormalizedDeviceReading | null {
    if (!raw || !raw.deviceId || !raw.timestamp) {
      return null;
    }

    // Timestamp validation: drop readings with timestamps > 1 minute in the future
    const readingTime = new Date(raw.timestamp).getTime();
    const now = Date.now();
    if (isNaN(readingTime) || readingTime > now + 60000) {
      return null;
    }

    let quality = raw.quality || 'HIGH';

    // Range Validation for Accel (Shock G-Force range check: 0.0G - 20.0G)
    if (raw.type === 'accel' && typeof raw.value === 'object') {
      const g = raw.value.totalG ?? raw.value.z ?? 1.0;
      if (g < 0 || g > 20.0) {
        quality = 'INVALID';
      } else if (g > 2.5) {
        quality = 'HIGH'; // Critical shock event
      }
    }

    return {
      ...raw,
      quality,
    };
  }

  private startStaleDataCheck() {
    if (this.staleCheckTimer) clearInterval(this.staleCheckTimer);

    this.staleCheckTimer = setInterval(() => {
      const status = this.getStatus();
      this.notifyStatusChange();
    }, 2000);
  }

  private notifyStatusChange() {
    const status = this.getStatus();
    for (const listener of this.statusListeners) {
      listener(status);
    }
  }
}

export const deviceService = DeviceService.getInstance();
