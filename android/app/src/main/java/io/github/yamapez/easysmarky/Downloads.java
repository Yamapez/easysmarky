package io.github.yamapez.easysmarky;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Log;
import android.widget.Toast;

import org.mozilla.geckoview.WebResponse;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;

/**
 * ページの <a download> (data: や blob: の PNG)を端末の Pictures/easysmarky に保存する。
 * GeckoView は保存先を自分では決めないため、外部応答(onExternalResponse)でここに渡される。
 * PNG(image/png)以外は何もしない。Android 9 以前は書き込み権限が要るので、権限は求めず案内だけ出す。
 */
final class Downloads {
    private static final String TAG = "easysmarky";
    private static final String DIR = "easysmarky";
    /** 画像1枚の上限。スクリーンショットとして十分で、メモリを使い切らない大きさ */
    private static final long MAX_BYTES = 30L * 1024 * 1024;
    private static final String MSG_SAVED = "画像を保存しました";
    private static final String MSG_FAILED = "保存できませんでした。端末のスクリーンショットをお使いください";

    private Downloads() {}

    /** 外部応答を受けたときに呼ぶ。PNG なら保存し、それ以外は読まずに閉じる */
    static void onExternalResponse(Context context, WebResponse response) {
        InputStream body = response.body;
        if (body == null) return;
        if (!"image/png".equals(contentType(response))) {
            closeQuietly(body);
            return;
        }
        final Context app = context.getApplicationContext();
        // 読み込みは時間がかかるので、画面のスレッドの外で行う
        new Thread(() -> {
            boolean saved = false;
            try {
                byte[] bytes = readAll(body);
                saved = saveToPictures(app, bytes);
            } catch (IOException e) {
                Log.w(TAG, "画像を読み込めませんでした", e);
            } finally {
                closeQuietly(body);
            }
            toast(app, saved ? MSG_SAVED : MSG_FAILED);
        }, "easysmarky-download").start();
    }

    /** Content-Type の種類(パラメータを除き、小文字)。無ければ null */
    private static String contentType(WebResponse response) {
        Map<String, String> headers = response.headers;
        if (headers == null) return null;
        for (Map.Entry<String, String> entry : headers.entrySet()) {
            if (entry.getKey() != null && entry.getKey().equalsIgnoreCase("content-type")
                    && entry.getValue() != null) {
                String value = entry.getValue().split(";", 2)[0].trim();
                return value.toLowerCase(Locale.ROOT);
            }
        }
        return null;
    }

    private static byte[] readAll(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[16 * 1024];
        long total = 0;
        int n;
        while ((n = in.read(buffer)) != -1) {
            total += n;
            if (total > MAX_BYTES) throw new IOException("画像が大きすぎます");
            out.write(buffer, 0, n);
        }
        return out.toByteArray();
    }

    /**
     * Pictures/easysmarky に PNG を書く。MediaStore は API 29 以上なら権限なしで書ける。
     * API 28 以前は書き込み権限が要るため、ここでは書かない(false を返す)。
     */
    private static boolean saveToPictures(Context context, byte[] bytes) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false;
        ContentResolver resolver = context.getContentResolver();
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, fileName());
        values.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, "Pictures/" + DIR);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
        if (uri == null) return false;
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("出力先を開けませんでした");
            out.write(bytes);
        } catch (IOException e) {
            Log.w(TAG, "画像を書き込めませんでした", e);
            resolver.delete(uri, null, null);
            return false;
        }
        ContentValues done = new ContentValues();
        done.put(MediaStore.MediaColumns.IS_PENDING, 0);
        resolver.update(uri, done, null, null);
        return true;
    }

    private static String fileName() {
        String stamp = new SimpleDateFormat("yyyyMMdd-HHmmssSSS", Locale.US).format(new Date());
        return "easysmarky-" + stamp + ".png";
    }

    private static void toast(Context app, String message) {
        new Handler(Looper.getMainLooper()).post(() ->
                Toast.makeText(app, message, Toast.LENGTH_LONG).show());
    }

    private static void closeQuietly(InputStream in) {
        try {
            in.close();
        } catch (IOException ignored) {
            // 閉じられなくても、保存の結果には影響しない
        }
    }
}
