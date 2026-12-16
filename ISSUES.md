# Issues obertes a Edutictac/EduHoot

## Contingut

- [Llegenda d'abreviatures](#llegenda-dabreviatures)
- [Introducció](#introducció)
- [Obertes, per dificultat](#obertes-per-dificultat)
- [Incidències no trackejades (NT)](#incidències-no-trackejades-nt)
- [Llista de desitjos (W)](#llista-de-desitjos-w)
- [Popular Features (PF)](#popular-features-pf)
- [Pausada](#pausada)
- [Tancades](#tancades)

## Llegenda d'abreviatures

- **#n**: issue número n de GitHub (Edutictac/EduHoot).
- **NT**: incidència no trackejada en GitHub (NT1, NT2…).
- **W**: idea de la llista de desitjos (W1, W2…), sense issue de GitHub.
- **PF**: proposta pendent de `docs/POPULAR_FEATURES.md` (PF*n* = proposta número *n* d'eixe document, sense issue de GitHub).

## Introducció

**Pendent, per ordre de prioritat** (criteri: primer el que pot fer perdre dades o ja
afecta producció; després el que està en curs o és gran i demanat; després les millores
planejades; al final les idees sense data i les decisions de disseny). Detall de cada
element en la seua secció més avall.

1. **Publicar la 2.2.0 a producció** (ara a *stage*, etiqueta `stage-2026.12.12-1`): porta NT15, NT16, NT19, NT21 i la #39, l'editor redissenyat i la pantalla del quiz (W14, W17). NT19 ja està provada (F8). Cal canviar el «2.2.0 en preparació» de `WHATSNEW.md` quan es publique.
2. **#30**, el CSV d'exportació amb nom i etiquetes: ja es pot fer, producció està desplegada.
3. **W31**, diàlegs propis en lloc d'`alert()`/`confirm()` (**en curs**): el component i el creador de quizzes estan fets; falten uns 40 usos, començant per la biblioteca i els informes de l'amfitrió.
4. **W25**, progrés de cada participant en deures i partides (gran: toca deures, partides i «Al seu ritme»).
5. **W17** (falta la imatge destacada, que és **W6**) i **W18** (buscar preguntes en quizzes ja publicats).
6. **W19** (ordenació en els llistats) i **W20**–**W23**: opcions de joc i comentari de l'alumnat en el paquet SCORM, exportació a H5P i modes en directe com els de Wayground. Sense començar.
7. **W26** (generació de prompts amb Edutictac Prompt) i **W27** (partides en directe que continuen sense l'amfitrió, la part de W16 que queda).
8. **W32** (ordre de preguntes per alumne a «Al seu ritme»; risc mitjà pels informes) i, al final, **W30** (mode fantasma en deures; cal definir abans què és el servei). Prioritat baixa.
9. **NT11**, bonus per eficiència: primer cal decidir la fórmula i si puntua.
10. **NT13**, tornar a activar el test anul·lat de «Partides» quan s'estabilitze.
11. **Menors**: `obfuscateCsv` per columna, marca d'esborrat que no persistix, `mayTakeHost`
    en partides anònimes, límit de 20 caràcters en noms GVA, quarta revisió de Copilot.
12. **Popular Features (PF)** de `docs/POPULAR_FEATURES.md`, per fase del full de ruta, de la més baixa a la més alta. Detall en la secció «Popular Features (PF)»:
    - **Fase 2:** **PF4** (power-ups, sense «robar punts»), **PF6** (mode equips, amb variant «relay») i **PF17** (tipus de pregunta addicionals).
    - **Fase 3:** **PF1** (deures: falta l'entrada amb identitat de Commons) i **PF27** (mode presentació híbrid).
    - **Fase 4:** **PF10** (modes arcade), **PF19** (lliçons interactives) i **PF21** (Google Classroom).
    - **Aparcades** (sense data; es revisaran més avant): **PF2**, **PF5**, **PF8**, **PF9**, **PF14**, **PF16** i **PF32**.
13. **Idees sense data** (W): **W10** (fins a 6 opcions de resposta), **W12** (pujar imatges a les preguntes; vore la idea en estudi), **W13** (més cançons), **W5** (opcions per jugador o grup), **W1** (temes visuals, «per a més endavant») i **W2** (revisió de disseny i usabilitat).
14. **#12, #15 i #10** (metadades, PIN duplicat, vocabulari d'etiquetes) i **#9**, pausada
    fins que es confirme quin endpoint és el contracte real. Cap és urgent.

Ja fetes i fora de la llista: W3, W4, W7, W9, W11, W14, W15, W16, W24, W28 i W29; W8 descartada.

*Creat: 2026-11-03.* L'issue #2 ("Pendents de desenvolupament, traspàs a
@eduardomillan") agrupava 8 punts distints. Es va revisar cada punt contra
l'estat real del codi (no contra el que deia l'issue) i es va trossejar:
el punt 8 ja estava fet (tancat com a #4), i la resta es van separar en
issues individuals (#5–#12). #2 està tancada amb comentaris que enllacen
a totes.

## Obertes, per dificultat

| # | Títol | Dificultat | Per què |
|---|---|---|---|
| [#12](https://github.com/Edutictac/EduHoot/issues/12) | (Opcional) Backfill de metadades (`language`/`license`) | Mitjana, no és codi | Fer un script de revisió (dry-run) és fàcil. Saber el valor real de cada qüestionari existent és faena de dades/revisió manual, no d'enginyeria. |
| [#15](https://github.com/Edutictac/EduHoot/issues/15) | El PIN podria duplicar-se en un futur mode "assigned" persistent | No urgent, nota de disseny | Sorgida en analitzar la #14: hui el PIN mai es duplica perquè la comprovació i el registre són síncrons, en memòria i en un únic procés (sense `await` pel mig). Si algun dia es persistix un mode "assigned" en BD, la comprovació passaria a ser asíncrona i obriria un forat check-then-insert. Comentaris afegits (2026-11-04) amb dades de referència: Kahoot i Wayground usen codis de 8 xifres (90 milions de combinacions) front a les 90.000 de les 5 xifres actuals; taula de combinacions per a 5–8 xifres. No hi ha faena a fer ara, només cal recordar-ho (índex únic a Mongo + reintent, i valorar ampliar xifres) quan es dissenye eixe mode. |
| [#30](https://github.com/Edutictac/EduHoot/issues/30) | El CSV d'exportació de preguntes no porta el nom, la data ni les etiquetes | Fàcil. **Aparcada fins després del pròxim desplegament a producció** | Falta: línies de comentari al principi (`# nom:`, `# exportat:`, `# etiquetes:`) i que `importCsv.js` se les salte i en recupere el nom i les etiquetes. S'espera a producció perquè una instal·lació antiga no entendria eixes línies. Estat: feta ja la part del nom del fitxer amb data i hora (`<slug>-AAAAMMDD-HHMMSS.csv`). Creada 2026-11-13 (abans estava en "Altres, no trackejades"). |
| [#10](https://github.com/Edutictac/EduHoot/issues/10) | Vocabulari controlat d'etiquetes (`subject`/`stage`) | La més difícil | Única que exigix decidir un esquema abans d'escriure codi. Afecta model de dades, UI de creació, filtres (`solo-library.js` i similars) i el mapatge heurístic de Commons que es vol substituir. |
| [#40-3](https://github.com/Edutictac/EduHoot/issues/40) | `newQuiz` en producció (2.1.0) perd `language`, `license` i `description` | Fàcil, només confirmar | Corregit en el commit `422b7df` (NT33, `hostEvents.js`), en stage des de `stage-2026.12.11-1` i dins de la 2.2.0; el cobrix `test/integration/newQuiz.test.js`. Producció continua en 2.1.0 (2026-12-16): es tanca quan, publicada la 2.2.0, un quiz nou creat des del creador conserve idioma, llicència i descripció. Les metadades perdudes no es poden recuperar (el servidor no les guardava enlloc): dels 31 quizzes públics creats des de l'1 de novembre, 22 no en tenen cap, però no es pot saber quants són per este error. Es deixa per a la #12. |
| [#40-9](https://github.com/Edutictac/EduHoot/issues/40) | Capçaleres dels CSV d'informe de partida i de deures sempre en castellà | Fàcil, **pendent de decisió de sasogu** | Comentat per sasogu. No sols les capçaleres: també `RESUMEN FINAL` i els valors fixos (`correcta`/`incorrecta`/`parcial`, `si`/`no`). Afecta quatre descàrregues: informe de partida en Partides, informe en acabar la partida, informe de deure i intents de deure. El CSV de cada partida es guarda tal qual i el servidor el torna a llegir (`reportResults.js`, `reportEdit.js`, que busquen `RESUMEN FINAL` i `preguntaNumero`), així que no es pot traduir en generar-lo. Opcions (2026-12-16): **A)** traduir només en descarregar (`?lang=`), sense canviar el que es guarda; sense idioma, castellà com ara. **B)** mantindre-les fixes en castellà i documentar-ho. Plantejat en la #40. |
| [#41-1](https://github.com/Edutictac/EduHoot/issues/41) | «quiz» en lloc de «qüestionari» en la interfície en valencià | Mitjana, molts textos | Conviuen les dues formes («Creador de quizzes», «Guardar quiz»… al costat de «Catàleg de qüestionaris»). Proposta de sasogu: «qüestionari» en totes les cadenes `va` i `ca`. Hi ha uns 100 textos amb «quiz» en `ca`/`va` repartits per `i18n-create.js`, `quizCreator.js`, `homeworkManage.js`, `listPageCommon.js`, `i18n-solo.js`, `i18n-host.js`, `catalogPrefs.js` i `partidasHistory.js`. |
| [#41-2](https://github.com/Edutictac/EduHoot/issues/41) | Dos noms per al mateix tipus de pregunta | Fàcil | Creador: «Ordenar» i «Cert / Fals» (`quizCreator.js`); generador IA: «Ordenació» i «Vertader / Fals» (`i18n-create.js`). Proposta: la mateixa forma en tots dos llocs, per exemple «Ordenació» i «Vertader / Fals». |
| [#41-4](https://github.com/Edutictac/EduHoot/issues/41) | Imperatiu i infinitiu barrejats en etiquetes del mateix tipus | Mitjana | «Mostra les preguntes» al costat de «Mostrar respostes»; «Inicia partida» i «Cancel·la la partida» al costat de «Acabar partida». Proposta: infinitiu per a les opcions i una sola forma per als botons d'acció. Cal un criteri i repassar totes les etiquetes. |
| [#41-5](https://github.com/Edutictac/EduHoot/issues/41) | Calcs: «amfitrió» i «Editar al creador» | Fàcil, **«amfitrió» pendent de decisió de sasogu** | «amfitrió» (calc de *host*) apareix en `i18n-host.js` i `i18n-player.js` («Esperant que l'amfitrió inicie la partida», «Reconnexió de l'amfitrió»…); proposta: «docent». «Editar al creador» (`i18n-create.js`) → «Editar en el creador» (fet el 2026-12-16). També «anfitrió», sense «m», en `hostSelfPaced.js`. Qui llança una partida pot ser un alumne o qualsevol persona registrada, i també es pot jugar sense compte, així que «docent» no sempre és exacte. Opcions plantejades en la #41 (2026-12-16): A) «docent», B) «qui dirigix la partida», C) reformular sense subjecte («Esperant que comence la partida»); preferència: C, i B on no es puga evitar. |

**Resum** (2026-11-13): resoltes i tancades #2, #4–#8, #11, #14, #16,
#17, #20–#29, #13. #9 pausada fins que es confirme quin endpoint és el
contracte real. Queden #30 (CSV amb nom i etiquetes, aparcada fins a producció), #12 (opcional, no és codi), #15 (nota de disseny futur) i
#10 (necessita debat de disseny abans de tocar codi).

**Idea en estudi, sense issue**: pujar una imatge (màx. 5 MB) per
pregunta. Estimació donada a l'usuari el 2026-11-13: GridFS en el
MongoDB actual, reducció en el navegador (~1600 px), ruta de pujada i
de servei amb caché, neteja d'òrfenes i revisar exportacions; unes 3
sessions. Pendent que l'usuari decidisca (qui pot pujar, quota).
Anàlisi d'estimació i alternatives feta en una conversa de disseny (sense document públic).

## Incidències no trackejades (NT)

- ✅ **NT1** En la pantalla de `/join.html` no hi havia enllaç «Volver». Resolt:
  era l'únic dels tres
  modes d'entrada (`/join`, `/solo/`, `/multiplayer/`) sense eixe
  enllaç, mateix patró de les altres dos pàgines (`href="/"`, clau
  d'i18n `back`). Verificat contra el contenidor de dev: calia
  `align-self: flex-start` perquè l'enllaç no isca centrat (el `body`
  d'`index.css` és flex) i xoque amb el distintiu d'entorn. El modal
  del PIN tapava eixe enllaç; ara té un botó «Cancel·la» que torna a la
  portada.

- ✅ **NT2** `/host/`: en canviar d'idioma, `i18n-host.js` substituïa qualsevol
  error visible del lobby pel missatge genèric. Corregit en el pas 3 del
  pilot de Vue.

- ✅ **NT3** `/multiplayer/`: l'ordre «Millor valorats» mostrava la clau
  `sortRating` i ordenava per partides jugades. Corregit.

- ✅ **NT4** `/multiplayer/`: un encert parcial en resposta múltiple sumava
  punts però el panell no deia res; ara mostra «Parcialment correcte»
  (amb la spec de Playwright de la pantalla). Es
  manté en la migració a Vue.

- ✅ **NT5** `/solo/` i «Jugar a l'aula» (`/player/game/`) ocupen tota la finestra visible, en PC i en mòbil, amb un marge petit. La mida la llig `viewport-fit.js` (`visualViewport`). Test: `test/browser/fullscreen.spec.js`.

- ✅ **NT6** Més temps per a les correspondències: +25, +50, +75 o
  +100 % (per defecte, +50 %). Es tria a la sala de l'amfitrió i durant la
  partida (s'aplica des de la pregunta següent); només ix si el qüestionari
  en té. Ho calcula el servidor (`questionTimeOf` en `scoring.js`), també
  per als punts. Sense commit; pendent de prova en stage.

- ✅ **NT7** Portada (`index`): en pantalles amples, els botons creixen
  en alt com a molt fins al doble d'un botó normal (`landing.css`). L'ample
  no s'ha limitat.

- ✅ **NT8** El títol del qüestionari ix ara en «Jugar a l'aula»: sala
  i partida de l'amfitrió i sala i partida de l'alumnat. Sense commit;
  pendent de prova en stage.

- ✅ **NT9** Sala de l'amfitrió: opcions reorganitzades en dos blocs
  (caselles i ajustos) i tooltip d'ajuda en totes les opcions i paràmetres,
  també en els controls de la partida. El títol del qüestionari ix en groc.
  Prova de concepte en `/dev/anfitrion/` (només amb `NODE_ENV=development`):
  compara dos agrupaments (A, el implementat; B, targetes per tema) i dos
  tipus d'ajuda (tooltip natiu i icona «?», que també va en mòbil i amb
  teclat). Decisió pendent: si es manté A o es passa a B, i si s'afig la
  icona «?» (el tooltip natiu no ix en mòbil). Sense commit.

- ✅ **NT10** Pantalla de mòbil: els botons de text passen a emoticones en finestres
  xicotetes (fins a 760 px d'ample o 520 px d'alt, també en PC i tauleta), per a
  guanyar espai. Fet en flashcards, resultats de Solo, jugador i amfitrió; el
  text queda com a títol i per a lectors de pantalla, i les confirmacions
  mantenen el text. Estil comú en `brand-unify.css` (`.mi-btn`, `data-ico`).
  Pendent: revisar visualment el joc de l'amfitrió i el del jugador en mòbil.

- ⏳ **NT11** Pantalla de deures, taula de puntuacions per alumne: ~~mostrar
  també el percentatge d'encert sobre 100~~ (fet, vore NT12). A més, calcular un bonus per
  eficiència (menys segons per encert). Pendent; sense decidir la fórmula del
  bonus ni si compta per a la puntuació.

- ✅ **NT12** Pantalles «Deures» (`/create/homework/`) i «Partides» (`/create/partidas/`):
  fer-les semblants en el detall. (1) Al detall d'una partida o d'un deure, el
  botó de tancar ha de ser el del detall de partida; per tant, al detall de
  deure, llevar l'enllaç «Deures» (ja està dalt). (2) Al detall d'una partida,
  no ha d'eixir la llista de «Partides» de baix. (3) Al detall de partida, en
  la classificació, mostrar el percentatge d'encert per participant. (4) Al
  detall de deure, per participant, mostrar el percentatge d'encerts.
  Fet: el detall de deure té el botó «Tancar» com el de partida (sense
  l'enllaç «Deures»), el detall de partida amaga la llista i el paginador, i tots dos
  mostren el percentatge d'encert per participant.

- ⏳ **NT13** Test anul·lat: `partidas.spec.js`, «Mis partidas: con muchas partidas, el paginador
  reparte las filas y la página no hace scroll». Fallava de manera intermitent en la suite completa
  (càrrega amb 4 workers) i passava sempre en repetir-lo sol. Anul·lat amb `test.skip`;
  tornar a activar-lo quan s'estabilitze (p. ex. esperant que el paginador automàtic acabe d'ajustar-se).

- ✅ **NT14** Deures i partides només per a editor i admin. `/create/homework/` i `/create/partidas/`
  es protegeixen al servidor (`server/services/teacherPages.js`): sense sessió van al login d'Authentik
  i tornen a la pantalla; amb un rol sense permís, 403. Sense sessió s'amaguen l'enllaç «Deures» i els
  botons 📚 d'assignar (l'enllaç «Partides» ja s'amagava). Les partides d'anònims ja no es guardaven
  (cal `ownerUserId`). Les pàgines s'han tret de la precàrrega del service worker. Pendent: provar-ho en stage.

- ✅ **NT15** Crear un qüestionari amb CSV des de `/create` posava el nom «ia»: el quadre de la IA
  (`uploadIa`) pujava el text com `ia.csv` i el servidor usava el nom del fitxer. Ara el quadre exigeix
  nom i almenys una etiqueta de nivell o tema (l'idioma no compta) i el fitxer porta el nom del quiz.
  Test a `create.spec.js`. Decidit: «Importar CSV» manté el nom opcional (si es deixa buit, el quiz pren el nom del fitxer).

- ✅ **NT16** Un CSV amb imatges per URL no les carregava. Causa: `sanitizeIaCsv`
  (`public/js/create-ia.js`) esborrava en silenci les URL `http(s)` de la columna `imagen` en el quadre
  de la IA (no el servidor ni la CSP). Ara hi ha la casella «Conservar imatges amb URL» (activa per
  defecte, recordada) i un avís amb el nombre d'imatges externes; si s'esborren, el text no es
  reescriu. Una URL amb `;` sense cometes ja no desplaça les columnes.

- ✅ **NT17** La pàgina 404 (`public/js/notfound.js`) ja té textos propis en tots els idiomes
  (es, va, ca, en, fr, de, it, pt, bg, ar). L'àrab usa el RTL de `languages.js`.

- ✅ **NT18** A «Partides» i «Deures», la casella d'administració «Mostra tots els usuaris» es recorda
  durant la sessió del navegador (`sessionStorage`, clau `eduhoot-show-all`) i és la mateixa en les dos
  pantalles: marcar-la en una la deixa marcada en l'altra i en recarregar (`listPageCommon.js`).

- ✅ **NT19** El drecer per a anar a `/admin` (`public/js/admin-shortcut.js`) ha de ser una tecla de funció, no
  Alt+Maj+A, que no funciona en diversos navegadors, que ja el tenen assignat. Per a la insígnia dev/stage es va usar F9
  (`public/js/env-badge.js`). Cal una tecla de funció lliure per defecte en els navegadors d'escriptori,
  per a accedir a `/admin`; si qui la prem no és admin, no passa res (sense `preventDefault`).
  Anàlisi prèvia (de memòria, **sense provar en navegadors reals**): ocupades F1 (ajuda), F3 (cercar),
  F4 (llista d'adreces en Windows), F5 (recarregar), F6 (barra d'adreces), F7 (navegació amb cursor en
  Firefox, Chrome i Edge), F10 (menú), F11 (pantalla completa) i F12 (eines de desenvolupament); F9, ja
  usada per la insígnia. Lliures: **F8** i **F2**. F8 només la usa el depurador de les eines de
  desenvolupament en pausa. **Recomanació: F8**, contigua a F9 i amb el mateix comportament en portàtils
  Mac (requerix Fn si les tecles són multimèdia); F2 com a alternativa. Abans de decidir, provar F8 en
  Chrome, Edge, Firefox i Safari (Windows, Linux i macOS) i en un portàtil amb Fn.
  Estat: implementat amb F8 i provat en navegadors.
  Fet: F8 va a `/admin` si la sessió és d'admin (també escrivint en un camp). Alt+Maj+A s'ha tret: F8 és l'únic drecer (decisió de l'usuari). Tests actualitzats en `admin-shortcut.spec.js`.

- ✅ **NT20** Opcions de noms a la sala de l'amfitrió (`public/host/index.html`, grup «Noms»: `opt-restrict-symbols` i `opt-restrict-numbers`). Les restriccions només tenen sentit quan l'alumnat escriu el seu nom. Regla: el grup és **visible** si i només si l'alumnat pot escriure el seu nom, és a dir, `!projectionOnly && nameMode === 'typed'` (en directe o en «Al seu ritme»). En la resta de combinacions (proyecció, o noms aleatoris) el grup queda **ocult i inactiu**: les restriccions no s'apliquen. Això vol dir que el servidor les ha d'ignorar (com ja fa amb noms aleatoris a `playerEvents.js`) i que el client no les envia ni les reactiva en tornar a mostrar-les sense que siga el cas. Deures: sempre hi ha nom escrit, així que les opcions «Sin símbolos» i «Sin números» es mostren al crear el deure; el servidor les aplica en validar el nom i el alumnat veu el nom filtrat mentre l'escriu. Estat: fet. El grup només es mostra amb `nameRulesActive` (`host.js`); amagat, el client envia «sense restriccions» i el servidor (`hostEvents.js`, en `setNameRules` i en iniciar) les ignora amb noms aleatoris o només proyecció. Les opcions marcades es recuperen en tornar a noms escrits. Test: `host-options-view.spec.js`.

- ✅ **NT21** Partida d'amfitrió anònim (sense sessió): l'informe CSV caducava a les 6 h i ningú ho deia.
  Fet: la caducitat passa a **24 h per defecte** i es configura (de 1 a 168 h) en «Preferències» de la
  biblioteca, només per a admins (`GET/POST /api/admin/settings/reports`, guardada en `appSettings`);
  afecta els informes nous. En acabar, l'anfitrió veu l'avís sota el botó de descàrrega (en directe i en
  «Al seu ritme»): sense compte, «descarrega'l ara, s'esborra en N h»; amb compte, que queda en «Partides» durant 90 dies.
  En el lobby d'una partida sense compte hi ha un avís previ. Pendent de provar en stage.

- ✅ **NT22** TTS (lectura en veu alta): la veu ha de ser la de l'idioma del text que l'usuari té en pantalla, i llegir tots els tipus de pregunta i les seues opcions quan són visibles (excepte en el mode «a cegues», que no es llig mai). Abans usava l'idioma de la interfície i només llegia les respostes de text i vertader/fals.
  Estat: fet. La lectura usa l'idioma del contingut del quiz (`contentLang`, de W15) i, si no n'hi ha, el de la interfície (`tts.js`, `playerGame.js`, `playerSelfPaced.js`, `solo-game.js`, `solo-flashcards-view.js`). En «relacionar» es llig la columna esquerra i la dreta; en «ordenar», els elements. Numèrica i resposta lliure només llegixen la pregunta, perquè no mostren res més. Pendent: si el navegador tradueix la pàgina, no es té en compte (es llig l'idioma del contingut); i la disponibilitat del botó encara mira l'idioma de la interfície, no el del contingut. Falta provar-ho amb veus reals.

- ✅ **NT23** El «Ordenar per» del catàleg de Solo (`public/solo/index.html`, `public/js/solo-library.js`)
  ha d'actuar igual que el de la biblioteca (`public/create/index.html`, `public/js/create-library.js`) i
  oferir les mateixes opcions. Ara difereix: la biblioteca té «Més recents», «Més antics», «Millor valorats»,
  «Més jugats», «A–Z» i «Z–A»; Solo té «Més jugats», «Més recents», «Millor valorats», «A–Z» i «Z–A», sense
  «Més antics» i amb altres valors interns (`plays`, `recent`, `alpha`). Proposta: compartir la llista
  d'opcions i el criteri d'ordenació en un únic lloc, i que l'opció triada es recorde durant la sessió del
  navegador (`sessionStorage`, com ja fan el paginador i «només els meus» de la biblioteca). **Clau pròpia
  per pantalla** (biblioteca, Solo i Multijugador, p. ex. `eduhoot-sort-solo`): cada catàleg té un ús distint
  i és el patró que ja segueixen el paginador, «només els meus» i la vista de la biblioteca; compartir una
  única clau faria que canviar l'ordre en una pantalla alterara les altres. Test de navegador per a les dos
  pantalles.
  Estat: fet. Les tres pantalles (biblioteca, Solo i Multijugador) tenen les mateixes sis opcions (`newest`, `oldest`, `rating`, `played`, `alpha-asc`, `alpha-desc`) i el mateix criteri d'ordenació, en `public/js/catalogPrefs.js`. L'ordre es recorda durant la sessió amb clau pròpia (`eduhoot-sort-biblioteca`, `eduhoot-sort-solo`, `eduhoot-sort-multiplayer`). A Solo i Multijugador, el valor per defecte és «Més jugats»; a la biblioteca, «Més recents». Tests: `catalogPrefs.test.js` i `catalog-prefs.spec.js`.

- ✅ **NT24** Afegir les opcions de vista «Targetes» i «Llista» al catàleg de Solo (`public/solo/index.html`,
  `public/js/solo-library.js`), amb el mateix funcionament que la biblioteca, «Partides» i «Deures». En la
  biblioteca la vista (`cards` o `detail`) es recorda en `localStorage` amb una clau per pantalla
  (`eduhoot-view-biblioteca`, en `public/js/create-library.js`); Solo hauria de tindre la seua pròpia
  (p. ex. `eduhoot-view-solo`), recordada per separat de la de la biblioteca i la de Multijugador i el mateix selector. Convé compartir el component o el codi dels selectors
  en lloc de copiar-lo, i que la vista en llista càpiga en mòbil. Relacionada amb NT23 (ordenació) i amb
  W17 (detall del quiz): les tres tocarien el mateix catàleg, així que es poden fer junts.
  Estat: fet. Solo té les vistes «Targetes» i «Llista» (component compartit `catalog-detail-table`), recordades en `localStorage` amb clau pròpia (`eduhoot-view-solo`). Estil en `css/catalogPrefs.css`. Test: `catalog-prefs.spec.js`.

- ✅ **NT25** El catàleg de Multijugador (`public/multiplayer/index.html`, pantalla compartida) ha de
  reflectir les mateixes opcions que el de Solo, diferenciant només la forma de jugar: ordenació,
  vistes «Targetes» i «Llista», i la resta de controls comuns (cerca, filtre d'etiquetes, paginador).
  Ara té cerca, filtre d'etiquetes i el mateix «Ordenar per» que Solo (més jugats, més recents, millor
  valorats, A–Z, Z–A), però no les vistes. Depén de NT23 i NT24: quan el catàleg de Solo
  s'alinie amb la biblioteca, Multijugador ha d'heretar-ho. Convé que Solo i Multijugador compartisquen
  el mateix codi de catàleg (ara hi ha `solo-library.js` i `catalogPager.js`) i que només es diferencie
  l'acció en triar un quiz. La vista i l'ordre es recorden per separat en cada pantalla (clau pròpia, com en NT23 i NT24).
  Estat: fet. Multijugador té les mateixes opcions que Solo (ordenació i vistes «Targetes» i «Llista»), amb clau pròpia (`eduhoot-sort-multiplayer`, `eduhoot-view-multiplayer`). Test: `catalog-prefs.spec.js`.

- ✅ **NT26** Generador IA CSV (quadre de `/create`, `public/js/create.js` i `create-ia.js`, a la pantalla de
  la biblioteca): proposar una reordenació del detall (nom, etiquetes, instruccions, text del CSV,
  vista prèvia, casella d'imatges i botons) perquè siga més amigable i més atractiu a la vista. Primer
  una **prova de concepte** (POC, sense tocar el quadre actual, p. ex. una pàgina `/dev/`), i **decidir la
  proposta guanyadora abans d'implementar-la**. Tindre en compte els camps obligatoris de NT15 (nom i
  etiquetes) i la casella «Conservar imatges amb URL» de NT16, i que ha de funcionar en mòbil i en els
  10 idiomes.
  **Estat:** fet (2026-12-12). Es va fer primer la POC en `/dev/generador-ia/` i es van decidir **les tres propostes**: la
  persona usuària tria la vista amb un selector (**Assistent** per defecte i **Avançat**; la de «Dues columnes» es va descartar) i la tria
  es guarda al navegador (`eduhoot-ia-layout`) i, amb sessió, al compte (`preferences.iaLayout`, `PATCH /api/auth/preferences`).
  Hi ha un únic formulari amb dues disposicions (`public/css/iaGenerator.css`, estat `iaState.layout/step` en
  `create-ia.js`); els ids de sempre es mantenen. L'assistent exigix nom i nivell o tema abans d'avançar. Els tipus de
  pregunta són fitxes (les caselles reals, accessibles) i **tots els controls tenen ajuda emergent** en els 10 idiomes
  (50 textos nous en `i18n-create.js`). A més, la **primera vegada** (i per cada vista) s'obri una **ajuda emergent** que explica com
  funciona, amb la casella «No tornar a mostrar» i la icona «?» per a tornar-hi. Proves en `create.spec.js` i `preferences.test.js`.

- ✅ **NT27** Noms dels CSV que es descarreguen de «Partides» i «Deures»: han de començar per «partida» i
  «deure», i després portar el nom del quiz, com ja fa la descàrrega de l'informe de la sala de l'amfitrió
  (`buildReportFileName`, `server/services/sessionReport.js`: `informe-<quiz>-<data>-<pin>.csv`). Ara a
  «Partides» el fitxer és `partida-<pin>-<data>.csv` (`server/services/gameHistory.js`, sense el nom del quiz) i
  a «Deures» s'usa `buildReportFileName` amb el títol (`server/routes/homework.js`), de manera que comença
  per `informe` i no per «deure». Proposta: `partida-<quiz>-<data>-<pin>.csv` i `deure-<quiz>-<data>-<codi>.csv`,
  reutilitzant el mateix `slugifyForFilename` (sense accents ni emojis, màxim 60 caràcters). Parametritzar el
  prefix en la funció comuna en lloc de duplicar-la, i actualitzar els tests que comproven el nom.
  Estat: fet. «Partides» baixa `partida-<quiz>-<data>-<pin>.csv` i «Deures» `deure-<quiz>-<data>-<codi>.csv` (el CSV d'intents, `intents-…`). El prefix és un paràmetre de `buildReportFileName`, ara en `server/services/reportFileName.js` (sense dependències, per a evitar un cicle). Tests: `reportFileName.test.js` i `gameHistory.test.js`.

- ✅ **NT28** Solo, final de les targetes de repàs (flashcards): l'enllaç «Elegir otro quiz» (`pickAnother`,
  `solo/index.html`, `solo-game.js`) no mostra res en prémer-lo (hauria de tornar al catàleg). Cridat
  `resetSelection()` (`solo.js`), que posa `state.view = 'none'` i `state.cards = null`. Causa: amb
  enllaç directe (`?id=…&mode=cards`) l'`<html>` porta `quiz-from-url`, que amaga el catàleg, i
  `resetSelection()` no la treia. Corregit, amb spec de Playwright.

- ✅ **NT29** Lectura amb TTS de les respostes: botó nou amb la icona 📢 (el de la pregunta manté 🔊) que llig
  només les respostes, a la partida de Solo (`#tts-answers-button`) i al davant de les targetes de repàs, quan
  les opcions es mostren (`#cards-tts-answers`), i a Multijugador, al jugador de la partida en directe i al de
  «A su ritme» (`#ttsAnswersButton`). La sala de l'amfitrió no té TTS.

- ✅ **NT31** Crear un quiz: en prémer «Guardar quiz» (`public/js/quizCreator.js`), un quiz nou salta directament al lobby per a llançar la partida (amb sessió, `startGameFromCreator` → `/host/?id=`; sense sessió, `saveLocal()` fa el mateix). En canvi, en editar un quiz existent, guardar torna a la biblioteca. Esperat: guardar torna al lloc d'on es venia (la biblioteca o un altre lloc, si escau); per a jugar ja hi ha el botó «Jugar sense guardar». Ara el creador només s'obri des de la biblioteca (enllaç «crea un cuestionario desde cero», botó «Crear» i el botó d'editar); proposta: pàgina d'origen amb `?from=` o, si no, el `referrer` del mateix origen, i la biblioteca (`../`) per defecte. Cal decidir què passa sense sessió (no hi ha biblioteca pròpia: el quiz és efímer). Estat: fet. Un quiz nou guardat amb sessió torna a l'origen (`?from=` d'una ruta del mateix lloc, el `referrer` del mateix origen o la biblioteca per defecte; també en cancel·lar i en editar). Sense sessió continua anant al lobby, com fins ara (decisió de l'usuari). «Jugar sense guardar» no canvia. Tests: `quiz-creator.spec.js`.

- ✅ **NT32** Crear un quiz: nom i etiquetes obligatoris sense guia. En obrir el creador el focus va a la primera pregunta (`#q1`), no al nom; en prémer «Guardar quiz» amb dades incompletes, els avisos són `alert()` successius («Ponle un nombre», després «Añade al menos una etiqueta») i el focus no es mou; i el nom accepta qualsevol text no buit (un sol caràcter), sense el mínim de 3 caràcters. Esperat: en obrir, el focus al nom; en guardar, un sol avís que diga que el nom (mínim 3 caràcters) i almenys 1 etiqueta són obligatoris, i el focus al primer camp que falta (nom o etiquetes), amb el mateix text en tots els idiomes. El mínim de 3 caràcters també s'ha de comprovar al servidor (`newQuiz`, `POST /api/quizzes/local` i `PUT /api/quizzes/:id`), on ara només es mira que no estiga buit (i `newQuiz` el substituïx per «Quiz N»). Estat: fet. En obrir un quiz nou el focus va al nom; en guardar, **un sol** avís modal amb tot el que falta (nom d'almenys 3 caràcters, 1 etiqueta, preguntes sense text…) i el focus va al primer camp que falla. El servidor exigix 3 caràcters en crear (`newQuiz` i `POST /api/quizzes/local`); si el nom arriba buit, `newQuiz` el posa com «Quiz N» (N és l'id), com es volia. Editar quizzes antics amb noms curts continua sent possible. Tests: `quiz-creator.spec.js` i `newQuiz.test.js`.

- ✅ **NT33** Crear un quiz (amb sessió): els camps idioma, llicència i descripció es perden. `newQuiz` (`server/sockets/hostEvents.js`) no els desa, mentre que `POST /api/quizzes/local` i `PUT /api/quizzes/:id` sí. Per tant, un quiz nou d'un usuari amb compte queda sense eixes dades fins que s'edita (i afecta W15, el `lang` de la lectura TTS i les etiquetes de Commons). Esperat: que es desen en crear, igual que en editar. Estat: fet. `newQuiz` desa idioma, llicència i descripció, igual que editar. Test: `newQuiz.test.js`.

- ✅ **NT34** Crear un quiz: errors sense avís i preguntes buides descartades en silenci. Si `newQuiz` falla (o no queda cap pregunta) el servidor respon `noGameFound`, que el creador no gestiona: en guardar no passa res. A més, el creador només valida nom, etiquetes i que hi haja una targeta: una pregunta amb el text buit passa la validació i el servidor la descarta sense avisar (`normalizeQuestions` filtra les buides). Esperat: avisar de les preguntes sense text (amb el número) i mostrar els errors del servidor; valorar canviar els `alert()` per avisos dins de la pàgina. Estat: fet. El servidor respon amb `quizValidationError` (també en errors i en preguntes sense text, que ja no es descarten en silenci) i el creador ho mostra en un modal; abans l'esdeveniment `noGameFound` no es gestionava. Els `alert()` i `confirm()` del creador són ara diàlegs modals amb l'estil del projecte (`public/js/dialog.js`, `css/dialog.css`). Els missatges d'error del servidor continuen en castellà.

- ✅ **NT35** Peu de pàgina comú absent a «Deures» i «Partides». El peu (`<footer class="ett-footer">`, amb marca
  EduTicTac, versió i enllaços de privacitat, galetes i codi font) apareix a la biblioteca (`create/index.html`)
  i als catàlegs de Solo i Multijugador, però no a `create/homework/index.html` ni a `create/partidas/index.html`
  (que ja carreguen `edutictac-footer.css`). Caldria afegir-lo igual (idéntic marcat, textos `footer*` i
  `#app-version`) i comprovar que `env-badge.js`/`app-version` hi omplin la versió. Estat: fet (el peu va dins la plantilla Vue de cada pàgina, amb les claus `footer*` en 9 idiomes, i carrega `app-version.js`).

- ✅ **NT36** Importar quizzes (quadre «Importar CSV» de `/create`, `public/create/index.html` i `public/js/create.js`,
  amb la importació de Kahoot): fer-lo igual que el Generador IA (NT26), és a dir, que la persona usuària puga
  triar entre vistes amb un selector, que
  la tria es guarde al compte (i al navegador) i que **tots els controls tinguen ajuda emergent** (tooltip) en els
  10 idiomes. Hui la secció és una pila de camps i botons (fitxer, nom, etiquetes, visibilitat, CSV, GIFT i XML
  de Moodle, Kahoot) sense cap guia de passos. Caldria definir quins són els passos de l'assistent (p. ex. triar
  el format o enganxar l'enllaç, revisar el nom i les etiquetes obligatoris de NT15, i importar) i reaprofitar el
  component de disposició del Generador IA, perquè les dues seccions es comporten igual. **Estat:** fet (2026-12-12), amb una **única vista (la completa)**: es va provar l'assistent i les dues columnes i es van
  descartar perquè no tenien sentit (només hi ha dos formularis). Fitxer i Kahoot amb el mateix estil de botons, el
  nom del quiz ocupa l'amplada disponible, **tots els controls tenen ajuda emergent** en 10 idiomes i, la primera vegada,
  s'obri una **ajuda emergent** (amb «No tornar a mostrar» i la icona «?»). Proves en `create.spec.js`.

- **NT37** — Deute tècnic: tres fitxers del frontend sense repartir (`multiplayer.js`, `quizCreator.js`
  i `hostGame.js`), mentre `create.js` i `solo.js` ja estan dividits en mòduls. Pendent; sense urgència.

- **NT38** — Deute tècnic: els routers i els handlers de Socket.IO reben moltes dependències per injecció
  des de `server.js` (`routes/quizzes.js`, més de 30). Funciona; moltes són mòduls sense estat que es podrien
  requerir directament. Simplificació opcional.

- **NT39** — Deute tècnic: les sessions HTTP i les partides en directe viuen només en memòria; un reinici del
  procés tanca la sessió de tothom i perd les partides en curs (excepte les «Al seu ritme» amb compte, que ja es
  guarden, W16). Pendent de decidir si cal un magatzem extern per a les sessions.

- ✅ **NT40** Partida «Al seu ritme» (p. ex. «Diagrameando - 2ESO») amb dues files del mateix alumne en l'informe.
  Causa: qui perdia la connexió més de 40 s, eixia o era expulsat i després tornava amb el mateix nom entrava com
  a alumne nou (el seu resultat anterior quedava apart per a l'informe final), i el detall barrejava les
  respostes dels dos per nom. Fet (2026-12-16): quan torna retoma el seu resultat, un nom no es pot repetir en els
  deures (ja ho garantia l'índex únic) i el detall llig per posició; en informes antics, els homònims es distingeixen
  i l'admin pot llevar-ne o canviar-ne el nom. Els comptadors de la biblioteca (partides i jugadors de cada quiz)
  també es quedaven curts: només sumaven qui seguia connectat en acabar, i les partides tancades per inactivitat no
  sumaven res. Ara sumen tot l'alumnat de l'informe i, en arrancar el servidor, es pugen fins al registre de
  «Partides» (mai es baixen). Pendent de provar en stage.
- ✅ **NT41** L'administració ha de poder corregir registres: canviar el nom d'un participant i llevar partides,
  deures, participants i intents. Fet (2026-12-16): partides i deures ja es podien esborrar; ara l'admin canvia el
  nom i lleva participants (partida i deure) i intents (deure) des del detall, amb confirmació i rastre en el registre.
  Pendent de provar en stage.

- ✅ **NT42** Un quiz sincronitzat des de producció sense incloure les imatges (p. ex. el 241 en dev) no les mostrava:
  el servidor les servia amb `Cross-Origin-Resource-Policy: same-origin` i el navegador bloquejava la incrustació
  des d'un altre origen. Fet (2026-12-16): `/uploads/quiz-images/` s'envia amb `cross-origin` (test d'integració).
  Perquè el quiz 241 de dev es veja bé cal que producció tinga també aquesta correcció.

## Llista de desitjos (W)

Idees sense issue de GitHub, numerades W1, W2… (un número no es reutilitza). L'ordre de prioritat de les pendents és en la «Introducció».

- **W1 — Temes visuals seleccionables pel professorat.** Poder triar un
  tema (paleta de colors/estil) per al quiz o la sessió, triat pel
  compte autenticat (professorat), no per l'alumnat que s'uneix com a
  jugador.
- **W2 — Millores de disseny i usabilitat.** Revisió general de la
  interfície (amfitrió, jugador, creació de quiz) després d'un estudi
  dedicat, no lligada a cap funcionalitat concreta de la llista
  anterior.
- ✅ **W3 — Internacionalització a més idiomes.** La interfície està en **10 idiomes** (català, valencià, castellà, anglés,
  francés, alemany, italià, portugués, búlgar i àrab del Marroc, este últim
  de dreta a esquerra), amb un selector de botons CA VA ES EN i un
  desplegable amb la resta. Vore «Idiomes i internacionalització» a
  `ARCHITECTURE.md`. Estan traduïdes totes les pantalles (promo, alumnat,
  Solo, anfitrió, multijugador, biblioteca, editor, deures i Mis partidas).
  Estat: implementada (2026-11-27). Queda pendent que les revise gent nativa i, si cal,
  afegir-ne més.
- ✅ **W4 — Paquet SCORM per al mode Solo, amb pas automàtic de la nota a
  Moodle/AULES.** Des de la biblioteca, el desplegable
  «Exportar» ofereix **SCORM 1.2** i **SCORM 2004** per a un qüestionari
  públic o per enllaç. Es baixa un ZIP (generat en el navegador) amb un
  embolcall que mostra `/solo/?id=…&scorm=1` en un iframe i passa a l'LMS la
  nota final (percentatge d'encerts, aprovat a partir del 50 %); no du el
  qüestionari, sempre carrega la versió actual. Només cobrix Solo, no
  «Jugar a l'aula». No cal configurar el servidor: només `/solo/?scorm=1`
  es pot incrustar (opcionalment, `SCORM_FRAME_ANCESTORS` el limita a
  l'LMS del centre). Relació amb la **21**: via complementària, no
  ampliació del mateix mecanisme. Vore `ARCHITECTURE.md`.
  **Estat:** implementada i provada en un LMS real: el paquet funciona i la nota passa al qualificador.
- **W5 — Personalització d'opcions per jugador o grup de jugadors.**
  Poder ajustar paràmetres de la partida (p. ex. el temps límit) de
  forma diferenciada per a certs participants o grups, en lloc d'un
  únic valor per a tota la classe (p. ex. llevar el límit de temps a
  l'alumnat amb necessitats educatives especials). Inclou també
  ajustos d'accessibilitat per alumne o grup concret (lectura en veu
  alta, alt contrast, tipografia per a dislèxia...), a l'estil de les
  "Accommodations" de Wayground.
- **W6 — Imatge destacada del qüestionari.** A l'estil de les entrades
  de WordPress: que la persona creadora puga pujar una imatge de
  portada/destacada per al qüestionari, que aparega en diversos llocs
  (p. ex. la llista pública de qüestionaris o la pantalla d'entrada a
  un d'ells).
- **✅ W7 — Tipus de pregunta de correspondència (inclosa en la
  feature 7, «emparellar»).** L'alumnat relaciona els elements d'una
  columna amb els d'una altra (p. ex. paraula–definició, país–capital).
  Estat: implementada; vore la feature 7.
- **❌ W8 — Identificador de navegador per a les entrades del registre.**
  El navegador de cada alumne genera un identificador aleatori, guardat en
  `localStorage`, que s'envia amb `player-join` i es registra en el log
  (`meta.deviceId`). Permet relacionar un nom de jugador amb un mateix
  navegador encara que canvie el nom. No identifica el maquinari: si
  s'esborren les dades del lloc, s'usa mode incògnit o un compte d'invitat,
  l'identificador canvia. És un valor aleatori, no una empremta del
  navegador (canvas, fonts, resolució), i no es confon amb el testimoni de
  reconnexió (`playerTokens`), que és una credencial i no s'ha de registrar.
  Estat: descartada per poca utilitat i falta de base legal per a registrar dades de l'alumnat.
- **✅ W9 — Partida sense rànquing (només puntuació personal).** La
  casella «Puntuacions entre preguntes i ranking» de l'amfitrió controla
  també el Top 10 de l'alumnat després de cada pregunta i el podi
  final: desmarcada, cada alumne només veu la seua puntuació.
- **W10 — Fins a 6 opcions de resposta en les preguntes d'opció múltiple.** Ara el màxim és 4. La proposta: 4 per
  defecte i un botó **«+2»** al creador que afig les opcions 5 i 6 d'eixa pregunta (es poden llevar). Cal tindre en compte:
  - **Formes i colors**: dos parelles noves, distingibles amb daltonisme i amb text blanc a 4,5:1 o més (WCAG).
  - **Pantalles**: la quadrícula passa de 2×2 a 2×3 (una columna en mòbil), a totes les pantalles de joc.
  - **Dades**: les respostes correctes són índexs de l'1 al 4; els comptadors de l'amfitrió i la puntuació parcial s'han d'ampliar a 6.
  - **Importació i exportació**: CSV, Moodle XML, GIFT, Kahoot i PDF/DOCX/ODT tenen 4 columnes; cal decidir com es tracten 5 i 6.
  - **Compatibilitat**: els quizzes existents no canvien.

- **✅ W11 — Valoració de cada quiz amb estrelles des de la biblioteca.** El professorat puntua els quizzes públics a `/create/` amb cinc estrelles, igual que al mode solo (un vot per dispositiu, mateix endpoint `POST /api/quizzes/:id/rating`). Els quizzes privats i locals no es valoren.

- **W12 — Pujar imatges a les preguntes.** Ara la imatge d'una pregunta només es posa com a URL. La proposta és poder pujar-la directament, una per pregunta, o una bateria d'imatges de cop: bé en un zip (cada fitxer associat a una pregunta pel nom) bé amb una llista d'URL (una per línia). Cal decidir els límits de mida i de nombre, els formats admesos, si es reutilitzen les imatges ja pujades (com fa la importació de Kahoot) i com es tracten els drets de les imatges de tercers.

- **W13 — Més cançons de fons per a les partides.** Ara el reproductor té
  només 11 pistes de so de videojoc. La proposta és ampliar el catàleg amb més
  estils i ritmes, amb la llicència de cada pista registrada.

- **✅ W14 — Veure les preguntes i les respostes d'un qüestionari (mode lectura).**
  **Estat:** fet (2026-12-12), com a **pantalla pròpia** `/create/quiz/?id=…` (el botó 👁️ i el nom del quiz de la
  biblioteca hi duen). Mostra les preguntes amb el tipus i les respostes correctes (✓), en targetes o llista, amb
  paginador i casella «Mostrar respostes» (apagada per defecte); té els botons de la biblioteca (amb el mateix
  desplegable d'Exportar) i permet **editar una sola pregunta** (`/create/quiz-creator/?id=…&question=N`), que avisa en
  eixir només si hi ha canvis i torna a l'origen. Proves en `create.spec.js`.

- **✅ W15 — Entendre el text del quiz en un altre idioma.** La pregunta i les
  respostes porten el `lang` de l'idioma del contingut perquè el navegador ofrisca traduir-les. Serveix per a
  entendre, no per a avaluar (les respostes escrites no es tradueixen). Estat: implementada.

- **✅ W16 — Partides «Al seu ritme» que continuen sense l'amfitrió.** Abans una partida es perdia si l'amfitrió
  tancava el navegador i no tornava en 2 minuts. Ara en «Al seu ritme» el professorat pot tancar la finestra i tornar:
  la partida es registra en llançar-la («en curs» a «Partides»), l'estat de cada alumne es guarda a MongoDB i es
  recupera en reiniciar el servidor, i des de «Partides» hi ha els botons «Recuperar» i «Acabar». El PIN segueix
  actiu fins que la partida es tanca; qui entra tard comença a la primera pregunta. La inactivitat és de 30 a 60 min
  (30 per defecte) i es reinicia amb qualsevol avanç.
  **Estat:** fet (tancada, 2026-12-12); prova del reinici del VPS feta el 2026-12-06. El mode en directe sense amfitrió és a **W27**.

- **W17 — Detall d'un qüestionari a la biblioteca.** **Estat:** avançada amb W14: la pantalla `/create/quiz/` ja mostra
  el detall (descripció, propietari, dates, partides, jugadors, valoració, durada, tipus, visibilitat, llicència,
  origen i el rànquing de Solo; el correu només l'admin). **Falten** la imatge destacada, el rànquing de contrarellotge
  i les estrelles per a votar. Decisió oberta: les respostes correctes les veu qui puga obrir el quiz (un públic ja es
  pot baixar en CSV).

- **W18 — Buscar preguntes en quizzes ja publicats en crear un quiz.** A l'editor, poder buscar
  preguntes dins d'altres quizzes i afegir-les al quiz que s'està creant. Només es poden triar
  preguntes de quizzes **no privats** (públics i, en tot cas, no llistats, a decidir); l'**admin**
  pot afegir-ne de tots els quizzes, també privats. Cal decidir: si es busca per text, etiqueta,
  idioma o tipus; si es copia la pregunta sencera (imatge, vídeo, explicació) i amb quina atribució o
  llicència de l'autoria original; i com es respecta el permís de còpia del quiz d'origen
  (`allowClone`). Reutilitza la cerca de la biblioteca (sense accents ni majúscules, per paraules).
  *(La petició original es va quedar tallada: «…Ha»; falta confirmar si hi havia alguna condició més.)*

- **W19 — Ordenació en els llistats i taules.** Afegir ordenació a la biblioteca, «Partides»,
  «Deures», els detalls i, en general, a totes les taules i llistats on tinga sentit (per columna:
  nom, data, estat, jugadors, puntuació…). Cal decidir: quines columnes ordenen en cada llistat; si
  l'ordre es recorda durant la sessió (com NT23 per al catàleg de Solo) i si va per separat en cada
  vista; i com es combina amb la cerca i els filtres existents. A la biblioteca ja hi ha un «Ordenar
  per» (`#library-sort`), que serviria de model.

- **W20 — Opcions de joc parametritzables en el paquet SCORM.** En baixar el paquet SCORM de Solo,
  poder triar les opcions de joc (nombre de preguntes, temps, correcció, aleatori, respostes,
  fantasma, Time Attack…) i que l'alumnat dins del LMS només veja el botó d'entrar. Es faria amb
  paràmetres en la URL de Solo (`/solo/?id=…&scorm=1&time=20…`) i un mode «només el botó», triant
  les opcions en un diàleg de la biblioteca (com la plantilla de paper). Els paràmetres són valors
  previs, no una protecció. Cal decidir què més es veu (banner i títol, o només el botó). Depén de
  W4 (paquet SCORM) i convé provar-ho en un LMS real.

- **W21 — Comentari de realimentació de l'alumnat en el paquet SCORM.** A més de la nota, que
  l'alumne puga deixar un comentari en acabar Solo dins del paquet, i que arribe a l'LMS (SCORM 1.2:
  `cmi.comments`; SCORM 2004: `cmi.comments_from_learner`). El professorat l'activaria en baixar
  el paquet, possiblement en el mateix diàleg que W20. No es pot assegurar que l'LMS del centre el
  mostre: cal una prova real. Cal decidir la privacitat (el comentari va lligat a l'identitat de
  l'alumne), si també hi ha estreles i si s'envia a l'LMS o, alternativament, a EduHoot.

- **W22 — Exportar quizzes a H5P (`.h5p`).** Baixar un quiz com a paquet H5P (ZIP amb `h5p.json`,
  `content/content.json` i les llibreries), per a importar-lo a Moodle, WordPress o h5p.org. Es reutilitzaria
  l'ompliment de ZIP del paquet SCORM (`scorm-pack.js`). Primera entrega: Multiple Choice, True/False i Fill in
  the Blanks dins d'un Question Set; la resta (ordenar, emparellar) després. Es perden el temps per pregunta,
  la puntuació per velocitat i la ratxa. El risc és que cal incloure les llibreries H5P i provar la importació
  en un lloc real.
- **W23 — Modes de sessió en directe com els de Wayground.** Referència:
  [Live session modes on Wayground](https://help.wayground.com/support/solutions/articles/158000404918-live-session-modes-on-wayground).
  Cal revisar quins modes tenen i quins tindria sentit afegir a EduHoot (a més de «Al seu ritme», W16).
  Sense començar.

- ✅ **W24 — Paginador a 6 elements per defecte.** En la biblioteca, «Partides» i «Deures», mostrar 6
  elements per pàgina si l'usuari encara no n'ha triat cap valor. Cal decidir si la tria es recorda
  (en la sessió o al compte) i si el paginador ofereix els mateixos valors en les tres vistes.
  **Estat:** fet. La biblioteca ja anava a 6 (i guarda la tria al compte); «Partides» i «Deures» (`eduhootReadSizeChoice`,
  `listPageCommon.js`) passen d'«Ajustar a la finestra» a 6 mentre l'usuari no triï; la tria es continua recordant
  en el navegador (`eduhoot-pagesize-<llista>`) i «Ajustar a la finestra» segueix disponible.

- **W25 — Progrés de cada participant en assignar deures o jugar.** Que cada participant vega els seus
  aciertes i fallades: en deures, per a l'alumnat amb el seu progrés; en partides, en acabar o durant la
  partida. Cal decidir què es mostra en cada cas (només aciertes i fallades, o també temps i ratxa),
  si l'amfitrió ho veu de tots i com s'emmagatzema en «Al seu ritme» sense amfitrió (W16).

- **W26 — Connectar o fer opcional la generació de prompts per a qüestionaris amb Edutictac Prompt.**
  Que la generació de prompts per a crear qüestionaris (ara independent) puga usar Edutictac Prompt, o
  que el connector siga opcional. Cal decidir abans: què és Edutictac Prompt (servei propi, API, format
  del prompt), qui el manté i si la integració és obligatòria o només per a qui ho activa.

- **W27 — Partides en directe que continuen sense l'amfitrió.** La part de W16 que queda: en directe, l'amfitrió marca el ritme de la partida, i si tanca el navegador la partida es perd (el "Al seu ritme" ja no). Amb avanç automàtic, el servidor hauria d'executar ell els passos que ara fa el navegador de l'amfitrió. Cal decidir: com es continua la partida sense l'amfitrió (avanç automàtic amb temps per pregunta, o pausa fins que torne); si es pot recuperar des de «Partides» com en «Al seu ritme»; i quina inactivitat aplica. Estat: sense començar. Depén de W16 (estat guardat en MongoDB i recuperació en reinici, ja fets) i relacionada amb W23 (modes en directe).

- **W28 — Veure els intents de cada alumne en els deures.** Amb intents il·limitats, els resultats només mostren un resum per alumne (nombre d'intents i la puntuació que compta segons el criteri). Cal poder veure cada intent per separat: el número, si està acabat, la puntuació, els encerts i fallades i la data. Les dades ja es guarden un registre per intent. Cal decidir: si el detall va en la pantalla de resultats o també en el CSV; si es mostren les respostes de cada intent (de moment no, només el resum).
  Estat: implementada en la pantalla de resultats (taula «Intents per alumne», amb filtre per nom) i amb descàrrega aparta en CSV (`/api/homeworks/:code/attempts.csv`).

- **W29 — Columnes comunes del detall de partides i deures.** Igualar les dues pantalles: posició, sense resposta, racha màxima i temps mitjà de resposta per alumne (en partides, des del resum del informe; en deures, des dels intents). Als deures, a més, les columnes de fallades i el % d'encert per alumne. Decidit (2026-12-11): sí a totes aquestes columnes i a la posició en deures (per puntuació, empats compartits). El CSV de deures per alumne no canvia; el de intents és nou. Columnes de temps: **AvTm** (temps mitjà per resposta), **SuTm** (suma dels temps de resposta) i **ReTm** (durada real, d'inici a fi). Els noms es reduïxen en pantalles estretes i cada columna té un tooltip multiidioma. Estat: implementada. RealTmp només en deures: en partides l'informe no té l'inici de cada jugador (cal decidir si es guarda). Els informes de partides antigues no tenen racha ni temps i mostren «—».

- **W30 — Modo fantasma en els deures.** Que l'alumnat que fa un deure amb diversos intents puga comparar-se amb la seua millor marca anterior (el 👻 que ja existeix a Solo i en directe). Cal decidir com encaixa amb el criteri de puntuació entre intents (millor, mitjana, primer o últim) i on es guarda la marca (en el navegador de l'alumne o al servidor, amb el seu intent). Prioritat baixa. Estat: sense començar. Origen: revisió de les opcions de la sala en directe aplicables als deures (2026-12-11); ja fetes «Barajar preguntas», «Racha de aciertos» i «Tiempo extra en preguntas compuestas».

- **W31 — Substituir els `alert()` i `confirm()` per modals amb l'estil del projecte.** Ara hi ha ~40 `alert()` (creació de quizzes, exportacions, biblioteca, sessió, partides, Solo…) i uns quants `confirm()`, que trenquen l'estil de l'aplicació, no es poden traduir ni provar bé i bloquegen el navegador. Es crearia un únic component de diàleg (avís, confirmació i, si cal, text) amb l'aparença dels modals existents (`.modal`), accessible (focus atrapat, Esc, `role="dialog"`) i multiidioma, i es revisarien tots els usos. Estat: component `EduhootDialog` fet (`public/js/dialog.js`, `css/dialog.css`) i ja usat pel creador de quizzes (NT31–NT34); la resta d'usos, pendent.

- **W32 — Ordre de preguntes diferent per a cada alumne a «Al seu ritme».** Ara l'ordre (barrejat o no) es calcula una sola vegada en iniciar la partida (`buildQuestions`, `hostEvents.js`) i és el mateix per a tot l'alumnat. Es voldria que, amb «Barrejar preguntes», cada alumne reba el seu propi ordre (una permutació guardada a l'estat `sp` de cada alumne). Cal vigilar l'informe: `sessionReport.js` busca la resposta de cada alumne per `questionNumber` (= `sp.index`, la posició en el recorregut), de manera que amb ordres diferents associaria respostes a preguntes equivocades sense cap error visible. Caldria guardar l'índex original (`originalIndex`) a `answerHistory` i cercar per ell, mantenir l'actual quan falte (informes antics) i decidir què significa la columna «número de pregunta» (la del quiz, i potser una altra amb l'ordre vist). Revisar també les estadístiques per pregunta (agrupar per índex original). El mode fantasma ja usa `originalIndex`. Els deures ho tenen igual (ordre únic en crear); es podria estendre després. Estat: pendent, sense començar.

## Popular Features (PF)

Propostes de `docs/POPULAR_FEATURES.md` que encara no estan fetes, numerades PF*n* amb el mateix número que tenen en eixe document (un número no es reutilitza). Les descartades (18, 22, 28 i 29) no hi són. L'ordre de prioritat és el de la «Introducció»: per fase, de la més baixa a la més alta.

### Fase 2

- **PF4 — Power-ups: doble puntuació manual, 50/50 i congelar ratxa.** La doble puntuació només s'activa en importar un quiz de Kahoot que ja la portava marcada; no hi ha control manual en el creador. **Es descarta «robar punts a un company»** (risc per al clima d'aula). Dificultat alta.
  Estat: pendent.
- **PF6 — Mode equips, amb variant de torns «relay».** Prioritat pedagògica alta (cooperació, menys dispositius). Risc lleu de clima: repartir punts sense exposar qui ha fallat. Dificultat alta; abans cal revisar el «multijugador local», que ja gestiona diverses persones en un dispositiu.
  Estat: pendent.
- **PF17 — Tipus de pregunta addicionals.** Arrossegar i deixar anar, dibuix, resposta d'àudio, omplir buits i *hotspot* sobre imatge. Prioritat pedagògica alta. Dificultat alta.
  Estat: pendent.

### Fase 3

- **PF1 — Deures asíncrons: entrada i puntuació amb identitat de Commons.** Els deures ja funcionen sense Commons (enllaç, codi de recuperació, intents, data límit, resultats i CSV); falta l'entrada amb identitat de Commons.
  Estat: pendent (la part feta és ✅).
- **PF27 — Mode «presentació» híbrid (projecció + ritme individual).** Hereta el valor del mode «Al seu ritme». Prioritat pedagògica alta. Dificultat mitjana.
  Estat: pendent.

### Fase 4

- **PF10 — Modes de joc immersius tipus arcade** (Battle Royale, Team Relay, Checkpoint). Risc de clima: l'eliminació exposa qui queda fora primer; cal resoldre-ho en el disseny. Dificultat alta.
  Estat: pendent, prioritat mínima.
- **PF19 — Lliçons interactives** (diapositives amb preguntes intercalades). Alt valor pedagògic, però cost tècnic alt.
  Estat: pendent.
- **PF21 — Integració amb Google Classroom** (assignar i autoqualificar). Condicionada a tancar la migració a Authentik. Dificultat alta.
  Estat: pendent.

### Aparcades

No s'han descartat: no aporten aprenentatge directe i no són urgents. Es poden revisar més avant.

- **PF2 — Podi final amb confeti.**
- **PF5 — Avatars de personatge personalitzables** (ja hi ha un selector de 29 icones; s'aparca l'ampliació).
- **PF8 — Memes i GIF com a feedback.**
- **PF9 — Música/so de tensió per fases** (el reproductor de fons i el gong ja existixen).
- **PF14 — So de feedback individual.**
- **PF16 — Reaccions en directe (emoji)** (risc per al clima de l'aula).
- **PF32 — Generació nativa de preguntes amb IA** (crida a un proveïdor extern). Abans cal decidir si es fa, amb quin proveïdor i quines garanties de dades.

## Pausada

- **#9** — Contracte estable `/api/public-quizzes` (`schemaVersion`).
  La premissa de la issue és dubtosa.
  `/api/public-quizzes` (`routes/quizzes.js`) només el consumixen el propi
  frontend (`solo-library.js`, `multiplayer.js`) i una importació
  **entre instàncies d'EduHoot** (`admin.js`) — no Commons. Hi ha
  un altre endpoint, `GET /api/integrations/recursos/quizzes`
  (`routes/quizzes.js`, amb token `requireResourcesIntegration`),
  comentat literalment com "Catálogo interno para Recursos" — nom molt
  més proper al Banc de recursos. Pregunta feta en un comentari de la
  issue (2026-11-03): quin és el contracte real, abans de tocar codi.
  Estat: pausada (2026-11-03).

## Tancades

- **W33** — Reordenar les preguntes d'un quiz a l'editor. Feta (2026-12-14): cada targeta té ▲ ▼ i un camp
  «Mou a la posició» (`quizCreator.js`, `quiz-creator/index.html`); en moure, la pàgina del paginador va a la
  posició nova. Textos en 9 idiomes. Test en `quiz-creator.spec.js`; el botó d'eliminar de les targetes té ara la
  classe `remove-card`. Pendent: arrossegar i soltar (no fet).

- **#41-6** — La llista buida de deures deia «el botó 📚», però el botó de la biblioteca per a crear un deure és 📑.
  Resolta (2026-12-16): text `empty` de `homeworkManage.js` en els nou idiomes. Tests en `homework-manage.spec.js`
  («lista vacía») i `i18nTerms.test.js`.

- **#41-3** — El mateix botó tenia dos textos: «Següent pregunta» (en directe) i «Pregunta següent» (al seu ritme).
  Resolta (2026-12-16): «Pregunta següent» en tots els textos (`hostGame.js`, `i18n-player.js`, `i18n-solo.js`),
  també «Pregunta següent en {s} s» i «la pregunta següent». Test en `i18nTerms.test.js`, que impedix que tornen
  les formes descartades de la #41.

- **#40-8** — SCORM: només obrir l'activitat registrava un intent amb un 0 % a AULES. Resolta (2026-12-14): l'embolcall
  (`scorm-pack.js`) no parla amb l'LMS fins que hi ha un resultat (abans feia `Initialize` i marcava «incomplete» en
  obrir). Tests en `scormPack.test.js`. Pendent de comprovar a AULES: si Moodle crea per si mateix l'intent en
  obrir-lo, no es pot evitar des del paquet i convé usar «Intent més alt».

- **#40-7** — Moodle XML: el cert/fals s'exportava amb el text de la interfície (`Verdader`/`Fals`) i Aules corregia
  mal la pregunta si la correcta era «Fals». Resolta (2026-12-14): `moodleExport.js` escriu `true`/`false` i
  `moodleXmlImport.js` reconeix la correcta pel text. Tests en `moodleExport.test.js` i `moodleXmlImport.test.js`.
  Pendent de publicar (2.2.0) i comprovar en Aules.

- **#40-6** — Moodle XML: una enquesta s'exportava com a opció múltiple amb la primera opció correcta. Resolta
  (2026-12-14): les enquestes ja no s'exporten a Moodle XML (`moodleExport.js`). Test afegit.

- **#40-1** — El Generador IA no oferia «Valencià». Resolta (2026-12-14): opció «Valencià» a `#ia-idioma`
  (preseleccionada amb la interfície en `va`) i el prompt demana valencià normatiu de l'AVL. Textos en 9 idiomes.

- **#40-2** — El QR de la sala dependia d'`api.qrserver.com`. Resolt (2026-12-14): es genera al navegador amb
  `js/libs/qrcode.js` (qrcode-generator, MIT) com a SVG incrustat; afegit al service worker (`CACHE_NAME`
  v1.1.122). `host-lobby.spec.js` actualitzat.

- **#40-5** — Textos `va` que eixien en català. Resolta (2026-12-14): script `scripts/i18n-va-missing.js`
  (`npm run i18n:va`) i test `i18nVa.test.js`; 18 claus completades en els quatre `i18n-*.js` i terminologia
  unificada a «Al seu ritme» (interfície i documentació).

- **#40-4** — La documentació negava funcions que existixen. Resolta (2026-12-14): `README.md` (3 idiomes) i
  `ARCHITECTURE.md` (avanç automàtic, noms aleatoris) corregits; el botó de deures del manual és 📑.

- **NT30** — Els controls de visibilitat i «Permetre còpia» de la biblioteca no es posaven al dia quan el
  quiz canviava fora d'ells (per exemple, en editar-lo). Resolta (2026-12-09): `share()` de `create-library.js`
  es torna a sincronitzar amb el quiz i la llista es recarrega en tornar amb «Enrere». Test en
  `create-library.spec.js`. Pendent de prova en stage.

- **#39** — Qüestionari nou: públic i amb còpia permesa per defecte. Resolta (2026-12-05), pendent de
  publicar (2.2.0) i de tancar en GitHub. Amb sessió, l'editor (`quizCreator.js`), el CSV i el quadre
  d'IA (`create.js`) i la importació de Kahoot envien públic i amb còpia; l'editor ho aplica només si el
  formulari no s'ha tocat, i hi ha un avís visible en el CSV i en el quadre d'IA. Sense sessió es queda
  privat (un quiz públic anònim no es pot editar). No canvia els valors per defecte del servidor ni els
  quizzes existents, i la còpia d'un quiz continua privada i sense còpia.

- **#13** — Temps d'espera i neteja de partida configurables. Resolt (2026-11-18),
  commit `75e505e` i posteriors: opcions avançades al lobby (només ampliar, per a
  la partida; mínims i màxims per a reconnexió, neteja i inactivitat).
  Pendent de prova en stage.
- **#29** — Expulsar un jugador de la partida. Resolt (2026-11-18), commit
  `dffbbd9` i posteriors: botó d'expulsar a la sala de l'anfitrió i a la llista
  d'estat; expulsats amb «Permetre entrar» al lobby i a la partida; qui abandona
  per voluntat s'apunta com a «Abandonament» (no és un expulsat) i recupera el
  seu nom si torna. Pendent de prova en stage.
- **#4** — `DB_NAME` configurable (stage escrivia en la base de
  producció). Fet: `src/server/data/db.js` ja usa
  `process.env.MONGO_DB || 'kahootDB'`; `install-files/stage.env.example`
  ja definix `MONGO_DB=eduhoot_stage`. Pendent fora de codi: afegir eixa
  variable a `/etc/eduhoot/stage.env` en el VPS real.
- **#6** — CSV marca enquestes/encerts parcials com a "incorrecta".
  Resolt (2026-11-03).
- **#7** — `total_questions` inclou les enquestes en mode aula. Resolt.
- **#11** — Camps `language`/`license`/`description` a la UI de
  creació. Resolt.
- **#8** — Documentar enquestes fora del mode Solo. Resolt (2026-11-03). Nota honesta inclosa al propi doc: el mode
  Multijugador (pantalla compartida) no s'ha revisat.
- **#5** — Mode "a cegues" implementat (2026-11-03):
  en desmarcar "Mostra la pregunta a l'alumnat", el dispositiu ja no
  es queda sense botons — rep `{blind:true, answerCount}` i pinta
  botons amb forma/color (sense text) i `aria-label`, en lloc de
  quedar-se sense `playerQuestion`. De pas, `sendToMobile` ->
  `sendToStudents` (variable, checkbox, i18n) perquè l'alumnat pot
  jugar des de PC, no només mòbil. Títol de la issue actualitzat
  perquè ja no diu "mòbils". Verificat amb clients de Socket.IO
  (quiz/true-false/multiple) contra el contenidor de dev; **no s'ha
  verificat visualment en navegador** (sense extensió de Chrome
  connectada esta sessió).
- **#2** — tancada, expandida en #4 i #5–#12.
- **#14** — Nom genèric del CSV d'informe de partida (només el PIN).
  Resolt (2026-11-04): el
  nom ara és `informe-<quizNombre>-<timestamp>-<pin>.csv` en els tres
  orígens possibles (caché en memòria, partida en viu, releït de disc),
  amb el slug del quiz truncat a 60 caràcters. Tests nous en
  `sessionReport.test.js` (inclòs el camí de disc, abans sense cobertura).
- **#16** — Nom de fitxer sense límit de longitud en l'exportació CSV/XML
  de quiz. Resolt (2026-11-04): reutilitza
  `slugifyForFilename` (ja creat per a la #14) en `routes/quizzes.js`.
  #14 i #16 es van quedar obertes en GitHub (els canvis no portaven
  «Fixes #N»); tancades a mà el 2026-11-08 amb un comentari.
- **#21** — El temporitzador de l'amfitrió (`/host/game/`) no es
  repintava fins al primer segon. Resolt (2026-11-08): `updateTimer()` pinta el temps abans del `setInterval`;
  spec nou `host-game-timer.spec.js`. Tancada en GitHub el 2026-11-13 a
  petició de l'usuari.
- **#17** — Falta un enllaç per tornar a la biblioteca en acabar la
  partida (amfitrió). Resolt (2026-11-08): enllaç «Tornar» (title «Tornar a la biblioteca») a `/create/`
  amb `target="_top"`, perquè la partida s'obri dins de l'iframe del
  lobby. Spec nou `host-game-end.spec.js`. En GitHub seguirà oberta fins
  que arribe a `main` d'upstream («Fixes #17»).
- **#25** — `/host/game/`: `#playersAnswered` es quedava ocult per
  sempre després de la primera pregunta. Resolt (2026-11-09): `gameQuestions`, `questionCountdown` i
  `nextQuestion()` ara també tornen la visibilitat, no només el text.
  Spec actualitzat a `host-game.spec.js`. Tancada en GitHub a petició
  de l'usuari, sense esperar que arribe a `main` d'upstream (diferent
  de la regla habitual de #17/#21).
- **#26** — `/host/game/`: no es podia saltar la primera pregunta de
  cada partida. Resolt (2026-11-09,
  amb el mateix canvi que la #25): `gameQuestions` també mostra
  `#skipQButton`. Spec actualitzat a `host-game.spec.js`. Tancada en
  GitHub a petició de l'usuari, sense esperar que arribe a `main`
  d'upstream.
- **#27** — Jugadors duplicats a l'amfitrió (`player-join` no deduplicava
  sense token resolt). Resolt (2026-11-10). Tancada en GitHub a petició de l'usuari.
- **#24** — `short-answer`/`numeric` sempre filtrades de "Jugar a
  l'aula". Resolt (2026-11-11):
  era un oblit, no una decisió de producte — `isMultiplayerFreeTypeQuestion`
  és el filtre del mode Multijugador (pantalla compartida, sense
  teclat) i es reutilitzava per error també en "Jugar a l'aula"
  (`host-join` i `buildQuestions()`). Llevat d'eixos dos llocs; el
  filtre seguix aplicant-se, com toca, només en `?mode=multiplayer`.
  Verificat amb una partida real (host + mòbil) contra el contenidor
  de dev amb un qüestionari compost només de `numeric`; test unitari
  nou `gameHelpers.test.js`. De pas, de camí es va afegir un modal de
  detall (stack trace) al visor `/admin/logs` (mateix dia): les entrades amb `meta` (p. ex. `uncaughtException`) ja
  es guardaven senceres però no es mostraven.
- **#22** — Claus d'i18n que falten a `i18n-player.js`
  (`numeric_placeholder`, `text_placeholder`, `submit_free`). Resolt
  (2026-11-11): `tPlayer()`/`t()`
  ignoren el `fallback` i tornen la pròpia clau quan no la troben, així
  que l'alumnat veia el nom literal de la clau. Afegides les 3 claus a
  es/ca/en (`va` cau per fallback a `ca`). Verificat amb una partida
  real contra el contenidor de dev.
- **#23** — Reconnexió trencada a `/player/game/` després de la primera
  vegada. Resolt (2026-11-11):
  `Players.tokens` guarda `{hostId, playerId}` per token, però mai
  s'actualitzava en reassignar `player.playerId` en una reconnexió
  (`player-join` amb token, `player-join-game`), així que la
  reconnexió següent a eixa reassignació ja no trobava la fila via
  `getByToken()` i rebia `noGameFound`. Nou mètode
  `Players.updatePlayerId()` que actualitza alhora el `playerId` i
  l'entrada corresponent de `tokens`, usat als dos llocs reals on es
  reassignava. Test unitari nou (`players.test.js`) que reproduïx la
  seqüència de dos reconnexions. Verificat contra el contenidor de dev
  revertint el fix temporalment: sense ell, ja la primera reconnexió
  forçada fallava amb `noGameFound`; amb el fix, dos reconnexions
  seguides mantenen la partida intacta.

- **#20** — Activar la CSP. Resolt (2026-11-12; tancada en GitHub): `src/server/csp.js`, en mode
  bloqueig. Scripts només del propi servidor, `cdn.jsdelivr.net` i el
  Commons configurat (`EDUTICTAC_COMMONS_URL`); cap script en línia
  (llevats els `onerror` del widget, ara en `edutictac-chip.js`, i
  l'últim `onclick` de `/host/`); `'unsafe-eval'` per a Vue; `/dev/login`
  amb *nonce*. `CSP_REPORT_ONLY=true` per a mode informe. Recorregudes
  totes les pantalles en dev sense cap bloqueig. **Falta provar-la en
  stage** (sobretot Safari d'iPhone/iPad).
- **#28** — Noms d'alumnat duplicats en una partida. Resolt (2026-11-13; tancada en GitHub): decisió de
  l'usuari, noms únics. `Players.findByName()` (sense distingir
  majúscules ni espais); `player-join` rebutja amb
  `playerJoinRejected {code:'nameTaken'}` després de resoldre les
  reconnexions (#27); `/join.html` ho comprova abans d'entrar
  (`GET /api/validate-name`) i avisa «Eixe nom ja està en ús en esta
  partida. Tria'n un altre.»; la sala d'espera torna a
  `/join.html?pin=…&nameTaken=1`.
