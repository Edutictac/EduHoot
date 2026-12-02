# Guia: dockeritzar l'entorn de desenvolupament d'EduHoot

> **Nota:** `docker-compose.yml` i `Dockerfile.dev` ja existixen en el repositori i estan verificats d'extrem a extrem (vore secció corresponent). El `Dockerfile` de producció continua intacte i separat (usat per a construir la imatge, no per al desplegament real, que va per systemd+nginx).

## Índex

- [Objectiu](#objectiu)
- [Troballes del codi que condicionen el disseny](#troballes-del-codi-que-condicionen-el-disseny)
- [Enfocament general](#enfocament-general)
- [Fitxers creats](#fitxers-creats)
- [Per què estes decisions de disseny](#per-què-estes-decisions-de-disseny)
- [Alçar i parar l'entorn de desenvolupament](#alçar-i-parar-lentorn-de-desenvolupament)
- [Verificació d'extrem a extrem](#verificació-dextrem-a-extrem)
- [Pròxim pas: Pull Request](#pròxim-pas-pull-request)

## Objectiu

Alçar EduHoot en local amb una sola orde (`docker compose up`), sense haver d'instal·lar Node ni MongoDB a mà, i que en editar codi el servidor es recarregue sol.

## Troballes del codi que condicionen el disseny

- `src/server/server.js:2321` usa `HOST = process.env.HOST || '127.0.0.1'` i `server.listen(PORT, HOST, ...)`. Si el contenidor escolta en `127.0.0.1`, el mapatge de ports de Docker (`-p 3000:3000`) **no funciona** — cal forçar `HOST=0.0.0.0` dins del contenidor.
- `DB_NAME` està fixat a `'kahootDB'` (`server.js:232`), així que `MONGO_URL` no necessita incloure el nom de la base de dades.
- Les imatges dels quizzes van a un volum de Docker (`eduhoot_quiz_images`), muntat a `/var/lib/eduhoot/quiz-images` dins del contenidor i indicat amb `QUIZ_IMAGES_DIR` (vore `docker-compose.yml`). No es guarden dins de `src/`. Els logs (`src/logs/finished-session-reports`) es creen sols amb `fs.mkdirSync(..., { recursive: true })` dins de `server.js`; el `mkdir`/`chown` de l'`entrypoint.sh` de producció és només per a permisos d'un usuari no-root, no es necessita en desenvolupament.
- `src/package.json` no tenia scripts `start` ni `dev` (ja afegits, vore «Fitxers creats»).
- `.gitignore` no excloïa `.env` (només ho feia `.dockerignore`) — ja afegit.

## Enfocament general

- **`Dockerfile.dev` separat** del `Dockerfile` de producció (que continua intacte, usat només per a construir la imatge de producció).
- **`docker-compose.yml`** amb dos serveis: `mongo` (imatge oficial, amb volum anomenat per a persistència) i `app` (construït a partir de `Dockerfile.dev`).
- **Bind mount** de `src/` dins del contenidor `app`, amb un **volum anomenat a banda per a `node_modules`** (perquè el muntatge de l'amfitrió no esborre les dependències instal·lades en la imatge).
- El contenidor de desenvolupament funciona com **root** (sense l'usuari no-root ni l'`entrypoint.sh` de producció), per a evitar problemes de permisos per UID distint entre l'amfitrió i el contenidor. Acceptable perquè és un entorn local d'un sol desenvolupador.
- Recàrrega automàtica amb **`node --watch`** (natiu de Node, des de la 20), sense afegir `nodemon` com a dependència nova.

## Fitxers creats

### 1. `docker-compose.yml`

```yaml
services:
  mongo:
    image: mongo:7
    restart: unless-stopped
    volumes:
      - eduhoot_mongo_data:/data/db
    healthcheck:
      test: ["CMD", "mongosh", "--quiet", "--eval", "db.adminCommand('ping')"]
      interval: 10s
      timeout: 5s
      retries: 5

  app:
    build:
      context: .
      dockerfile: Dockerfile.dev
    depends_on:
      mongo:
        condition: service_healthy
    environment:
      - MONGO_URL=mongodb://mongo:27017/
      - HOST=0.0.0.0
      - PORT=3000
      - NODE_ENV=development
      - GOOGLE_CLIENT_ID=${GOOGLE_CLIENT_ID:-}
      - GOOGLE_CLIENT_SECRET=${GOOGLE_CLIENT_SECRET:-}
      - PUBLIC_BASE_URL=${PUBLIC_BASE_URL:-}
    ports:
      - "127.0.0.1:${APP_PORT:-3000}:3000"
    volumes:
      - ./src:/app
      - eduhoot_node_modules:/app/node_modules
    command: sh -c "npm install; npm run seed:dev; npm run dev"
    develop:
      watch:
        - action: rebuild
          path: ./src/package.json
        - action: rebuild
          path: ./src/package-lock.json

volumes:
  eduhoot_mongo_data:
  eduhoot_node_modules:
```

No es mapeja el port `27017` de Mongo a l'amfitrió per defecte (es pot descomentar) per a no xocar amb un Mongo natiu que ja tingues corrent segons el `README.md`.

El bloc `develop.watch` **no** és el mecanisme de recàrrega — eixe ja el
donen el bind mount (`./src:/app`) i `node --watch` (vore punt 3 més avall)
per al codi normal. Sense `develop.watch`, l'opció "w: Watch" del menú
interactiu de `docker compose up` avisa que "watch is not yet configured",
encara que tot funcione bé. El bloc només cobrix allò que el bind mount no
fa: si canvia `package.json`/`package-lock.json`, reconstruïx la imatge
(torna a executar `npm install` dins, en lloc de fer-ho només en arrancar)
i recrea el contenidor sense parar i tornar a alçar l'entorn a mà. Per a
activar-ho cal `docker compose watch` (o prémer `w` en `docker compose up`)
en una terminal a banda, mentres l'entorn ja està alçat.

### 2. `Dockerfile.dev`

```dockerfile
FROM node:24-alpine

LABEL org.opencontainers.image.title="EduHoot (dev)"

WORKDIR /app

COPY src/package.json src/package-lock.json ./
RUN npm install

COPY src/ ./

EXPOSE 3000

CMD ["npm", "run", "dev"]
```

`npm install` (no `npm ci`) per a instal·lar també les `devDependencies`. El `COPY src/ ./` final queda tapat pel bind mount en ús normal, però manté la imatge usable de forma autònoma si algun dia cal construir-la sense compose.

### 3. `src/package.json` — scripts afegits

```json
"scripts": {
  "start": "node server/server.js",
  "dev": "node --watch server/server.js",
  "test:i18n": "playwright test",
  "lint": "node scripts/lint.js",
  "normalize-tags": "node scripts/normalize-tags.js",
  "seed:dev": "node scripts/seed-dev-data.js",
  "unseed:dev": "node scripts/seed-dev-data.js --remove",
  "test": "node --test test/unit/*.test.js test/integration/*.test.js",
  "test:unit": "node --test test/unit/*.test.js",
  "test:integration": "node --test test/integration/*.test.js"
}
```

No cal tocar el `Dockerfile` de producció (pot continuar amb `CMD ["node", "server/server.js"]` tal qual).

### 4. `.env.example` + entrada en `.gitignore`

```
# Copia este fitxer a .env i omple només allò que necessites per a provar l'inici de sessió.
APP_PORT=3000
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
PUBLIC_BASE_URL=
```

Afegir `.env` a `.gitignore` (hui només està exclòs en `.dockerignore`) per a evitar que algú comitege credencials reals.

Per a saber com aconseguir `GOOGLE_CLIENT_ID`/`GOOGLE_CLIENT_SECRET` i què és `PUBLIC_BASE_URL`, vore la secció **"Accés amb Google"** del `README.md`. `APP_PORT` no requerix cap configuració externa: és només el port que `docker-compose.yml` mapeja a l'amfitrió (per defecte `3000`).

### 5. Punter en `README.md`

Afegir una línia en cada bloc d'"Inici ràpid" (valencià ~línia 17, castellà ~línia 83, English ~línia 189) apuntant a este document (o a un `DOCKER.md` final), per exemple en castellà:

> 5. Alternativa con Docker: consulta [DEV_DOCKER_SETUP.md](DEV_DOCKER_SETUP.md) para desarrollar sin instalar Node ni MongoDB localmente.

### 6. `src/scripts/seed-dev-data.js` — 5 qüestionaris i 5 usuaris de mostra

Script independent (mateix patró que `src/scripts/normalize-tags.js`: `MongoClient` propi, sense requerir `server.js`) que insereix 5 qüestionaris de mostra, tots amb `visibility: 'public'` (visibles a `/create/` sense necessitat de login), 5 preguntes cadascun, cobrint els 6 tipus de pregunta existents:

| Qüestionari | Tipus de pregunta |
|---|---|
| Cultura general | `quiz` i `multiple` barrejats |
| Música bàsica | `true-false` |
| Informàtica bàsica | `short-answer` |
| Matemàtiques ràpides | `numeric` (amb tolerància en la de pi) |
| Sondeig: hàbits d'estudi | `poll` (sense resposta correcta) |

També insereix **5 usuaris locals de prova** (email + contrasenya), per a provar l'accés amb rols sense haver de fer `/api/auth/bootstrap` a mà. Contrasenya compartida, només per a desenvolupament: **`exemple1234`**.

I **10 deures de prova** de l'admin `admin@exemple.local` (o l'usuari indicat amb `SEED_HOMEWORK_OWNER`), amb terminis diferents: 5 oberts (d'1 hora a 4 setmanes), 1 tancat a mà amb termini vigent i 4 vençuts, amb 1, 2, 3 o il·limitats intents i les quatre puntuacions. Cada un té entre 5 i 15 **alumnes simulats** (amb intents acabats, algun en curs o sense començar, i encerts variats), sempre els mateixos. Es veuen en `/create/homework/`; `npm run unseed:dev` els lleva amb el seu alumnat.

I **50 partides acabades** (entre 5 i 15 alumnes cada una, de modes en directe i a ritme propi, fins a 85 dies enrere) de l'admin, per a provar el paginador de `/create/partidas/`. Amb detall de resultats. `SEED_GAMES_OWNER` canvia el propietari; `npm run unseed:dev` les lleva.

| Email | Rol |
|---|---|
| `admin@exemple.local` | `admin` |
| `docent1@exemple.local` | `editor` |
| `docent2@exemple.local` | `editor` |
| `docent3@exemple.local` | `editor` |
| `docent4@exemple.local` | `editor` |

**Entrar com a docent en dev**: `/create/` ja no té formulari de contrasenya (l'únic accés és el xip d'EduTicTac amb Authentik). Per a usar estos usuaris, obri `http://localhost:3000/dev/login` (o fes clic al distintiu «Entorn: desenvolupament») i tria'n un; et porta a `/create/` amb la sessió iniciada. La pàgina només existix amb `NODE_ENV=development` (404 en stage i producció). Les maquetes de `/dev/` (p. ex. `/dev/correspondencia/`) també es veuen en stage, però només amb una sessió de rol admin (401 sense sessió, 403 si no és admin); en producció, 404.

**Maquetes en `/dev/`**: tot `/dev/` (també `/dev/login`) només existix en desenvolupament. La prova de concepte de la pregunta de correspondència està en `http://localhost:3000/dev/correspondencia/` (sense sessió). Si canvies `server.js`, reinicia el contenidor (`docker compose restart app`).

Les sessions viuen en memòria: cada vegada que `node --watch` reinicia el servidor (en guardar un fitxer) es tanquen totes, i cal tornar a passar per `/dev/login`.

**Authentik simulat**: `docker compose` alça també el servei `oidc` (`src/scripts/dev-oidc.js`, sense dependències), que fa d'Authentik en `http://localhost:8081` (`OIDC_PORT`). Des de `/dev/login`, «Entrar amb l'OIDC simulat» passa pel flux real (`/api/auth/authentik/start` → callback → rol per `groups`) i permet triar entre:

| Usuari | `groups` | Resultat |
|---|---|---|
| `admin@exemple.local`, `docent1..4@exemple.local` | `professorat` | Es vincula a l'usuari del seed i conserva el seu rol |
| `docent.nou@exemple.local` | `professorat` | Es crea un compte nou amb rol `editor` |
| `alumne@exemple.local` | `alumnat` | Rebutjat (`/create/?authentik=error`) |

Per a desactivar-lo, posa `AUTHENTIK_CLIENT_ID=` buit en `.env`. La primera vegada cal `docker compose up -d` (o parar i tornar a alçar) perquè es cree el servei `oidc` i `app` reba les variables noves.

- **Idempotent**: cada qüestionari i cada usuari porta un camp propi `devSeedKey` (`eduhoot-seed-demo-1`..`5` i `eduhoot-seed-user-1`..`5` respectivament); l'script només insereix els que encara no existisquen.
- **Reversible**: `node scripts/seed-dev-data.js --remove` (o `npm run unseed:dev`) esborra només els documents amb eixe marcador, mai cap altre qüestionari o usuari.
- **Salvaguarda de seguretat**: l'script es nega a executar-se si `NODE_ENV` no és exactament `development` (ja fixat a `docker-compose.yml`). Sense esta comprovació, executar `npm run seed:dev` per error contra una base de dades real crearia un usuari `admin@exemple.local` amb la contrasenya pública `exemple1234` i un hash compatible amb el login real.
- El `command` del servei `app` l'executa automàticament en cada arrancada (vore «Alçar i parar l'entorn de desenvolupament»).

## Per què estes decisions de disseny

- **Dockerfile separat en lloc de reutilitzar el de producció**: el de producció fixa `NODE_ENV=production` i fa `npm ci --omit=dev` (sense devDependencies), i usa `entrypoint.sh` amb un usuari no-root que generaria conflictes de permisos en fer bind-mount del codi de l'amfitrió amb un UID distint. Separar els Dockerfiles evita qualsevol risc sobre el flux de producció.
- **Root en el contenidor de desenvolupament**: és un entorn local d'un sol desenvolupador, sense exposició a la xarxa externa — el risc de seguretat és pràcticament nul. A canvi, s'evita el problema d'UID-mismatch. Compensació a tindre en compte: els fitxers que l'aplicació cree en calent en `src/public/uploads/quiz-images` i `src/logs/finished-session-reports` quedaran amb propietari `root` en l'amfitrió. Si cal netejar-los sense `sudo`:
  ```
  docker compose exec -u root app rm -rf /var/lib/eduhoot/quiz-images/* logs/finished-session-reports/*
  ```
  o recuperar la propietat amb:
  ```
  sudo chown -R $(id -u):$(id -g) src/public/uploads src/logs
  ```
- **`node --watch` en lloc de `nodemon`**: Node ho admet de forma nativa (des de la 20), evitant afegir una dependència nova només per a això. Pot imprimir un `ExperimentalWarning` per stderr; és inofensiu.
- **Volum anomenat per a `node_modules`**: el bind mount `./src:/app` tapa tot `/app`, inclòs el `node_modules` instal·lat durant la construcció de la imatge. Sense un volum anomenat a banda muntat sobre `/app/node_modules`, les dependències desapareixerien en arrancar el contenidor. Efecte colateral: la primera vegada que s'alça el contenidor, Docker crea `src/node_modules` com a directori buit propietat de `root` en l'amfitrió (punt de muntatge del volum). Si abans o després vols fer `npm install` directament en l'amfitrió (fora de Docker), cal eliminar-lo primer amb `sudo rmdir src/node_modules`.
- **`npm install` en cada arrancada del `command`**: eixe mateix volum és persistent entre arrancades, així que si canvies `package.json` i només fas `docker compose restart` (sense `--build`), el volum seguiria tenint les dependències antigues. Per això el `command` del servei `app` comença sempre amb `npm install` abans de sembrar i arrancar — ràpid quan no canvia res (només verifica l'arbre), i instal·la el que calga quan sí. Verificat: afegir una dependència a `package.json` i fer `docker compose restart app` (sense `--build`) ja la deixa disponible dins del contenidor.
- **`.env` només per a variables opcionals**: `MONGO_URL`, `HOST`, `PORT`, `NODE_ENV` van fixos en el compose perquè són necessaris sempre dins de la xarxa Docker. El `.env` en la raïl només servix perquè Compose substituïsca `${VAR}` dins del propi `docker-compose.yml` (no hi ha `dotenv` instal·lat, així que no el llig directament el procés de Node).

## Alçar i parar l'entorn de desenvolupament

Si acabes d'afegir el teu usuari al grup `docker`
(`sudo usermod -aG docker $USER`), cal tancar i tornar a obrir la sessió
(o fer `newgrp docker` en un terminal nou) perquè el canvi tinga efecte
abans d'executar `docker compose` sense `sudo`.

```bash
cp .env.example .env          # només la primera vegada, i omplir el que calga
```

**Per a alçar-ho:**

```bash
docker compose up --build     # primera vegada, o quan canvie Dockerfile.dev/package.json
docker compose up             # la resta de vegades (ja no cal --build)
docker compose up -d          # en segon pla, sense bloquejar el terminal
```

- Obri `http://localhost:3000/create/` — ja hi hauran 5 qüestionaris de
  mostra (es sembren sols en l'arrancada; vore «6. `src/scripts/seed-dev-data.js`»).
- Edita codi en `src/` amb normalitat: `node --watch` reinicia el servidor
  sol dins del contenidor.
- Si l'has alçat amb `-d`, veure els logs en viu amb `docker compose logs -f app`.

**Sembrar o desfer les dades de mostra manualment, amb el contenidor ja alçat:**

```bash
docker compose exec app npm run seed:dev      # torna a sembrar el que falte (idempotent)
docker compose exec app npm run unseed:dev    # esborra només els 5 qüestionaris de mostra
```

**Per a parar-ho:**

```bash
# Si l'has alçat en primer pla (sense -d): Ctrl+C

docker compose down           # para i elimina els contenidors, manté les dades de Mongo
docker compose down -v        # esborra també el volum de Mongo (torna a un estat net)
```

## Verificació d'extrem a extrem

1. `docker compose config` — valida la sintaxi i la resolució de variables.
2. `docker compose up --build` — comprovar en els logs `Server started on 0.0.0.0:3000`, la connexió a Mongo, i que `seed-dev-data` diu `Sembrats: 5`.
3. Obrir `http://localhost:3000/create/`, comprovar que ja apareixen els 5 qüestionaris de mostra, i crear-ne un de propi per a la prova.
4. `docker compose restart app` i comprovar als logs que ara diu `Sembrats: 0` (ja existien) i que `/create/` continua mostrant exactament els mateixos 5 de mostra més el propi (no duplicats).
5. `docker compose exec app npm run unseed:dev` i comprovar que els 5 de mostra desapareixen de `/create/` però el qüestionari propi continua ahí; `docker compose exec app npm run seed:dev` els torna a crear.
6. Editar `src/server/server.js` (p. ex. un `console.log` temporal) amb l'estiba alçada i veure en `docker compose logs -f app` que `node --watch` reinicia sol, sense necessitat de `--build`.
7. Pujar una imatge en crear un qüestionari i comprovar que apareix en el volum `/var/lib/eduhoot/quiz-images` (dins del contenidor).
8. `docker compose down -v` al finalitzar, per a netejar els volums de prova (això també esborra les imatges dels quizzes de dev).

## Pròxim pas: Pull Request

Una vegada el canvi funciona en l'entorn de desenvolupament i passa
`npm run lint` i `npm test` (vore [`TESTING.md`](../TESTING.md)), el pas
següent **no** és desplegar-ho directament: és obrir un Pull Request cap a
la branca `main` del repositori principal (`Edutictac/EduHoot`), perquè
algú el revise abans de fusionar-lo.

```bash
git push <el-teu-remot> <la-teua-branca>
gh pr create --repo Edutictac/EduHoot --base main \
  --head <el-teu-usuari>:<la-teua-branca> \
  --title "..." --body "..."
```

Una vegada fusionat a `main`, el següent pas del mateix camí (abans de
producció) és validar-ho en l'entorn de preproducció descrit en
[`STAGE-AUTOMATIC.md`](STAGE-AUTOMATIC.md).
