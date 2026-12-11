// Darslik (uz): "Hamdu sano" kursi — xizmatda jamoa ijrosi, 12 ta dars (muallif 11.12.2026). Gʻoyalar Upperroom Source konspektidan, oʻz soʻzlarimiz bilan.
const tip = (t) => '<aside class="btip"><b>Sinab koʻring</b>' + t + '</aside>';
const key = (t) => '<aside class="bkey"><b>Eslab qoling</b>' + t + '</aside>';

export const S = {
  "bk.part10": "Hamdu sano",
  "bk.sec.worship": "Hamdu sano",
  "bk.sub.worship": "Xizmatda jamoa ijrosi. Cherkov rejimida koʻrinadi.",
  "lp.worship.kicker": "Hamdu sano",
  "lp.worship.title": "Hamdu sano: jamoada ijro",
  "lp.worship.sub": "12 dars: guruhdagi rol, harflar oʻrniga raqamlar, ritm, dinamika, pedlar, partiyalar, spontan ijro",
  "lp.worship.lead": "Allaqachon chalayotgan va jamoada xizmat qilmoqchi boʻlganlar uchun. “Qanday qilib zoʻrroq chalish” emas, balki qoʻshiq va odamlar asosiy narsani eshitishi uchun qanday chalish: guruhdagi rol, Nashvill raqamlari, tonallik, ritm, qoʻshiq dinamikasi, pedlar, gitara, klavishlar va bas partiyalari, jamoa bilan hamkorlik va ibodatda erkin ijro.",
  "lx.open.drone": "Pedlar (dron)",
  "ls.w1": "Guruhdagi rol",
  "lx.w1.p": "Akkordni chap qoʻlda bitta, oʻng qoʻlda uchta tovush bilan har taktning birinchi ulushida chaling. Metronom 70.",
  "lx.w1.g": "Har taktning birinchi ulushida faqat akkordning bas torlarini chaling. Metronom 70.",
  "lx.w1.b": "Har taktda akkord ildizini butun nota bilan chaling. Metronom 70.",
  "lx.w1.t": "Metronomni 70 ga qoʻyib, sakkiz takt chaling: har taktda faqat bitta nota yoki bitta akkord boʻlsin.",
  "lx.w1.easy": "Maqsad “chiroyli chalish” emas, atrofda nima yangrayotganini eshitish va joy qoldirishdir. Notalar kam — musiqa koʻp.",
  "ls.w2": "Harflar oʻrniga raqamlar",
  "lx.w2.p": "4–1–5–6 ni do majorda (F C G Am) va sol majorda (C G D Em) chaling, har taktga bitta akkord.",
  "lx.w2.g": "4–1–5–6 ni sol majorda (C G D Em) va re majorda (G D A Bm) chaling, har taktga bitta akkord.",
  "lx.w2.b": "Do majorda 4–1–5–6 ildizlarini chaling: F C G A, har taktga bitta nota.",
  "lx.w2.t": "“C G Am F” sxemasidagi har bir akkord raqamini ovoz chiqarib ayting: 1–5–6–4.",
  "lx.w2.easy": "Raqam — gammadagi notaning tartib raqami. Birinchi nota — 1, ikkinchisi — 2 va yettigacha.",
  "ls.w3": "Tonallik va kapodastr",
  "lx.w3.p": "1–5–6–4 ni G da (G D Em C), keyin A da (A E F#m D) chaling — raqamlar bir xil.",
  "lx.w3.g": "1–5–6–4 ni G da (G D Em C) chaling; kapodastrni 2-ladga qoʻyib, oʻsha shakllarni chaling — A chiqadi.",
  "lx.w3.b": "1–5–6–4 ildizlarini G da (G D E C), keyin A da (A E F# D) chaling.",
  "lx.w3.t": "“Nazariya”ni ochib, kvinta doirasida G dan bir ton yuqori tonallikni toping.",
  "lx.w3.easy": "Tonallik — butun qoʻshiqning “balandligi”. Balandlikni siljitdik — barcha akkordlar siljidi, raqamlar qoldi.",
  "ls.w4": "Xizmatdagi ritm",
  "lx.w4.p": "C akkordini birinchi ulushda chaling: 4/4 da 4 takt, 3/4 da 4 takt. Metronom 72.",
  "lx.w4.g": "C ni har ulushda pastga urib chaling: 4/4 da 4 takt, keyin 3/4 da 4 takt. Metronom 72.",
  "lx.w4.b": "C ni butun nota bilan chaling: 4/4 da 4 takt, keyin 3/4 da 4 takt. Metronom 72.",
  "lx.w4.t": "6/8 da ekranga uring: ikki marta uchtadan “bir-va-a, ikki-va-a”.",
  "lx.w4.easy": "Oʻlcham — kuchli ulush qanchalik tez-tez kelishi. 4/4 da toʻrt hisobda bir marta, 3/4 da uch hisobda bir marta.",
  "ls.w5": "Akkordlar: sus, add, slesh",
  "lx.w5.p": "C–F–G (sus4), keyin C–E–G, keyin C–D–G (sus2), keyin C–E–G notalarini chaling.",
  "lx.w5.g": "C3, F3, G3 (sus4), keyin C3, E3, G3, keyin C3, D3, G3 (sus2) notalarini chaling.",
  "lx.w5.b": "Basda 1 → 1/3 → 4 yurishini chaling: C2, E2, F2.",
  "lx.w5.t": "Qaysi akkord chalinganini ovoz chiqarib ayting: Csus4, Csus2, C/E, C.",
  "lx.w5.easy": "Sus — “quvnoq” yoki “gʻamgin” notasiz akkord: u betaraf va hal boʻlishni kutadi.",
  "ls.w6": "Qoʻshiq dinamikasi",
  "lx.w6.p": "Bir xil akkordni uch marta chaling: sokin — bitta oktavada, oʻrta — ikkitada, baland — uchtada.",
  "lx.w6.g": "Bitta akkordni uch marta chaling: sokin — uchta bas torda, oʻrta — beshtada, baland — oltitasida.",
  "lx.w6.b": "Ildizni uch marta chaling: sokin — bitta nota, oʻrta — nota va kvinta, baland — nota, kvinta va oktava.",
  "lx.w6.t": "Pedlarni ochib, “Daraja” tugmasini uch marta bosing: sekin, oʻrta, baland.",
  "lx.w6.easy": "Sokinroq har doim ham yomon emas. Sokin bayt nakoratni ovoz tugmasiga tegmasdan balandroq qiladi.",
  "ls.w7": "Pedlar va dron",
  "lx.w7.p": "G pedini, keyin D ni, keyin A ni bosing: har safar tovush tekis boʻlguncha ushlang.",
  "lx.w7.g": "G pedi fonida uchta bas torni chaling: gitara pedni bosib ketmayotganini tekshiring.",
  "lx.w7.b": "G pedi fonida ildizlarni butun nota bilan chaling; bas ped pasti bilan talashmayotganini tinglang.",
  "lx.w7.t": "Pedlarni ochib, qatlamlarni birin-ketin yoqing: past, oʻrta, yuqori.",
  "lx.w7.easy": "Ped — sahnadagi fon kabi: uni yoʻq boʻlganda sezasiz. Uning vazifasi — tovushlarni bogʻlash, eʼtiborni tortish emas.",
  "ls.w8": "Gitara: ritm va lid",
  "lx.w8.p": "Chap qoʻl — C akkordi, oʻng qoʻl — yuqoridagi akkordning uchta notasi: E4, G4, C5.",
  "lx.w8.g": "C–G–Am–F ni uchta pastki torda (D, A, past E), keyin uchta yuqori torda (G, B, yuqori E) chaling.",
  "lx.w8.b": "Gitarist pastki torlarda chalayotganda C G A F ildizlarini chaling; past tovush ikkilanmayotganini tekshiring.",
  "lx.w8.t": "Qaysi torlar ritm, qaysilari lid boʻlib yangrashini ovoz chiqarib ayting.",
  "lx.w8.easy": "Ritm — qoʻshiqning “toʻshagi”, lid — ustidagi “yostiq”. Toʻshak mustahkam, yostiq yumshoq boʻlishi kerak.",
  "ls.w9": "Klavishlar: qoʻllar va pedal",
  "lx.w9.p": "Chap qoʻl: C2+G2, G1+D2, A1+E2, F1+C2; oʻng qoʻl: C, G, Am, F akkordlari. Metronom 66.",
  "lx.w9.g": "C–G–Am–F ni metronom 66 ostida har taktga bir marta chaling; almashishlar toza ekanini tekshiring.",
  "lx.w9.b": "Klavishlar pedalni almashtirayotganda ildizlarni butun nota bilan chaling: almashishlar sizniki bilan mos tushsin.",
  "lx.w9.t": "Ekranda ritmni uring: chap “bir”ga, oʻng ikkinchi ulushning “va”siga. Metronom 66.",
  "lx.w9.easy": "Chap qoʻl — bas gitara kabi, oʻng — gitara kabi. Bir qoʻl — asos, ikkinchisi — bezak.",
  "ls.w10": "Bas: asos",
  "lx.w10.p": "Chap qoʻl 4–1–5–6 bas chizigʻini chaladi: F1, C2, G1, A1. Metronom 72.",
  "lx.w10.g": "C G Am F ni chaling, har akkordning bas notasini birinchi ulushda saqlang.",
  "lx.w10.b": "Do majorda 4–1–5–6 (F1 C2 G1 A1) ni butun notalar, keyin sakkizliklar, keyin ildiz va kvinta bilan chaling. Metronom 72.",
  "lx.w10.t": "Bochka ritmini (bir va uchinchi ulush) uring va basni xuddi shu joylarda chaling.",
  "lx.w10.easy": "Bas — uy poydevori kabi: uni koʻrmaysiz, lekin usiz hammasi qulaydi. Yaxshi bas — yoʻq boʻlguncha sezilmaydigan bas.",
  "ls.w11": "Jamoa bilan chalish",
  "lx.w11.p": "C–G–Am–F ni chaling, har ikkinchi taktning birinchi ulushida pauza qoldiring. Metronom 68.",
  "lx.w11.g": "C–G–Am–F akkordlarini chaling, har taktning toʻrtinchi ulushida pauza qiling. Metronom 68.",
  "lx.w11.b": "C–G–Am–F ildizlarini chaling, har iboraning birinchi taktini oʻtkazib yuborib, ikkinchisida qayting. Metronom 68.",
  "lx.w11.t": "Metronomni 68 ga qoʻyib, pauza kerak boʻlgan taktlarni ovoz chiqarib sanang.",
  "lx.w11.easy": "Jamoa hamma boshqalarni eshitganda birga chaladi. Eshitilmasa — sekinroq chaling yoki chalmang.",
  "ls.w12": "Spontan ijro",
  "lx.w12.p": "G pedi fonida G2 ildizi va B3 terssiyasini, keyin D4 ni chaling; toʻrt hisobda bir martadan koʻp almashtirmang.",
  "lx.w12.g": "G pedi fonida yuqori torlarda kam-kam G3, B3, D4 notalarini chaling; kamida toʻrt hisob pauza qiling.",
  "lx.w12.b": "G pedi fonida kam-kam G1 va D2 butun notalarini chaling; pauzalarga eʼtibor bering.",
  "lx.w12.t": "Pedlarni ochib, G ni tanlang va darajani almashtiring: sokin, oʻrta, baland va orqaga.",
  "lx.w12.easy": "Bu “bilganingizning hammasini chalish” emas, “tovushga nafas olishga qoʻyish”. Oddiyroq — yaxshiroq."
};
export const TERMS = {};
export const CH = [
  { id: "w1", t: "Guruhdagi rol", s: "Oʻzingizga emas, qoʻshiqqa xizmat qilish", src: '', h: `
<p>Qoʻshiq har kim <b>unga</b> kerakli narsani chalganda yaxshi yangraydi, oʻzi biladigan narsani emas. Agar gitara, klavishlar va nogʻoralar oʻrinni allaqachon band qilgan boʻlsa, yana bitta asbobdagi “murakkab” partiya butunni buzadi. Boshlashdan oldin yaxshi savol: qoʻshiqqa hozir nima kerak?</p>
<p>Oddiy degani yomon degani emas. Basda butun notalar, klavishlarda har taktda bitta akkord, gitarada tekis ritm — bu qolgan hamma narsa tayanadigan asos. Yorqin narsani alohida joy uchun saqlang, aks holda oxiriga kelib u guruhni ham, zalni ham charchatadi.</p>${key("Qoʻshiqqa kerakli darajadan koʻp chalmang. Aniq chalingan oddiy narsa vaqtida chalinmagan murakkabdan qimmat.")}${tip("Tanish qoʻshiqni tanlab, faqat asosiysini chaling: bas — butun notalar, gitara va klavishlar — birinchi ulushda.")}
` },
  { id: "w2", t: "Harflar oʻrniga raqamlar", s: "Nashvill tizimi: “4–1–5–6” deyish", src: '', h: `
<p>Musiqa rahbari aytadi: “nakoratda 4–1–5–6”. Bu <b>Nashvill raqamlari</b>: akkordlar major gammaning pogʻona raqami bilan ataladi. Do majorda: <b>1</b> — C, <b>2</b> — Dm, <b>3</b> — Em, <b>4</b> — F, <b>5</b> — G, <b>6</b> — Am, <b>7</b> — kamaytirilgan.</p>
<p>Afzalligi: “4–1–5–6” har qanday tonallikda bir xil. Sol majorda bu C–G–D–Em, re majorda — G–D–A–Bm. Raqamlarni bir marta oʻrganib, qoʻshiqni har qanday tonallikda yangi harflar roʻyxatisiz chalish mumkin. Qarindosh juftliklar 1 va 6, 2 va 4, 3 va 5 faqat bitta nota bilan farq qiladi.</p>${key("1, 4, 5 — major; 2, 3, 6 — minor; 7 — kamaytirilgan. Do majorda “4–1–5–6” — F–C–G–Am.")}${tip("4–1–5–6 ni do majorda, keyin sol majorda chaling; harakat bir xil ekanini eshiting.")}
` },
  { id: "w3", t: "Tonallik va kapodastr", s: "Qoʻshiqni kuylash va chalish qulay joyda chalish", src: '', h: `
<p>Tonallik <b>ovozga</b> qarab tanlanadi: yetakchiga qulay boʻlishi kerak, gitaristga emas. Qoʻshiqni koʻpincha bir-ikki ton siljitadilar. Oldingi darsdagi raqamlar yangi sxema yozmasdan siljitishga imkon beradi.</p>
<p>Gitarada tonallikni kapodastr bilan oʻzgartirish mumkin: shakllar bir xil, tovush balandroq. Klavishlarda — shu raqamlarni boshqa notadan chalish. Basda — ildizlarni siljitish. Oldindan kelishib oling: “A da chalamiz, gitara 2-ladda kapodastr bilan, shakllar G dan”.</p>${key("n-ladga qoʻyilgan kapodastr barcha akkordlarni n yarim tonga koʻtaradi. Raqamlar oʻsha-oʻsha qoladi.")}${tip("1–5–6–4 ni G da, keyin A da chaling: bir xil shaklda bir tonga koʻtarilishni eshiting.")}
` },
  { id: "w4", t: "Xizmatdagi ritm", s: "4/4, 6/8, 3/4 oʻlchamlari va hisob", src: '', h: `
<p>4/4 da taktda toʻrt ulush: tekis, “ishchan”. 6/8 da uchtalik guruhlarda oltita sakkizlik: “bir-va-a, ikki-va-a” — tebranuvchi, raqsga oʻxshash his. 3/4 da uch ulush: “bir-ikki-uch” — madhiyaga xos. Bular uch xil “nafas”, ularni aralashtirib boʻlmaydi.</p>
<p>Metronom — doʻst: u ichki urishni rivojlantiradi va ulushda boʻlishga, undan orqada qolmaslikka yordam beradi. Toq oʻlchamlar uchun guruhlar: 5/4 — 3+2, 7/8 — 4+3. Ketma-ket emas, guruhlab ovoz chiqarib sanang.</p>${key("4/4 — toʻrt ulush; 6/8 — uchtadan ikki guruh; 3/4 — uch ulush; 5/4 = 3+2; 7/8 = 4+3.")}${tip("Metronomni yoqib, 4/4 da “bir”ga bitta akkord chaling, keyin 3/4 da, keyin 6/8 da.")}
` },
  { id: "w5", t: "Akkordlar: sus, add, slesh", s: "“Asosiy” akkordlarni kengaytiruvchi uch usul", src: '', h: `
<p><b>Sus</b> (ushlab turish): terssiya kvarta (sus4: C–F–G) yoki sekunda (sus2: C–D–G) bilan almashtiriladi. Akkord oddiy akkordga hal boʻlishni “soʻraydi”. <b>Add9</b>: major uchtovushlikka tepadan sekunda qoʻshiladi; “ochiq” yangraydi.</p>
<p><b>Slesh-akkord</b> C/E shunday oʻqiladi: akkord — C, basdagi nota — E. U bas chizigʻi silliq boʻlishi kerak boʻlganda chalinadi (1 → 1/3 → 4). Kerakli bas notasi shoʻx akkorddan muhimroq: klavishlar va gitara C ni ushlab tursin, bas esa pogʻonalar boʻylab yursin.</p>${key("Sus: terssiya oʻrniga sekunda yoki kvarta. Slesh: chapda — akkord, oʻngda — bas notasi.")}${tip("C, Csus4, C, keyin C, Csus2, C ni chaling va sus qanday qilib qaytishni “soʻrashini” eshiting.")}
` },
  { id: "w6", t: "Qoʻshiq dinamikasi", s: "Pogʻonalab, tebranib emas", src: '', h: `
<p>Qoʻshiq — yoʻl: bayt sokinroq, nakorat kattaroq, kopriq keskinroq, finalda — “nafas chiqarish”. Dinamikani <b>pogʻonalab</b> koʻtaradilar: har keyingi qism oldingisidan biroz toʻliqroq. Agar boshidanoq baland va murakkab chalsangiz, keyin oʻsishga joy qolmaydi.</p>
<p>Pogʻonalarning oddiy toʻplami: sokin — faqat past va oʻrta registrlar, yuqorisi yopiq; oʻrta — oddiy tovush; baland — koʻproq yuqori notalar, yorqinroq, kengroq. Eng yorqinini eng katta qism uchun saqlang. Final oldidan “nafas chiqarish” foydali: pastga tushish yoki baʼzi tovushlarni olib tashlash, keyin oxirgi marta toʻliqroq chalish.</p>${key("Pogʻonalab oʻsing: sokin → oʻrta → baland. Eng yorqini — eng katta qism uchun.")}${tip("Pedni yoqib, “Daraja” tugmasini bosing: bir xil tovushning uch darajasini eshiting.")}
` },
  { id: "w7", t: "Pedlar va dron", s: "Qatlamlar, kirish va chiqish", src: '', h: `
<p><b>Ped</b> — choʻzilgan fon tovushi: u chalish va vokal ostidagi makonni toʻldiradi. Ped qatlamlardan quriladi: past (qorongʻi, markazda), oʻrta va yuqori (yorqinroq, kengroq). Ped pastini kesgan maʼqul, shunda u bas bilan talashmaydi, yuqorisini yumshating, shunda vokalga xalaqit bermaydi.</p>
<p>Ped dinamikasi <b>yorqinlik</b> (yopiq filtr — sokinroq, ochiq — yorqinroq) va qatlamlarni yoqish bilan oʻzgartiriladi. Kirish sekin, shunda tovush jimlikdan “oʻsib chiqadi”. Tonallikni almashtirganda bitta tovushni qoldirib, silliq oʻting va faqat keyin qatlam qoʻshing. Qoʻshni tonalliklar (G → D, D → A) yumshoq oʻtadi; uzoqlari (E → D) pauza talab qiladi.</p>${key("Ped: sekin kirish, past kesilgan, dinamika — yorqinlik va qatlamlar bilan. Qoʻshni tonalliklar — yumshoq oʻtish.")}${tip("G da pedni yoqing; yuqori qatlamni qoʻshing; keyin D ga oʻting va F♯ ga oʻtishdan yumshoqroq yangrashini eshiting.")}
` },
  { id: "w8", t: "Gitara: ritm va lid", s: "Pastki torlar — ritm, yuqori torlar — chiziq", src: '', h: `
<p>Gitaraning jamoada ikki roli bor. <b>Ritm</b> bas torlarda yashaydi — D, A va past E: u akkordlarni ushlaydi va xalaqit bermaydi. <b>Lid</b> yuqori torlarda yashaydi — E, B va G: qisqa chiziqlar, yuqori torlardagi akkordlar, vokalga javoblar.</p>
<p>Agar bitta gitarist boʻlsa, u almashtirib turadi: bayt — ritm (past), nakorat — toʻliq akkordlar, kirish — yuqori torlarda yakka notalar. Ton tugmasini pastga tushirish yorqinlikni kesadi: tovush yumshoqroq va ped ostiga joylashadi. Klavishlar xuddi shu garmoniyani chalayotgan boʻlsa, akkorddagi ortiqcha notalar olib tashlanadi.</p>${key("Ritm — D, A, past E bas torlari. Lid — yuqori E, B, G. Ortiqcha nota chalmang.")}${tip("C–G–Am–F ni faqat uchta pastki torda, keyin faqat uchta yuqori torda chaling; “ritm” va “lid” qayerdaligini eshiting.")}
` },
  { id: "w9", t: "Klavishlar: qoʻllar va pedal", s: "Chap — tayanch, oʻng — kuy va rang", src: '', h: `
<p>Pianinochida bir vaqtning oʻzida bas ham, akkordlar ham, kuy ham bor. Haddan ortiq yuklamaslik uchun qoʻllar ishni boʻlishadi: <b>chap</b> asosni ushlaydi (ildiz va kvinta, baʼzan slesh nota), <b>oʻng</b> yuqorida akkord yoki kuy chaladi. Qoʻllar mustaqil boʻlishi kerak: ularning ritmi har xil, mos tushishi shart emas.</p>
<p><b>Sustein</b> pedali tovushni choʻzadi, lekin uni doimo bosib tursangiz, akkordlar shov-shuvga aylanadi. Qoida: har akkord almashganda <b>qoʻyib yuborib, darrov yana bosing</b>. Pedalni kuy notalariga emas, akkordlarga qarab almashtiring. Vaqt oʻtishi bilan bu odatga aylanadi.</p>${key("Chap — ildiz va kvinta; oʻng — yuqorida akkord. Pedal: har akkord almashganda qoʻyib yuborib, bosing.")}${tip("C–G–Am–F ni chaling: chap — ildiz va kvinta, oʻng — akkord; pedalni har akkordda almashtiring.")}
` },
  { id: "w10", t: "Bas: asos", s: "Nogʻoralar bilan “oʻtirish” va haddan ortiq chalmaslik", src: '', h: `
<p>Bas — guruhning yelimi. U boʻlmasa, odamlar “nimadir yetishmayotganini” sezadi, nima ekanini tushunmay. Ikkita asosiy vazifa: keyingi akkordni bilish va nogʻorachining <b>bochkasi bilan birga boʻlish</b>. Bu chiqsa, oddiy chalish mumkin: butun notalar, ildiz va kvinta, tekis sakkizliklar.</p>
<p>Bas dinamikasi <b>chalish joyi</b> va <b>texnika</b> bilan oʻzgaradi: barmoq bilan — yumshoqroq, mediator bilan — keskinroq; gryfga yaqinroq — yumaloqroq, tagliklarga yaqin — ingichkaroq. Koʻtarilishda bas gryf boʻylab yuqoriga chiqadi, finalda pastga qaytadi. Yorqin effektlarni eng katta qism uchun saqlang.</p>${key("Keyingi akkordni bilish va bochka bilan birga boʻlish. Oz chaling: butun notalar, ildiz, kvinta.")}${tip("4–1–5–6 ildizlarini butun notalar bilan, keyin sakkizliklar bilan, keyin kvinta bilan chaling: his qanday oʻzgarishini eshiting.")}
` },
  { id: "w11", t: "Jamoa bilan chalish", s: "Tinglash, kelishish, ishora berish", src: '', h: `
<p>Kuchli jamoaning ikki odati: <b>bir-biriga qarash</b> va <b>hammani tinglash</b>. Pianinochi qoʻl bilan akkord qayerga ketishini koʻrsatadi; nogʻorachi bochka bilan qanday naqsh boʻlishini; rahbar bosh irgʻab, qachon qismni almashtirish kerakligini. Oldindan kelishib oling: kim nima chaladi, pauza qayerda, qanday tugatish.</p>
<p>Gʻoyani rahbarga soʻz bilan va oldindan taklif qiling, qoʻshiq oʻrtasida emas. Pauza ham musiqa: qachon chalmaslikni bilish chalishdek muhim. Mashqqa kelib, partiyalarni oʻrganing va soʻrang: “bugun nima istaymiz: yozuvdagidek aniq chalamizmi yoki improvizatsiyaga joy bormi?”</p>${key("Qarang va tinglang. Gʻoyalar — oldindan va soʻz bilan. Qachon chalmaslikni biling.")}${tip("Qoʻshiqni ikkovlon chaling: baytda kim, nakoratda kim chalishini va almashtirishga kim ishora berishini kelishing.")}
` },
  { id: "w12", t: "Spontan ijro", s: "Ibodat va sxemadan tashqari erkin ijro", src: '', h: `
<p>Spontan lahzalarda tayyor sxema yoʻq. Bu yerda <b>oddiylik</b> yordam beradi: bitta yangrayotgan ped, ikki-uch akkord orasida sekin harakat, gamma notalaridan sokin kuy. Guruh yetakchini tinglaydi va unga ergashadi, uni yetaklamaydi.</p>
<p>Ishlaydigan usullar: qoʻshiq tonalligida ped; sokin lahza uchun “akkord” sifatida ildiz va tepada terssiya; lahzani asta “koʻtarish” uchun bir oktava past va yuqoridagi dron qatlamlari; “nafas chiqarish” — bitta tovushga qaytish. Rahbar soʻrasa oʻtish mumkin boʻlgan ikki-uch tonallikni oldindan biling.</p>${key("Spontan: ped, ikki-uch akkord, sokin kuy. Yetakchini tinglang va ergashing.")}${tip("G da pedni yoqing, G major gammasi notalaridan sokin kuy chalib, qatlamlarni qoʻshing va olib tashlang.")}
` },
];
