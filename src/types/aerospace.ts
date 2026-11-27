export type UserRole = 
  | 'Operator'
  | 'Quality Inspector'
  | 'Administrator'
  | 'Inspector'
  | 'Quality Reviewer'
  | 'Maintenance Engineer'
  | 'Operations Manager'
  | 'Viewer';

export type ComponentCategory = 
  | 'Propulsion & Turbomachinery'
  | 'Aerostructures & Spars'
  | 'Flight Hydraulics & Actuation'
  | 'Avionics & Sensors'
  | 'Landing Gear & Mechanical'
  | 'Engine Fasteners & Hardware';

export type ComponentLifecycleStage = 
  | 'Receiving'
  | 'Identification'
  | 'Inspection'
  | 'Storage'
  | 'Maintenance'
  | 'Final Inspection'
  | 'Release';

export type ComponentStatus = 
  | 'Available'
  | 'In Inspection'
  | 'In Maintenance'
  | 'Approved'
  | 'Quarantine'
  | 'Rework';

export type InspectionStatus = 
  | 'PASS'
  | 'FAIL_CRACK'
  | 'FAIL_FOD'
  | 'WARNING_TOLERANCE'
  | 'PENDING_SCAN'
  | 'REVIEW_REQUIRED';

export type FindingType = 
  | 'Surface scratch'
  | 'Dent'
  | 'Corrosion'
  | 'Crack suspicion'
  | 'Deformation'
  | 'Contamination'
  | 'Missing fastener'
  | 'Assembly anomaly'
  | 'Delamination Void'
  | 'Unknown anomaly'
  | string;

export type FindingSeverity = 'CRITICAL' | 'MAJOR' | 'MINOR';

export interface BoundingBox {
  x: number; // percentage 0-100
  y: number; // percentage 0-100
  w: number; // percentage
  h: number; // percentage
}

export interface InspectionFinding {
  id: string;
  type: FindingType;
  confidence: number; // 0 - 1
  bbox: BoundingBox;
  sizeMm: number;
  severity: FindingSeverity;
  description: string;
  inspectorDecision?: 'Confirmed' | 'Dismissed' | 'Pending' | 'Reinspect';
  comments?: string;
}

export interface InspectionRecord {
  id: string;
  componentId: string;
  partNumber: string;
  serialNumber: string;
  type: 'Receiving Inspection' | 'Visual Inspection' | 'Dimensional Inspection' | 'Maintenance Inspection' | 'Final Inspection' | 'Special Inspection';
  date: string;
  aiResult: 'Normal' | 'Anomaly Detected' | 'Review Required';
  humanResult: 'Approved' | 'Rejected' | 'Rework Required' | 'Pending Review' | 'Quarantined';
  inspector: string;
  status: 'Completed' | 'Pending Review' | 'Quarantined';
  imageUri: string;
  findings: InspectionFinding[];
  workOrderId?: string;
  notes?: string;
}

export interface RfidEvent {
  id: string;
  timestamp: string;
  componentId: string;
  partNumber: string;
  rfidTagEpc: string;
  readerId: string;
  readerName: string;
  location: string;
  direction: 'Inbound' | 'Outbound' | 'Static Read';
  rssiDb: number;
  status: 'Normal' | 'Anomaly' | 'Unauthorized';
  eventDescription: string;
}

export interface RfidPortalLocation {
  id: string;
  name: string;
  zone: string;
  frequency: string;
  antennaCount: number;
  activeReadsLastMin: number;
  signalQuality: number;
  status: 'ONLINE' | 'ACTIVE' | 'MAINTENANCE';
  coordinates: { x: number; y: number }; // percentage on facility map
  currentOccupancyCount: number;
}

export interface HandlingHistoryEvent {
  id: string;
  componentId: string;
  timestamp: string;
  fromLocation: string;
  toLocation: string;
  rfidReader: string;
  operator: string;
  workOrderId?: string;
  eventType: 'Movement' | 'Handover' | 'Storage Check' | 'Stage Transition';
  workflowAnomaly?: boolean;
  anomalyReason?: string;
}

export interface WorkOrder {
  id: string;
  componentId: string;
  partNumber: string;
  workType?: 'Pre-flight NDT Inspection' | 'Bore Spool Re-machining' | 'Coating Recertification' | 'Dimensional CMM Audit' | 'Emergency Quarantine Investigation' | 'Autoclave Curing Check';
  title?: string;
  type?: string;
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'Medium' | 'High' | 'Critical' | 'Low';
  assignedArea?: string;
  assignedEngineer?: string;
  assignedTo?: string;
  createdDate: string;
  dueDate: string;
  status: 'Open' | 'In Progress' | 'Inspection Required' | 'Pending Review' | 'Completed' | 'On Hold';
  inspectionRequirement?: string;
  description?: string;
  notes?: string;
}

export interface QualityReviewCase {
  id: string;
  componentId: string;
  partNumber: string;
  serialNumber: string;
  type: 'AI anomaly requiring review' | 'Workflow exception' | 'Missing RFID event' | 'Inspection overdue' | 'Component quarantine request';
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM';
  dateCreated: string;
  aiFindingSummary: string;
  evidenceImage: string;
  currentLocation: string;
  inspectorComments?: string;
  status: 'Pending Review' | 'Confirmed' | 'Dismissed' | 'Reinspection' | 'Sent to Rework' | 'Quarantined';
  linkedInspectionId?: string;
  linkedWorkOrderId?: string;
}

export interface QuarantineRecord {
  id: string;
  componentId: string;
  partNumber: string;
  serialNumber: string;
  reason?: 'Suspected defect' | 'Inspection failure' | 'Workflow exception' | 'Documentation issue' | 'RFID traceability issue' | 'Handling damage';
  detectionSource?: 'AI Visual Engine' | 'RFID Gateway Interlock' | 'NDT Inspector' | 'CMM Metrology' | 'Quality Auditor';
  quarantinedDate?: string;
  location?: string;
  quarantineLocation?: string;
  quarantineReason?: string;
  quarantinedBy?: string;
  quarantineDate?: string;
  recommendedAction?: string;
  responsibleDepartment?: 'Quality Assurance' | 'Materials Laboratory' | 'Structural Engineering' | 'Manufacturing Ops';
  status: 'Quarantined' | 'Under Investigation' | 'Rework' | 'Reinspection' | 'Released' | 'Active' | 'Rework In Progress' | 'Closed';
  dispositionNotes?: string;
  resolutionDate?: string;
  resolvedBy?: string;
  resolutionNotes?: string;
  ncrNumber?: string; // Non-conformance report number
  requiresMrbReview?: boolean;
  inspectionFindings?: any[];
}

export interface SystemAlert {
  id: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFORMATION' | 'Critical' | 'Warning' | 'Info';
  category?: 'Security / Movement' | 'AI Defect Detection' | 'Workflow Anomaly' | 'BLE Telemetry / Hardware' | 'Sensor / RFID' | 'Compliance';
  title?: string;
  type?: string;
  message: string;
  timestamp: string;
  componentId?: string;
  location?: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
  recommendedAction?: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  user?: string;
  userName?: string;
  userId?: string;
  role?: string;
  userRole?: string;
  action: string;
  objectType?: string;
  objectId?: string;
  componentId?: string;
  partNumber?: string;
  previousStatus?: string;
  newStatus?: string;
  details?: string;
  hash?: string;
  previousHash?: string;
}

export interface AerospaceComponent {
  id: string;
  partNumber: string;
  serialNumber: string;
  name: string;
  category: ComponentCategory;
  materialAlloy?: string;
  material?: string;
  manufacturer?: string;
  drawingRev?: string;
  weightKg: number;
  dateReceived?: string;
  currentLocation: string;
  lifecycleStage: ComponentLifecycleStage;
  status: ComponentStatus;
  inspectionStatus?: InspectionStatus;
  activeWorkOrderId?: string;
  image?: string;
  imageUri?: string;
  rfidTagEpc?: string;
  bleBeaconMac?: string;
  specifications?: string;
  lotNumber?: string;
  assignedTechnician?: string;
  manufactureDate?: string;
  handlingSensitivity?: string;
  lastInspectedDate?: string;
  chainOfCustody?: Array<{
    timestamp: string;
    user: string;
    role: string;
    action: string;
    location: string;
    notes?: string;
  }>;
  complianceRecord?: {
    as9100Status: string;
    faa8130FormPresent: boolean;
    materialCertAttached: boolean;
    faiDocumentAttached: boolean;
    lastAuditTimestamp: string;
    auditorName: string;
    traceabilityHash: string;
  };
  
  // RFID data
  rfidTag?: {
    epcHex: string;
    frequencyMhz: number;
    rssiDb: number;
    antennaPort: number;
    lastDetected: string;
    gateId: string;
    tagType: string;
  };
  
  // Dimensional metrics
  dimensions?: {
    nominalMm: [number, number, number]; // L, W, H
    toleranceMicrons: number;
    measuredDeviationMicrons: number;
  };
  
  // Regulatory & compliance
  compliance?: {
    faaForm8130Number: string;
    as9100BatchId: string;
    heatTreatmentLot: string;
    specStandard: string;
    certifiedLifeHours: number;
  };
  
  documents?: {
    id: string;
    title: string;
    type: 'Cert' | 'NDT Report' | 'CAD Drawing' | 'CMM Scan';
    date: string;
    size: string;
  }[];
}
