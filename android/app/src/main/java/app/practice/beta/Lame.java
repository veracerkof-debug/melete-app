package app.practice.beta;

// Кодировщик MP3 (LAME 3.100, родной код — src/main/cpp). Один экземпляр — один поток. init вернул 0 — кодировщика нет
// (частота или каналы не подходят, библиотека не загрузилась): запись идёт только в WAV, как раньше.
final class Lame {
    private static boolean loaded;
    static {
        try { System.loadLibrary("meletelame"); loaded = true; } catch (Throwable t) { loaded = false; }
    }
    static boolean available() { return loaded; }

    private static native long init(int rate, int ch, int kbps, int quality);
    private static native int encode(long h, short[] pcm, int frames, byte[] out);
    private static native int flush(long h, byte[] out);
    private static native void close(long h);

    private long h;
    private final int ch;
    private byte[] out = new byte[8192];

    private Lame(long h, int ch) { this.h = h; this.ch = ch; }

    // kbps — постоянный битрейт (лучший MP3 — 320; LAME сам берёт ближайший допустимый для частоты); quality: 0 — лучший, 9 — быстрый
    static Lame open(int rate, int ch, int kbps, int quality) {
        if (!loaded) return null;
        try {
            long h = init(rate, ch, kbps, quality);
            return h == 0 ? null : new Lame(h, ch);
        } catch (Throwable t) { return null; }
    }

    // pcm — чередующиеся отсчёты; n — число отсчётов (кадров × каналов). → байты MP3 (в out, число — в результате)
    int encode(short[] pcm, int n, java.io.OutputStream to) throws java.io.IOException {
        int frames = n / ch;
        if (frames <= 0) return 0;
        int need = frames * 5 / 4 + 7200;
        if (out.length < need) out = new byte[need];
        int k = encode(h, pcm, frames, out);
        if (k < 0) throw new java.io.IOException("lame " + k);
        if (k > 0) to.write(out, 0, k);
        return k;
    }

    void finish(java.io.OutputStream to) throws java.io.IOException {
        if (h == 0) return;
        int k = flush(h, out);
        if (k > 0) to.write(out, 0, k);
        close(h); h = 0;
    }

    void release() { if (h != 0) { close(h); h = 0; } }
}
