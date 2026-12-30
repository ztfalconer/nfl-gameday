package com.zac.nflgameday;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Keeps the app's screens current without reinstalling. The APK carries a full copy; newer copies are downloaded
 * from the website, checked, unpacked beside each other, and used from the next change of screen.
 * A copy that will not open is dropped for good and the bundled one takes over.
 */
class Screens extends WebViewClient {
    private static final String TAG = "FalconsNest", FEED = "https://ztfalconer.github.io/nfl-gameday/", BUNDLED = "file:///android_asset/";
    private static final long EVERY = 10 * 60 * 1000L;
    private final Activity app;
    private final WebView web;
    private final SharedPreferences saved;
    private final File root;
    private final long bundled;
    private final Handler ui = new Handler(Looper.getMainLooper());
    private final Runnable tick = new Runnable() { public void run() { check(); ui.postDelayed(this, EVERY); } };
    private volatile boolean busy;

    Screens(Activity app, WebView web) {
        this.app = app;
        this.web = web;
        saved = app.getSharedPreferences("screens", 0);
        root = new File(app.getFilesDir(), "screens");
        bundled = bundledVersion();
        // Older copies are only removed at start, when no page is using them
        File[] old = root.listFiles();
        if (old != null) for (File f : old) if (!f.getName().equals(String.valueOf(version()))) delete(f);
    }

    int appBuild() {
        try { return app.getPackageManager().getPackageInfo(app.getPackageName(), 0).versionCode; } catch (Exception e) { return 0; }
    }

    private long bundledVersion() {
        try (InputStream in = app.getAssets().open("screens-version.txt")) { return Long.parseLong(text(in).trim()); } catch (Exception e) { return 0; }
    }

    /** The version in use: the downloaded one when it is newer than the bundled one and really there */
    private long version() {
        long v = saved.getLong("v", 0);
        return v > bundled && new File(root, v + "/start.html").exists() ? v : bundled;
    }

    String base() {
        long v = version();
        return v == bundled ? BUNDLED : "file://" + root.getAbsolutePath() + "/" + v + "/";
    }

    void start() { stop(); ui.post(tick); }

    void stop() { ui.removeCallbacks(tick); }

    /** Opens the current page from the newest screens. False when it already is */
    boolean moveToNewest() {
        String u = web.getUrl();
        if (u == null || !u.startsWith("file:") || u.startsWith(base())) return false;
        web.loadUrl(base() + page(u));
        return true;
    }

    private static String page(String url) {
        int end = url.length();
        for (char c : new char[]{'?', '#'}) { int i = url.indexOf(c); if (i >= 0) end = Math.min(end, i); }
        return url.substring(url.lastIndexOf('/', end - 1) + 1);
    }

    @Override
    @SuppressWarnings("deprecation")
    public boolean shouldOverrideUrlLoading(WebView view, String url) {
        if (!url.startsWith("file:") || url.startsWith(base())) return false;
        Log.i(TAG, "moving to the new screens: " + page(url));
        view.loadUrl(base() + page(url));
        return true;
    }

    @Override
    public void onReceivedError(WebView view, WebResourceRequest r, WebResourceError e) {
        if (r.isForMainFrame() && !r.getUrl().toString().startsWith(BUNDLED) && r.getUrl().toString().startsWith("file:")) drop("did not open");
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        Log.i(TAG, "page " + url);
        if (url.startsWith(BUNDLED) || !page(url).startsWith("start.html")) return;
        // The start screen always has its menu, with or without a connection. Nothing there means a bad copy
        ui.postDelayed(() -> {
            if (url.equals(view.getUrl())) view.evaluateJavascript("!!document.body&&document.body.innerText.trim().length>20", ok -> {
                if ("false".equals(ok) && url.equals(view.getUrl())) drop("came up blank");
            });
        }, 8000);
    }

    private void drop(String why) {
        long v = version();
        if (v == bundled) return;
        Log.w(TAG, "screens " + v + " " + why + ", using the bundled ones");
        saved.edit().putLong("bad", v).remove("v").commit();
        web.loadUrl(BUNDLED + "start.html");
    }

    private void check() {
        if (busy) return;
        busy = true;
        new Thread(() -> {
            try { update(); } catch (Exception e) { Log.w(TAG, "screens check: " + e); } finally { busy = false; }
        }).start();
    }

    private void update() throws Exception {
        JSONObject o;
        try (InputStream in = open(FEED + "tv.json?t=" + System.currentTimeMillis() / 60000)) { o = new JSONObject(text(in)); }
        long v = o.getLong("v");
        if (v <= version() || v == saved.getLong("bad", 0)) return;
        File zip = new File(app.getCacheDir(), "screens.zip"), tmp = new File(root, "tmp"), dir = new File(root, String.valueOf(v));
        MessageDigest sha = MessageDigest.getInstance("SHA-256");
        try (InputStream in = new DigestInputStream(open(FEED + "tv-" + v + ".zip"), sha); OutputStream out = new FileOutputStream(zip)) { copy(in, out); }
        StringBuilder hex = new StringBuilder();
        for (byte b : sha.digest()) hex.append(String.format("%02x", b));
        if (!hex.toString().equals(o.getString("sha"))) throw new IOException("download does not match");
        delete(tmp);
        try (ZipInputStream z = new ZipInputStream(new java.io.FileInputStream(zip))) {
            String top = tmp.getCanonicalPath() + File.separator;
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File f = new File(tmp, e.getName());
                if (!f.getCanonicalPath().startsWith(top)) { if (e.isDirectory()) continue; throw new IOException("bad file name"); }
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream out = new FileOutputStream(f)) { copy(z, out); }
            }
        }
        zip.delete();
        delete(dir);
        if (!new File(tmp, "start.html").exists() || !tmp.renameTo(dir)) throw new IOException("could not unpack");
        saved.edit().putLong("v", v).commit();
        Log.i(TAG, "screens " + v + " ready");
        // On the menu, switch right away. Anywhere else it waits for the next change of screen
        ui.post(() -> { String u = web.getUrl(); if (u != null && page(u).startsWith("start.html")) moveToNewest(); });
    }

    private static InputStream open(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setUseCaches(false);
        if (c.getResponseCode() != 200) { int n = c.getResponseCode(); c.disconnect(); throw new IOException("HTTP " + n); }
        return c.getInputStream();
    }

    private static void copy(InputStream in, OutputStream out) throws IOException {
        byte[] b = new byte[65536];
        for (int n; (n = in.read(b)) > 0; ) out.write(b, 0, n);
    }

    private static String text(InputStream in) throws IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        copy(in, b);
        return b.toString("UTF-8");
    }

    private static void delete(File f) {
        File[] in = f.listFiles();
        if (in != null) for (File x : in) delete(x);
        f.delete();
    }
}
