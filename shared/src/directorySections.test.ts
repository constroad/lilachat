import { describe, expect, it } from 'vitest';
import type { ClientWorkspaceMember } from './workspaces.js';
import { directorySections, peopleInSpace } from './directorySections.js';

const person = (id: string, more: Partial<ClientWorkspaceMember> = {}): ClientWorkspaceMember => ({ id, name: id, role: 'member', status: 'active', ...more });

describe('directorySections', () => {
  it('by area, the biggest first, and last whoever has none', () => {
    const sections = directorySections([person('a', { area: 'Flota' }), person('b', { area: 'Obra' }), person('c'), person('d', { area: 'Obra' })]);
    expect(sections.map((section) => [section.title, section.rows.map((one) => one.id)])).toEqual([['Obra', ['b', 'd']], ['Flota', ['a']], ['Sin área', ['c']]]);
  });

  it('with no areas in the space, by role', () => {
    const sections = directorySections([person('a'), person('b', { role: 'owner' }), person('c', { role: 'guest' }), person('d', { role: 'admin' }), person('e')]);
    expect(sections.map((section) => [section.title, section.rows.map((one) => one.id)])).toEqual([['Dueño', ['b']], ['Administradores', ['d']], ['Miembros', ['a', 'e']], ['Invitados', ['c']]]);
  });

  it('nobody, no sections', () => {
    expect(directorySections([])).toEqual([]);
  });
});

describe('peopleInSpace', () => {
  it('the line under «Directorio»', () => {
    expect(peopleInSpace(48, 'CONSTROAD')).toBe('48 personas en CONSTROAD');
    expect(peopleInSpace(1, 'Test')).toBe('1 persona en Test');
  });
});
