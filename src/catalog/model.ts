export interface Watch {
  ref: string;
  brand: string;
  name: string;
  specs: Record<string, string>;
  sources: { label: string; url: string }[];
}

export const source = (label: string, url: string) => ({ label, url });

// Dimensions in millimetres. Numeric ratings are metres and hours respectively.
// Keep the maker's language for other ratings (e.g. 10 bar or splash resistant).
export interface Details {
  diameter: number;
  thickness: number;
  movement: string;
  water: number | string;
  reserve?: number | string;
  length?: number;
  lugs?: number;
  weight?: number;
  crystal?: string;
}

export function round(data: Details) {
  const { diameter, thickness, movement, water, reserve, length, lugs, weight, crystal } = data;
  const specs: Watch['specs'] = { Diameter: diameter + ' mm', Thickness: thickness + ' mm' };
  if (length) specs['Lug to lug'] = length + ' mm';
  specs.Movement = movement;
  specs['Water resistance'] = typeof water === 'number' ? water + ' m' : water;
  if (reserve) specs['Power reserve'] = typeof reserve === 'number' ? reserve + ' h' : reserve;
  if (lugs) specs['Lug width'] = lugs + ' mm';
  if (weight) specs.Weight = weight + ' g';
  if (crystal) specs.Crystal = crystal;
  return specs;
}
