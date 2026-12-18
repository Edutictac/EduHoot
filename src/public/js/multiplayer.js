// Multiplayer local (2-4 jugadores en la misma pantalla)
(function(){
  // Estat de la partida. És reactiu: la plantilla de Vue el llig directament
  // (Subfase B, bloc 2), així que les funcions de lògica només el modifiquen.
  var state = Vue.reactive({
    view: 'none',
    currentQuizId: null,
    quizData: null,
    desiredQuestionCount: null,
    desiredQuestionTime: null,
    questionMode: 'shared',
    questions: [],
    rounds: [],
    idx: 0,
    timer: null,
    timerTotal: 20,
    timerLeft: 20,
    playerCount: 2,
    players: [],
    playerNames: [],
    playerIcons: [],
    phaseLocked: false,
    revealed: false,
    sharedQuestionText: '',
    sharedMedia: mediaInfo(null, null, false),
    questionCountInput: '',
    questionTimeInput: '',
    roundRankingOpen: false
  });

  var NAMES_KEY = 'multiplayerPlayerNames';
  var ICONS_KEY = 'multiplayerPlayerIcons';
  var FAVORITES_STORAGE_KEY = 'eduhoot-favorite-quizzes';
  var USER_RATING_STORAGE_KEY = 'eduhoot-user-ratings';
  var DEVICE_ID_STORAGE_KEY = 'eduhoot-device-id';
  var deviceId = '';

  function loadFavorites(){
    try{
      var raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      if(!raw) return new Set();
      var parsed = JSON.parse(raw);
      if(!Array.isArray(parsed)) return new Set();
      return new Set(parsed.map(function(id){ return String(id); }));
    }catch(e){
      return new Set();
    }
  }

  function saveFavorites(ids){
    try{
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(Array.from(ids)));
    }catch(e){}
  }

  function getDeviceId(){
    try{
      var existing = localStorage.getItem(DEVICE_ID_STORAGE_KEY);
      if(existing) return existing;
      var bytes = new Uint8Array(12);
      if(window.crypto && window.crypto.getRandomValues){
        window.crypto.getRandomValues(bytes);
      }else{
        for(var i = 0; i < bytes.length; i++){
          bytes[i] = Math.floor(Math.random() * 256);
        }
      }
      var id = Array.from(bytes).map(function(b){ return b.toString(16).padStart(2, '0'); }).join('');
      localStorage.setItem(DEVICE_ID_STORAGE_KEY, id);
      return id;
    }catch(e){
      return 'anon-' + Math.random().toString(16).slice(2);
    }
  }

  function loadUserRatings(){
    try{
      var raw = localStorage.getItem(USER_RATING_STORAGE_KEY);
      if(!raw) return {};
      var parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    }catch(e){
      return {};
    }
  }

  function saveUserRatings(ratings){
    try{
      localStorage.setItem(USER_RATING_STORAGE_KEY, JSON.stringify(ratings));
    }catch(e){}
  }

  function formatRatingSummary(avg, count){
    if(!count){
      return t('ratingEmpty');
    }
    return format(t('ratingSummary'), { avg: avg.toFixed(1), count: count });
  }

  // Reutilizamos el set de iconos del selector de /join.
  var ICONS = [
    '🦊','🐱','🐶','🐼','🐧','🐸','🦉','🦄','🐰','🐢','🐙','🦁','🐨','🐝','🐯','🐻','🦕','🦖','🐉','🚀','🌈','⚽️','🏀','🏆','🎮','🎧','📚','🎨'
  ];

  var multiplayerMusicPlayerInstance = null;
  var MULTI_MUSIC_STORAGE_KEY = 'eduhoot-multiplayer-music';
  var gongAudio = null;
  var gongUrl = '/effects/gong.mp3';
  var GONG_VOLUME_BOOST = 1.25;

  var roundRankingDelayMs = 1100;

  var lang = EduhootLang.init();

  var i18n = {
    es: {
      back: 'Inicio', backLibrary: 'Biblioteca',
      footerPrivacy: 'Privacidad',
      footerCookies: 'Cookies',
      footerSource: 'Código fuente',
      eyebrow: 'Multijugador local',
      title: 'Juega en la misma pantalla',
      subtitle: 'Elige un cuestionario público, selecciona 2–4 jugadores y responde por turnos en pantalla dividida.',
      langLabel: 'Idioma',
      publicListEyebrow: 'Catálogo público',
      publicListTitle: 'Cuestionarios públicos',
      publicListDesc: 'Elige un cuestionario para configurar la partida local.',
      searchPlaceholder: 'Buscar por nombre o etiqueta',
      filterTagLabel: 'Etiquetas',
      filterTagSelectAll: 'Seleccionar todas',
      filterTagClear: 'Limpiar',
      filterTagShowMore: 'Mostrar etiquetas',
      filterTagShowLess: 'Ocultar etiquetas',
      filterQuestionsLabel: 'Preguntas',
      filterMinPlaceholder: 'mín',
      filterMaxPlaceholder: 'máx',
      filterOnlyImage: 'Solo con imagen',
      sortLabel: 'Ordenar por',
      sortPlays: 'Más jugados',
      sortLeastPlays: 'Menos jugados',
      sortNewest: 'Más recientes',
      sortRating: 'Mejor valorados',
      sortAlphaAsc: 'A-Z',
      sortAlphaDesc: 'Z-A',
      playsShort: 'partidas',
      playersShort: 'jugadores',
      ratingSummary: '{avg} · {count} votos',
      ratingEmpty: 'Sin valoraciones',
      ratingStarLabel: '{stars} estrellas',
      favoriteAdd: 'Guardar en favoritos',
      favoriteRemove: 'Quitar de favoritos',
      gameEyebrow: 'Partida local',
      gameTitle: 'Elige un cuestionario para empezar',
      startSelect: 'Selecciona un cuestionario público.',
      selectQuiz: 'Seleccionar',
      playerCountLabel: 'Jugadores',
      questionModeLabel: 'Preguntas',
      questionModeShared: 'La misma para todos',
      questionModePerPlayer: 'Una diferente por jugador',
      questionCountLabel: 'Preguntas a jugar',
      questionCountTotal: 'de {total}',
      questionTimeLabel: 'Tiempo por pregunta (segundos)',
      questionTimePlaceholder: 'Auto',
      playerNamesLabel: 'Nombres de jugadores',
      bgMusicTitle: 'Música de fondo',
      bgMusicChoose: 'Elige un tema',
      bgMusicPlay: 'Reproducir música',
      bgMusicPause: 'Pausar música',
      bgMusicPrev: 'Anterior',
      bgMusicNext: 'Siguiente',
      bgMusicVolume: 'Volumen',
      roundRankingTitle: 'Ranking',
      roundContinue: 'Continuar',
      startButton: 'Empezar',
      questionsLabel: 'Preguntas: {count}',
      questionOf: 'Pregunta {current} de {total}',
      timer: 'Tiempo',
      player: 'Jugador {n}',
      score: 'Puntos',
      correctText: '¡Correcto!',
      wrongText: 'Incorrecto',
      partialText: 'Parcialmente correcto',
      timeup: 'Tiempo',
      finishTitle: 'Partida terminada',
      playAgain: 'Repetir',
      playSame: 'Repetir mismas preguntas',
      pickAnother: 'Elegir otro cuestionario',
      submitAnswers: 'Enviar respuestas',
      matchingHint: 'Toca un elemento de la izquierda y después su pareja.',
      matchingCount: '{n} de {t} emparejadas',
      orderBoardLabel: 'Ordena los elementos',
      orderUp: 'Subir',
      orderDown: 'Bajar',
      submitOrder: 'Enviar respuesta',
      matchingPairsResult: '{hits} de {total} parejas',
      iconLabel: 'Icono'
    },
    en: {
      back: 'Home', backLibrary: 'Library',
      footerPrivacy: 'Privacy',
      footerCookies: 'Cookies',
      footerSource: 'Source code',
      eyebrow: 'Local multiplayer',
      title: 'Play on the same screen',
      subtitle: 'Pick a public quiz, choose 2–4 players and answer on a split screen.',
      langLabel: 'Language',
      publicListEyebrow: 'Public catalog',
      publicListTitle: 'Public quizzes',
      publicListDesc: 'Pick a quiz to set up a local match.',
      searchPlaceholder: 'Search by name or tag',
      filterTagLabel: 'Tags',
      filterTagSelectAll: 'Select all',
      filterTagClear: 'Clear',
      filterTagShowMore: 'Show tags',
      filterTagShowLess: 'Hide tags',
      filterQuestionsLabel: 'Questions',
      filterMinPlaceholder: 'min',
      filterMaxPlaceholder: 'max',
      filterOnlyImage: 'Only with image',
      sortLabel: 'Sort by',
      sortPlays: 'Most played',
      sortLeastPlays: 'Least played',
      sortNewest: 'Newest',
      sortRating: 'Top rated',
      sortAlphaAsc: 'A-Z',
      sortAlphaDesc: 'Z-A',
      playsShort: 'plays',
      playersShort: 'players',
      ratingSummary: '{avg} · {count} votes',
      ratingEmpty: 'No ratings yet',
      ratingStarLabel: '{stars} stars',
      favoriteAdd: 'Save as favorite',
      favoriteRemove: 'Remove favorite',
      gameEyebrow: 'Local match',
      gameTitle: 'Pick a quiz to start',
      startSelect: 'Select a public quiz.',
      selectQuiz: 'Select',
      playerCountLabel: 'Players',
      questionModeLabel: 'Questions',
      questionModeShared: 'Same for everyone',
      questionModePerPlayer: 'Different per player',
      questionCountLabel: 'Questions to play',
      questionCountTotal: 'of {total}',
      questionTimeLabel: 'Time per question (seconds)',
      questionTimePlaceholder: 'Auto',
      playerNamesLabel: 'Player names',
      bgMusicTitle: 'Background music',
      bgMusicChoose: 'Choose a track',
      bgMusicPlay: 'Play music',
      bgMusicPause: 'Pause music',
      bgMusicPrev: 'Prev',
      bgMusicNext: 'Next',
      bgMusicVolume: 'Volume',
      roundRankingTitle: 'Ranking',
      roundContinue: 'Continue',
      startButton: 'Start',
      questionsLabel: 'Questions: {count}',
      questionOf: 'Question {current} of {total}',
      timer: 'Time',
      player: 'Player {n}',
      score: 'Score',
      correctText: 'Correct!',
      wrongText: 'Wrong',
      partialText: 'Partially correct',
      timeup: 'Time',
      finishTitle: 'Match finished',
      playAgain: 'Play again',
      playSame: 'Play same questions',
      pickAnother: 'Pick another quiz',
      submitAnswers: 'Submit answers',
      matchingHint: 'Tap an item on the left, then its match.',
      matchingCount: '{n} of {t} matched',
      orderBoardLabel: 'Sort the items',
      orderUp: 'Move up',
      orderDown: 'Move down',
      submitOrder: 'Submit answer',
      matchingPairsResult: '{hits} of {total} pairs',
      iconLabel: 'Icon'
    },
    de: {
        back: 'Startseite', backLibrary: 'Bibliothek',
        footerPrivacy: 'Datenschutz',
        footerCookies: 'Cookies',
        footerSource: 'Quellcode',
        eyebrow: 'Lokaler Mehrspielermodus',
        title: 'Auf demselben Bildschirm spielen',
        subtitle: 'Wähle ein öffentliches Quiz, 2–4 Spieler und antworte auf einem geteilten Bildschirm.',
        langLabel: 'Sprache',
        publicListEyebrow: 'Öffentlicher Katalog',
        publicListTitle: 'Öffentliche Quiz',
        publicListDesc: 'Wähle ein Quiz, um ein lokales Spiel vorzubereiten.',
        searchPlaceholder: 'Nach Name oder Tag suchen',
        filterTagLabel: 'Tags',
        filterTagSelectAll: 'Alle auswählen',
        filterTagClear: 'Leeren',
        filterTagShowMore: 'Tags anzeigen',
        filterTagShowLess: 'Tags ausblenden',
        filterQuestionsLabel: 'Fragen',
        filterMinPlaceholder: 'min',
        filterMaxPlaceholder: 'max',
        filterOnlyImage: 'Nur mit Bild',
        sortLabel: 'Sortieren nach',
        sortPlays: 'Am meisten gespielt',
        sortLeastPlays: 'Am wenigsten gespielt',
        sortNewest: 'Neueste zuerst',
        sortRating: 'Am besten bewertet',
        sortAlphaAsc: 'A–Z',
        sortAlphaDesc: 'Z–A',
        playsShort: 'Spiele',
        playersShort: 'Spieler',
        ratingSummary: '{avg} · {count} Bewertungen',
        ratingEmpty: 'Noch keine Bewertungen',
        ratingStarLabel: '{stars} Sterne',
        favoriteAdd: 'Als Favorit speichern',
        favoriteRemove: 'Favorit entfernen',
        gameEyebrow: 'Lokales Spiel',
        gameTitle: 'Wähle ein Quiz zum Starten',
        startSelect: 'Wähle ein öffentliches Quiz.',
        selectQuiz: 'Auswählen',
        playerCountLabel: 'Spieler',
        questionModeLabel: 'Fragen',
        questionModeShared: 'Für alle gleich',
        questionModePerPlayer: 'Für jeden Spieler anders',
        questionCountLabel: 'Zu spielende Fragen',
        questionCountTotal: 'von {total}',
        questionTimeLabel: 'Zeit pro Frage (Sekunden)',
        questionTimePlaceholder: 'Auto',
        playerNamesLabel: 'Spielernamen',
        bgMusicTitle: 'Hintergrundmusik',
        bgMusicChoose: 'Titel wählen',
        bgMusicPlay: 'Musik abspielen',
        bgMusicPause: 'Musik pausieren',
        bgMusicPrev: 'Zurück',
        bgMusicNext: 'Weiter',
        bgMusicVolume: 'Lautstärke',
        roundRankingTitle: 'Rangliste',
        roundContinue: 'Weiter',
        startButton: 'Starten',
        questionsLabel: 'Fragen: {count}',
        questionOf: 'Frage {current} von {total}',
        timer: 'Zeit',
        player: 'Spieler {n}',
        score: 'Punkte',
        correctText: 'Richtig!',
        wrongText: 'Falsch',
        partialText: 'Teilweise richtig',
        timeup: 'Zeit',
        finishTitle: 'Spiel beendet',
        playAgain: 'Nochmal spielen',
        playSame: 'Dieselben Fragen nochmal',
        pickAnother: 'Anderes Quiz wählen',
        submitAnswers: 'Antworten senden',
        matchingHint: 'Tippe links auf ein Element, dann auf seinen Partner.',
        matchingCount: '{n} von {t} zugeordnet',
        orderBoardLabel: 'Bringe die Elemente in die richtige Reihenfolge',
        orderUp: 'Nach oben',
        orderDown: 'Nach unten',
        submitOrder: 'Antwort senden',
        matchingPairsResult: '{hits} von {total} Paaren',
        iconLabel: 'Symbol'
    },
    it: {
        back: 'Home', backLibrary: 'Libreria',
        footerPrivacy: 'Privacy',
        footerCookies: 'Cookie',
        footerSource: 'Codice sorgente',
        eyebrow: 'Multigiocatore locale',
        title: 'Gioca sullo stesso schermo',
        subtitle: 'Scegli un quiz pubblico, 2-4 giocatori e rispondi su uno schermo diviso.',
        langLabel: 'Lingua',
        publicListEyebrow: 'Catalogo pubblico',
        publicListTitle: 'Quiz pubblici',
        publicListDesc: 'Scegli un quiz per preparare una partita locale.',
        searchPlaceholder: 'Cerca per nome o tag',
        filterTagLabel: 'Tag',
        filterTagSelectAll: 'Seleziona tutto',
        filterTagClear: 'Cancella',
        filterTagShowMore: 'Mostra i tag',
        filterTagShowLess: 'Nascondi i tag',
        filterQuestionsLabel: 'Domande',
        filterMinPlaceholder: 'min',
        filterMaxPlaceholder: 'max',
        filterOnlyImage: 'Solo con immagine',
        sortLabel: 'Ordina per',
        sortPlays: 'Più giocati',
        sortLeastPlays: 'Meno giocati',
        sortNewest: 'Più recenti',
        sortRating: 'Più votati',
        sortAlphaAsc: 'A-Z',
        sortAlphaDesc: 'Z-A',
        playsShort: 'partite',
        playersShort: 'giocatori',
        ratingSummary: '{avg} · {count} voti',
        ratingEmpty: 'Ancora nessuna valutazione',
        ratingStarLabel: '{stars} stelle',
        favoriteAdd: 'Salva nei preferiti',
        favoriteRemove: 'Rimuovi dai preferiti',
        gameEyebrow: 'Partita locale',
        gameTitle: 'Scegli un quiz per iniziare',
        startSelect: 'Scegli un quiz pubblico.',
        selectQuiz: 'Scegli',
        playerCountLabel: 'Giocatori',
        questionModeLabel: 'Domande',
        questionModeShared: 'Le stesse per tutti',
        questionModePerPlayer: 'Diverse per ogni giocatore',
        questionCountLabel: 'Domande da giocare',
        questionCountTotal: 'su {total}',
        questionTimeLabel: 'Tempo per domanda (secondi)',
        questionTimePlaceholder: 'Auto',
        playerNamesLabel: 'Nomi dei giocatori',
        bgMusicTitle: 'Musica di sottofondo',
        bgMusicChoose: 'Scegli un brano',
        bgMusicPlay: 'Riproduci musica',
        bgMusicPause: 'Metti in pausa la musica',
        bgMusicPrev: 'Prec.',
        bgMusicNext: 'Succ.',
        bgMusicVolume: 'Volume',
        roundRankingTitle: 'Classifica',
        roundContinue: 'Continua',
        startButton: 'Inizia',
        questionsLabel: 'Domande: {count}',
        questionOf: 'Domanda {current} di {total}',
        timer: 'Tempo',
        player: 'Giocatore {n}',
        score: 'Punteggio',
        correctText: 'Corretto!',
        wrongText: 'Sbagliato',
        partialText: 'Parzialmente corretto',
        timeup: 'Tempo',
        finishTitle: 'Partita terminata',
        playAgain: 'Gioca ancora',
        playSame: 'Rigioca le stesse domande',
        pickAnother: 'Scegli un altro quiz',
        submitAnswers: 'Invia le risposte',
        matchingHint: 'Tocca un elemento a sinistra, poi il suo abbinamento.',
        matchingCount: '{n} di {t} abbinati',
        orderBoardLabel: 'Metti gli elementi in ordine',
        orderUp: 'Sposta su',
        orderDown: 'Sposta giù',
        submitOrder: 'Invia la risposta',
        matchingPairsResult: '{hits} di {total} coppie',
        iconLabel: 'Icona'
    },
    pt: {
        back: 'Início', backLibrary: 'Biblioteca',
        footerPrivacy: 'Privacidade',
        footerCookies: 'Cookies',
        footerSource: 'Código-fonte',
        eyebrow: 'Multijogador local',
        title: 'Jogar no mesmo ecrã',
        subtitle: 'Escolha um questionário público, 2 a 4 jogadores e responda num ecrã dividido.',
        langLabel: 'Idioma',
        publicListEyebrow: 'Catálogo público',
        publicListTitle: 'Questionários públicos',
        publicListDesc: 'Escolha um questionário para preparar um jogo local.',
        searchPlaceholder: 'Pesquisar por nome ou etiqueta',
        filterTagLabel: 'Etiquetas',
        filterTagSelectAll: 'Selecionar tudo',
        filterTagClear: 'Limpar',
        filterTagShowMore: 'Mostrar etiquetas',
        filterTagShowLess: 'Ocultar etiquetas',
        filterQuestionsLabel: 'Perguntas',
        filterMinPlaceholder: 'mín',
        filterMaxPlaceholder: 'máx',
        filterOnlyImage: 'Só com imagem',
        sortLabel: 'Ordenar por',
        sortPlays: 'Mais jogados',
        sortLeastPlays: 'Menos jogados',
        sortNewest: 'Mais recentes',
        sortRating: 'Mais bem avaliados',
        sortAlphaAsc: 'A-Z',
        sortAlphaDesc: 'Z-A',
        playsShort: 'jogos',
        playersShort: 'jogadores',
        ratingSummary: '{avg} · {count} votos',
        ratingEmpty: 'Ainda sem avaliações',
        ratingStarLabel: '{stars} estrelas',
        favoriteAdd: 'Guardar como favorito',
        favoriteRemove: 'Remover favorito',
        gameEyebrow: 'Jogo local',
        gameTitle: 'Escolha um questionário para começar',
        startSelect: 'Escolha um questionário público.',
        selectQuiz: 'Escolher',
        playerCountLabel: 'Jogadores',
        questionModeLabel: 'Perguntas',
        questionModeShared: 'Iguais para todos',
        questionModePerPlayer: 'Diferentes para cada jogador',
        questionCountLabel: 'Perguntas a jogar',
        questionCountTotal: 'de {total}',
        questionTimeLabel: 'Tempo por pergunta (segundos)',
        questionTimePlaceholder: 'Auto',
        playerNamesLabel: 'Nomes dos jogadores',
        bgMusicTitle: 'Música de fundo',
        bgMusicChoose: 'Escolher uma faixa',
        bgMusicPlay: 'Reproduzir música',
        bgMusicPause: 'Pausar música',
        bgMusicPrev: 'Ant.',
        bgMusicNext: 'Seg.',
        bgMusicVolume: 'Volume',
        roundRankingTitle: 'Classificação',
        roundContinue: 'Continuar',
        startButton: 'Começar',
        questionsLabel: 'Perguntas: {count}',
        questionOf: 'Pergunta {current} de {total}',
        timer: 'Tempo',
        player: 'Jogador {n}',
        score: 'Pontuação',
        correctText: 'Correto!',
        wrongText: 'Errado',
        partialText: 'Parcialmente correto',
        timeup: 'Tempo',
        finishTitle: 'Jogo terminado',
        playAgain: 'Jogar novamente',
        playSame: 'Jogar as mesmas perguntas',
        pickAnother: 'Escolher outro questionário',
        submitAnswers: 'Enviar respostas',
        matchingHint: 'Toque num item à esquerda e depois no seu par.',
        matchingCount: '{n} de {t} associados',
        orderBoardLabel: 'Ordene os itens',
        orderUp: 'Subir',
        orderDown: 'Descer',
        submitOrder: 'Enviar resposta',
        matchingPairsResult: '{hits} de {total} pares',
        iconLabel: 'Ícone'
    },
    bg: {
        back: 'Начало', backLibrary: 'Библиотека',
        footerPrivacy: 'Поверителност',
        footerCookies: 'Бисквитки',
        footerSource: 'Изходен код',
        eyebrow: 'Локален мултиплейър',
        title: 'Играй на един екран',
        subtitle: 'Избери публичен куиз, 2–4 играчи и отговаряйте на разделен екран.',
        langLabel: 'Език',
        publicListEyebrow: 'Публичен каталог',
        publicListTitle: 'Публични куизове',
        publicListDesc: 'Избери куиз, за да подготвиш локална игра.',
        searchPlaceholder: 'Търси по име или таг',
        filterTagLabel: 'Тагове',
        filterTagSelectAll: 'Избери всички',
        filterTagClear: 'Изчисти',
        filterTagShowMore: 'Покажи таговете',
        filterTagShowLess: 'Скрий таговете',
        filterQuestionsLabel: 'Въпроси',
        filterMinPlaceholder: 'мин',
        filterMaxPlaceholder: 'макс',
        filterOnlyImage: 'Само с изображение',
        sortLabel: 'Подреди по',
        sortPlays: 'Най-играни',
        sortLeastPlays: 'Най-малко играни',
        sortNewest: 'Най-нови',
        sortRating: 'Най-високо оценени',
        sortAlphaAsc: 'А-Я',
        sortAlphaDesc: 'Я-А',
        playsShort: 'игри',
        playersShort: 'играчи',
        ratingSummary: '{avg} · {count} гласа',
        ratingEmpty: 'Още няма оценки',
        ratingStarLabel: '{stars} звезди',
        favoriteAdd: 'Запази като любим',
        favoriteRemove: 'Премахни от любими',
        gameEyebrow: 'Локална игра',
        gameTitle: 'Избери куиз, за да започнеш',
        startSelect: 'Избери публичен куиз.',
        selectQuiz: 'Избери',
        playerCountLabel: 'Играчи',
        questionModeLabel: 'Въпроси',
        questionModeShared: 'Еднакви за всички',
        questionModePerPlayer: 'Различни за всеки играч',
        questionCountLabel: 'Въпроси за игра',
        questionCountTotal: 'от {total}',
        questionTimeLabel: 'Време за въпрос (секунди)',
        questionTimePlaceholder: 'Авто',
        playerNamesLabel: 'Имена на играчите',
        bgMusicTitle: 'Фонова музика',
        bgMusicChoose: 'Избери парче',
        bgMusicPlay: 'Пусни музика',
        bgMusicPause: 'Пауза на музиката',
        bgMusicPrev: 'Назад',
        bgMusicNext: 'Напред',
        bgMusicVolume: 'Сила на звука',
        roundRankingTitle: 'Класиране',
        roundContinue: 'Продължи',
        startButton: 'Старт',
        questionsLabel: 'Въпроси: {count}',
        questionOf: 'Въпрос {current} от {total}',
        timer: 'Време',
        player: 'Играч {n}',
        score: 'Точки',
        correctText: 'Вярно!',
        wrongText: 'Грешно',
        partialText: 'Частично вярно',
        timeup: 'Време',
        finishTitle: 'Играта приключи',
        playAgain: 'Играй отново',
        playSame: 'Играй същите въпроси',
        pickAnother: 'Избери друг куиз',
        submitAnswers: 'Изпрати отговорите',
        matchingHint: 'Докосни елемент отляво, после съответствието му.',
        matchingCount: '{n} от {t} свързани',
        orderBoardLabel: 'Подреди елементите',
        orderUp: 'Нагоре',
        orderDown: 'Надолу',
        submitOrder: 'Изпрати отговора',
        matchingPairsResult: '{hits} от {total} двойки',
        iconLabel: 'Икона'
    },
    ar: {
        back: 'الرئيسية', backLibrary: 'المكتبة',
        footerPrivacy: 'الخصوصية',
        footerCookies: 'ملفات تعريف الارتباط',
        footerSource: 'الكود المصدري',
        eyebrow: 'لعب جماعي محلي',
        title: 'العب على نفس الشاشة',
        subtitle: 'اختر اختباراً عاماً و2–4 لاعبين وأجيبوا على شاشة مقسّمة.',
        langLabel: 'اللغة',
        publicListEyebrow: 'الكتالوج العام',
        publicListTitle: 'اختبارات عامة',
        publicListDesc: 'اختر اختباراً لإعداد لعبة محلية.',
        searchPlaceholder: 'ابحث بالاسم أو الوسم',
        filterTagLabel: 'الوسوم',
        filterTagSelectAll: 'تحديد الكل',
        filterTagClear: 'مسح',
        filterTagShowMore: 'إظهار الوسوم',
        filterTagShowLess: 'إخفاء الوسوم',
        filterQuestionsLabel: 'الأسئلة',
        filterMinPlaceholder: 'الأدنى',
        filterMaxPlaceholder: 'الأقصى',
        filterOnlyImage: 'مع صورة فقط',
        sortLabel: 'رتّب حسب',
        sortPlays: 'الأكثر لعباً',
        sortLeastPlays: 'الأقل لعباً',
        sortNewest: 'الأحدث',
        sortRating: 'الأعلى تقييماً',
        sortAlphaAsc: 'أ-ي',
        sortAlphaDesc: 'ي-أ',
        playsShort: 'لعبات',
        playersShort: 'لاعبون',
        ratingSummary: '{avg} · {count} أصوات',
        ratingEmpty: 'لا توجد تقييمات بعد',
        ratingStarLabel: '{stars} نجوم',
        favoriteAdd: 'احفظ في المفضلة',
        favoriteRemove: 'أزل من المفضلة',
        gameEyebrow: 'لعبة محلية',
        gameTitle: 'اختر اختباراً للبدء',
        startSelect: 'اختر اختباراً عاماً.',
        selectQuiz: 'اختيار',
        playerCountLabel: 'اللاعبون',
        questionModeLabel: 'الأسئلة',
        questionModeShared: 'نفسها للجميع',
        questionModePerPlayer: 'مختلفة لكل لاعب',
        questionCountLabel: 'عدد الأسئلة',
        questionCountTotal: 'من {total}',
        questionTimeLabel: 'الوقت لكل سؤال (ثوانٍ)',
        questionTimePlaceholder: 'تلقائي',
        playerNamesLabel: 'أسماء اللاعبين',
        bgMusicTitle: 'موسيقى الخلفية',
        bgMusicChoose: 'اختر مقطعاً',
        bgMusicPlay: 'شغّل الموسيقى',
        bgMusicPause: 'أوقف الموسيقى مؤقتاً',
        bgMusicPrev: 'السابق',
        bgMusicNext: 'التالي',
        bgMusicVolume: 'مستوى الصوت',
        roundRankingTitle: 'الترتيب',
        roundContinue: 'متابعة',
        startButton: 'ابدأ',
        questionsLabel: 'الأسئلة: {count}',
        questionOf: 'السؤال {current} من {total}',
        timer: 'الوقت',
        player: 'اللاعب {n}',
        score: 'النقاط',
        correctText: 'صحيح!',
        wrongText: 'خطأ',
        partialText: 'صحيح جزئياً',
        timeup: 'الوقت',
        finishTitle: 'انتهت اللعبة',
        playAgain: 'العب مرة أخرى',
        playSame: 'العب الأسئلة نفسها',
        pickAnother: 'اختر اختباراً آخر',
        submitAnswers: 'إرسال الإجابات',
        matchingHint: 'المس عنصراً على اليسار ثم ما يطابقه.',
        matchingCount: '{n} من {t} مرتبطة',
        orderBoardLabel: 'رتّب العناصر',
        orderUp: 'للأعلى',
        orderDown: 'للأسفل',
        submitOrder: 'أرسل الإجابة',
        matchingPairsResult: '{hits} من {total} أزواج',
        iconLabel: 'أيقونة'
    },
    fr: {
        back: 'Accueil', backLibrary: 'Bibliothèque',
        footerPrivacy: 'Confidentialité',
        footerCookies: 'Cookies',
        footerSource: 'Code source',
        eyebrow: 'Multijoueur local',
        title: 'Jouer sur le même écran',
        subtitle: 'Choisis un quiz public, 2 à 4 joueurs, et réponds sur un écran partagé.',
        langLabel: 'Langue',
        publicListEyebrow: 'Catalogue public',
        publicListTitle: 'Quiz publics',
        publicListDesc: 'Choisis un quiz pour préparer une partie locale.',
        searchPlaceholder: 'Rechercher par nom ou par tag',
        filterTagLabel: 'Tags',
        filterTagSelectAll: 'Tout sélectionner',
        filterTagClear: 'Effacer',
        filterTagShowMore: 'Afficher les tags',
        filterTagShowLess: 'Masquer les tags',
        filterQuestionsLabel: 'Questions',
        filterMinPlaceholder: 'min',
        filterMaxPlaceholder: 'max',
        filterOnlyImage: 'Seulement avec image',
        sortLabel: 'Trier par',
        sortPlays: 'Les plus joués',
        sortLeastPlays: 'Les moins joués',
        sortNewest: 'Les plus récents',
        sortRating: 'Les mieux notés',
        sortAlphaAsc: 'A-Z',
        sortAlphaDesc: 'Z-A',
        playsShort: 'parties',
        playersShort: 'joueurs',
        ratingSummary: '{avg} · {count} votes',
        ratingEmpty: 'Pas encore de notes',
        ratingStarLabel: '{stars} étoiles',
        favoriteAdd: 'Ajouter aux favoris',
        favoriteRemove: 'Retirer des favoris',
        gameEyebrow: 'Partie locale',
        gameTitle: 'Choisis un quiz pour commencer',
        startSelect: 'Choisis un quiz public.',
        selectQuiz: 'Choisir',
        playerCountLabel: 'Joueurs',
        questionModeLabel: 'Questions',
        questionModeShared: 'Les mêmes pour tous',
        questionModePerPlayer: 'Différentes pour chaque joueur',
        questionCountLabel: 'Questions à jouer',
        questionCountTotal: 'sur {total}',
        questionTimeLabel: 'Temps par question (secondes)',
        questionTimePlaceholder: 'Auto',
        playerNamesLabel: 'Noms des joueurs',
        bgMusicTitle: 'Musique de fond',
        bgMusicChoose: 'Choisir un morceau',
        bgMusicPlay: 'Lire la musique',
        bgMusicPause: 'Mettre la musique en pause',
        bgMusicPrev: 'Préc.',
        bgMusicNext: 'Suiv.',
        bgMusicVolume: 'Volume',
        roundRankingTitle: 'Classement',
        roundContinue: 'Continuer',
        startButton: 'Commencer',
        questionsLabel: 'Questions : {count}',
        questionOf: 'Question {current} sur {total}',
        timer: 'Temps',
        player: 'Joueur {n}',
        score: 'Score',
        correctText: 'Bravo !',
        wrongText: 'Raté',
        partialText: 'En partie juste',
        timeup: 'Temps',
        finishTitle: 'Partie terminée',
        playAgain: 'Rejouer',
        playSame: 'Rejouer les mêmes questions',
        pickAnother: 'Choisir un autre quiz',
        submitAnswers: 'Valider les réponses',
        matchingHint: 'Touche un élément à gauche, puis son correspondant.',
        matchingCount: '{n} sur {t} associés',
        orderBoardLabel: 'Remets les éléments dans l\'ordre',
        orderUp: 'Monter',
        orderDown: 'Descendre',
        submitOrder: 'Valider la réponse',
        matchingPairsResult: '{hits} paires sur {total}',
        iconLabel: 'Icône'
    },
    ca: {
      back: "Inici", backLibrary: 'Biblioteca',
      footerPrivacy: 'Privacitat',
      footerCookies: 'Galetes',
      footerSource: 'Codi font',
      eyebrow: 'Multijugador local',
      title: 'Juga a la mateixa pantalla',
      subtitle: 'Tria un qüestionari públic, selecciona 2–4 jugadors i respon en una pantalla dividida.',
      langLabel: 'Idioma',
      publicListEyebrow: 'Catàleg públic',
      publicListTitle: 'Qüestionaris públics',
      publicListDesc: 'Tria un qüestionari per configurar la partida local.',
      searchPlaceholder: 'Cerca per nom o etiqueta',
      filterTagLabel: 'Etiquetes',
      filterTagSelectAll: 'Seleccionar totes',
      filterTagClear: 'Netejar',
      filterTagShowMore: 'Mostrar etiquetes',
      filterTagShowLess: 'Ocultar etiquetes',
      filterQuestionsLabel: 'Preguntes',
      filterMinPlaceholder: 'mín',
      filterMaxPlaceholder: 'màx',
      filterOnlyImage: 'Només amb imatge',
      sortLabel: 'Ordenar per',
      sortPlays: 'Més jugats',
      sortLeastPlays: 'Menys jugats',
      sortNewest: 'Més recents',
      sortRating: 'Més ben valorats',
      sortAlphaAsc: 'A-Z',
      sortAlphaDesc: 'Z-A',
      playsShort: 'partides',
      playersShort: 'jugadors',
      ratingSummary: '{avg} · {count} vots',
      ratingEmpty: 'Sense valoracions',
      ratingStarLabel: '{stars} estrelles',
      favoriteAdd: 'Desar a favorits',
      favoriteRemove: 'Treure de favorits',
      gameEyebrow: 'Partida local',
      gameTitle: 'Tria un qüestionari per començar',
      startSelect: 'Selecciona un qüestionari públic.',
      selectQuiz: 'Seleccionar',
      playerCountLabel: 'Jugadors',
      questionModeLabel: 'Preguntes',
      questionModeShared: 'La mateixa per a tots',
      questionModePerPlayer: 'Una diferent per jugador',
      questionCountLabel: 'Preguntes a jugar',
      questionCountTotal: 'de {total}',
      questionTimeLabel: 'Temps per pregunta (segons)',
      questionTimePlaceholder: 'Auto',
      playerNamesLabel: 'Noms de jugadors',
      bgMusicTitle: 'Música de fons',
      bgMusicChoose: 'Tria un tema',
      bgMusicPlay: 'Reproduir música',
      bgMusicPause: 'Aturar la música',
      bgMusicPrev: 'Anterior',
      bgMusicNext: 'Següent',
      bgMusicVolume: 'Volum',
      roundRankingTitle: 'Rànquing',
      roundContinue: 'Continuar',
      startButton: 'Començar',
      questionsLabel: 'Preguntes: {count}',
      questionOf: 'Pregunta {current} de {total}',
      timer: 'Temps',
      player: 'Jugador {n}',
      score: 'Punts',
      correctText: 'Correcte!',
      wrongText: 'Incorrecte',
      partialText: 'Parcialment correcte',
      timeup: 'Temps',
      finishTitle: 'Partida acabada',
      playAgain: 'Tornar a jugar',
      playSame: 'Repetir mateixes preguntes',
      pickAnother: 'Triar un altre qüestionari',
      submitAnswers: 'Enviar respostes',
      matchingHint: 'Toca un element de l\'esquerra i després la seua parella.',
      matchingCount: '{n} de {t} emparellades',
      orderBoardLabel: 'Ordena els elements',
      orderUp: 'Pujar',
      orderDown: 'Baixar',
      submitOrder: 'Enviar la resposta',
      matchingPairsResult: '{hits} de {total} parelles',
      iconLabel: 'Icona'
    },
    va: {
      favoriteAdd: 'Guardar en favorits',
      favoriteRemove: 'Llevar de favorits',
      playSame: 'Repetir les mateixes preguntes'
    }
  };

  deviceId = getDeviceId();

  function t(key){
    var chain = lang === 'va' ? ['va', 'ca', 'es'] : [lang, 'en', 'es'];
    for(var i = 0; i < chain.length; i++){
      var dict = i18n[chain[i]];
      if(dict && dict[key]) return dict[key];
    }
    return key;
  }

  function togglePlayerMultiSelection(playerId, choice){
    if(state.phaseLocked) return;
    var q = getQuestionForPlayer(playerId);
    if(!q || normalizeQuestionMeta(q).type !== 'multiple') return;
    var player = state.players[playerId];
    if(!player || player.answered) return;
    var existingIdx = player.multiSelections.indexOf(choice);
    if(existingIdx === -1){
      player.multiSelections.push(choice);
    }else{
      player.multiSelections.splice(existingIdx, 1);
    }
  }

  // Correspondencia: cada pareja acertada suma; las mal hechas no restan.
  function submitMatchingAnswer(playerId, answers){
    if(state.phaseLocked) return;
    var player = state.players[playerId];
    if(!player || player.answered) return;
    var q = getQuestionForPlayer(playerId);
    if(!q) return;
    var meta = normalizeQuestionMeta(q);
    if(meta.type !== 'matching') return;
    var result = EduhootMatching.score(meta.matchSolution, answers);
    player.answered = true;
    player.matchResult = result;
    player.outcome = result.ratio === 1 ? 'ok' : (result.ratio > 0 ? 'partial' : 'bad');
    if(result.ratio > 0){
      player.correct += 1;
      var bonus = Math.max(100, Math.round(1000 * (state.timerLeft / state.timerTotal)));
      player.score += Math.round(bonus * result.ratio);
    }
    if(allAnswered()){
      finishRoundAndContinue();
    }
  }

  // Ordenar: puntuació proporcional de la pregunta (EduhootOrder), com la correspondència.
  function submitOrderAnswer(playerId, order){
    if(state.phaseLocked) return;
    var player = state.players[playerId];
    if(!player || player.answered) return;
    var q = getQuestionForPlayer(playerId);
    if(!q) return;
    var meta = normalizeQuestionMeta(q);
    if(meta.type !== 'order') return;
    var ratio = EduhootOrder.scoreRatio(meta, order);
    player.answered = true;
    player.outcome = ratio === 1 ? 'ok' : (ratio > 0 ? 'partial' : 'bad');
    if(ratio > 0){
      player.correct += 1;
      var bonus = Math.max(100, Math.round(1000 * (state.timerLeft / state.timerTotal)));
      player.score += Math.round(bonus * ratio);
    }
    if(allAnswered()){
      finishRoundAndContinue();
    }
  }

  function handlePlayerAnswerClick(playerId, choice){
    var q = getQuestionForPlayer(playerId);
    if(!q) return;
    if(normalizeQuestionMeta(q).type === 'multiple'){
      togglePlayerMultiSelection(playerId, choice);
      return;
    }
    answerForPlayer(playerId, choice);
  }

  function submitMultiAnswer(playerId){
    if(state.phaseLocked) return;
    var player = state.players[playerId];
    if(!player || player.answered) return;
    var q = getQuestionForPlayer(playerId);
    if(!q) return;
    var meta = normalizeQuestionMeta(q);
    if(meta.type !== 'multiple') return;
    var selections = player.multiSelections.slice();
    if(!selections.length) return;
    var normalizedSelections = selections.sort(function(a, b){ return a - b; });
    player.selectedAnswers = normalizedSelections;
    player.choice = null;
    player.multiSelections = normalizedSelections.slice();
    player.answered = true;
    player.multiSubmitted = true;
    var hits = meta.correctAnswers.filter(function(answer){ return normalizedSelections.indexOf(answer) !== -1; }).length;
    var wrongs = normalizedSelections.length - hits;
    var ratio = meta.correctAnswers.length ? Math.max(0, hits - wrongs) / meta.correctAnswers.length : 0;
    player.outcome = ratio === 1 ? 'ok' : (ratio > 0 ? 'partial' : 'bad');
    if(ratio > 0){
      player.correct += 1;
      var bonus = Math.max(100, Math.round(1000 * (state.timerLeft / state.timerTotal)));
      player.score += Math.round(bonus * ratio);
    }
    if(allAnswered()){
      finishRoundAndContinue();
    }
  }

  function format(str, data){
    if(!str) return '';
    return str.replace(/{(\w+)}/g, function(_, k){ return data[k] !== undefined ? data[k] : ''; });
  }

  function shuffleArray(arr){
    var copy = arr.slice();
    for(var i = copy.length - 1; i > 0; i--){
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function scrollToBottom(opts){
    try{
      var behavior = (opts && opts.behavior) || 'smooth';
      // Dos frames para asegurar que el DOM ya ha pintado.
      requestAnimationFrame(function(){
        requestAnimationFrame(function(){
          var container = document.getElementById('game-panel');
          // Si estamos en modo playing, el scroll real puede vivir en #game-panel.
          if(container && document.body.classList.contains('playing')){
            var maxScroll = container.scrollHeight - container.clientHeight;
            if(maxScroll > 0){
              if(behavior === 'smooth' && typeof container.scrollTo === 'function'){
                try{ container.scrollTo({ top: container.scrollHeight, left: 0, behavior: 'smooth' }); return; }catch(e){}
              }
              container.scrollTop = container.scrollHeight;
              return;
            }
          }

          var se = document.scrollingElement || document.documentElement || document.body;
          if(!se) return;
          var pageMax = se.scrollHeight - se.clientHeight;
          if(pageMax <= 0) return;
          if(behavior === 'smooth' && typeof window.scrollTo === 'function'){
            try{ window.scrollTo({ top: se.scrollHeight, left: 0, behavior: 'smooth' }); return; }catch(e){}
          }
          se.scrollTop = se.scrollHeight;
        });
      });
    }catch(e){
      try{ window.scrollTo(0, document.body.scrollHeight || 0); }catch(_e){}
    }
  }

  function requestFullscreen(){
    try{
      if(document.fullscreenElement) return;
      var el = document.documentElement;
      var req = el.requestFullscreen || el.webkitRequestFullscreen || el.mozRequestFullScreen || el.msRequestFullscreen;
      if(!req) return;
      var maybePromise = req.call(el);
      if(maybePromise && typeof maybePromise.catch === 'function'){
        maybePromise.catch(function(){});
      }
    }catch(e){}
  }

  function exitFullscreen(){
    try{
      if(!document.fullscreenElement && !document.webkitFullscreenElement && !document.mozFullScreenElement && !document.msFullscreenElement) return;
      var exit = document.exitFullscreen || document.webkitExitFullscreen || document.mozCancelFullScreen || document.msExitFullscreen;
      if(!exit) return;
      var maybePromise = exit.call(document);
      if(maybePromise && typeof maybePromise.catch === 'function'){
        maybePromise.catch(function(){});
      }
    }catch(e){}
  }

  function randomizeQuestions(baseQuestions){
    var source = Array.isArray(baseQuestions) ? baseQuestions : [];
    var shuffledOrder = shuffleArray(source);
    return shuffledOrder.map(function(q){
      return randomizeOneQuestion(q);
    });
  }

  function normalizeQuestionMeta(q){
    var type = (q && q.type) ? String(q.type).toLowerCase() : 'quiz';
    // Ordenar (feature 7): la barreja de la partida (orderShown) i la puntuació de EduhootOrder.
    if(type === 'order'){
      var orderLayout = EduhootOrder.layoutOf(q);
      return {
        type: 'order',
        correctAnswers: [1],
        items: orderLayout.items,
        orderItems: orderLayout.orderItems,
        orderShown: orderLayout.orderShown,
        orderGrading: Number(q && q.orderGrading) || 0
      };
    }
    // Correspondencia (feature 7): lógica compartida en matchingBoard.js (EduhootMatching).
    if(type === 'matching'){
      var layout = EduhootMatching.layoutOf(q);
      return {
        type: 'matching',
        correctAnswers: [1],
        pairs: EduhootMatching.parsePairs(q && q.pairs),
        matchLeft: layout.matchLeft,
        matchRight: layout.matchRight,
        matchSolution: layout.matchSolution
      };
    }
    if(type !== 'multiple' && type !== 'true-false') type = 'quiz';
    var answers = Array.isArray(q && q.correctAnswers) ? q.correctAnswers.slice() : [];
    if(!answers.length && q && typeof q.correct !== 'undefined'){
      var parsed = parseInt(q.correct, 10);
      if(!Number.isNaN(parsed)){
        answers.push(parsed);
      }
    }
    if(!answers.length){
      answers.push(1);
    }
    var maxAnswerIndex = (type === 'true-false') ? 2 : 4;
    return {
      type: type,
      correctAnswers: answers.map(function(value){
        var num = parseInt(value, 10);
        if(Number.isNaN(num)) return 1;
        return Math.max(1, Math.min(maxAnswerIndex, num));
      })
    };
  }

  function isMultipleQuestion(q){
    return normalizeQuestionMeta(q).type === 'multiple';
  }

  function randomizeOneQuestion(q){
    var meta = normalizeQuestionMeta(q);

    // Ordenar: cada ronda la baraja de nou (mai en l'ordre guardat).
    if(meta.type === 'order'){
      var orderShuffle = EduhootOrder.shuffledLayout(meta.items);
      return {
        question: (q && q.question) || '',
        answers: ['', '', '', ''],
        correct: 1,
        correctAnswers: [1],
        type: 'order',
        image: (q && q.image) || '',
        video: (q && q.video) || '',
        time: q && q.time,
        items: meta.items,
        orderItems: orderShuffle.orderItems,
        orderShown: orderShuffle.orderShown,
        orderGrading: meta.orderGrading
      };
    }

    // Correspondencia: se baraja la columna derecha.
    if(meta.type === 'matching'){
      var layout = EduhootMatching.shuffledLayout(meta.pairs);
      return {
        question: (q && q.question) || '',
        answers: ['', '', '', ''],
        correct: 1,
        correctAnswers: [1],
        type: 'matching',
        image: (q && q.image) || '',
        video: (q && q.video) || '',
        time: q && q.time,
        pairs: meta.pairs,
        matchLeft: layout.matchLeft,
        matchRight: layout.matchRight,
        matchSolution: layout.matchSolution
      };
    }

    var answers = Array.isArray(q && q.answers) ? q.answers.slice(0, 4) : ['', '', '', ''];
    while(answers.length < 4) answers.push('');

    // En true/false solo se muestran 2 opciones: barajamos solo 2.
    var baseOrder = (meta.type === 'true-false') ? [0, 1] : [0, 1, 2, 3];
    var answerOrder = shuffleArray(baseOrder);
    var newAnswers = answerOrder.map(function(idx){ return answers[idx]; });
    if(meta.type === 'true-false'){
      while(newAnswers.length < 4) newAnswers.push('');
    }

    var newCorrectAnswers = [];
    meta.correctAnswers.forEach(function(orig){
      var zero = Math.max(0, Math.min(3, orig - 1));
      var newIdx = answerOrder.indexOf(zero);
      if(newIdx !== -1){
        var candidate = newIdx + 1;
        if(newCorrectAnswers.indexOf(candidate) === -1){
          newCorrectAnswers.push(candidate);
        }
      }
    });
    if(!newCorrectAnswers.length){
      newCorrectAnswers.push(1);
    }
    var newCorrect = newCorrectAnswers[0];
    return {
      question: (q && q.question) || '',
      answers: newAnswers,
      correct: newCorrect,
      correctAnswers: newCorrectAnswers,
      type: meta.type,
      image: (q && q.image) || '',
      video: (q && q.video) || '',
      time: q && q.time
    };
  }

  function getVisibleAnswers(q, type){
    if(type === 'matching' || type === 'order') return [];
    var answers = Array.isArray(q && q.answers) ? q.answers.slice(0, 4) : ['', '', '', ''];
    while(answers.length < 4) answers.push('');
    if(type === 'true-false'){
      return window.EduhootTf ? window.EduhootTf.localize(type, answers).slice(0, 2) : answers.slice(0, 2);
    }
    return answers;
  }

  function areAnswerSetsEqual(left, right){
    if(!Array.isArray(left) || !Array.isArray(right)) return false;
    var sortedLeft = left.slice().sort(function(a, b){ return a - b; });
    var sortedRight = right.slice().sort(function(a, b){ return a - b; });
    if(sortedLeft.length !== sortedRight.length) return false;
    for(var i = 0; i < sortedLeft.length; i++){
      if(sortedLeft[i] !== sortedRight[i]) return false;
    }
    return true;
  }

  function buildRounds(baseQuestions, playerCount, roundsCount){
    var source = Array.isArray(baseQuestions) ? baseQuestions : [];
    var total = source.length;
    var rounds = [];
    if(total === 0) return rounds;

    var indices = [];
    for(var i = 0; i < total; i++) indices.push(i);
    indices = shuffleArray(indices);
    var cursor = 0;

    function nextIndex(usedSet){
      // Intenta evitar repetir dentro de la misma ronda.
      for(var tries = 0; tries < total + 2; tries++){
        if(cursor >= indices.length){
          indices = shuffleArray(indices);
          cursor = 0;
        }
        var idx = indices[cursor++];
        if(!usedSet[idx]){
          usedSet[idx] = true;
          return idx;
        }
      }
      // Si no se puede (pocas preguntas), acepta repetición.
      if(cursor >= indices.length){
        indices = shuffleArray(indices);
        cursor = 0;
      }
      return indices[cursor++ % indices.length];
    }

    for(var r = 0; r < roundsCount; r++){
      var used = {};
      var roundQs = [];
      for(var p = 0; p < playerCount; p++){
        var baseIdx = nextIndex(used);
        roundQs.push(randomizeOneQuestion(source[baseIdx]));
      }
      rounds.push(roundQs);
    }
    return rounds;
  }

  function applyStaticText(){
    document.querySelectorAll('[data-i18n]').forEach(function(el){
      var key = el.getAttribute('data-i18n');
      if(el.classList && el.classList.contains('is-icon')){
        var label = t(key);
        el.setAttribute('aria-label', label);
        var sr = el.querySelector('.sr-only');
        if(sr) sr.textContent = label;
      }else{
        el.textContent = t(key);
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(function(el){
      var key = el.getAttribute('data-i18n-placeholder');
      el.placeholder = t(key);
    });
    var langSelect = document.getElementById('lang-select');
    if(langSelect) langSelect.value = lang;
  }

  function showRoundRankingModal(){
    state.roundRankingOpen = true;
  }

  function hideRoundRankingModalAndContinue(){
    if(!state.roundRankingOpen) return;
    state.roundRankingOpen = false;
    nextQuestion();
  }

  function setLang(newLang){
    lang = newLang;
    EduhootLang.persist(lang);
    app.lang = newLang;
    applyStaticText();
    updateMultiplayerMusicLabels();
  }

  function updateMultiplayerMusicLabels(){
    if(!multiplayerMusicPlayerInstance || typeof multiplayerMusicPlayerInstance.updateLabels !== 'function') return;
    multiplayerMusicPlayerInstance.updateLabels({
      title: t('bgMusicTitle'),
      choose: t('bgMusicChoose'),
      play: t('bgMusicPlay'),
      pause: t('bgMusicPause'),
      prev: t('bgMusicPrev'),
      next: t('bgMusicNext'),
      volume: t('bgMusicVolume')
    });
  }

  function initMultiplayerMusicPlayer(){
    if(typeof initBackgroundMusic !== 'function') return;
    if(multiplayerMusicPlayerInstance && multiplayerMusicPlayerInstance.audio) return;
    multiplayerMusicPlayerInstance = initBackgroundMusic('#multiplayer-music-player', {
      storageKey: MULTI_MUSIC_STORAGE_KEY,
      randomStart: true,
      volume: 0.6
    });
    updateMultiplayerMusicLabels();
  }

  function ensureMultiplayerMusicPlaying(){
    if(!multiplayerMusicPlayerInstance) return;
    if(typeof multiplayerMusicPlayerInstance.play === 'function'){
      multiplayerMusicPlayerInstance.play();
      return;
    }
    if(!multiplayerMusicPlayerInstance.audio) return;
    var audio = multiplayerMusicPlayerInstance.audio;
    if(!audio.paused) return;
    audio.play().catch(function(){});
  }

  function pauseMultiplayerMusic(){
    if(!multiplayerMusicPlayerInstance) return;
    if(typeof multiplayerMusicPlayerInstance.pause === 'function'){
      multiplayerMusicPlayerInstance.pause();
      return;
    }
    if(!multiplayerMusicPlayerInstance.audio) return;
    try{ multiplayerMusicPlayerInstance.audio.pause(); }catch(e){}
  }

  function initGong(){
    if(gongAudio) return;
    try{
      gongAudio = new Audio(gongUrl);
      gongAudio.preload = 'auto';
    }catch(e){
      gongAudio = null;
    }
  }

  function getMultiplayerMusicVolume(){
    try{
      if(multiplayerMusicPlayerInstance && multiplayerMusicPlayerInstance.audio && typeof multiplayerMusicPlayerInstance.audio.volume === 'number'){
        return multiplayerMusicPlayerInstance.audio.volume;
      }
    }catch(e){}
    try{
      var v = localStorage.getItem(MULTI_MUSIC_STORAGE_KEY + ':volume');
      if(v != null){
        var parsed = parseFloat(v);
        if(!isNaN(parsed)) return parsed;
      }
    }catch(e){}
    return 0.6;
  }

  function getGongVolume(){
    var base = getMultiplayerMusicVolume();
    if(typeof base !== 'number' || isNaN(base)) base = 0.6;
    if(base < 0) base = 0;
    if(base > 1) base = 1;
    var v = base * GONG_VOLUME_BOOST;
    if(v > 1) v = 1;
    if(v < 0) v = 0;
    return v;
  }

  function playGong(){
    initGong();
    if(!gongAudio) return;
    try{ gongAudio.pause(); gongAudio.currentTime = 0; }catch(e){}
    try{ gongAudio.volume = getGongVolume(); }catch(e){}
    gongAudio.play().catch(function(){});
  }

  function loadStoredNames(){
    try{
      var raw = localStorage.getItem(NAMES_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if(Array.isArray(data)) return data.map(function(x){ return (x || '').toString().trim(); });
    }catch(e){}
    return [];
  }

  function loadStoredIcons(){
    try{
      var raw = localStorage.getItem(ICONS_KEY);
      var data = raw ? JSON.parse(raw) : null;
      if(Array.isArray(data)) return data.map(function(x){ return (x || '').toString(); });
    }catch(e){}
    return [];
  }

  function saveStoredNames(names){
    try{ localStorage.setItem(NAMES_KEY, JSON.stringify(names || [])); }catch(e){}
  }

  function saveStoredIcons(icons){
    try{ localStorage.setItem(ICONS_KEY, JSON.stringify(icons || [])); }catch(e){}
  }

  function defaultPlayerIcon(idx){
    return ICONS[idx % ICONS.length] || '🙂';
  }

  function normalizePlayerTag(str){
    var s = (str || '').toString();
    try{
      s = s.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }catch(e){}
    return s
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 3);
  }

  function normalizePlayerName(name, idx){
    var tag = normalizePlayerTag(name);
    if(tag) return tag;
    // Fallback corto y válido (1-4) si se deja vacío.
    return String(idx + 1);
  }

  function ensurePlayerNames(){
    if(!Array.isArray(state.playerNames)) state.playerNames = [];
    var stored = loadStoredNames();
    for(var i = 0; i < 4; i++){
      var fromState = state.playerNames[i];
      var fromStore = stored[i];
      state.playerNames[i] = (fromState && fromState.trim()) ? fromState.trim() : (fromStore && fromStore.trim()) ? fromStore.trim() : '';
    }
  }

  function ensurePlayerIcons(){
    if(!Array.isArray(state.playerIcons)) state.playerIcons = [];
    var stored = loadStoredIcons();
    for(var i = 0; i < 4; i++){
      var fromState = state.playerIcons[i];
      var fromStore = stored[i];
      var value = (fromState && fromState.toString()) ? fromState.toString() : (fromStore && fromStore.toString()) ? fromStore.toString() : '';
      state.playerIcons[i] = value || defaultPlayerIcon(i);
    }
  }

  function mediaThumb(data){
    if(!data) return '';
    var yt = parseYouTubeId(data);
    if(yt) return 'https://img.youtube.com/vi/' + yt + '/hqdefault.jpg';
    return normalizeSvgDataUrlForImg(data);
  }

  function parseYouTubeId(url){
    if(!url) return null;
    try{
      var u = new URL(url);
      if(u.hostname.includes('youtu.be')) return u.pathname.replace('/', '');
      if(u.hostname.includes('youtube.com')){
        if(u.searchParams.get('v')) return u.searchParams.get('v');
        var parts = u.pathname.split('/');
        var last = parts[parts.length - 1];
        if(last) return last;
      }
    }catch(e){}
    return null;
  }

  function normalizeSvgDataUrlForImg(url){
    if(!url) return url;
    var raw = String(url).trim();
    if(!raw) return raw;
    var lower = raw.toLowerCase();
    if(!lower.startsWith('data:image/svg+xml')) return raw;
    var comma = raw.indexOf(',');
    if(comma === -1) return raw;
    var header = raw.slice(0, comma + 1);
    var payload = raw.slice(comma + 1);
    if(!payload) return raw;
    if(/;base64/i.test(header)) return raw;

    // Ya URL-encoded: recortar cualquier sufijo tras </svg>
    if(/%[0-9a-fA-F]{2}/.test(payload)){
      var lp = payload.toLowerCase();
      var endEnc = '%3c%2fsvg%3e';
      var posEnc = lp.lastIndexOf(endEnc);
      if(posEnc !== -1) return header + payload.slice(0, posEnc + endEnc.length);
      return raw;
    }

    // Raw: recortar tras </svg> y URL-encode
    var lpr = payload.toLowerCase();
    var endRaw = '</svg>';
    var posRaw = lpr.lastIndexOf(endRaw);
    if(posRaw !== -1){
      payload = payload.slice(0, posRaw + endRaw.length);
    }
    if(payload.indexOf('<') !== -1 || payload.indexOf('#') !== -1 || payload.indexOf('"') !== -1 || payload.indexOf("'") !== -1){
      return header + encodeURIComponent(payload);
    }
    return raw;
  }

  function mediaInfo(imageUrl, videoUrl, normalizeSvg){
    var info = { has: false, image: '', video: '', iframe: '' };
    if(imageUrl){
      info.image = normalizeSvg ? normalizeSvgDataUrlForImg(imageUrl) : imageUrl;
      info.has = true;
    }
    var ytId = parseYouTubeId(videoUrl);
    if(ytId){
      info.iframe = 'https://www.youtube-nocookie.com/embed/' + ytId;
      info.has = true;
    }else if(videoUrl){
      info.video = videoUrl;
      info.has = true;
    }
    return info;
  }

  function setMedia(imageUrl, videoUrl){
    state.sharedMedia = mediaInfo(imageUrl, videoUrl, true);
  }

  var catalogFirstLoad = true;
  function fetchPublicQuizzes(){
    app.loading = true;
    fetch('/api/public-quizzes?mode=multiplayer')
      .then(function(res){ return res.json(); })
      .then(function(data){
        app.quizzes = catalogSessionShuffle(Array.isArray(data) ? data : [], 'multiplayer');
        // La primera carga conserva la página recordada.
        if(!catalogFirstLoad) app.page = 0;
        catalogFirstLoad = false;
        app.pruneTags();
        app.loading = false;
      })
      .catch(function(){
        app.quizzes = [];
        app.loading = false;
      });
  }

  function sortPublicQuizzes(list, sortOrder){
    // Mateix criteri que la biblioteca i Solo (catalogPrefs.js).
    return EduhootCatalog.sortQuizzes(list, sortOrder);
  }

  function quizQuestionTotal(){
    return Array.isArray(state.quizData && state.quizData.questions) ? state.quizData.questions.length : 0;
  }

  // Per defecte, el màxim de preguntes; es conserva l'elecció anterior si cap.
  function syncQuestionCount(){
    var total = quizQuestionTotal();
    if(!state.desiredQuestionCount){
      state.desiredQuestionCount = total;
    }
    var desired = clampQuestionCount(state.desiredQuestionCount, total);
    state.desiredQuestionCount = desired;
    state.questionCountInput = desired ? String(desired) : '';
  }

  function clampQuestionCount(n, total){
    var v = parseInt(n, 10);
    var tTotal = parseInt(total, 10);
    if(isNaN(tTotal) || tTotal < 1) tTotal = 0;
    if(isNaN(v) || v < 1) v = tTotal;
    if(tTotal > 0 && v > tTotal) v = tTotal;
    return v;
  }

  function getDesiredQuestionCount(){
    var v = clampQuestionCount(state.questionCountInput, quizQuestionTotal());
    state.desiredQuestionCount = v;
    state.questionCountInput = v ? String(v) : '';
    return v;
  }

  function selectQuiz(id){
    state.currentQuizId = id;
    state.quizData = null;
    state.view = 'none';
    state.questionCountInput = '';

    function isFreeTypeQuestion(q){
      if(!q) return false;
      var rawType = (q.type || '').toString().toLowerCase().trim();
      if(rawType === 'short-answer' || rawType === 'shortanswer') return true;
      if(rawType === 'numeric' || rawType === 'numerical') return true;

      // Señales defensivas si el tipo está mal pero vienen campos libres.
      var acc = q.acceptedAnswers;
      var hasAccepted = Array.isArray(acc) ? acc.length > 0 : (typeof acc === 'string' && acc.trim().length > 0);
      var hasNumeric =
        (typeof q.numericAnswer === 'number') ||
        (q.numericAnswer !== null && q.numericAnswer !== undefined && typeof q.numericAnswer === 'string' && q.numericAnswer.trim().length > 0) ||
        (q.numero !== null && q.numero !== undefined && String(q.numero).trim().length > 0) ||
        (q.tolerancia !== null && q.tolerancia !== undefined && String(q.tolerancia).trim().length > 0) ||
        (q.tolerance !== null && q.tolerance !== undefined && String(q.tolerance).trim().length > 0);
      return hasAccepted || hasNumeric;
    }

    fetch('/api/quizzes/' + encodeURIComponent(id) + '?mode=multiplayer')
      .then(function(res){ return res.json().then(function(body){ return { ok: res.ok, body: body }; }); })
      .then(function(payload){
        if(!payload.ok){
          state.quizData = null;
          document.body.classList.remove('playing');
          document.body.classList.remove('preparing');
          return;
        }
        state.quizData = payload.body;
        // Defensa extra: aunque el backend no esté actualizado/reiniciado, filtramos aquí.
        if(state.quizData && Array.isArray(state.quizData.questions)){
          state.quizData.questions = state.quizData.questions.filter(function(q){ return !isFreeTypeQuestion(q); });
        }
        // En setup queremos scroll normal (especialmente en móvil).
        // Reservamos `playing` para la partida en sí.
        document.body.classList.remove('playing');
        document.body.classList.add('preparing');
        state.view = 'setup';
        syncQuestionCount();
      })
      .catch(function(){
        state.quizData = null;
        document.body.classList.remove('playing');
        document.body.classList.remove('preparing');
      });
  }

  function setupPlayers(){
    ensurePlayerNames();
    ensurePlayerIcons();
    state.players = [];
    for(var i = 0; i < state.playerCount; i++){
      state.players.push({
        id: i,
        name: normalizePlayerName(state.playerNames[i], i),
        icon: state.playerIcons[i] || defaultPlayerIcon(i),
        score: 0,
        correct: 0,
        answered: false,
        choice: null,
        outcome: null,
        multiSelections: [],
        selectedAnswers: [],
        multiSubmitted: false,
        shownScore: 0
      });
    }

    // Persistimos los nombres normalizados para la próxima partida.
    for(var k = 0; k < state.playerCount; k++){
      state.playerNames[k] = state.players[k].name;
      state.playerIcons[k] = state.players[k].icon;
    }
    saveStoredNames(state.playerNames);
    saveStoredIcons(state.playerIcons);
  }

  function getRoundCount(){
    if(state.questionMode === 'per-player') return Array.isArray(state.rounds) ? state.rounds.length : 0;
    return Array.isArray(state.questions) ? state.questions.length : 0;
  }

  function getQuestionForPlayer(playerId){
    if(state.questionMode === 'per-player'){
      var round = state.rounds && state.rounds[state.idx];
      return round && round[playerId];
    }
    return state.questions && state.questions[state.idx];
  }

  // La puntuació visible (shownScore) només s'actualitza en començar la
  // pregunta i en revelar la ronda: si no, es veuria qui ha encertat abans
  // que hagen respost tots.
  function resetPlayersForQuestion(){
    state.revealed = false;
    state.players.forEach(function(p){
      p.answered = false;
      p.choice = null;
      p.outcome = null;
      p.multiSelections = [];
      p.selectedAnswers = [];
      p.multiSubmitted = false;
      p.matchResult = null;
      p.shownScore = p.score;
    });
  }

  function startTimer(seconds){
    state.timerTotal = Math.max(5, Math.min(120, seconds));
    state.timerLeft = state.timerTotal;
    if(state.timer) clearInterval(state.timer);

    state.timer = setInterval(function(){
      state.timerLeft = Math.max(0, state.timerLeft - 0.1);
      if(state.timerLeft <= 0){
        clearInterval(state.timer);
        state.timer = null;
        onTimeUp();
      }
    }, 100);
  }

  function stopTimer(){
    if(state.timer){
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  function allAnswered(){
    return state.players.every(function(p){ return p.answered; });
  }

  function revealRound(){
    state.revealed = true;
    state.players.forEach(function(p){
      p.shownScore = p.score;
    });
  }

  function finishRoundAndContinue(){
    state.phaseLocked = true;
    stopTimer();
    playGong();
    revealRound();
    // Pequeña pausa para ver ✓/✕ antes del modal.
    setTimeout(function(){
      showRoundRankingModal();
    }, roundRankingDelayMs);
  }

  function answerForPlayer(playerId, choice){
    if(state.phaseLocked) return;
    var q = getQuestionForPlayer(playerId);
    if(!q) return;

    var p = state.players[playerId];
    if(!p || p.answered) return;

    p.answered = true;
    p.choice = choice;
    p.selectedAnswers = [choice];
    p.multiSelections = [choice];

    var meta = normalizeQuestionMeta(q);
    var correctList = Array.isArray(meta.correctAnswers) && meta.correctAnswers.length
      ? meta.correctAnswers
      : [(parseInt(q.correct, 10) || 1)];
    var isCorrect = choice === (correctList[0] || 1);
    if(isCorrect){
      p.correct += 1;
      var bonus = Math.max(100, Math.round(1000 * (state.timerLeft / state.timerTotal)));
      p.score += bonus;
      p.outcome = 'ok';
    }else{
      p.outcome = 'bad';
    }

    // No revelamos correcto/incorrecto aquí: la plantilla solo bloquea la selección.
    if(allAnswered()){
      finishRoundAndContinue();
    }
  }

  function onTimeUp(){
    if(state.phaseLocked) return;
    // Marca a quien no respondió como timeout y revela todo al final.
    state.players.forEach(function(p){
      if(p.answered) return;
      p.answered = true;
      p.choice = null;
      p.outcome = 'timeout';
      p.selectedAnswers = [];
      p.multiSelections = [];
    });

    finishRoundAndContinue();
  }

  function renderQuestion(){
    if(state.idx >= getRoundCount()){
      finishGame();
      return;
    }

    state.phaseLocked = false;
    var forcedTime = (typeof state.desiredQuestionTime === 'number' && state.desiredQuestionTime > 0)
      ? state.desiredQuestionTime
      : null;

    if(state.questionMode === 'per-player'){
      state.sharedQuestionText = '';
      setMedia(null, null);

      // Para el timer compartido, usa el mayor tiempo de las preguntas de esta ronda.
      var round = state.rounds[state.idx] || [];
      var maxTime = 20;
      round.forEach(function(qp){
        var tVal = (typeof qp.time === 'number' && qp.time > 0) ? qp.time : 0;
        if(tVal > maxTime) maxTime = tVal;
      });
      resetPlayersForQuestion();
      startTimer(forcedTime || maxTime);
      scrollToBottom({ behavior: 'auto' });
      return;
    }

    var q = state.questions[state.idx];
    state.sharedQuestionText = q.question || '';
    setMedia(q.image, q.video);
    resetPlayersForQuestion();

    var time = (typeof q.time === 'number' && q.time > 0) ? q.time : 20;
    startTimer(forcedTime || time);

    scrollToBottom({ behavior: 'auto' });
  }

  function nextQuestion(){
    state.idx += 1;
    renderQuestion();
  }

  function finishGame(){
    stopTimer();
    setMedia(null, null);
    state.view = 'results';
  }

  function startGame(){
    if(!state.quizData || !Array.isArray(state.quizData.questions) || !state.quizData.questions.length) return;

    document.body.classList.remove('preparing');
    document.body.classList.add('playing');

    // Audio: iniciar desde el gesto del usuario.
    initMultiplayerMusicPlayer();
    ensureMultiplayerMusicPlaying();

    // Fullscreen solo puede activarse desde un gesto del usuario.
    requestFullscreen();

    state.playerCount = clampPlayerCount(state.playerCount);
    setupPlayers();
    var desiredCount = getDesiredQuestionCount();
    state.questions = [];
    state.rounds = [];
    document.body.classList.remove('mode-per-player');
    document.body.classList.remove('mode-shared');
    if(state.questionMode === 'per-player'){
      document.body.classList.add('mode-per-player');
      state.rounds = buildRounds(state.quizData.questions, state.playerCount, desiredCount);
    }else{
      document.body.classList.add('mode-shared');
      var randomized = randomizeQuestions(state.quizData.questions);
      if(desiredCount > 0 && desiredCount < randomized.length){
        state.questions = randomized.slice(0, desiredCount);
      }else{
        state.questions = randomized;
      }
    }
    state.idx = 0;
    state.phaseLocked = false;

    state.view = 'game';
    renderQuestion();
    scrollToBottom({ behavior: 'auto' });
  }

  function playSameQuestions(){
    if(!state.quizData) return;
    var hasShared = state.questionMode !== 'per-player' && Array.isArray(state.questions) && state.questions.length;
    var hasPerPlayer = state.questionMode === 'per-player' && Array.isArray(state.rounds) && state.rounds.length;
    if(!hasShared && !hasPerPlayer){
      startGame();
      return;
    }

    // Audio: iniciar desde el gesto del usuario.
    initMultiplayerMusicPlayer();
    ensureMultiplayerMusicPlaying();

    // Fullscreen solo puede activarse desde un gesto del usuario.
    requestFullscreen();

    state.playerCount = clampPlayerCount(state.playerCount);
    setupPlayers();
    state.phaseLocked = false;
    state.idx = 0;

    document.body.classList.remove('mode-per-player');
    document.body.classList.remove('mode-shared');
    if(state.questionMode === 'per-player'){
      document.body.classList.add('mode-per-player');
      state.rounds = state.rounds.map(function(round){
        var items = Array.isArray(round) ? round : [];
        return items.map(function(q){ return randomizeOneQuestion(q); });
      });
    }else{
      document.body.classList.add('mode-shared');
      state.questions = state.questions.map(function(q){ return randomizeOneQuestion(q); });
    }

    state.view = 'game';
    renderQuestion();
    scrollToBottom({ behavior: 'auto' });
  }

  function clampPlayerCount(n){
    var v = parseInt(n, 10);
    if(isNaN(v)) v = 2;
    if(v < 2) v = 2;
    if(v > 4) v = 4;
    return v;
  }

  function resetToCatalog(){
    stopTimer();
    state.currentQuizId = null;
    state.quizData = null;
    state.desiredQuestionCount = null;
    state.questionMode = 'shared';
    state.questions = [];
    state.rounds = [];
    state.idx = 0;
    state.view = 'none';
    state.questionCountInput = '';

    document.body.classList.remove('playing');
    document.body.classList.remove('preparing');
    exitFullscreen();
    document.body.classList.remove('mode-per-player');
    document.body.classList.remove('mode-shared');

    pauseMultiplayerMusic();
  }

  function bindEvents(){
    var backLink = document.querySelector('a.back-link');
    if(backLink){
      backLink.addEventListener('click', function(){
        exitFullscreen();
        pauseMultiplayerMusic();
      });
    }

    var langSelect = document.getElementById('lang-select');
    if(langSelect){
      langSelect.addEventListener('change', function(){ setLang(langSelect.value); });
    }
  }

  ensurePlayerNames();
  ensurePlayerIcons();

  // Tota la zona central (catàleg, configuració, partida, resultats i modal
  // de rànquing) és una app de Vue (Subfase B). Capçalera, música i peu
  // queden fora de l'arrel.
  var app = Vue.createApp({
    components: { 'catalog-detail-table': EduhootCatalog.detailTable },
    template: '#multiplayer-tpl',
    data: function(){
      return {
        lang: lang,
        loading: true,
        quizzes: [],
        page: catalogReadPage('multiplayer'),
        pageSize: 12,
        sortOrder: EduhootCatalog.readSort('multiplayer', 'played'),
        catalogView: EduhootCatalog.readView('multiplayer'),
        search: EduhootCatalog.readFilter('multiplayer').text,
        rememberFilter: EduhootCatalog.readFilter('multiplayer').remember,
        filters: { tags: [], minQuestions: '', maxQuestions: '', onlyImage: false },
        tagFilterExpanded: false,
        favoriteIds: loadFavorites(),
        userRatings: loadUserRatings(),
        thumbLoaded: {},
        thumbFailed: {},
        s: state,
        icons: ICONS
      };
    },
    computed: {
      // Idioma del contenido del quiz, para el atributo `lang` de las preguntas y respuestas (el navegador ofrece traducir).
      contentLang: function(){
        var quiz = this.s.quizData;
        return quiz && window.EduhootLang ? EduhootLang.contentLang(quiz.language) : '';
      },
      quizQuestionTotal: function(){
        return quizQuestionTotal();
      },
      roundCount: function(){
        return getRoundCount();
      },
      sortedPlayers: function(){
        return state.players.slice().sort(function(a, b){ return (b.score || 0) - (a.score || 0); });
      },
      // Es llig la llista "en cru" (toRaw) perquè marcar un favorit o
      // valorar un quiz no reordene el llistat a l'instant: com abans de
      // Vue, l'ordre només es refà en canviar filtres, cerca o ordre.
      allTags: function(){
        var map = {};
        Vue.toRaw(this.quizzes).forEach(function(q){
          (Array.isArray(q.tags) ? q.tags : []).forEach(function(tag){
            var clean = (tag || '').toString().trim();
            if(!clean) return;
            var key = clean.toLowerCase();
            if(!map[key]) map[key] = { tag: clean, count: 0 };
            map[key].count++;
          });
        });
        return Object.keys(map).map(function(k){ return map[k]; }).sort(function(a, b){
          if(b.count !== a.count) return b.count - a.count;
          return a.tag.localeCompare(b.tag);
        });
      },
      tagToggleLabel: function(){
        return this.tagFilterExpanded ? this.t('filterTagShowLess') : this.t('filterTagShowMore');
      },
      filteredQuizzes: function(){
        var searchVal = EduSearchText.searchTerms(this.search);
        var tagsFilter = this.filters.tags.slice();
        var minQ = parseInt(this.filters.minQuestions, 10);
        var maxQ = parseInt(this.filters.maxQuestions, 10);
        var onlyImage = this.filters.onlyImage;
        var favorites = Vue.toRaw(this.favoriteIds);
        var list = Vue.toRaw(this.quizzes).filter(function(q){
          if(searchVal.length){
            if(!EduSearchText.matchesSearch([q.name, q.tags, q.description], searchVal)) return false;
          }
          if(tagsFilter.length){
            var tags = Array.isArray(q.tags) ? q.tags : [];
            if(!tagsFilter.some(function(tag){ return tags.indexOf(tag) !== -1; })) return false;
          }
          var count = typeof q.questionsCount === 'number' ? q.questionsCount : 0;
          if(!Number.isNaN(minQ) && count < minQ) return false;
          if(!Number.isNaN(maxQ) && count > maxQ) return false;
          if(onlyImage && !q.coverImage) return false;
          return true;
        });
        var favs = list.filter(function(q){ return favorites.has(String(q.id)); });
        var rest = list.filter(function(q){ return !favorites.has(String(q.id)); });
        return sortPublicQuizzes(favs, this.sortOrder).concat(sortPublicQuizzes(rest, this.sortOrder));
      },
      // Barra flotant: quan el paginador de baix no es veu (com a la biblioteca).
      showFixedPager: function(){
        return catalogFixedPager.ready && this.totalPages > 1 && !catalogFixedPager.bottomVisible;
      },
      totalPages: function(){
        return Math.max(1, Math.ceil(this.filteredQuizzes.length / this.pageSize));
      },
      currentPage: function(){
        return Math.min(this.page, this.totalPages - 1);
      },
      pageItems: function(){
        var start = this.currentPage * this.pageSize;
        return this.filteredQuizzes.slice(start, start + this.pageSize).map(function(q){ return Vue.reactive(q); });
      }
    },
    mounted: function(){
      var self = this;
      this.$nextTick(function(){ watchCatalogPager(self.$refs.pagerBottom); });
    },
    watch: {
      page: function(n){ catalogSavePage('multiplayer', n); },
      // «Recordar filtro»: si está marcada, el texto de la búsqueda se guarda en la sesión.
      search: function(){ EduhootCatalog.writeFilter('multiplayer', this.rememberFilter, this.search); },
      rememberFilter: function(){ EduhootCatalog.writeFilter('multiplayer', this.rememberFilter, this.search); }
    },
    methods: {
      pagerT: function(key, vars){
        return catalogPagerT(key, vars);
      },
      setPage: function(n){
        this.page = n;
      },
      setPageSize: function(ev){
        this.pageSize = Number(ev.target.value);
        this.page = 0;
      },
      // Ordenació: es recorda durant la sessió, amb una clau pròpia de Multijugador (NT25).
      setSort: function(ev){
        this.sortOrder = EduhootCatalog.normalizeSort(ev.target.value);
        EduhootCatalog.writeSort('multiplayer', this.sortOrder);
        this.page = 0;
      },
      // Vista de targetes o llista: es recorda en el navegador, per separat de les altres pantalles.
      setCatalogView: function(v){
        this.catalogView = EduhootCatalog.writeView('multiplayer', v);
      },
      catalogText: function(key){ return EduhootCatalog.text(key); },
      catalogLabels: function(){ return EduhootCatalog.labels(); },
      t: function(key){
        this.lang;
        return t(key);
      },
      format: format,
      thumbUrl: function(q){
        return mediaThumb(q.coverImage || q.coverVideo) || '/icons/logo.svg';
      },
      cleanTags: function(q){
        return (Array.isArray(q.tags) ? q.tags : []).map(function(tag){ return (tag || '').toString().trim(); }).filter(Boolean);
      },
      pruneTags: function(){
        var existing = {};
        this.allTags.forEach(function(it){ existing[it.tag.toLowerCase()] = true; });
        this.filters.tags = this.filters.tags.filter(function(tag){
          return !!existing[(tag || '').toString().trim().toLowerCase()];
        });
      },
      selectAllTags: function(){
        this.filters.tags = this.allTags.map(function(it){ return it.tag; });
        this.tagFilterExpanded = true;
        this.page = 0;
      },
      clearTags: function(){
        this.filters.tags = [];
        this.page = 0;
      },
      isFavorite: function(id){
        return this.favoriteIds.has(String(id));
      },
      favoriteLabel: function(id){
        return this.isFavorite(id) ? this.t('favoriteRemove') : this.t('favoriteAdd');
      },
      toggleFavorite: function(id){
        var key = String(id);
        if(this.favoriteIds.has(key)){
          this.favoriteIds.delete(key);
        }else{
          this.favoriteIds.add(key);
        }
        saveFavorites(Vue.toRaw(this.favoriteIds));
      },
      displayRating: function(q){
        var own = this.userRatings[String(q.id)];
        if(own) return own;
        var avg = Number(q.ratingAvg);
        return Math.round(Number.isFinite(avg) ? avg : 0);
      },
      ratingSummary: function(q){
        var avg = Number(q.ratingAvg);
        if(!Number.isFinite(avg)) avg = 0;
        var count = Number(q.ratingCount);
        if(!Number.isFinite(count)) count = 0;
        return formatRatingSummary(avg, Math.max(0, Math.round(count)));
      },
      rate: function(q, rating){
        var self = this;
        var key = String(q.id);
        self.userRatings[key] = rating;
        saveUserRatings(Vue.toRaw(self.userRatings));
        fetch('/api/quizzes/' + encodeURIComponent(q.id) + '/rating', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rating: rating, deviceId: deviceId })
        })
          .then(function(res){ return res.json().then(function(body){ return { ok: res.ok, body: body }; }); })
          .then(function(payload){
            if(!payload.ok) return;
            var avg = Number(payload.body && payload.body.avg);
            var count = Number(payload.body && payload.body.count);
            q.ratingAvg = Number.isFinite(avg) ? avg : 0;
            q.ratingCount = Number.isFinite(count) ? Math.max(0, Math.round(count)) : 0;
            self.userRatings[key] = rating;
            saveUserRatings(Vue.toRaw(self.userRatings));
          })
          .catch(function(){});
      },
      selectQuiz: function(id){
        selectQuiz(id);
      },

      normalizePlayerTag: normalizePlayerTag,
      setPlayerCount: function(value){
        state.playerCount = clampPlayerCount(value);
      },
      // Com abans: el camp es reescriu al moment amb la versió normalitzada
      // (3 caràcters, majúscules, sense accents).
      onNameInput: function(idx, ev){
        var filtered = normalizePlayerTag(ev.target.value);
        if(ev.target.value !== filtered) ev.target.value = filtered;
        state.playerNames[idx] = filtered;
        saveStoredNames(Vue.toRaw(state.playerNames));
      },
      pickIcon: function(idx, icon){
        state.playerIcons[idx] = icon;
        saveStoredIcons(Vue.toRaw(state.playerIcons));
      },
      onQuestionCountChange: function(ev){
        if(!state.quizData) return;
        state.desiredQuestionCount = clampQuestionCount(ev.target.value, quizQuestionTotal());
        state.questionCountInput = state.desiredQuestionCount ? String(state.desiredQuestionCount) : '';
        ev.target.value = state.questionCountInput;
      },
      onQuestionTimeInput: function(ev){
        var el = ev.target;
        if(!el.value){
          state.desiredQuestionTime = null;
          state.questionTimeInput = '';
          return;
        }
        var v = parseInt(el.value, 10);
        if(isNaN(v)) return;
        if(v < 5) v = 5;
        if(v > 120) v = 120;
        el.value = String(v);
        state.questionTimeInput = String(v);
        state.desiredQuestionTime = v;
      },
      start: function(){
        startGame();
      },
      playSame: function(){
        playSameQuestions();
      },
      pickAnother: function(){
        resetToCatalog();
      },
      continueRound: function(){
        hideRoundRankingModalAndContinue();
      },

      answerClick: function(playerId, choice){
        handlePlayerAnswerClick(playerId, choice);
      },
      submitMulti: function(playerId){
        submitMultiAnswer(playerId);
      },
      submitMatching: function(playerId, answers){
        submitMatchingAnswer(playerId, answers);
      },
      submitOrder: function(playerId, order){
        submitOrderAnswer(playerId, order);
      },
      // Ordenar: el tauler de cada jugador, mientras no ha respondido.
      orderFor: function(p){
        var q = getQuestionForPlayer(p.id);
        if(!q || p.answered || state.revealed) return null;
        var meta = normalizeQuestionMeta(q);
        return meta.type === 'order' ? meta : null;
      },
      // Correspondencia: el tablero de cada jugador, mientras no ha respondido.
      matchingFor: function(p){
        var q = getQuestionForPlayer(p.id);
        if(!q || p.answered || state.revealed) return null;
        var meta = normalizeQuestionMeta(q);
        return meta.type === 'matching' ? meta : null;
      },
      boardT: function(key){
        var map = { matching_hint: 'matchingHint', matching_count: 'matchingCount', submit_free: 'submitAnswers', order_board_label: 'orderBoardLabel', order_up: 'orderUp', order_down: 'orderDown', submit_order: 'submitOrder' };
        return t(map[key] || key);
      },
      questionTextFor: function(p){
        var q = getQuestionForPlayer(p.id);
        return (q && q.question) ? q.question : '';
      },
      mediaFor: function(p){
        var q = getQuestionForPlayer(p.id);
        return mediaInfo(q && q.image, q && q.video, false);
      },
      answersFor: function(p){
        var q = getQuestionForPlayer(p.id) || { answers: [] };
        return getVisibleAnswers(q, normalizeQuestionMeta(q).type);
      },
      showMultiSubmit: function(p){
        var q = getQuestionForPlayer(p.id);
        return !!q && normalizeQuestionMeta(q).type === 'multiple' && !p.multiSubmitted;
      },
      answerClass: function(p, n){
        var q = getQuestionForPlayer(p.id);
        var finals = p.selectedAnswers.length ? p.selectedAnswers : (p.choice !== null ? [p.choice] : []);
        var cls = {
          'multi-selected': !p.answered && p.multiSelections.indexOf(n) !== -1,
          selected: p.answered && finals.indexOf(n) !== -1
        };
        if(state.revealed && q){
          var correctList = Array.isArray(q.correctAnswers) && q.correctAnswers.length ? q.correctAnswers : [(parseInt(q.correct, 10) || 1)];
          cls.correct = correctList.indexOf(n) !== -1;
          cls.wrong = p.outcome === 'bad' && finals.indexOf(n) !== -1 && correctList.indexOf(n) === -1;
        }
        return cls;
      },
      feedbackFor: function(p){
        if(!state.revealed) return { text: '', cls: '' };
        // Correspondencia: además, cuántas parejas están bien.
        var pairs = p.matchResult ? ' · ' + format(this.t('matchingPairsResult'), p.matchResult) : '';
        if(p.outcome === 'ok') return { text: this.t('correctText') + pairs, cls: 'ok' };
        if(p.outcome === 'partial') return { text: this.t('partialText') + pairs, cls: 'partial' };
        if(p.outcome === 'bad') return { text: this.t('wrongText') + pairs, cls: 'bad' };
        if(p.outcome === 'timeout') return { text: this.t('timeup'), cls: 'muted' };
        return { text: '', cls: 'muted' };
      },
      rankingLine: function(p){
        return (p.icon ? p.icon + ' ' : '') + p.name + ' — ' + (p.score || 0);
      }
    }
  }).component('matching-board', window.EduhootMatchingBoard).component('order-board', window.EduhootOrderBoard).mount('#multiplayer-app');

  applyStaticText();
  bindEvents();
  initMultiplayerMusicPlayer();
  fetchPublicQuizzes();

  // Permite abrir directamente un quiz desde Create: /multiplayer/?id=<quizId>
  (function(){
    var id = null;
    try{
      var params = new URLSearchParams(window.location.search || '');
      id = params.get('id');
      // Se llegó desde la biblioteca (?from=library): se ofrece también volver a ella.
      if(params.get('from') === 'library'){
        var libraryLink = document.getElementById('back-library');
        if(libraryLink) libraryLink.classList.remove('hidden');
      }
    }catch(e){}
    if(id){
      selectQuiz(id);
    }
  })();
})();
