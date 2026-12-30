import type {
  ComplaintCategory,
  ComplaintSeverity,
  ComplaintStatus,
} from '../types/civic';

export const GENERATED_IMAGES = {
  hero: '/src/assets/images/hero_civic_infrastructure_1798604090996.jpg',
  pothole: '/src/assets/images/issue_pothole_sample_1798604091161.jpg',
  garbage: '/src/assets/images/issue_garbage_sample_1798604092554.jpg',
  waterLeak: '/src/assets/images/issue_water_leak_sample_1798604092200.jpg',
  controlRoom: '/src/assets/images/civic_control_room_1798604092114.jpg',
} as const;

export type SampleImageKey = keyof typeof GENERATED_IMAGES;

export interface SampleComplaintSeed {
  complaintCode: string;
  title: string;
  category: ComplaintCategory;
  description: string;
  severity: ComplaintSeverity;
  status: ComplaintStatus;
  department: string;
  locationText: string;
  ward: string;
  latitude: number;
  longitude: number;
  sampleImageKey?: SampleImageKey;
}

// Clearly labeled demonstration records used on the public landing preview
// and optionally loaded into Firestore by an administrator for project demos.
export const SAMPLE_COMPLAINT_SEEDS: SampleComplaintSeed[] = [
  {
    complaintCode: 'CIV-2026-SM101',
    title: 'Deep asphalt pothole near MG Road junction',
    category: 'Road Potholes',
    description:
      'Circular pothole roughly half a meter wide near the left curb approaching the pedestrian crosswalk. Two-wheelers swerve into the middle lane during evening rush hour.',
    severity: 'High',
    status: 'In Progress',
    department: 'Roads and Infrastructure',
    locationText: 'MG Road & Benz Circle Approach, Vijayawada',
    ward: 'Ward 18',
    latitude: 16.4971,
    longitude: 80.6542,
    sampleImageKey: 'pothole',
  },
  {
    complaintCode: 'CIV-2026-SM102',
    title: 'Overflowing municipal waste bins outside market lane',
    category: 'Garbage Accumulation',
    description:
      'Three community bins have been overflowing onto the footpath for two consecutive days with uncollected bags obstructing pedestrian access.',
    severity: 'Medium',
    status: 'Assigned',
    department: 'Sanitation',
    locationText: 'Banjara Hills Road No. 12 Corner, Hyderabad',
    ward: 'Ward 93',
    latitude: 17.4126,
    longitude: 78.4397,
    sampleImageKey: 'garbage',
  },
  {
    complaintCode: 'CIV-2026-SM103',
    title: 'Clean water pipeline rupture flooding curb lane',
    category: 'Water Leakage',
    description:
      'Active leak from a cracked feeder pipe along the roadside curb creating standing water across the outer driving lane and wasting drinking water continuously.',
    severity: 'Critical',
    status: 'Under Review',
    department: 'Water Supply',
    locationText: 'Ameerpet Main Road, near Metro Pillar C1440, Hyderabad',
    ward: 'Ward 100',
    latitude: 17.4375,
    longitude: 78.4483,
    sampleImageKey: 'waterLeak',
  },
  {
    complaintCode: 'CIV-2026-SM104',
    title: 'Blocked stormwater drain backing up after rain',
    category: 'Drainage Problems',
    description:
      'Silt and plastic debris have clogged the roadside grate, causing rainwater stagnation at the bus stop entrance.',
    severity: 'High',
    status: 'Submitted',
    department: 'Unassigned',
    locationText: 'Siripuram Junction, Visakhapatnam',
    ward: 'Ward 24',
    latitude: 17.7215,
    longitude: 83.3144,
  },
  {
    complaintCode: 'CIV-2026-SM105',
    title: 'Cracked asphalt surface along school zone stretch',
    category: 'Damaged Roads',
    description:
      'Longitudinal cracks and loose gravel across approximately 40 meters outside the primary school gate affecting bicycles and auto-rickshaws.',
    severity: 'Medium',
    status: 'Resolved',
    department: 'Roads and Infrastructure',
    locationText: 'Jubilee Hills Check Post Lane, Hyderabad',
    ward: 'Ward 95',
    latitude: 17.4319,
    longitude: 78.4095,
  },
  {
    complaintCode: 'CIV-2026-SM106',
    title: 'Non-functional LED streetlights along park perimeter',
    category: 'Street Lighting',
    description:
      'Four consecutive streetlights on the eastern walking track remain dark after sunset, reducing visibility for evening commuters and joggers.',
    severity: 'Low',
    status: 'Assigned',
    department: 'Electricity and Street Lighting',
    locationText: 'KBR Park East Gate Road, Hyderabad',
    ward: 'Ward 91',
    latitude: 17.4201,
    longitude: 78.4235,
  },
];

export function resolveSampleImageUrl(key?: string): string | null {
  if (!key) return null;
  if (key in GENERATED_IMAGES) {
    return GENERATED_IMAGES[key as SampleImageKey];
  }
  return null;
}
