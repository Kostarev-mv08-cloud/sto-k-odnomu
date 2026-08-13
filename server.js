const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const path = require('path');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

// Хранилище игроков
let players = [];
let gameStarted = false;

// Обслуживание статических файлов
app.use(express.static(__dirname));

// Отдача страниц
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/player.html', (req, res) => {
    res.sendFile(path.join(__dirname, 'player.html'));
});

// Обработка WebSocket соединений
wss.on('connection', function connection(ws) {
    console.log('Новое подключение');
    let playerName = '';

    ws.on('message', function incoming(message) {
        try {
            const data = JSON.parse(message);
            
            switch(data.type) {
                case 'join':
                    // Проверка, не занято ли имя
                    if (players.some(p => p.name === data.name)) {
                        ws.send(JSON.stringify({
                            type: 'join_error',
                            message: 'Имя уже занято!'
                        }));
                        return;
                    }

                    if (gameStarted) {
                        ws.send(JSON.stringify({
                            type: 'join_error',
                            message: 'Игра уже началась!'
                        }));
                        return;
                    }

                    // Добавление игрока
                    playerName = data.name;
                    players.push({
                        name: playerName,
                        ready: false,
                        ws: ws
                    });

                    ws.send(JSON.stringify({
                        type: 'join_success',
                        name: playerName
                    }));

                    broadcastPlayersUpdate();
                    console.log(`Игрок ${playerName} присоединился. Всего: ${players.length}`);
                    break;

                case 'start_game':
                    if (players.length < 2) {
                        ws.send(JSON.stringify({
                            type: 'error',
                            message: 'Нужно минимум 2 игрока'
                        }));
                        return;
                    }

                    gameStarted = true;
                    broadcast({
                        type: 'game_start'
                    });
                    console.log('Игра началась!');
                    break;

                case 'clear_players':
                    players = [];
                    gameStarted = false;
                    broadcastPlayersUpdate();
                    console.log('Все игроки удалены');
                    break;

                default:
                    console.log('Неизвестный тип сообщения:', data.type);
            }
        } catch (e) {
            console.error('Ошибка обработки сообщения:', e);
        }
    });

    ws.on('close', function() {
        // Удаление игрока при отключении
        if (playerName) {
            players = players.filter(p => p.name !== playerName);
            broadcastPlayersUpdate();
            console.log(`Игрок ${playerName} отключился. Осталось: ${players.length}`);
        }
    });

    // Отправка текущего состояния новому клиенту
    ws.send(JSON.stringify({
        type: 'players_update',
        players: players.map(p => ({
            name: p.name,
            ready: p.ready
        }))
    }));
});

// Рассылка обновлений всем клиентам
function broadcast(data) {
    wss.clients.forEach(function each(client) {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
        }
    });
}

// Рассылка обновления списка игроков
function broadcastPlayersUpdate() {
    const playerData = players.map(p => ({
        name: p.name,
        ready: p.ready
    }));
    
    broadcast({
        type: 'players_update',
        players: playerData
    });
}

// Запуск сервера
const PORT = 3000;
server.listen(PORT, function() {
    console.log(`✅ Сервер запущен на http://localhost:${PORT}`);
    console.log(`📱 Откройте на компьютере: http://localhost:${PORT}`);
    console.log(`📱 QR-код будет сгенерирован на странице`);
});