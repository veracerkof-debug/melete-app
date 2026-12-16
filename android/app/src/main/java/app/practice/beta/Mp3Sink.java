package app.practice.beta;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;

// Запись MP3 прямо во время записи звука (слово автора 06.12.2026: слабому телефону тяжелы WAV в сотни мегабайт).
// Идёт ПАРАЛЛЕЛЬНО с WAV и ему не мешает: поток записи только кладёт копию куска в очередь (offer — без ожидания), а кодирует и
// пишет на диск отдельный поток. WAV остаётся целым исходником; MP3 считается готовым (ok), только если кодировщик ни разу не
// отстал больше чем на минуту, не получил ошибки и дописал хвост. Иначе файл MP3 стирается, страница возьмёт WAV и закодирует после стопа.
// MP3 — поток кадров без заголовка, который надо переписывать: оборвалась запись — файл играется до последней секунды.
final class Mp3Sink {
    private static final short[] END = new short[0];
    private final ArrayBlockingQueue<short[]> q = new ArrayBlockingQueue<>(1200); // 1200 кусков по 50 мс = 60 с запаса
    private final File file;
    private final Lame lame;
    private final Thread th;
    private volatile boolean failed = false, done = false;

    private Mp3Sink(File file, Lame lame) {
        this.file = file; this.lame = lame;
        th = new Thread(this::run, "mp3-sink");
        th.setPriority(Thread.NORM_PRIORITY); // ниже потока записи (URGENT_AUDIO): запись звука важнее кодирования
        th.start();
    }

    // null — кодировщика нет (библиотека не загрузилась, частота или каналы не подходят): только WAV
    static Mp3Sink open(File file, int rate, int ch, int kbps) {
        Lame l = Lame.open(rate, ch, kbps, 3);
        return l == null ? null : new Mp3Sink(file, l);
    }

    // из потока записи: копия n отсчётов; очередь полна — кодировщик не успевает, MP3 бросаем (WAV цел)
    void offer(short[] buf, int n) {
        if (failed || done) return;
        short[] c = new short[n];
        System.arraycopy(buf, 0, c, 0, n);
        if (!q.offer(c)) abort();
    }

    // Конец записи: дождаться хвоста; true — MP3 готов целиком
    boolean finish(long waitMs) {
        if (!failed) { try { q.offer(END, 2, TimeUnit.SECONDS); } catch (InterruptedException e) { failed = true; } }
        try { th.join(waitMs); } catch (InterruptedException e) { /* ну и ладно */ }
        if (th.isAlive()) abort();
        return done && !failed;
    }

    void abort() {
        failed = true;
        q.clear();
        q.offer(END);
    }

    private void run() {
        FileOutputStream fo = null;
        BufferedOutputStream out = null;
        try {
            fo = new FileOutputStream(file);
            out = new BufferedOutputStream(fo, 1 << 16);
            long lastFlush = System.currentTimeMillis();
            while (true) {
                short[] c = q.take();
                if (c == END || failed) break;
                lame.encode(c, c.length, out);
                long now = System.currentTimeMillis();
                if (now - lastFlush > 1000) { lastFlush = now; out.flush(); } // раз в секунду на диск: сбой — теряется последняя секунда
            }
            if (!failed) { lame.finish(out); out.flush(); try { fo.getFD().sync(); } catch (Exception e) { /* как получится */ } done = true; }
        } catch (Throwable e) {
            failed = true;
        } finally {
            lame.release();
            try { if (out != null) out.close(); else if (fo != null) fo.close(); } catch (Exception e) { /* уже */ }
            if (failed || !done) file.delete();
        }
    }
}
