/**
 * The forms asked one question per screen (José 16/12: the workers are older people who know little
 * about technology). A short list on purpose: every other form keeps its sheet. The fields, their options and their rules
 * come from the app's schema; here is only how Obrix asks for them. Words only, no values: nothing here is an answer.
 */

/** What a step draws its options with; the app and the web map it to their icon. */
export type StepIcon = 'owner' | 'material' | 'carrier' | 'quarry' | 'tank' | 'measure' | 'refill' | 'adjust' | 'plain';
/**
 * How a step is answered: `auto` by the kind of its field; `gauge` a photo with the number it shows; `voucher` a file
 * first; `card` several short fields read from it; `target` one of two lists (a service or a project).
 */
export type StepLook = 'auto' | 'gauge' | 'voucher' | 'card' | 'target';

export type StepPreset = {
  /** The fields of the schema it answers, in order. A step none of whose fields came is left out. */
  fields: readonly string[];
  question: string;
  label: string;
  look?: StepLook;
  icon?: StepIcon;
  /** The line and the icon of each option that the app sends without one. */
  options?: Readonly<Record<string, { sub: string; icon: StepIcon }>>;
  placeholder?: string;
  /** One-tap answers for what is typed. */
  quick?: readonly string[];
  /** Its answer goes when this other field changes: a material belongs to its owner. */
  dependsOn?: string;
  /** The app sends this field only after another answer reloads the form (`x-refresh`): its step waits for it. */
  arrivesLater?: boolean;
  /** What was used last goes first with this line, kept on the device. */
  recent?: string;
};

export type StepFormPreset = {
  title: string;
  steps: readonly StepPreset[];
  submit: string;
  /** Under the button: what happens next. */
  note: string;
  done: string;
  again: string;
  /** The last screen's other questions, by field. */
  review?: Readonly<Record<string, { label: string }>>;
};

export const SIGNING_FORM_ID = 'registrar_asistencia';

export const STEP_FORM_PRESETS: Readonly<Record<string, StepFormPreset>> = {
  registrar_recepcion_material: {
    title: 'Ingreso de material',
    submit: 'Registrar ingreso',
    note: 'La oficina lo valida con tus fotos',
    done: 'Ingreso registrado',
    again: 'Registrar otro',
    review: { fecha: { label: 'Fecha' }, nota: { label: 'N.º de guía u observación' } },
    steps: [
      { fields: ['duenoId'], question: '¿De quién es el material?', label: 'De', icon: 'owner' },
      { fields: ['materialId'], question: '¿Qué material llegó?', label: 'Material', icon: 'material', dependsOn: 'duenoId', arrivesLater: true },
      { fields: ['transportistaId'], question: '¿Quién lo trajo?', label: 'Transportista', icon: 'carrier', arrivesLater: true, recent: 'El último que usaste' },
      { fields: ['canteraId'], question: '¿De qué cantera vino?', label: 'Cantera', icon: 'quarry', arrivesLater: true, recent: 'La última que usaste' },
      { fields: ['fletero'], question: '¿Qué placa tiene el volquete?', label: 'Placa', placeholder: 'Placa o nombre del fletero', recent: 'Las últimas que usaste' },
      { fields: ['m3'], question: '¿Cuántos cubos llegaron?', label: 'Cubos', quick: ['15', '18', '20'] },
      { fields: ['fotos'], question: 'Toma foto de la carga', label: 'Fotos' },
    ],
  },
  registrar_medida_tanque: {
    title: 'Medir tanque',
    submit: 'Guardar medida',
    note: 'Se avisa al grupo de planta',
    done: 'Medida guardada',
    again: 'Registrar otra',
    review: { medidoEn: { label: 'Fecha y hora' } },
    steps: [
      { fields: ['tanqueId'], question: '¿Qué tanque mediste?', label: 'Tanque', icon: 'tank' },
      {
        fields: ['evento'],
        question: '¿Qué vas a registrar?',
        label: 'Motivo',
        options: {
          medida: { sub: 'Control de cuánto hay', icon: 'measure' },
          recarga: { sub: 'Llegó producto al tanque', icon: 'refill' },
          ajuste: { sub: 'Corregir una medida', icon: 'adjust' },
        },
      },
      { fields: ['fotos', 'nivelCm'], question: 'Toma foto de la wincha', label: 'Nivel', look: 'gauge' },
      { fields: ['nota'], question: '¿Cómo estaba el tanque?', label: 'Observación', placeholder: 'Escríbelo aquí', quick: ['Antes de producir', 'Después de producir', 'Llegó la cisterna'] },
    ],
  },
  registrar_pago: {
    title: 'Registrar un pago',
    submit: 'Registrar pago',
    note: 'Solo lo ven los administradores',
    done: 'Pago registrado',
    again: 'Registrar otro',
    review: { nota: { label: 'Nota' } },
    steps: [
      { fields: ['voucherUrl'], question: 'Primero, el voucher', label: 'Voucher', look: 'voucher' },
      { fields: ['monto', 'fecha', 'metodo', 'referencia'], question: 'Escribe los datos del pago', label: 'Monto', look: 'card' },
      { fields: ['servicioId', 'proyectoId'], question: '¿Qué están pagando?', label: 'Servicio', look: 'target' },
    ],
  },
};
