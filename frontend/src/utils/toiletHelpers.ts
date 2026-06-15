export interface AmenityInfo {
  icon: string;
  label: string;
  value: string;
}

/**
 * Parses gender availability tags.
 */
export function parseGenderInfo(tags: Record<string, string> | null): {
  male: boolean;
  female: boolean;
  unisex: boolean;
} {
  if (!tags) {
    return { male: true, female: true, unisex: true }; // standard default fallback
  }

  const unisex = tags.unisex === "yes" || tags["toilets:unisex"] === "yes" || tags.unisex === "true";
  const male = tags.male === "yes" || unisex || tags.male === "true";
  const female = tags.female === "yes" || unisex || tags.female === "true";

  const hasGenderTags = "male" in tags || "female" in tags || "unisex" in tags || "toilets:unisex" in tags;
  if (!hasGenderTags) {
    // If no tags specified, standard public toilets are general public
    return { male: true, female: true, unisex: false };
  }

  return { male, female, unisex };
}

/**
 * Parse spatial tags to gather all useful specifications/amenities.
 */
export function getToiletAmenities(tags: Record<string, string> | null): AmenityInfo[] {
  const amenities: AmenityInfo[] = [];
  if (!tags) return amenities;

  // 1. Fee Specifics / Charge
  if (tags.charge) {
    amenities.push({
      icon: "💵",
      label: "Charge Cost",
      value: tags.charge,
    });
  }

  // 2. Diaper / Baby Change
  const babyChange = tags.baby_change === "yes" || tags.changing_table === "yes" || tags.diaper === "yes" || tags["toilets:baby_change"] === "yes";
  if (babyChange) {
    amenities.push({
      icon: "👶",
      label: "Baby Change Station",
      value: "Available",
    });
  }

  // 3. Handwashing / Sinks
  const handwashing = tags.handwashing === "yes" || tags.sink === "yes" || tags["toilets:handwashing"] === "yes";
  if (handwashing) {
    amenities.push({
      icon: "🧼",
      label: "Handwashing Basin",
      value: "Available",
    });
  }

  // 4. Toilet Paper
  if (tags.toilet_paper === "yes") {
    amenities.push({
      icon: "🧻",
      label: "Toilet Paper",
      value: "Provided",
    });
  } else if (tags.toilet_paper === "no") {
    amenities.push({
      icon: "🧻",
      label: "Toilet Paper",
      value: "Not Provided",
    });
  }

  // 5. Soap
  if (tags.soap === "yes") {
    amenities.push({
      icon: "🧴",
      label: "Soap",
      value: "Provided",
    });
  }

  // 6. Access limits
  if (tags.access) {
    amenities.push({
      icon: "🔑",
      label: "Access",
      value: tags.access.charAt(0).toUpperCase() + tags.access.slice(1),
    });
  }

  // 7. Disposal type
  const disposal = tags["toilets:disposal"] || tags.disposal;
  if (disposal) {
    amenities.push({
      icon: "🚽",
      label: "Disposal System",
      value: disposal.charAt(0).toUpperCase() + disposal.slice(1),
    });
  }

  // 8. Drinking Water nearby
  if (tags.drinking_water === "yes") {
    amenities.push({
      icon: "🚰",
      label: "Drinking Water",
      value: "Available Nearby",
    });
  }

  // 9. Hot water
  if (tags.hot_water === "yes") {
    amenities.push({
      icon: "🔥",
      label: "Hot Water",
      value: "Available",
    });
  }

  // 10. Operator
  if (tags.operator) {
    amenities.push({
      icon: "🏢",
      label: "Operator",
      value: tags.operator,
    });
  }

  // 11. Description/Notes
  if (tags.description) {
    amenities.push({
      icon: "📝",
      label: "Notes",
      value: tags.description,
    });
  }

  return amenities;
}
