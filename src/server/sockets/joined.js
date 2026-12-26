// Socket.IO buida la cua d'esdeveniments en reconnectar, abans que el client torne a entrar a la partida
// («host-join-game», «player-join-game»). Mentre no ha entrat, no se li respon «noGameFound»: eixe avís trau
// l'amfitrió o l'alumne de la pantalla de joc, encara que la partida continue viva.
function markJoined(socket) {
  if (socket.data) socket.data.joinedGame = true;
}

// Sense partida per a este socket: «noGameFound» si ja havia entrat; si no, l'avís alternatiu (o res).
function rejectWithoutGame(socket, event, payload) {
  if (!socket.data || socket.data.joinedGame) socket.emit('noGameFound');
  else if (event) socket.emit(event, payload);
}

module.exports = { markJoined, rejectWithoutGame };
