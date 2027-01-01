import type { PublishedSafetyPage } from '@labsafe/shared';
import { describe, expect, it } from 'vitest';
import { toSafetyPageText } from '../../../../src/modules/assistant/safety-page-text';

const PHOTO_ID = '0b9a4c1e-5d2f-4f6a-9c3b-7e8d1a2b3c4d';
const ROOM_ID = '6f1e2d3c-4b5a-4968-8776-655443322110';

function page(
  overrides: Partial<PublishedSafetyPage['page']['content']> = {},
): PublishedSafetyPage {
  return {
    slug: 'hot-plate-stirrer-rhine',
    page: {
      content: {
        name: 'Hot plate stirrer Rhine',
        photoId: PHOTO_ID,
        manufacturer: 'IKA',
        model: 'RCT basic',
        category: 'HEATING_THERMAL',
        labRoomId: ROOM_ID,
        description: 'Heats and stirs liquids in flasks.',
        responsibleName: 'Dr. Sara Lab',
        responsibleContact: 'sara@lab.test',
        hazardLevel: 'MEDIUM',
        trainingRequired: true,
        trainingGivenBy: 'Dr. Lee',
        hazards: [
          { type: 'HOT_SURFACE', note: 'The plate reaches 300 °C.' },
          { type: 'ELECTRICAL', note: 'Spills near the socket.' },
        ],
        noSignificantHazards: false,
        pictograms: ['FLAMMABLE', 'CORROSIVE'],
        protectiveEquipment: [
          { item: 'HEAT_RESISTANT_GLOVES', note: 'Leather, to the wrist.' },
          { item: 'SAFETY_GLASSES', note: null },
        ],
        standardLabAttireOnly: false,
        beforeUse: 'Check the cable.',
        safeOperation: 'Never leave it unattended.',
        doNot: 'Do NOT heat flammable solvents.',
        emergency: 'Switch off at the wall.',
        emergencyPhone: '112',
        emergencyEquipment: {
          EYEWASH: { kind: 'LOCATION', location: 'Next to the door' },
          SAFETY_SHOWER: { kind: 'NOT_APPLICABLE' },
          FIRE_EXTINGUISHER: { kind: 'LOCATION', location: 'Left of the fume hood' },
          SPILL_KIT: { kind: 'LOCATION', location: 'Under the sink' },
          FIRST_AID_KIT: { kind: 'LOCATION', location: 'On the wall' },
          EMERGENCY_STOP: { kind: 'NOT_APPLICABLE' },
        },
        ...overrides,
      },
      labRoom: { id: ROOM_ID, code: 'LAB-1.02', name: 'Organic chemistry lab' },
      lastApproved: { at: '2026-12-01T09:30:00.000Z', approverName: 'Anna Approver' },
    },
  };
}

describe('toSafetyPageText', () => {
  it('S07.1 AC4 has every section of the page with the PRD labels, in page order', () => {
    expect(toSafetyPageText(page())).toBe(
      [
        'Safety page: hot-plate-stirrer-rhine',
        'Name: Hot plate stirrer Rhine',
        'Manufacturer: IKA',
        'Model: RCT basic',
        'Category: Heating & thermal',
        'Lab room: Organic chemistry lab (LAB-1.02)',
        'Short description: Heats and stirs liquids in flasks.',
        'Hazard level: Medium',
        'Training required before first use: Yes, given by Dr. Lee',
        'Hazards:',
        '- Hot surface / heat: The plate reaches 300 °C.',
        '- Electrical: Spills near the socket.',
        'GHS pictograms: Flammable, Corrosive',
        'Protective equipment (PPE):',
        '- Heat-resistant gloves: Leather, to the wrist.',
        '- Safety glasses',
        'Before use: Check the cable.',
        'Safe operation: Never leave it unattended.',
        'Do NOT: Do NOT heat flammable solvents.',
        'Emergency & first aid: Switch off at the wall.',
        'Emergency phone number: 112',
        'Nearest emergency equipment:',
        '- Eyewash: Next to the door',
        '- Safety shower: not applicable',
        '- Fire extinguisher: Left of the fume hood',
        '- Spill kit: Under the sink',
        '- First-aid kit: On the wall',
        '- Emergency stop: not applicable',
        'Responsible person: Dr. Sara Lab (sara@lab.test)',
      ].join('\n'),
    );
  });

  it('S07.1 AC4 says "No significant hazards", "standard lab attire only", no training and no pictograms', () => {
    const text = toSafetyPageText(
      page({
        hazardLevel: 'LOW',
        trainingRequired: false,
        trainingGivenBy: null,
        hazards: [],
        noSignificantHazards: true,
        pictograms: [],
        protectiveEquipment: [],
        standardLabAttireOnly: true,
        manufacturer: null,
        model: null,
      }),
    );

    expect(text).toContain('\nHazards: No significant hazards\n');
    expect(text).toContain('\nProtective equipment (PPE): standard lab attire only\n');
    expect(text).toContain('\nTraining required before first use: No\n');
    expect(text).toContain('\nGHS pictograms: none\n');
    expect(text).toContain('\nManufacturer: not given\n');
    expect(text).toContain('\nModel: not given\n');
    expect(text).toContain('\nHazard level: Low\n');
  });

  it('S07.1 AC4 never has the approver, the approval date, a photo id or a lab room id', () => {
    const text = toSafetyPageText(page());

    expect(text).not.toContain('Anna Approver');
    expect(text).not.toContain('2026-12-01');
    expect(text).not.toContain(PHOTO_ID);
    expect(text).not.toContain(ROOM_ID);
    expect(text).not.toMatch(/approv|version|photo/i);
  });
});
