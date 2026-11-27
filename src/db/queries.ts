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
import { and, desc, eq, sql } from 'drizzle-orm';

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

// Auto-seeding disabled: PostgreSQL stores only real user/hardware data (Demo Mode uses local state).
export async function seedInitialDataIfEmpty() {
  return;
}

// Clean up any previously auto-seeded demo rows so Live Mode never surfaces mock records.
export async function cleanupSeededDemoRows() {
  try {
    await db
      .delete(components)
      .where(and(eq(components.id, 'COMP-TB88-001'), eq(components.serialNumber, 'SN-2026-8801')));
    await db
      .delete(components)
      .where(and(eq(components.id, 'COMP-WS92-002'), eq(components.serialNumber, 'SN-2026-9204')));
    await db.delete(gateways).where(eq(gateways.gatewayId, 'GAO-217030-BAY4'));
    await db
      .delete(beacons)
      .where(and(eq(beacons.beaconMac, 'C3:44:88:A1:01:92'), eq(beacons.beaconName, 'Beacon 1 (HP Turbine Blade)')));
    await db
      .delete(beacons)
      .where(and(eq(beacons.beaconMac, 'D4:55:92:B2:02:45'), eq(beacons.beaconName, 'Beacon 2 (Wing Spar Section)')));
    await db.delete(hardwareControllers).where(eq(hardwareControllers.controllerId, 'CTRL-RIG-BAY4'));
    await db
      .delete(auditLogs)
      .where(and(eq(auditLogs.action, 'POSTGRES_SCHEMA_INITIALIZED'), eq(auditLogs.performedBy, 'Cloud SQL AS9100 Provisioner')));
  } catch (err) {
    console.warn('Seeded demo row cleanup skipped:', err);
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
    const beaconUpdate: Record<string, any> = { lastSeen: new Date() };
    if (reading.batteryPct !== undefined) beaconUpdate.batteryPct = reading.batteryPct;
    if (reading.rssi !== undefined) beaconUpdate.rssi = reading.rssi;
    await db
      .update(beacons)
      .set(beaconUpdate)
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


