/**
 * The ≥ 50 published pages for the search-speed seed (S06.4 AC1, AC2, E06-D4): page list and the
 * HTTP steps that create them through the running test app on `labsafe_test`. Used by the Playwright
 * `seed` setup project and by `qa-serve.ts`. Never talks to the development database.
 */
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { APIRequestContext } from '@playwright/test';
import { TEST_BASE_URL } from '../test-env';
import {
  approveThroughApi,
  expectOk,
  newApiContext,
  pageContent,
  setupAdminApi,
  type ApiPageOptions,
} from './review';

/** Realistic seed photo (~1600 px, ≥ 200 KB after the server re-encodes it). */
export const SEED_INSTRUMENT_JPEG = resolve(
  import.meta.dirname,
  '../fixtures/instrument-photo.jpg',
);

/** Fixed seed contributor (`@labsafe.test`); approved by the setup admin. */
export const SEED_CONTRIBUTOR = {
  name: 'Search Seed',
  email: 'search.seed@labsafe.test',
  password: 'search-seed-password',
} as const;

/** One planned seed page: identity plus the content overrides that cover AC1. */
export type SeedPage = {
  name: string;
  manufacturer: string;
  model: string;
  category: string;
  hazardLevel: string;
  /** Index into the lab rooms from `GET /api/meta/lists` (sorted by code). */
  labRoomIndex: number;
} & Pick<
  ApiPageOptions,
  | 'hazards'
  | 'protectiveEquipment'
  | 'pictograms'
  | 'noSignificantHazards'
  | 'standardLabAttireOnly'
>;

const CATEGORIES = [
  'HEATING_THERMAL',
  'SEPARATION_EVAPORATION',
  'ANALYTICAL_SPECTROSCOPY',
  'PRESSURE_VACUUM',
  'COOLING_CRYOGENIC',
  'MIXING_CENTRIFUGATION',
  'VENTILATION_CONTAINMENT',
  'OTHER',
] as const;

const HAZARD_TYPES = [
  'ELECTRICAL',
  'HOT_SURFACE',
  'CRYOGENIC',
  'HIGH_PRESSURE',
  'VACUUM',
  'FIRE',
  'CHEMICAL_EXPOSURE',
  'UV_RADIATION',
  'LASER',
  'IONIZING_RADIATION',
  'MAGNETIC_FIELD',
  'MOVING_PARTS',
  'GLASS_SHARPS',
  'NOISE',
  'BIOLOGICAL',
] as const;

const PROTECTIVE_EQUIPMENT = [
  'SAFETY_GLASSES',
  'SPLASH_GOGGLES',
  'FACE_SHIELD',
  'LAB_COAT',
  'FLAME_RESISTANT_LAB_COAT',
  'CHEMICAL_RESISTANT_GLOVES',
  'HEAT_RESISTANT_GLOVES',
  'CRYOGENIC_GLOVES',
  'CUT_RESISTANT_GLOVES',
  'LASER_SAFETY_EYEWEAR',
  'UV_PROTECTIVE_EYEWEAR',
  'HEARING_PROTECTION',
  'RESPIRATOR',
  'CLOSED_TOE_SHOES',
] as const;

const PICTOGRAMS = [
  'EXPLOSIVE',
  'FLAMMABLE',
  'OXIDIZING',
  'COMPRESSED_GAS',
  'CORROSIVE',
  'TOXIC',
  'HARMFUL_IRRITANT',
  'HEALTH_HAZARD',
  'ENVIRONMENTAL_HAZARD',
] as const;

const HAZARD_LEVELS = ['LOW', 'MEDIUM', 'HIGH'] as const;

/**
 * Fifty realistic instruments: pairwise-distinct names, manufacturers and models so each can be
 * found alone; covers every category, room, level, hazard type, PPE item, a no-hazards page, an
 * attire-only page and pages with GHS pictograms. Never "Rotary evaporator" or "Büchi".
 */
export const SEED_PAGES: readonly SeedPage[] = [
  {
    name: 'Analytical balance XA',
    manufacturer: 'Sartorius',
    model: 'Cubis-II-XA',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    noSignificantHazards: true,
    standardLabAttireOnly: true,
  },
  {
    name: 'Hot plate stirrer Rhine',
    manufacturer: 'IKA',
    model: 'RCT-digital',
    category: 'HEATING_THERMAL',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['HOT_SURFACE', 'ELECTRICAL'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
    pictograms: ['FLAMMABLE'],
  },
  {
    name: 'Benchtop centrifuge Atlas',
    manufacturer: 'Eppendorf',
    model: '5425-R',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['MOVING_PARTS'],
    protectiveEquipment: ['CLOSED_TOE_SHOES', 'LAB_COAT'],
  },
  {
    name: 'Vacuum pump Delta',
    manufacturer: 'Vacuubrand',
    model: 'MZ-2C-NT',
    category: 'PRESSURE_VACUUM',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['VACUUM'],
    protectiveEquipment: ['SAFETY_GLASSES'],
    pictograms: ['COMPRESSED_GAS'],
  },
  {
    name: 'Cryostat chiller Polar',
    manufacturer: 'Julabo',
    model: 'CF41',
    category: 'COOLING_CRYOGENIC',
    hazardLevel: 'HIGH',
    labRoomIndex: 0,
    hazards: ['CRYOGENIC'],
    protectiveEquipment: ['CRYOGENIC_GLOVES', 'FACE_SHIELD'],
  },
  {
    name: 'Fume cupboard Horizon',
    manufacturer: 'Waldner',
    model: 'Secuflow-180',
    category: 'VENTILATION_CONTAINMENT',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['SPLASH_GOGGLES', 'CHEMICAL_RESISTANT_GLOVES', 'LAB_COAT'],
    pictograms: ['CORROSIVE', 'TOXIC'],
  },
  {
    name: 'HPLC system Cascade',
    manufacturer: 'Agilent',
    model: '1260-Infinity-II',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['HIGH_PRESSURE', 'CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'CHEMICAL_RESISTANT_GLOVES'],
    pictograms: ['FLAMMABLE', 'HEALTH_HAZARD'],
  },
  {
    name: 'UV crosslinker Helios',
    manufacturer: 'Analytik Jena',
    model: 'CL-1000',
    category: 'OTHER',
    hazardLevel: 'HIGH',
    labRoomIndex: 3,
    hazards: ['UV_RADIATION'],
    protectiveEquipment: ['UV_PROTECTIVE_EYEWEAR', 'LAB_COAT'],
  },
  {
    name: 'Diode laser aligner Orion',
    manufacturer: 'Coherent',
    model: 'Obis-488',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'HIGH',
    labRoomIndex: 0,
    hazards: ['LASER'],
    protectiveEquipment: ['LASER_SAFETY_EYEWEAR'],
  },
  {
    name: 'X-ray diffractometer Prisma',
    manufacturer: 'Bruker',
    model: 'D8-Advance',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'HIGH',
    labRoomIndex: 1,
    hazards: ['IONIZING_RADIATION'],
    protectiveEquipment: ['LAB_COAT', 'CLOSED_TOE_SHOES'],
  },
  {
    name: 'NMR spectrometer Magellan',
    manufacturer: 'JEOL',
    model: 'ECZ-400S',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'HIGH',
    labRoomIndex: 2,
    hazards: ['MAGNETIC_FIELD', 'CRYOGENIC'],
    protectiveEquipment: ['CLOSED_TOE_SHOES'],
  },
  {
    name: 'Ball mill pulveriser Titan',
    manufacturer: 'Retsch',
    model: 'MM-400',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['NOISE', 'MOVING_PARTS'],
    protectiveEquipment: ['HEARING_PROTECTION', 'SAFETY_GLASSES'],
  },
  {
    name: 'Glassware washer Cascade-G',
    manufacturer: 'Miele',
    model: 'PG-8536',
    category: 'OTHER',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['GLASS_SHARPS'],
    protectiveEquipment: ['CUT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
  },
  {
    name: 'Biosafety cabinet Aurora',
    manufacturer: 'Thermo Scientific',
    model: '1300-Series-A2',
    category: 'VENTILATION_CONTAINMENT',
    hazardLevel: 'HIGH',
    labRoomIndex: 1,
    hazards: ['BIOLOGICAL'],
    protectiveEquipment: ['RESPIRATOR', 'LAB_COAT', 'SAFETY_GLASSES'],
    pictograms: ['HEALTH_HAZARD', 'ENVIRONMENTAL_HAZARD'],
  },
  {
    name: 'Muffle furnace Ember',
    manufacturer: 'Nabertherm',
    model: 'L-9-11',
    category: 'HEATING_THERMAL',
    hazardLevel: 'HIGH',
    labRoomIndex: 2,
    hazards: ['HOT_SURFACE', 'FIRE'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'FACE_SHIELD', 'FLAME_RESISTANT_LAB_COAT'],
    pictograms: ['FLAMMABLE'],
  },
  {
    name: 'Gas cylinder manifold Apex',
    manufacturer: 'Linde',
    model: 'Redline-C200',
    category: 'PRESSURE_VACUUM',
    hazardLevel: 'HIGH',
    labRoomIndex: 3,
    hazards: ['HIGH_PRESSURE', 'FIRE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'CLOSED_TOE_SHOES'],
    pictograms: ['COMPRESSED_GAS', 'OXIDIZING'],
  },
  {
    name: 'Sonicator disruptor Nimbus',
    manufacturer: 'Qsonica',
    model: 'Q700',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 0,
    hazards: ['NOISE', 'ELECTRICAL'],
    protectiveEquipment: ['HEARING_PROTECTION', 'SAFETY_GLASSES'],
  },
  {
    name: 'Autoclave steriliser Vulcan',
    manufacturer: 'Systec',
    model: 'VX-150',
    category: 'HEATING_THERMAL',
    hazardLevel: 'HIGH',
    labRoomIndex: 1,
    hazards: ['HOT_SURFACE', 'HIGH_PRESSURE'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'FACE_SHIELD', 'LAB_COAT'],
  },
  {
    name: 'Freeze dryer Lyophil',
    manufacturer: 'Christ',
    model: 'Alpha-2-4-LSC',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['VACUUM', 'CRYOGENIC'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
  },
  {
    name: 'GC-MS detector Zephyr',
    manufacturer: 'Shimadzu',
    model: 'GCMS-QP2020',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['CHEMICAL_EXPOSURE', 'ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
    pictograms: ['HARMFUL_IRRITANT'],
  },
  {
    name: 'Peristaltic pump Meridian',
    manufacturer: 'Watson-Marlow',
    model: '530S',
    category: 'OTHER',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['MOVING_PARTS'],
    protectiveEquipment: ['CLOSED_TOE_SHOES'],
  },
  {
    name: 'Drying oven Solstice',
    manufacturer: 'Memmert',
    model: 'UF-110',
    category: 'HEATING_THERMAL',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['HOT_SURFACE', 'FIRE'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
  },
  {
    name: 'Climate chamber Tropic',
    manufacturer: 'Binder',
    model: 'KBF-720',
    category: 'OTHER',
    hazardLevel: 'LOW',
    labRoomIndex: 2,
    hazards: ['ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES'],
  },
  {
    name: 'Overhead stirrer Vortex-X',
    manufacturer: 'Heidolph',
    model: 'Hei-TORQUE-100',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['MOVING_PARTS', 'ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
  },
  {
    name: 'Water purification Milli',
    manufacturer: 'Millipore',
    model: 'Milli-Q-IQ-7000',
    category: 'OTHER',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['ELECTRICAL'],
    protectiveEquipment: ['CLOSED_TOE_SHOES'],
  },
  {
    name: 'Glovebox isolator Nexus',
    manufacturer: 'MBRAUN',
    model: 'LABmaster-pro',
    category: 'VENTILATION_CONTAINMENT',
    hazardLevel: 'HIGH',
    labRoomIndex: 1,
    hazards: ['CHEMICAL_EXPOSURE', 'FIRE'],
    protectiveEquipment: ['CHEMICAL_RESISTANT_GLOVES', 'FLAME_RESISTANT_LAB_COAT'],
    pictograms: ['FLAMMABLE', 'TOXIC'],
  },
  {
    name: 'Microtome slicer Blade',
    manufacturer: 'Leica',
    model: 'RM-2255',
    category: 'OTHER',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['GLASS_SHARPS'],
    protectiveEquipment: ['CUT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
  },
  {
    name: 'Infrared spectrometer Iris',
    manufacturer: 'PerkinElmer',
    model: 'Spectrum-Two',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'LOW',
    labRoomIndex: 3,
    hazards: ['ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES'],
  },
  {
    name: 'Liquid chromatograph Rivule',
    manufacturer: 'Waters',
    model: 'Acquity-H-Class',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 0,
    hazards: ['HIGH_PRESSURE', 'CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'CHEMICAL_RESISTANT_GLOVES'],
    pictograms: ['FLAMMABLE'],
  },
  {
    name: 'Orbital shaker Quake',
    manufacturer: 'New Brunswick',
    model: 'Innova-44',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'LOW',
    labRoomIndex: 1,
    hazards: ['MOVING_PARTS'],
    protectiveEquipment: ['CLOSED_TOE_SHOES'],
  },
  {
    name: 'Rotary vane pump Stratos',
    manufacturer: 'Edwards',
    model: 'nXDS10i',
    category: 'PRESSURE_VACUUM',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['VACUUM', 'ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES'],
  },
  {
    name: 'Ultrasonic bath Sonora',
    manufacturer: 'Elma',
    model: 'S-300-H',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'LOW',
    labRoomIndex: 3,
    hazards: ['NOISE'],
    protectiveEquipment: ['HEARING_PROTECTION'],
  },
  {
    name: 'Heating mantle Kiln',
    manufacturer: 'Electrothermal',
    model: 'EMEA-5000-CE',
    category: 'HEATING_THERMAL',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 0,
    hazards: ['HOT_SURFACE', 'ELECTRICAL', 'FIRE'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
    pictograms: ['FLAMMABLE'],
  },
  {
    name: 'Ice machine Glacier',
    manufacturer: 'Scotsman',
    model: 'MF-56',
    category: 'COOLING_CRYOGENIC',
    hazardLevel: 'LOW',
    labRoomIndex: 1,
    hazards: ['ELECTRICAL'],
    protectiveEquipment: ['CLOSED_TOE_SHOES'],
  },
  {
    name: 'Mass spectrometer Orbit',
    manufacturer: 'Thermo Fisher',
    model: 'Q-Exactive-HF',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['ELECTRICAL', 'HIGH_PRESSURE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
  },
  {
    name: 'Flash chromatograph Summit',
    manufacturer: 'Biotage',
    model: 'Selekt',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['CHEMICAL_EXPOSURE', 'FIRE'],
    protectiveEquipment: ['SPLASH_GOGGLES', 'CHEMICAL_RESISTANT_GLOVES', 'LAB_COAT'],
    pictograms: ['FLAMMABLE', 'HARMFUL_IRRITANT'],
  },
  {
    name: 'pH meter Probe-7',
    manufacturer: 'Mettler Toledo',
    model: 'SevenExcellence',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
    pictograms: ['CORROSIVE'],
  },
  {
    name: 'Homogeniser Blitz',
    manufacturer: 'Bertin',
    model: 'Precellys-Evolution',
    category: 'MIXING_CENTRIFUGATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['MOVING_PARTS', 'NOISE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'HEARING_PROTECTION'],
  },
  {
    name: 'Spray dryer Aerosol',
    manufacturer: 'SP Scientific',
    model: 'B-290',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['HOT_SURFACE', 'ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES', 'LAB_COAT'],
  },
  {
    name: 'Confocal microscope Ember-C',
    manufacturer: 'Zeiss',
    model: 'LSM-980',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'HIGH',
    labRoomIndex: 3,
    hazards: ['LASER'],
    protectiveEquipment: ['LASER_SAFETY_EYEWEAR', 'LAB_COAT'],
  },
  {
    name: 'Tube furnace Cordillera',
    manufacturer: 'Carbolite',
    model: 'TF1-1200',
    category: 'HEATING_THERMAL',
    hazardLevel: 'HIGH',
    labRoomIndex: 0,
    hazards: ['HOT_SURFACE', 'ELECTRICAL'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'FACE_SHIELD'],
  },
  {
    name: 'Vacuum oven VacuTherm',
    manufacturer: 'Binder Vacuum',
    model: 'VD-115',
    category: 'PRESSURE_VACUUM',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['VACUUM', 'HOT_SURFACE'],
    protectiveEquipment: ['HEAT_RESISTANT_GLOVES', 'SAFETY_GLASSES'],
  },
  {
    name: 'Laminar flow cabinet Zephyr-L',
    manufacturer: 'Esco',
    model: 'Airstream-AC2',
    category: 'VENTILATION_CONTAINMENT',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['BIOLOGICAL'],
    protectiveEquipment: ['LAB_COAT', 'SAFETY_GLASSES'],
  },
  {
    name: 'Refrigerated circulator Frost',
    manufacturer: 'Lauda',
    model: 'Proline-RP-855',
    category: 'COOLING_CRYOGENIC',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 3,
    hazards: ['CRYOGENIC', 'ELECTRICAL'],
    protectiveEquipment: ['CRYOGENIC_GLOVES', 'SAFETY_GLASSES'],
  },
  {
    name: 'Powder dispenser AccuDose',
    manufacturer: 'Mettler Powder',
    model: 'XPR-Automatic',
    category: 'OTHER',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['ELECTRICAL'],
    protectiveEquipment: ['SAFETY_GLASSES'],
    pictograms: ['EXPLOSIVE'],
  },
  {
    name: 'Microwave digester Pulse',
    manufacturer: 'Anton Paar',
    model: 'Multiwave-5000',
    category: 'HEATING_THERMAL',
    hazardLevel: 'HIGH',
    labRoomIndex: 1,
    hazards: ['HOT_SURFACE', 'HIGH_PRESSURE', 'CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['FACE_SHIELD', 'CHEMICAL_RESISTANT_GLOVES', 'LAB_COAT'],
    pictograms: ['CORROSIVE', 'OXIDIZING'],
  },
  {
    name: 'Nitrogen generator Azote',
    manufacturer: 'Peak Scientific',
    model: 'Genius-XEvo',
    category: 'PRESSURE_VACUUM',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 2,
    hazards: ['HIGH_PRESSURE'],
    protectiveEquipment: ['SAFETY_GLASSES', 'CLOSED_TOE_SHOES'],
    pictograms: ['COMPRESSED_GAS'],
  },
  {
    name: 'Raman spectrometer Echo',
    manufacturer: 'Horiba',
    model: 'LabRAM-HR-Evolution',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'HIGH',
    labRoomIndex: 3,
    hazards: ['LASER'],
    protectiveEquipment: ['LASER_SAFETY_EYEWEAR'],
  },
  {
    name: 'Plate reader Lumina',
    manufacturer: 'BioTek',
    model: 'Synergy-H1',
    category: 'ANALYTICAL_SPECTROSCOPY',
    hazardLevel: 'LOW',
    labRoomIndex: 0,
    hazards: ['UV_RADIATION'],
    protectiveEquipment: ['UV_PROTECTIVE_EYEWEAR', 'LAB_COAT'],
  },
  {
    name: 'Solvent recycler Cleano',
    manufacturer: 'PureSolv',
    model: 'SR-200',
    category: 'SEPARATION_EVAPORATION',
    hazardLevel: 'MEDIUM',
    labRoomIndex: 1,
    hazards: ['FIRE', 'CHEMICAL_EXPOSURE'],
    protectiveEquipment: ['FLAME_RESISTANT_LAB_COAT', 'SPLASH_GOGGLES', 'RESPIRATOR'],
    pictograms: ['FLAMMABLE', 'ENVIRONMENTAL_HAZARD'],
  },
];

/** The first seeded page's name; used for the idempotent skip check. */
export const FIRST_SEED_NAME = SEED_PAGES[0]!.name;

/**
 * One timed-search case (S06.4 AC3): a text that matches exactly one seeded page (name,
 * manufacturer or model, any case), so other specs' pages in the same database do not collide.
 */
export type TimedSearch = {
  text: string;
  expectedName: string;
};

/**
 * The 20 searches for the M1/M2 timed test: mix of name words, manufacturers, models and upper
 * case; each hits exactly one of {@link SEED_PAGES}.
 */
export const TIMED_SEARCHES: readonly TimedSearch[] = [
  { text: 'Magellan', expectedName: 'NMR spectrometer Magellan' },
  { text: 'Sartorius', expectedName: 'Analytical balance XA' },
  { text: '5425-R', expectedName: 'Benchtop centrifuge Atlas' },
  { text: 'JULABO', expectedName: 'Cryostat chiller Polar' },
  { text: 'Helios', expectedName: 'UV crosslinker Helios' },
  { text: 'Vacuubrand', expectedName: 'Vacuum pump Delta' },
  { text: 'Obis-488', expectedName: 'Diode laser aligner Orion' },
  { text: 'Secuflow', expectedName: 'Fume cupboard Horizon' },
  { text: 'Agilent', expectedName: 'HPLC system Cascade' },
  { text: 'D8-Advance', expectedName: 'X-ray diffractometer Prisma' },
  { text: 'RETSCH', expectedName: 'Ball mill pulveriser Titan' },
  { text: 'Aurora', expectedName: 'Biosafety cabinet Aurora' },
  { text: 'Nabertherm', expectedName: 'Muffle furnace Ember' },
  { text: 'Q700', expectedName: 'Sonicator disruptor Nimbus' },
  { text: 'SYSTEC', expectedName: 'Autoclave steriliser Vulcan' },
  { text: 'Lyophil', expectedName: 'Freeze dryer Lyophil' },
  { text: 'Shimadzu', expectedName: 'GC-MS detector Zephyr' },
  { text: 'Milli-Q-IQ-7000', expectedName: 'Water purification Milli' },
  { text: 'HEI-TORQUE', expectedName: 'Overhead stirrer Vortex-X' },
  { text: 'Waldner', expectedName: 'Fume cupboard Horizon' },
];

type LabRoom = { id: string; code: string; name: string };

type PublishedSafetyPage = {
  slug: string;
  page: {
    content: {
      name: string;
      manufacturer: string | null;
      model: string | null;
      category: string;
      hazardLevel: string;
      hazards: { type: string }[];
      noSignificantHazards: boolean;
      protectiveEquipment: { item: string }[];
      standardLabAttireOnly: boolean;
      pictograms: string[];
      labRoomId: string;
    };
    labRoom: LabRoom;
  };
};

/** True when the first seeded page is already published (idempotent skip). */
export async function seedAlreadyPresent(api?: APIRequestContext): Promise<boolean> {
  const context = api ?? (await newApiContext());
  const owned = api === undefined;
  try {
    const listed = await context.get('/api/instruments', {
      params: { q: FIRST_SEED_NAME },
    });
    await expectOk(listed, `Looking up seeded page "${FIRST_SEED_NAME}"`);
    const { items } = (await listed.json()) as { items: { name: string }[] };
    return items.some((item) => item.name === FIRST_SEED_NAME);
  } finally {
    if (owned) await context.dispose();
  }
}

/** A fixed seed account (`@labsafe.test`) that the setup admin approves. */
export type SeedAccount = { name: string; email: string; password: string };

/**
 * Creates the seed contributor `account` if needed (sign-up + setup-admin approve), or logs in
 * when the account already exists from a previous partial run. Also used by the assistant seed.
 */
export async function seedContributorApi(
  account: SeedAccount = SEED_CONTRIBUTOR,
): Promise<APIRequestContext> {
  const contributor = await newApiContext();
  const login = await contributor.post('/api/auth/login', {
    data: { email: account.email, password: account.password },
  });
  if (login.ok()) {
    return contributor;
  }

  const signUp = await contributor.post('/api/auth/signup', { data: { ...account } });
  await expectOk(signUp, `Signing up seed contributor ${account.email}`);
  const { id } = (await signUp.json()) as { id: string };

  const admin = await setupAdminApi();
  try {
    await expectOk(
      await admin.post(`/api/admin/users/${id}/approve`, { data: {} }),
      `Approving seed contributor ${account.email}`,
    );
  } finally {
    await admin.dispose();
  }
  return contributor;
}

async function publishSeedPage(
  contributor: APIRequestContext,
  jpeg: Buffer,
  labRooms: LabRoom[],
  page: SeedPage,
): Promise<void> {
  const room = labRooms[page.labRoomIndex];
  if (!room) {
    throw new Error(
      `Seed page "${page.name}" needs lab room index ${page.labRoomIndex}, but only ${labRooms.length} rooms exist.`,
    );
  }

  const upload = await contributor.post('/api/photos', {
    multipart: {
      photo: { name: 'instrument-photo.jpg', mimeType: 'image/jpeg', buffer: jpeg },
    },
  });
  if (!upload.ok()) {
    throw new Error(
      `Seeding "${page.name}" failed uploading the photo: ${upload.status()} ${await upload.text()}`,
    );
  }
  const { id: photoId } = (await upload.json()) as { id: string };

  const options: ApiPageOptions = {
    manufacturer: page.manufacturer,
    model: page.model,
    category: page.category,
    hazardLevel: page.hazardLevel,
    labRoomId: room.id,
    hazards: page.hazards,
    protectiveEquipment: page.protectiveEquipment,
    pictograms: page.pictograms,
    noSignificantHazards: page.noSignificantHazards,
    standardLabAttireOnly: page.standardLabAttireOnly,
  };

  const submitted = await contributor.post('/api/submissions', {
    data: pageContent(page.name, photoId, room.id, options),
  });
  if (!submitted.ok()) {
    throw new Error(
      `Seeding "${page.name}" failed submitting: ${submitted.status()} ${await submitted.text()}`,
    );
  }
  const { id: submissionId } = (await submitted.json()) as { id: string };

  try {
    await approveThroughApi(submissionId);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Seeding "${page.name}" failed approving: ${detail}`, { cause: error });
  }
}

/**
 * Ensures the 50 seed pages are published on the test app at `TEST_BASE_URL`. Idempotent: if the
 * first page is already found by search, returns without changing anything. Failures name the page
 * and the HTTP status.
 */
export async function seedSearchPages(): Promise<void> {
  if (!TEST_BASE_URL.includes('localhost:4100')) {
    throw new Error(`Search seed refuses to run against ${TEST_BASE_URL}; only the test copy.`);
  }

  const probe = await newApiContext();
  try {
    if (await seedAlreadyPresent(probe)) {
      return;
    }
  } finally {
    await probe.dispose();
  }

  const jpeg = await readFile(SEED_INSTRUMENT_JPEG);
  const contributor = await seedContributorApi();
  try {
    const lists = await contributor.get('/api/meta/lists');
    await expectOk(lists, 'Loading lab rooms for the search seed');
    const { labRooms } = (await lists.json()) as { labRooms: LabRoom[] };
    if (labRooms.length === 0) {
      throw new Error('The test database has no lab room.');
    }

    for (const page of SEED_PAGES) {
      await publishSeedPage(contributor, jpeg, labRooms, page);
    }
  } finally {
    await contributor.dispose();
  }
}

/** Coverage sets the seed must hit (AC1); used by the setup checks. */
export function seedCoverageTargets() {
  return {
    categories: [...CATEGORIES],
    hazardTypes: [...HAZARD_TYPES],
    protectiveEquipment: [...PROTECTIVE_EQUIPMENT],
    pictograms: [...PICTOGRAMS],
    hazardLevels: [...HAZARD_LEVELS],
  };
}

/**
 * Loads every seeded page through the public API and checks count, coverage and the bans on
 * "Rotary evaporator" / "Büchi".
 */
export async function assertSeedCoverage(api?: APIRequestContext): Promise<void> {
  const context = api ?? (await newApiContext());
  const owned = api === undefined;
  try {
    const listed = await context.get('/api/instruments');
    await expectOk(listed, 'Listing published instruments for seed coverage');
    const { items } = (await listed.json()) as { items: { name: string; slug: string }[] };
    const seeded = items.filter((item) => SEED_PAGES.some((page) => page.name === item.name));
    if (seeded.length < 50) {
      throw new Error(`Expected at least 50 seeded pages, found ${seeded.length}.`);
    }

    const categories = new Set<string>();
    const rooms = new Set<string>();
    const levels = new Set<string>();
    const hazards = new Set<string>();
    const ppe = new Set<string>();
    const pictograms = new Set<string>();
    let sawNoHazards = false;
    let sawAttireOnly = false;
    let sawPictograms = false;

    for (const item of seeded) {
      const response = await context.get(`/api/instruments/${item.slug}`);
      await expectOk(response, `Loading seeded page ${item.name}`);
      const body = (await response.json()) as PublishedSafetyPage;
      const content = body.page.content;

      if (/rotary evaporator/i.test(content.name)) {
        throw new Error(`Seeded page must not be named Rotary evaporator: ${content.name}`);
      }
      if (content.manufacturer !== null && /büchi|buchi/i.test(content.manufacturer)) {
        throw new Error(`Seeded page must not use Büchi: ${content.name}`);
      }
      if (!content.manufacturer || !content.model) {
        throw new Error(`Seeded page ${content.name} is missing manufacturer or model.`);
      }

      categories.add(content.category);
      rooms.add(body.page.labRoom.id);
      levels.add(content.hazardLevel);
      for (const hazard of content.hazards) hazards.add(hazard.type);
      for (const equipment of content.protectiveEquipment) ppe.add(equipment.item);
      for (const pictogram of content.pictograms) pictograms.add(pictogram);
      if (content.noSignificantHazards) sawNoHazards = true;
      if (content.standardLabAttireOnly) sawAttireOnly = true;
      if (content.pictograms.length > 0) sawPictograms = true;
    }

    const targets = seedCoverageTargets();
    for (const category of targets.categories) {
      if (!categories.has(category)) {
        throw new Error(`Seed coverage missing category ${category}.`);
      }
    }
    for (const hazard of targets.hazardTypes) {
      if (!hazards.has(hazard)) {
        throw new Error(`Seed coverage missing hazard type ${hazard}.`);
      }
    }
    for (const item of targets.protectiveEquipment) {
      if (!ppe.has(item)) {
        throw new Error(`Seed coverage missing protective equipment ${item}.`);
      }
    }
    for (const level of targets.hazardLevels) {
      if (!levels.has(level)) {
        throw new Error(`Seed coverage missing hazard level ${level}.`);
      }
    }
    if (rooms.size < 4) {
      throw new Error(`Seed coverage expected every lab room; found ${rooms.size}.`);
    }
    if (!sawNoHazards) {
      throw new Error('Seed coverage missing a "No significant hazards" page.');
    }
    if (!sawAttireOnly) {
      throw new Error('Seed coverage missing an attire-only page.');
    }
    if (!sawPictograms) {
      throw new Error('Seed coverage missing pages with GHS pictograms.');
    }
  } finally {
    if (owned) await context.dispose();
  }
}
