package com.woori.familyboard;

import android.app.Activity;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.Toast;

/**
 * 우리 가족 현황판 — 독립 WebView 앱.
 *
 * Chrome/TWA와 달리 자체 WebView를 쓰므로, Family Link에서 이 앱 하나만
 * "항상 허용"으로 풀어 줄 수 있다. 가족보드(https://nsk432.github.io/Pickle-office/family-board/)
 * 밖으로 나가는 이동은 모두 막아 아이들이 딴 사이트로 새지 않게 한다.
 */
public class MainActivity extends Activity {

    /** 가족보드 시작 주소 (가족 코드 CFM6LU 포함) */
    private static final String START_URL =
            "https://nsk432.github.io/Pickle-office/family-board/?code=CFM6LU";

    /** 이 호스트·경로 안에서만 이동을 허용한다. */
    private static final String HOME_HOST = "nsk432.github.io";
    private static final String HOME_PATH = "/pickle-office/family-board";

    private static final long BLOCK_TOAST_INTERVAL_MS = 2000L;

    private WebView webView;
    private ProgressBar progress;
    private View errorView;
    private long lastBlockToastAt = 0L;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        progress = findViewById(R.id.progress);
        errorView = findViewById(R.id.error_view);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setLoadsImagesAutomatically(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        // 로컬 파일·위치 정보는 쓰지 않는다.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);

        webView.setBackgroundColor(Color.parseColor("#FFF8F2"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        cookieManager.setAcceptThirdPartyCookies(webView, true);

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                progress.setProgress(newProgress);
                progress.setVisibility(newProgress >= 100 ? View.GONE : View.VISIBLE);
            }
        });

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return isBlocked(request.getUrl());
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return isBlocked(Uri.parse(url));
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                progress.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request,
                                        WebResourceError error) {
                if (request.isForMainFrame()) {
                    showError();
                }
            }
        });

        findViewById(R.id.retry).setOnClickListener(v -> {
            errorView.setVisibility(View.GONE);
            webView.setVisibility(View.VISIBLE);
            webView.reload();
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(START_URL);
        }
    }

    /**
     * 가족보드(같은 호스트·같은 경로) 안에서의 이동만 허용한다.
     * 유튜브·네이버·구글 등 바깥 사이트와 intent:/tel:/mailto: 같은 외부 앱 이동은 막는다.
     *
     * @return true 이면 WebView가 직접 처리하지 않고(막고) false 이면 그대로 연다.
     */
    private boolean isBlocked(Uri uri) {
        if (uri == null) {
            return true;
        }
        String scheme = uri.getScheme();
        if (scheme != null) {
            scheme = scheme.toLowerCase();
            if (scheme.equals("http") || scheme.equals("https")) {
                String host = uri.getHost();
                String path = uri.getPath() == null ? "" : uri.getPath().toLowerCase();
                if (host != null
                        && host.equalsIgnoreCase(HOME_HOST)
                        && path.startsWith(HOME_PATH)) {
                    return false;
                }
            }
        }
        showBlockedToast();
        return true;
    }

    private void showBlockedToast() {
        long now = System.currentTimeMillis();
        if (now - lastBlockToastAt < BLOCK_TOAST_INTERVAL_MS) {
            return;
        }
        lastBlockToastAt = now;
        Toast.makeText(this, R.string.blocked_link, Toast.LENGTH_SHORT).show();
    }

    private void showError() {
        progress.setVisibility(View.GONE);
        webView.setVisibility(View.INVISIBLE);
        errorView.setVisibility(View.VISIBLE);
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        // 첫 화면에서 뒤로가기를 누르면 앱을 지우지 않고 홈으로 물러난다.
        moveTaskToBack(true);
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.setWebChromeClient(null);
            webView.setWebViewClient(null);
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }
}
