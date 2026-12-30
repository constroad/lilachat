import { buildStampedForwardRouter } from './stampedForward.js';
import { buildBootTraceRouter, watchSlowRequests } from './bootTraceRoute.js';
import { buildChatExportRouter } from './chatExportRoutes.js';
import { buildReadAllRouter } from './readAll.js';
import { buildLinkSortingRouter } from './linkSortingRoutes.js';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Express } from 'express';
import { buildHttpAuthClient, type AuthClient } from './authClient.js';
import { buildAuthRouter } from './authRoutes.js';
import { buildChatRouter } from './chatRoutes.js';
import { buildMediaRouter } from './mediaRoutes.js';
import { buildResumableUploads } from './mediaTus.js';
import { RESUMABLE_UPLOAD_PATH, WORK_MAP_STYLE } from '@lilachat/shared';
import { buildMediaLibraryRouter } from './mediaLibraryRoutes.js';
import { buildEventRouter } from './eventRoutes.js';
import { buildPendientesRouter } from './pendientesRoutes.js';
import { buildPushRouter } from './pushRoutes.js';
import { buildBackupRouter } from './backupRoutes.js';
import { buildAssistantRouter } from './assistantRoutes.js';
import { buildVoiceRouter, type VoiceDeps } from './voiceRoutes.js';

import { buildCrashRouter } from './crashRoutes.js';
import { buildWorkspaceRouter } from './workspaceRoutes.js';
import { buildEmailInviteRouter } from './workspaceInviteRoutes.js';
import { buildContactRouter } from './contactRoutes.js';
import { buildKeyRouter } from './keyRoutes.js';
import { buildCallRouter } from './callRoutes.js';
import { buildMeRouter } from './meRoutes.js';
import { buildAccountDeletionRouter } from './accountDeletionRoutes.js';
import { buildBlockedRouter } from './blockedContacts.js';
import { buildReportRouter } from './reportRoutes.js';
import { buildChatListsRouter } from './chatListRoutes.js';
import { buildCallLinksRouter } from './callLinks.js';
import { buildBirthdaysRouter } from './birthdays.js';
import { buildProfileRouter } from './profileRoutes.js';
import { buildAdminRouter } from './adminRoutes.js';
import { buildQueueRouter } from './queueRoutes.js';
import { buildGifRouter, type GiphyFetchers } from './gifRoutes.js';
import { buildRespaldoRouter } from './respaldoRoutes.js';
import type { MediaUploader } from './mediaClient.js';
import { buildVistaPreviaRouter, type TraerVistaPrevia } from './vistaPreviaRoutes.js';
import { traerVistaPrevia } from './traerVistaPrevia.js';
import { buildRecordatoriosDeGrupoRouter } from './recordatoriosDeGrupo.js';
import { cabecerasDeSeguridad } from './cabecerasDeSeguridad.js';
import { montarServiceWorker } from './serviceWorker.js';
import { buildVincularRouters, type OpcionesDeVinculacion } from './vincularRoutes.js';
import { buildFijadosRouter } from './fijadosRoutes.js';
import { buildHiddenMessagesRouter } from './hiddenMessages.js';
import { buildDestacadosRouter } from './destacadosRoutes.js';
import { buildActivityRouter } from './activityRoutes.js';
import { buildFunRouter } from './funRoutes.js';
import { buildGroupPermissionsRouter } from './groupPermissionsRoutes.js';
import { buildRoutinesRouter } from './routinesRoutes.js';
import { buildDebtRouter } from './debtRoutes.js';
import { buildChecklistRouter } from './checklistRoutes.js';
import { buildWorkStageRouter } from './workStageRoutes.js';
import { buildWorkMapRouter } from './workMapRoutes.js';
import { buildPlaceRouter } from './placeSearch.js';
import { buildFieldConditionsRouter } from './fieldConditions.js';
import { buildTaskEvidenceRouter } from './taskEvidenceRoutes.js';
import { buildStickersRouter } from './stickersRoutes.js';
import { buildStickerLinkRouter, type StickerLinkRouterDeps } from './stickerLinkRoutes.js';
import type { StickerVoiceSpeaker } from './stickerVoice.js';
import { buildReenvioRouter } from './reenvioRoutes.js';
import { buildHilosRouter } from './hilosRoutes.js';
import { buildBotAppsRouter, buildBotRouter, buildBotSpacesRouter, buildOAuthRouter } from './bots/botRoutes.js';
import { buildBotFilesRouter, buildBotUserRouter } from './bots/botUserRoutes.js';
import { buildLilaChatRouter } from './bots/lilaChat.js';
import { buildProspectRouter } from './bots/prospectRoutes.js';
import { buildScheduleRouter } from './bots/botScheduleRoutes.js';
import { buildFileViewRouter } from './fileViewRoutes.js';
import { buildOfficePdfRouter } from './officePdfRoutes.js';
import { notifyEdited } from './reparto.js';
import { requireMinimumBuild, type MinimumSource } from './minimumVersion.js';
import type { GifConverter, MediaFetcher } from './animatedStickerRoutes.js';
import type { StickerSoundCutter, VideoStickerConverter } from './soundSticker.js';
import type { StickerVideoMaker } from './stickerVideo.js';
import { mountAppLinks } from './appLinks.js';
import { buildContactShareRouter } from './contactShareRoutes.js';
import { buildLocationShareRouter } from './locationShareRoutes.js';
import { buildStorageRouter } from './storageRoutes.js';
import { buildMediaServeRouter } from './mediaServeRoutes.js';
import { buildDrivePreviewRouter } from './drivePreview.js';
import { mediaDisk } from './mediaDisk.js';
import { buildOtaRouter } from './ota/otaRoutes.js';
import { otaCertificate } from './ota/otaCertificate.js';
import { missingVersionedFile, VERSIONED_FOLDERS } from './staleAssets.js';
import { releaseShaOfModule } from './releaseSha.js';
import { canonicalHostRedirect } from './canonicalHost.js';
import { isDbConnected } from './db.js';

const require = createRequire(import.meta.url);
const { version } = require('../package.json') as { version: string };
/** The deployed commit (Torre's release folder), null in development: `ota-publish` waits for it. */
const deployedSha = releaseShaOfModule(path.dirname(fileURLToPath(import.meta.url)));

/**
 * Dónde quedó el bundle de la web.
 *
 * Se buscan DOS rutas porque el árbol de desarrollo y el de una release no
 * tienen la misma forma: en desarrollo el server corre desde `server/dist` con
 * `web/dist` como hermano de `server/`; en la mini todo cuelga de
 * `current/`. Devuelve `null` sin ruido cuando no hay build —correr solo la API
 * es legítimo, y hacer fallar el arranque por eso dejaría el server abajo por
 * una pantalla que no siempre hace falta.
 */
function resolveWebDir(): string | null {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const candidates = [
    // El bundle vive en `<release>/dist/index.js`, así que la web está al lado.
    path.resolve(here, '../web/dist'),
    // Y estas dos por si se corre desde `server/dist` (build viejo o local).
    path.resolve(here, '../../web/dist'),
    path.resolve(here, '../../../web/dist'),
  ];
  return candidates.find((candidate) => existsSync(path.join(candidate, 'index.html'))) ?? null;
}

/** Dependencias inyectables: los tests pasan un constroad-auth falso. */
export type AppDeps = {
  authClient?: AuthClient;
  mediaUploader?: MediaUploader;
  traerVistaPrevia?: TraerVistaPrevia;
  vinculacion?: OpcionesDeVinculacion;
  /** GIPHY's key and, in tests, fake requests (`gifRoutes.ts`). */
  giphy?: { apiKey?: string; fetchers?: GiphyFetchers };
  /** The minimum app build (LilaStore): below it, 426 (`minimumVersion.ts`). Without it, nothing is checked. */
  minimumBuild?: MinimumSource;
  /** In tests: the GIF converter and the media reader of the animated stickers (`animatedStickerRoutes.ts`). */
  /** Where the resumable pieces of chat files wait (`mediaTus.ts`); tests pass a folder of their own. */
  uploadDirectory?: string;
  /** Who writes what a voice note says: agentes (`agentesListen.ts`). */
  voice?: VoiceDeps;
  animatedStickers?: { convert?: GifConverter; fetchMedia?: MediaFetcher; fromVideo?: VideoStickerConverter; cutSound?: StickerSoundCutter; makeVideo?: StickerVideoMaker; readBytes?: (url: string) => Promise<Buffer | null>; speak?: StickerVoiceSpeaker };
  /** In tests: a fake yt-dlp/ffmpeg runner and a folder of their own (`stickerLinkRoutes.ts`). */
  stickerLinks?: StickerLinkRouterDeps;
};

/**
 * La app Express, separada del `listen` para poder testearla con supertest
 * sin abrir un puerto.
 *
 * El health lleva la IDENTIDAD del servicio: un health check contra un puerto
 * prueba que «alguien atiende ahí», no que sea Lilachat (`deploy-mini` §1).
 */
/**
 * The API's JSON is never cached nor revalidated (01/11): José's phone kept an
 * ETag'd copy of GET /api/workspaces, every request came back 304, and the copy
 * it read was empty, so his spaces never loaded. Files keep their own caching.
 */
function jsonWithoutCache(req: express.Request, res: express.Response, next: express.NextFunction): void {
  const send = res.json.bind(res);
  res.json = (body?: unknown) => {
    delete req.headers['if-none-match'];
    delete req.headers['if-modified-since'];
    res.setHeader('Cache-Control', 'no-store');
    return send(body);
  };
  next();
}

export function buildApp(deps: AppDeps = {}): Express {
  const app = express();
  // The framework is nobody's business (audit 15/12/2026).
  app.disable('x-powered-by');
  // A page opened on lilachat.constroad.com goes to obrix.constroad.com; the API stays (`canonicalHost.ts`).
  app.use(canonicalHostRedirect());
  // No ETag on the API's JSON: see `jsonWithoutCache`.
  app.set('etag', false);
  // OTA updates (agentes 25/10/2026): BEFORE the global JSON parser, because an asset can arrive as `application/json`
  // and the parser would swallow its body. Public for the phones, `OTA_PUBLISH_TOKEN` for the publisher.
  app.use('/api/ota', buildOtaRouter({ disk: mediaDisk, token: () => process.env.OTA_PUBLISH_TOKEN, certificate: otaCertificate, log: (line) => console.log(line) }));
  // A slow opening of the web, with or without a session (José 17/12): before the 1 MB parser, with its own of 1 KB.
  app.use('/api/boot-trace', buildBootTraceRouter());
  app.use(express.json({ limit: '1mb' }));
  app.use(watchSlowRequests);
  app.use('/api', jsonWithoutCache);

  // `db` says whether the base answers (power cut of 24/12/2026: up and green, but with no base).
  // Still a 200, like lilafotos: a base that is down is not a bad release, and a 503 would make Torre
  // roll back a deploy the base outage has nothing to do with.
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'lilachat-server', version, sha: deployedSha, db: isDbConnected() ? 'conectado' : 'desconectado' });
  });

  // The base map's style by address (José 30/12): MapLibre's offline pack only takes a URL, and reads the tiles and
  // the fonts to keep from it. Public and before the minimum-build gate: the native downloader sends no build.
  app.get('/api/work-map-style.json', (_req, res) => {
    res.status(200).json(WORK_MAP_STYLE);
  });

  if (deps.minimumBuild) app.use('/api', requireMinimumBuild(deps.minimumBuild));

  // Vincular por QR (W5): antes que `/api/auth`, que no conoce estas rutas.
  const vincular = buildVincularRouters(deps.vinculacion);
  app.use('/api/auth/vincular', vincular.web);
  app.use('/api/vinculos', vincular.telefono);
  app.use('/api/auth', buildAuthRouter(deps.authClient ?? buildHttpAuthClient()));
  // The bots API (`specs/BOTS-API.spec.md`): its own doors, before the chat routers.
  app.use('/api/oauth', buildOAuthRouter());
  app.use('/api/bots/apps', buildBotAppsRouter());
  app.use('/api/bots/spaces', buildBotSpacesRouter());
  app.use('/api/bots/files', buildBotFilesRouter());
  app.use('/api/bots', buildBotRouter(notifyEdited, deps.mediaUploader));
  app.use('/api', buildBotUserRouter());
  app.use('/api', buildLilaChatRouter());
  app.use('/api', buildProspectRouter());
  app.use('/api', buildScheduleRouter());
  app.use('/api', buildDestacadosRouter());
  app.use('/api', buildActivityRouter());
  app.use('/api', buildFunRouter());
  app.use('/api', buildGroupPermissionsRouter());
  app.use('/api', buildRoutinesRouter());
  app.use('/api', buildStickersRouter(deps.mediaUploader, deps.animatedStickers));
  app.use('/api', buildStickerLinkRouter(deps.stickerLinks));
  app.use('/api/chats', buildFileViewRouter());
  app.use('/api/chats', buildOfficePdfRouter(deps.mediaUploader));
  app.use('/api/chats', buildFijadosRouter());
  app.use('/api/chats', buildHiddenMessagesRouter());
  app.use('/api/chats', buildReenvioRouter());
  app.use('/api/chats', buildHilosRouter());
  app.use('/api/chats', buildContactShareRouter());
  app.use('/api/chats', buildLocationShareRouter());
  app.use('/api/chats', buildChatExportRouter());
  app.use('/api/chats', buildReadAllRouter());
  app.use('/api/chats', buildLinkSortingRouter());
  app.use('/api/chats', buildChatRouter(deps.mediaUploader));
  // José 12/11: the new camera's shots bound for a Portal ticket are stamped here first.
  app.use('/api/stamped-forward', buildStampedForwardRouter());
  // Chat files in resumable pieces (José 30/11), before the other media routes.
  const resumableUploads = buildResumableUploads({ directory: deps.uploadDirectory });
  app.use(RESUMABLE_UPLOAD_PATH, resumableUploads.router);
  app.use('/api/media', buildMediaLibraryRouter());
  app.use('/api/media', buildMediaRouter(deps.mediaUploader, resumableUploads));
  app.use('/api/gifs', buildGifRouter({ apiKey: deps.giphy?.apiKey ?? process.env.GIPHY_API_KEY, fetchers: deps.giphy?.fetchers, uploader: deps.mediaUploader }));
  app.use('/api/agenda', buildRecordatoriosDeGrupoRouter(deps.mediaUploader));
  app.use('/api/agenda', buildPendientesRouter());
  app.use('/api/agenda', buildQueueRouter());
  app.use('/api/agenda', buildEventRouter());
  app.use('/api/agenda', buildWorkStageRouter());
  app.use('/api/service-work-map', buildWorkMapRouter());
  app.use('/api/places', buildPlaceRouter());
  app.use('/api/field-conditions', buildFieldConditionsRouter());
  app.use('/api/agenda', buildTaskEvidenceRouter());
  app.use('/api/agenda', buildChecklistRouter());
  app.use('/api/debts', buildDebtRouter());
  app.use('/api/push', buildPushRouter());
  app.use('/api/backup', buildBackupRouter());
  app.use('/api/assistant', buildAssistantRouter());
  app.use('/api/voice', buildVoiceRouter(deps.voice));
  // Sin sesión: una app que revienta al arrancar no llegó a tener una.
  app.use('/api/crash', buildCrashRouter());
  app.use('/api/contacts', buildContactRouter());
  app.use('/api/workspaces', buildEmailInviteRouter(deps.authClient ?? buildHttpAuthClient()));
  app.use('/api/workspaces', buildWorkspaceRouter(deps.mediaUploader));
  app.use('/api/keys', buildKeyRouter());
  app.use('/api/calls', buildCallRouter());
  app.use('/api/me', buildProfileRouter(deps.authClient ?? buildHttpAuthClient()));
  app.use('/api/me/blocked', buildBlockedRouter());
  app.use('/api/me/account-deletion', buildAccountDeletionRouter());
  app.use('/api/reports', buildReportRouter());
  app.use('/api/me', buildMeRouter(deps.mediaUploader));
  app.use('/api/me', buildStorageRouter());
  app.use('/api/chat-lists', buildChatListsRouter());
  app.use('/api', buildCallLinksRouter());
  app.use('/api', buildBirthdaysRouter());
  app.use('/api/respaldos', buildRespaldoRouter());
  app.use('/api/admin', buildAdminRouter());
  app.use('/api/enlaces', buildVistaPreviaRouter(deps.traerVistaPrevia ?? traerVistaPrevia));
  // Page 1 of a Drive PDF Portal left without a picture (José 30/12), ahead of the disk's own files.
  app.use('/media/drive-preview', buildDrivePreviewRouter({ disk: mediaDisk }));
  // Our own media (pending 82), before the web's catch-all.
  app.use('/media', buildMediaServeRouter(mediaDisk));

  // The join links open the app when it is installed (pending 47): Android reads this before the web.
  mountAppLinks(app);

  // ─── La web (F6) ─────────────────────────────────────────────────────────
  //
  // El mismo proceso sirve la API y el bundle: un origen, sin CORS que
  // configurar, sin cookies de terceros y UNA sola entrada en Torre.
  //
  // Va DESPUÉS de `/api` para que una ruta de API inexistente conteste 404 de
  // JSON y no el `index.html` —un 200 con HTML donde el cliente espera JSON es
  // el error más difícil de leer de todos.
  const webDir = resolveWebDir();
  if (webDir) {
    // CSP y compañía para todo lo que sirve la web (W0).
    app.use(/^(?!\/api\/).*/, cabecerasDeSeguridad);
    // El service worker (W4), sin extensión y sin caché.
    const indexHtml = readFileSync(path.join(webDir, 'index.html'), 'utf8');
    const plantillaDelSw = path.join(webDir, 'sw.js');
    if (existsSync(plantillaDelSw)) montarServiceWorker(app, { plantilla: readFileSync(plantillaDelSw, 'utf8'), indexHtml });
    app.use(
      express.static(webDir, {
        index: false,
        // Lo que tiene hash en el nombre no cambia nunca: se guarda un año.
        setHeaders: (res, archivo) => {
          // MediaPipe's wasm and the sticker packs carry their version in the folder: they never change either.
          const versioned = VERSIONED_FOLDERS.some((folder) => archivo.includes(`${path.sep}${folder}${path.sep}`));
          if (versioned) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        },
      })
    );
    app.use(missingVersionedFile);
    // Toda ruta que no sea API cae en el `index.html`: la SPA maneja su propio
    // ruteo y un refresco en cualquier URL tiene que seguir funcionando. Sin
    // caché: es el que apunta a los archivos de cada versión.
    app.get(/^(?!\/api\/).*/, (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(webDir, 'index.html'));
    });
  }

  /**
   * Un handler `async` que falla tiene que CONTESTAR.
   *
   * Express 4 no atrapa las promesas rechazadas: la petición queda sin
   * respuesta y el cliente espera para siempre. Con Mongo desconectado, cada
   * ruta que consulta la base dejaba el teléfono con el skeleton eterno —y en
   * el log solo aparecía «promesa sin manejar», que no le sirve a quien está
   * mirando la pantalla.
   *
   * Va DESPUÉS de las rutas y ANTES del 404, que es donde Express busca el
   * manejador de errores.
   */
  app.use(
    (
      error: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[lilachat] ruta falló:', error instanceof Error ? error.message : error);
      if (res.headersSent) return;
      res.status(500).json({ message: 'Algo falló de nuestro lado. Inténtalo de nuevo.' });
    }
  );

  // Errores genéricos, sin stack ni rutas internas (constroad-security §5).
  app.use((_req, res) => {
    res.status(404).json({ message: 'Not found' });
  });

  return app;
}
