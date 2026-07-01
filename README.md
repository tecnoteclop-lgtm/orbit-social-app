# Orbit Social

Orbit, özgün kimliğe sahip profesyonel bir mikroblog platformu olarak tasarlanıyor. Hedef; kopya arayüzlerden uzak, modern, güvenli ve ölçeklenebilir bir sosyal ürün temeli oluşturmak.

## Sürüm

**v0.9.2 — Sprint 2 / Authentication**

## Monorepo Yapısı

```txt
apps/
  api/      Express + TypeScript API
  web/      React + TypeScript + Vite web uygulaması
packages/
  ui/       Orbit design system ve ortak UI bileşenleri
  config/   Ortak konfigürasyon temeli
  types/    Paylaşılan TypeScript tipleri
docker/     Üretim/geliştirme container başlangıcı
docs/       Mimari ve sprint notları
```

## Bu Sürümde Var Olanlar

- Monorepo workspace yapısı
- React + Vite web kabuğu
- Express + TypeScript API kabuğu
- Socket.IO başlangıcı
- Prisma sosyal ağ şema temeli
- PostgreSQL + Redis Docker Compose
- `@orbit/ui` tasarım sistemi başlangıcı
- Button, Card, Avatar, Badge, Input, Modal, Tabs, Toast, EmptyState, Skeleton bileşenleri
- Özgün Orbit ana akış UI taslağı
- Responsive navigasyon
- Register/login API
- JWT access token ve refresh token rotasyonu
- Hashlenmiş refresh token veritabanı modeli
- Frontend auth paneli ve session restore
- CI başlangıcı

## Çalıştırma

```bash
npm install
npm run dev
```

Bu ortamda Prisma binary indirmesi ağ kısıtı nedeniyle sorun çıkarırsa:

```bash
npm install --ignore-scripts
npm run build
```

Lokal geliştirme ortamında ayrıca:

```bash
npx prisma generate -w apps/api
```

## Test Edilenler

Bu paket hazırlanırken:

```bash
npm install --ignore-scripts
npm run build
```

komutları başarıyla çalıştırıldı.

## Bilinen Eksikler

- E-posta doğrulama ve şifre sıfırlama henüz yok.
- Feed ve sosyal özellikler hâlâ demo verilerle çalışıyor.
- UI paketi Storybook içermiyor.
- API endpointleri ürün özellikleri için henüz genişletilmedi.
- Test altyapısı henüz eklenmedi.

## Sıradaki Sprint

**Sprint 3 — Feed API**

Planlananlar:

- Gönderi oluşturma
- Ana akışı API ile besleme
- Post modelinin frontend tipleri
- Sayfalama
- Composer validasyonu
- API hata/loading durumları


## v0.9.2 — Feed + Gönderi Sistemi

Bu sürümde Orbit, statik demo akışından çıkarak gerçek API tabanlı gönderi sistemine geçti.

Eklenenler:
- Gönderi oluşturma
- Ana akış listeleme
- Cursor tabanlı sayfalama
- Beğeni / beğeni kaldırma
- Frontend composer formu
- Loading, empty ve error durumları

Detay: `docs/SPRINT-3.md`


## v0.9.2 — Sosyal Etkileşimler

- Takip / takibi bırakma
- Yorum oluşturma ve silme
- Repost ve alıntı paylaşım
- Önerilen kullanıcılar
- Gönderi detay yorum modalı

Detaylar: `docs/SPRINT-4.md`


## v0.9.2 — Medya, Bildirimler ve DM

Bu sürümde gönderiler için medya yükleme, bildirim merkezi ve birebir mesajlaşmanın ilk sürümü eklendi.

### Yeni API Modülleri

- `POST /upload/media`
- `GET /notifications`
- `POST /notifications/read-all`
- `GET /messages/conversations`
- `POST /messages/conversations`
- `GET /messages/conversations/:id/messages`
- `POST /messages/conversations/:id/messages`

### Çalıştırma

```bash
npm install
npm run build
docker compose up -d
npm run dev
```


## Orbit v0.9.2 — Keşfet, Arama, Hashtag ve Mention

- Gerçek arama API
- Trend hashtagler
- Hashtag detay sayfası
- Mention bildirimleri
- Tıklanabilir #etiket ve @mention metinleri


## v0.9.2 — Güvenlik Katmanı

- Session tabanlı refresh token rotasyonu
- Aktif oturum yönetimi
- Şifre değiştirme ve şifre sıfırlama altyapısı
- Audit log kayıtları
- Rate limiting ve güvenlik middlewareleri
- 2FA hazırlık endpointi


## v0.9.2 — Admin Paneli

Bu sürüm Orbit'e ilk yönetim panelini ekler:

- Admin rolü / `ADMIN_EMAILS` ile admin erişimi
- Dashboard metrikleri
- Rapor kuyruğu ve durum güncelleme
- Kullanıcı arama ve listeleme
- Kullanıcı askıya alma / aktifleştirme
- Admin audit kaydı

Not: İlk admin kullanıcı için `.env` içinde `ADMIN_EMAILS=admin@example.com` tanımlanabilir veya kullanıcı rolü veritabanında `ADMIN` yapılabilir.


## v0.9.2 — Kullanıcı Deneyimi

Bu sürüm, günlük kullanım akışını güçlendiren UX özelliklerini ekler:

- Gönderi düzenleme ve silme
- Yer imlerine kaydetme / kaydedilenler sayfası
- Gönderi bağlantısı paylaşma veya kopyalama
- Gönderi görüntülenme sayısı altyapısı
- Bookmark ve PostView Prisma modelleri
- Feed API için update/delete/bookmark/bookmarks endpointleri
- Web arayüzünde kaydedilenler navigasyonu ve düzenleme modalı

### Doğrulama

```bash
npm install --ignore-scripts
npm run build
```

Build başarıyla geçmiştir. Prisma validate, bu ortamda binary indirme/ağ erişimi gerektirebildiği için ayrıca lokal geliştirme ortamında çalıştırılmalıdır.


## v0.9.2 — Kuyruk Sistemi

- BullMQ + Redis queue altyapısı eklendi.
- Bildirim oluşturma, e-posta ve medya işleme hook’ları arka plan job’larına taşındı.
- Adminler için `/jobs/health` endpoint’i eklendi.
- Ayrıntılar: `docs/SPRINT-9.2.md`.
