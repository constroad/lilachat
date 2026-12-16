/** The rows of a checklist being written (prototype `pcheck`, 16/12): there is always an empty one at the end. Pure. */
export const NEW_CHECKLIST_TASKS: readonly string[] = ['', '', ''];

const withRoom = (tasks: string[], max: number): string[] => (tasks.length < max && (tasks.length === 0 || tasks[tasks.length - 1]!.trim()) ? [...tasks, ''] : tasks);

export const editDraftTask = (tasks: readonly string[], index: number, text: string, max: number): string[] =>
  withRoom(tasks.map((one, position) => (position === index ? text : one)), max);

/** One less always leaves room for another. */
export const removeDraftTask = (tasks: readonly string[], index: number): string[] => withRoom(tasks.filter((_, position) => position !== index), tasks.length + 1);

export const draftTaskHint = (index: number, total: number): string => (index === total - 1 ? 'Agregar tarea' : `Tarea ${index + 1}`);
