# Orbit v0.6 — Medya, Bildirimler ve DM

Bu sprint, Orbit'in sosyal deneyimini görünür biçimde genişletir: gönderilere medya ekleme, bildirim merkezi ve birebir mesajlaşmanın ilk üretilebilir temeli eklendi.

## Eklenenler

- Express + Multer tabanlı medya yükleme endpoint'i
- Yerel `/uploads` statik dosya sunumu
- Gönderi oluştururken en fazla 4 medya bağlama
- Akışta görsel/video galeri gösterimi
- Bildirim merkezi API'si
- Beğeni, yorum, takip, repost ve mesaj bildirim kayıtları
- Bildirimleri topluca okundu işaretleme
- DM konuşma ve mesaj modelleri
- Sohbet başlatma, konuşmaları listeleme, mesaj gönderme/listeleme
- Web arayüzünde Bildirimler ve Mesajlar panelleri

## Bilinen sınırlar

- Dosyalar geliştirme ortamında lokal diskte saklanır; üretimde S3/R2/MinIO adaptörü gerekir.
- DM medya eki, yazıyor göstergesi ve gelişmiş okundu bilgisi sonraki sprintlere bırakıldı.
- Push notification yok; bildirim merkezi API tabanlıdır.
- Prisma validate bazı ortamlarda binary indirme gerektirdiği için internet erişimi olmayan ortamda çalışmayabilir.

## Test

- `npm run build` başarılı.
