// Alumnat que surt d'una partida: el registre guarda el seu resultat per al informe final.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { Players } = require('../../server/utils/players');

test('un alumne que surt queda guardat amb el seu resultat, i no es duplica', () => {
  const players = new Players();
  const gd = { score: 320, correctCount: 2, wrongCount: 1, answerHistory: [{ questionNumber: 1, isCorrect: true }] };
  players.addPlayer('host1', 'a', 'Ana', gd, '', 'tok-a');
  players.removePlayer('a');
  assert.equal(players.getPlayers('host1').length, 0);
  const departed = players.departedOf('host1');
  assert.equal(departed.length, 1);
  assert.equal(departed[0].name, 'Ana');
  assert.deepEqual(departed[0].gameData, gd);
  // Si torna a entrar amb el mateix nom, retoma el seu resultat (no n'obri un de nou) i en eixir només hi ha una entrada.
  const back = players.addPlayer('host1', 'a', 'Ana', { score: 0, correctCount: 0, wrongCount: 0, answerHistory: [] }, '', 'tok-a2');
  assert.equal(back.gameData.score, 320);
  assert.equal(players.departedOf('host1').length, 0);
  back.gameData.score = 500;
  players.removePlayer('a');
  assert.equal(players.departedOf('host1').length, 1);
  assert.equal(players.departedOf('host1')[0].gameData.score, 500);
});

test('quien vuelve tras salir (mismo nombre) no duplica la fila: retoma su resultado y conserva su identidad nueva', () => {
  const players = new Players();
  players.addPlayer('h', 'a', 'Zeus', { score: 7403, answerHistory: [{ questionNumber: 1 }] }, '🦄', 'tok1');
  players.removePlayer('a');
  // Vuelve con otro socket, sin token, escribiendo el nombre con otras mayúsculas.
  const again = players.addPlayer('h', 'b', ' zeus ', { score: 0, answerHistory: [], identity: { public_code: 'X1' } }, '', '');
  assert.equal(again.gameData.score, 7403);
  assert.equal(again.gameData.answerHistory.length, 1);
  assert.equal(again.gameData.identity.public_code, 'X1');
  assert.equal(again.icon, '🦄');
  assert.equal(players.getPlayers('h').length, 1);
  assert.equal(players.departedOf('h').length, 0);
  // Otro alumno con otro nombre no toca los salidos de los demás.
  players.removePlayer('b');
  players.addPlayer('h', 'c', 'Ana', { score: 5 }, '', '');
  assert.equal(players.getPlayers('h')[0].gameData.score, 5);
  assert.equal(players.departedOf('h').length, 1);
});

test('clearDeparted buida només l\'amfitrió indicat', () => {
  const players = new Players();
  players.addPlayer('h1', 'a', 'Ana', {}, '', '');
  players.addPlayer('h2', 'b', 'Bruno', {}, '', '');
  players.removePlayer('a');
  players.removePlayer('b');
  players.clearDeparted('h1');
  assert.equal(players.departedOf('h1').length, 0);
  assert.equal(players.departedOf('h2').length, 1);
});

test('al volver el anfitrión con otro socket, el alumnado que salió antes pasa a su nuevo hostId', () => {
  const players = new Players();
  players.addPlayer('restored-123', 'a', 'Ana', { score: 10 }, '', 'tokA');
  players.removePlayer('a');
  players.moveDeparted('restored-123', 'host-nuevo');
  assert.equal(players.departedOf('restored-123').length, 0);
  const moved = players.departedOf('host-nuevo');
  assert.equal(moved.length, 1);
  assert.equal(moved[0].name, 'Ana');
  assert.equal(moved[0].hostId, 'host-nuevo');
  // Sin entradas, o con el mismo id, no hace nada.
  players.moveDeparted('nadie', 'x');
  players.moveDeparted('host-nuevo', 'host-nuevo');
  assert.equal(players.departedOf('host-nuevo').length, 1);
});

test('moveDeparted suma a lo que el nuevo anfitrión ya tuviera', () => {
  const players = new Players();
  players.addPlayer('h1', 'a', 'Ana', {}, '', '');
  players.removePlayer('a');
  players.addPlayer('h2', 'b', 'Biel', {}, '', '');
  players.removePlayer('b');
  players.moveDeparted('h1', 'h2');
  assert.deepEqual(players.departedOf('h2').map((p) => p.name).sort(), ['Ana', 'Biel']);
});
