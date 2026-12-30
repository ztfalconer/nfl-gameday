package com.zac.nflgameday;

import android.app.Activity;
import android.graphics.Color;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

public class MainActivity extends Activity {
    private WebView web;
    private Screens screens;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Keep the TV from dimming or starting the screensaver while the board is open
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setMediaPlaybackRequiresUserGesture(true);
        // Lay the page out at its fixed 1920-wide size and zoom it to fit the screen,
        // whatever resolution and density the TV reports
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        web.setInitialScale(0);
        // Pages are files on the TV (bundled, or downloaded by Screens) and read the public scoreboard feed directly
        s.setAllowFileAccess(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        screens = new Screens(this, web);
        s.setUserAgentString(s.getUserAgentString() + " FalconsNestTV/" + screens.appBuild());
        web.setWebViewClient(screens);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        setContentView(web);
        hideSystemUi();
        web.loadUrl(screens.base() + "start.html");
        web.requestFocus();
    }

    private void hideSystemUi() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemUi();
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent e) {
        // Remote OK / center button -> Enter for the page (pin/unpin the featured game)
        // Menu (≡) button -> Lions season screen
        if (e.getKeyCode() == KeyEvent.KEYCODE_MENU) {
            if (e.getAction() == KeyEvent.ACTION_UP) web.evaluateJavascript("window.toggleSeason&&toggleSeason()", null);
            return true;
        }
        if (e.getKeyCode() == KeyEvent.KEYCODE_DPAD_CENTER) {
            web.dispatchKeyEvent(new KeyEvent(e.getAction(), KeyEvent.KEYCODE_ENTER));
            return true;
        }
        return super.dispatchKeyEvent(e);
    }

    @Override
    public void onBackPressed() {
        // Let the page close the season screen or clear the highlight first
        web.evaluateJavascript("window.handleBack?handleBack():false", r -> {
            if (!"true".equals(r)) MainActivity.super.onBackPressed();
        });
    }

    @Override
    protected void onResume() { super.onResume(); web.onResume(); if (!screens.moveToNewest()) web.reload(); screens.start(); }

    @Override
    protected void onPause() { screens.stop(); web.onPause(); super.onPause(); }
}
