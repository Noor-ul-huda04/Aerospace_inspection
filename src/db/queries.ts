import { db, withDbRetry } from './index.ts';
import {
  users,
  components,
  gateways,
  beacons,
  telemetryReadings,
  handlingEvents,
  aiInspectionResults,
  inspectionReviews,
  auditLogs,
  hardwareControllers,
  actuatorCommands,
} from './schema.ts';
import { desc, eq, sql } from 'drizzle-orm';

// User Helpers
export async function getOrCreateUser(uid: string, email: string, role = 'QUALITY_ENGINEER') {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, role })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database getOrCreateUser failed:', error);
    throw new Error('Database operation failed', { cause: error });
  }
}

// Seed initial components and hardware if not present
export async function seedInitialDataIfEmpty() {
  try {
    const existing = await db.select().from(components).limit(1);
    if (existing.length === 0) {
      // Seed default Aerospace Components
      await db.insert(components).values([
        {
          id: 'COMP-TB88-001',
          name: 'High-Pressure Turbine Blade',
          partNumber: 'P/N-TB-9921-A',
          serialNumber: 'SN-2026-8801',
          material: 'Nickel-base Superalloy (Inconel 718)',
          shockLimitG: 2.5,
          jerkLimitGs: 15.0,
          tiltLimitDeg: 30.0,
          status: 'IN_SERVICE',
          assignedBeaconMac: 'C3:44:88:A1:01:92',
          rfidTag: 'RFID-AERO-9901-TB',
        },
        {
          id: 'COMP-WS92-002',
          name: 'Composite Wing Spar Section',
          partNumber: 'P/N-WS-4410-C',
          serialNumber: 'SN-2026-9204',
          material: 'Carbon-Fiber Reinforced Polymer (CFRP)',
          shockLimitG: 1.8,
          jerkLimitGs: 12.0,
          tiltLimitDeg: 25.0,
          status: 'IN_SERVICE',
          assignedBeaconMac: 'D4:55:92:B2:02:45',
          rfidTag: 'RFID-AERO-9902-WS',
        },
      ]);

      // Seed Gateways
      await db.insert(gateways).values([
        {
          gatewayId: 'GAO-217030-BAY4',
          name: 'Receiving Bay 4 Gateway',
          model: 'GAO 217030 BLE Gateway',
          macAddress: 'AC:23:3F:21:70:30',
          ipAddress: '192.168.1.145',
          protocol: 'HTTP_WEBHOOK',
          status: 'ONLINE',
          packetsReceived: 1420,
        },
      ]);

      // Seed Beacons
      await db.insert(beacons).values([
        {
          beaconMac: 'C3:44:88:A1:01:92',
          beaconName: 'Beacon 1 (HP Turbine Blade)',
          model: 'KKM S5 Waterproof Sensor Beacon',
          componentId: 'COMP-TB88-001',
          batteryPct: 96,
          rssi: -62,
          status: 'ACTIVE',
          firmwareVersion: 'v2.4.1-KSensor',
        },
        {
          beaconMac: 'D4:55:92:B2:02:45',
          beaconName: 'Beacon 2 (Wing Spar Section)',
          model: 'KKM S5 Waterproof Sensor Beacon',
          componentId: 'COMP-WS92-002',
          batteryPct: 91,
          rssi: -68,
          status: 'ACTIVE',
          firmwareVersion: 'v2.4.1-KSensor',
        },
      ]);

      // Seed Initial Hardware Controller
      await db.insert(hardwareControllers).values([
        {
          controllerId: 'CTRL-RIG-BAY4',
          name: 'Primary Inspection Rig Controller',
          controllerType: 'GPIO_CONTROLLER',
          portAddress: '/dev/ttyACM0',
          status: 'ONLINE',
          emergencyStop: false,
          trayServoCommanded: 'CLOSED',
          gateServoCommanded: 'OPEN_ALLOWED',
          traySwitchFeedback: 'CLOSED_VERIFIED',
          gateSwitchFeedback: 'GATE_OPEN_VERIFIED',
        },
      ]);

      // Seed Initial Audit Log
      await db.insert(auditLogs).values([
        {
          action: 'POSTGRES_SCHEMA_INITIALIZED',
          performedBy: 'Cloud SQL AS9100 Provisioner',
          entityType: 'DATABASE',
          entityId: 'cloud_sql_development_database',
          details: 'Initialized Cloud SQL Developer Edition in asia-southeast1 with AS9100 Rev D tables.',
        },
      ]);
    }
  } catch (err) {
    console.error('Failed to seed initial data:', err);
  }
}

// Components
export async function getComponents() {
  return await withDbRetry(async () => {
    return await db.select().from(components);
  });
}

export async function getComponentById(id: string) {
  return await withDbRetry(async () => {
    const res = await db.select().from(components).where(eq(components.id, id));
    return res[0] || null;
  });
}

export async function insertComponent(comp: {
  id: string;
  name: string;
  partNumber: string;
  serialNumber: string;
  material: string;
  shockLimitG?: number;
  jerkLimitGs?: number;
  tiltLimitDeg?: number;
  status?: string;
  assignedBeaconMac?: string;
  rfidTag?: string;
}) {
  try {
    const res = await db.insert(components).values({
      id: comp.id,
      name: comp.name,
      partNumber: comp.partNumber,
      serialNumber: comp.serialNumber,
      material: comp.material,
      shockLimitG: comp.shockLimitG ?? 2.5,
      jerkLimitGs: comp.jerkLimitGs ?? 15.0,
      tiltLimitDeg: comp.tiltLimitDeg ?? 30.0,
      status: comp.status ?? 'IN_SERVICE',
      assignedBeaconMac: comp.assignedBeaconMac,
      rfidTag: comp.rfidTag,
    }).returning();
    await db.insert(auditLogs).values({
      action: 'COMPONENT_CREATED',
      performedBy: 'System / Operator',
      entityType: 'COMPONENT',
      entityId: comp.id,
      details: `Registered component ${comp.partNumber} (${comp.name}), SN: ${comp.serialNumber}, RFID: ${comp.rfidTag || 'None'}`,
    });
    return res[0];
  } catch (error) {
    console.error('Database insertComponent failed:', error);
    throw new Error('Database insert failed', { cause: error });
  }
}

export async function updateComponent(id: string, updates: Partial<{
  name: string;
  partNumber: string;
  serialNumber: string;
  material: string;
  shockLimitG: number;
  jerkLimitGs: number;
  tiltLimitDeg: number;
  status: string;
  assignedBeaconMac: string;
  rfidTag: string;
}>) {
  try {
    const res = await db.update(components).set({
      ...updates,
      updatedAt: new Date(),
    }).where(eq(components.id, id)).returning();
    if (res.length > 0) {
      await db.insert(auditLogs).values({
        action: 'COMPONENT_UPDATED',
        performedBy: 'System / Operator',
        entityType: 'COMPONENT',
        entityId: id,
        details: `Updated component ${id}: status=${updates.status || 'unchanged'}`,
      });
    }
    return res[0] || null;
  } catch (error) {
    console.error('Database updateComponent failed:', error);
    throw new Error('Database update failed', { cause: error });
  }
}

export async function deleteComponent(id: string) {
  try {
    const res = await db.delete(components).where(eq(components.id, id)).returning();
    if (res.length > 0) {
      await db.insert(auditLogs).values({
        action: 'COMPONENT_DELETED',
        performedBy: 'System / Operator',
        entityType: 'COMPONENT',
        entityId: id,
        details: `Deleted component record ${id}`,
      });
    }
    return res[0] || null;
  } catch (error) {
    console.error('Database deleteComponent failed:', error);
    throw new Error('Database delete failed', { cause: error });
  }
}

// Gateways & Beacons
export async function getGateways() {
  return await withDbRetry(async () => {
    return await db.select().from(gateways);
  });
}

export async function getBeacons() {
  return await withDbRetry(async () => {
    return await db.select().from(beacons);
  });
}

// Telemetry Readings
export async function insertTelemetry(reading: {
  beaconMac: string;
  componentId?: string;
  accelX: number;
  accelY: number;
  accelZ: number;
  totalG: number;
  jerk?: number;
  tiltAngle?: number;
  temperatureC?: number;
  batteryPct?: number;
  rssi?: number;
}) {
  return await withDbRetry(async () => {
    const res = await db.insert(telemetryReadings).values(reading).returning();
    // Update beacon last seen
    await db
      .update(beacons)
      .set({
        batteryPct: reading.batteryPct ?? 95,
        rssi: reading.rssi ?? -65,
        lastSeen: new Date(),
      })
      .where(eq(beacons.beaconMac, reading.beaconMac));
    return res[0];
  });
}

export async function getLatestTelemetry(beaconMac?: string, limit = 50) {
  return await withDbRetry(async () => {
    if (beaconMac) {
      return await db
        .select()
        .from(telemetryReadings)
        .where(eq(telemetryReadings.beaconMac, beaconMac))
        .orderBy(desc(telemetryReadings.timestamp))
        .limit(limit);
    }
    return await db
      .select()
      .from(telemetryReadings)
      .orderBy(desc(telemetryReadings.timestamp))
      .limit(limit);
  });
}

// Handling Events
export async function insertHandlingEvent(event: {
  eventId: string;
  componentId: string;
  beaconMac?: string;
  riskLevel: string;
  peakG: number;
  peakJerk: number;
  peakTilt: number;
  shockExceeded: string;
  jerkExceeded: string;
  tiltExceeded: string;
  actionTaken: string;
  trayServoState: string;
  releaseGateState: string;
  aiDisposition?: string;
  aiExplanation?: string;
}) {
  try {
    const res = await db.insert(handlingEvents).values(event).returning();
    // Record audit log
    await db.insert(auditLogs).values({
      action: `HANDLING_EVENT_${event.riskLevel}`,
      performedBy: 'Autonomous AS9100 Rules Engine',
      entityType: 'COMPONENT',
      entityId: event.componentId,
      details: `Peak ${event.peakG}G, Jerk ${event.peakJerk}G/s. Gate: ${event.releaseGateState}, Tray: ${event.trayServoState}. Action: ${event.actionTaken}`,
    });
    return res[0];
  } catch (error) {
    console.error('Database insertHandlingEvent failed:', error);
    throw new Error('Database insert failed', { cause: error });
  }
}

export async function getHandlingEvents(limit = 50) {
  return await withDbRetry(async () => {
    return await db.select().from(handlingEvents).orderBy(desc(handlingEvents.timestamp)).limit(limit);
  });
}

// AI Inspection Results
export async function insertAiInspection(inspection: {
  componentId: string;
  inspectionType: string;
  disposition: string;
  confidenceScore: number;
  flawsDetected?: any;
  summary: string;
  recommendations?: string;
  inspectorModel?: string;
}) {
  try {
    const res = await db.insert(aiInspectionResults).values(inspection).returning();
    await db.insert(auditLogs).values({
      action: `AI_INSPECTION_${inspection.disposition}`,
      performedBy: inspection.inspectorModel || 'Gemini 3.8 Flash',
      entityType: 'COMPONENT',
      entityId: inspection.componentId,
      details: `Summary: ${inspection.summary}. Confidence: ${(inspection.confidenceScore * 100).toFixed(1)}%`,
    });
    return res[0];
  } catch (error) {
    console.error('Database insertAiInspection failed:', error);
    throw new Error('Database insert failed', { cause: error });
  }
}

export async function getAiInspections(limit = 50) {
  return await withDbRetry(async () => {
    return await db.select().from(aiInspectionResults).orderBy(desc(aiInspectionResults.timestamp)).limit(limit);
  });
}

// Human Quality-Review Decisions
export async function insertInspectionReview(review: {
  inspectionId: string;
  componentId: string;
  disposition: string;
  inspectorId: string;
  inspectorName: string;
  findings: string;
  correctiveAction?: string;
  as9100Code?: string;
  signature?: string;
}) {
  return await withDbRetry(async () => {
    const res = await db.insert(inspectionReviews).values(review).returning();
    await db.insert(auditLogs).values({
      action: 'HUMAN_QUALITY_REVIEW_DISPOSITION',
      performedBy: `${review.inspectorName} (${review.inspectorId})`,
      entityType: 'COMPONENT',
      entityId: review.componentId,
      details: `AS9100 Disposition: ${review.disposition}. Findings: ${review.findings}`,
    });
    return res[0];
  });
}

export async function getInspectionReviews(limit = 50) {
  return await withDbRetry(async () => {
    return await db.select().from(inspectionReviews).orderBy(desc(inspectionReviews.timestamp)).limit(limit);
  });
}

// Audit Logs
export async function getAuditLogs(limit = 100) {
  return await withDbRetry(async () => {
    return await db.select().from(auditLogs).orderBy(desc(auditLogs.timestamp)).limit(limit);
  });
}

// Actuator Commands History
export async function insertActuatorCommand(data: {
  commandId: string;
  actuator: string;
  requestedAction: string;
  commandedState: string;
  confirmedFeedback: string;
  switchTrayState?: string;
  switchGateState?: string;
  mode?: string;
  operatorId?: string;
  humanConfirmed?: boolean;
  reason?: string;
}) {
  return await withDbRetry(async () => {
    const result = await db.insert(actuatorCommands).values(data).returning();
    return result[0];
  });
}

export async function getActuatorCommands(limit = 50) {
  return await withDbRetry(async () => {
    return await db.select().from(actuatorCommands).orderBy(desc(actuatorCommands.createdAt)).limit(limit);
  });
}

// Hardware Controllers
export async function getHardwareControllers() {
  return await withDbRetry(async () => {
    return await db.select().from(hardwareControllers);
  });
}

export async function updateHardwareControllerState(controllerId: string, data: Partial<typeof hardwareControllers.$inferInsert>) {
  try {
    const result = await db
      .update(hardwareControllers)
      .set({ ...data, lastHeartbeat: new Date() })
      .where(eq(hardwareControllers.controllerId, controllerId))
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database updateHardwareControllerState failed:', error);
    throw new Error('Database update failed', { cause: error });
  }
}

// System stats
export async function getDatabaseMetrics() {
  try {
    return await withDbRetry(async () => {
      const [
        compRes,
        gateRes,
        beacRes,
        telemRes,
        handRes,
        aiRes,
        revRes,
        audRes,
      ] = await Promise.all([
        db.select({ count: sql<number>`count(*)::int` }).from(components),
        db.select({ count: sql<number>`count(*)::int` }).from(gateways),
        db.select({ count: sql<number>`count(*)::int` }).from(beacons),
        db.select({ count: sql<number>`count(*)::int` }).from(telemetryReadings),
        db.select({ count: sql<number>`count(*)::int` }).from(handlingEvents),
        db.select({ count: sql<number>`count(*)::int` }).from(aiInspectionResults),
        db.select({ count: sql<number>`count(*)::int` }).from(inspectionReviews),
        db.select({ count: sql<number>`count(*)::int` }).from(auditLogs),
      ]);

      return {
        connected: true,
        instance: 'Cloud SQL Developer Edition (PostgreSQL)',
        region: 'asia-southeast1',
        counts: {
          components: compRes[0]?.count ?? 0,
          gateways: gateRes[0]?.count ?? 0,
          beacons: beacRes[0]?.count ?? 0,
          telemetry: telemRes[0]?.count ?? 0,
          handlingEvents: handRes[0]?.count ?? 0,
          aiInspections: aiRes[0]?.count ?? 0,
          qualityReviews: revRes[0]?.count ?? 0,
          auditLogs: audRes[0]?.count ?? 0,
        },
      };
    }, 2);
  } catch (error: any) {
    console.warn('Database getDatabaseMetrics unavailable (will auto-reconnect):', error?.message || error);
    return {
      connected: false,
      error: 'Failed to query database metrics',
      counts: {
        components: 0,
        gateways: 0,
        beacons: 0,
        telemetry: 0,
        handlingEvents: 0,
        aiInspections: 0,
        qualityReviews: 0,
        auditLogs: 0,
      },
    };
  }
}


