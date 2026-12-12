// «Гитара с нуля»: новый порядок и уроки (слово автора 25.11.2026): сначала устройство и посадка, потом схема аккорда, ритм, минор, бой, гармония, песни,
// гаммы (мажор, минор, хроматика), слух, ступени, септаккорды. Переопределяет и дополняет pg.js (одинаковые id — берутся отсюда).
const tip = (t) => '<aside class="btip"><b>Sinab koʻring</b>' + t + '</aside>';
const key = (t) => '<aside class="bkey"><b>Esda tuting</b>' + t + '</aside>';
const ul = (...xs) => '<ul>' + xs.map((x) => '<li>' + x + '</li>').join('') + '</ul>';

export const S = {
  "ls.g2": "Gitara tuzilishi",
  "lx.g2.g": ul("Sxemadagi torlarga tegish: 6-si past, 1-si baland; raqam va tovushni aytish.", "Modelni aylantirib, qismlarga ajratish; har bir qismga tegib, nima qilishini oʻqish."),
  "lx.g2.t": "Oʻz gitarangizda 1- va 6-torni, porogni, 1-ladni va kolkalarni koʻrsatish.",
  "lx.g2.easy": "Ikki ibora: «torlar ingichkadan» va «ladlar boshchadan».",
  "lx.g2.fix": "Torlar adashtiryaptimi? Sxemada 6-tor tepada va eng yoʻgʻon; gitarada tegib koʻring, sezilarli farq qiladi.",
  "ls.g1": "Oʻtirish",
  "lx.g1.g": ul("Oʻtirib, chap oyoq ostiga tagoyoq qoʻyish, gitarani chap songa yotqizish.", "Tekshirish: yelkalar pastda, boʻyin erkin, bilaklar bukilmagan, nafas tekis."),
  "lx.g1.t": "Gitara bilan ikki daqiqa oʻtirib, gritni qoʻl bilan bir marta ham toʻgʻrilamaslik.",
  "lx.g1.easy": "Gitarasiz boshlash: oʻtirish, oyoqni qoʻyish va keyin asbobni olish.",
  "lx.g1.fix": "Boʻyin qotyaptimi — gitara juda past, tagoyoqni koʻtaring. Bilak ogʻriyaptimi — grit juda tekis, uni baland koʻtaring.",
  "ls.g32": "Puls va oʻlchov",
  "lx.g32.g": ul("Metronom 60: har zarbaga qarsak chalib, ovoz chiqarib toʻrtgacha sanash.", "Faqat «bir» da qarsak chalib, bir necha oʻlchov adashmaslik."),
  "lx.g32.t": "Metronom bilan bir daqiqa tekis «bir-ikki-uch-toʻrt» sanoqni saqlash.",
  "lx.g32.easy": "Daqiqasiga 50 zarbadan boshlash — sekin pulsni eshitish osonroq.",
  "lx.g32.fix": "Oldinga oʻtib yoki orqada qolyapsizmi? Qoʻlga emas, chiqillashga quloq solib, unga «tushish» kerak.",
  "ls.g5": "Akkord sxemasi va dastlabki uchta akkord",
  "lx.g5.g": ul("C: 1-2-3 barmoqlar zinapoyasimon, beshta ingichka torni chalish (6-torga tegmaslik).", "D: uch barmoq yonma-yon, toʻrtta ingichka tor. E: 1-2-3 barmoqlar, oltita torni chalish."),
  "lx.g5.t": "C, D va E ni navbat bilan qoʻyib, qaysi torlar jim ekanini ovoz chiqarib aytish.",
  "lx.g5.easy": "Bitta akkorddan boshlash: C — toza jaranglagandan keyingina D ga oʻtish.",
  "lx.g5.fix": "Tor oʻchiq — barmoq qoʻshni torga tegyapti: uchi bilan va tikroq bosing. Vizillayapti — barmoqni lad chizigʻiga yaqinroq qoʻying.",
  "ls.g7": "G va A akkordlari",
  "lx.g7.g": ul("G: 2-barmoq 6-torning 3-ladida, 1-barmoq 5-torning 2-ladida, 3-barmoq 1-torning 3-ladida; oltita torni chalish.", "A: 1-2-3 barmoqlar 4, 3 va 2-torlarning ikkinchi ladida qatorda; 6-torni chalmaslik."),
  "lx.g7.t": "C → G ni toʻxtamay toʻrt marta almashtirish.",
  "lx.g7.easy": "Almashtirish silliq boʻlguncha faqat ikki akkord bilan ishlash.",
  "lx.g7.fix": "Almashtirish qotib qolsa — undan oldin yangi sxemaga qarab, butun shaklni koʻring.",
  "ls.g23": "F akkordi: yengillashtirilgan",
  "lx.g23.g": ul("Koʻrsatkich 1- va 2-torlarning 1-ladida yonboshlab yotadi; 2-barmoq — 3-tor, 2-lad; 3-barmoq — 4-tor, 3-lad.", "Toʻrtta ingichka tor (4-dan 1-gacha) chalinadi, yoʻgʻonlariga tegilmaydi."),
  "lx.g23.t": "C → F → C ni metronom 60 da har biriga toʻrt sanoq bilan almashtirish.",
  "lx.g23.easy": "Avval faqat koʻrsatkichni ikki ingichka torga qoʻyib, toza jaranglashini tinglash.",
  "lx.g23.fix": "Tovush oʻchiq — koʻrsatkichni lad chizigʻiga yaqinlashtirib, barmoqni qirrasiga biroz buring.",
  "ls.g33": "Barcha major akkordlar bitta ekranda",
  "lx.g33.g": ul("C D E G A F ni ketma-ket, har biriga toʻrt sanoq, metronom 60 da chalish.", "Eng qiyin almashtirishni tanlab, oʻn marta takrorlash."),
  "lx.g33.t": "Butun doirani toʻxtamay ikki marta chalish.",
  "lx.g33.easy": "Uchtadan chalish: avval C D E, keyin G A F.",
  "lx.g33.fix": "Almashtirishda adashsangiz — metronomni 50 ga sekinlashtirib, barmoqni oldindan tayyorlang.",
  "ls.g13": "Pastga zarba va choʻzilishlar",
  "lx.g13.g": ul("Har zarbada pastga urish, oʻlchovda toʻrtta, metronom 60–70.", "Shu akkord: butun (bir), yarimlar (bir-uch), choraklar (bir-ikki-uch-toʻrt)."),
  "lx.g13.t": "Butun, yarim va choraklarni toʻrt oʻlchovdan toʻxtamay chalish.",
  "lx.g13.easy": "Butunlardan boshlash: oʻlchovda bitta zarba va ichda sanash.",
  "lx.g13.fix": "Zarba chiqillashga tushmasa — sekinroq chalib, bilakka qarash: qoʻl erkin «tushadi».",
  "ls.g9": "Birinchi qoʻshiq",
  "lx.g9.g": ul("Har akkordga toʻrtta pastga zarba, metronom 60.", "Doirani toʻxtamay uch marta chalish."),
  "lx.g9.t": "Oʻzingizni yozib, almashtirish kechikkan joyni topish.",
  "lx.g9.easy": "Akkordga ikki zarbadan chalib, asta tezlashtirish.",
  "lx.g9.fix": "Almashtirishda kechiksangiz — yangi akkord barmoqlarini birin-ketin qoʻying, porogga yaqinidan boshlab.",
  "ls.g10": "Minor: Am, Em va Dm",
  "lx.g10.g": ul("Am: 1-barmoq 2-torning 1-ladida, 2- va 3-barmoq 4- va 3-torlarning 2-ladida; 6-torni chalmaslik.", "Em: 2- va 3-barmoq 5- va 4-torlarning 2-ladida; oltita tor. Dm: 1-2-3 barmoq, toʻrtta ingichka tor."),
  "lx.g10.t": "Quloq bilan ketma-ket besh juftlikda «major yoki minor» ni topish.",
  "lx.g10.easy": "Avval Em ni oʻrganish — eng oson, keyin Am, soʻng Dm.",
  "lx.g10.fix": "Minor major kabi jaranglasa — ortiqcha tor yoʻqligini tekshiring: Am va Dm da 6-tor chalinmaydi.",
  "ls.g24": "Toʻliq barre: F va Bm",
  "lx.g24.g": ul("F: 1-ladda barre; 2-barmoq — 3-tor, 2-lad; 3- va 4-barmoq — 5- va 4-tor, 3-lad.", "Bm: 2-ladda barre; qolgan barmoqlar sxemada; beshta tor chalinadi."),
  "lx.g24.t": "Barreni qoʻyib, urinishlar orasida dam olib, uch daqiqa ushlash.",
  "lx.g24.easy": "Faqat barreni, qolgan barmoqlarsiz, urinishiga 10 soniyadan mashq qilish.",
  "lx.g24.fix": "Qoʻl charchasa — urinishlar orasida dam oling, kuchliroq bosmang; barre haftalab oʻsadi.",
  "ls.g34": "Yana minor: F#m, Fm va Bb",
  "lx.g34.g": ul("Fm: 1-ladda barre, qolgan barmoqlar sxemada; F#m — shu 2-ladda.", "Bb: 1-ladda barre, 2-, 3- va 4-barmoq 3-ladda."),
  "lx.g34.t": "F, Fm, F#m ni ketma-ket chalib, farqni eshitish.",
  "lx.g34.easy": "Bitta akkordni olib, tovush toza boʻlguncha ushlash.",
  "lx.g34.fix": "Surishda barre sirpansa — avval koʻrsatkichni qoʻyib, keyin qolgan barmoqlarni.",
  "ls.g35": "Barcha akkordlar xaritasi",
  "lx.g35.g": ul("Barcha majorlarni, keyin barcha minorlarni toʻrt sanoqdan chalish.", "Major va minorni almashtirish: C – Am – D – Bm – E – F#m."),
  "lx.g35.t": "Butun doirani toʻxtamay chalish, unutilgan akkordni xaritadan topib.",
  "lx.g35.easy": "Toʻrtta akkorddan olib, birin-ketin qoʻshish.",
  "lx.g35.fix": "Shaklni unutdingizmi — xaritani ochib, sxemani oʻqing va barmoqlarni sekin qoʻying.",
  "ls.g36": "Sakkizdan bir: zarbani ikkiga boʻlish",
  "lx.g36.g": ul("Metronom 60: sakkizdan birlarni «bir-va-ikki-va-uch-va-toʻrt-va» deb sanab qarsak chalish.", "Faqat «va» ga qarsak chalib, adashmaslik."),
  "lx.g36.t": "Bitta akkordni sakkizdan birlarda (pastga-yuqoriga) toʻrt oʻlchov ketma-ket chalish.",
  "lx.g36.easy": "Qoʻl jim turganda ovoz chiqarib sanash, keyin qarsakni qoʻshish.",
  "lx.g36.fix": "«Va» siljisa — sekin sanash: metronom 50, har «va» chiqillashlar oʻrtasida.",
  "ls.g14": "«Sakkizlik» jangi",
  "lx.g14.g": ul("Metronom 70: ↓ ↓↑ ↑↓↑ naqshi bitta akkordda, toʻrt oʻlchov.", "Akkordni har oʻlchovda almashtirish: Am – C – G – Em."),
  "lx.g14.t": "«Sakkizlik»ni sakkiz oʻlchov toʻxtamay va sanoqdan adashmay chalish.",
  "lx.g14.easy": "Avval havoda urib, ovoz chiqarib sanash, keyin torlarda.",
  "lx.g14.fix": "Naqsh buzilsa — 50 ga sekinlashtirib «bir-va-ikki-va» sanogʻini qaytaring; qoʻl toʻxtamasligi kerak.",
  "ls.g15": "Barcha akkordlar bilan jang",
  "lx.g15.g": ul("Am – Em – Am – Dm, akkordga bir oʻlchov, «sakkizlik» bilan.", "C – G – Am – F, keyin D – A – Bm – G."),
  "lx.g15.t": "Ikki toʻrt akkordli ketma-ketlikni qoʻlni toʻxtatmay chalish.",
  "lx.g15.easy": "Avval oʻtkazmasdan sakkizdan birlarni pastga-yuqoriga, keyin oʻtkazmalarni qoʻshish.",
  "lx.g15.fix": "Almashtirishda jang buzilsa — metronomni sekinlashtirib, almashtirishga bitta «va» ajrating.",
  "ls.g19": "Birinchi garmoniya: C – Am – F – G",
  "lx.g19.g": ul("Metronom 60: C – Am – F – G, akkordga bir oʻlchov, choraklar pastga.", "Shuning oʻzi «sakkizlik» bilan; G da toʻxtab, keyin C ga qaytish."),
  "lx.g19.t": "Ketma-ketlikni toʻxtamay toʻrt doira chalish.",
  "lx.g19.easy": "Ikkitadan chalish: C – Am, keyin F – G.",
  "lx.g19.fix": "F ga oʻtish qolganlaridan qiyinroq — 8-darsdagi yengil F ga qayting yoki barreni alohida mashq qiling.",
  "ls.g20": "Shu garmoniya boshqa tonallikda",
  "lx.g20.g": ul("G – Em – C – D, akkordga bir oʻlchov, «sakkizlik» bilan, metronom 70.", "Ikki tonallikni almashtirish: C – Am – F – G va G – Em – C – D."),
  "lx.g20.t": "Ikkala ketma-ketlikni qoʻlni toʻxtatmay ketma-ket chalish.",
  "lx.g20.easy": "Choraklardan boshlab, keyin «sakkizlik»ka oʻtish.",
  "lx.g20.fix": "Akkordlar adashsa — raqamlar boʻyicha oʻqing: «birinchi, oltinchi, toʻrtinchi, beshinchi».",
  "ls.g37": "Qoʻshiq: «Oh! Susanna»",
  "lx.g37.g": ul("Metronom 80: C – C – G – G – C – C – G – C, akkordga bir oʻlchov, «sakkizlik».", "Doirani uch marta takrorlab, oʻzini yozib olish."),
  "lx.g37.t": "Qoʻshiqni toʻliq toʻxtamay chalib, yozuvni tinglash.",
  "lx.g37.easy": "Avval choraklarda, keyin «sakkizlik»da chalish.",
  "lx.g37.fix": "C → G almashtirishi adashtirsa — uni metronom 60 da alohida mashq qiling.",
  "ls.g38": "Qoʻshiq: «Skarbor yarmarkasi»",
  "lx.g38.g": ul("Metronom 70: Am – G – Am – C – D – Am, har biriga bir oʻlchov, yumshoq jang.", "Doirani ikki marta: balandroq va pastroq; yozuvni tinglash."),
  "lx.g38.t": "Qoʻshiqni yumshoq, toʻxtamay chalib, yozib olish.",
  "lx.g38.easy": "Choraklarda pastga, keyin «sakkizlik».",
  "lx.g38.fix": "Tovush juda oʻtkir — tirnoq va barmoq uchi bilan urib, tebranishni kichraytiring.",
  "ls.g39": "Qoʻshiq: «Chiqayotgan quyosh uyi»",
  "lx.g39.g": ul("Metronom 60: Am – C – D – F – Am – C – E – E, har biriga bir oʻlchov.", "Doirani uch marta chalib, eng notekis almashtirishlarni belgilash."),
  "lx.g39.t": "Qoʻshiqni F da toʻxtamasdan toʻliq chalish.",
  "lx.g39.easy": "Barre mustahkamlanguncha yengil F ni ishlatish (8-dars).",
  "lx.g39.fix": "D → F almashtirishi kechiksa — koʻrsatkichni oldindan 1-ladga qoʻying.",
  "ls.g28": "Do major gammasi",
  "lx.g28.g": ul("Metronom 60: do majorni sxema boʻyicha yuqoriga-pastga, sanoqqa bir nota.", "Pogʻonalarni ovoz chiqarib aytish; yarim tonlarni belgilash (3→4 va 7→8)."),
  "lx.g28.t": "Sxemaga qaramay gammani toʻrt marta xatosiz chalish.",
  "lx.g28.easy": "Sanoqqa ikki notadan, keyin bittadan chalish.",
  "lx.g28.fix": "Barmoqlar adashsa — ladlar boʻyicha: har torda 0, 2, 3; keyingi torga oʻtishdan oldin barmoqni tayyorlang.",
  "ls.g40": "Sol major gammasi va qoʻshiq",
  "lx.g40.g": ul("Metronom 60: sol majorni sxema boʻyicha yuqoriga-pastga.", "Pogʻonalar boʻyicha kuy 1 1 5 5 6 6 5, avval do majorda, soʻng sol majorda."),
  "lx.g40.t": "Kuyni ikki tonallikda yoddan chalish.",
  "lx.g40.easy": "Avval kuyni bitta torda chalish.",
  "lx.g40.fix": "Fa-diyez jaranglamasa — barmoq 1-torning 2-ladida turganini tekshiring, 1-ladda emas.",
  "ls.g41": "Major va minor yonma-yon",
  "lx.g41.g": ul("Do major gammasini, keyin lya minorni chalish; tovushda nimasi bilan farq qilishini aytish.", "Quloq bilan uch juftlikda «major yoki minor» ni topish (pastdagi test)."),
  "lx.g41.t": "Soʻz bilan tushuntirish: do major do minordan nimasi bilan farq qiladi.",
  "lx.g41.easy": "Faqat dastlabki uch notani tinglash — major yoki minor.",
  "lx.g41.fix": "Farq eshitilmasa — C va Cm akkordlarini ketma-ket chalib, «yorqin — yumshoq» ni solishtiring.",
  "ls.g42": "Gammalardagi qoʻshiqlar",
  "lx.g42.g": ul("«Shodlik qoʻshigʻi»: 3 3 4 5 5 4 3 2 1 1 2 3 3 2 2 do majorda, metronom 70.", "Minor kuy: 1 3 5 5 4 3 2 1 lya minor gammasida."),
  "lx.g42.t": "«Shodlik qoʻshigʻi»ni qaramay chalish.",
  "lx.g42.easy": "Ikki-uch notadan chalib, keyin iboralarni birlashtirish.",
  "lx.g42.fix": "Pogʻonalar unutilsa — sxemaga raqamlarni yozib, shular boʻyicha chaling.",
  "ls.g43": "Akkordlar nimadan iborat",
  "lx.g43.g": ul("C va Cm ni tinglash: oʻrta tovushdagi farqni topish.", "Gitarada A va Am ni chalish: qaysi barmoq yarim tonga «tushganini» koʻrsatish."),
  "lx.g43.t": "C va Am ning uchta tovushini aytib, minor nimasi bilan farq qilishini tushuntirish.",
  "lx.g43.easy": "Qoidani eslab qolish: majorning oʻrtasi yarim ton baland.",
  "lx.g43.fix": "Farq eshitilmasa — faqat oʻrta tovushni (mi va mi-bemol) tinglang.",
  "ls.g44": "Sus2 va sus4 akkordlari",
  "lx.g44.g": ul("D – Dsus4 – D va A – Asus4 – A, akkordga bir oʻlchov.", "Dsus2 va Asus2: chalib, sus4 bilan solishtirish."),
  "lx.g44.t": "«Oh! Susanna» ni har ibora oxirida sus4 bilan chalish.",
  "lx.g44.easy": "A – Asus4 – A dan boshlash: faqat bitta barmoq oʻzgaradi.",
  "lx.g44.fix": "«Osilganlik» eshitilmasa — majorni, keyin susni chalib, quloq bilan solishtiring.",
  "ls.g45": "Oʻn oltidan birlar",
  "lx.g45.g": ul("Metronom 50: oʻn oltidan birlarni «bir-e-va-a» deb sanab qarsak chalish.", "Bitta akkordni oʻn oltidan birlarda chalish (zarbaga pastga-yuqoriga-pastga-yuqoriga)."),
  "lx.g45.t": "Toʻrt oʻlchovni oʻn oltidan birlarda toʻxtamay chalish.",
  "lx.g45.easy": "Sakkizdan birlardan boshlab, oraliq zarbalarni asta qoʻshish.",
  "lx.g45.fix": "Qoʻl zoʻriqsa — bilakni boʻshashtiring: qoʻl yelkadan emas, bilakdan tebranadi.",
  "ls.g46": "Barre: Bb va B",
  "lx.g46.g": ul("Bb: 1-ladda barre, 2-, 3- va 4-barmoq 4-, 3- va 2-torning 3-ladida.", "Shaklni bir lad yuqoriga surib, B ni chalish."),
  "lx.g46.t": "Zanjirni chalish: Bb – B – C – Bb.",
  "lx.g46.easy": "Avval faqat barre va shaklni almashtirmay mashq qilish.",
  "lx.g46.fix": "Tovush oʻchiq — barreni ladga yaqinlashtirib, ishonchli bosing, lekin butun qoʻl kuchi bilan emas.",
  "ls.g47": "Gammalar: re minor va do minor",
  "lx.g47.g": ul("Metronom 60: re minorni sxema boʻyicha yuqoriga-pastga.", "Do minorni yuqoriga-pastga; lya minor bilan solishtirish."),
  "lx.g47.t": "1 3 5 5 4 3 2 1 kuyini re minor va do minorda chalish.",
  "lx.g47.easy": "Sanoqqa ikki notadan, keyin bittadan chalish.",
  "lx.g47.fix": "Lad barmoqlari adashsa — har gammaning ladlarini yozib, ovoz chiqarib oʻqing.",
  "ls.g48": "Garmonik minor",
  "lx.g48.g": ul("Metronom 60: lya minor garmonik yuqoriga-pastga sxema boʻyicha.", "E – Am ketma-ketligi: akkordlarni, keyin gammani chalish."),
  "lx.g48.t": "Lya minorning ikkala shaklini chalib, nimasi bilan farq qilishini aytish.",
  "lx.g48.easy": "Avval gammaning oxirgi toʻrt notasini chalish.",
  "lx.g48.fix": "Sol – sol-diyez – lya intervali quloqqa «chiqib turadi» — uni sekin va bir necha marta chaling.",
  "ls.g49": "Gammalar uygʻunligi",
  "lx.g49.g": ul("Metronom 60: do major yuqoriga, lya minor pastga, xromatika yuqoriga.", "Sxemaga qaramay qaysi gamma jaranglayotganini ovoz chiqarib aytish."),
  "lx.g49.t": "Sxemaga qaramay uchta gammani ketma-ket chalish.",
  "lx.g49.easy": "Ikkita gammadan chalib, keyin uchinchisini qoʻshish.",
  "lx.g49.fix": "Tartib yoʻqolsa — qogʻozga yozing: do major, lya minor, xromatika — va roʻyxat boʻylab yuring.",
  "gp.nm.aria": "Gitara torlari: raqamlar va tovushlar; tegish — tovush",
  "gp.nm.str": "{n}-tor: {name}",
  "gp.nm.fret": "Ladlar porogdan sanaladi: 1-lad boshchaga eng yaqini.",
  "gp.nm.fing": "Chap qoʻl barmoqlari: 1 — koʻrsatkich, 2 — oʻrta, 3 — nomsiz, 4 — jimjiloq.",
  "gp.nm.hint": "Torga tegib, tovushini eshiting.",
  "gp.bar.aria": "Teng qismlarga boʻlingan oʻlchov",
  "gp.bar.1": "Butun",
  "gp.bar.2": "Yarimlar",
  "gp.bar.4": "Choraklar",
  "gp.bar.8": "Sakkizdan birlar",
  "gp.bar.16": "Oʻn oltidan birlar",
  "gp.bar.1.d": "Butun oʻlchovga bitta tovush: toʻrt zarba.",
  "gp.bar.2.d": "Oʻlchovda ikki tovush: har biri ikki zarba.",
  "gp.bar.4.d": "Oʻlchovda toʻrt tovush: zarbaga bittadan.",
  "gp.bar.8.d": "Oʻlchovda sakkiz tovush: «bir-va, ikki-va, uch-va, toʻrt-va».",
  "gp.bar.16.d": "Oʻlchovda oʻn olti tovush: «bir-e-va-a, ikki-e-va-a…».",
  "gp.strum.metro": "Metronom",
  "gp.all.maj": "Major",
  "gp.all.min": "Minor",
  "gp.all.all": "Hammasi",
  "gp.all.hint": "Akkordni eshitish uchun sxemaga teging.",
  "gp.all.seq": "Ketma-ket chalish",
  "gp.fm.maj": "Major",
  "gp.fm.min": "Minor",
  "gp.fm.chrom": "Xromatika",
  "gp.fm.par": "Parallel",
  "gp.fm.t": "t",
  "gp.fm.s": "y",
  "gp.fm.hint.maj": "t — ton (ikki lad), y — yarim ton (bir lad). Major: t t y t t t y.",
  "gp.fm.hint.min": "«Lya» dan minor — oʻsha oq notalar, lekin formula t y t t y t t.",
  "gp.fm.hint.chrom": "Xromatik gamma — ketma-ket oʻn ikki tovush, faqat yarim tonlar.",
  "gp.fm.hint.par": "Bir xil notalar, boshqa markaz: do major va lya minor.",
  "gp.tr.4": "katta tersiya (4 y.t.)",
  "gp.tr.3": "kichik tersiya (3 y.t.)",
  "gp.tr.maj": "Major uchtovush",
  "gp.tr.maj.d": "Pastda katta tersiya, tepada kichik: yorqin jaranglaydi.",
  "gp.tr.min": "Minor uchtovush",
  "gp.tr.min.d": "Pastda kichik tersiya, tepada katta: yumshoq va gʻamgin jaranglaydi.",
  "gp.sc.dmin": "Re minor",
  "gp.sc.cmin": "Do minor",
  "gp.sc.aharm": "Lya garmonik",
  "gp.prog.cavg": "C Am F G",
  "gp.prog.gevd": "G Em C D",
  "gp.prog.amfc": "Am F C G",
  "gm.hint": "Barmoq bilan tortib istalgancha aylantirish; ikki barmoq bilan masshtab, siljitish va burish; ikki marta tegib ajratish yoki yigʻish.",
  "gp.g.body.a.n": "Korpus («baraban»)",
  "gp.g.body.a.d": "Ichi boʻsh yogʻoch qism. Yuqori deka ichidagi havo bilan birga tor tovushini kuchaytiradi, teshik esa uni tashqariga chiqaradi.",
  "gp.g.body.e.n": "Korpus («baraban»)",
  "gp.g.body.e.d": "Qolgan hamma narsa oʻrnatilgan yogʻoch plita: datchiklar, ovoz va tembr tugmalari, himoya plastinka. Tovushni datchiklar ushlaydi.",
  "gp.g.neck.n": "Grit",
  "gp.g.neck.d": "Barmoqlar torlarni bosadigan uzun qism. Tepasida boshcha, qoplama va ladlar bor; korpusga yaqinlashgan sari tovush balandlashadi.",
  "gp.g.pegs.n": "Kolkalar",
  "gp.g.pegs.d": "Torlarni burab tortadi: tovush balandligi tarangligiga bogʻliq. Sozlash — kolkalarni burash.",
  "gp.g.strings.n": "Torlar",
  "gp.g.strings.d": "Oltita tor: 1-tor eng ingichka va baland, 6-tor eng yoʻgʻon va past. Ular mi, si, sol, re, lya, mi (1-dan 6-gacha) jaranglaydi.",
  "gp.g.bridge.a.n": "Koʻprik (tagtayanch)",
  "gp.g.bridge.a.d": "Yuqori dekadagi planka, torlarning uchlari unga mahkamlanadi. Egar orqali tebranishni dekaga uzatadi.",
  "gp.g.bridge.e.n": "Koʻprik",
  "gp.g.bridge.e.d": "Torlar mahkamlanadigan egarli metall blok; vintlar bilan har bir torning uzunligi va balandligi sozlanadi.",
};
export const TERMS = {};
export const CH = [
  { id: "g2", t: "Gitara tuzilishi", s: "Chalishdan oldin tanishib olish", src: '', h: `
<p>Birinchi akkorddan oldin gitaraga diqqat bilan qarash kerak: har bir qismning oʻz vazifasi bor, bu soʻzlar har darsda uchraydi. Modelni barmoq bilan aylantirib, qismlarga ajratish mumkin.</p>
{{lab:gmodel}}
<p><b>Torlar</b> ingichkadan yoʻgʻonga qarab raqamlanadi: 1-tor eng ingichka va baland, 6-tor eng yoʻgʻon va past. Ularning tovushlari: mi, si, sol, re, lya, mi (1-dan 6-gacha).</p>
{{lab:gnames}}
<p><b>Ladlar</b> — gritdagi metall chiziqlar, porogdan, yaʼni boshchadan sanaladi: boshchaga eng yaqini 1-lad. Chap qoʻl <b>barmoqlari</b>: 1 — koʻrsatkich, 2 — oʻrta, 3 — nomsiz, 4 — jimjiloq; bosh barmoq gritning orqasida tayanch boʻladi.</p>
${key(`Torlar ingichkadan (1) yoʻgʻonga (6); ladlar porogdan (1, 2, 3…); chap qoʻl barmoqlari 1, 2, 3, 4. Kursning qolgan qismi shu raqamlarga tayanadi.`)}
${tip(`Sxemadagi har bir torga tegib, tovushini eshitish va raqami bilan nomini ovoz chiqarib aytish. Soʻng modelda porog, 1-lad va kolkalarni topish.`)}
` },
  { id: "g1", t: "Oʻtirish", s: "Qulay, siqilishsiz", src: '', h: `
<p>Oʻtirishning asosiy qoidasi — <b>qulaylik</b>. Hech yerda siqilish boʻlmasligi kerak: yelka, boʻyin, bilak, oyoqlarda. Biror joy charchasa yoki ogʻrisa, bu oʻtirishni toʻgʻrilash belgisi, chidash emas.</p>
{{lab:gpos}}
<p>Akustik va klassik gitarada qoʻltiqsiz barqaror stulda, orqa tik, lekin zoʻriqmagan holda oʻtiriladi. Chap oyoq <b>tagoyoq</b>ga (past oʻrindiq yoki kitoblar toʻplami) qoʻyiladi: gitara chap sonda yotadi, grit biroz yuqoriga qaraydi. Elektrogitara odatda <b>tasma</b> bilan, tik turib yoki oʻtirib chalinadi.</p>
<p>Oʻng bilak korpusning yuqori chetida yotadi, kaft teshik ustida. Chap qoʻl gritni erkin ushlaydi: bosh barmoq orqada, yelka pastda, tirsak tanaga qisilmagan.</p>
${key(`Gitarani korpus, son va bilak ushlab turadi, qoʻl emas. Barmoq yoki yelka erta charchasa, oʻtirish notoʻgʻri.`)}
${tip(`Oʻtirib, oyoqni tagoyoqqa qoʻyib, gitarani yotqizish. Yelkalarni qimirlatish, qoʻllarni silkitish, chuqur nafas olish — hech yerda siqilish yoʻqligiga ishonch hosil qilish.`)}
` },
  { id: "g32", t: "Puls va oʻlchov", s: "Bir-ikki-uch-toʻrt", src: '', h: `
<p>Musiqa <b>puls</b>da yashaydi — qadamlar kabi tekis zarbalar. Pulsga tushish toʻgʻri nota chalishdan muhimroq. Metronomni yoqib, u bilan birga qarsak chalish kifoya.</p>
{{lab:gbar}}
<p>Zarbalar toʻrttadan guruhlanadi: <b>bir</b>-ikki-uch-toʻrt. Bunday guruh — <b>oʻlchov</b>. Birinchi zarba qolganlaridan kuchliroq: u «tayanch». Ovoz chiqarib sanash: «bir, ikki, uch, toʻrt» — chalganda ham, eshitganda ham.</p>
${key(`Puls qadamlar kabi tekis. Oʻlchov — toʻrt zarbali guruh, birinchisi eng kuchli.`)}
${tip(`Metronomni 60 ga qoʻyib, har bir chiqillashga qarsak chalish va «bir, ikki, uch, toʻrt» deb sanash. Keyin faqat «bir» da qarsak chalish.`)}
` },
  { id: "g5", t: "Akkord sxemasi va dastlabki uchta akkord", s: "C, D va E", src: '', h: `
<p>Akkordlar <b>sxema</b> bilan yoziladi: bu tik burilgan grit. Yoʻgʻon 6-tor chapda, ingichka 1-tor oʻngda, yuqoridagi yoʻgʻon chiziq — porog.</p>
{{lab:gbox}}
<ul><li><b>Raqamli nuqta</b> — barmoqni qayerga qoʻyish; raqam — qaysi barmoq.</li><li><b>Tor ustidagi ○</b> — ochiq torni chalish.</li><li><b>Tor ustidagi ×</b> — bu torni chalmaslik: <b>hamma tor kerak emas</b>.</li></ul>
<p>Dastlabki uchta akkord: <b>C</b> («do major»), <b>D</b> («re major») va <b>E</b> («mi major»). C va D da barmoqlar yonma-yon, E da «zinapoya». Uchalasi ham yorqin va ochiq jaranglaydi — <b>major</b> shunday eshitiladi.</p>
${key(`Sxema yuqoridan pastga oʻqiladi: avval qaysi torlar chalinadi (○ va nuqtalar), keyin qaysi barmoq qayerga. «×» li torlar jim turadi.`)}
${tip(`Akkordni tanlab, «Tinglash» ni bosish va tovushni sxema bilan solishtirish. C ni qoʻyib, har bir torni alohida tortish — hammasi toza jaranglashi kerak.`)}
` },
  { id: "g7", t: "G va A akkordlari", s: "Yana ikkita major", src: '', h: `
<p><b>G</b> («sol major») kengroq jaranglaydi: oltita tor chalinadi, ikki barmoq yoʻgʻon torlarda, bittasi eng ingichkada. <b>A</b> («lya major») — ikkinchi ladda uch barmoq qatorda; 6-torga tegilmaydi.</p>
{{lab:gboxg}}
<p>Akkord nomi — harf: C — do, D — re, E — mi, F — fa, G — sol, A — lya, B — si. Harfni oʻqib, akkordning «egasi» tovushi maʼlum boʻladi.</p>
${key(`Harf — akkordning asosiy tovushi: C — «do», G — «sol», A — «lya». Hozircha faqat major.`)}
${tip(`C, keyin G ni chalish — metronom 60 da har biriga toʻrt sanoq; soʻng D va A.`)}
` },
  { id: "g23", t: "F akkordi: yengillashtirilgan", s: "Ikki torda mini-barre", src: '', h: `
<p><b>F</b> («fa major») akkordi toʻliq koʻrinishda qiyin: koʻrsatkich barmoq oltita torni bosadi. Avval — <b>yengil</b> variant: toʻrtta ingichka tor chalinadi, koʻrsatkich eng ingichka ikki torni 1-ladda bosadi — bu <b>mini-barre</b>.</p>
{{lab:gboxb}}
<p>Qolgan barmoqlar 3-torning 2-ladida va 4-, 5-torlarning 3-ladida turadi. 1-ladda ikki ingichka torni bitta koʻrsatkich bosadi — yotiq, barmoqning yon tomoni bilan.</p>
${key(`Barre — bitta barmoq bir necha torni birdan bosishi. Ikki-uch tordan boshlanadi, toʻliq barre keyin, minor blokda keladi.`)}
${tip(`Yengil F ni qoʻyib, har bir torni tortish va ikkala ingichka tor jaranglashiga ishonch hosil qilish; soʻng C → F ni almashtirish.`)}
` },
  { id: "g33", t: "Barcha major akkordlar bitta ekranda", s: "Xarita va almashtirishlar", src: '', h: `
<p>Oltita major akkord bitta xaritada yigʻilgan. Uni koʻz oldida ushlab, shu boʻyicha oʻrganish mumkin: akkordni topish, sxemani oʻqish, qoʻyish, tovushni tekshirish.</p>
{{lab:gallmaj}}
<p>«Ketma-ket chalish» ni bosish — akkordlar birin-ketin jaranglaydi. Nomlarni birga aytish: «C, D, E, G, A, F» — shunda qoʻl shakli tovush bilan birga yodda qoladi.</p>
${key(`Xarita — ish quroli: ochib, sxemaga qarab, qoʻyish. Almashtirishlarni xotiradan emas, shu xarita boʻyicha oʻrganish.`)}
${tip(`Oltitasini ketma-ket, har biriga toʻrt sanoq, metronom 60 da chalish. Eng qiyin almashtirishni belgilab, alohida takrorlash.`)}
` },
  { id: "g13", t: "Pastga zarba va choʻzilishlar", s: "Chorak, yarim, butun", src: '', h: `
<p>Oʻng qoʻl akkordni har bir zarbada torlar boʻylab <b>pastga</b> urib chaladi. Bu <b>choraklar</b>: oʻlchovda toʻrt zarba, tempi 60–70.</p>
{{lab:gstrum}}
<p>Tovushlar turli uzunlikda boʻladi. <b>Chorak</b> — bir zarba. <b>Yarim</b> — ikki zarba, ikki barobar uzun. <b>Butun</b> — toʻrt zarba: tovush <b>butun oʻlchov</b> choʻziladi. Oʻlchov sxemasida «Butun» va «Yarim» ni tanlab, farqni eshitish.</p>
{{lab:gbar}}
${key(`Butun nota butun oʻlchov, yarim nota yarim oʻlchov, chorak oʻlchovning choragi davom etadi. Metronom har chorakka chiqillaydi.`)}
${tip(`Metronom 70. C akkordini oʻlchovda bir marta (butun), ikki marta (yarimlar), toʻrt marta (choraklar) chalib, ovoz chiqarib sanash.`)}
` },
  { id: "g9", t: "Birinchi qoʻshiq", s: "Akkordlar va pastga zarbalar", src: '', h: `
<p>Birinchi qoʻshiqni chalish vaqti. «Avliyolar kirib kelganda» — xalq spirichuali — uchta akkordda chalinadi: C, G va D. Har akkordga toʻrtta pastga zarba, metronom 60.</p>
{{lab:gprog}}
<p>Akkordlar tartibi: C – G – C – G – D – G – C. Almashtirishdan oldin barmoqlar eski akkord hali jaranglab turganda yangisiga yoʻl oladi. Oʻsishning halol oʻlchovi — daqiqada nechta toza almashtirish: sonni bugun yozib, bir haftadan keyin tekshirish.</p>
${key(`Toza va sekin — tez va xatolidan yaxshi. Tezlik oʻzi keladi.`)}
${tip(`C–G–C–G–D–G–C doirasini metronom 60 da chalib, oʻzini yozib olish — almashtirish qayerda kechikayotganini tinglash.`)}
` },
  { id: "g10", t: "Minor: Am, Em va Dm", s: "Oʻsha lad, lekin gʻamginroq", src: '', h: `
<p><b>Minor</b> — majorning «gʻamgin» ukasi: oʻsha akkord, lekin oʻrtasi boshqa — tovush yumshoqroq va gʻamginroq. Nomida <b>m</b> harfi bor: Am «lya minor» deb oʻqiladi.</p>
{{lab:gboxm}}
<p>Uchta minor akkord: <b>Am</b> (E ga oʻxshash, ikki lad pastda), <b>Em</b> (atigi ikki barmoq) va <b>Dm</b> (D ning qarindoshi). Minorning major yonida qanday jaranglashini eshitish: A — Am, E — Em, D — Dm.</p>
${key(`Major — yorqin, minor — yumshoq va gʻamgin. Farqi — akkorddagi bitta tovush, lekin quloq buni darhol eshitadi.`)}
${tip(`Juftliklab oʻtish: A — Am, E — Em, D — Dm. Koʻzni yumib, major yoki minor jaranglashini topish.`)}
` },
  { id: "g24", t: "Toʻliq barre: F va Bm", s: "Koʻrsatkich barcha torlarda", src: '', h: `
<p><b>Toʻliq barre</b> minordan boshlanadi: koʻrsatkich barmoq qirrasi bilan grit boʻylab yotib, barcha torni birdan bosadi. <b>F</b> (1-ladda barre) va <b>Bm</b> (2-ladda barre) shunday chalinadi.</p>
{{lab:gboxf}}
{{lab:gboxbm}}
<p>Barre butun qoʻl kuchini talab qilmaydi: richag — bilakning ogʻirligi, barmoq esa lad chizigʻiga yaqin yotadi. Tovush oʻchiq boʻlsa — barmoqni surib, qirrasiga biroz buring.</p>
${key(`Barre — kuch emas, joylashuv: barmoq qirrasi bilan, ladga yaqin, tirsak biroz yonga. Dastlab tovush biroz iflos boʻladi — bu normal.`)}
${tip(`1-ladda barreni qoʻyib, har bir torni tortish; oʻchiqlarini topib, barmoqni surish. Soʻng qolgan barmoqlarni qoʻshib F ni chalish.`)}
` },
  { id: "g34", t: "Yana minor: F#m, Fm va Bb", s: "Boshqa joylarda barre", src: '', h: `
<p>Bir xil barre shakli gritda siljitilsa, yangi akkordlar beradi. <b>Fm</b> («fa minor») — 1-ladda barre, <b>F#m</b> («fa-diyez minor») — shu 2-ladda. <b>Bb</b> («si-bemol major») — 1-ladda «A» shaklidagi barre.</p>
{{lab:gall}}
<p>Bunday akkordlarni oʻrganish uchun bitta shakl yetarli: gritda bir lad yuqoriga surilsa, akkord yarim tonga koʻtariladi.</p>
${key(`Barre shakli gritda «koʻchadi»: qoʻshni ladda xuddi shu naqsh — yarim ton baland akkord.`)}
${tip(`Fm ni chalib, shaklni bir lad yuqoriga surish — F#m chiqadi; farqni eshitish.`)}
` },
  { id: "g35", t: "Barcha akkordlar xaritasi", s: "Major va minor yonma-yon", src: '', h: `
<p>Endi oltita major va oltita minor akkord maʼlum. Hammasi bitta xaritada yigʻilgan — major va minor yonma-yon, bitta ekranda.</p>
{{lab:gall}}
<p>«Ketma-ket chalish» ni bosib, tartib bilan tinglash. Keyin akkordlarni oʻzi chalib chiqish: sxemani topish, qoʻyish, tovushni tekshirish.</p>
${key(`Xaritani qoʻl ostida saqlash: kursning barcha akkordlari shu yerda. Xotiradan emas, shu boʻyicha oʻrganish.`)}
${tip(`Majorlarni, keyin minorlarni har akkordga toʻrt sanoq, metronom 60 da chalish. Soʻng almashtirish: C – Am – D – Bm.`)}
` },
  { id: "g36", t: "Sakkizdan bir: zarbani ikkiga boʻlish", s: "Bir-va, ikki-va", src: '', h: `
<p>Har zarbani ikkiga boʻlish mumkin: <b>sakkizdan birlar</b> chiqadi — «bir-va, ikki-va, uch-va, toʻrt-va». Oʻlchovda ularning sakkizta. Pastga zarbalar sanoqqa, yuqoriga zarbalar «va» ga toʻgʻri keladi.</p>
{{lab:gbar}}
<p>«8» boʻlinmasini tanlab, tinglash: metronom raqamlarga chiqillaydi, «va» ular orasida jaranglaydi. Metronom bilan birga ovoz chiqarib sanash.</p>
${key(`Boʻlish — kichikroq qismlarda sanash: chorak ikkita sakkizdan birga boʻlinadi («bir-va»).`)}
${tip(`Metronom 60. Har «va» ga va har raqamga qarsak chalish: bir-va-ikki-va-uch-va-toʻrt-va.`)}
` },
  { id: "g14", t: "«Sakkizlik» jangi", s: "Pastga, pastga-yuqoriga, yuqoriga-pastga-yuqoriga", src: '', h: `
<p>Zarbaning eng mashhur naqshi — «<b>sakkizlik</b>»: pastga, pastga-yuqoriga, yuqoriga-pastga-yuqoriga. U sakkiz sanoqqa quriladi va tekis, «qoʻshiqsimon» jaranglaydi.</p>
{{lab:gstrumf}}
<p>Qoʻl toʻxtamaydi: pastga-yuqoriga mayatnik kabi toʻxtovsiz tebranadi, oʻtkazilgan zarbalarda esa torlarga tegmaydi. Avval «bir-va-ikki-va…» deb sanab, havoda urish.</p>
${key(`Qoʻl doim tekis tebranadi; naqsh — qaysi tebranishlar torlarga tegishi.`)}
${tip(`Metronom 70. Bitta akkordda «sakkizlik»ni toʻrt oʻlchov, keyin ikki akkordda har biriga bir oʻlchov.`)}
` },
  { id: "g15", t: "Barcha akkordlar bilan jang", s: "Xarita boʻyicha mashq", src: '', h: `
<p>Endi «sakkizlik» va barcha akkordlar birga ishlaydi. Xaritani olib, toʻrtta akkordni tanlab, naqshni uzmay har birini bir oʻlchovdan chalish.</p>
{{lab:gstrume}}
<p>Akkordni almashtirishda qoʻlni toʻxtatmaslik: oxirgi «va» da barmoqlar yangi akkordga oʻtib boʻlgan boʻladi. Naqshni soddalashtirish mumkin — avval oʻtkazmasdan sakkizdan birlarni pastga-yuqoriga chalish.</p>
${key(`Akkord almashinuvi yangi oʻlchovning «bir» ida; qoʻl shu paytda toʻxtamay tebranishda davom etadi.`)}
${tip(`Metronom 70. Har biriga bir oʻlchov: Am – Em – Am – Dm; keyin C – G – Am – F.`)}
` },
  { id: "g19", t: "Birinchi garmoniya: C – Am – F – G", s: "Eng oson va tushunarli ketma-ketlik", src: '', h: `
<p><b>C – Am – F – G</b> toʻrt akkordi eng mashhur ketma-ketlikni tashkil qiladi: yuzlab qoʻshiqlar shu asosda yozilgan. Har akkordga bir oʻlchovdan «sakkizlik» yoki choraklar bilan chalish.</p>
{{lab:gprogc}}
<p>Akkordlarni <b>raqamlar</b> bilan atash mumkin: C — birinchi pogʻona (tonika, «uy»), Am — oltinchi, F — toʻrtinchi, G — beshinchi. Ketma-ketlik «birinchi — oltinchi — toʻrtinchi — beshinchi» deb oʻqiladi. Tonika tinchlikdek, G esa hal boʻlishni istaydigan tarangdek jaranglaydi.</p>
${key(`Tonalliktagi akkordlar raqamlanadi: I, vi, IV, V. Tonika (I) — «uy»; V uyga qaytishga tortadi.`)}
${tip(`C – Am – F – G ni har biriga bir oʻlchov, metronom 60 da chalib, G da toʻxtab, C ga qaytish qanday istalishini eshitish.`)}
` },
  { id: "g20", t: "Shu garmoniya boshqa tonallikda", s: "G – Em – C – D", src: '', h: `
<p>Pogʻonalarni boshqa tonallikka «koʻchirish» mumkin: G tonalligida <b>I – vi – IV – V</b> bu <b>G – Em – C – D</b>. Naqsh oʻsha, faqat balandroq jaranglaydi. <b>Tonallik</b> shunday ishlaydi: bitta tonika atrofidagi akkordlar toʻplami.</p>
{{lab:gprogc}}
<p>Sxemada «G – Em – C – D» tugmasini bosib, C – Am – F – G bilan solishtirish: shakl bir xil, tovushlar boshqa. Har akkordga bir oʻlchovdan «sakkizlik» bilan chalish.</p>
${key(`Tonallik — uy (tonika) va uning atrofidagi akkordlar. Raqamlar qoladi, harflar oʻzgaradi.`)}
${tip(`G – Em – C – D ni, keyin C – Am – F – G ni chalib, ketma-ketlik «oʻsha, lekin balandroq» ekanini eshitish.`)}
` },
  { id: "g37", t: "Qoʻshiq: «Oh! Susanna»", s: "Ikki akkord va quvnoq jang", src: '', h: `
<p>Stiven Fosterning «<b>Oh! Susanna</b>» qoʻshigʻi (1848) allaqachon xalqniki boʻlib ketgan. U ikki akkordda chalinadi: <b>C</b> va <b>G</b>. Tempi 80, «sakkizlik» jangi.</p>
{{lab:gprog}}
<p>Akkordlar tartibi: <b>C – C – G – G – C – C – G – C</b>. Kuy quloq bilan topiladi: akkordlar — asos, ustidan kuyni kuylash yoki pianinoda chalish mumkin.</p>
${key(`Qoʻshiq — akkordlar doirasi va tekis jang. Asosiysi — almashtirishda qoʻlni toʻxtatmaslik.`)}
${tip(`Doirani ikki marta chalib, soʻng akkordlar ustidan biror tanish kuyni kuylash.`)}
` },
  { id: "g38", t: "Qoʻshiq: «Skarbor yarmarkasi»", s: "Minor xalq kuyi", src: '', h: `
<p>«<b>Scarborough Fair</b>» — qadimiy ingliz xalq qoʻshigʻi. U minorda va sokin jaranglaydi, arpedjio va yumshoq jangga yaxshi mos.</p>
{{lab:gprog}}
<p>Akkordlar tartibi: <b>Am – G – Am – C – D – Am</b> (har biriga bir oʻlchov). Tempi 70, yumshoq «sakkizlik» yoki arpedjio. Pastga ehtiyotkor, baland ovozsiz urish.</p>
${key(`Minor qoʻshiqlar sekinroq va yumshoqroq chalinadi: ovoz balandligi ham naqshning bir qismi.`)}
${tip(`Am – G – Am – C – D – Am doirasini chalib, keyin pastroq takrorlash — kayfiyat qanday oʻzgarishini eshitish.`)}
` },
  { id: "g39", t: "Qoʻshiq: «Chiqayotgan quyosh uyi»", s: "Minor, barre va E", src: '', h: `
<p>«<b>House of the Rising Sun</b>» — oʻrganilgan deyarli hamma narsani birlashtirgan xalq balladasi: minor, F barresi va major E. Tempi 60–70, arpedjio yoki sokin jang.</p>
{{lab:gprog}}
<p>Akkordlar tartibi: <b>Am – C – D – F – Am – C – E – E</b>. Har akkord bir oʻlchov. Aynan shu yerda barreli F va Am → E almashtirishi asqotadi.</p>
${key(`Bu kursning birinchi «katta» qoʻshigʻi: akkordlar tanish — ularni toʻxtamay birlashtirish qoldi.`)}
${tip(`Doirani sekin (metronom 60) chalib, keyin 70 gacha tezlashtirish; yozib, tinglash.`)}
` },
  { id: "g28", t: "Do major gammasi", s: "Formula boʻyicha ketma-ket notalar", src: '', h: `
<p><b>Gamma</b> — «uy» notadan yuqoriga ketma-ket yetti nota. Major gamma <b>ton</b> (t) va <b>yarim ton</b> (y) formulasi boʻyicha quriladi: <b>t – t – y – t – t – t – y</b>. Yarim ton — bir lad, ton — ikki lad.</p>
{{lab:gformmaj}}
<p>Gitarada do major gammasi: ochiq, diyez va bemolsiz. Notalar raqamlanadi — bu <b>pogʻonalar</b>: 1 (do), 2 (re), 3 (mi) … 7 (si), keyin yana 1 (do) balandroq.</p>
{{lab:gscc}}
${key(`Major gamma — «t t y t t t y» formulasi. U yorqin va «tugallangan» jaranglaydi: birinchi pogʻonada toʻxtash yoqimli.`)}
${tip(`Gammani metronom 60 da yuqoriga-pastga chalib, pogʻonalarni ovoz chiqarib aytish: «bir, ikki, uch…»; oxirgi nota birinchisiga qanday tortishini eshitish.`)}
` },
  { id: "g40", t: "Sol major gammasi va qoʻshiq", s: "Oʻsha formula, boshqa nota", src: '', h: `
<p><b>t – t – y – t – t – t – y</b> formulasi istalgan notadan ishlaydi. «Sol» dan <b>sol major</b> chiqadi: unda bitta belgi bor — fa-diyez (faga nisbatan bir lad baland).</p>
{{lab:gscg}}
<p>Gammani chalib, do major bilan solishtirish: tovush oʻsha, faqat balandroq. Endi pogʻonalar boʻyicha kuyni chalish: <b>1 – 1 – 5 – 5 – 6 – 6 – 5</b> («Twinkle, twinkle») — sol majorda.</p>
${key(`Formulani istalgan notaga koʻchirish mumkin: tovush nomlari oʻzgaradi, «major» jaranglashi qoladi.`)}
${tip(`1 1 5 5 6 6 5 kuyini avval do majorda, keyin sol majorda metronom 60 da chalish.`)}
` },
  { id: "g41", t: "Major va minor yonma-yon", s: "Bir nomli va parallel", src: '', h: `
<p>Har bir major tonallikning «qarindosh» minori bor. <b>Parallel</b> tonalliklar — do major va lya minor: ularda <b>aynan bir xil notalar</b>, lekin «asosiy» nota boshqa. <b>Bir nomli</b> — do major va do minor: tonika bitta, lekin minorda uchinchi pogʻona pasaygan.</p>
{{lab:gformpar}}
<p>Do major va lya minor gammalarini ketma-ket chalib, farqni eshitish: bir xil notalar — boshqa kayfiyat. Keyin do major va do minorni quloq bilan solishtirish.</p>
${key(`Major va minor markaz (parallel) yoki uchinchi pogʻona (bir nomli) bilan farq qiladi. Quloq uchun — yorqin va gʻamgin.`)}
${tip(`Do major va undan keyin darhol lya minorni chalib, koʻzni yumib qaysisi qaysi ekanini topish.`)}
` },
  { id: "g42", t: "Gammalardagi qoʻshiqlar", s: "Pogʻonalar boʻyicha kuylar", src: '', h: `
<p>Gamma faqat mashq emas: kuylar pogʻonalar boʻyicha quriladi. Birinchisi — do majorda «Shodlik qoʻshigʻi» (Betxoven): <b>3 3 4 5 5 4 3 2 1 1 2 3 3 2 2</b>. Ikkinchisi — lya minorda minor kuy: <b>1 3 5 5 4 3 2 1</b>.</p>
{{lab:gscmaj}}
<p>Kuylarni gamma sxemasi boʻyicha chalish: pogʻonani topish, barmoqni qoʻyish, chalish. Akkordlar bilan birga ham mumkin: kuy — bir qoʻlda gamma boʻylab, akkordlar — C, G, Am.</p>
${key(`Kuy — gamma pogʻonalari boʻylab yuqoriga-pastga yoʻl. Gammani bilib, istalgan oddiy kuyni topish mumkin.`)}
${tip(`«Shodlik qoʻshigʻi»ni 3 3 4 5 5 4 3 2 1 1 2 3 3 2 2 pogʻonalar boʻyicha do majorda chalish; keyin sol majorda urinib koʻrish.`)}
` },
  { id: "g43", t: "Akkordlar nimadan iborat", s: "Major nega yorqin, minor nega gʻamgin", src: '', h: `
<p>Har qanday oddiy akkord — <b>uchtovush</b>: gammadan «bittadan» olingan uch tovush: 1-, 3- va 5-. C da bu do – mi – sol.</p>
{{lab:gtriad}}
<p>1-tovushdan 3-tovushgacha masofa <b>tersiya</b> deyiladi. Majorda u <b>katta</b> — toʻrt yarim ton (ikki lad), minorda <b>kichik</b> — uch yarim ton. Yorqin tovushni gʻamginga aylantirish uchun shu bitta yarim ton yetarli.</p>
${key(`Major: 1 – katta tersiya – 3 – kichik – 5. Minor: 1 – kichik tersiya – 3 – katta – 5. Faqat oʻrtasi farq qiladi.`)}
${tip(`C va Cm, keyin A va Am uchun «Tinglash» ni bosish; gitarada shu juftni chalish: barmoq shaklida nima oʻzgaradi?`)}
` },
  { id: "g44", t: "Sus2 va sus4 akkordlari", s: "Na major, na minor", src: '', h: `
<p><b>Sus</b> akkordlarida uchinchi pogʻona qoʻshni tovush bilan almashtiriladi va akkord major yoki minor boʻlmay qoladi: «osilgandek» jaranglaydi. <b>sus2</b> — uchinchi oʻrniga ikkinchi, <b>sus4</b> — toʻrtinchi pogʻona.</p>
{{lab:gtriad}}
<p>Gitarada sus akkordlari bitta barmoqni siljitishdan chiqadi: D da — Dsus2 (barmoqlar olinadi) va Dsus4 (jimjiloq qoʻshiladi), A da — Asus2 va Asus4. Ketma-ketlikda chalish: D – Dsus4 – D.</p>
${key(`Sus akkord — «na major, na minor». U savolga oʻxshaydi: tarang jaranglab, oddiy akkordga hal boʻlishni istaydi.`)}
${tip(`D – Dsus4 – D va A – Asus4 – A ni chalib, taranglik va hal boʻlishni eshitish.`)}
` },
  { id: "g45", t: "Oʻn oltidan birlar", s: "16 ga boʻlish", src: '', h: `
<p>Zarba nafaqat ikkiga, balki <b>toʻrtga</b> ham boʻlinadi: <b>oʻn oltidan birlar</b> chiqadi — «bir-e-va-a, ikki-e-va-a…». Oʻlchovda ularning oʻn oltita.</p>
{{lab:gbar}}
<p>«16» boʻlinmasini tanlab, tinglash: metronom raqamlarga chiqillaydi, har zarbaga toʻrt tovush toʻgʻri keladi. Qoʻl sakkizdan birlarga nisbatan ikki barobar tez tebranadi: avval sekin chalish, metronom 50–60.</p>
${key(`Oʻlchov boʻlinmalari: 1 (butun), 2 (yarimlar), 4 (choraklar), 8 (sakkizdan birlar), 16 (oʻn oltidan birlar). Har keyingisi ikki barobar tez.`)}
${tip(`Metronom 50. Oʻn oltidan birlarni «bir-e-va-a, ikki-e-va-a…» deb sanab qarsak chalish; soʻng bitta akkordni oʻn oltidan birlarda chalish.`)}
` },
  { id: "g46", t: "Barre: Bb va B", s: "Grit boʻylab «A» shakli", src: '', h: `
<p>«A» akkordi shakli (uch barmoq qatorda) <b>barre</b> bilan istalgan ladda akkord beradi. <b>Bb</b> («si-bemol major») — 1-ladda barre, <b>B</b> («si major») — 2-ladda.</p>
{{lab:gall}}
<p>Barreni koʻrsatkich barcha torlarda ushlaydi, qolgan uch barmoq ikki lad nariga «A» shaklini hosil qiladi. Shaklni koʻchirish mumkin: har lad yuqoriga — yarim ton baland akkord.</p>
${key(`Barreli shakl — «harakatchan»: bitta shakl 12 akkord beradi. Gitarachilar yuzlab akkordlarni shunday eslab qoladi.`)}
${tip(`Bb ni chalib, shaklni bir lad yuqoriga surish — B chiqadi; tovush yarim tonga koʻtarilganini eshitish.`)}
` },
  { id: "g47", t: "Gammalar: re minor va do minor", s: "Boshqa tonalliklarda minor", src: '', h: `
<p>Tabiiy minor formulasi — <b>t – y – t – t – y – t – t</b> — istalgan notadan ishlaydi. «Re» dan <b>re minor</b>, «do» dan <b>do minor</b> chiqadi.</p>
{{lab:gscmin2}}
<p>Ikkala gammani chalib, lya minor bilan solishtirish: formula va xarakter bir xil, notalar boshqa. Har bir gammada <b>1 3 5 5 4 3 2 1</b> kuyini chalish.</p>
${key(`«t y t t y t t» formulasi — istalgan notadan minor. Balandlik oʻzgaradi, «gʻamgin» xarakter qoladi.`)}
${tip(`Re minorni metronom 60 da yuqoriga-pastga chalib, keyin do minorni; pogʻonalarni ovoz chiqarib aytish.`)}
` },
  { id: "g48", t: "Garmonik minor", s: "Koʻtarilgan yettinchi pogʻonali minor", src: '', h: `
<p><b>Garmonik minor</b>da yettinchi pogʻona yarim tonga koʻtariladi: tonikaga tortilish va «sharqona» tus paydo boʻladi. «Lya» dan formula: <b>t y t t y 1½ y</b>, bunda 1½ — bir yarim ton (uch lad).</p>
{{lab:gscharm}}
<p>Tabiiy va garmonik lya minorni ketma-ket chalish: faqat bitta nota farq qiladi — sol va sol-diyez. Shu sababli lya minorda E akkordi majorcha jaranglaydi: E – Am minordagi eng kuchli ketma-ketlik.</p>
${key(`Garmonik minor — yettinchisi koʻtarilgan minor. Yettinchi tonikaga tomon yuqoriga tortiladi.`)}
${tip(`Tabiiy va garmonik Am ni, keyin E – Am ketma-ketligini chalib, «tortilish»ni eshitish.`)}
` },
  { id: "g49", t: "Gammalar uygʻunligi", s: "Major, minor va xromatika birga", src: '', h: `
<p>Oʻrganilgan barcha gammalarni birga yigʻish mumkin: major, minor va xromatika. Xromatikada <b>barcha</b> oʻn ikki tovush bor; major va minor ulardan yettitasini oladi.</p>
{{lab:gformall}}
<p>«Kesishuvchi» chalishni sinab koʻrish: do major yuqoriga, keyin lya minor pastga — bir xil notalar, lekin markaz siljigan. Xromatika bilan tugatish — yarim tondan yarim tonga.</p>
${key(`Major, minor va xromatika — bir xil oʻn ikki tovushdan turli «tanlovlar».`)}
${tip(`Do majorni yuqoriga, lya minorni pastga, keyin xromatikani chalib, navbat bilan nima jaranglaganini aytish.`)}
` },
];
