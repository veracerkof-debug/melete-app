// JNI-обвес над LAME 3.100 для записи MP3 прямо во время записи звука (VoicePlugin). Кодирует PCM 16 бит; без разбора и декодера.
// Один кодировщик — один поток (его ведёт Mp3Sink.java); сам этот файл потоков не создаёт и памяти вне кодировщика не держит.
#include <jni.h>
#include <stdint.h>
#include <stdlib.h>
#include "lame/lame.h"

typedef struct { lame_t g; int ch; } Enc;

// init(rate, channels, kbps, quality) → дескриптор или 0 (частота или каналы не подходят)
JNIEXPORT jlong JNICALL Java_app_practice_beta_Lame_init(JNIEnv *env, jclass cls, jint rate, jint ch, jint kbps, jint q) {
    (void)env; (void)cls;
    if (ch < 1 || ch > 2) return 0;
    lame_t g = lame_init();
    if (!g) return 0;
    lame_set_in_samplerate(g, rate);
    lame_set_num_channels(g, ch);
    lame_set_mode(g, ch == 1 ? MONO : JOINT_STEREO);
    lame_set_brate(g, kbps);          // постоянный битрейт: лучший MP3 — 320
    lame_set_VBR(g, vbr_off);
    lame_set_quality(g, q);
    lame_set_bWriteVbrTag(g, 0);      // файл пишется потоком: заголовок Xing в начале не нужен (и не перезаписывается)
    if (lame_init_params(g) < 0) { lame_close(g); return 0; }
    Enc *e = (Enc *)malloc(sizeof(Enc));
    if (!e) { lame_close(g); return 0; }
    e->g = g; e->ch = ch;
    return (jlong)(intptr_t)e;
}

// encode(h, pcm, frames, out) → число байт MP3 в out (0 — кадр ещё копится) или отрицательный код ошибки LAME.
// pcm — чередующиеся отсчёты (для стерео L R L R …); out ≥ 1,25 × frames + 7200 байт
JNIEXPORT jint JNICALL Java_app_practice_beta_Lame_encode(JNIEnv *env, jclass cls, jlong h, jshortArray pcm, jint frames, jbyteArray out) {
    (void)cls;
    Enc *e = (Enc *)(intptr_t)h;
    if (!e || frames <= 0) return 0;
    jsize outLen = (*env)->GetArrayLength(env, out);
    jshort *p = (*env)->GetShortArrayElements(env, pcm, NULL);
    jbyte *o = (*env)->GetByteArrayElements(env, out, NULL);
    int n;
    if (!p || !o) n = -100;
    else if (e->ch == 2) n = lame_encode_buffer_interleaved(e->g, (short *)p, frames, (unsigned char *)o, outLen);
    else n = lame_encode_buffer(e->g, (short *)p, (short *)p, frames, (unsigned char *)o, outLen); // моно: правый канал не читается
    if (p) (*env)->ReleaseShortArrayElements(env, pcm, p, JNI_ABORT);
    if (o) (*env)->ReleaseByteArrayElements(env, out, o, n > 0 ? 0 : JNI_ABORT);
    return n;
}

// flush(h, out) → последние байты (хвост кодировщика)
JNIEXPORT jint JNICALL Java_app_practice_beta_Lame_flush(JNIEnv *env, jclass cls, jlong h, jbyteArray out) {
    (void)cls;
    Enc *e = (Enc *)(intptr_t)h;
    if (!e) return 0;
    jsize outLen = (*env)->GetArrayLength(env, out);
    jbyte *o = (*env)->GetByteArrayElements(env, out, NULL);
    if (!o) return -100;
    int n = lame_encode_flush(e->g, (unsigned char *)o, outLen);
    (*env)->ReleaseByteArrayElements(env, out, o, n > 0 ? 0 : JNI_ABORT);
    return n;
}

JNIEXPORT void JNICALL Java_app_practice_beta_Lame_close(JNIEnv *env, jclass cls, jlong h) {
    (void)env; (void)cls;
    Enc *e = (Enc *)(intptr_t)h;
    if (!e) return;
    lame_close(e->g);
    free(e);
}
