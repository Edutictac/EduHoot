# Arquitectura d'EduHoot

Visió general: quines peces hi ha, què fa cada una i com encaixen. No entra
en el detall tècnic (esdeveniments, camps, fitxers) a propòsit.

## Contingut

- [Què és EduHoot](#què-és-eduhoot)
- [Les peces](#les-peces)
- [Com encaixen](#com-encaixen)
- [Els fluxos principals](#els-fluxos-principals)
- [Dades i identitat](#dades-i-identitat)
- [Entorns i desplegament](#entorns-i-desplegament)
- [Decisions de disseny](#decisions-de-disseny)
- [Límits coneguts](#límits-coneguts)

## Què és EduHoot

Una aplicació web de qüestionaris per a l'aula, en la línia de Kahoot, per a
professorat i alumnat de la xarxa EduTicTac. El professorat crea (o importa)
qüestionaris i els juga en directe amb l'alumnat; l'alumnat no necessita compte:
entra amb un PIN, un nom i una icona. També hi ha mode individual (Solo), mode
per a 2–4 jugadors en una sola pantalla, partides «Al seu ritme» i deures amb
data límit.

## Les peces

| Peça | Què fa | On viu |
| --- | --- | --- |
| **Client web** | Totes les pantalles (biblioteca i editor, sala del professorat, joc de l'alumnat, Solo, multijugador, administració). JavaScript amb Vue 3, servit tal qual, sense *bundler*. | `src/public/` |
| **Servidor** | Un únic procés Node amb Express (API HTTP) i Socket.IO (temps real). | `src/server/` |
| **MongoDB** | Única persistència: qüestionaris, comptes, puntuacions de Solo, deures, valoracions, logs i configuració. | servei extern al procés |
| **Compte EduTicTac (Commons + Authentik)** | Identitat del professorat (OIDC). Fora d'EduHoot; EduHoot només la consumix. | servei extern |
| **Imatge Docker i VPS** | L'aplicació empaquetada i desplegada per entorns. | GitHub Actions + VPS |
| **Proves** | Unitàries, d'integració i de navegador. | `src/test/` |

## Com encaixen

```text
        Professorat ──┐                         ┌── Alumnat (sense compte)
                      ▼                         ▼
              ┌──────────────────  Navegador (Vue 3) ──────────────────┐
              │  biblioteca/editor · sala · joc · Solo · administració │
              └───────────────┬──────────────────────┬─────────────────┘
                    HTTP (API REST)           Socket.IO (temps real)
              ┌───────────────┴──────────────────────┴─────────────────┐
              │   Servidor Node: rutes · serveis · esdeveniments       │
              └───────┬────────────────┬──────────────────┬────────────┘
                      ▼                ▼                  ▼
                  MongoDB       Compte EduTicTac      Memòria del procés
              (dades durables)   (OIDC, professorat)  (partides en directe
                                                       i sessions HTTP)
```

El servidor té tres capes: les **rutes** (HTTP) i els **esdeveniments** de
Socket.IO reben les peticions; els **serveis** tenen la lògica (permisos,
puntuació, informes, exportacions); la capa **de dades** és l'únic lloc que
parla amb MongoDB. El client no conté regles de negoci importants: el servidor
decidix qui pot què i calcula la puntuació.

## Els fluxos principals

- **Partida en directe.** El professorat tria un qüestionari i obri una sala
  amb PIN i QR; l'alumnat s'hi unix; el professorat marca el ritme (manual o
  avanç automàtic) i el servidor reparteix les preguntes, recull les respostes,
  puntua i mostra el rànquing. En acabar es guarda un informe.
- **«Al seu ritme» i deures.** Cada alumne avança pel seu compte. En
  «Al seu ritme» la partida és d'una classe; els deures tenen codi, data límit i
  intents, i es poden fer després, sense el professorat connectat.
- **Crear, importar i exportar.** Els qüestionaris es creen a l'editor, amb el
  generador amb IA o important fitxers (CSV, XML de Moodle, GIFT) o un Kahoot
  públic. Es poden exportar a CSV, Moodle XML, PDF/DOCX/ODT, plantilla de paper
  i paquet SCORM.
- **Identitat i permisos.** El professorat entra amb el xip de compte
  d'EduTicTac; el servidor manté una sessió. Cada qüestionari és públic, per
  enllaç o privat, i només el propietari o l'administració el gestionen.
- **Solo.** Mode individual, fora de classe, amb rànquing visible.

## Dades i identitat

- **MongoDB** guarda el que ha de durar: qüestionaris, comptes de professorat,
  puntuacions de Solo, deures i intents, valoracions, logs (en una col·lecció
  circular) i la configuració editable en calent.
- **La memòria del procés** guarda el que és efímer: les partides en directe i
  les sessions HTTP.
- **Els informes de partida** es guarden en disc en acabar i caduquen (24 hores
  per defecte, configurable); els usuaris amb compte també els tenen 90 dies a
  «Partides».
- **L'alumnat** no té compte: el nom i la icona valen només per a la partida.

## Entorns i desplegament

Hi ha tres entorns: **desenvolupament** (local, amb Docker i un OIDC simulat),
**stage** (proves, amb la seua base de dades) i **producció**.

1. Es treballa a la branca `edu_development`.
2. Una etiqueta `stage-AAAA.MM.DD-N` construïx la imatge i la desplega a stage.
3. Un flux manual de producció promociona **la imatge que està a stage** (només
   des de `main`); el servidor la desplega quan no hi ha partides obertes.

Els distintius DEV i STAGE de les pàgines eviten confondre els entorns.

## Decisions de disseny

- **Sense *bundler* ni *build step* al client.** Menys peces i desplegament més
  simple; el preu és que els fitxers JS es carreguen solts i que algunes
  pantalles encara són grans.
- **Un sol procés Node.** Una partida en directe viu en memòria, així que no cal
  coordinar res entre instàncies; el preu és que no es pot escalar
  horitzontalment sense repensar-ho.
- **Alumnat sense compte.** Entrar és immediat i no es guarden dades
  personals; el preu és que no hi ha historial per alumne fora d'un deure.
- **Les regles viuen al servidor.** Permisos i puntuació no es poden saltar
  des del client.
- **Textos en nou idiomes**, amb el valencià com a variant pròpia (no català
  general) i un detector de formes catalanes sense equivalent valencià.

## Límits coneguts

- Un reinici del procés tanca les sessions i perd les partides en directe
  (les «Al seu ritme» amb compte sí que es recuperen).
- Els tres fitxers més grans del client (`multiplayer.js`, `quizCreator.js`,
  `hostGame.js`) encara no s'han repartit en mòduls.
- Els routers i els esdeveniments reben moltes dependències injectades; funciona,
  però és una complexitat que es podria simplificar.

El seguiment d'estos punts és a `ISSUES.md` (NT37, NT38 i NT39).
