package com.matchwallet.app;

import android.annotation.SuppressLint;
import android.annotation.TargetApi;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.res.AssetManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.JsPromptResult;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {
    private static final String VIRTUAL_HOST = "appassets.matchwallet.local";
    private WebView webView;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window window = getWindow();
        if (window != null && window.getDecorView() != null) {
            window.getDecorView().setBackgroundColor(0xFF34332F);
        }

        webView = new WebView(this);
        webView.setBackgroundColor(0xFF34332F);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setLoadsImagesAutomatically(true);

        if (Build.VERSION.SDK_INT < 19) {
            LegacyStorageHelper.configureDatabasePath(this, settings);
        }
        if (Build.VERSION.SDK_INT >= 16) {
            Api16Helper.enableFileAccess(settings);
        }
        if (Build.VERSION.SDK_INT >= 21) {
            Api21Helper.configureModernWindowAndWebView(this, window, webView, settings);
        } else {
            webView.setWebViewClient(new LegacyWebViewClient(this));
        }

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                return super.onJsAlert(view, url, message, result);
            }

            @Override
            public boolean onJsPrompt(
                WebView view,
                String url,
                String message,
                String defaultValue,
                JsPromptResult result
            ) {
                return super.onJsPrompt(view, url, message, defaultValue, result);
            }
        });

        webView.addJavascriptInterface(new AndroidBridge(this), "AndroidBridge");
        setContentView(webView);

        if (Build.VERSION.SDK_INT >= 21) {
            webView.loadUrl("https://" + VIRTUAL_HOST + "/index.html");
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_BACK && webView != null) {
            if (webView.canGoBack()) {
                webView.goBack();
                return true;
            }
        }
        return super.onKeyDown(keyCode, event);
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    public static class AndroidBridge {
        private final Context context;

        AndroidBridge(Context context) {
            this.context = context;
        }

        @JavascriptInterface
        public boolean copyText(String text) {
            try {
                android.text.ClipboardManager cm =
                    (android.text.ClipboardManager) context.getSystemService(Context.CLIPBOARD_SERVICE);
                if (cm != null) {
                    cm.setText(text);
                    return true;
                }
            } catch (Throwable ignored) {
            }
            return false;
        }

        @JavascriptInterface
        public boolean openWhatsApp(String text) {
            if (text == null) return false;
            try {
                Uri waUri = Uri.parse("whatsapp://send?text=" + Uri.encode(text));
                Intent waIntent = new Intent(Intent.ACTION_VIEW, waUri);
                waIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(waIntent);
                return true;
            } catch (Throwable ignored) {
            }
            try {
                Uri webUri = Uri.parse("https://wa.me/?text=" + Uri.encode(text));
                Intent webIntent = new Intent(Intent.ACTION_VIEW, webUri);
                webIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(webIntent);
                return true;
            } catch (Throwable ignored) {
            }
            return false;
        }
    }

    private static class LegacyWebViewClient extends WebViewClient {
        private final Context context;

        LegacyWebViewClient(Context context) {
            this.context = context;
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            if (url == null) return false;
            if (url.startsWith("file:///android_asset/")) {
                return false;
            }
            if (
                url.startsWith("http://") ||
                url.startsWith("https://") ||
                url.startsWith("whatsapp://")
            ) {
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    context.startActivity(intent);
                } catch (Throwable ignored) {
                }
                return true;
            }
            return false;
        }
    }

    @SuppressWarnings("deprecation")
    private static class LegacyStorageHelper {
        static void configureDatabasePath(Context ctx, WebSettings settings) {
            try {
                String dbPath = ctx.getDir("databases", Context.MODE_PRIVATE).getPath();
                settings.setDatabasePath(dbPath);
            } catch (Throwable ignored) {
            }
        }
    }

    @TargetApi(16)
    @SuppressWarnings("deprecation")
    private static class Api16Helper {
        static void enableFileAccess(WebSettings settings) {
            settings.setAllowFileAccessFromFileURLs(true);
            settings.setAllowUniversalAccessFromFileURLs(true);
        }
    }

    @TargetApi(21)
    private static class Api21Helper {
        static void configureModernWindowAndWebView(
            final Context context,
            Window window,
            WebView webView,
            WebSettings settings
        ) {
            if (window != null) {
                window.setStatusBarColor(0xFF34332F);
                window.setNavigationBarColor(0xFF181B20);
            }
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

            final AssetManager assets = context.getAssets();
            webView.setWebViewClient(new WebViewClient() {
                @Override
                public WebResourceResponse shouldInterceptRequest(
                    WebView view,
                    WebResourceRequest request
                ) {
                    Uri uri = request.getUrl();
                    if (uri != null && VIRTUAL_HOST.equals(uri.getHost())) {
                        String path = uri.getPath();
                        if (path == null || path.equals("/") || path.length() == 0) {
                            path = "/index.html";
                        }
                        String assetPath = "www" + path;
                        try {
                            InputStream stream = assets.open(assetPath);
                            String mime = guessMime(path);
                            WebResourceResponse resp =
                                new WebResourceResponse(mime, "UTF-8", stream);
                            Map<String, String> headers = new HashMap<String, String>();
                            headers.put("Access-Control-Allow-Origin", "*");
                            headers.put("Cache-Control", "no-cache");
                            resp.setResponseHeaders(headers);
                            return resp;
                        } catch (Throwable ignored) {
                            return null;
                        }
                    }
                    return super.shouldInterceptRequest(view, request);
                }

                @Override
                public boolean shouldOverrideUrlLoading(
                    WebView view,
                    WebResourceRequest request
                ) {
                    Uri uri = request.getUrl();
                    if (uri == null) return false;
                    if (VIRTUAL_HOST.equals(uri.getHost())) {
                        return false;
                    }
                    String scheme = uri.getScheme();
                    if (
                        "http".equals(scheme) ||
                        "https".equals(scheme) ||
                        "whatsapp".equals(scheme)
                    ) {
                        try {
                            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                            context.startActivity(intent);
                        } catch (Throwable ignored) {
                        }
                        return true;
                    }
                    return false;
                }
            });
        }

        private static String guessMime(String path) {
            String lower = path.toLowerCase();
            if (lower.endsWith(".html")) return "text/html";
            if (lower.endsWith(".js")) return "application/javascript";
            if (lower.endsWith(".css")) return "text/css";
            if (lower.endsWith(".svg")) return "image/svg+xml";
            if (lower.endsWith(".json")) return "application/json";
            if (lower.endsWith(".png")) return "image/png";
            return "application/octet-stream";
        }
    }
}
