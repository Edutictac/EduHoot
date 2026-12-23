# Sistema de logging del servidor

*Afegit: 10-11-2026; fase 2 (alertes per correu): 22-12-2026.* Este
document resumix què es va afegir, per què, i com funcionen les alertes
per correu.

## Índex

- [Motivació](#motivació)
- [Què s'ha afegit](#què-sha-afegit)
- [Esdeveniments que ja es registren](#esdeveniments-que-ja-es-registren)
  - [Què es queda només en la consola](#què-es-queda-només-en-la-consola)
- [Configuració](#configuració)
- [Fase 2: alertes per correu](#fase-2-alertes-per-correu)

## Motivació

Fins ara, depurar una partida després del fet era impossible: tot el
logging eren `console.log`/`console.error` solts, sense persistència
(només stdout del contenidor, perdut si ningú mirava
`docker compose logs` en eixe moment). Es va detectar en viu arrel del
cas de jugadors duplicats a la pantalla de l'amfitrió, jugant des de
stage (vore l'historial d'issues del projecte).

## Què s'ha afegit

- **Llibreria**: Winston, amb eixida a consola (igual que abans) + un
  *transport* propi que persistix cada entrada a MongoDB.
- **Persistència circular**: col·lecció `appLogs`, creada com a
  **capped** (mida fixa en bytes, sobreescriu sola les entrades més
  antigues). Mida per defecte: 10MB. Té un índex per data
  (`createdAt_desc`: `createdAt` i `_id` descendents) perquè el visor
  porte els més recents sense llegir ni ordenar tota la col·lecció; es
  crea en arrancar, després d'assegurar la col·lecció capped, i també
  sobre una `appLogs` que ja existia. La cerca de text lliure no el pot
  usar i seguix recorrent-la sencera.
- **Configuració en calent**: nivell mínim de log i mida de la
  col·lecció, guardats en una col·lecció `appSettings` i editables
  sense redesplegar, des del propi visor o per API
  (`GET`/`POST /api/admin/settings/logging`).
- **Visor web**: `/admin/logs` (app de Vue, com `/admin/stats`,
  protegit amb rol `admin`), amb filtres per nivell, `tag` (filtra en
  triar-lo) i text lliure (cerca a `message`, `tag` i `meta`). Mostra els
  100 més recents; si n'hi ha més, ho avisa i «Cargar más» porta els 100
  següents (`GET /api/admin/logs?before=…&beforeId=…`, la data i l'`_id`
  de l'última fila; la resposta du `hasMore`).
- **Descàrrega**: botons CSV i NDJSON al visor
  (`GET /api/admin/logs/export`), amb els mateixos filtres, per a
  analitzar els logs fora de l'aplicació.
- **Cas especial `uncaughtException`**: el *transport* normal no
  bloqueja el servidor (escriu en segon pla), però ahí el procés es
  tanca just després de l'error; eixe log concret s'intenta persistir
  amb un marge curt abans d'eixir, perquè no es perga.

## Esdeveniments que ja es registren

Abans només hi havia 3 punts de log (`logGames`, sense persistència).
Ara es registren explícitament, entre altres:

- Creació, inici i fi de partida (`host-join`, `game-start`,
  `game-end`).
- Unió, reconnexió i eixida de jugador (`player-join`,
  `player-rejoin`, `player-rejoin-stale` quan es reutilitza una fila
  pel nom perquè el token no va resoldre, `player-leave`).
- Errors no controlats de cada mòdul (sockets, rutes, Express,
  `uncaughtException`/`unhandledRejection`). Els errors de les rutes van
  amb el tag `route-error`, la ruta, el mètode, el `reqId`, la pila i,
  en el camp `op`, l'operació (`get-quiz`, `authentik-auth`…).
- Errors dels serveis: connexió i índexs de MongoDB (`mongo-connect`,
  `mongo-indexes`), inici de sessió amb Authentik i Google
  (`authentik-auth`, `google-auth`; un estat OIDC caducat o d'una altra
  pestanya és un avís, no un error), informes de partida en disc
  (`report-cache`, i el pas a pas en `debug`: `report-csv`), registre de
  partides (`game-history`), comptadors dels qüestionaris (`quiz-stats`),
  qüestionaris efímers (`ephemeral-quiz`), puntuacions de Solo
  (`solo-scores`) i de Commons (`commons-score`), còpia d'imatges
  externes (`image-mirror`, `mirror-*-images`) i configuració invàlida
  (`config`).

### Què es queda només en la consola

La consola del contenidor (`docker compose logs`) mostra totes les
entrades del logger amb el tag, l'operació i el missatge d'error; la pila
només es guarda en `appLogs`. Només escriuen directament en consola, i per
tant no arriben a `appLogs` ni a les alertes per correu:

- Els errors del mateix sistema de logs (`logger.js`, les alertes per
  correu i la creació de la col·lecció `appLogs`): passar-los pel logger
  podria provocar un bucle.
- El progrés de la connexió a MongoDB («Connecting…», «Connected…»), que
  porta l'URL; els errors de connexió sí que van al logger.
- «Server started», junt a l'esdeveniment `server-start` del logger.
- El token de restabliment de contrasenya, només en desenvolupament (en
  els altres entorns es registra `password-reset` sense token ni correu).
- La traça de l'`uncaughtException`, que a més es guarda directament en
  `appLogs` abans d'eixir.
- L'script de línia d'ordres `importCsv.js`.

Cada entrada guarda camps de correlació (`pin`, `hostId`, `playerId`,
`tag`) per a compatibilitat amb entrades anteriors; el visor busca a
`message`, `tag`, `meta` i el nom del quiz.

Els logs relacionats amb un quiz (creació, inici, fi, cancel·lació, entrada,
eixida i expulsió en partides; pujades de fitxers) guarden també `quizId` i
`quizName`: el nom del moment del log, que continua valent encara que el quiz
es canvie de nom o s'esborre. El botó **Ver** del visor mostra
«Cuestionario: Nom (id)». Als logs anteriors que només duen l'identificador
(`quizId` o `meta.newId`/`meta.id`), el servidor consulta el nom actual si el
quiz encara existix; si no, el visor mostra «id N (nombre no disponible)».
L'exportació CSV afig les columnes `quizId` i `quizName` al final.

## Configuració

| Paràmetre | Per defecte | On es canvia |
|---|---|---|
| Nivell mínim de log | `info` | `/admin/logs` o `POST /api/admin/settings/logging` |
| Mida de la col·lecció (circularitat) | 10MB | Mateix lloc; redimensiona en calent (`collMod`) |

## Fase 2: alertes per correu

Un *transport* més de Winston (`server/logging/mailAlerts.js`, amb
`nodemailer`) avisa per correu dels problemes del servidor:

- **ERROR**: correu al moment, com a màxim un per `tag` cada 15 minuts
  (per `tag` i operació o ruta, si en porta: tots els errors de ruta
  comparteixen `route-error`). Si es repetix dins d'eixe interval, en acabar-lo arriba
  un correu amb el recompte («Repetit N vegades des de…») i l'últim
  missatge, amb els camps i la pila. Si no es repetix, no n'arriba cap més.
- **WARN**: un resum diari en un sol correu, agrupat per `tag`, amb el
  recompte, la primera i l'última vegada i l'últim missatge de cada un.
  Ix a partir de les 7.00 (hora de Madrid) i cobrix des del resum anterior;
  si no hi ha hagut avisos, no s'envia. Es calcula a partir de `appLogs`,
  així que un reinici del servidor no fa perdre avisos (l'hora de l'últim
  resum es guarda en `appSettings`, camp `alertsLastDigestAt`).
- **`uncaughtException`**: s'intenta enviar el correu abans d'eixir, dins
  del mateix marge que la persistència del log (3 segons).

Cada correu porta l'entorn, la versió i la imatge, i l'enllaç a
`/admin/logs` si està definida `PUBLIC_BASE_URL`. Els textos dels correus
són en valencià.

### Activació

Només envia si el servidor té la variable `ALERT_MAIL_TO`; sense ella no
s'envia res, i així stage i desenvolupament no reben correus per error.

| Variable | Per defecte | Ús |
|---|---|---|
| `ALERT_MAIL_TO` | (cap) | Destinataris, separats per comes. Obligatòria per a activar les alertes. |
| `ALERT_MAIL_FROM` | `no-reply@edutictac.es` | Remitent. |
| `ALERT_SMTP_HOST` | `127.0.0.1` | Servidor de correu. |
| `ALERT_SMTP_PORT` | `25` | Port del servidor de correu. |
| `ALERT_DIGEST_HOUR` | `7` | Hora a partir de la qual ix el resum diari (0–23). |
| `ALERT_TIME_ZONE` | `Europe/Madrid` | Zona horària de l'hora del resum i de les dates dels correus. |

En producció, el contenidor va amb `network_mode: host` i envia al
servidor de correu del VPS (`127.0.0.1:25`, sense usuari ni contrasenya;
DKIM, SPF i DMARC ja configurats per a `edutictac.es`). Amb un servidor
local no es xifra la connexió.

### Configuració des de `/admin/logs`

Si `ALERT_MAIL_TO` està definida, la configuració té una segona fila:

- **Enviar alertes per correu**: activar o desactivar sense redesplegar.
- **Nivell de les alertes**: `error` (només errors, al moment) o `warn`
  (errors i resum diari d'avisos, el valor per defecte).
- **Destinataris** configurats en el servidor.
- **Enviar correu de prova**: comprova el servidor de correu sense
  provocar cap error (`POST /api/admin/settings/logging/test-alert`).

L'activació i el nivell es guarden en `appSettings` (`alertsEnabled`,
`alertsLevel`) i es llegixen i canvien amb
`GET`/`POST /api/admin/settings/logging`. Sense `ALERT_MAIL_TO`, la
pàgina només diu que les alertes no estan configurades.

### Límits

- El correu només rep el que es registra: amb el nivell mínim de log en
  `error`, els WARN no es guarden i no hi ha res a resumir.
- Si el procés cau del tot, el *transport* no pot avisar. D'això s'encarrega
  la comprovació de salut de l'actualitzador de producció, que avisa per
  Telegram (vore `PRODUCTION-AUTOMATIC.md`).
- Els errors d'enviament només van a la consola del contenidor: passar-los
  pel logger podria provocar un bucle d'alertes.
