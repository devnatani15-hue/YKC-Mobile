import type { PickedMedia } from '../domain/composer';
import type { ReelProject } from '../domain/reel';

/** Hands a finished reel from the reel maker to the post composer, and keeps its clips so it can be edited again. */
const projects = new Map<string, ReelProject>();
let finished: PickedMedia | null = null;

export function deliverReel(media: PickedMedia, project: ReelProject) {
  projects.set(project.id, project);
  finished = media;
}
export function takeReel(): PickedMedia | null {
  const media = finished;
  finished = null;
  return media;
}
export const reelProject = (id: string | undefined) => (id ? projects.get(id) : undefined);
