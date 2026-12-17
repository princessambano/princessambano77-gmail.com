export type UserRole = 'resident' | 'responder' | 'bdrrmc' | 'admin';

export type PurokName =
  | 'Purok 1'
  | 'Purok 2'
  | 'Purok 3'
  | 'Purok 4'
  | 'Purok 5'
  | 'Purok 6'
  | 'Purok 7';

export const PUROK_LIST: PurokName[] = [
  'Purok 1',
  'Purok 2',
  'Purok 3',
  'Purok 4',
  'Purok 5',
  'Purok 6',
  'Purok 7',
];

export type IncidentType = 'crime' | 'fire' | 'accident' | 'flood' | 'hazard' | 'other';

export type IncidentStatus = 'Pending' | 'Verified' | 'Assigned' | 'In Progress' | 'Resolved';

export const INCIDENT_STATUS_STEPS: IncidentStatus[] = [
  'Pending',
  'Verified',
  'Assigned',
  'In Progress',
  'Resolved',
];

export type AlertSeverity = 'info' | 'warning' | 'critical';
export type AlertCategory = 'alert' | 'advisory' | 'weather' | 'community';

export type EvacuationStatus = 'Open' | 'Standby' | 'Full' | 'Closed';

export type HazardType =
  | 'flood'
  | 'landslide'
  | 'fire'
  | 'crime'
  | 'accident'
  | 'roadblock'
  | 'other';

export type HazardSeverity = 'low' | 'moderate' | 'high' | 'critical';

export type DisasterTopic = 'typhoon' | 'flood' | 'earthquake' | 'fire';

export type HotlineCategory = 'barangay' | 'police' | 'fire' | 'medical' | 'rescue';

export type LanguageCode = 'en' | 'fil' | 'ceb';

export interface UserProfile {
  uid: string;
  fullName: string;
  email: string;
  phone?: string;
  purok: PurokName;
  role: UserRole;
  privacyConsentAccepted: boolean;
  privacyConsentAt: unknown;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface ResponderDirectoryEntry {
  uid: string;
  fullName: string;
  role: 'responder' | 'bdrrmc' | 'admin';
  purok: PurokName;
  available: boolean;
  updatedAt: unknown;
}

export interface IncidentReport {
  id: string;
  trackingCode: string;
  reporterId: string;
  reporterName: string;
  isAnonymous: boolean;
  type: IncidentType;
  isEmergency: boolean;
  description: string;
  purok: PurokName;
  locationLabel: string;
  lat: number;
  lng: number;
  photoUrl?: string;
  incidentDateTime: string;
  status: IncidentStatus;
  assignedToUid?: string;
  assignedToName?: string;
  remarks?: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  severity: AlertSeverity;
  category: AlertCategory;
  purokScope: string;
  authorId: string;
  authorName: string;
  active: boolean;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface EvacuationCenter {
  id: string;
  name: string;
  purok: PurokName;
  address: string;
  capacity: number;
  currentOccupancy: number;
  status: EvacuationStatus;
  facilities: string[];
  contactNumber: string;
  lat: number;
  lng: number;
  updatedBy: string;
  updatedAt: unknown;
}

export interface HazardZone {
  id: string;
  title: string;
  hazardType: HazardType;
  severity: HazardSeverity;
  purok: PurokName;
  description: string;
  lat: number;
  lng: number;
  radiusMeters: number;
  active: boolean;
  sourceIncidentId?: string;
  updatedBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface DisasterGuide {
  id: string;
  hazardType: DisasterTopic;
  title: string;
  summary: string;
  beforeSteps: string[];
  duringSteps: string[];
  afterSteps: string[];
  goBagItems: string[];
  updatedBy: string;
  updatedAt: unknown;
}

export interface EmergencyHotline {
  id: string;
  name: string;
  agency: string;
  phone: string;
  category: HotlineCategory;
  available24x7: boolean;
  priority: number;
  updatedAt: unknown;
}

export interface UserNotification {
  id: string;
  recipientUid: string;
  title: string;
  message: string;
  type: 'report_update' | 'assignment' | 'alert';
  relatedId?: string;
  read: boolean;
  createdAt: unknown;
}

export type ActiveTab =
  | 'home'
  | 'reports'
  | 'map'
  | 'preparedness'
  | 'alerts'
  | 'analytics'
  | 'manage';
