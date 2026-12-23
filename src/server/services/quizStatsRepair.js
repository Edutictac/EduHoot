// Contadores de la biblioteca («partidas» y «jugadores» de cada quiz) frente al registro de «Partidas».
// Antes, una partida «A su ritmo» solo sumaba a quien seguía conectado al acabar, y las cerradas por inactividad
// no sumaban nada, mientras que el informe incluye a todos. El registro es la cuenta fiable de lo que guarda:
// si el contador del quiz es menor, se sube hasta esa cifra. Nunca baja ningún contador (el registro caduca a los
// 90 días, así que el contador puede ser legítimamente mayor) y repetirlo no cambia nada.
module.exports = function createQuizStatsRepair({ getGameHistoryCollection, getGamesCollection }) {
  async function reconcile() {
    const history = await getGameHistoryCollection();
    const games = await getGamesCollection();
    const totals = await history.aggregate([
      { $match: { status: { $ne: 'running' }, quizId: { $exists: true, $ne: null } } },
      { $group: { _id: { $toString: '$quizId' }, plays: { $sum: 1 }, players: { $sum: { $ifNull: ['$playersCount', 0] } } } }
    ]).toArray();
    const ops = [];
    for (const row of totals) {
      const id = Number(row._id);
      if (!Number.isInteger(id)) continue;
      const quiz = await games.findOne({ id }, { projection: { playsCount: 1, playersCount: 1 } });
      if (!quiz) continue;
      const set = {};
      if ((quiz.playsCount || 0) < row.plays) set.playsCount = row.plays;
      if ((quiz.playersCount || 0) < row.players) set.playersCount = row.players;
      if (Object.keys(set).length) ops.push({ updateOne: { filter: { id }, update: { $set: set } } });
    }
    if (ops.length) await games.bulkWrite(ops, { ordered: false });
    return ops.length;
  }
  return { reconcile };
};
