# Changelog

<!-- markdownlint-configure-file { "MD024": { "siblings_only": true } } -->

Tots els canvis notables d'EduHoot es documenten en este fitxer.

El format es basa en [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
i este projecte segueix, de manera flexible, el
[Versionat Semàntic](https://semver.org/).

Les versions de l'1.0.0 a l'1.0.7 són una reconstrucció retroactiva a partir
de l'historial de Git (missatges de commit i el camp `version` de
`src/package.json`), ja que este fitxer no existia abans d'ara.

Les versions 1.0.2 i 1.0.5 van tindre en el seu moment una nota de versió
pròpia (`RELEASE-X.Y.Z.md`); el seu contingut ja està integrat ací i als
fitxers corresponents, i els originals es van eliminar.

## [Sense publicar]

### Corregit
- **Partida en directe, talls i recàrregues**: si el professorat recarrega o perd la connexió, recupera el temps que queda de veres, els resultats o el podi, i la classe no torna a rebre la pregunta. Una acció feta sense connexió ja no trau ningú de la partida.
- **Recompte de respostes**: qui ix després de respondre ja no fa tancar la pregunta abans d'hora, i qui torna passat el marge de reconnexió pot respondre.
- **Puntuació**: la pausa ja no resta punts. Un «següent» repetit o saltar durant el compte arrere ja no afecten la pregunta següent, i tornar a començar posa a zero ratxes i respostes.
- **Privacitat de la biblioteca**: el correu de qui ha creat un qüestionari només el rep el rol admin, també en `GET /api/quizzes`, i el testimoni de propietat ja no s'envia al navegador.
- **Privacitat de la partida**: l'alumnat ja no rep els testimonis de reconnexió dels companys ni l'identificador de l'amfitrió (`hostId`), i per a reprendre una fila amb testimoni cal eixe testimoni: el `playerId` a soles ja no val.
- **Catàleg públic**: les imatges incrustades no viatgen en el llistat; la portada es demana a part.
- **Textos**: avisos de reconnexió i de resposta rebutjada en tots els idiomes, i mode fantasma en castellà.
- **Accessibilitat de la partida**: el lector de pantalla anuncia la pregunta, l'enviament i el resultat; les opcions múltiples indiquen si estan marcades; els resultats i el Top 10 són diàlegs amb focus i es poden tancar amb el teclat.

## [2.2.0] - 2026-12-12

### Afegit
- **Com es compartixen els qüestionaris nous** (#39, prova de concepte pendent de validar amb sasogu): la primera vegada que algú amb sessió crea un qüestionari (editor, CSV, generador IA o Kahoot), un modal informa de la tria per defecte (públic i amb còpia permesa), explica per què es recomana i oferix les altres opcions. La tria es guarda en el perfil (`preferences.newQuizSharing`, `PATCH /api/auth/preferences`) i s'aplica als pròxims qüestionaris; es canvia des de «Preferències» o des de l'avís de la importació i del generador IA. Sense sessió, privat com ara (`js/sharingChoice.js`). Textos en `es`, `ca`, `va` i `en`.
- **Títol de la pestanya amb l'usuari** en totes les pàgines: «🛠️ DEV — [usuari] Títol» en dev i stage i «EduHoot [usuari] - Títol» en producció, sense repetir «EduHoot» (`env-badge.js`, `EduhootTitle`).
- **Logs: vista prèvia del detall**: amb el ratolí 500 ms damunt de «Ver» apareix el detall en una finestra que seguix el cursor i es tanca 250 ms després d'apartar-lo; el clic obri el modal de sempre.
- **Catàlegs: «Recordar filtre»**: casella junt a la cerca de la biblioteca, Solo i Multijugador; marcada, el text escrit es guarda en la sessió (clau pròpia de cada pantalla) i es recupera en tornar; desmarcada, no es guarda res (`catalogPrefs.js`).
- **Número del quiz** (`Qüestionari #146`) junt al nom en la visualització del quiz, en Partides i Deures (llistes i detall); la paraula va en l'idioma de la interfície.
- **Detall de respostes en Partides i Deures**: secció «Respostes» amb dues vistes. «Per alumne» (un alumne o tots per a comparar; en deures, cada intent) i «Per pregunta» (totes juntes o una sola), amb el total de cada fila i columna, les respostes parcials pel seu valor i la resposta correcta opcional (casella recordada en la sessió). Ordenable per alumne, pregunta i total; mida de lletra triable (Auto baixa fins a 9 pt i, si no cap, barra de desplaçament); descàrrega en CSV de la vista actual. El servidor ara guarda, en acabar la partida, el valor de les respostes parcials (`ratios`) i `GET /api/homeworks/:code/results` torna les respostes de cada intent.
- **Partides i Deures: filtre de text i total**: camp «Filtrar per quiz o autor» (compartit entre les dues pantalles i recordat en la sessió), «Total: N» o «Total: N de M», i la mateixa opció «96» al paginador que la biblioteca.
- **Del detall d'un quiz a les seues partides i deures**: botons 🕹️ i 🗂️ a la dreta de la barra, que obrin `/create/partidas/` o `/create/homework/` filtrades per eixe quiz (`?quizId=`) amb un avís amb el nom del quiz, «Veure tots» i la icona de l'altra llista. Els botons de la barra són ara només icona amb ajuda emergent; «Deures» passa a «Deure» en singular.
- **Enllaç al quiz**: el títol del quiz en les llistes i en el detall de Partides i Deures du a la seua visualització, només si qui consulta té permís (`quizViewable`, `server/utils/quizAccess.js`). En Deures s'ha llevat la columna «Quiz».
- **Administració: corregir registres** (només admin): canviar el nom d'un participant en una partida acabada o en un deure (a tots els seus intents), llevar-lo del registre i, en deures, llevar un sol intent (la resta es renumeren). Botons ✏️ i 🗑️ per fila en el detall, amb diàlegs propis (`EduhootDialog.prompt`, nou) i rastre en el registre (`admin-action`). Rutes `PATCH/DELETE /api/partidas/:id/participants`, `PATCH/DELETE /api/homeworks/:code/students` i `DELETE /api/homeworks/:code/attempts`; `services/reportEdit.js` reescriu l'informe.
- **Portada: banner del curs obert** (`/curs/`): targeta destacada davall del titular, en els 10 idiomes, amb dos botons per a triar l'idioma del curs (valencià per defecte i castellà; els noms dels idiomes també es tradueixen) i enllaç «Curs» al menú.
- **Detall del quiz: menú superior complet**: Inici, Biblioteca, Partides i Deures (els dos últims, amb sessió), amb els mateixos enllaços i estil que la biblioteca.
- **Targetes de repàs: mini-frases i casella «Mostrar diàleg de resultat»**: la finestra verda o roja en comprovar una resposta mostra una de 25 mini-frases d'encert o de 30 d'error, a l'atzar, en l'idioma de la interfície (`public/data/frases-flashcards/`; cada idioma té el seu propi conjunt d'expressions col·loquials, no traduccions; l'àrab, en darija del Marroc). La casella, activa per defecte i amb ajuda, permet no veure estes finestres. Textos en 9 idiomes.
- **Editor: reordenar les preguntes** (W33): cada targeta té ▲ ▼ i un camp «Mou a la posició»; el paginador segueix la pregunta. Textos en 9 idiomes.
- **Generador amb IA: idioma «Valencià»** (#40-1): opció nova, preseleccionada amb la interfície en valencià; el prompt demana valencià normatiu (AVL).
- **Detector de formes catalanes sense equivalent valencià** (#40-5): `npm run i18n:va` i test; 18 textos completats en valencià.
- **Editor: buidar les preguntes i recarregar-les des de fitxer**: dos botons nous a la barra de preguntes (🗑️ «Buidar preguntes» i 📂 «Reemplaçar des de fitxer…»). El segon admet CSV, XML de Moodle i GIFT, demana confirmació i no guarda res fins a «Guardar quiz». Nou endpoint `POST /api/parse-questions` (llig el fitxer sense guardar-lo; el parseig es comparteix amb `/api/upload-csv`). Textos en 9 idiomes.
- **Només projecció** (proposta 31, segona entrega): opció «Només projecció» en el selector «Mode de partida» de la sala de l'amfitrió. Projecta el quiz sense que ningú s'unisca: s'oculten la llista d'alumnat, el PIN i el QR i les opcions de puntuació, noms, fantasma, aleatorietat i reconnexió d'alumnat (la projecció segueix sempre l'ordre del quiz perquè coincidisca amb el paper), sense el comptador «Han respost 0 / 0», sense PIN ni QR des de la compte arrere, sense «Puntuacions i rànquing» ni punts, amb els resultats mostrant només la resposta correcta (sense percentatges), la pantalla de partida adaptada a tot l'alt de la finestra (també en mòbil) i amb un missatge de fi de projecció acompanyat de fanfàrria i confeti (sense fitxers: so amb Web Audio i confeti en canvas; amb «reduir moviment» el confeti no s'anima), el servidor rebutja qui intente unir-se (també amb la casella marcada abans d'arrancar), no hi ha puntuacions ni ratxa, i en acabar no es guarda informe ni es comunica res a Commons. Pensada per a respondre en paper amb la plantilla.
- **Plantilla de paper** (proposta 31, primera entrega): nova opció «Plantilla de paper (PDF)…» en el desplegable d'exportació de la biblioteca. Un diàleg permet triar l'ordre (el del quiz o aleatori), el marcatge (lletra, forma, color amb lletra o paper en blanc), enunciat, text de les opcions, imatges i capçalera amb nom i data, i recorda les opcions. Genera un PDF imprimible sense solucions (les enquestes s'exclouen; text lliure i numèriques duen una línia de resposta). Les exportacions PDF actuals no canvien.
- **Avís de caducitat de l'informe CSV** (NT21): en acabar una partida, el anfitrió veu quantes hores es conserva l'informe i, si té compte, que també queda en «Partides»; en el lobby d'una partida sense compte hi ha un avís previ. Textos en 9 idiomes.
- **Caducitat de l'informe configurable**: passa de 6 h a **24 h per defecte**, entre 1 i 168 h. Només l'admin la canvia, en «Preferències» de la biblioteca; afecta els informes nous. L'avís amb compte diu també quants dies es guarda l'informe en «Partides» (90).
- **Drecer F8 per a anar a `/admin`** (només si la sessió és d'admin; per a la resta no passa res). Alt+Maj+A s'ha tret, perquè alguns navegadors ja la usen.
- **Generador amb IA: casella «Conservar imatges amb URL»** (activada per defecte i recordada). Les imatges amb URL externa ja no s'esborren en silenci: es conserven i s'avisa de quantes n'hi ha; si es desmarca, s'esborren només en pujar, s'avisa, i el quadre manté les URL.
- **Targetes de repàs**: casella «Validar al voltear» (girar la targeta comprova la resposta triada, sense el botó «Comprobar»), caselles «Mostrar opciones» i «Validar al voltear» també durant la partida i finestra de resultat (verda correcta, roja incorrecta, amb missatge graciós).
- **Llegir les respostes amb TTS** (NT29): botó 📢, diferent del 🔊 de la pregunta, a Solo, a les targetes de repàs i al jugador de Multijugador (en directe i a ritme propi).
- **Time Attack als deures**: casella en crear un deure; l'alumne tria els minuts i respon el màxim dins d'eixe temps (`services/homework.js`, `homeworkTransport.js`).
- **Més opcions en crear un deure**: «Barrejar preguntes» (es barreja una vegada en crear), «Ratxa d'encerts», «Temps extra en preguntes compostes» (25–100 %) i les restriccions de nom «Sense símbols» i «Sense números»; el servidor les valida amb `isValidTypedName`. Totes tenen ajuda en 9 idiomes.
- **Intents per alumne als deures** (W28): taula amb tots els intents, filtre per nom (sense distingir majúscules), posició, errors, sense respondre, ratxa màxima i temps **AvTm** (mitjà), **SuTm** (suma) i **ReTm** (real), i descàrrega en CSV (`GET /api/homeworks/:code/attempts.csv`).
- **Columnes comunes en Partides i Deures** (W29): ratxa màxima i temps AvTm/SuTm; l'informe CSV de la partida afig `rachaMaxima`, `tiempoMedioSegundos` i `sumaTiempoSegundos` (nou `services/answerStats.js`). ReTm és «—» en Partides perquè l'informe no guarda l'inici de cada jugador.
- **Noms de fitxer més clars** (NT27): `partida-<quiz>-<data>-<pin>.csv`, `deure-…` i `intents-…` (nou `services/reportFileName.js`).
- **Ordenació i vista als catàlegs** (NT23–NT25): sis ordenacions (més recents, més antics, millor valorats, més jugats, A-Z, Z-A) a Solo, Multijugador i la biblioteca, i vista de targetes o llista recordada (nou `catalogPrefs.js`). Per defecte: Solo i Multijugador «més jugats», biblioteca «més recents».
- **Diàlegs amb l'estil del projecte** (W31): component `EduhootDialog` (`dialog.js`, `dialog.css`) amb avís i confirmació, foc atrapat, Esc, `role="dialog"` i 10 idiomes; ja substituïx `alert()` i `confirm()` en el creador de quizzes. La resta d'usos, pendent.
- **Generador amb IA en dues vistes, amb ajudes** (NT26): selector **Assistent** (per defecte, en tres passos amb nom i nivell o tema obligatoris) i **Avançat** (tot en una pàgina); «Instrucciones adicionales» ocupa l'espai lliure. La tria es guarda al navegador i, amb sessió, al compte (`preferences.iaLayout`, `PATCH /api/auth/preferences`). Els tipus de pregunta són fitxes i tots els controls tenen ajuda emergent en 10 idiomes (`iaGenerator.css`). La prova de concepte és en `/dev/generador-ia/`.
- **Importació amb ajudes** (NT36): una única vista, amb el nom del quiz a tota l'amplada, els botons de fitxer i de Kahoot amb el mateix estil i ajuda emergent en tots els controls (10 idiomes).
- **Pantalla d'un quiz** (W14, avanç de W17): `/create/quiz/?id=…`, a la qual duen el botó 👁️ i el nom del quiz de la biblioteca. Mostra preguntes (tipus, respostes correctes, imatge, temps i punts) en targetes o llista, amb paginador, casella «Mostrar respostes» i Vertader/Fals en l'idioma del quiz; un bloc d'**estadístiques** (propietari, dates, partides, jugadors, valoració, durada, tipus, rànquing de Solo…, i el correu només per a admins) i els botons de la biblioteca, amb el mateix desplegable d'**Exportar**.
- **Editar una sola pregunta**: des de la pantalla del quiz, l'editor mostra només eixa pregunta (sense «Jugar sense guardar», amb «Guardar»), avisa en eixir només si hi ha canvis («Editar» o «No guardar») i torna a la pantalla i pàgina d'origen. El quiz sense canvis ja no demana confirmació en cancel·lar (també a l'editor complet).
- **Editor de quizzes redissenyat** (`/create/quiz-creator/`): usa l'estil comú de la resta de pantalles (capçalera amb Inici i Biblioteca, recuadres de visibilitat i dades, camps separats, vora groga a cada pregunta); **vista Targetes o Llista** (fins a 3 targetes per fila, 2 o 1 segons l'amplada); **paginador** a dalt, a baix i flotant, amb «Per pàgina»; imatges i vídeos amb mida adaptada a la finestra; el subtítol mostra «Editant quiz ID n · Nom» i canvia en escriure. La correcta es marca dins de cada resposta (botó de ràdio en Quiz i casella en Resposta múltiple), i **Vertader/Fals** té dues opcions fixes en l'idioma de la interfície en lloc de camps de text. S'ha llevat la barra flotant de botons i el camp «Resposta correcta (1-4)».
- **Biblioteca**: botons en l'ordre Editar després de Veure, i Exportar l'últim abans d'Eliminar; el nom del quiz duu a la seua pantalla. A la portada i a l'inici ràpid, «Professorat» i «Accés professorat» passen a dir **Biblioteca**.
- **API**: `GET /api/quizzes/:id` torna també `ownerNickname`, les dates i la valoració, i `ownerEmail` només a admins.
- **Ajuda emergent en el Generador IA i en Importar**: la primera vegada que s'obri la secció (en el generador, per cada vista) es mostra un modal que explica com funciona, amb «No tornar a mostrar» i una icona «?» per a tornar-hi. `EduhootDialog` admet una casella opcional i llista numerada.
- **Peu comú en «Deures» i «Partides»** (NT35): el mateix peu que la biblioteca, amb la versió i els enllaços de privacitat, galetes i codi font.

### Canviat
- **En acabar d'importar o de crear amb IA**: botons «👁️ Vore», «✏️ Editar» i «▶️ Jugar», en este orde (abans només «Jugar» i «Editar», o «Jugar» i «Vore el quiz»), amb l'emoticona separada del text. L'avís de com es crearà el qüestionari ix en verd (públic), taronja (per enllaç) o roig (privat).
- **«cuestionario» en castellà**: els 82 textos `es` que deien «quiz»/«quizzes» diuen ara «cuestionario»/«cuestionarios»; el tipus de pregunta, «Respuesta única (1 correcta)».
- **Terminologia en valencià i català** (#41, acordada amb sasogu): «qüestionari» en lloc de «quiz» (87 textos) i «Resposta única (1 correcta)» per al tipus de pregunta; «Ordenació» i «Vertader / Fals» en el creador i el generador IA; «Pregunta següent» en tots els modes; sense «amfitrió» (es reformula sense subjecte o es diu «qui dirigix la partida»); «Editar en el creador»; infinitiu en botons, caselles i opcions i imperatiu en instruccions i avisos (56 textos). Test `i18nTerms.test.js`, que impedix que tornen les formes descartades.
- **Editar una sola pregunta** (`/create/quiz-creator/?id=…&question=N`): una targeta destacada mostra el qüestionari al qual pertany (número i nom), sense poder canviar-lo.
- **Administració** (`/admin/sync`, `/admin/stats`, `/admin/logs`): mateix aspecte que la biblioteca (capçalera amb logo, botons, barres de filtres, taules, paginador i targetes); `admin.css` i el nou `adminSync.css` només duen el propi de cada pantalla.
- **Taules del detall**: la taula «Per pregunta» de Partides i Deures s'ordena per qualsevol columna; el percentatge d'encert compta les parcials pel seu valor («67 % (2/3) · 1 parc.»).
- **Deures**: la secció «Intents per alumne» només apareix si el deure admet més d'un intent; en el detall ja no es repeteix el nom del quiz junt a l'estat.
- **Llistes de Deures i Partides**: els amples de les columnes van per classe i no per posició (la columna del propietari, només per a admins, ja no els descol·loca), de manera que «Límit» i «Intents» no se solapen.
- **Camps desactivats**: es distingeixen dels actius (apagats, vora discontínua i cursor de «no permés») en la creació i els modals.
- **Generador amb IA (CSV): idiomes i disseny**: el desplegable d'idioma ofereix els mateixos 10 idiomes que la interfície (dues lletres: CA, VA, ES…) i per defecte té el de la interfície, que continua mentre no es trie a mà; el prompt els té en compte (nota de valencià AVL i de darija marroquina). Idioma i nombre de preguntes més estrets, el tema més ample i les instruccions extra en 3 files. Etiquetes més curtes en els 10 idiomes («Idioma», «Preguntes», «Nivell», «Tema»).
- **Portada: els botons del titular usen els textos del peu** (Inici ràpid, Jugar, Sol, Multijugador, Biblioteca), cadascun en el seu idioma.
- **Generador amb IA (CSV): «Indicar quantitat segons el tipus»**: casella nova (desmarcada per defecte) als tipus de pregunta. Amb ella, cada tipus marcat té el seu nombre de preguntes, el quadre «Preguntes» queda bloquejat i mostra la suma, i en marcar-la es repartix el total entre els tipus (el que sobra, als primers). El prompt rep `preguntas_por_tipo` amb la quantitat exacta. Textos en 10 idiomes.
- **Generador amb IA: botons en acabar la pujada**: al costat de «Jugar» ixen «Vore el quiz» i «Anar a la biblioteca».
- **Generador amb IA: aspecte d'assistent** (pantalla de crear): l'indicador de passos de la vista «Assistent» passa a emoticones grans (📝 🤖 📤) sobre cercles numerats units per una línia (ambre el pas actual, verd els fets; en mòbil s'oculten les etiquetes), la importació té capçaleres amb emoticona per panell, i la vista «Avançat» mostra cada panell amb capçalera d'emoticona i número i els passos del prompt com a targetes numerades. Sense textos nous.
- **Quiz nou públic i amb còpia permesa per defecte** (issue #39): amb sessió, l'editor, el CSV, el quadre d'IA i la importació de Kahoot creen el quiz públic i amb «Permetre còpia» (es pot canviar abans de guardar o després en la biblioteca), amb un avís visible en el CSV i en el quadre d'IA. Sense sessió continua privat, perquè un quiz públic anònim no es pot editar després. No canvia els quizzes existents ni el que s'assumix quan falta el camp en dades antigues, ni la còpia d'un quiz (continua privada i sense còpia).
- **Icones ⏱️ i 👻 de Solo**: passen del 300 % al 200 % del tamany original (48 px en escriptori, 42 en mòbil), perquè ocupen menys alt.
- **Generador amb IA: el nom del quiz i almenys una etiqueta (nivell o tema) són obligatoris** per a pujar-lo.
- **Paginador a 6 per defecte** (W24): «Partides» i «Deures» mostren 6 elements per pàgina mentre no es trie un altre valor (abans «Ajustar a la finestra», que continua disponible).
- **Crear un quiz** (NT31–NT34): en guardar amb sessió es torna a l'origen (`?from=`, el referrer o la biblioteca); el nom exigix almenys 3 caràcters (client i servidor en crear; editar quizzes antics amb nom curt segueix permés); un únic avís llista tot el que falta i el focus va al primer camp; en obrir un quiz nou el focus va al nom; les preguntes sense text bloquegen el guardat en lloc d'esborrar-se; amb nom buit el servidor desa «Quiz N».
- **Grup «Noms» de la sala** (NT20): només és visible i actiu quan l'alumnat escriu el seu nom.
- **Lectura TTS en l'idioma del quiz** (NT22): usa l'idioma del contingut, no el de la interfície.

### Corregit
- **Llista buida de deures** (#41-6): el text nomenava el botó 📚, però el de crear un deure és 📑 (nou idiomes).
- **Imatges d'un quiz sincronitzat sense imatges** (NT42): les imatges pujades (`/uploads/quiz-images/`) s'enviaven amb `Cross-Origin-Resource-Policy: same-origin`, de manera que un altre entorn (dev, stage) que les enllaça amb la URL completa no les podia mostrar. Ara es poden incrustar des d'un altre origen.
- **Partida amb dues files del mateix alumne** (NT40): qui perdia la connexió més de 40 s, eixia o l'expulsaven i tornava amb el mateix nom obria una fila nova i l'informe en duia dues. Ara retoma el seu resultat (`Players.takeDeparted`). En informes antics amb el nom repetit, el detall («Per alumne» i «Per pregunta») ja no barreja les respostes: les llig per posició i distingeix els homònims com «Zeus» i «Zeus (2)»; l'admin pot llevar o canviar el nom d'un d'ells.
- **Comptadors de la biblioteca** (NT40): «partides» i «jugadors» d'un quiz comptaven només qui seguia connectat en acabar una partida «Al seu ritme» i res en les tancades per inactivitat. Ara sumen tot l'alumnat de l'informe, i en arrancar el servidor els comptadors endarrerits es pugen fins al registre de partides (`services/quizStatsRepair.js`; mai es baixen).
- **Detall de respostes en mòbil**: els textos ocults de les cel·les eixamplaven tota la pàgina.
- **Solo: ranking i nom en acabar també en quizzes per enllaç i privats**: abans el servidor només acceptava el ranking de Solo per a quizzes públics (en els altres no es demanava el nom i eixia un error). Ara val per a qualsevol quiz que qui juga puga usar (el privat, només el seu propietari).
- **Editar una sola pregunta no comprova nom ni etiquetes ni les altres preguntes**, i el servidor ja no exigix etiquetes si el quiz guardat no en tenia (es pot editar un quiz heretat sense etiquetes).
- **Targetes de repàs: sense opcions a la vista no es comprova** una pregunta de triar (abans es donava per fallada); passa a l'autoavaluació «Ho sabia / No ho sabia».
- **Targetes de repàs: una targeta deixada sense contestar es comporta, en tornar-hi, com si s'hi arribara en ordre**: es pot comprovar de nou i no conserva l'opció triada a mitges.
- **Moodle XML** (#40-6, #40-7): el cert/fals s'exporta amb els textos `true`/`false` que Moodle espera (abans Aules podia corregir-lo al revés) i les enquestes s'exporten com a opció múltiple sense puntuació (nota 0). La importació reconeix les dos coses.
- **QR de la sala sense servei extern** (#40-2): es genera al navegador (llibreria MIT `qrcode-generator`); l'enllaç de la partida ja no ix cap a un tercer.
- **SCORM** (#40-8): obrir l'activitat sense jugar ja no registra un intent amb un 0 % a l'LMS.
- **Documentació** (#40-4): el README i `ARCHITECTURE.md` ja no neguen l'avanç automàtic ni els noms aleatoris, i `ARCHITECTURE.md` passa a ser una visió general breu; el botó de deures del manual és 📑.
- **Terminologia**: «A son ritme» passa a «Al seu ritme» en tota la interfície.
- **Controls de compartir de la biblioteca** (NT30): el desplegable de visibilitat i la casella «Permetre còpia» es posen al dia quan el quiz canvia fora d'ells (per exemple, en editar-lo); abans podien mostrar els valors antics. En tornar amb «Enrere», la llista es recarrega.
- **«Mostra tots els usuaris» (admin)** de «Partides» i «Deures»: es recorda durant la sessió i és la mateixa casella en les dos pantalles (NT18).
- **Pàgina 404** traduïda a tots els idiomes (fr, de, it, pt, bg, ar; NT17).
- **Targetes de repàs**: «Elegir otro quiz» no mostrava res si s'havia entrat per enllaç directe (NT28).
- **Temporitzador de la partida en directe**: mostrava la clau `timeLeft` en lloc de «Temps restant» (el traductor genèric de la capçalera trepitjava el text). Ara es tradueix en tots els idiomes.
- **Generador amb IA**: un quiz pujat des del quadre sense nom s'anomenava «ia» (el nom del fitxer intern); ara el fitxer porta el nom del quiz. Una URL d'imatge amb `;` sense cometes ja no desplaça les columnes en esborrar-la.
- **Quiz nou amb sessió** (NT33, NT34): s'hi desen l'idioma, la llicència i la descripció (abans es perdien) i els errors del servidor es mostren en lloc de quedar en silenci.

## [2.1.0] - 2026-12-04

### Afegit
- **Cerca sense accents ni majúscules** a les biblioteques (Biblioteca, Solo i Multijugador), per paraules en qualsevol ordre i també en la descripció i el propietari.
- **Logs**: `report-download` (resultat, motiu del rebuig i origen del CSV) a les tres rutes d'informe, `admin-action` quan l'administració actua sobre partides o deures d'altres, i `loggedIn` a `host-join`.
- **Paginador a `/admin/sync`** (10 per pàgina per defecte, mida recordada) a la llista d'exportar i a la previsualització.
- **Administració: atall `Alt+Maj+A`** per a anar a `/admin` des de la portada, la biblioteca, Partides i Deures. Només actua amb sessió d'admin i no s'activa escrivint en un camp ni en les pantalles de joc.
- **Sincronitzar Stage ↔ producció** (`/admin/sync`, només admin): paquet descarregable amb qüestionaris, partides i deures seleccionables, en els dos sentits. Previsualització sense escriure, acció per element (ometre, sobreescriure, còpia), propietari per correu, noms de l'alumnat ofuscats per defecte, imatges per URL completa o incloses, i confirmació escrivint el nom de l'entorn. Vore `docs/SYNC_ENTORNS.md`.
- **Imatge de fons al 40 % i 50 %** a Biblioteca, Partides i Deures.
- **Administració: veure totes les partides i tots els deures** de tots els usuaris amb una casella a «Partides» i «Deures» (apagada per defecte; mostra el propietari). L'administració també pot veure resultats i CSV, acabar i esborrar les d'altres usuaris; recuperar una partida en curs continua sent només del seu propietari.
- **Generador amb IA**: admet correspondència, ordenació i enquesta (caselles, prompt i vista prèvia).
- **Logs de diagnòstic**: tipus de partida (`gameMode`, fantasma, Time Attack, avanç), esdeveniments de deures, arrencada i aturada del servidor, caigudes i reconnexions de l'anfitrió, motius de rebuig d'unió, pila i `reqId` als errors de ruta (`X-Request-Id`).

### Corregit
- **Sincronització**: les dates tornen a ser dates en sobreescriure; una partida o un deure el qüestionari del qual no viatja s'importa sense enllaç (no apunta a un altre id); sobreescriure un deure conserva els intents reals del destí; un paquet amb `syncOrigin` mal format es rebutja abans d'escriure.
- **Parada del servidor**: les partides «Al seu ritme» en curs es guarden al moment abans d'eixir (un desplegament ja no perd l'últim avanç).
- **Recuperar una partida amb compte per PIN**: només ho pot fer el seu propietari; `/dev/` i `/dev` són la mateixa entrada (per rol d'admin).
- **Persistència de «Al seu ritme» (revisió de Copilot)**: només es guarden les partides amb compte (una anònima es podia recuperar amb el PIN); expulsats i qui ha eixit sobreviuen a un reinici; guardats i esborrat per PIN es fan en cua; una partida acabada s'esborra i no es reobri; esborrar una partida en curs de «Partides» ja no la torna a crear; el temporitzador del Time Attack es rearma en reiniciar.

## [2.0.3] - 2026-12-03

### Afegit
- **Regles dels noms de jugador (opcions avançades)**: «Sense símbols» i «Sense números» al lobby; el nom admet lletres, números i `. - _` (el punt, el guió i el guió baix mai al principi, tret del `_`), de 3 a 20 caràcters. La regla és una sola funció compartida (`public/js/nameRules.js`) i l'alumnat veu un subtítol amb la regla activa; si l'anfitrió la canvia (`setNameRules`), la pantalla d'unió s'actualitza amb la finestra ja oberta.
- **Pantalla d'unió i sala d'espera de l'alumnat**: mostren el mode de partida (⛔ en directe amb l'avanç, manual o en segons; 🟢 «Al seu ritme») amb els colors dels avisos de l'anfitrió, i s'actualitzen si l'anfitrió el canvia abans de començar (`setLobbyMode`). Si l'anfitrió tanca la partida, la pantalla d'unió torna a demanar el PIN amb un avís.
- **Capçalera compartida de l'anfitrió**: logo, títol del quiz amb 👻/⏱️, PIN, QR i URL (`hostJoinHeader`) es veuen igual al lobby i durant la partida (en directe i «Al seu ritme»), amb el selector d'idioma curt; els avisos ⛔/🟢 van sota la URL.
- **Rànquing integrat a la llista de progrés («Al seu ritme»)**: amb la casella de puntuacions, cada línia porta la posició i els punts i la llista es reordena; sense la casella, per ordre alfabètic.
- **Animació de final de partida de l'alumnat**: pluja d'emoticones segons el lloc (🥇🥈🥉, aplaudiments) o, sense rànquing, confeti i festa 🎉; respecta «reduir moviment».
- **Encapçalament del jugador**: un 50 % més gran, amb la icona triada, el nom en verd fluorescent, els punts un 75 % més grans en groc corporatiu que vira a roig segons la ratxa, i el PIN amb l'estil del lobby a mitja mida.
- **Partides i Deures**: el valor de «Temps» de cada partida porta color segons l'estat; els botons de navegació Biblioteca, Partides i Deures tenen el color de la seua pantalla; la portada mostra enllaços a Partides i Deures si hi ha sessió de professorat, i el menú de la portada va en una fila pròpia (centrat) amb el botó de tres barres en pantalles reduïdes.
- **`/inicio`**: botó cap a la portada amb el logo, i «Instal·lar app» sempre visible (sense l'avís del navegador explica com instal·lar-la a mà).
- **«Partides» mostra les partides «Al seu ritme» en curs (W16, fase 2)**: es registren en llançar-les (si les crea un usuari amb compte), amb el seu avance («En curs · 3 de 12 han acabat»); en acabar, el mateix registre es completa amb l'informe i la caducitat de 90 dies. Si es tanquen per inactivitat, es completa amb el que hi ha. Les que queden en curs sense recuperar-se s'esborren als 14 dies.
- **«Partides»: recuperar o acabar una partida «Al seu ritme» en curs (W16, fase 3)**: botó «Recuperar» (torna a la vista de l'amfitrió pel PIN; si la partida no té amfitrió, només hi pot tornar el seu propietari) i «Acabar» (doble pulsació; cada alumne rep el seu resum i es guarda l'informe), amb `POST /api/partidas/:id/finish`.
- **Inactivitat de les partides «Al seu ritme» (W16, fase 4)**: es manté el marge d'inactivitat de l'opció avançada (de 30 a 60 min); ara qualsevol avanç de l'alumnat el reinicia (no només «pregunta següent») i els temps triats per l'amfitrió sobreviuen a un reinici del servidor.
- **Partides «Al seu ritme» que sobreviuen a un reinici del servidor i a l'absència de l'amfitrió (W16, fase 1)**: l'estat de la partida i de cada alumne es guarda a MongoDB (col·lecció `liveGames`, còpia amb 2 s de marge) i es recupera en arrancar; si l'amfitrió tanca la finestra, la partida ja no s'esborra als 2 minuts (només la tanca la inactivitat). L'alumnat recupera la partida amb el seu token. Només «Al seu ritme» ja llançada; en directe no canvia.

### Corregit
- **Verdader/Fals**: les etiquetes es tradueixen pel contingut i no per la posició, així «true»/«false» ja no es queden sense traduir quan les respostes estan barallades o guardades a l'inrevés.
- **Desplegable de música**: les opcions no seleccionades es llegien (text blanc sobre llista clara) a la pantalla «Al seu ritme» de l'anfitrió.

### Canviat
- **Lobby de l'anfitrió**: opcions en targetes (sense selector de vista), grups avançats, avisos de «No tanques esta finestra» / «Pots tancar-la», textos curts i selector d'idioma curt per defecte en totes les pàgines.
- **Textos d'ajuda**: «Mode de partida» i «Inactivitat abans de tancar» expliquen la recuperació des de «Partides» i el reinici de la inactivitat.

### Eliminat
- **Preferència `hostOptionsView`** (vista A/B del lobby) de `/api/auth/preferences`; la pàgina de proves `/dev/anfitrion`.

## [2.0.2] - 2026-12-02

### Afegit
- **Time Attack en Solo (proposta 30, fases 1 i 2)**: casella «Time Attack» amb un únic cronòmetre per a tota la partida (minuts triats per qui juga, 1–180), sense temps per pregunta; 1000 punts per encert (sense bonus de rapidesa), el rellotge no corre en la finestra de resultat ni en la pausa, «Passar» es manté i en acabar el temps la partida acaba. És compatible amb el mode fantasma (marca pròpia per durada) i té **rànquing apart i per durada** (`mode` i `timeAttackMin` en cada puntuació; pestanyes Normal i Time Attack al catàleg). Icones ⏱️ i 👻 grans sota la capçalera. Textos en 9 idiomes. 
- **Time Attack en «Al seu ritme» (fase 3)**: casella pròpia en la sala d'espera de l'amfitrió (només en «Al seu ritme»); cada alumne tria els seus minuts (1–180) abans de començar i el servidor porta un cronòmetre global per alumne: 1000 punts per encert, sense temps per pregunta, i en acabar el temps la seua partida acaba (la pregunta en pantalla no compta). El rànquing de l'aula mostra els minuts de cada alumne i avisa que les durades són diferents. Els deures no en tenen. Textos en castellà, anglés i català (la resta cauen a l'anglés).
- **Fantasma visible en la sala d'espera de l'alumnat**: l'amfitrió avisa en activar-lo (`setLobbyGhost`) i l'alumnat veu 👻 junt al títol del quiz.
- **Entendre el quiz en un altre idioma (W15)**: la pregunta i les respostes porten l'atribut `lang` amb l'idioma del contingut del quiz (el camp «Idioma del contingut»), perquè el navegador òfrega traduir-les encara que la interfície estiga en un altre idioma. En Solo (i targetes), Multijugador, Jugar a l'aula i deures. El servidor envia `quizLanguage` a l'alumnat. Serveix per a entendre, no per a avaluar (les respostes escrites no es tradueixen).
- **Les llistes recorden la pàgina**: biblioteca, catàlegs de Solo i Multijugador, Mis partidas i Mis deberes conserven l'última pàgina en tornar del detall o en recarregar.
- **Passar quizzes d'Stage a producció**: guia en `docs/QUIZZES_STG2PROD.md` i script `src/scripts/convert-stage-quizzes.js` (id nou a continuació del més alt de producció, propietari de producció pel correu, estadístiques a zero, sense quizzes de prova ni duplicats, i llista de les imatges pujades que cal copiar). La importació d'administració ara conserva `language`, `license` i `description`, que abans es perdien.
- **Deures i Partides, detall més semblant**: el detall d'un deure té el botó «Tancar» de capçalera, com el de partida, i ja no du l'enllaç «Deures»; el detall d'una partida amaga la llista de partides i el paginador; i tots dos mostren el percentatge d'encert per participant.
- **Stage redirigix a producció** (`src/server/stageGate.js`): tothom va a producció (302), tret de qui entra per `/dev` com a admin (cookie de 90 dies, sense cap clau). Sense sessió, `/dev` porta al login d'Authentik; l'admin hi veu el botó «Redirecció de Stage» (🔄 activa / 🌐 desactivada); la resta va a producció. Per defecte està apagada. També `GET`/`POST /api/admin/settings/stage-redirect`; `STAGE_REDIRECT=off` l'apaga. Stage no s'indexa (`X-Robots-Tag` i `robots.txt`). La comprovació de salut de Docker usa ara `/api/version`.
- **Finestres xicotetes (mòbil, tauleta o PC; fins a 760 px d'ample o 520 px d'alt)**: els botons de text passen a emoticones per a guanyar espai, amb el text només per a lectors de pantalla i com a títol: flashcards (⬅️ ✔️ 👁️ ➡️ ✅ ❌), resultats de Solo, jugador (✔️ enviar, 🚪 eixir, ✋) i amfitrió (⏭️ ✕ ➡️ ⏸️ ⏹️ 🏆 ⬇️). Les confirmacions mantenen el text. Estil comú en `brand-unify.css` (`.mi-btn`, `data-ico`).
- **Paquet SCORM de Solo (W4)**: la biblioteca exporta un qüestionari públic o per enllaç com a paquet **SCORM 1.2** o **2004** (ZIP generat en el navegador, `src/public/js/scorm-pack.js`). L'embolcall mostra `/solo/?id=…&scorm=1` en un iframe i passa a Moodle/AULES la nota final (percentatge d'encerts; aprovat a partir del 50 %), sense perdre una nota millor d'un intent anterior. Solo, amb `scorm=1` en un iframe, envia el resultat amb `postMessage` i amaga les eixides cap a la resta d'EduHoot. Només `/solo/?scorm=1` es pot incrustar en l'LMS (CSP `frame-ancestors` per a eixa ruta; la resta d'EduHoot continua només amb el mateix origen), sense configurar el servidor; `SCORM_FRAME_ANCESTORS` opcional ho limita als orígens de l'LMS. 
- **Biblioteca, exportació en un sol desplegable**: en la vista de targetes i en la de llista, un únic botó amb l'emoticona 📤 reunix totes les opcions per qüestionari: CSV i XML de Moodle (al principi), PDF, DOCX, ODT i SCORM. Desapareixen els botons ⬇️ i Moodle i el desplegable ample de les targetes.

### Corregit
- **Etiqueta al peu de pàgina en producció**: `/api/version` la torna també quan el desplegament deixa `APP_TAG` buida; el `Dockerfile` la guarda en `/app/.app-tag` en construir la imatge i el servidor la llig d'ahí (`src/server/appTag.js`). En dev, el peu mostra el commit curt de Git (`docker-compose.yml` munta `.git` en només lectura).

### Canviat
- **Portada, bloc final**: el titular «Lliure, gratuït i teu» passa a 8 frases que canvien en cada recàrrega (com el titular de dalt), sense la paraula «gratuït», que podia fer pensar en suport gratuït: «Programari lliure, fet per i per a la comunitat», «Lliure, obert i teu», «Teu per a usar, estudiar i millorar», etc., en els 10 idiomes. La clau `cta_h2` desapareix de `promo.js` (ara `cta_h2_1`…`cta_h2_8`).

## [2.0.1] - 2026-11-28

### Afegit
- **Avís «Prova les novetats d'EduHoot»** (biblioteca): l'administració el mostra o l'amaga per a tots els usuaris amb el botó 🧪 que només ella veu, al costat de l'avís. Es guarda al servidor (`appSettings`, `stageNoticeVisible`, per defecte `true`); `/api/env` el torna i `POST /api/admin/settings/stage-notice` (rol admin) el canvia.

### Canviat
- **Navegació**: l'editor de qüestionaris, Mis partidas i Mis deberes tenen també «Inici»; multijugador té «Biblioteca» (només si s'hi arriba des de la biblioteca, com solo); el panell d'estadístiques i els logs tenen «Inici» i «Biblioteca». L'amfitrió i l'alumnat en partida queden com estaven.
- **Biblioteca**: la capçalera és Partides, Deures, Preferències i, a la dreta, el selector d'idioma amb dues lletres (també a Partides, Deures i l'editor); les etiquetes «Mis partidas» i «Mis deberes» passen a «Partidas» i «Deberes» (els títols de les pantalles no canvien); el títol del llistat és «Catàleg de qüestionaris» i el missatge de llista buida ja no diu «importats». El botó ⚙️ (només admin, al costat del 🧪) du al panell d'administració. El botó «Crear» (cap al creador, sempre visible) és a la capçalera del catàleg i a l'estat buit.
- **Portada**: en dev i stage, un clic al logo d'EduHoot mostra o amaga el distintiu d'entorn; en producció el logo ja no és un enllaç i només conserva l'animació.
- **`/dev/login`**: enllaços a «Inici» i «Biblioteca».

### Corregit
- **Seguretat: «Mostrar respostes» desactivat**: el servidor enviava a l'alumnat la llista de jugadors amb l'historial de respostes (què van enviar i si van encertar), amb la qual es podia deduir la solució. Ara s'hi treu l'historial (`studentPlayersOf`) a `questionOver` i en reconnectar. L'amfitrió continua rebent-ho tot.
- **Accessibilitat**: el roig dels botons de sortir i de cancel·lar la partida passa de `#da4453` (4,26:1) a `#cc3f4f` (4,78:1 amb text blanc, WCAG AA).
- **Docker Compose**: `CSP_REPORT_ONLY` arriba al contenidor (abans definir-la a `.env` no tenia efecte).
- **Paginador del catàleg**: en solo, flashcards i multijugador s'amaga quan ja hi ha un quiz triat (abans quedava visible, sobretot la barra flotant).
- **Proves**: la suite de Playwright (1376 proves) passava del límit de 15 min del workflow; ara 45 min i 4 workers.

## [2.0.0] - 2026-11-27

### Afegit
- **Titular de la portada**: una frase motivadora diferent en cada recàrrega, en gran i al mateix lloc on abans anava «Que l'aula no es quede sense ganes». Són 11 frases (10 originals i el titular de sempre) per a l'alumnat i el professorat, en els 10 idiomes, sense punt final i de longitud semblant; mai repeteix la de la vegada anterior i, en canviar d'idioma, es manté la frase i es tradueix.
- **Promo, «I a més…»**: 12 característiques a la quadrícula en PC i 6 en mòbil i tauleta (ordenades per importància), i el botó **«Totes les característiques»**, que desplega la resta fins a 33 (en els 10 idiomes).
- **Alemany, italià, portugués, búlgar i àrab del Marroc**: tota la interfície traduïda (portada, alumnat i tasques, `/inicio/`, Solo, lobby i pantalla de l'amfitrió, multijugador, biblioteca, editor de qüestionaris, deures i Mis partidas). A més a més, un desplegable amb les inicials (FR DE IT PT BG AR) a la dreta dels botons CA VA ES EN. L'àrab escriu de dreta a esquerra: el document canvia de sentit (`dir="rtl"`). Traduccions sense revisar per persones natives.
- **Pàgina inicial a triar**: la promo és la portada per defecte. Si en ella es tria «Inici ràpid», es guarda al navegador i `/` entra directament a `/inicio/` (conservant `?lang=`). El caixet d'EduHoot a l'inici ràpid fa el contrari i torna la promo com a pàgina inicial (`js/home-pref.js`, clau `eduhoot-home`).
- **Inici ràpid**: el selector d'idioma va dins del requadre dels botons, a dalt a la dreta.
- **Selector d'idioma propi sempre visible**: el xip de Commons només ofereix ca, va, es i en, així que ja no amaga el selector de cada pantalla (si és fix dalt a la dreta, baixa per sota del xip). A la promo, `#promo-lang`.
- **La portada (`/`) és ara la promo**, amb els enllaços de l'antiga portada (jugar a l'aula, multijugador, jugar sol, accés professorat i instal·lar l'app), testimonis en carrusel (3, marcats com a exemple) i l'opció **Inici ràpid**. L'antiga portada viu a `/inicio/` amb l'aspecte de la promo (targeta de vidre, botons amb emoticones i els mateixos efectes). Tornar d'Authentik porta a la promo.
- **Francés (`fr`) a tota la interfície**: alumnat, anfitrió, solo, multijugador, biblioteca, creador, deures, partides i promo; també la veu (`fr-FR`), les dates, el paginador, el xip i l'opció «Francés» del generador d'IA. Les traduccions estan sense revisar per una persona nativa.
- **Vertader/Fals en l'idioma de qui juga**: les dues opcions es mostren en l'idioma de la interfície a l'alumnat, l'anfitrió, l'autoritme, solo i multijugador (`js/tfLabels.js`), encara que el quiz tinga «true/false» o el text buit. Un text propi (p. ex. «Cierto») es respecta.
- **Pàgina de promoció**: portada de presentació amb el mateix aspecte que la portada i la biblioteca (fons blau, Raleway, targetes de vidre, botons grocs), targetes que reaccionen al ratolí i al clic, emoticones de la biblioteca, xip d'Authentik, peu comú d'EduTicTac amb la versió (i l'etiqueta a stage) i selector d'idioma (ca, va, es, en, fr). El testimoni és d'exemple i s'ha de substituir.
- **Enllaç d'entrada a la sala de l'anfitrió**: sota el PIN i el QR, l'enllaç complet amb el PIN i un botó per copiar-lo (icona 🔗; durant 2 s canvia a ✅). El text es pot seleccionar per copiar-lo a mà.
- **Paginador del catàleg de solo i multijugador**: el mateix que el de la biblioteca (Anterior, selector de pàgina, Següent i mida de pàgina), amb una barra flotant quan el paginador de baix no es veu.
- **Resultats de cada partida a Mis partidas**: botó «Resultats» (📊) a les targetes i al detall. Mostra la classificació per alumne i els aciertos, fallos, parcials i sense respondre per pregunta. Llig l'informe guardat (`GET /api/partidas/:id/results`, només les pròpies).
- **Esborrar partides**: botó 🗑️ a Mis partidas (targetes i detall), amb confirmació en dos clics (`DELETE /api/partidas/:id`, només les pròpies).
- **Vista de llista o de targetes** a la biblioteca, Mis partidas i Mis deberes. Es recorda al navegador; el desplegable d'imatge de fons només apareix en targetes.
- **Imatges dels quizzes fora del projecte**: `QUIZ_IMAGES_DIR` tria la carpeta on es guarden. En dev és un volum de Docker (`eduhoot_quiz_images`); stage i producció no canvien.
- **Preguntes d'ordenar** (feature 7): el tipus `order`, amb editor, partida en viu, solo, flashcards, multijugador local, autoritme, deures, exportació a documents, Moodle XML i CSV.
- **Música a solo**: selector de tema a la pantalla inicial, amb l'opció «Sense música» (també al lobby de l'anfitrió i a la vista de juego).
- **Ajudes «?»** a les opcions de la pantalla inicial de solo.
- **Tiempo extra en preguntes compostes**: el marge de temps de la correspondència també s'aplica a ordenar.
- **Vídeos «aprén i després respon»** (feature 24): una pregunta pot anar precedida d'un vídeo que l'alumnat mira abans de respondre. Funciona a l'aula (el vídeo es reprodueix a la pantalla de l'anfitrió), a l'autoritme, a solo i a les flashcards. Al lobby, «Inici del vídeo (s)» només apareix si el quiz té alguna pregunta amb vídeo.
- **Autoritme: puntuacions a l'anfitrió**: la pantalla de progrés té la casella «Mostra puntuacions i rànquing a l'anfitrió» (desactivada per defecte). Activada, l'anfitrió veu els punts, el Top 10 i el podi final. Els alumnes segueixen la casella «Puntuacions i rànquing» del lobby.
- **Mode fantasma** (feature 26): opcional a l'aula (casella a l'anfitrió, desactivada per defecte) i a solo. Compara la partida amb la millor marca del quiz, pregunta a pregunta, sense competir pel rànquing; la marca és compartida entre solo i aula. Proves de concepte a `/dev/`.
- **Biblioteca: valoració amb estrelles i paginació per compte**: es poden valorar els quizzes públics; la mida de pàgina es guarda al compte; barra de paginació flotant i desplegable de pàgina. L'API de la llista de quizzes torna les valoracions i les preferències de paginació.
- **Flashcards**: opcions amb la forma i el color de les respostes del joc, casella per mostrar-les, imatge damunt, disposició (2×2, una columna si no caben, vertader/fals), targeta que creix sense scroll i vídeo 16:9 dins de la finestra; resum final en una fila pròpia.
- **Música de fons a l'autoritme** (pantalla de l'anfitrió), títol de la pàgina i cursor al títol de l'editor.

### Canviat
- **Tipografia i botons comuns**: totes les pantalles (excepte la portada `/`) usen Raleway, i els botons amb classe `btn` tenen els mateixos radis (10 px). Fitxer `css/brand-unify.css`.
- **Sala de l'anfitrió**: la llista de jugadors va just sota el PIN i el QR, abans de les opcions de partida; Iniciar i Cancelar tenen la forma i els colors de la biblioteca.
- **Multijugador**: la capçalera i el catàleg tenen la mateixa disposició que solo; el catàleg usa tons blaus i l'epígraf és «Multijugador local».
- **Partida de l'anfitrió**: el botó de reproduir/pausar al costat del temps restant és el doble de gran i està centrat amb els segons.
- **Mis partidas**: la fila de botons de cada targeta va en flex, amb la papelera a la dreta (com a Mis deberes).
- **Capçalera i controls unificats** a biblioteca, Mis partidas i Mis deberes: mateixos enllaços, mides i paginador. El botó «Detalle» diu ara «Lista» (Llista, List).
- **Taules de detall**: les columnes secundàries tenen amplada fixa i el nom del quiz ocupa la resta. Canvien a files segons l'amplada del recuadre, no de la finestra.
- **Mis deberes**: títols complets, id del quiz a la columna Quiz (el nom al tooltip), columnes abreujades (Alum, Term, Acab) i botons amb emoticona i tooltip.
- **Biblioteca (detall)**: sense columna de creació i modificació; columnes abreujades.
- **Preferències**: el panell és més clar, mostra el nom visible desat en obrir-les, i el botó «Tancar» va a sota, centrat.
- **Lobby**: les opcions de «Mode de partida» són «En directe» i «A su ritmo» (sense la descripció entre parèntesis, en els tres idiomes).
- **Lobby**: l'icona d'EduHoot va a l'esquerra del títol del quiz, i el PIN i el QR a la dreta; en pantalles estretes, tot en una columna.
- **Autoritme**: els botons tenen els colors, l'ombra i l'efecte en passar el ratolí dels del lobby.
- **Solo**: la pantalla inicial reparteix els controls verticalment, com les flashcards, i les etiquetes són «Ver pregunta en cuenta atrás», «Segundos para ver el resultado» i «Segundos por cada pregunta».
- **Icona**: el logo d'EduHoot és el favicon de totes les pàgines.

### Corregit
- **Privacitat dels quizzes**: els privats només els llegeixen el propietari, l'administració o el seu dispositiu; un autoritme acabat no es reobre.
- **Sala de l'anfitrió a 1280×800**: «Iniciar» torna a cabre (un `<br>` de 19 px passa a un marge de 8 px).

## [1.2.0] - 2026-11-23

### Afegit
- **Registre de partides per usuari**: les partides acabades d'un usuari amb compte es guarden amb el seu informe CSV durant 90 dies (no es guarda res de l'anònim). Llistat i descàrrega només per al propi usuari (`/api/partidas`).
- **Biblioteca**: ordenar per «Més jugats» (quart a la llista), amb desempat pel més recent.
- **Flashcards: comprovació de respostes** («Comprobar respuestas», activada per defecte): l'alumnat contesta a la targeta (opció, text o número), es comprova i es marca sola com a sabuda o no sabuda. Passar sense comprovar compta com a no sabuda. El camp de resposta té nom accessible i el resultat s'anuncia als lectors de pantalla. Al final, resum amb les correctes, les incorrectes i les que cal repassar. En correspondència, cada element s'empareja amb una desplegable i es comprova que totes les parelles siguin correctes.
- **Deures asíncrons** (feature 1): el docent crea un deure des d'un quiz (botó 📚
  de la biblioteca) amb data límit, intents (1, 2, 3, 5 o il·limitats; compta el
  millor), temps per pregunta i opcions de resposta, i comparteix un enllaç
  (`/homework/?code=…`). L'alumnat entra sense compte, només amb un nom, i rep un
  **codi de recuperació** per a continuar des d'un altre dispositiu. Reutilitza el
  motor d'autoritme (`services/homework.js` sobre `services/selfPaced.js`): temps i
  puntuació els decidix el servidor, l'estat viu en MongoDB (col·leccions
  `homeworks` i `homeworkAttempts`) i es parla per HTTP (`/api/homework/:code/…`),
  sense sockets. Docent: llista, tancar/reobrir/ampliar el termini, eliminar,
  resultats per alumne i per pregunta i informe CSV (`/create/homework/`).
- **Mode autoritme** (feature 3) en «Jugar a l'aula»: en el lobby l'amfitrió
  tria «Al seu ritme» i cada alumne respon en el seu dispositiu, amb el seu
  propi rellotge, sense «Pregunta següent». El servidor porta l'estat i la
  puntuació de cada alumne (`services/selfPaced.js`,
  `sockets/selfPacedEvents.js`). Pantalles pròpies: `/player/self-paced/`
  (alumnat) i `/host/self-paced/` (progrés per alumne, expulsar i «Acabar
  partida» amb podi i informe CSV). El Top 10 (amfitrió en viu, alumne
  després de cada resultat) depén de la casella de puntuacions, com en el mode
  en directe. Lectura en veu alta i mà alçada en la pantalla de l'alumne. Qui
  entra tard comença en la primera pregunta. Peces comunes de l'alumnat en
  `js/playerCommon.js`. Per defecte continua el mode en directe.
- Nou tipus de pregunta **correspondència** (`matching`, feature 7,
  «emparellar»): fins a 8 elements entre parelles i impostores (només a la
  dreta). Puntuació parcial i proporcional, sense penalització. Funciona en
  l'editor, el CSV (columna `texto`: `a -> b | -> impostora`), «Jugar a
  l'aula», Solo, flashcards i multijugador local; s'exporta i s'importa en
  XML de Moodle i GIFT, i s'exporta a PDF, DOCX i ODT com a fitxa. En
  «Jugar a l'aula» a cegues, el professorat tria al lobby com respon el
  mòbil: tocs amb codis (per defecte), desplegables o pas a pas.
- Mode Solo: pausar, reprendre i cancel·lar la partida. La pausa congela el
  temps i tapa la pregunta; cancel·lar demana confirmació.
- Portada: en pantalles amples, els botons van en 2 columnes i ocupen la
  part de baix.
- `/dev/` (maquetes i proves de concepte: correspondència en
  `/dev/correspondencia/`, pantalla de l'amfitrió en `/dev/anfitrion/`):
  en desenvolupament, sense sessió; en stage, només amb rol admin; en
  producció, 404. `/dev/login` només existix en desenvolupament. Les
  maquetes es poden veure en ca, va, es i en (selector d'idioma o `?lang=`).
- Amfitrió (sala): caselles i botons d'opció més grans, sense els textos
  d'ajuda fixos (ara són tooltips); les opcions van en dos blocs, caselles i ajustos, amb
  títol; totes tenen un tooltip d'ajuda, també els controls de dalt de la
  partida. El títol del qüestionari ix en groc en la sala i en la partida de
  l'amfitrió, i també en les pantalles de l'alumnat.
- Correspondència: més temps (+25, +50, +75 o +100 %; per defecte +50 %),
  triat en la sala i canviable durant la partida.
- Portada: els botons no creixen en alt més del doble d'un botó normal.
- Pantalla completa a `/solo/` i «Jugar a l'aula»: la partida ocupa tota la
  finestra visible del navegador, en PC i en mòbil, amb un marge petit. La
  mida la llig `js/viewport-fit.js` (`visualViewport`), així que també
  s'adapta quan surt el teclat. Al mode individual s'oculta el peu de
  pàgina durante la partida.
- Lectura en veu alta de la pregunta i de les respostes (proposta 13), a
  «Jugar a l'aula» i a `/solo/`: un botó 🔊 a l'alumnat, a demanda, amb la
  síntesi de veu del propi navegador (sense serveis externs). No s'activa
  sol ni es llig en mode «a cegues». Provat amb navegadors automàtics; falta
  la prova en iPad i iPhone.
- La partida del mode individual (`/solo/`) té la mateixa estructura i
  grandàries que "Jugar a l'aula": franja amb el títol, el progrés i els
  punts, barra de temps i respostes grans amb forma i color, en 2x2 en
  l'ordinador i en una columna en el mòbil.
- El mode individual (`/solo/`) també mostra el compte arrere 3-2-1
  abans de cada pregunta, amb el mateix aspecte que "Jugar a l'aula".
- El CSV de preguntes d'un qüestionari es descarrega amb la data i l'hora
  en el nom (`<nom>-AAAAMMDD-HHMMSS.csv`), per a no confondre dos
  exportacions del mateix qüestionari.
- En el panell de logs, si hi ha més dels 100 més recents, la taula ho
  avisa i «Cargar más» mostra els següents, amb els mateixos filtres.
- En el panell de logs, triar un tag en el desplegable ja filtra, sense
  haver de prémer «Filtrar».
- Els distintius de dev i stage són més transparents i deixen veure el
  que hi ha darrere.
- Els panells d'estadístiques i de logs s'enllacen entre ells amb un botó
  visible; en logs, la configuració (nivell, mida i «Guardar») queda
  alineada.
- S'activa la CSP (*Content Security Policy*): el navegador només executa
  scripts del propi EduHoot, de les llibreries de `/create/` i del Commons
  configurat, i no executa cap script en línia. És una segona barrera
  contra XSS (issue #20). Amb `CSP_REPORT_ONLY=true` només avisa.
- En el panell de logs, el botó «Ver» del detall passa a la primera
  columna de la taula.

- En acabar la partida, la pantalla de l'amfitrió mostra «Tornar» al
  costat de «Descarregar informe», per a tornar a la biblioteca
  (`/create/`) sense haver d'usar el botó d'arrere del navegador
  ([#17](https://github.com/Edutictac/EduHoot/issues/17)).
- En desenvolupament, el distintiu «Entorn: desenvolupament» mostra
  davall el nom del professorat loguejat, si en té, en totes les
  pantalles.
- El visor `/admin/logs` té un botó «Ver» a les entrades amb detall
  addicional (p. ex. `uncaughtException`), que obri un modal amb la
  resta de camps i el stack trace complet.
- La pantalla d'entrada de l'alumnat (`/join.html`) té un enllaç
  «Tornar» a la portada, com `/solo/` i `/multiplayer/`, i el modal del
  PIN té un botó «Cancel·la» que hi torna (el modal tapava l'enllaç).
- Sala d'espera de l'alumnat: avatar i nom en gran, codi de la partida i
  nombre de jugadors en la sala, estat de la connexió i avís si no hi ha
  confirmació als 10 s. La pantalla no es bloqueja mentre s'espera.
- Partida: l'anfitrió pot pausar el temporitzador i ampliar-lo 15 s; veu
  per alumne si ha enviat la resposta, si ha alçat la mà i si és fora de la
  pestanya. L'alumnat pot alçar la mà.
- L'anfitrió pot expulsar un alumne (lobby i partida), amb confirmació en
  dos passos. L'alumne expulsat no pot tornar amb el mateix PIN fins que
  l'anfitrió li permeta l'entrada des de la llista d'expulsats del lobby.
- Nombres aleatoris per a l'alumnat: l'anfitrió pot triar que no escriguen
  el seu nom; reben un nom de la llista valenciana (una paraula, no es
  repeteix a la partida) i poden canviar-lo amb un dau.
- El panell de logs busca també per `hostId` i `playerId`.
- El distintiu d'entorn es veu al 50 % en les pantalles de partida de
  l'alumnat i de l'anfitrió.
- Alumnat: pot sortir de la partida amb un botó vermell flotant (baix a
  l'esquerra), amb confirmació. A l'anfitrió, qui ha sortit apareix a la
  mateixa llista d'estat que les respostes, amb el botó d'expulsar
  deshabilitat («Abandonó»), i no compta en el resum. Si torna, recupera el seu
  nom anterior sense poder triar-lo ni escriure'l; només pot triar de nou si és
  expulsat.
- Pantalla de l'anfitrió: «Saltar» i «Cancel·lar» a dalt de la pregunta; la
  llista d'alumnat i la d'expulsats, sota de les respostes; «Següent pregunta» i
  «Veure rànquing» com a botons de la fila superior; el botó de següent de la
  finestra de resultats queda fix a dalt.
- En prémer «Iniciar partida», el botó es bloqueja i apareix un avís mentre la
  partida arrenca. Si el servidor rebutja l'inici, el botó torna a estar disponible.
- Nombres aleatoris: el dau permet canviar el nom com a màxim 2 vegades per
  alumne i partida (el comptador és al navegador; el servidor no el comprova).
- Nom de l'alumnat al lobby: en groc i un 40 % més gran que el títol d'estat.
- Opció «Mostrar respuestas» al lobby (activada per defecte): si es desactiva,
  l'alumnat no rep la resposta correcta. El filtre és al servidor
  (`services/showAnswers.js`); l'anfitrió rep sempre el resultat complet.
- Resultat a l'alumnat: «Correcte» en groc sobre verd i «Incorrecte» en blanc
  sobre vermell, un 40 % més grans. La barra de temps s'amaga mentre es veu.
- Icona de l'alumnat assignada a l'atzar en validar el PIN (queda marcada).
- Portada i lobby de l'anfitrió: ample ajustat, text i botons centrats al 70 %
  a la portada, i opcions en 2 columnes al lobby.
- Pantalla de partida de l'anfitrió: «Puntuacions i rànquing» es pot canviar
  en qualsevol moment (el botó Top 10 s'amaga a l'instant). Saltar, Cancel·lar,
  Top 10 i Descarregar informe van a la mateixa fila, de la mateixa mida.
  En acabar: Cancel·lar passa a Tornar i torna a la biblioteca; s'amaguen
  l'avanç automàtic, la casella de puntuacions i els botons d'expulsar (es
  manté «Abandonament»). Les opcions de resposta van en 2 columnes en pantalla
  ampla i en 1 en mòbil.
- Lobby de l'anfitrió i unió de l'alumnat: el logo queda a l'esquerra i el QR a
  la dreta, alineats amb el recuadre d'opcions; el logo i «EduHoot» van en una
  línia a la unió, i en dev/stage la fila baixa el mateix alt que el distintiu.
- Ample del contingut a les pantalles d'entrada, anfitrió i alumnat: amb espai,
  un 10 % de marge a cada costat; en mòbil, un marge mínim de 12 px (`css/page-fit.css`).
- Avanç automàtic entre preguntas: desplegable al lobby i durant la partida
  («Manual» per defecte, o de 3 a 20 s; el mínim era de 5 s). Després de cada pas de resultats
  (gràfica, classificació) compta enrere i avança sol. Es pot pausar en
  qualsevol moment, també durant els resultats, i la compte enrere es veu a
  l'anfitrió i a l'alumnat.
- Durant la partida, l'anfitrió pot pausar-la (es congela el temps, no hi ha
  respostes ni avanç fins a reprendre-la) i cancel·lar-la, amb confirmació.
  Cancel·lar tanca la sala per a l'alumnat i torna a `/create/`.
- Opcions avançades al lobby: l'anfitrió pot ampliar, només per a la seua
  partida, el marge de reconnexió de l'anfitrió i de l'alumnat, el temps de
  neteja després de acabar i el d'inactivitat (fins a 60 min). Els valors
  normals no canvien.
- Racha de aciertos (ratxa d'encerts): a partir de la tercera resposta
  correcta seguida, +50 punts per resposta (tope +250). L'alumnat veu la seua
  racha; l'anfitrió la veu amb un 🔥 al costat del nom. Opció del lobby,
  activada per defecte; també al mode individual.
- Importació de qüestionaris en XML de Moodle, des de la mateixa pantalla
  que el CSV: opció múltiple, verdader/fals, resposta curta i numèrica. Les
  preguntes d'altres tipus (p. ex. redacció) s'ometen, i el docent veu quines
  s'han omès i el motiu.
- Importació de qüestionaris en GIFT de Moodle (fitxers `.gift`), amb els
  mateixos tipus que el XML: opció múltiple, verdader/fals, resposta curta i
  numèrica (també rangs). Les preguntes no admeses s'indiquen amb el motiu.
- Els fitxers `.txt` es detecten pel contingut: CSV de EduHoot, GIFT o XML de
  Moodle, sense que el docent haja d'indicar el format.

### Canviat

- **Modo individual i flashcards**: l'icona del mode (👤 o 🔁, com a la biblioteca) apareix a l'esquerra de l'etiqueta: gran a la pantalla inicial i més petit durant la partida.
- **Flashcards i modo individual**: el títol del quiz i l'etiqueta «Modo…» del panell són més grans.
- **Modo individual**: el contingut del recuadro va centrat, com a flashcards, i el títol del quiz és groc corporatiu. **Flashcards**: el títol de la pantalla inicial és blanc.
- **Modo individual i flashcards**: la cabecera va centrada; la pantalla de tarjetas es diu «Modo tarjetas» (abans, «Modo individual»).
- **Flashcards**: la pantalla inicial va centrada (encapçalament i contingut), sense canviar l'alineació interna.
- **Biblioteca**: valoració amb estrelles (1 a 5) per als quizzes públics, igual que al mode solo; la mitjana i els vots es mostren a la targeta.
- **Flashcards**: el resum final va en una fila pròpia, a sota de la informació i de les opcions.
- **Biblioteca**: 6, 12, 24, 48 o 96 quizzes per pàgina (per defecte 6). Amb sessió, la paginació s'emmagatzema al compte de l'usuari (`/api/auth/preferences`); sense sessió, al navegador.
- **Partida**: el marge per a que el professorat reconnecte si es desconnecta passa de 30 s a 120 s per defecte, i es pot ampliar fins a 5 minuts a la configuració de la partida (abans el màxim era 120 s). Els clients del professorat reintenten la connexió durant més temps perquè el marge siga efectiu.
- **Flashcards**: les opcions de resposta tenen la forma i el color de les respostes del joc, en dues columnes sempre que hi càpien. La marca de les escollides és un anell i una ✓. La imatge de la pregunta va ara damunt de les opcions en pantalla estreta; en pantalla ampla, les opcions van centrades si no hi ha imatge i a la dreta de la imatge si n'hi ha. En correspondència, amb la casella «Mostrar opcions de resposta» activada, l'anvers mostra les dues columnes en una taula sense vores (la dreta barajada). En vertader/fals amb imatge, les opcions van una sota l'altra. En preguntes de quiz (1 correcta) i de resposta múltiple, les opcions van sempre en dues columnes (2×2 amb quatre): al costat de la imatge si la pantalla és ampla, i sota la imatge si no. Si una paraula no cap en el botó, les opcions passen a una columna i la targeta creix en alçada per encabir-les. En vertader/fals, els dos botons tenen la mateixa amplària (la del text més llarg) i les etiquetes es mostren traduïdes a l'idioma de la interfície.
- **Biblioteca**: cada quiz mostra la data de creació i la de la darrera modificació, en una línia discreta sota les estadístiques.
- **Biblioteca**: el paginador també apareix damunt de les targetes, i hi ha un selector de qüestionaris per pàgina (5, 10, 20, 30, 50 o 100; 10 per defecte; 5 és útil en mòbil) que es recorda al navegador. Els botons de pàgina s'amaguen si hi ha una sola pàgina, però el selector continua.
- **Solo**: nou botó «Passar» (entre «Pausar» i «Cancel·lar la partida») per a saltar a la pregunta següent sense respondre: no suma punts ni encerts, talla la ratxa i no mostra la finestra de resultat. Es pot usar mentre corre el temps o el compte enrere, no en pausa.
- **Quiz-creator**: una barra fixa a la part inferior amb només els botons (Guardar, Jugar sense guardar, Cancel·lar) apareix quan no es veu ni el bloc de dalt ni el de baix; s'amaga mentre s'escriu amb teclat virtual (pantalles tàctils) i en mòbil els botons són compactes, només amb icona.
- **Quiz-creator**: l'avís de connexió en temps real i l'error en carregar un quiz per a editar-lo es mostren traduïts (es, en, ca, va); s'han eliminat estils CSS sense ús d'una finestra antiga d'importació.
- **Registre (admin)**: els logs relacionats amb un quiz guarden ara el seu nom i identificador; el botó «Ver» els mostra («Nom (id)»). Els logs antics amb identificador resolen el nom actual si el quiz encara existeix, i si no, mostren només l'id. També es pot cercar per nom i l'exportació inclou les columnes `quizId` i `quizName`.
- **Quiz-creator**: el bloc de botons («Guardar», «Jugar sin guardar», «Cancelar») i el seu text informatiu es repeteix damunt de les preguntes, idèntic al de baix.
- **Biblioteca**: en importar un qüestionari des d'un fitxer, a més de «Jugar» s'ofereix «Editar qüestionari», amb la tipografia de la pàgina (també en els botons d'IA i Kahoot).
- **Solo**: en acabar cada pregunta (encert, encert parcial o errada) s'obri una finestra al centre amb el resultat («✓», «◐» o «✕»; botó verd, taronja o roig). Mostra una barra i els segons que queden, i es tanca sola als segons indicats (5 per defecte, configurable de 1 a 30 al formulari d'inici i recordat al navegador) o abans amb «OK»; les enquestes no la mostren.
- **Solo**: si s'arriba des de la biblioteca (enllaç amb `from=library`), la part superior mostra els botons «Inici» i «Biblioteca»; si s'arriba des d'Inici, només «Inici».
- **Solo i Flashcards (pantalla de joc)**: els botons i camps usen la mateixa tipografia (Inter) que la resta de la pantalla, en lloc de la per defecte del navegador.
- **Flashcards**: botons de la targeta amb colors propis: «No la sé» en roig, «Anterior» i «Següent» en grocs corporatius, «Mostrar resposta» en blanc amb text rosa i «Ocultar resposta» al revés, en rosa amb text blanc (text amb contrast ≥ 4,5:1).
- **Biblioteca**: la casella «Només els meus qüestionaris» es recorda durant la sessió del navegador (en recarregar o tornar d'editar o jugar); en iniciar sessió continua marcada per defecte, i en tancar-la s'oblida.
- **Accessibilitat (respostes)**: el text blanc dels botons de resposta (alumnat, anfitrió i Solo) i de les barres de resultats té un contrast de com a mínim 4,5:1 (colors més foscos). En Solo, la resposta encertada i la fallada es marquen també amb «✓» i «✕», no només amb el color de la vora.
- **Preferències (biblioteca)**: el quadre té fons opac, nom accessible, espai per al botó «Tancar», la casella «Reemplaçar tot» alineada amb el text, i queda per baix del distintiu DEV/STAGE; en tancar, el focus torna al botó «Preferències».
- **Deures (docent)**: el requadre principal té l'ample de Solo i Flashcards (70 % en pantalles grans, més ample en estrényer-se, 5 % de marge en mòbil); el formulari de nou deure va en dos columnes en pantalles amples. «Biblioteca» i el títol queden al costat esquerre del requadre; el xip de compte i «Mis deberes», al dret.
- **Solo i Flashcards**: el requadre principal baixa uns píxels perquè no s'arrime al xip de compte (amb els distintius DEV/STAGE ocults).
- **Create**: en guardar els permisos automàticament, el check «✓» es veu 3 segons.
- **Sala d'espera de l'alumne**: avís «La partida començarà aviat, mantín-te atent/a!» (en els quatre idiomes). **Lobby de l'amfitrió**: el PIN es dibuixa més gran.
- **Música de l'amfitrió**: en acabar, cancel·lar o tancar una partida «Al seu ritme» (vista incrustada al lobby), la música de la sala s'atura i l'eixida es fa a la finestra principal; en cancel·lar des del lobby també s'atura.
- **Lobby de l'amfitrió**: per davall de 1200 px el logo, el PIN i el QR van centrats en una sola columna (abans, entre 720 i 1200 px, el QR quedava a l'esquerra).
- **Solo**: la música de fons es pausa en pausar la partida (i torna en reprendre si sonava) i s'atura en cancel·lar-la. Amb els distintius DEV/STAGE ocults, la targeta de la portada deixa un xicotet buit sobre el peu comú.
- Botons de tornada: ara diuen on porten. «Inici» (biblioteca, Solo,
  Multijugador i entrada de l'alumnat) i «Biblioteca» (editor de
  qüestionaris, deures del docent i final de la partida de l'amfitrió), en
  lloc de «Tornar» a seques.
- Distintius DEV i STAGE: en la segona línia, l'usuari actual a l'esquerra
  (en tots dos entorns) i l'ample × alt de la finestra a la dreta (s'actualitza
  només en redimensionar; en stage, l'etiqueta de la imatge va davall) i es poden ocultar i mostrar amb **F9**
  (o **Alt+B**) per a veure com queda tot en producció; l'elecció es recorda
  entre pantalles.
- Solo i Flashcards (inici): si el quiz té imatge, el logo ix xicotet al seu
  costat; si no, ix gran, com en el llistat de quizzes. Deures del docent: el
  logo va junt al títol «Els meus deures».
- Biblioteca (`/create/`): el logo d'EduHoot va davant del títol «Crea i llança
  el teu EduHoot».
- Deures: el temps per pregunta pot arribar als **180 s** (3 minuts); amb
  diversos intents, el docent tria si compta el **millor intent** (per defecte)
  la **mitjana**, el **primer** o l'**últim** intent (`options.attemptScoring`: `best`, `average`, `first`, `last`); l'alumnat veu «Mitjana dels teus
  intents» i els resultats parlen de «Puntuació mitjana». La pantalla
  d'assignació queda centrada, el botó «Tornar a la biblioteca» passa a dir-se
  «Tornar» i hi ha un enllaç a «Els meus deures».
- Flashcards: la pantalla d'entrada s'assembla a la d'inici de Solo (dues
  columnes, logo i imatge del quiz) amb tons rosats foscos.
- `/solo/`: el compte arrere 3-2-1 de la partida queda centrat en vertical en
  l'espai lliure.
- Panell de deures del docent (`/create/homework/`): corregida la maquetació
  (en l'ordinador el panell s'encongia al seu contingut i el text eixia del
  recuadre; en el mòbil els resultats es tallaven pels costats). Ara té el
  fons blau, targetes blaves fosques, títols en groc, controls en píndola,
  els botons de cada deure en una sola fila i el mateix marge lateral que la
  biblioteca. La taula d'alumnes s'ordena en prémer l'encapçalament.
- L'entrada de l'alumnat als deures és ara una app de Vue (abans, HTML estàtic
  i DOM a mà) amb el logo, una targeta amb el títol, la data límit i els
  intents, i el camp del nom en píndola. Durant el deure es veu «Intent 2 de
  3» (i «Últim intent»).
- Alumnat «Al seu ritme» i deures: les respostes tornen a ser blocs grans (eren
  tires primes), la capçalera i les respostes tenen el mateix ample, i el
  resum final és una targeta amb la puntuació en gran i la barra d'encerts.
- Alumnat en l'aula: les pantalles intermèdies («Resposta enviada», resultat,
  «Partida acabada») duen una icona gran i una línia de detall (punts guanyats
  en la pregunta, puntuació final, o l'avís que el professorat comentarà la
  resposta quan no es mostra). La capçalera és més compacta en el mòbil, i
  «Eixir» i «Alçar la mà» reserven el seu espai a baix: ja no tapen la
  quarta resposta.
- Sala d'espera de l'amfitrió: en una finestra estreta, el logo, el PIN i el
  QR es mostren en una columna centrada (abans, el QR quedava a l'esquerra).
- `/solo/`: l'inici té dos columnes (imatge i dades a l'esquerra, opcions a la
  dreta), les imatges del catàleg són més baixes i, en la partida, el logo
  va dins de la franja del títol en lloc d'una fila pròpia.
- Biblioteca (`/create/`) redissenyada: els botons de cada quiz van en l'orde
  Jugar, Solo, Flashcards, Multijugador, Deures, CSV, Moodle, Editar, Clonar i
  Eliminar; el botó «Jugar a l'aula» passa a dir-se **«Jugar»** (també en
  els botons que apareixen en importar o generar un quiz). Els recuadres
  tenen el mateix marge lateral que la portada (10 % de l'ample) i mostren
  els quizzes en 1, 2 o 3 columnes segons l'ample; targetes amb vora blanca i
  títols en el groc del logo, títols de secció en groc suau i controls
  (filtres, ordre, etiquetes, formularis) amb l'estil de píndola fosca.
- Els permisos d'un quiz (visibilitat i clonació) es **guarden sols** en
  canviar-los: desapareix el botó «Desar permisos». Si el servidor els
  rebutja, es torna al valor anterior.
- El xip de compte, «Tornar» i el distintiu DEV/STAGE s'alineen amb el
  recuadre inferior en la portada, `/create/` i `/solo/`; el distintiu ja no
  tapa cap text en carregar la pàgina.
- `/solo/` redissenyada sense canviar els colors: logo d'EduHoot sota el
  títol del quiz amb la seua imatge representativa, controls i botons amb la
  seua amplada natural, i panell del 70 % de l'ample de la finestra en
  pantalles grans que s'eixampla fins al 90 % en el mòbil.
- L'encert parcial es mostra en taronja (abans àmbar o verd) en tots els
  modes i tipus de pregunta.
- Els textos d'importació de cuestionaris ja no parlen només de CSV: diuen
  «fitxer» i accepten CSV o XML de Moodle.
- La casella «Puntuacions entre preguntes i ranking» també controla el Top 10
  de l'alumnat i el podi final: desmarcada, no es mostra la posició ni el
  ranking.
- El lobby de l'amfitrió (`/host/`) és ara una app de Vue 3, sense build
  step: és la prova pilot de la Subfase B de
  [`docs/MIGRATING.md`](docs/MIGRATING.md). Funciona igual que abans; Vue
  s'inclou en el propi repositori perquè la pàgina funcione sense
  connexió.
- La pantalla de joc de l'alumnat (`/player/game/`) també és ara una app
  de Vue 3, seguint el mateix patró: pregunta, respostes, temporitzador,
  compte arrere, nom/puntuació/rànquing i missatges de resultat. Funciona
  igual que abans.
- La pantalla de joc de l'amfitrió (`/host/game/`) també és ara una app
  de Vue 3: pregunta, respostes, temporitzador, comptador de jugadors,
  insígnia de punts dobles, compte arrere, modal de resultats i
  rànquing, celebració de grup i fi de partida. Funciona igual que
  abans.
- El mode Multijugador (`/multiplayer/`) també és ara una app de Vue 3:
  catàleg, configuració, partida i resultats. Funciona igual que abans.
- L'editor de qüestionaris (`/create/quiz-creator/`) també és ara una
  app de Vue 3. Funciona igual que abans; a més, en canviar d'idioma es
  tradueixen també les preguntes ja creades.
- El mode individual (`/solo/`) també és ara una app de Vue 3: catàleg,
  partida, resultat i rànquing. Funciona igual que abans.
- La biblioteca (`/create/`) també usa ara Vue 3: biblioteca, generador
  IA, importació i compte. Funciona igual que abans.
- El pont de sessió amb el xip d'EduTicTac, que estava copiat en
  `/create/` i en els dos panells d'administració, ara és un sol fitxer
  comú (`session-bridge.js`).
- La pantalla per a unir-se a una partida (`/join.html`), la sala
  d'espera (`/player/`) i els panells d'estadístiques i de logs
  (`/admin-*`) també són ara apps de Vue 3. Funciona igual que abans.

### Corregit
- **Privacitat**: un quiz privat només es llegeix, es descarrega o s'inicia una partida amb ell des del seu propietari, l'administració o el dispositiu que el va crear (abans, qualsevol podia llegir-lo per id). Els públics i els per enllaç segueixen igual. Els quizzes locals del dispositiu reben una cookie `eduh_owner`.
- **Autoritme**: en reconnectar l'anfitrió, una partida ja acabada no es reobri.
- Flashcards: el anverso de les preguntes de resposta única i de vertader/fals
  no mostrava les opcions. Ara hi ha una casella a l'inici, «Mostrar opcions de
  resposta» (activada per defecte, guardada al dispositiu), que les mostra o
  les oculta en totes les preguntes de opcions.
- En reconnectar-se a mitja pregunta, l'alumnat rebia la pregunta completa
  encara que l'amfitrió haguera triat el mode a cegues.
- El text llarg sense espais (enunciats, respostes, finestres de correcció)
  ja no se n'ix del seu requadre.
- Mode Solo: «Tornar» s'estirava a tot l'ample durant la partida.
- La sala d'espera de l'alumnat tradueix els missatges de connexió i de
  reconnexió, que quedaven en castellà en canviar d'idioma.
- En "Jugar a l'aula", en el mòbil la barra de temps de l'alumnat es
  quedava sense alçada i quasi no es veia.
- En "Jugar a l'aula", dos alumnes podien unir-se a la mateixa partida
  amb el mateix nom. Ara el segon rep l'avís «Ese nombre ya está en uso en
  esta partida. Elige otro.» i en tria un altre (issue #28).
- En els desplegables, les opcions no seleccionades es veien molt
  clares (text blanc sobre la llista clara del sistema); ara la llista és
  fosca i es llig bé en totes les pantalles.
- Si en obrir `/create/` o un panell `/admin-*` el xip de compte ja no
  tenia sessió, EduHoot podia tancar la seua dues vegades seguides.
- En la pantalla de joc de l'alumnat (`/player/game/`), en PC les
  respostes eixien desplaçades a l'esquerra; ara formen una quadrícula de
  2x2 centrada. En mòbil, quan la pregunta té imatge, esta s'ajusta a
  l'alçada de la pantalla perquè les quatre respostes es vegen sense
  desplaçar. El text de cada resposta s'alinea a l'esquerra, després del
  símbol, amb més separació entre tots dos.
- En acabar la partida, la pantalla de l'amfitrió continuava mostrant
  «Saltar pregunta», i l'avís «Ningú ha encertat…» de l'última pregunta
  podia quedar damunt del podi.
- En la sala d'espera (`/player/`), el missatge «Connectat a la partida»
  es podia substituir pel text inicial d'espera si la connexió arribava
  abans que la traducció de la pàgina.
- En obrir `/create/` amb sessió, la sessió es comprovava dues vegades i
  un quiz pendent de desar en el compte es podia reclamar dues vegades.
- En el mode individual (`/solo/`), qui entrava des de Commons apareixia
  en el rànquing com «AAA» en lloc del seu codi públic.

- En canviar d'idioma en el lobby de `/host/`, l'error visible (p. ex.
  «Falta el quiz…») es convertia en el missatge genèric; ara es traduïx.
- El temporitzador de l'amfitrió en la partida no es repintava fins al
  primer segon: començava cada pregunta mostrant el valor anterior, i
  si tot l'alumnat responia de seguida es quedava en «20» encara que el
  temps per pregunta fora un altre
  ([#21](https://github.com/Edutictac/EduHoot/issues/21)).
- A la pantalla de l'amfitrió (`/host/game/`), el comptador «Han
  respost X / Y» es quedava ocult per sempre a partir de la segona
  pregunta, i no es podia saltar la primera pregunta de cada partida.
- Les preguntes de resposta curta i numèrica ja arriben a «Jugar a
  l'aula»: el servidor les filtrava sempre per error (un filtre pensat
  només per al mode Multijugador), i si un qüestionari no en tenia cap
  altra, ni es podia llançar la partida
  ([#24](https://github.com/Edutictac/EduHoot/issues/24)).
- En el mode Multijugador, l'ordre «Millor valorats» mostrava el text
  intern `sortRating` i ordenava per partides jugades; ara ordena per
  valoració.
- En el mode Multijugador, un encert parcial en resposta múltiple sumava
  punts però el panell no deia res; ara mostra «Parcialment correcte».

## [1.1.0] - 2026-11-07

### Afegit

- Entorn de desenvolupament amb Docker (`docker compose up`): alça EduHoot
  amb recàrrega automàtica, sense instal·lar Node ni MongoDB en local.
  Documentat en [`docs/DEV_DOCKER_SETUP.md`](docs/DEV_DOCKER_SETUP.md).
- L'entorn de desenvolupament carrega automàticament 5 qüestionaris públics
  de mostra i 5 usuaris de prova (1 administrador, 4 editors), de forma
  idempotent i reversible (`npm run seed:dev` / `unseed:dev`).
- Distintiu visual d'entorn: quan l'app s'executa en desenvolupament o en
  stage, totes les pantalles principals mostren un distintiu fix a la part
  superior, un tint de fons i un prefix al títol de la pestanya, per a no
  confondre estos entorns amb producció. No fa res quan l'entorn és
  producció.
- `/dev/login` (només amb `NODE_ENV=development`): entrar com a qualsevol
  usuari de prova del seed amb un clic, ara que `/create/` només té l'accés
  pel xip d'EduTicTac. El distintiu de desenvolupament hi enllaça.
- Authentik simulat en `docker compose` (servei `oidc`,
  `src/scripts/dev-oidc.js`): prova el flux OIDC real en local amb usuaris de
  prova (docents del seed, un docent nou i un alumne sense rol docent).
- Camps `idioma`, `llicència` i `descripció` en crear o editar un qüestionari.
- El peu de pàgina i el distintiu d'entorn mostren també l'etiqueta de
  desplegament quan l'app s'executa en stage.

### Canviat

- El distintiu verd de stage ara és clicable: porta a la portada del
  mateix origen, igual que el de desenvolupament porta a `/dev/login`.
- En stage i desenvolupament s'amaga l'enllaç "Inici" del xip de compte
  (porta a `edutictac.es` sense manera evident de tornar i confonia a
  qui prova l'entorn); en producció es manté visible.
- El títol de la pestanya del creador de qüestionaris mostra el seu nom o correu.
- Les enquestes («opinió») ja no compten en el total de preguntes puntuables
  en mode aula (abans només quedaven excloses en mode Solo).
- El mode "a cegues" (desmarcar "Mostra la pregunta a l'alumnat") ja no deixa
  el dispositiu sense cap botó: ara pinta botons amb forma/color i
  `aria-label`, sense el text de la resposta. Funciona en qualsevol
  dispositiu, no només mòbils (la casella es deia abans "Enviar als mòbils").

### Corregit

- Les preguntes d'enquesta («opinió») en el mode Solo ja no es compten com a
  errors: ja no obrin el diàleg d'error, queden excloses del total puntuat
  del rànquing, i una partida només d'enquestes no demana entrada al
  rànquing.
- L'avís de falta de permisos en la biblioteca de qüestionaris ara s'obri
  sempre que cal, encara que l'usuari tinga sessió iniciada (abans només
  apareixia si no n'hi havia cap). Els botons de jugar, editar, eliminar,
  clonar i compartir sense permís ara apareixen deshabilitats amb un
  missatge explicatiu, en lloc de quedar clicables sense cap avís previ.
- El CSV d'informe de partida ja distingix entre resposta incorrecta,
  parcial i enquesta, en lloc de marcar-ho tot indistintament com
  "incorrecta".
- El nom del CSV d'informe de partida ara inclou el nom del qüestionari i un
  moment exacte, no només el PIN (que es reutilitza entre partides i podia
  produir dos fitxers amb el mateix nom). El mateix criteri de nom de fitxer
  (sense accents, longitud acotada) s'aplica ara també en exportar un
  qüestionari a CSV o a Moodle XML.
- El panell d'administració (`/admin/stats`) ara usa el mateix accés per
  xip d'EduTicTac/Authentik que la resta de l'app, en lloc del formulari
  antic de correu+contrasenya/Google, que ja no funcionava en producció
  des que l'accés docent és únicament per Authentik.

## [1.0.13] - 2026-10-25

### Afegit

- `EDUTICTAC_COMMONS_URL`: el xip de compte pot apuntar a un Commons local
  (p. ex. `http://edutictac.local:8082`) en lloc de `commons.edutictac.es`. El
  servidor reescriu l'adreça del xip a les pàgines que el porten.

### Canviat

- Si Commons no respon i el xip no es pinta, «Entrar» de `/create/` porta
  directament a l'accés Authentik d'EduHoot, perquè el professorat mai es
  quede sense entrar.
- El pont de sessió accepta un Commons local del mateix host (nom local o IP)
  i exigix el mateix host quan l'adreça és una IP o un nom sense domini.

## [1.0.12] - 2026-10-25

### Canviat

- El peu mostra la versió d'EduHoot desplegada (p. ex. «v1.0.12»), servida per
  `GET /api/version` a partir de `package.json`, en lloc de la versió de la
  memòria cau del service worker. Ara també apareix a host, lobby i
  multijugador. `sw-version.js` passa a `app-version.js`.

## [1.0.11] - 2026-10-25

### Corregit

- El botó «Entrar» de `/create/` obri el menú del xip i el deixa obert; abans
  el mateix clic el tancava perquè el xip el prenia com un clic de fora.

## [1.0.10] - 2026-10-25

### Canviat

- El xip de compte d'EduTicTac és l'únic accés del professorat. Quan el xip
  té sessió de professorat, EduHoot hi entra sense demanar res més (SSO amb
  Authentik), i quan el xip la tanca, EduHoot també. Només actua quan EduHoot
  i Commons comparteixen domini; una instal·lació local no es veu afectada.
- «Compte» passa a «Preferències» (nom visible i eines d'administració) i
  només apareix amb sessió.
- Alumnat i joc públic (`/join.html`, `/player/`, `/solo/`, `/multiplayer/`)
  mostren només l'enllaç «Inici» del xip i conserven el selector d'idioma propi.

### Llevat

- Formulari antic d'accés de `/create/`: correu i contrasenya, recuperació de
  contrasenya, alta i restabliment d'usuaris, Google, avís de migració i botons
  «Entrar»/«Eixir» de la capçalera, amb els seus textos.

### Corregit

- Integració del xip i del peu: el xip ja no es mescla amb el títol de
  `/create/` ni aixafa la capçalera de multijugador en mòbil; «Cancel·la la
  partida» ja no es parteix en tres línies; el títol del lobby no queda davall
  del xip en mòbil; el peu de la portada té marges laterals.

## [1.0.9] - 2026-10-25

### Corregit

- El xip de compte ara pren l'idioma detectat per cada pàgina; abans podia
  mostrar els textos en català amb la pàgina en castellà o anglés.

## [1.0.8] - 2026-10-25

### Afegit

- Xip de compte central d'EduTicTac i peu comú a la portada, l'entrada, el joc
  individual, la creació, el multijugador local i els lobbys d'amfitrió i
  d'alumnat. El selector d'idioma propi queda com a resposta si Commons no
  carrega.
- Declaració explícita d'UTF-8 a les pàgines que no la tenien.

### Canviat

- Traduccions que faltaven al peu de pàgina; el llistat públic d'activitats
  ara s'ordena per valoració.
- La música de la partida ara s'inicia automàticament, sense esperar que
  l'amfitrió prema «Comencem!».

## [1.0.7] - 2026-10-09

### Afegit

- Tipus de pregunta d'enquesta («opinió»), amb suport de puntuació parcial en
  preguntes de resposta múltiple.

### Canviat

- Les preguntes de resposta múltiple ara penalitzen les seleccions errònies,
  en lloc de només premiar les correctes.
- L'ordre aleatori de preguntes en el mode amfitrió ara ve desmarcat
  (desactivat) per defecte.

## [1.0.6]

Omesa. Mai es va publicar cap versió amb este número; `src/package.json` va
passar directament d'1.0.5 a 1.0.7.

## [1.0.5] - 2026-09-19

Lot de millores basat en feedback real d'ús a l'aula (Daniel Sàez Buedo
i el seu alumnat).

### Afegit

- Icones de forma (triangle, rombe, cercle, quadrat) en cada opció de
  resposta, dibuixades amb CSS pur (`clip-path`), per a distingir-les millor
  i per accessibilitat (daltonisme).
- Botó de pantalla completa en la vista del professor/amfitrió.
- Celebració quan tota la classe encerta una pregunta, i avís quan tota la
  classe la falla.
- Animació en revelar la insígnia de punts dobles en preguntes especials.
- Animació de canvis de posició en el rànquing entre preguntes.
- Correu de contacte afegit al peu de pàgina per a notificar problemes.

### Canviat

- La pantalla de pregunta ara es neteja a l'instant entre preguntes, sense
  restes de l'anterior.
- Els noms de jugador en multijugador ja poden tindre fins a 40 caràcters.
- La pantalla d'espera de l'amfitrió ara apareix immediatament en avançar a
  la pregunta següent.
- Miniatures SVG normalitzades; corregits diversos problemes de renderitzat
  i codificació SVG.
- Els camps de vídeo importats ara es validen abans d'utilitzar-se.

### Corregit

- L'informe de partida (Top 5 / `report.csv`) ja no perd jugadors després
  que acabe la partida.

### Seguretat

- Els informes de partida (`report.csv`) només els pot descarregar ara
  l'amfitrió real d'esa partida (abans s'acceptava qualsevol valor de
  `hostId` no buit).
- Els fitxers d'informe en disc ara es netegen de manera programada, en lloc
  de dependre només d'un temporitzador en memòria que es perdia en reiniciar
  el servidor.

## [1.0.4] - 2026-09-19

### Seguretat

- Inici de sessió SSO real amb Authentik: s'ha llevat el paràmetre forçat
  `prompt=login`, de manera que els usuaris que ja havien iniciat sessió ja
  no es veuen obligats a tornar a introduir les credencials cada vegada.

## [1.0.3] - 2026-09-18

### Afegit

- Importació del catàleg de qüestionaris compartit des d'EduTicTac Commons.

### Corregit

- El botó d'inici de sessió amb Google ara s'amaga quan l'OAuth de Google no
  està configurat en la instància.

## [1.0.2] - 2026-09-15

Imatge Docker: `registry.edutictac.es/edutictac/eduhoot:1.0.2` — el tag
passa del prototip `0.1.0` a seguir la versió del paquet Node; no calia
migrar la base `kahootDB`.

### Afegit

- Integració amb EduTicTac Commons 0.1.1-alpha.
- Selectors d'idioma separats per a català/valencià/castellà/anglès
  (CA/VA/ES/EN), amb la preferència persistent entre sessions.
- Inici de sessió amb Authentik només per a professorat.
- Catàleg d'EduHoot exposat al mòdul de Recursos.
- 29 proves unitàries/d'integració més 26 comprovacions de navegador
  (escriptori i mòbil), executades automàticament en cada push i pull
  request via GitHub Actions.

### Canviat

- Els enllaços amb `?lang=` ara respecten un canvi d'idioma manual posterior
  de l'usuari, també després de recarregar o en passar a l'editor.
- Dependències actualitzades; retirada la llibreria `expect`, substituïda
  per proves basades en `node:assert`.

### Corregit

- Diverses correccions de valencià en el creador de qüestionaris i en els
  textos del joc.

## [1.0.1] - 2026-03-26

### Afegit

- Suport per a Docker, més una plantilla/script de desplegament segur per a
  producció.
- Servei de producció propi d'EduHoot (unitat systemd), vinculat a loopback
  per a usar-se darrere d'un proxy invers.
- Integració amb EduTicTac Commons: inici de sessió amb identitat d'alumnat
  basada en Commons, consum de tokens de llançament de Commons en el mode
  Solo, enviament de puntuacions d'EduHoot a Commons, icones d'avatar de
  Commons en unir-se l'alumnat, i importació d'activitats públiques de
  demostració.
- El valencià (`va`) ara és una variant d'idioma pròpia, separada del
  català.
- Tipografies de Google allotjades localment (Raleway, Tajawal, Inter,
  Poppins).
- Informe de partida per a l'amfitrió: exportació a CSV dels resultats, amb
  resum de participants, detall per pregunta i la resposta correcta
  ressaltada.
- Temps límit per pregunta, amb opció de l'amfitrió per a sobreescriure'l.
- Compte arrere en la pantalla de l'alumnat/aula abans de començar la
  partida.
- Suport per a preguntes de punts dobles a l'estil Kahoot, amb avís en
  pantalla.
- Avís legal en importar un qüestionari de Kahoot; les imatges importades de
  Kahoot ara es copien a l'emmagatzematge local en lloc d'enllaçar-se en
  calent, més una eina d'administració per a migrar imatges importades
  prèviament.
- Suite de proves automatitzades (el test runner natiu de Node, més proves
  de navegador d'i18n amb Playwright).
- Enllaç a la política de privacitat, enllaç al codi font i avís de
  llicència AGPL-3.0 afegits al peu de pàgina.

### Canviat

- Llicència del projecte canviada de CC BY-SA 4.0 a AGPL-3.0.
- Metadades del qüestionari ampliades amb idioma, llicència i descripció,
  més una imatge de portada determinista.
- Les activitats ara es poden organitzar en carpetes per etiqueta; el
  filtrat per etiqueta ignora majúscules/minúscules i accents, també quan ve
  donat per un paràmetre `?tag=` en el mode Solo.
- Botó d'inici de sessió amb Google amagat quan l'OAuth de Google no està
  configurat; corregit el tractament de la capçalera host darrere d'un proxy
  invers i de la cookie d'estat OAuth.
- Eliminats noms d'amfitrió interns, noms d'usuari i la denominació antiga
  «llixhoot» d'scripts i missatges visibles.
- `node_modules` ja no es rastreja en git.

### Corregit

- Estabilitat de reconnexió WebSocket en el mode aula.
- Jugadors duplicats després d'una recàrrega de la sala provocada per un
  canvi d'idioma.
- Problemes de sincronització de puntuació entre la vista de jugador i el
  rànquing.
- Diversos problemes de text/puntuació en la importació de Kahoot.
- L'informe de partida en CSV retornava un 404 després de reiniciar el
  servidor.

### Seguretat

- Reforç general de l'autenticació i la gestió de sessions, i de l'entorn de
  stage.
- Capçalera `Cross-Origin-Resource-Policy` afegida als recursos estàtics.

## [1.0.0] - 2025-12-13 a 2026-03-26

> Reconstruïda només a alt nivell. Este període cobreix al voltant de 140
> commits de la fase inicial de prototip del projecte, la majoria amb
> missatges curts i poc descriptius (`pin`, `qr`, `gong`, `nick`...). La
> llista següent resumeix la base funcional assolida al final d'este període;
> no és un registre línia a línia.

### Afegit

- Prototip inicial d'EduHoot: interfície de creació de qüestionaris,
  partides multijugador a l'estil Kahoot amb unió per PIN/QR, i mode Solo
  (un sol jugador).
- Tipus de pregunta bàsics: resposta múltiple, vertader/fals, resposta
  curta/numèrica.
- Importació de qüestionaris de Kahoot (anònima) i exportació a Moodle.
- Base inicial d'internacionalització, amb cadenes de text editables.
- Instal·labilitat com a PWA i caché amb service worker.
- Emmagatzematge amb MongoDB.
- Generació d'imatges SVG assistida per IA per a preguntes; suport
  d'imatge/vídeo en preguntes.
- Estadístiques bàsiques de partides i modes de joc preferits.

[2.0.1]: https://github.com/Edutictac/EduHoot/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/Edutictac/EduHoot/compare/v1.2.0...v2.0.0
[1.2.0]: https://github.com/Edutictac/EduHoot/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Edutictac/EduHoot/compare/v1.0.13...v1.1.0
[1.0.7]: https://github.com/Edutictac/EduHoot/compare/v1.0.5...v1.0.7
[1.0.2]: https://github.com/Edutictac/EduHoot/releases/tag/v1.0.2
