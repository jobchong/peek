import { decode, type Point } from './features';
import { scores } from './compare';
import { models, type VisualMatch } from './models';
import { templates } from './templates';

export type { VisualMatch };

let index: Point[][] | undefined;

// Return candidates only. A very similar photo can depict a different dial,
// bracelet or reference. No pixels are retained or sent outside this call.
export function similarWatches(data: ImageData): VisualMatch[] {
  index ??= models.map((model) => decode(templates[model.ref]));
  const values = scores(data, index);
  const threshold = Math.max(7, Math.max(...values) * 0.72);
  return models
    .map((model, i) => ({ model, score: values[i] }))
    .filter((match) => match.score >= threshold)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ model }) => ({ ...model }));
}
