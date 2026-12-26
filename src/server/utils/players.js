class Players {
    constructor () {
        this.players = [];
        this.tokens = new Map(); // token -> { hostId, playerId }
        // Alumnat que ha sortit de la partida (desconnexió o expulsió) amb el seu resultat, per al informe final.
        this.departed = new Map(); // hostId -> [snapshot]
    }
    addPlayer(hostId, playerId, name, gameData, icon, token){
        // Quien ya estuvo en esta partida y salió (corte de conexión de más de 40 s, abandono, expulsión retirada…)
        // retoma su resultado: nunca puede haber dos filas con el mismo nombre en el informe.
        var back = this.takeDeparted(hostId, name);
        if(back){
            var identity = gameData && gameData.identity;
            gameData = back.gameData || {};
            if(identity) gameData.identity = identity;
            icon = icon || back.icon;
        }
        var player = {playerId, name, icon: icon || '', gameData};
        // Tampoco viaja el hostId: con él se puede dirigir una partida anónima y descargar el informe.
        Object.defineProperty(player, 'hostId', { value: hostId, writable: true, enumerable: false });
        // El testigo de reconexión identifica a este navegador. Las listas de jugadores se envían a toda la clase:
        // al no ser enumerable, no viaja en ellas (con él, cualquiera podría entrar como otra persona).
        Object.defineProperty(player, 'token', { value: token || '', writable: true, enumerable: false });
        this.players.push(player);
        if(token){
            this.tokens.set(token, { hostId, playerId });
        }
        return player;
    }
    removePlayer(playerId){
        var player = this.getPlayer(playerId);
        
        if(player){
            if(player.token){
                this.tokens.delete(player.token);
            }
            this.players = this.players.filter((player) => player.playerId !== playerId);
            this.rememberDeparted(player);
        }
        return player;
    }
    rememberDeparted(player){
        var list = (this.departed.get(player.hostId) || []).filter((p) => p.playerId !== player.playerId);
        list.push({ hostId: player.hostId, playerId: player.playerId, name: player.name, icon: player.icon || '', token: '', gameData: JSON.parse(JSON.stringify(player.gameData || {})) });
        this.departed.set(player.hostId, list);
    }
    // Saca de «salidos» al que tenga ese nombre (sin distinguir mayúsculas ni espacios repetidos) y lo devuelve.
    takeDeparted(hostId, name){
        var key = Players.nameKey(name);
        var list = this.departed.get(hostId) || [];
        if(!key || !list.length) return null;
        var found = list.find((p) => Players.nameKey(p.name) === key);
        if(!found) return null;
        this.departed.set(hostId, list.filter((p) => p !== found));
        return found;
    }
    departedOf(hostId){
        return (this.departed.get(hostId) || []).slice();
    }
    // El anfitrión vuelve con otro socket: el alumnado que salió antes sigue contando en su informe final.
    moveDeparted(oldHostId, newHostId){
        if(oldHostId === newHostId || !this.departed.has(oldHostId)) return;
        var moved = this.departed.get(oldHostId).map((p) => ({ ...p, hostId: newHostId }));
        this.departed.set(newHostId, (this.departed.get(newHostId) || []).concat(moved));
        this.departed.delete(oldHostId);
    }
    clearDeparted(hostId){
        this.departed.delete(hostId);
    }
    getByToken(token){
        if(!token) return null;
        const link = this.tokens.get(token);
        if(!link) return null;
        return this.getPlayer(link.playerId);
    }
    // Reassigna el playerId (socket.id) d'un jugador ja existent, p. ex.
    // en reconnectar. Cal actualitzar també `tokens`, que guarda el seu
    // propi playerId a banda: si no, una segona reconnexió via token ja
    // no trobaria la fila (issue #23).
    updatePlayerId(player, newPlayerId){
        if(!player) return;
        player.playerId = newPlayerId;
        if(player.token){
            this.tokens.set(player.token, { hostId: player.hostId, playerId: newPlayerId });
        }
    }
    getPlayer(playerId){
        return this.players.filter((player) => player.playerId === playerId)[0]
    }
    getPlayers(hostId){
        return this.players.filter((player) => player.hostId === hostId);
    }
    // Jugador de la partida amb el mateix nom (sense distingir majúscules ni
    // espais repetits), llevat de `exceptPlayerId`. Issue #28: dos alumnes no
    // poden tindre el mateix nom en una partida.
    findByName(hostId, name, exceptPlayerId){
        var key = Players.nameKey(name);
        if(!key) return null;
        return this.getPlayers(hostId).find((player) => player.playerId !== exceptPlayerId && Players.nameKey(player.name) === key) || null;
    }
    static nameKey(name){
        return (name || '').toString().replace(/\s+/g, ' ').trim().toLowerCase();
    }
}

module.exports = {Players};
