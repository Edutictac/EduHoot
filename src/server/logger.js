const winston = require('winston');
const Transport = require('winston-transport');
const { getLogsCollection, getSettingsCollection } = require('./data/repositories');
const { createMailAlerts } = require('./logging/mailAlerts');

const LOG_LEVELS = ['error', 'warn', 'info', 'debug'];
const DEFAULT_LEVEL = 'info';

let cachedLevel = DEFAULT_LEVEL;
// Alertes per correu: només envien si hi ha ALERT_MAIL_TO (vore logging/mailAlerts.js).
const mailAlerts = createMailAlerts({ getLogsCollection, getSettingsCollection });

async function loadLevelFromSettings() {
  try {
    const settings = await getSettingsCollection();
    const doc = await settings.findOne({ _id: 'logging' });
    if (doc && LOG_LEVELS.includes(doc.level)) {
      cachedLevel = doc.level;
      logger.level = cachedLevel;
    }
  } catch (err) {
    // Si encara no hi ha connexió a Mongo a l'arrencada, es queda amb el
    // nivell per defecte fins que algú torne a cridar setLevel/reload.
    console.error('[logger] no s\'ha pogut llegir el nivell de appSettings', err && err.message ? err.message : err);
  }
}

// Escriu cada entrada com a document a la col·lecció capped `appLogs`
// (circularitat nativa de Mongo). No bloqueja el bucle d'events: els
// errors d'escriptura només es reporten a consola, mai trenquen la
// petició/esdeveniment que estava generant el log.
class MongoCappedTransport extends Transport {
  log(info, callback) {
    setImmediate(() => this.emit('logged', info));
    const { level, message, timestamp, tag, pin, hostId, playerId, quizId, quizName, ...meta } = info;
    const hasMeta = Object.keys(meta).length > 0;
    // Camp pla per a la busca de text lliure del visor (incloent-hi el
    // contingut de `meta`, p. ex. el nom de l'alumnat): un regex sobre un
    // objecte Mongo no funciona, així que es guarda ja concatenat.
    // hostId i playerId també es busquen en text lliure, perquè es puguen filtrar
    // escrivint-los al cercador del visor.
    const searchText = [message, tag, hostId, playerId, quizName, quizId, hasMeta ? JSON.stringify(meta) : ''].filter(Boolean).join(' ');
    getLogsCollection()
      .then((collection) => collection.insertOne({
        level,
        message,
        tag: tag || null,
        pin: pin || null,
        hostId: hostId || null,
        playerId: playerId || null,
        // Cuestionario al que se refiere el log (nombre guardado en el momento: sigue siendo válido aunque se renombre o borre).
        quizId: quizId !== undefined && quizId !== null && quizId !== '' ? String(quizId) : null,
        quizName: quizName || null,
        meta: hasMeta ? meta : null,
        searchText,
        createdAt: timestamp ? new Date(timestamp) : new Date()
      }))
      .catch((err) => {
        console.error('[logger] no s\'ha pogut persistir el log a Mongo', err && err.message ? err.message : err);
      });
    callback();
  }
}

const logger = winston.createLogger({
  level: cachedLevel,
  levels: winston.config.npm.levels,
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.errors({ stack: true })
  ),
  transports: [
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),
        winston.format.printf(({ level, message, timestamp, tag, op, error }) => {
          const tagPart = tag ? `[${tag}] ` : '';
          // L'operació i el missatge d'error també per stdout (`docker compose logs`); la pila només a appLogs.
          const opPart = op ? ` (${op})` : '';
          const errorPart = error && error !== message ? `: ${error}` : '';
          return `${timestamp} ${level}: ${tagPart}${message}${opPart}${errorPart}`;
        })
      )
    }),
    new MongoCappedTransport(),
    mailAlerts.transport
  ]
});

function setLevel(level) {
  if (!LOG_LEVELS.includes(level)) {
    throw new Error(`Nivell de log invàlid: ${level}`);
  }
  cachedLevel = level;
  logger.level = level;
}

// Campos del cuestionario de una partida para añadir al log: { quizId, quizName }.
function quizFields(game) {
  const data = game && game.gameData;
  if (!data) return {};
  const o = data.options || {};
  // Tipo de partida: «live» (en directo) o «selfPaced» (a su ritmo); en el lobby aún puede cambiar,
  // el definitivo es el de game-start. Los deberes tienen sus propios eventos (homework-*).
  return {
    quizId: data.gameid, quizName: data.quizName,
    gameMode: o.mode === 'selfPaced' ? 'selfPaced' : 'live',
    ghostMode: !!o.ghostMode,
    timeAttack: !!o.timeAttack,
    autoAdvanceSec: Number(o.autoAdvanceSec) || 0
  };
}

module.exports = {
  logger,
  quizFields,
  setLevel,
  reloadLevel: loadLevelFromSettings,
  mailAlerts,
  LOG_LEVELS,
  DEFAULT_LEVEL
};

loadLevelFromSettings();
mailAlerts.reload();
