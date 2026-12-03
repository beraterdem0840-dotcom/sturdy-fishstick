// Mistik Tarot LIVE - sunucu
// TikTok canlı yayınındaki hediyeleri dinler, ekrana (public/index.html) iletir.
// Render'da Environment kısmına TIKTOK_USERNAME = kullanıcı adın (@ olmadan) ekle.

const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { WebcastPushConnection } = require('tiktok-live-connector');

const USERNAME = (process.env.TIKTOK_USERNAME || 'kullaniciadin').replace('@', '');
const PORT = process.env.PORT || 3000;

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(__dirname + '/public'));

let durum = 'Bağlanıyor...';
let baglanti = null;
let tekrarZamanlayici = null;

function durumYaz(yeni) {
  durum = yeni;
  console.log('[durum]', yeni);
  io.emit('status', durum);
}

function tekrarDene(saniye) {
  if (tekrarZamanlayici) return; // zaten planlandı
  tekrarZamanlayici = setTimeout(() => {
    tekrarZamanlayici = null;
    baglan();
  }, saniye * 1000);
}

function baglan() {
  if (baglanti) {
    try { baglanti.removeAllListeners(); baglanti.disconnect(); } catch (e) {}
  }
  durumYaz('@' + USERNAME + ' yayınına bağlanıyor...');
  baglanti = new WebcastPushConnection(USERNAME, { enableExtendedGiftInfo: true });

  baglanti.connect()
    .then(() => durumYaz('Bağlı: @' + USERNAME))
    .catch(err => {
      durumYaz('Yayın bulunamadı, 30 sn sonra tekrar (' + (err && err.message ? err.message : err) + ')');
      tekrarDene(30);
    });

  baglanti.on('gift', d => {
    // Seri atılabilen hediyelerde (gül vb.) sadece seri bitince say
    if (d.giftType === 1 && !d.repeatEnd) return;
    const adet = d.repeatCount || 1;
    io.emit('gift', {
      uniqueId: d.uniqueId,
      nickname: d.nickname || d.uniqueId,
      avatar: d.profilePictureUrl || '',
      giftName: d.giftName || 'Hediye',
      diamonds: (d.diamondCount || 1) * adet
    });
  });

  baglanti.on('chat', d => {
    io.emit('chat', { nickname: d.nickname || d.uniqueId, comment: d.comment });
  });

  baglanti.on('streamEnd', () => {
    durumYaz('Yayın bitti, 30 sn sonra tekrar denenecek');
    tekrarDene(30);
  });

  baglanti.on('disconnected', () => {
    durumYaz('Bağlantı koptu, 15 sn sonra tekrar');
    tekrarDene(15);
  });
}

io.on('connection', socket => socket.emit('status', durum));
app.get('/durum', (req, res) => res.json({ kullanici: USERNAME, durum }));

server.listen(PORT, () => {
  console.log('Sunucu çalışıyor, port ' + PORT);
  baglan();
});
