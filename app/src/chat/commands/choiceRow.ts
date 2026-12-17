const ROW_HEIGHT = 60;
/** The name in two lines (or one and its detail) and the dates under it. */
const DATED_ROW_HEIGHT = 84;

/** The height of a row of the sheet: fixed, so the list knows where each one is; with dates it also grows with the phone's letter. */
export const choiceRowHeight = (dated: boolean, fontScale: number): number => (dated ? Math.ceil(DATED_ROW_HEIGHT * Math.max(1, fontScale)) : ROW_HEIGHT);
