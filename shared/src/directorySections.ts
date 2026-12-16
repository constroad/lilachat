import type { ClientWorkspaceMember, WorkspaceRole } from './workspaces.js';
import { directoryAreas } from './workspaceMembers.js';

/** How «Directorio» groups the people of a space (José 16/12, prototype `directorio`). PURE. */
const ROLE_SECTIONS: readonly { role: WorkspaceRole; title: string }[] = [
  { role: 'owner', title: 'Dueño' },
  { role: 'admin', title: 'Administradores' },
  { role: 'member', title: 'Miembros' },
  { role: 'guest', title: 'Invitados' },
];

export type DirectorySection = { key: string; title: string; rows: ClientWorkspaceMember[] };

/** A card per area, the biggest first, and last whoever has none; in a space that uses no areas, a card per role. */
export function directorySections(people: readonly ClientWorkspaceMember[]): DirectorySection[] {
  const areas = directoryAreas(people).flatMap(({ area }) => (area ? [area] : []));
  const sections = areas.length
    ? [...areas.map((area) => ({ key: `area:${area}`, title: area, rows: people.filter((one) => one.area === area) })), { key: 'no-area', title: 'Sin área', rows: people.filter((one) => !one.area) }]
    : ROLE_SECTIONS.map(({ role, title }) => ({ key: role, title, rows: people.filter((one) => one.role === role) }));
  return sections.filter((section) => section.rows.length > 0);
}

/** «48 personas en CONSTROAD», under the title. */
export const peopleInSpace = (people: number, spaceName: string): string => `${people} ${people === 1 ? 'persona' : 'personas'} en ${spaceName}`;
