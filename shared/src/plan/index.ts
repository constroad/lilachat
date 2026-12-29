/**
 * The plan viewer's share of `@lilachat/shared` (José 29/12), alone: the APK's WebView page is built against this
 * (`web/vite.plan.config.ts`), so it does not carry the rest of the package.
 */
export * from './planModel.js';
export * from './planUnits.js';
export * from './planDetail.js';
export * from './planCamera.js';
export * from './planHits.js';
export * from './planColors.js';
export * from './planMeasure.js';
export * from './planBridge.js';
export * from './planLoad.js';
export { CAD_PLAN_TEXT, OFFICE_PDF_TEXT } from '../officeDocs.js';
