package com.woori.familyboard;

import android.Manifest;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;

/**
 * 우리 가족 현황판 — 독립 WebView 앱.
 *
 * Chrome/TWA와 달리 자체 WebView를 쓰므로, Family Link에서 이 앱 하나만
 * "항상 허용"으로 풀어 줄 수 있다. 가족보드(https://nsk432.github.io/Pickle-office/family-board/)
 * 밖으로 나가는 이동은 모두 막아 아이들이 딴 사이트로 새지 않게 한다.
 *
 * 시작 주소는 빌드할 때 고른다(BuildConfig.START_URL).
 *  · 우리 가족용 : .../family-board/?code=CFM6LU   (기본값)
 *  · 공용        : .../family-board/               (새 가족 만들기·초대 코드 입력부터)
 */
public class MainActivity extends Activity {

    /** 가족보드 시작 주소 (기본값: 우리 가족 코드 CFM6LU 포함) */
    private static final String START_URL = BuildConfig.START_URL;

    /** 위치 권한 요청 코드 */
    private static final int REQ_LOCATION = 1001;

    /** 이 호스트·경로 안에서만 이동을 허용한다. */
    private static final String HOME_HOST = "nsk432.github.io";
    private static final String HOME_PATH = "/pickle-office/family-board";

    private static final long BLOCK_TOAST_INTERVAL_MS = 2000L;

    private WebView webView;
    private ProgressBar progress;
    private View errorView;
    private long lastBlockToastAt = 0L;

    /** 위치 권한을 묻는 동안 잠시 들고 있는 웹 쪽 요청(권한 결과를 받은 뒤 답한다) */
    private GeolocationPermissions.Callback geoCallback;
    private String geoOrigin;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        progress = findViewById(R.id.progress);
        errorView = findViewById(R.id.error_view);

        // 키보드(IME)가 올라올 때 웹 화면 아래쪽을 키보드 높이만큼 실제로 줄인다.
        //  → 가족톡 입력창과 화면 아래쪽이 키보드에 가리지 않고, visualViewport도 함께 줄어든다.
        //  (adjustResize로 이미 창이 줄어든 경우에는 인셋이 0이므로 두 번 줄지 않는다.)
        View root = findViewById(R.id.root);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            int bottom = Math.max(ime.bottom, bars.bottom);
            if (v.getPaddingTop() != bars.top || v.getPaddingBottom() != bottom
                    || v.getPaddingLeft() != bars.left || v.getPaddingRight() != bars.right) {
                v.setPadding(bars.left, bars.top, bars.right, bottom);
            }
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(root);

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
        // 로컬 파일은 쓰지 않는다. 위치는 현재 위치 날씨에만 쓰고, 웹에서 요청할 때 권한을 확인한다.
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(true);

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

            /**
             * 웹에서 위치를 요청하면(navigator.geolocation) 앱 권한을 확인해 답한다.
             * 이미 허용돼 있으면 그대로 허용, 아니면 한 번만 물어보고 결과를 그대로 전한다.
             */
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin,
                                                           GeolocationPermissions.Callback callback) {
                if (hasLocationPermission()) {
                    callback.invoke(origin, true, false);
                    return;
                }
                geoCallback = callback;
                geoOrigin = origin;
                requestLocationPermission();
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

    /** 위치 권한이 이미 있는지(대략/정확 중 하나라도) */
    private boolean hasLocationPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            return true;
        }
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void requestLocationPermission() {
        if (hasLocationPermission() || Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
            answerGeo(true);
            return;
        }
        requestPermissions(new String[]{
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION,
        }, REQ_LOCATION);
    }

    /** 웹 쪽에 위치 허용 여부를 답한다 (요청이 없으면 아무 일도 하지 않음) */
    private void answerGeo(boolean allow) {
        if (geoCallback != null) {
            geoCallback.invoke(geoOrigin, allow, false);
            geoCallback = null;
            geoOrigin = null;
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_LOCATION) {
            // 거부되면 웹은 날씨 영역을 숨깁니다.
            answerGeo(hasLocationPermission());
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
