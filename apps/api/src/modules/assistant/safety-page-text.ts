import {
  CATEGORIES,
  EMERGENCY_EQUIPMENT,
  HAZARD_LEVELS,
  HAZARD_PICTOGRAMS,
  HAZARD_TYPES,
  PROTECTIVE_EQUIPMENT,
  type PublishedSafetyPage,
} from '@labsafe/shared';

/** The PRD label of `value` in a fixed list, or the value itself if the list doesn't have it. */
function labelOf(list: readonly { value: string; label: string }[], value: string): string {
  return list.find((item) => item.value === value)?.label ?? value;
}

/**
 * A published page as compact text for the model (S07.1 AC4, E07 design "Data models"): every
 * section of the live version with the PRD's labels, from `page.content` and `labRoom` only.
 * `lastApproved` (approver and date), `photoId` and the lab room's id are left out, and there
 * is no contributor, review note or version in a `PublishedSafetyPage` to begin with. Pure.
 */
export function toSafetyPageText({ slug, page }: PublishedSafetyPage): string {
  const { content, labRoom } = page;
  const lines = [
    `Safety page: ${slug}`,
    `Name: ${content.name}`,
    `Manufacturer: ${content.manufacturer ?? 'not given'}`,
    `Model: ${content.model ?? 'not given'}`,
    `Category: ${labelOf(CATEGORIES, content.category)}`,
    `Lab room: ${labRoom.name} (${labRoom.code})`,
    `Short description: ${content.description}`,
    `Hazard level: ${labelOf(HAZARD_LEVELS, content.hazardLevel)}`,
    `Training required before first use: ${
      content.trainingRequired ? `Yes, given by ${content.trainingGivenBy ?? 'not given'}` : 'No'
    }`,
  ];

  if (content.noSignificantHazards || content.hazards.length === 0) {
    lines.push('Hazards: No significant hazards');
  } else {
    lines.push('Hazards:');
    for (const hazard of content.hazards) {
      lines.push(`- ${labelOf(HAZARD_TYPES, hazard.type)}: ${hazard.note}`);
    }
  }

  const pictograms = content.pictograms.map((pictogram) => labelOf(HAZARD_PICTOGRAMS, pictogram));
  lines.push(`GHS pictograms: ${pictograms.length === 0 ? 'none' : pictograms.join(', ')}`);

  if (content.standardLabAttireOnly || content.protectiveEquipment.length === 0) {
    lines.push('Protective equipment (PPE): standard lab attire only');
  } else {
    lines.push('Protective equipment (PPE):');
    for (const entry of content.protectiveEquipment) {
      const label = labelOf(PROTECTIVE_EQUIPMENT, entry.item);
      lines.push(entry.note === null ? `- ${label}` : `- ${label}: ${entry.note}`);
    }
  }

  lines.push(
    `Before use: ${content.beforeUse}`,
    `Safe operation: ${content.safeOperation}`,
    `Do NOT: ${content.doNot}`,
    `Emergency & first aid: ${content.emergency}`,
    `Emergency phone number: ${content.emergencyPhone}`,
    'Nearest emergency equipment:',
  );
  for (const { value, label } of EMERGENCY_EQUIPMENT) {
    const entry = content.emergencyEquipment[value];
    lines.push(`- ${label}: ${entry.kind === 'LOCATION' ? entry.location : 'not applicable'}`);
  }
  lines.push(`Responsible person: ${content.responsibleName} (${content.responsibleContact})`);

  return lines.join('\n');
}
