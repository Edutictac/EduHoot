// Cierre de una partida «A su ritmo» por inactividad, sin que nadie la termine: se completa su registro en «Partidas»
// con todo el alumnado, también quien se desconectó o salió antes (como hace finishGame).
function closeInactiveGame({ game, players, cacheFinishedSessionReport }) {
  if (!game || !game.gameData || !game.gameData.historyId || game.gameData.selfPacedEnded) return false;
  if (typeof cacheFinishedSessionReport !== 'function') return false;
  const present = players.getPlayers(game.hostId);
  const departed = players.departedOf(game.hostId).filter((d) => !present.some((p) => p.playerId === d.playerId));
  cacheFinishedSessionReport(game, present.concat(departed));
  players.clearDeparted(game.hostId);
  return true;
}

module.exports = { closeInactiveGame };
