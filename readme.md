# TCDD Bilet Kontrol Paneli

TCDD (Türkiye Cumhuriyeti Devlet Demiryolları) tren bileti kontrol ve bildirim sistemi. Belirlenen güzergahlarda müsait bilet olduğunda SMS ile bildirim gönderir.

## Ozellikler

- TCDD API ile tren seferi sorgulama
- Belirlenen saat aralıklarında otomatik kontrol
- Twilio ile SMS bildirimi
- Web tabanli kontrol paneli
- API endpointleri ile dis erisim

## Kurulum

```bash
# Bagimliliklari yukle
npm install

# .env dosyasi olustur ve yapilandir
cp .env.example .env
```

## Yapilandirma

`.env` dosyasini asagidaki sekilde doldurun:

```env
# TCDD API Ayarlari
AUTH_TOKEN=your_tcdd_auth_token_here
BASE_URL=https://web-api-prod-ytp.tcddtasimacilik.gov.tr
USER_ID=1

# Varsayilan Arama Parametreleri
DEPARTURE_STATION_NAME=ESKİŞEHİR
ARRIVAL_STATION_NAME=ANKARA GAR
DESIRED_DEPARTURE_DATE_STR=03-02-2026 00:00:00
DESIRED_DEPARTURE_START_TIME=03-02-2026 10:10
DESIRED_DEPARTURE_END_TIME=03-02-2026 13:31
SLEEP_TIME=150

# SMS Bildirimi (Twilio)
TWILIO_ACCOUNT_SID=your_twilio_account_sid
TWILIO_AUTH_TOKEN=your_twilio_auth_token
TWILIO_NUMBER=+1234567890
NOTIFICATED_NUMBER=+905551234567
```

## Calistirma

```bash
# Yerel sunucuyu baslat
npm start

#veya
node server.js
```

Sunucu `http://localhost:3000` adresinde calisir.

## Web Arayuzu

Tarayicinizde `http://localhost:3000` adresine giderek:
- İstasyonlari goruntuleyebilir
- Bilet aramasi yapabilir
- Otomatik kontrolu baslatabilir/durdurabilir
- Loglari takip edebilirsiniz

## API Endpointleri

| Metod | Endpoint | Aciklama |
|-------|----------|----------|
| GET | `/api/stations` | Tum istasyonlari getir |
| GET | `/api/status` | Durum ve loglari getir |
| POST | `/api/search` | Bilet sorgula |
| POST | `/api/start` | Otomatik kontrolu baslat |
| POST | `/api/stop` | Otomatik kontrolu durdur |

### API Kullanim Ornegi

```bash
# Bilet sorgula
curl -X POST http://localhost:3000/api/search \
  -H "Content-Type: application/json" \
  -d '{
    "departureStationName": "ESKİŞEHİR",
    "arrivalStationName": "ANKARA GAR",
    "desiredDepartureDate": "03-02-2026 00:00:00",
    "desiredDepartureStartTime": "03-02-2026 10:10",
    "desiredDepartureEndTime": "03-02-2026 13:31"
  }'
```

## Proje Yapisi

```
tcdd-bilet-kontrol-2026/
├── server.js           # Express sunucu
├── config.js          # Yapilandirma
├── src/
│   ├── api.js         # TCDD API cagrilari
│   ├── functions.js   # Ana mantik
│   ├── sms.js         # Twilio SMS
│   └── util.js        # Yardimci fonksiyonlar
├── api/
│   ├── search.js      # Arama endpoint
│   └── stations.js    # İstasyon endpoint
├── public/
│   └── index.html     # Web arayuzu
└── package.json
```

## Lisans

[LinkedIn](https://www.linkedin.com/in/denizfirat1/)
